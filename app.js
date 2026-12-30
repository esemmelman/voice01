const $ = selector => document.querySelector(selector)
const mic = $('button'), words = $('span'), footer = $('footer')
const url = 'https://fgomaujsdblpzxhnnqrg.supabase.co/rest/v1/voice01_notes'
const device = localStorage.voice01Device ||= crypto.randomUUID()
const headers = {apikey:'sb_publishable_JOUqLZDnfGu_yCa6k6FVDQ_AYwpr72i', 'x-client-info':device,'Content-Type':'application/json'}
const notes = JSON.parse(localStorage.voice01Notes || '[]')
const list=$('ul'), editor=$('textarea')
let selected, debounce, syncing=false
function cache(){
  localStorage.voice01Notes=JSON.stringify(notes)
}
const title=$('#title'), menu=$('#menu'), notice=$('#notice')
let target
function select(note,editing=true){
  menu.hidden=true
  notice.replaceChildren()
  title.value=note.body
  title.hidden=editor.hidden=$('output').hidden=!editing
  $('h1').hidden=$('#run').hidden=editing
  selected=note
  for(const option of list.children){
    option.ariaSelected=String(option.id===note.id)
    option.tabIndex=option.id===note.id?0:-1
  }
  $('main').hidden=false
  $('h1').textContent=note.body
  editor.value=note.instructions || ''
  savedState()
}
function savedState(){
  $('output').textContent=selected?.dirty ? 'Saving…' : selected?.instructions ? 'Saved' : ''
}
$('#back').onclick=()=>{$('main').hidden=true}
title.onblur=()=>{title.value=selected?.body || ''}
title.oninput=editor.oninput=()=>{
  if(title.value.trim()){
    selected.body=title.value.trim()
    document.getElementById(selected.id).textContent=selected.body
  }
  selected.instructions=editor.value
  selected.dirty=true
  cache()
  savedState()
  clearTimeout(debounce)
  debounce=setTimeout(sync,450)
}
editor.onblur=()=>{if(selected?.dirty)sync()}
function render(){
  notes.sort((a,b)=>b.created_at.localeCompare(a.created_at))
  cache()
  const visible=notes.filter(n=>!n.removed)
  list.replaceChildren(...visible.map((note,index)=>{
    const row=document.createElement('li')
    row.id=note.id
    row.role='option'
    row.textContent=note.body
    row.ariaSelected=String(selected===note)
    row.tabIndex=(selected?selected===note:index===0)?0:-1
    row.onclick=()=>execute(note)
    row.oncontextmenu=e=>{
      e.preventDefault()
      target=note
      menu.hidden=false
      menu.style.left=Math.min(e.clientX,innerWidth-menu.offsetWidth)+'px'
      menu.style.top=Math.min(e.clientY,innerHeight-menu.offsetHeight)+'px'
      $('#edit').focus()
    }
    row.onkeydown=e=>{
      if(['Enter',' '].includes(e.key)){e.preventDefault();row.click()}
      if(['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault()
        const next=visible[index+(e.key==='ArrowDown'?1:-1)]
        if(next){select(next);document.getElementById(next.id).focus()}
      }
    }
    return row
  }))
}
async function sync(refresh=false){
  if(syncing)return
  syncing=true
  try{
    if(refresh){
      const response=await fetch(url+'?device=eq.'+device+'&order=created_at.desc',{headers})
      if(!response.ok)throw Error()
      for(const row of await response.json()){
        const local=notes.find(n=>n.id===row.id)
        if(!local)notes.push(row)
        else if(!local.dirty && selected!==local)Object.assign(local,row)
      }
      render()
    }
    while(notes.some(n=>n.pending || n.dirty || n.removed)){
      const note=notes.find(n=>n.pending || n.dirty || n.removed)
      if(note.removed){
        const response=await fetch(url+'?id=eq.'+note.id,{method:'DELETE',headers})
        if(!response.ok)throw Error()
        notes.splice(notes.indexOf(note),1)
        cache()
        continue
      }
      const {pending,dirty,...data}=note
      const result=pending ?
        await fetch(url,{method:'POST',headers:{...headers,Prefer:'resolution=ignore-duplicates'},body:JSON.stringify(data)}) :
        await fetch(url+'?id=eq.'+note.id,{method:'PATCH',headers:{...headers,Prefer:'return=representation'},body:JSON.stringify({body:data.body,instructions:data.instructions})})
      if(!result.ok || (!pending && !(await result.json()).length))throw Error()
      if(!pending && data.body===note.body && data.instructions===note.instructions)delete note.dirty
      delete note.pending
      cache()
      savedState()
    }
    footer.textContent=''
  }catch{
    footer.textContent='Sync unavailable · Retrying shortly'
    if(selected?.dirty)$('output').textContent='Saved locally'
    setTimeout(()=>sync(true),15000)
  }finally{syncing=false}
}
render()
sync(true)
window.addEventListener('online',()=>sync(true))
const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition
let active, timer, draft=''
function finish(){
  clearTimeout(timer)

  const old=active
  active=null
  old?.abort()
  mic.className=''

  if(/^do\b/i.test(draft)){
    const query=draft.slice(2)
    draft=''
    command(query)
  }else if(draft){
    notes.unshift({id:crypto.randomUUID(),device,body:draft,created_at:new Date().toISOString(),pending:true})
    draft=''
    render()
    sync()

  }
  words.textContent='Tap to speak'
}
function countdown(){
  clearTimeout(timer)
  timer=setTimeout(()=>finish(),3000)
}
function listen(){
  if(active)return
  if(!Recognition)return words.textContent='Speech unavailable · Try Chrome'
  const r=active=new Recognition()
  r.continuous=true
  r.interimResults=true
  r.lang='en-US'
  r.onstart=()=>{
    if(active!==r)return
    mic.className='live'
    words.textContent='Listening…'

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
  r.onend=()=>{if(active===r && !draft)finish()}
  r.onerror=e=>{
    if(active!==r || draft)return
    finish()
    if(e.error==='not-allowed')words.textContent='Tap to speak'
    else if(e.error!=='no-speech')words.textContent='Speech error ('+e.error+') · Tap to retry'
  }
  try{r.start()}catch{finish()}
}
mic.onclick=listen
listen()
