import {query,check} from './auth.js'
const url=id=>'/api/files/'+id
export function files(api){
 api.get('/files',async c=>c.json((await query(c,'SELECT id,name,size FROM files ORDER BY created DESC').all()).results.map(f=>({...f,url:url(f.id)}))))
 api.post('/files',async c=>{
  const size=Number(c.req.header('Content-Length'))
  check(size>0&&size<=20*1024*1024,413,'附件上限 20 MiB')
  const id=crypto.randomUUID(),name=decodeURIComponent(c.req.header('X-Filename')||'file').slice(0,240)
  const type=c.req.header('Content-Type')||'application/octet-stream'
  await c.env.FILES.put(id,c.req.raw.body)
  try{await query(c,'INSERT INTO files VALUES(?,?,?,?,?)',id,name,size,type,Date.now()).run()}
  catch(e){await c.env.FILES.delete(id);throw e}
  return c.json({id,name,size,url:url(id)},201)
 })
 api.get('/files/:id',async c=>{
  const id=c.req.param('id');check(/^[a-f0-9-]{36}$/.test(id),404)
  if(!c.get('user'))check(await query(c,"SELECT 1 FROM notes WHERE state='normal' AND visibility IN ('public','link') AND instr(content,?)>0 LIMIT 1",url(id)).first(),404)
  const meta=await query(c,'SELECT * FROM files WHERE id=?',id).first();check(meta,404)
  const obj=await c.env.FILES.get(id);check(obj,404)
  const image=/^image\/(png|jpeg|gif|webp|avif)$/.test(meta.type)
  return c.body(obj.body,200,{'Content-Type':image?meta.type:'application/octet-stream','Content-Disposition':(image?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(meta.name),'Content-Security-Policy':"default-src 'none'; sandbox"})
 })
 api.delete('/files/:id',async c=>{
  const id=c.req.param('id');check(/^[a-f0-9-]{36}$/.test(id))
  await c.env.FILES.delete(id);await query(c,'DELETE FROM files WHERE id=?',id).run();return c.json({ok:true})
 })
}
