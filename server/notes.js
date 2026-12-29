import {query,check} from './auth.js'
const view=row=>({...row,pinned:Boolean(row.pinned)})
function content(text){check(typeof text==='string' && text.trim() && text.length<=100000);return text}
export function notes(api){
 for(const [path,filter] of [['notes',''],['public',"WHERE state='normal' AND visibility='public'"]]){
  api.get('/'+path,async c=>c.json((await query(c,'SELECT * FROM notes '+filter+' ORDER BY pinned DESC,created DESC').all()).results.map(view)))
 }
 api.get('/share/:share',async c=>{
  const row=await query(c,"SELECT * FROM notes WHERE share=? AND state='normal' AND visibility IN ('public','link')",c.req.param('share')).first()
  check(row,404,'分享不存在');return c.json(view(row))
 })
 api.post('/notes',async c=>{
  const {content:text,created}=await c.req.json(),now=Date.now()
  const stamp=Number.isSafeInteger(created)&&created>0&&created<=now?created:now
  const row=await query(c,'INSERT INTO notes(id,content,share,created,updated) VALUES(?,?,?,?,?) RETURNING *',crypto.randomUUID(),content(text),crypto.randomUUID(),stamp,now).first()
  return c.json(view(row),201)
 })
 api.patch('/notes/:id',async c=>{
  const id=c.req.param('id'),data=await c.req.json()
  const old=await query(c,'SELECT * FROM notes WHERE id=?',id).first();check(old,404)
  const {state,visibility,pinned,updated}= {...view(old),...data}
  check(['normal','archived','trash'].includes(state)&&['private','link','public'].includes(visibility)&&typeof pinned==='boolean')
  check(updated===old.updated,409,'版本冲突')
  const share=visibility!==old.visibility||state!==old.state?crypto.randomUUID():old.share
  const row=await query(c,'UPDATE notes SET content=?,pinned=?,state=?,visibility=?,share=?,updated=? WHERE id=? AND updated=? RETURNING *',content(data.content??old.content),Number(pinned),state,visibility,share,Math.max(Date.now(),updated+1),id,updated).first()
  check(row,409,'版本冲突');return c.json(view(row))
 })
 api.get('/notes/:id/history',async c=>c.json((await query(c,'SELECT content,created FROM history WHERE note=? ORDER BY created DESC',c.req.param('id')).all()).results))
 api.delete('/notes/:id',async c=>{
  check(await query(c,"DELETE FROM notes WHERE id=? AND state='trash' RETURNING id",c.req.param('id')).first(),409,'请先移至回收站')
  return c.json({ok:true})
 })
}
