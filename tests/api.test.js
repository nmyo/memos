import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import app from '../build/worker.js'

test('session, notes, versions, shares, attachments, tokens and isolation',async()=>{
 const db=new DatabaseSync(':memory:')
 const prepare=sql=>{
  const stmt=()=>db.prepare(sql)
  let values=[]
  const obj={bind(...args){values=args;return obj},run:()=>stmt().run(...values),first:()=>Promise.resolve(stmt().get(...values)),all:()=>({results:stmt().all(...values)})}
  return obj
 }
 const files=new Map()
 const env={DB:{prepare,batch:xs=>xs.map(x=>x.run())},FILES:{put:async(id,stream)=>files.set(id,await new Response(stream).text()),get:id=>({body:files.get(id)}),delete:id=>files.delete(id)},MEMOS_PASSWORD:crypto.randomUUID()}
 let cookie=''
 async function call(path,method='GET',body,status=200,headers={cookie}){
  const r=await app.fetch(new Request('https://example.org/api/'+path,{method,headers,body:typeof body==='string'?body:JSON.stringify(body)}),env)
  assert.equal(r.status,status,method+' '+path+' returned '+r.status)
  if(path==='login'&&status===200)cookie=r.headers.get('set-cookie').split(';')[0]
  return r.headers.get('content-type')?.includes('json')?r.json():r.text()
 }
 const guest=(p,status)=>call(p,'GET',undefined,status,{})
 await guest('notes',401)
 const credentials={username:'admin',password:'admin'}
 const configured=env.MEMOS_PASSWORD
 delete env.MEMOS_PASSWORD
 await call('login','POST',credentials)
 await call('logout','POST')
 env.MEMOS_PASSWORD=configured
 await call('login','POST',credentials,401)
 await call('login','POST',{username:'wrong',password:configured},401)
 await call('login','POST',{username:'admin',password:configured})
 assert.equal((await call('me')).firstLogin,true)
 await call('setup-password','POST',{password:'short'},400)
 const replacement={username:'admin',password:crypto.randomUUID()}
 await call('setup-password','POST',replacement)
 await call('notes','GET',undefined,401)
 await call('login','POST',{username:'admin',password:configured},401)
 await call('login','POST',replacement)
 assert.equal((await call('me')).firstLogin,false)
 await call('setup-password','POST',{password:crypto.randomUUID()},409)
 const f=await call('files','POST','abc',201,{cookie,'content-length':'3','x-filename':'demo'})
 await guest('files/'+f.id,404)
 const n=await call('notes','POST',{content:'v1'},201)
 await guest('share/'+n.share,404)
 const path='notes/'+n.id
 const link=await call(path,'PATCH',{visibility:'link',content:f.url,updated:n.updated})
 await call(path,'PATCH',{content:'stale',updated:n.updated},409)
 assert.equal((await call(path+'/history'))[0].content,'v1')
 assert.equal((await guest('share/'+link.share,200)).content,f.url)
 assert.equal(await guest('files/'+f.id,200),'abc')
 assert.equal((await guest('public',200)).length,0)
 await call(path,'PATCH',{visibility:'public'})
 await guest('share/'+link.share,404)
 assert.equal((await guest('public',200)).length,1)
 await call(path,'DELETE',undefined,409)
 await call(path,'PATCH',{state:'trash'});await guest('files/'+f.id,404)
 await call(path,'DELETE');await call('files/'+f.id,'DELETE')
 const key=await call('tokens','POST',{name:'test'})
 const headers={Authorization:'Bearer '+key.token}
 await call('notes','GET',undefined,200,headers)
 await call('tokens','GET',undefined,403,headers)
 await call('tokens/'+(await call('tokens'))[0].id,'DELETE')
 await call('notes','GET',undefined,401,headers)
 await call('logout','POST');await call('notes','GET',undefined,401)
})
