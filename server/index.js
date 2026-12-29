import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import {auth} from './auth.js'
import {notes} from './notes.js'
import {files} from './files.js'
import schema from '../migrations/0001.sql'
const app=new Hono(),api=new Hono()
let ready
app.use('*',async(c,next)=>{
 await next()
 c.header('X-Content-Type-Options','nosniff')
 c.header('Referrer-Policy','no-referrer')
 if(c.req.path.startsWith('/api/')) c.header('Cache-Control','private, no-store')
 else c.header('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
})
app.onError((e,c)=>e instanceof HTTPException?c.json({error:e.message},e.status):c.json({error:'请求处理失败'},e instanceof SyntaxError?400:500))
api.use('*',async(c,next)=>{
 ready??=c.env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='notes'").first().then(row=>row||c.env.DB.batch(schema.trim().split('\n').map(line=>c.env.DB.prepare(line)))).then(()=>c.env.DB.prepare('CREATE TABLE IF NOT EXISTS account (id INTEGER PRIMARY KEY, salt TEXT NOT NULL, digest TEXT NOT NULL)').run()).catch(e=>{ready=undefined;throw e})
 await ready
 await next()
})
auth(api);notes(api);files(api)
app.route('/api',api)
app.get('*',c=>{
 if(c.req.path.startsWith('/api/'))return c.json({error:'不存在'},404)
 const page=c.req.path==='/'||c.req.path==='/explore'||c.req.path.startsWith('/s/')
 return c.env.ASSETS.fetch(new Request(new URL(page?'/index.html':c.req.path,c.req.url),c.req.raw))
})
export default app
