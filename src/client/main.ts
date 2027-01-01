import 'zone.js';
import '@angular/compiler';
import { Component, ElementRef, Injectable, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { bootstrapApplication } from '@angular/platform-browser';
import photoData from './photos.json';
import videoData from './videos.json';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet, provideRouter } from '@angular/router';

type Entry={id:number;name:string;title:string;category:string;summary:string;description:string;cover:string;featured:number;favorite?:boolean;note?:{content:string};content?:string};
type Session={user:null|{username:string;role:string};menu:{label:string;url:string}[]};
type Catalog={items:Entry[];total:number;page:number;size:number;categories:{name:string;total:number}[]};
const baseMenu=[{label:'展馆首页',url:'/'},{label:'民族索引',url:'/ethnic-groups'},{label:'猜民族',url:'/quiz'}];
type Photo={file:string;caption:string;link:string;author:string;license:string;licenseUrl:string};
type VideoClip={id:string;name:string;title:string;description:string;file:string;poster:string;source:string;author:string;license:string;licenseUrl:string};
const videos:VideoClip[]=videoData;
const photos:Record<string,Photo|Photo[]>=photoData;
const getPhotos=(name:string):Photo[]=>{const value=photos[name];return !value?[]:Array.isArray(value)?value:[value];};
const getCover=(e:Entry)=>getPhotos(e.name)[0]?.file??'';

@Injectable({providedIn:'root'})
class Api {
  session=signal<Session>({user:null,menu:baseMenu});
  async send<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const r=await fetch('/api/'+path,{method,credentials:'same-origin',...(body===undefined?{}:{body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})});
    if(r.status===204) return undefined as T;
    const data=await r.json();
    if(!r.ok) throw new Error(Array.isArray(data.message)?data.message.join('；'):data.message??'请求失败');
    return data;
  }
  private refreshId=0;
  async refresh(){
    const id=++this.refreshId;
    const session=await this.send<Session>('users/me');
    if(id===this.refreshId) this.session.set(session);
  }
}

@Component({selector:'museum-card',standalone:true,imports:[CommonModule,RouterLink],inputs:['entry'],template:`
<a class="entry-card" [routerLink]="['/ethnic-groups',entry.id]">
  <div class="card-image" [class.index-image]="!cover(entry)" [style.background-image]="cover(entry) ? 'url(' + cover(entry) + ')' : null">
    <span *ngIf="!cover(entry)">{{ entry.name }}</span><em>{{entry.category}}</em>
  </div>
  <div class="card-text"><span class="group-name">{{entry.name}}</span><h3>{{entry.title}}</h3><p>{{entry.summary}}</p><span class="card-link">参观条目 <b>↗</b></span></div>
</a>`})
class EntryCard { entry!:Entry; cover=getCover; }

@Component({standalone:true,imports:[CommonModule,RouterLink,EntryCard],template:`
<section class="hero" [style.background-image]="hero ? 'linear-gradient(90deg,rgba(17,34,27,.96),rgba(17,34,27,.77) 33%,rgba(17,34,27,.18)),url('+hero.file+')' : null">
  <div class="wrap hero-content">
    <p class="eyebrow"><span></span> 中国民族文化数字展馆</p>
    <h1>万象同源</h1>
    <p class="hero-sub">从一件工艺、一首歌<br>读懂文化的多样性</p>
    <p class="hero-desc">沿着民族索引探索工艺、音乐、节庆与聚落，收藏感兴趣的条目，留下自己的参观笔记。</p>
    <div class="hero-actions tw:flex tw:flex-wrap tw:items-center tw:gap-x-[18px] tw:gap-y-3"><a class="button primary" routerLink="/ethnic-groups">开始探索 <span>↗</span></a><a class="button hero-quiz" routerLink="/quiz">猜民族 ↗</a></div>
  </div>
  <a *ngIf="hero" class="photo-caption" [href]="hero.link" target="_blank" rel="noopener">{{hero.caption}} · 图片来源 ↗</a>
</section>

<section *ngIf="films.length" id="culture-films" class="wrap film-section" aria-labelledby="film-heading">
  <div class="section-head"><div><p class="overline">文化影像</p><h2 id="film-heading">节庆现场</h2></div></div>
  <div class="film-carousel" aria-roledescription="轮播" aria-label="节庆短片">
    <div class="film-stage">
      <video #player [src]="film.file" [poster]="film.poster" muted playsinline preload="metadata"
        [loop]="!rotating" (ended)="onFilmEnd()" (error)="onFilmError()" [hidden]="filmError"
        [attr.aria-label]="film.title"></video>
      <img *ngIf="filmError" [src]="film.poster" [alt]="film.description">
      <div class="film-count">{{filmIndex + 1}} / {{films.length}}</div>
    </div>
    <div class="film-caption" [attr.aria-live]="rotating ? 'off' : 'polite'">
      <div>
        <h3>{{film.title}}</h3>
        <p>{{film.description}}</p>
        <p *ngIf="filmError" role="status">视频暂时无法播放，当前显示封面。</p>
        <p class="film-credit">{{film.author}} · <a [href]="film.source" target="_blank" rel="noopener">视频来源 ↗</a> · <a [href]="film.licenseUrl || film.source" target="_blank" rel="noopener">{{film.license}}</a></p>
      </div>
      <div class="film-controls tw:flex tw:flex-wrap tw:gap-1.5" role="group" aria-label="轮播控制">
        <button type="button" class="button outline" (click)="stepFilm(-1)" aria-label="上一段视频">←</button>
        <button type="button" class="button outline" (click)="toggleFilms()">{{rotating ? '暂停轮播' : '播放轮播'}}</button>
        <button type="button" class="button outline" (click)="stepFilm(1)" aria-label="下一段视频">→</button>
      </div>
    </div>
  </div>
</section>

<section class="wrap exhibit-section">
  <div class="section-head"><div><p class="overline">文化专题</p><h2>从这里开始参观</h2></div><a class="text-link" routerLink="/ethnic-groups">浏览全部 56 个条目 ↗</a></div>
  <div class="tw:grid tw:grid-cols-1 tw:min-[591px]:grid-cols-2 tw:min-[901px]:grid-cols-3 tw:gap-[25px]"><museum-card *ngFor="let e of entries" [entry]="e"></museum-card></div>
  <p *ngIf="message" role="status">{{message}}</p>
</section>
<section class="topics"><div class="wrap">
  <div class="section-head"><div><p class="overline">按主题浏览</p><h2>选择一条参观路线</h2></div></div>
  <div class="topic-grid tw:grid tw:grid-cols-2 tw:min-[901px]:grid-cols-4 tw:gap-4"><a *ngFor="let t of topics" routerLink="/ethnic-groups" [queryParams]="{category:t[0]}"><span>{{t[1]}}</span><strong>{{t[0]}}</strong><b>↗</b></a></div>
</div></section>`})
class Home {

  films=videos; filmIndex=0; rotating=false; filmError=false;
  private filmObserver?: IntersectionObserver;
  private inView=false;
  private filmFailures=new Set<string>();
  @ViewChild('player') player?: ElementRef<HTMLVideoElement>;

  get film():VideoClip { return this.films[this.filmIndex]; }

  ngAfterViewInit() {
    const video=this.player?.nativeElement;
    if(!video) return;
    this.rotating=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.filmObserver=new IntersectionObserver(([entry])=>{
      this.inView=entry.isIntersecting;
      if(this.inView && this.rotating) this.playFilm();
      else video.pause();
    },{threshold:.3});
    this.filmObserver.observe(video.parentElement!);
  }

  ngOnDestroy() { this.filmObserver?.disconnect(); }

  stepFilm(offset:number) {
    this.player?.nativeElement.pause();
    this.filmIndex=(this.filmIndex+offset+this.films.length)%this.films.length;
    this.filmError=false;
    if(this.rotating) requestAnimationFrame(()=>this.playFilm());
  }

  toggleFilms() {
    this.rotating=!this.rotating;
    if(this.rotating) {
      if(this.filmError) this.stepFilm(1);
      else this.playFilm();
    } else this.player?.nativeElement.pause();
  }

  onFilmEnd() { if(this.rotating) this.stepFilm(1); }

  onFilmError() {
    this.filmError=true;
    this.filmFailures.add(this.film.id);
    if(!this.rotating) return;
    const next=this.films.findIndex(clip=>!this.filmFailures.has(clip.id));
    if(next<0) this.rotating=false;
    else this.stepFilm(next-this.filmIndex);
  }

  private playFilm() {
    const video=this.player?.nativeElement;
    if(!video || !this.inView || !this.rotating || this.filmError) return;
    video.muted=true;
    void video.play().catch(error=>{
      if(error.name==='NotAllowedError') this.rotating=false;
    });
  }


  api=inject(Api); entries:Entry[]=[]; message=''; hero=getPhotos('哈尼族')[0] ?? Object.values(photos).flat()[0];
  topics=[['工艺','纹样与织物'],['音乐','歌声与传承'],['节庆','节日与交往'],['聚落','建筑与环境']];
  ngOnInit(){this.api.send<Catalog>('ethnic-groups?size=56').then(x=>{const highlights=['苗族','侗族','傣族','哈尼族','藏族','白族'];this.entries=highlights.flatMap(name=>x.items.filter(e=>e.name===name));}).catch(e=>this.message=e.message);}
}

@Component({standalone:true,imports:[CommonModule,RouterLink,EntryCard],template:`
<section class="wrap page"><p class="overline">馆藏目录</p><h1>民族索引</h1><p class="muted">默认显示全部 56 个民族。可按名称、文化专题或分类筛选。</p>
<form class="tw:flex tw:gap-2.5 tw:max-w-[590px] tw:my-[23px]" (submit)="search($event,keyword.value)"><label class="tw:sr-only" for="keyword">搜索民族或主题</label><input class="tw:min-w-0 tw:flex-1" id="keyword" #keyword [value]="q" maxlength="60" placeholder="搜索民族或主题，如「扎染」"><button class="button primary">搜索</button></form>
<div class="filters tw:flex tw:flex-wrap tw:gap-2 tw:my-4" aria-label="文化分类"><a routerLink="/ethnic-groups" [class.selected]="!cat && !q">全部 56 个</a><a *ngFor="let c of result?.categories" routerLink="/ethnic-groups" [queryParams]="{q:q||null,category:c.name}" [class.selected]="cat===c.name">{{c.name}} <small>{{c.total}}</small></a></div>
<p class="muted" role="status">{{message || (result ? '显示 '+result.total+' / 56 个民族'+(q || cat ? '（已筛选）' : '') : '正在加载…')}}</p>
<div class="tw:grid tw:grid-cols-1 tw:min-[591px]:grid-cols-2 tw:min-[901px]:grid-cols-3 tw:gap-[25px]"><museum-card *ngFor="let e of result?.items" [entry]="e"></museum-card></div>
<p *ngIf="result?.total===0">没有找到相关条目，可以试试别的关键词。</p>
<nav class="pager" *ngIf="result && result.total>result.size" aria-label="分页"><a *ngIf="result.page>1" routerLink="/ethnic-groups" [queryParams]="{q:q||null,category:cat||null,page:result.page-1}">上一页</a><span>第 {{result.page}} / {{pages}} 页</span><a *ngIf="result.page<pages" routerLink="/ethnic-groups" [queryParams]="{q:q||null,category:cat||null,page:result.page+1}">下一页</a></nav></section>`})
class CatalogPage {
  api=inject(Api); route=inject(ActivatedRoute); router=inject(Router);
  result?:Catalog; q=''; cat=''; message=''; request=0;
  get pages(){return this.result?Math.ceil(this.result.total/this.result.size):0;}
  ngOnInit(){this.route.queryParamMap.subscribe(async p=>{
    const request=++this.request;
    this.q=p.get('q')??''; this.cat=p.get('category')??''; this.message=''; this.result=undefined;
    const search=new URLSearchParams({q:this.q,page:p.get('page')??'1'});
    if(this.cat) search.set('category',this.cat);
    try {const result=await this.api.send<Catalog>('ethnic-groups?'+search); if(request===this.request) this.result=result;}
    catch(e){if(request===this.request) this.message=(e as Error).message;}
  });}
  search(e:Event,q:string){e.preventDefault(); void this.router.navigate(['/ethnic-groups'],{queryParams:{q:q.trim()||null,category:this.cat||null}});}
}

@Component({standalone:true,imports:[CommonModule,RouterLink],template:`
<section class="wrap page detail"><a class="text-link" routerLink="/ethnic-groups">← 民族索引</a>
<p *ngIf="!entry" role="status">{{message || '正在加载…'}}</p>
<ng-container *ngIf="entry as e"><p class="overline detail-label">{{e.name}} / {{e.category}}</p><h1>{{e.title}}</h1>
<p class="lede">{{e.summary}}</p><figure *ngIf="galleryFor(e) as gallery" class="culture-photo">
<ng-container *ngIf="photo(e) as image">
<div class="gallery-stage">
<img [src]="image.file" [alt]="image.caption">
<span class="gallery-count" *ngIf="gallery.length>1" aria-hidden="true">{{photoIndex+1}} / {{gallery.length}}</span>
<button *ngIf="gallery.length>1" type="button" class="gallery-nav previous" (click)="stepPhoto(-1)" aria-label="查看上一张图片">←</button>
<button *ngIf="gallery.length>1" type="button" class="gallery-nav next" (click)="stepPhoto(1)" aria-label="查看下一张图片">→</button>
</div>
<figcaption aria-live="polite">
<p class="gallery-caption">{{image.caption}}</p>
<p class="gallery-credit">图片：{{image.author}} · <a [href]="image.licenseUrl || image.link" target="_blank" rel="noopener">{{image.license}}</a> · <a [href]="image.link" target="_blank" rel="noopener">查看原图与来源：{{sourceSite(image.link)}} ↗</a></p>
</figcaption>
<div class="gallery-thumbs" *ngIf="gallery.length>1" role="group" aria-label="切换本条目图片">
<button type="button" class="gallery-thumb" *ngFor="let item of gallery; let i=index" (click)="selectPhoto(i)" [class.selected]="i===photoIndex" [attr.aria-label]="'查看第 '+(i+1)+' 张：'+item.caption" [attr.aria-pressed]="i===photoIndex">
<img [src]="item.file" alt="" loading="lazy">
<span class="thumb-index">{{i+1}}</span>
</button>
<span class="gallery-hint">点击图片切换 · {{gallery.length}} 张影像</span>
</div>
</ng-container>
</figure>

<section *ngIf="videoFor(e.name) as clip" class="detail-film">
  <h2>文化影像</h2>
  <video [src]="clip.file" [poster]="clip.poster" controls playsinline preload="none" [attr.aria-label]="clip.title"></video>
  <p class="gallery-caption">{{clip.title}} · {{clip.description}}</p>
  <p class="gallery-credit">{{clip.author}} · <a [href]="clip.source" target="_blank" rel="noopener">视频来源 ↗</a> · <a [href]="clip.licenseUrl || clip.source" target="_blank" rel="noopener">{{clip.license}}</a></p>
</section>

<h2>展馆介绍</h2><p class="article" *ngFor="let paragraph of paragraphs(e)">{{paragraph}}</p><p class="article article-links"><a class="text-link" [href]="reading(e)" target="_blank" rel="noopener">继续查阅：{{e.name}}条目 ↗</a> · <a class="text-link" href="https://www.ihchina.cn/" target="_blank" rel="noopener">中国非物质文化遗产网 ↗</a></p>
<div class="note-box" *ngIf="api.session().user; else loginPrompt">
  <button class="button outline" (click)="favorite()" [disabled]="busy">{{e.favorite?'取消收藏':'收藏条目'}}</button>
  <form (submit)="save($event,note.value)"><label for="note">我的参观笔记</label><textarea id="note" #note maxlength="320" required rows="4" [value]="e.note?.content || ''"></textarea><button class="button primary" [disabled]="busy">保存笔记</button></form>
</div><ng-template #loginPrompt><a class="button outline" routerLink="/login" [queryParams]="{next:'/ethnic-groups/'+e.id}">登录后收藏或记录笔记</a></ng-template>
<p *ngIf="message" role="status" class="feedback">{{message}}</p></ng-container></section>`})
class Detail {
  videoFor(name:string):VideoClip|undefined{return videos.find(clip=>clip.name===name);}
  api=inject(Api); route=inject(ActivatedRoute); entry?:Entry; message=''; busy=false; gallery:Photo[]=[]; photoIndex=0; reading=(e:Entry)=>'https://zh.wikipedia.org/wiki/'+encodeURIComponent(e.name); sequence=0;
  photo(e:Entry):Photo|undefined{return this.gallery[this.photoIndex];}
  galleryFor(e:Entry):Photo[]{return this.gallery;}
  sourceSite(link:string):string{try{const host=new URL(link).hostname.replace(/^www\./,'');return host==='commons.wikimedia.org'?'Wikimedia Commons':host==='m.thepaper.cn'?'澎湃新闻原文':host==='gswbj.gov.cn'?'甘肃省文化和旅游厅原文':host;}catch{return '原始来源';}}
  selectPhoto(index:number){if(index>=0&&index<this.gallery.length)this.photoIndex=index;}
  stepPhoto(step:number){const total=this.gallery.length;if(total>1)this.photoIndex=(this.photoIndex+step+total)%total;}
  paragraphs(e:Entry){return e.description.split(/\n\s*\n/).map(paragraph=>paragraph.trim()).filter(Boolean);}
  ngOnInit(){this.route.paramMap.subscribe(async p=>{const n=++this.sequence;this.entry=undefined;this.gallery=[];this.photoIndex=0;this.message='';try{const item=await this.api.send<Entry>('ethnic-groups/'+p.get('id'));if(n===this.sequence){this.gallery=getPhotos(item.name);this.photoIndex=0;this.entry=item;}}catch(e){if(n===this.sequence)this.message=(e as Error).message;}});}
  async favorite(){const e=this.entry;if(!e||this.busy)return;this.busy=true;try{await this.api.send('me/favorites/'+e.id,e.favorite?'DELETE':'PUT');e.favorite=!e.favorite;this.message=e.favorite?'已收藏':'已取消收藏';}catch(err){this.message=(err as Error).message;}finally{this.busy=false;}}
  async save(event:Event,content:string){event.preventDefault();const e=this.entry;if(!e||this.busy)return;this.busy=true;try{await this.api.send('me/notes/'+e.id,'PUT',{content});e.note={content:content.trim()};this.message='笔记已保存';}catch(err){this.message=(err as Error).message;}finally{this.busy=false;}}
}

@Component({standalone:true,imports:[CommonModule,RouterLink],template:`
<section class="wrap page"><p class="overline">个人展馆</p><h1>{{title}}</h1>
<p role="status" *ngIf="message">{{message}}</p><a class="text-link" *ngIf="!api.session().user" routerLink="/login">前往登录 ↗</a>
<ul class="resource-list"><li *ngFor="let e of entries"><div><a [routerLink]="['/ethnic-groups',e.id]">{{e.name}} · {{e.title}}</a><p>{{e.content || e.summary}}</p></div><button class="button outline" (click)="remove(e.id)" [disabled]="busy">{{isNotes?'删除笔记':'取消收藏'}}</button></li></ul>
<a *ngIf="empty" class="text-link" routerLink="/ethnic-groups">从民族索引开始参观 ↗</a></section>`})
class Personal {
  api=inject(Api); route=inject(ActivatedRoute); entries:Entry[]=[]; message='正在加载…'; busy=false; empty=false;
  isNotes=this.route.snapshot.routeConfig?.path==='my/notes'; resource=this.isNotes?'notes':'favorites'; title=this.isNotes?'参观笔记':'我的收藏';
  async ngOnInit(){try{this.entries=await this.api.send<Entry[]>('me/'+this.resource);this.sync();}catch(e){this.message=(e as Error).message;}}
  sync(){this.empty=this.entries.length===0;this.message=this.empty?(this.isNotes?'还没有参观笔记。':'还没有收藏。'):'';}
  async remove(id:number){if(this.busy||this.isNotes&&!confirm('删除这条笔记？'))return;this.busy=true;try{await this.api.send('me/'+this.resource+'/'+id,'DELETE');this.entries=this.entries.filter(e=>e.id!==id);this.sync();}catch(e){this.message=(e as Error).message;}finally{this.busy=false;}}
}

@Component({standalone:true,imports:[CommonModule,RouterLink],template:`
<section class="wrap page account"><p class="overline">个人展馆</p><h1>{{register?'注册':'登录'}}</h1>
<form (submit)="submit($event, username.value, password.value, confirmation.value)" novalidate>
<label for="username">账号</label>
<input id="username" name="username" #username autocomplete="username" autocapitalize="none" spellcheck="false" required
  placeholder="3–24 位英文字母、数字或下划线" [value]="initialName">
<label for="password">密码</label>
<input id="password" name="password" #password [type]="visible?'text':'password'"
  [attr.autocomplete]="register?'new-password':'current-password'" required placeholder="8–72 位，区分大小写"
  (input)="hasSpaces=password.value!==password.value.trim()">
<label for="confirm" [style.display]="register?null:'none'">确认密码</label>
<input id="confirm" name="confirm" #confirmation [type]="visible?'text':'password'" autocomplete="new-password"
  [style.display]="register?null:'none'" [disabled]="!register" placeholder="再次输入密码">
<button type="button" class="plain" style="margin:12px 12px 12px 0" (click)="visible=!visible" [attr.aria-pressed]="visible">{{visible?'隐藏密码':'显示密码'}}</button>
<p *ngIf="hasSpaces" class="feedback">{{register?'请去掉密码首尾的空格。':'密码首尾有空格，将按原样登录。'}}</p>
<p role="alert" class="feedback" *ngIf="message">{{message}}</p>
<button type="submit" class="button primary" [disabled]="busy">{{busy?'处理中…':register?'创建账号并登录':'登录'}}</button>
</form>
<p><a class="text-link" [routerLink]="register?'/login':'/register'" [state]="{accountName:username.value.trim()}" queryParamsHandling="preserve">{{register?'已有账号？前往登录':'没有账号？注册新账号'}}</a></p></section>`})
class Account {
  api=inject(Api);
  route=inject(ActivatedRoute);
  router=inject(Router);
  register=this.route.snapshot.routeConfig?.path==='register';
  initialName=typeof history.state?.accountName==='string' ? history.state.accountName : '';
  message='';
  visible=false;
  busy=false;
  hasSpaces=false;

  async submit(event:Event, rawName:string, password:string, confirmation:string){
    event.preventDefault();
    if(this.busy) return;
    const username=rawName.trim();
    if(!/^[A-Za-z0-9_]{3,24}$/.test(username)){
      this.message='账号请使用 3–24 位英文字母、数字或下划线。';
      return;
    }
    if([...password].length<8 || [...password].length>72){
      this.message='密码应为 8–72 位，请检查输入。';
      return;
    }
    if(this.register && password!==password.trim()){
      this.message='新密码首尾不能有空格，请修改后再注册。';
      return;
    }
    if(this.register && password!==confirmation){
      this.message='两次输入的密码不一致，请重新确认。';
      return;
    }
    this.busy=true;
    this.message='';
    let created=false;
    try {
      if(this.register){
        await this.api.send('users','POST',{username,password});
        created=true;
      }
      const login=await this.api.send<{username:string}>('sessions','POST',{username,password});
      await this.api.refresh();
      if(this.api.session().user?.username!==login.username){
        throw new Error('浏览器未保存本次登录状态，请允许本站使用 Cookie 后重新登录。');
      }
      const next=this.route.snapshot.queryParamMap.get('next');
      await this.router.navigateByUrl(next&&/^\/ethnic-groups\/\d+$/.test(next)?next:'/ethnic-groups');
    } catch(error){
      const reason=error instanceof TypeError?'连接失败，请确认展馆服务正在运行。':(error as Error).message;
      this.message=created?'账号已创建，无需再次注册。请前往登录。'+reason:reason;
    } finally {
      this.busy=false;
    }
  }
}

@Component({standalone:true,imports:[CommonModule,RouterLink],template:`
<section class="wrap page"><p class="overline">管理员</p><h1>展馆管理</h1><p role="status" class="feedback">{{message}}</p>
<div *ngIf="ready" class="admin-grid tw:grid tw:grid-cols-1 tw:min-[591px]:grid-cols-[1.4fr_1fr] tw:gap-8"><div><label for="pick">编辑民族条目</label><select id="pick" (change)="pick($any($event.target).value)"><option value="">选择条目…</option><option *ngFor="let e of entries" [value]="e.id">{{e.name}} · {{e.title}}</option></select>
<form *ngIf="entry as e" (submit)="save($event,title.value,category.value,summary.value,description.value)"><label for="title">专题标题</label><input id="title" #title required maxlength="48" [value]="e.title"><label for="category">分类</label><select id="category" #category [value]="e.category"><option *ngFor="let c of categories">{{c}}</option></select>
<label for="summary">简介</label><textarea id="summary" #summary required maxlength="140" rows="3" [value]="e.summary"></textarea><label for="description">正文</label><textarea id="description" #description required maxlength="3000" rows="9" [value]="e.description"></textarea><button class="button primary" [disabled]="busy">保存修改</button></form></div>
<div><h2>最近操作日志</h2><p *ngIf="logs.length===0">暂无编辑记录。</p><ul class="audit"><li *ngFor="let l of logs"><strong>{{l.actor}} · {{l.action}}</strong><span>{{l.target}} · {{l.created_at}} UTC</span></li></ul></div></div></section>`})
class Admin {
  api=inject(Api); entries:Entry[]=[]; entry?:Entry; categories:string[]=[]; logs:any[]=[]; message='正在加载…'; ready=false; busy=false; selection=0;
  async ngOnInit(){try{const logs=await this.api.send<any[]>('admin/audit-logs');const data=await this.api.send<Catalog>('ethnic-groups?size=56');this.entries=data.items;this.categories=data.categories.map(c=>c.name);this.logs=logs;this.ready=true;this.message='';}catch(e){this.message=(e as Error).message;}}
  async pick(id:string){const n=++this.selection;this.entry=undefined;this.message='';if(!id)return;try{const entry=await this.api.send<Entry>('ethnic-groups/'+id);if(n===this.selection)this.entry=entry;}catch(e){if(n===this.selection)this.message=(e as Error).message;}}
  async save(event:Event,title:string,category:string,summary:string,description:string){event.preventDefault();if(!this.entry||this.busy)return;const id=this.entry.id;this.busy=true;try{const edited=await this.api.send<Entry>('admin/ethnic-groups/'+id,'PATCH',{title,category,summary,description});this.entries=this.entries.map(e=>e.id===id?edited:e);if(this.entry?.id===id)this.entry=edited;this.logs=await this.api.send<any[]>('admin/audit-logs');this.message='已保存，操作已写入审计日志。';}catch(e){this.message=(e as Error).message;}finally{this.busy=false;}}
}

@Component({standalone:true,imports:[RouterLink],template:'<section class="wrap page"><h1>未找到该页面</h1><a class="text-link" routerLink="/">返回展馆首页</a></section>'})
class Missing {}

type GuessQuestion = {entry:Entry; photo:Photo; clue:string; choices:Entry[]};

function shuffle<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

@Component({standalone:true,imports:[RouterLink],template:`
<section class="wrap page guess-page">
  <header class="guess-intro">
    <p class="overline">馆内互动</p>
    <h1>猜民族</h1>
    <p>看图片，读线索，从四个选项中猜出对应的民族。每轮最多 10 题。</p>
  </header>
  @if (loading) {
    <p role="status">正在准备题目…</p>
  } @else if (message) {
    <p role="alert">{{message}}</p>
    <button type="button" class="button outline" (click)="load()">重试</button>
  } @else if (question; as item) {
    <div class="guess-progress">
      <span>第 {{index + 1}} / {{round.length}} 题</span>
      <progress [value]="index + (selected === null ? 0 : 1)" [max]="round.length" aria-label="已完成题数"></progress>
      <span>答对 {{score}} 题</span>
    </div>
    @for (current of [item]; track current.entry.id) {
      <div class="guess-panel">
        <figure class="guess-image">
          @if (imageMissing) {
            <p>图片暂时无法显示，请根据文字线索作答。</p>
          } @else {
            <img [src]="current.photo.file" alt="本题的文化图片线索" (error)="imageMissing = true">
          }
        </figure>
        <div class="guess-body">
          <h2 #prompt tabindex="-1">{{current.clue}}</h2>
          <div class="guess-options tw:grid tw:grid-cols-2 tw:gap-2.5" aria-label="民族选项" role="group">
            @for (choice of current.choices; track choice.id) {
              <button type="button" [disabled]="selected !== null" (click)="answer(choice.id)"
                [class.correct]="selected !== null && choice.id === current.entry.id"
                [class.wrong]="selected === choice.id && choice.id !== current.entry.id">{{choice.name}}</button>
            }
          </div>
          <p class="guess-feedback" aria-live="polite">{{feedback}}</p>
          @if (selected !== null) {
            <div class="guess-reveal">
              <p>{{current.photo.caption}} · <a [href]="current.photo.link" target="_blank" rel="noopener">图片来源 ↗</a></p>
              <div class="guess-actions tw:flex tw:flex-wrap tw:items-center tw:gap-x-[18px] tw:gap-y-3">
                <a class="text-link" [routerLink]="['/ethnic-groups', current.entry.id]">查看{{current.entry.name}}专题 ↗</a>
                <button #continueButton type="button" class="button primary" (click)="advance()">{{index + 1 === round.length ? '查看成绩' : '下一题'}}</button>
              </div>
            </div>
          }
        </div>
      </div>
    }
  } @else if (round.length) {
    <div class="guess-results">
      <h2 #prompt tabindex="-1">本轮答对 {{score}} / {{round.length}} 题</h2>
      <div class="guess-actions tw:flex tw:flex-wrap tw:items-center tw:gap-x-[18px] tw:gap-y-3">
        <button type="button" class="button primary" (click)="begin()">再玩一轮</button>
        <a class="text-link" routerLink="/ethnic-groups">返回民族索引 ↗</a>
      </div>
    </div>
  }
</section>`})
class GuessPage {
  api = inject(Api);
  @ViewChild('prompt') prompt?: ElementRef<HTMLElement>;
  @ViewChild('continueButton') continueButton?: ElementRef<HTMLButtonElement>;
  entries: {entry:Entry; photos:Photo[]; clue:string}[] = [];
  round: GuessQuestion[] = [];
  index = 0;
  score = 0;
  selected: number | null = null;
  loading = true;
  message = '';
  imageMissing = false;

  get question(): GuessQuestion | undefined { return this.round[this.index]; }

  get feedback(): string {
    if (this.selected === null || !this.question) return '';
    return this.selected === this.question.entry.id
      ? '答对了！' + this.question.entry.name
      : '正确答案是' + this.question.entry.name + '。';
  }

  ngOnInit() { void this.load(); }

  async load() {
    this.loading = true;
    this.message = '';
    try {
      const catalog = await this.api.send<Catalog>('ethnic-groups?size=56');
      this.entries = catalog.items.map(entry => ({
        entry,
        photos: getPhotos(entry.name),
        clue: entry.summary.split(entry.name).join('这个民族')
      })).filter(item => item.photos.length && item.clue.trim());
      if (this.entries.length < 4) throw new Error('题库不足');
      this.begin(false);
    } catch {
      this.message = '暂时无法加载题库，请重试。';
    } finally {
      this.loading = false;
    }
  }

  begin(focus = true) {
    this.round = shuffle(this.entries).slice(0, 10).map(item => {
      const otherEntries = shuffle(this.entries.filter(candidate => candidate !== item)).slice(0, 3);
      const choices = shuffle([item.entry, ...otherEntries.map(other => other.entry)]);
      return {entry:item.entry, photo:shuffle(item.photos)[0], clue:item.clue, choices};
    });
    this.index = 0;
    this.score = 0;
    this.selected = null;
    this.imageMissing = false;
    if (focus) this.focusPrompt();
  }

  answer(id: number) {
    if (this.selected !== null || !this.question?.choices.some(choice => choice.id === id)) return;
    this.selected = id;
    if (id === this.question.entry.id) this.score++;
    requestAnimationFrame(() => this.continueButton?.nativeElement.focus());
  }

  advance() {
    if (this.selected === null) return;
    this.index++;
    this.selected = null;
    this.imageMissing = false;
    this.focusPrompt();
  }

  private focusPrompt() {
    requestAnimationFrame(() => this.prompt?.nativeElement.focus({preventScroll:true}));
  }
}




@Component({selector:'museum-app',standalone:true,imports:[CommonModule,RouterOutlet,RouterLink,RouterLinkActive],template:`
<header class="site-head"><div class="wrap navbar">
<a class="brand" routerLink="/"><span class="brand-mark" aria-hidden="true">象</span><span>万象同源<small>民族文化数字展馆</small></span></a>
<nav aria-label="主菜单"><a *ngFor="let item of api.session().menu" [routerLink]="item.url" routerLinkActive="active" [routerLinkActiveOptions]="{exact:item.url==='/'}">{{item.label}}</a></nav>
<div class="account-links"><ng-container *ngIf="api.session().user as u; else anon"><span>{{u.username}}</span><button class="plain" (click)="logout()">退出</button></ng-container><ng-template #anon><a routerLink="/login">登录</a><a class="register" routerLink="/register">注册</a></ng-template></div>
</div></header><p *ngIf="message" class="wrap feedback" role="status">{{message}}</p>
<main><router-outlet></router-outlet></main>
<footer class="site-foot"><div class="wrap"><strong>万象同源</strong><span>民族文化数字展馆 · Web 课程项目</span><a routerLink="/ethnic-groups">民族索引 ↗</a></div></footer>`})
class App {
  api=inject(Api); router=inject(Router); message='';
  ngOnInit(){this.api.refresh().catch(e=>this.message=e.message);}
  async logout(){try{await this.api.send('sessions/current','DELETE');await this.api.refresh();await this.router.navigateByUrl('/');this.message='';}catch(e){this.message=(e as Error).message;}}
}

bootstrapApplication(App,{providers:[provideRouter([
  {path:'',component:Home,pathMatch:'full'},{path:'ethnic-groups',component:CatalogPage},{path:'ethnic-groups/:id',component:Detail},
  {path:'quiz',component:GuessPage,title:'猜民族 · 万象同源'},
  {path:'login',component:Account},{path:'register',component:Account},{path:'my/favorites',component:Personal},{path:'my/notes',component:Personal},
  {path:'admin/ethnic-groups',component:Admin},{path:'**',component:Missing}
])]}).catch(console.error);
