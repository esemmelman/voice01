const $ = selector => document.querySelector(selector)
const mic = $('button'), words = $('span'), footer = $('footer')
const url = 'https://fgomaujsdblpzxhnnqrg.supabase.co/rest/v1/voice01_notes'
const device = localStorage.voice01Device ||= crypto.randomUUID()
const headers = {apikey:'sb_publishable_JOUqLZDnfGu_yCa6k6FVDQ_AYwpr72i', 'x-client-info':device,'Content-Type':'application/json'}
const notes = JSON.parse(localStorage.voice01Notes || '[]')
function render(){
  notes.sort((a,b)=>b.created_at.localeCompare(a.created_at))
  localStorage.voice01Notes = JSON.stringify(notes)
  $('b').textContent = notes.length
  $('ul').replaceChildren(...notes.map(note=>{
    const row=document.createElement('li'), time=document.createElement('time')
    row.textContent=note.body
    time.textContent=new Date(note.created_at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
    row.append(time)
    return row
  }))
}
let syncing=false
async function sync(){
  if(syncing)return
  syncing=true
  footer.className=''
  footer.textContent='Syncing…'
  try{
    const response=await fetch(url+'?device=eq.'+device+'&order=created_at.desc',{headers})
    if(!response.ok)throw Error()
    for(const row of await response.json()){
      if(!notes.some(n=>n.id===row.id))notes.push(row)
    }
    render()
    while(notes.some(n=>n.pending)){
      const note=notes.find(n=>n.pending)
      const {pending,...data}=note
      const result=await fetch(url,{method:'POST',headers:{...headers,Prefer:'resolution=ignore-duplicates'},body:JSON.stringify(data)})
      if(!result.ok)throw Error()
      delete note.pending
      render()
    }
    footer.textContent='Synced'
    footer.className='ok'
  }catch{
    footer.textContent='Sync unavailable · Retrying in 30 seconds'
    setTimeout(sync,30000)
  }finally{syncing=false}
}
render()
sync()
window.addEventListener('online',sync)

const ctx=$('canvas').getContext('2d')
const gradient=ctx.createLinearGradient(0,0,1080,0)
;['#998bff00','#6346ff','#9956ed','#5688ff','#5688ff00'].forEach((c,i)=>gradient.addColorStop(i/4,c))
ctx.strokeStyle=gradient
ctx.lineWidth=2
function wave(t=0){
  ctx.clearRect(0,0,1080,320)
  for(let j=0;j<36;j++){
    ctx.beginPath()
    for(let x=0;x<=1080;x+=3){
      const a=(x-540)/230
      ctx.lineTo(x,160+128*Math.exp(-a*a*.65)*Math.sin(4*a+j*.062+t)*Math.cos(a+j*.047))
    }
    ctx.stroke()
  }
}
wave()
const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition
let active, timer, draft='', animation
function status(label,title,hint){
  words.textContent=label
  $('h1').textContent=title
  $('p').textContent=hint
}
function finish(message){
  clearTimeout(timer)
  clearInterval(animation)
  const old=active
  active=null
  old?.abort()
  mic.className=''
  wave()
  if(draft){
    notes.unshift({id:crypto.randomUUID(),device,body:draft,created_at:new Date().toISOString(),pending:true})
    draft=''
    render()
    sync()
    message='Note saved'
  }
  status('Tap to speak',message,'Tap the microphone to start a note.')
}
function countdown(){
  clearTimeout(timer)
  timer=setTimeout(()=>finish('Ready to listen'),3000)
}
function listen(){
  if(active)return
  if(!Recognition)return status('Speech unavailable · Try Chrome','Speech unavailable','Open in a browser with speech recognition.')
  const r=active=new Recognition()
  r.continuous=true
  r.interimResults=true
  r.lang='en-US'
  r.onstart=()=>{
    if(active!==r)return
    mic.className='live'
    status('Listening…','Listening…','Pause for 3 seconds to save your note.')
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      animation=setInterval(()=>wave(Date.now()/800),50)
  }
  r.onresult=e=>{
    if(active!==r)return
    const value=Array.from(e.results,v=>v[0].transcript.trim()).join(' ').trim()
    if(value){
      words.textContent=draft=value
      countdown()
    }
  }
  r.onspeechstart=()=>{if(active===r)clearTimeout(timer)}
  r.onspeechend=()=>{if(active===r && draft)countdown()}
  r.onend=()=>{if(active===r && !draft)finish('Ready to listen')}
  r.onerror=e=>{
    if(active!==r || draft)return
    finish('Ready to listen')
    if(e.error==='not-allowed')words.textContent='Tap to allow microphone access'
    else if(e.error!=='no-speech')words.textContent='Speech error ('+e.error+') · Tap to retry'
  }
  try{r.start()}catch{finish('Ready to listen')}
}
mic.onclick=listen
listen()
