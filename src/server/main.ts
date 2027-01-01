import 'reflect-metadata';
import {
  BadRequestException, Body, CanActivate, ConflictException, Controller, Delete, ExecutionContext,
  Get, Header, HttpCode, Injectable, Logger, Module, NestInterceptor, CallHandler, NotFoundException,
  OnApplicationBootstrap, OnModuleDestroy, OnModuleInit, Param, ParseIntPipe, Patch, Post, Put, Query, Req,
  Res, UnauthorizedException, ForbiddenException, UseGuards, ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, Matches } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Request, Response } from 'express';
import { finalize } from 'rxjs';
import { names, features, featuredNames } from './seed';

const categories = ['工艺','音乐','节庆','聚落','文字'];
const week = 7 * 24 * 60 * 60;
type User = { id: number; username: string; role: 'member' | 'admin' };
type SessionRequest = Request & { user?: User };

class Credentials {
  @Transform(({value})=>typeof value==='string'?value.trim():value)
  @IsString() @Matches(/^[a-zA-Z0-9_]{3,24}$/, {message:'账号需为 3–24 位字母、数字或下划线'}) username!: string;
  @IsString() @MinLength(8,{message:'密码至少需要 8 个字符'}) @MaxLength(72) password!: string;
}
class CatalogQuery {
  @IsOptional() @IsString() @MaxLength(60) q?: string;
  @IsOptional() @IsIn(categories) category?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(56) size?: number;
}
class EditEntry {
  @IsString() @Matches(/\S/) @MaxLength(48) title!: string;
  @IsIn(categories) category!: string;
  @IsString() @Matches(/\S/) @MaxLength(140) summary!: string;
  @IsString() @Matches(/\S/) @MaxLength(3000) description!: string;
}
class NoteDto {
  @IsString() @Matches(/\S/) @MaxLength(320) content!: string;
}
function hash(value:string) { return createHash('sha256').update(value).digest('hex'); }
function passwordHash(value:string, salt = randomBytes(16).toString('hex')) {
  return salt+':'+scryptSync(value,salt,64).toString('hex');
}
function verifyPassword(value:string, stored:string) {
  const expected=Buffer.from(stored.split(':')[1],'hex');
  const actual=Buffer.from(passwordHash(value,stored.split(':')[0]).split(':')[1],'hex');
  return timingSafeEqual(expected,actual);
}
function tokenOf(req:Request) {
  return req.headers.cookie?.match(/(?:^|;\s*)museum_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

@Injectable()
class Store implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('SQLite');
  db!: DatabaseSync;
  onModuleInit() {
    const path = resolve(process.env.MUSEUM_DB || 'data/museum.sqlite');
    mkdirSync(dirname(path), {recursive:true});
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA foreign_keys=ON;
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, summary TEXT NOT NULL, description TEXT NOT NULL, cover TEXT NOT NULL, featured INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT COLLATE NOCASE UNIQUE NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN('member','admin')));
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS favorites(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE, PRIMARY KEY(user_id,entry_id));
      CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE, content TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,entry_id));
      CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    `);
    // Keep stable IDs and preserve text saved by an administrator, including edits made before this release.
    const upsert = this.db.prepare(`
      INSERT INTO entries VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title=excluded.title, category=excluded.category, summary=excluded.summary,
        description=excluded.description, cover=excluded.cover, featured=excluded.featured
      WHERE entries.name=excluded.name AND NOT EXISTS (
        SELECT 1 FROM audit WHERE action='更新展馆条目' AND target='ethnic-groups/' || entries.id
      )
    `);
    this.db.exec('BEGIN');
    try {
      names.forEach((name,index)=>{
        upsert.run(index+1,name,...features[name],name,featuredNames.has(name)?1:0);
      });
      const username=process.env.MUSEUM_ADMIN_NAME ?? 'museum_admin';
      const password=process.env.MUSEUM_ADMIN_PASSWORD;
      if(password) {
        if(!/^[a-zA-Z0-9_]{3,24}$/.test(username) || password.length<8 || password.length>72) throw new Error('管理员账号或密码长度不符合要求');
        this.db.prepare("INSERT OR IGNORE INTO users(username,password,role) VALUES(?,?,'admin')").run(username,passwordHash(password));
        if(this.db.prepare('SELECT role FROM users WHERE username=?').get(username)?.role!=='admin') throw new Error('管理员账号已被普通用户占用，请更换 MUSEUM_ADMIN_NAME');
      }
      this.db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
      this.db.exec('COMMIT');
    } catch(error) { this.db.exec('ROLLBACK'); throw error; }
    this.logger.log('数据表与民族索引初始化完成');
  }
  onModuleDestroy() { this.db?.close(); this.logger.log('数据库连接已关闭'); }
  audit(user:User, action:string, target:string) {
    this.db.prepare('INSERT INTO audit(actor,action,target) VALUES(?,?,?)').run(user.username,action,target);
  }
  user(req:Request):User|undefined {
    const token=tokenOf(req);
    if(!token) return;
    return this.db.prepare('SELECT u.id, u.username, u.role FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?').get(hash(token),Date.now()) as User|undefined;
  }
  entry(id:number) {
    const entry=this.db.prepare('SELECT * FROM entries WHERE id=?').get(id);
    if(!entry) throw new NotFoundException('未找到该展馆条目');
    return entry;
  }
}

@Injectable()
class MemberGuard implements CanActivate {
  constructor(private store:Store) {}
  canActivate(ctx:ExecutionContext) {
    const req=ctx.switchToHttp().getRequest<SessionRequest>();
    req.user=this.store.user(req);
    if(!req.user) throw new UnauthorizedException('请先登录');
    return true;
  }
}
@Injectable()
class AdminGuard implements CanActivate {
  constructor(private store:Store) {}
  canActivate(ctx:ExecutionContext) {
    const req=ctx.switchToHttp().getRequest<SessionRequest>();
    req.user=this.store.user(req);
    if(!req.user) throw new UnauthorizedException('请先登录');
    if(req.user.role!=='admin') throw new ForbiddenException('需要管理员权限');
    return true;
  }
}

@Injectable()
class RequestLog implements NestInterceptor {
  private logger = new Logger('Handler');
  intercept(ctx:ExecutionContext,next:CallHandler) {
    const req=ctx.switchToHttp().getRequest<Request>();
    const start=performance.now();
    return next.handle().pipe(finalize(()=>{
      this.logger.debug(JSON.stringify({method:req.method, handler:ctx.getHandler().name, ms:Math.round(performance.now()-start)}));
    }));
  }
}

@Controller('ethnic-groups')
class CatalogController {
  constructor(private store:Store) {}
  @Get() list(@Query() query:CatalogQuery) {
    const q=(query.q??'').trim(), category=query.category??null, page=query.page??1, size=query.size??56;
    const where='WHERE (? IS NULL OR category=?) AND (instr(name,?)>0 OR instr(title,?)>0 OR instr(summary,?)>0)';
    const args=[category,category,q,q,q] as const;
    const total=this.store.db.prepare('SELECT count(*) AS total FROM entries '+where).get(...args)!.total;
    const items=this.store.db.prepare('SELECT id,name,title,category,summary,cover,featured FROM entries '+where+' ORDER BY featured DESC, id LIMIT ? OFFSET ?').all(...args,size,(page-1)*size);
    return {items,total,page,size,categories:categories.map(name=>({name,total:this.store.db.prepare('SELECT count(*) AS total FROM entries WHERE category=?').get(name)!.total}))};
  }
  @Get(':id') detail(@Param('id',ParseIntPipe) id:number,@Req() req:Request) {
    const entry=this.store.entry(id);
    const user=this.store.user(req);
    const rows=user?this.store.db.prepare('SELECT content,created_at FROM notes WHERE user_id=? AND entry_id=?').get(user.id,id):null;
    return {...entry, favorite:!!user&&!!this.store.db.prepare('SELECT 1 FROM favorites WHERE user_id=? AND entry_id=?').get(user.id,id), note:rows??null};
  }
}

@Controller('sessions')
class SessionController {
  constructor(private store:Store) {}
  private readonly cookieOptions = {httpOnly:true,sameSite:'strict' as const,secure:process.env.MUSEUM_SECURE_COOKIE==='true',path:'/'};
  @Post() @HttpCode(200)
  login(@Body() dto:Credentials,@Req() req:Request,@Res({passthrough:true}) res:Response) {
    const row=this.store.db.prepare('SELECT id,username,role,password FROM users WHERE username=?').get(dto.username);
    const valid=verifyPassword(dto.password,String(row?.password??dummyPassword));
    if(!row || !valid) throw new UnauthorizedException('账号或密码不正确。请检查密码大小写、首尾空格，并确认使用注册时的展馆数据库。');
    const token=randomBytes(32).toString('hex');
    const current=tokenOf(req);
    if(current) this.store.db.prepare('DELETE FROM sessions WHERE token=?').run(hash(current));
    this.store.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token),row.id,Date.now()+week*1000);
    res.cookie('museum_session',token,{...this.cookieOptions,maxAge:week*1000});
    return {id:row.id,username:row.username,role:row.role};
  }
  @Delete('current') @HttpCode(204)
  logout(@Req() req:Request,@Res({passthrough:true}) res:Response) {
    const token=tokenOf(req);
    if(token) this.store.db.prepare('DELETE FROM sessions WHERE token=?').run(hash(token));
    res.clearCookie('museum_session',this.cookieOptions);
  }
}
const dummyPassword=passwordHash(randomBytes(16).toString('hex'));

@Controller('users')
class UserController {
  constructor(private store:Store) {}
  @Post()
  register(@Body() dto:Credentials) {
    if(dto.password!==dto.password.trim()) throw new BadRequestException('新密码首尾不能有空格');
    const row=this.store.db.prepare("INSERT OR IGNORE INTO users(username,password,role) VALUES (?,?,'member')").run(dto.username,passwordHash(dto.password));
    if(!row.changes) throw new ConflictException('该账号已存在（账号不区分大小写）。请前往登录，或换一个账号注册。');
    return {username:dto.username};
  }
  @Get('me') @Header('Cache-Control','no-store')
  me(@Req() req:Request) {
    const user=this.store.user(req);
    const menu=[{label:'展馆首页',url:'/'},{label:'民族索引',url:'/ethnic-groups'},{label:'猜民族',url:'/quiz'}];
    if(user) menu.push({label:'我的收藏',url:'/my/favorites'},{label:'参观笔记',url:'/my/notes'});
    if(user?.role==='admin') menu.push({label:'展馆管理',url:'/admin/ethnic-groups'});
    return {user:user??null,menu};
  }
}

@Controller('me')
@UseGuards(MemberGuard)
class CollectionController {
  constructor(private store:Store) {}
  @Get('favorites') favorites(@Req() req:SessionRequest) {
    return this.store.db.prepare('SELECT e.* FROM entries e JOIN favorites f ON e.id=f.entry_id WHERE f.user_id=? ORDER BY e.id').all(req.user!.id);
  }
  @Put('favorites/:id') @HttpCode(204)
  favorite(@Req() req:SessionRequest,@Param('id',ParseIntPipe) id:number) {
    this.store.entry(id);
    this.store.db.prepare('INSERT OR IGNORE INTO favorites VALUES(?,?)').run(req.user!.id,id);
  }
  @Delete('favorites/:id') @HttpCode(204)
  unfavorite(@Req() req:SessionRequest,@Param('id',ParseIntPipe) id:number) {
    this.store.db.prepare('DELETE FROM favorites WHERE user_id=? AND entry_id=?').run(req.user!.id,id);
  }
  @Get('notes') notes(@Req() req:SessionRequest) {
    return this.store.db.prepare('SELECT e.id, e.name, e.title, n.content, n.created_at FROM notes n JOIN entries e ON e.id=n.entry_id WHERE n.user_id=? ORDER BY n.created_at DESC,n.id DESC').all(req.user!.id);
  }
  @Put('notes/:id') @HttpCode(204)
  saveNote(@Req() req:SessionRequest,@Param('id',ParseIntPipe) id:number,@Body() dto:NoteDto) {
    this.store.entry(id);
    this.store.db.prepare('INSERT INTO notes(user_id,entry_id,content) VALUES(?,?,?) ON CONFLICT(user_id,entry_id) DO UPDATE SET content=excluded.content,created_at=CURRENT_TIMESTAMP').run(req.user!.id,id,dto.content.trim());
  }
  @Delete('notes/:id') @HttpCode(204)
  dropNote(@Req() req:SessionRequest,@Param('id',ParseIntPipe) id:number) {
    this.store.db.prepare('DELETE FROM notes WHERE user_id=? AND entry_id=?').run(req.user!.id,id);
  }
}
@Controller('admin')
@UseGuards(AdminGuard)
class AdminController {
  constructor(private store:Store) {}
  @Patch('ethnic-groups/:id') update(@Req() req:SessionRequest,@Param('id',ParseIntPipe) id:number,@Body() dto:EditEntry) {
    this.store.entry(id);
    this.store.db.exec('BEGIN');
    try {
      this.store.db.prepare('UPDATE entries SET title=?,category=?,summary=?,description=? WHERE id=?').run(dto.title.trim(),dto.category,dto.summary.trim(),dto.description.trim(),id);
      this.store.audit(req.user!,'更新展馆条目','ethnic-groups/'+id);
      this.store.db.exec('COMMIT');
    } catch(error) { this.store.db.exec('ROLLBACK'); throw error; }
    return this.store.entry(id);
  }
  @Get('audit-logs') logs() { return this.store.db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 50').all(); }
}
@Controller('health')
class HealthController { @Get() status() { return {status:'ok'}; } }

@Module({controllers:[CatalogController,SessionController,UserController,CollectionController,AdminController,HealthController],providers:[Store,MemberGuard,AdminGuard]})
class AppModule implements OnApplicationBootstrap {
  onApplicationBootstrap() { new Logger('Lifecycle').log('Nest 路由与服务初始化完成'); }
}

async function bootstrap() {
  const app=await NestFactory.create<NestExpressApplication>(AppModule,{logger:['error','warn','log','debug']});
  const logger = new Logger('HTTP');
  app.disable('x-powered-by');
  app.use((req:Request,res:Response,next:()=>void)=>{
    const id=randomUUID(), start=performance.now();
    res.setHeader('X-Request-Id',id);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options','DENY');
    if(req.path.startsWith('/api/')) res.setHeader('Cache-Control','no-store');
    res.on('finish',()=>logger.log(JSON.stringify({id,method:req.method,path:req.path,status:res.statusCode,ms:Math.round(performance.now()-start)})));
    if(!['GET','HEAD','OPTIONS'].includes(req.method) && req.headers['sec-fetch-site']==='cross-site') {
      res.status(403).json({message:'不允许跨站写入'}); return;
    }
    next();
  });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({transform:true,whitelist:true,forbidNonWhitelisted:true,exceptionFactory:errors=>new BadRequestException(errors.flatMap(e=>Object.values(e.constraints??{})))}));
  app.useGlobalInterceptors(new RequestLog());
  app.enableShutdownHooks();
  const http=app.getHttpAdapter().getInstance();
  app.useStaticAssets(resolve('public'),{index:false});
  http.get(/^\/(?:$|(?:ethnic-groups|my|admin|login|register|quiz)(?:\/.*)?$)/,(_req:Request,res:Response)=>res.sendFile(resolve('public/index.html')));
  const port=Number(process.env.PORT??3000);
  await app.listen(port,'127.0.0.1');
  const address=app.getHttpServer().address();
  if (!address || typeof address === 'string') return;
  const url = 'http://127.0.0.1:' + address.port;
  const lifecycle = new Logger('Lifecycle');
  lifecycle.log('展馆已启动 ' + url);

  if (process.platform === 'win32' && process.env.MUSEUM_OPEN_BROWSER === '1') {
    const browser = spawn('cmd.exe', ['/d', '/c', 'start', '', url], {windowsHide:true, stdio:'ignore'});
    browser.on('error', () => lifecycle.warn('无法打开浏览器，请手动访问 ' + url));
    browser.on('exit', code => {
      if (code !== 0) lifecycle.warn('无法打开浏览器，请手动访问 ' + url);
    });
  }
}
bootstrap().catch(error=>{new Logger('Lifecycle').error(error);process.exitCode=1;});

