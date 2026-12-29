import {createApp} from 'vue'
import App from './App.vue'
import './style.css'
createApp(App).mount('#app')

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
document.addEventListener('pointerdown',e=>{
 if(reduced.matches||e.button!==0)return
 const host=(e.target as Element|null)?.closest?.('button:not(:disabled), header a:not(.brand), summary, fieldset>label')
 if(!(host instanceof HTMLElement))return
 const rect=host.getBoundingClientRect(),size=Math.max(rect.width,rect.height)*1.5
 const ripple=document.createElement('span')
 ripple.className='ripple'
 ripple.style.width=ripple.style.height=size+'px'
 ripple.style.left=e.clientX-rect.left-size/2+'px'
 ripple.style.top=e.clientY-rect.top-size/2+'px'
 host.appendChild(ripple)
 ripple.addEventListener('animationend',()=>ripple.remove(),{once:true})
 setTimeout(()=>ripple.remove(),800)
},{passive:true})
