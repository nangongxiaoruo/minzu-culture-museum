import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';

test('资源路由、DTO 验证、用户隔离、权限、审计和持久化', {timeout:30000}, async () => {
  const directory=await mkdtemp(join(tmpdir(),'museum-test-'));
  let child, base, output;
  async function stop() {
    if(!child||child.exitCode!==null||child.signalCode!==null) return;
    const exited=new Promise(done=>child.once('exit',done));
    child.kill();
    await exited;
  }
  async function start() {
    child=spawn(process.execPath,['dist/main.js'],{env:{...process.env,PORT:'0',MUSEUM_DB:join(directory,'test.sqlite'),MUSEUM_ADMIN_NAME:'fixture_admin',MUSEUM_ADMIN_PASSWORD:'ExampleOnly_101',MUSEUM_SECURE_COOKIE:'false'},stdio:['ignore','pipe','pipe']});
    output='';
    base=await new Promise((done,fail)=>{
      child.once('error',fail);
      child.once('exit',code=>fail(new Error('Server exited: '+code+' '+output)));
      child.stderr.on('data',x=>output+=x);
      child.stdout.on('data',x=>{output+=x;const port=output.match(/127\.0\.0\.1:(\d+)/)?.[1];if(port)done('http://127.0.0.1:'+port);});
    });
  }
  async function call(path,status,{method='GET',body,cookie}={}) {
    const r=await fetch(base+path,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(cookie?{cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
    assert.equal(r.status,status,method+' '+path);
    assert.ok(r.headers.get('x-request-id'));
    let data=null;
    if(status!==204) data=r.headers.get('content-type')?.includes('json')?await r.json():await r.text();
    return {data,headers:r.headers};
  }
  const api=(path,status,opts)=>call('/api/'+path,status,opts);
  async function login(username,password) {
    const result=await api('sessions',200,{method:'POST',body:{username,password}});
    const native=result.headers.get('set-cookie');
    assert.match(native,/HttpOnly/i); assert.match(native,/SameSite=Strict/i);
    return native.split(';')[0];
  }
  try {
    await start();
    await api('health',200);
    assert.equal((await api('ethnic-groups',200)).data.total,56);
    const entry=(await api('ethnic-groups?q='+encodeURIComponent('扎染'),200)).data.items[0];
    assert.ok(entry);
    await call('/ethnic-groups/'+entry.id,200);
    await call('/quiz',200);
    await api('ethnic-groups?page=0',400);
    await api('ethnic-groups?size=57',400);
    await api('ethnic-groups?unexpected=x',400);
    await api('ethnic-groups/not-a-number',400);
    await api('ethnic-groups/999',404);
    await api('me/favorites',401);
    assert.equal((await api('users/me',200)).data.menu.length,3);
    assert.ok((await api('users/me',200)).data.menu.some(item=>item.url==='/quiz'));
    const creds={username:'test_member',password:'TestOnly_101'};
    await api('users',400,{method:'POST',body:{...creds,role:'admin'}});
    await api('users',201,{method:'POST',body:creds});
    await api('users',409,{method:'POST',body:creds});
    const other={username:'  visitor_two  ',password:'Second_2027'};
    await api('users',400,{method:'POST',body:{...other,password:other.password+' '}});
    await api('users',201,{method:'POST',body:other});
    await api('users',409,{method:'POST',body:{username:'VISITOR_TWO',password:'Different_2027'}});
    const second=await login('visitor_two',other.password);
    assert.equal((await api('users/me',200,{cookie:second})).data.user.username,'visitor_two');
    await api('sessions/current',204,{method:'DELETE',cookie:second});
    await api('sessions',401,{method:'POST',body:{...other,password:other.password+' '}});
    const again=await login('  VISITOR_TWO  ',other.password);
    assert.equal((await api('users/me',200,{cookie:again})).data.user.username,'visitor_two');
    const cookie=await login(creds.username,creds.password);
    assert.equal((await api('users/me',200,{cookie})).data.menu.length,5);
    assert.ok((await api('users/me',200,{cookie})).data.menu.some(item=>item.url==='/quiz'));
    await api('admin/audit-logs',403,{cookie});
    const id=entry.id;
    await api('me/favorites/'+id,204,{method:'PUT',cookie});
    await api('me/favorites/'+id,204,{method:'PUT',cookie});
    assert.equal((await api('me/favorites',200,{cookie})).data.length,1);
    await api('me/notes/'+id,400,{method:'PUT',cookie,body:{content:'  '}});
    await api('me/notes/'+id,204,{method:'PUT',cookie,body:{content:'我的新笔记'}});
    assert.equal((await api('ethnic-groups/'+id,200,{cookie})).data.note.content,'我的新笔记');
    assert.equal((await api('ethnic-groups/'+id,200)).data.note,null);
    assert.equal((await api('ethnic-groups/'+id,200,{cookie:again})).data.note,null);
    const admin=await login('fixture_admin','ExampleOnly_101');
    assert.equal((await api('users/me',200,{cookie:admin})).data.menu.length,6);
    assert.ok((await api('users/me',200,{cookie:admin})).data.menu.some(item=>item.url==='/quiz'));
    assert.equal((await api('me/favorites',200,{cookie:admin})).data.length,0);
    await api('admin/ethnic-groups/'+id,200,{method:'PATCH',cookie:admin,body:{title:'更新后的蓝与白',category:'工艺',summary:'新的展馆简介',description:'供自动化验证的条目内容。'}});
    assert.equal((await api('admin/audit-logs',200,{cookie:admin})).data[0].actor,'fixture_admin');
    await stop();
    await start();
    assert.equal((await api('ethnic-groups/'+id,200)).data.title,'更新后的蓝与白');
    assert.equal((await api('me/notes',200,{cookie})).data.length,1);
    await api('me/notes/'+id,204,{method:'DELETE',cookie});
    await api('me/favorites/'+id,204,{method:'DELETE',cookie});
    await api('sessions/current',204,{method:'DELETE',cookie});
    await api('me/favorites',401,{cookie});
  } finally {
    await stop();
    await rm(directory,{recursive:true,force:true});
  }
});
