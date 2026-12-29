<script setup lang="ts">
import {ref,computed,watch,nextTick} from 'vue'
import {Sun,Moon,Settings,Search,Pin,Paperclip,ArrowUp,Shuffle,Archive,Trash2,NotebookPen,CalendarDays,ChevronDown,Compass,SearchX,Ellipsis,Globe,ChevronLeft,ChevronRight,Lock,Link2,X,Eye,PenLine} from 'lucide-vue-next'
import Markdown from './Markdown.vue'
type Note={id:string,content:string,pinned:boolean,state:'normal'|'archived'|'trash',visibility:'private'|'public'|'link',share:string,created:number,updated:number}
type Item={name:string,id:string,url?:string,size?:number}
const wide=matchMedia('(min-width:761px)').matches
const route=location.pathname, explore=/^\/explore\/?$/.test(route), shared=route.startsWith('/s/'), guest=explore||shared
const pages={normal:'随手记',archived:'归档',trash:'回收站'}, vis={private:'私密',link:'链接分享',public:'公开'}
const page=ref<Note['state']>('normal'), notes=ref<Note[]>([]), ready=ref(false), auth=ref(false), attachments=ref(false), username=ref(''), password=ref(''), message=ref(''), busy=ref(false)
const dark=ref(localStorage.theme?localStorage.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches)
watch(dark,v=>{document.documentElement.classList.toggle('dark',v);localStorage.theme=v?'dark':'light'},{immediate:true})
const query=ref(''),tag=ref(''),date=ref(''),limit=ref(40),month=ref(new Date()),dialog=ref(''), selected=ref<Note>(), history=ref<Pick<Note,'created'|'content'>[]>([]),items=ref<Item[]>([]),secret=ref(''),name=ref('')
const draft=ref(''),editing=ref<Note>(),preview=ref(false),box=ref<HTMLTextAreaElement>(),picker=ref<HTMLInputElement>(),uploads=ref(0)
let timer:number
function notify(s:string){message.value=s;clearTimeout(timer);timer=window.setTimeout(()=>message.value='',4500)}
async function api(path:string,method='GET',data?:unknown){
 const file=data instanceof File
 const r=await fetch('/api/'+path,{method,cache:'no-store',redirect:'error',headers:file?{'X-Filename':encodeURIComponent(data.name)}:{'Content-Type':'application/json'},body:file?data:JSON.stringify(data)})
 if(r.status===401&&!guest&&auth.value){auth.value=false;notes.value=[];close()}
 if(!r.ok&&path==='setup-password'&&r.status===400)throw Error('请使用与初始密码不同的新密码')
 if(!r.ok)throw Error(r.status===409?'版本冲突，请复制草稿并刷新后重试':r.status===401?'请检查用户名和密码或重新登录':r.status===404?'内容不存在或分享已关闭':'请求失败（'+r.status+'）')
 return r.json()
}
async function run(fn:()=>Promise<void>){if(busy.value)return;busy.value=true;try{await fn()}catch(e){notify(e instanceof Error?e.message:'操作失败')}finally{busy.value=false;ready.value=true}}
const firstLogin=ref(false),newPassword=ref(''),confirmPassword=ref('')
async function setupPassword(){
 if(newPassword.value!==confirmPassword.value)return notify('两次输入的密码不一致')
 if(newPassword.value.trim().length<12)return notify('请使用至少 12 位新密码')
 try{await api('setup-password','POST',{password:newPassword.value})}
 catch(e){if(!auth.value)firstLogin.value=false;throw e}
 newPassword.value=confirmPassword.value=''
 firstLogin.value=auth.value=false;notes.value=[];notify('密码已更新，请重新登录')
}
async function load(){
 if(guest){notes.value=explore?await api('public'):[await api('share/'+encodeURIComponent(route.split('/')[2]))];return}
 const me=await api('me');if(!me.ok)return
 firstLogin.value=!!me.firstLogin;attachments.value=me.attachments;notes.value=await api('notes');auth.value=true;editing.value=undefined;draft.value=sessionStorage.memo||''
}
run(load)
async function login(){try{await api('login','POST',{username:username.value,password:password.value});await load()}finally{password.value=''}}
async function logout(){await api('logout','POST');for(const k of Object.keys(sessionStorage))if(k==='memo'||k.startsWith('nyan-edit:'))sessionStorage.removeItem(k);location.replace('/')}
const editKey=(n:Note)=>`nyan-edit:${n.id}:${n.updated}`
watch(draft,v=>{if(!editing.value)sessionStorage.memo=v;else if(v!==editing.value.content)sessionStorage.setItem(editKey(editing.value),v);else sessionStorage.removeItem(editKey(editing.value))},{flush:'sync'})
const tags=(n:Note)=>[...new Set(Array.from(n.content.matchAll(/(?:^|\s)#([\p{L}\p{N}_/-]+)/gu),m=>m[1]))]
const day=(t:number)=>new Date(t).toLocaleDateString('sv-SE'), stamp=(t:number)=>new Date(t).toLocaleString('zh-CN',{hour12:false})
const base=computed(()=>notes.value.filter(n=>guest||n.state===page.value))
const counts=computed(()=>{const map=new Map<string,number>();for(const n of base.value)for(const t of tags(n))map.set(t,(map.get(t)||0)+1);return [...map].sort((a,b)=>b[1]-a[1])})
const list=computed(()=>base.value.filter(n=>(!date.value||day(n.created)===date.value)&&(!tag.value||tags(n).includes(tag.value))&&n.content.toLowerCase().includes(query.value.trim().toLowerCase())).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.created-a.created))
watch([page,date,tag,query],()=>limit.value=40)
function reset(p=page.value){page.value=p;date.value=tag.value=query.value=''}
function shift(i:number){month.value=new Date(month.value.getFullYear(),month.value.getMonth()+i,1)}
const calendar=computed(()=>{const y=month.value.getFullYear(),m=month.value.getMonth(),map=new Map<string,number>();for(const n of base.value){const d=day(n.created);map.set(d,(map.get(d)||0)+1)}return Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{const t=new Date(y,m,i+1),d=day(+t);return {d,count:map.get(d)||0,col:i?undefined:(t.getDay()+6)%7+1}})})
const path=(n:Note)=>'notes/'+encodeURIComponent(n.id)
function close(){dialog.value=secret.value='';items.value=[];selected.value=undefined;history.value=[]}
function open(n:Note,title='笔记操作'){selected.value=n;dialog.value=title}
async function patch(n:Note,changes:Partial<Note>){const saved:Note=await api(path(n),'PATCH',{...changes,updated:n.updated});notes.value=notes.value.map(x=>x.id===n.id?saved:x);return saved}
async function change(n:Note,changes:Partial<Note>){if(changes.visibility&&changes.visibility!=='private'&&!confirm('将共享正文及其中的附件，确定继续？'))return;if(changes.content!==undefined&&!confirm('用此历史版本替换当前正文？'))return;const saved=await patch(n,changes);if(changes.visibility)open(saved);else close()}
async function destroy(n:Note){if(!confirm('永久删除这条笔记？无法撤销。'))return;await api(path(n),'DELETE');notes.value=notes.value.filter(x=>x.id!==n.id);close()}
async function versions(n:Note){history.value=await api(path(n)+'/history');open(n,'历史版本')}
function edit(n?:Note){if(uploads.value||busy.value)return;if(editing.value){if(!confirm('放弃当前编辑？'))return;sessionStorage.removeItem(editKey(editing.value))}editing.value=n;draft.value=n?(sessionStorage.getItem(editKey(n))??n.content):sessionStorage.memo||'';preview.value=false;close();nextTick(()=>{box.value?.focus();window.scrollTo(0,0)})}
async function save(){const content=draft.value;if(!content.trim()||uploads.value)return
 if(editing.value){if(editing.value.visibility!=='private'&&!confirm('这条笔记正在分享，保存后他人可见。继续？'))return;await patch(editing.value,{content});sessionStorage.removeItem(editKey(editing.value));editing.value=undefined;draft.value=sessionStorage.memo||''}
 else{notes.value.unshift(await api('notes','POST',{content}));draft.value='';reset('normal')}
 preview.value=false;notify('已保存')}
async function upload(files:FileList|null){if(!attachments.value||!files?.length||busy.value||uploads.value)return;const batch=Array.from(files);uploads.value++;preview.value=false
 try{for(const file of batch){const f=await api('files','POST',file);if(!/^\/api\/files\/[\w-]+$/.test(f.url))throw Error();const el=box.value,a=el?.selectionStart??draft.value.length,b=el?.selectionEnd??a,s=`\n${file.type.startsWith('image/')?'!':''}[${String(f.name).replace(/[^\p{L}\p{N} ._-]/gu,'_')}](${f.url})\n`;draft.value=draft.value.slice(0,a)+s+draft.value.slice(b);await nextTick();el?.setSelectionRange(a+s.length,a+s.length)}}catch{notify('上传失败，请检查文件大小及格式')}finally{uploads.value--;if(picker.value)picker.value.value=''}}
function paste(e:ClipboardEvent){if(e.clipboardData?.files.length){e.preventDefault();upload(e.clipboardData.files)}}
async function copy(s:string){try{await navigator.clipboard.writeText(s);notify('已复制')}catch{notify('请手动选择复制')}}
const shareUrl=computed(()=>location.origin+'/s/'+encodeURIComponent(selected.value?.share||''))
async function manage(kind:string){items.value=await api(kind);dialog.value=kind}
async function createToken(){const res=await api('tokens','POST',{name:name.value.trim()});name.value='';secret.value=res.token;await manage('tokens')}
async function removeItem(i:Item){const kind=dialog.value;if(!confirm(kind==='files'?'删除后引用此附件的笔记会失效，继续？':'确认吊销此令牌？'))return;await api(kind+'/'+encodeURIComponent(i.id),'DELETE');secret.value='';await manage(kind)}
function download(json:boolean){if(!confirm('导出包含私密、归档及回收站笔记，不含附件文件。请妥善保存。'))return;const data=json?JSON.stringify(notes.value,null,2):notes.value.map(n=>`## ${stamp(n.created)} · ${pages[n.state]}\n\n${n.content}`).join('\n\n---\n\n');const a=document.createElement('a');a.download='memos-'+day(Date.now())+(json?'.json':'.md');a.href=URL.createObjectURL(new Blob([data],{type:'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
async function importData(el:HTMLInputElement){const f=el.files?.[0];el.value='';if(!f)return;let data;try{data=JSON.parse(await f.text())}catch{return notify('无法读取 JSON 文件')} if(!Array.isArray(data)||!data.every(n=>typeof n?.content==='string'&&n.content.trim()))return notify('需要包含 content 的笔记数组');if(!confirm(`追加 ${data.length} 条私密笔记？保留时间、置顶和归档/回收站状态，不去重。`))return;let done=0;try{for(const n of data){const saved=await api('notes','POST',{content:n.content,created:Number.isSafeInteger(n.created)?n.created:undefined});notes.value.unshift(saved);done++;if(n.pinned===true||['trash','archived'].includes(n.state))await patch(saved,{pinned:n.pinned===true,state:['trash','archived'].includes(n.state)?n.state:'normal'})}}finally{alert(`已新增 ${done} 条`)}}
const empty=computed(()=>{
 if(shared)return [Link2,'无法查看这条笔记','链接可能已失效，或作者已关闭分享。']
 if(date.value||tag.value||query.value)return [SearchX,'没有匹配的笔记','试试其他关键词，或清除筛选条件。']
 if(explore)return [Compass,'广场还很安静','公开的笔记会出现在这里。']
 if(page.value==='trash')return [Trash2,'回收站是空的','移入回收站的笔记可以在这里还原。']
 if(page.value==='archived')return [Archive,'还没有归档','把暂时用不到的笔记收在这里。']
 return [NotebookPen,'从一句话开始','记下一个念头，加上 #标签，方便日后找回。']
})
</script>
<template>
<header><div class="row"><a href="/" class="brand"><img src="/nyan.svg" width="32" alt="">memos</a><span class="grow"/><a href="/explore" title="公开广场"><Compass/> 广场</a><button title="切换主题" @click="dark=!dark"><Sun v-if="dark"/><Moon v-else/></button><button v-if="auth" :disabled="busy||!!uploads" title="设置" @click="dialog='设置'"><Settings/></button></div></header>
<Transition name="swap" mode="out-in">
<section v-if="!ready" key="loading" class="center">正在加载…</section>
<form v-else-if="!guest&&!auth" key="login" class="login" @submit.prevent="run(login)"><img src="/nyan.svg" width="58" alt=""><h2>欢迎回来</h2><p>登录 memos，继续记录你的日常。</p><input v-model="username" aria-label="用户名" placeholder="用户名" autocomplete="username" autocapitalize="none" required><input v-model="password" type="password" aria-label="访问密码" placeholder="访问密码" autocomplete="current-password" required><button class="primary" :disabled="busy">{{busy?'正在登录…':'登录'}}</button></form>
<form v-else-if="firstLogin" key="first-login" class="login" @submit.prevent="run(setupPassword)">
<img src="/nyan.svg" width="58" alt=""><h2>设置新密码</h2><p>首次登录，请修改初始密码，保护你的私人笔记。</p>
<input v-model="newPassword" type="password" aria-label="新密码" placeholder="新密码，至少 12 位" autocomplete="new-password" required minlength="12" maxlength="128">
<input v-model="confirmPassword" type="password" aria-label="确认新密码" placeholder="再次输入新密码" autocomplete="new-password" required maxlength="128">
<button class="primary" :disabled="busy">保存并重新登录</button>
<button type="button" :disabled="busy" @click="firstLogin=false;newPassword=confirmPassword=''">稍后提醒</button></form>
<main v-else key="main" :class="{shared}">
<aside v-if="!shared">
<nav v-if="auth"><button v-for="(label,key) in pages" :class="{active:page===key}" @click="reset(key as Note['state'])"><component :is="key==='normal'?NotebookPen:key==='trash'?Trash2:Archive"/>{{label}}<small>{{notes.filter(n=>n.state===key).length}}</small></button></nav>
<details :open="wide"><summary><CalendarDays/>记录日历<small>已记录 {{new Set(base.map(n=>day(n.created))).size}} 天</small><ChevronDown/></summary><div class="row"><button aria-label="上个月" @click="shift(-1)"><ChevronLeft/></button><b>{{month.getFullYear()}} 年 {{month.getMonth()+1}} 月</b><button aria-label="下个月" @click="shift(1)"><ChevronRight/></button></div><div class="grid"><small v-for="d in '一二三四五六日'">{{d}}</small><button v-for="(d,i) in calendar" :title="`${d.d} · ${d.count} 条`" :style="{gridColumn:d.col}" :class="{chosen:d.d===date}" :data-level="Math.min(4,d.count)" @click="date=date===d.d?'':d.d">{{i+1}}</button></div></details>
<div class="tags"><button v-for="[t,num] in counts" :class="{active:tag===t}" @click="tag=tag===t?'':t">#{{t}} <small>{{num}}</small></button></div></aside>
<div class="feed">
<div v-if="!shared" class="row heading"><h2>{{explore?'公开广场':pages[page]}}</h2><small>{{list.length}} 条</small><span class="grow"/><button :disabled="!list.length" @click="open(list[Math.floor(Math.random()*list.length)],'随机回顾')"><Shuffle/>随机回顾</button></div>
<section v-if="auth&&(page==='normal'||editing)" class="card composer" @dragover.prevent @drop.prevent="upload($event.dataTransfer?.files||null)">
<div v-if="editing" class="row">编辑笔记 · {{vis[editing.visibility]}}<button :disabled="busy||!!uploads" @click="edit()">取消</button></div>
<Markdown v-if="preview" :content="draft||'暂无内容'"/><textarea v-else ref="box" v-model="draft" :disabled="busy" aria-label="笔记正文" placeholder="此刻，想记下什么？" @paste="paste" @keydown.ctrl.enter.prevent="run(save)" @keydown.meta.enter.prevent="run(save)"/>
<div class="row"><button @click="preview=!preview"><PenLine v-if="preview"/><Eye v-else/>{{preview?'编辑':'预览'}}</button><button v-if="attachments" title="上传附件" @click="picker?.click()"><Paperclip/></button><input hidden ref="picker" multiple type="file" @change="upload(picker?.files||null)"><small class="grow">{{uploads?'上传中…':draft&&draft!==editing?.content?'草稿已暂存':''}}</small><button class="primary" :disabled="busy||!!uploads||!draft.trim()" @click="run(save)"><ArrowUp/>保存</button></div></section>
<div v-if="!shared" class="row search"><Search/><input class="grow" type="search" v-model="query" placeholder="搜索正文或 #标签"><button v-if="date||tag||query" @click="reset()">{{date}} {{tag?'#'+tag:''}}<X/></button></div>
<article v-for="n in list.slice(0,limit)" :key="n.id"><div class="row meta"><Pin v-if="n.pinned" class="accent"/>{{stamp(n.created)}}<span class="grow"/><component :is="n.visibility==='private'?Lock:n.visibility==='public'?Globe:Link2" :title="vis[n.visibility]"/><button v-if="auth" :disabled="busy||!!uploads" title="笔记操作" @click="open(n)"><Ellipsis/></button></div><Markdown :content="n.content"/><div v-if="!shared" class="tags"><button v-for="t in tags(n)" @click="tag=t">#{{t}}</button></div></article>
<button v-if="list.length>limit" class="more" @click="limit+=40">加载更多</button>
<section v-if="!list.length" class="center empty">
  <div class="illustration"><component :is="empty[0]"/></div>
  <h3>{{empty[1]}}</h3><p>{{empty[2]}}</p>
  <button v-if="date||tag||query" @click="reset()">清除筛选</button>
  <button v-else-if="auth&&page==='normal'" @click="preview=false;nextTick(()=>box?.focus())"><PenLine/>写一条笔记</button>
</section>
</div></main>
</Transition>
<Transition name="overlay">
<div v-if="dialog" class="overlay" @click.self="!busy&&close()"><section class="card modal" role="dialog" aria-modal="true"><div class="row"><h3>{{dialog==='files'?'附件管理':dialog==='tokens'?'API 令牌':dialog}}</h3><button aria-label="关闭" :disabled="busy" @click="close"><X/></button></div>
<fieldset :disabled="busy">
<template v-if="selected"><small>{{stamp(selected.created)}}</small>
<template v-if="dialog==='随机回顾'"><Markdown :content="selected.content"/></template>
<template v-else-if="dialog==='历史版本'"><p v-if="!history.length">暂无历史版本</p><section v-for="h in history"><div class="row"><small>{{stamp(h.created)}}</small><button @click="run(()=>change(selected!,{content:h.content}))">恢复此版本</button></div><Markdown :content="h.content"/></section></template>
<template v-else-if="selected.state==='trash'"><div class="actions"><button @click="run(()=>change(selected!,{state:'normal'}))">还原</button><button class="danger" @click="run(()=>destroy(selected!))">永久删除</button></div></template>
<template v-else><div class="actions"><button :disabled="!!uploads" @click="edit(selected)">编辑</button><button @click="run(()=>change(selected!,{pinned:!selected!.pinned}))">{{selected.pinned?'取消置顶':'置顶'}}</button><button @click="run(()=>versions(selected!))">历史版本</button><button @click="run(()=>change(selected!,{state:selected!.state==='normal'?'archived':'normal'}))">{{selected.state==='normal'?'归档':'取消归档'}}</button><button class="danger" @click="run(()=>change(selected!,{state:'trash'}))">移入回收站</button></div><h4>可见范围</h4><div class="actions"><button v-for="(v,k) in vis" :class="{active:selected.visibility===k}" @click="run(()=>change(selected!,{visibility:k as Note['visibility']}))">{{v}}</button></div><div v-if="selected.visibility!=='private'&&selected.share" class="row"><input readonly class="grow" :value="shareUrl"><button @click="copy(shareUrl)">复制链接</button></div></template></template>
<template v-else-if="dialog==='设置'"><button @click="run(()=>manage('tokens'))">API 令牌</button><button v-if="attachments" @click="run(()=>manage('files'))">附件管理</button><button @click="download(true)">导出 JSON</button><button @click="download(false)">导出 Markdown</button><label>导入 JSON<input type="file" accept=".json" @change="run(()=>importData($event.target as HTMLInputElement))"></label><button class="danger" @click="run(logout)">退出登录</button></template>
<template v-else><template v-if="dialog==='tokens'"><div class="row"><input v-model="name" class="grow" placeholder="令牌名称"><button :disabled="!name.trim()" @click="run(createToken)">创建</button></div><div v-if="secret" class="secret-box">仅显示一次，请立即安全保存<input readonly :value="secret"><button @click="copy(secret)">复制</button></div></template><p v-if="!items.length">暂无数据</p><div class="row" v-for="i in items"><a v-if="i.url&&/^\/api\/files\/[\w-]+$/.test(i.url)" :href="i.url" download>{{i.name}} · {{Math.ceil((i.size||0)/1024)}} KB</a><span v-else>{{i.name}}</span><button class="danger" @click="run(()=>removeItem(i))">{{dialog==='tokens'?'吊销':'删除'}}</button></div></template>
</fieldset></section></div>
</Transition>
<Transition name="toast"><div v-if="message" role="status" aria-live="polite" class="toast">{{message}}</div></Transition>
</template>
