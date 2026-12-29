import {getCookie,setCookie,deleteCookie} from 'hono/cookie'
import {HTTPException} from 'hono/http-exception'
export function check(ok,status=400,message='请求无效') { if(!ok) throw new HTTPException(status,{message}) }
export const query=(c,sql,...params)=>c.env.DB.prepare(sql).bind(...params)
const random=()=>crypto.randomUUID()+crypto.randomUUID()
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('')
const cookie='__Host-memos'
const opts={httpOnly:true,secure:true,sameSite:'Strict',path:'/'}
const lifetime=30*86400
const profile=c=>query(c,'SELECT salt,digest FROM account WHERE id=1').first()
async function derive(password,salt){
 const enc=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256)
 return btoa(String.fromCharCode(...new Uint8Array(bits)))
}
async function issue(c,name,kind){
 const token=random(), expires=kind==='session'?Date.now()+lifetime*1000:0
 await query(c,'INSERT INTO tokens VALUES(?,?,?,?,?)',crypto.randomUUID(),name,await hash(token),expires,kind).run()
 return token
}
export function auth(api){
 api.use('*',async(c,next)=>{
  const origin=c.req.header('Origin')
  check(!origin||origin===new URL(c.req.url).origin,403,'来源不允许')
  if(c.req.path.endsWith('/login') && c.req.method==='POST')return next()
  const bearer=c.req.header('Authorization')?.match(/^Bearer (.+)$/)?.[1]
  const token=bearer||getCookie(c,cookie)
  const user=token && await query(c,'SELECT id,kind FROM tokens WHERE digest=? AND kind=? AND (expires=0 OR expires>?) AND (kind=\'api\' OR name=COALESCE((SELECT salt FROM account WHERE id=1),\'web\'))',await hash(token),bearer?'api':'session',Date.now()).first()
  c.set('user',user)
  if(!/^\/api\/(me$|share\/|public$|files\/)/.test(c.req.path)||c.req.method!=='GET')check(user,401,'需要登录')
  if(c.req.path.startsWith('/api/tokens'))check(user?.kind==='session',403,'需网页登录')
  await next()
 })
 api.get('/me',async c=>c.json({ok:!!c.get('user'),attachments:!!c.env.FILES,firstLogin:c.get('user')?.kind==='session' && !(await profile(c))}))
 api.post('/setup-password',async c=>{
  check(c.get('user').kind==='session',403)
  const {password}=await c.req.json()
  check(typeof password==='string'&&password.trim().length>=12&&password.length<=128&&password!==c.env.MEMOS_PASSWORD,400,'请换一个新密码')
  const salt=crypto.randomUUID(),digest=await derive(password,salt)
  const saved=await query(c,'INSERT OR IGNORE INTO account VALUES(1,?,?) RETURNING id',salt,digest).first()
  check(saved,409,'已设置密码')
  await query(c,"DELETE FROM tokens WHERE kind='session' AND name='web'").run()
  deleteCookie(c,cookie,opts)
  return c.json({ok:true})
 })
 api.post('/login',async c=>{
  const {username,password}=await c.req.json()
  const account=c.env.MEMOS_USERNAME||'admin'
  check(typeof password==='string'&&password.length<=512)
  const ip=c.req.header('CF-Connecting-IP')||'local', now=Date.now()
  const row=await query(c,'INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET count=CASE WHEN expires<? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END RETURNING count',ip,now+300000,now,now).first()
  check(row.count<=10,429,'请稍后再试')
  const saved=await profile(c)
  const a=saved?await derive(password,saved.salt):await hash(password),b=saved?saved.digest:await hash(c.env.MEMOS_PASSWORD||'admin')
  check(username===account&&![...a].reduce((v,ch,i)=>v|(ch.charCodeAt(0)^b.charCodeAt(i)),0),401,'用户名或密码错误')
  await c.env.DB.batch([query(c,'DELETE FROM attempts WHERE ip=? OR expires<?',ip,now),query(c,'DELETE FROM tokens WHERE expires>0 AND expires<?',now)])
  setCookie(c,cookie,await issue(c,saved?.salt||'web','session'),{...opts,maxAge:lifetime})
  return c.json({ok:true})
 })
 api.post('/logout',async c=>{
  await query(c,"DELETE FROM tokens WHERE id=? AND kind='session'",c.get('user').id).run()
  deleteCookie(c,cookie,opts);return c.json({ok:true})
 })
 api.get('/tokens',async c=>c.json((await query(c,"SELECT id,name FROM tokens WHERE kind='api'").all()).results))
 api.post('/tokens',async c=>{
  const {name}=await c.req.json();check(typeof name==='string'&&name.trim()&&name.length<=100)
  return c.json({token:await issue(c,name,'api')})
 })
 api.delete('/tokens/:id',async c=>{
  await query(c,"DELETE FROM tokens WHERE id=? AND kind='api'",c.req.param('id')).run();return c.json({ok:true})
 })
}
