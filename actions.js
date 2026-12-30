document.addEventListener('pointerdown',e=>{
  if(!menu.contains(e.target))menu.hidden=true
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.hidden=true})
document.addEventListener('DOMContentLoaded',()=>{
  $('#edit').onclick=()=>{select(target);editor.focus()}
  $('#remove').onclick=()=>{
    menu.hidden=true
    if(!confirm('Delete “'+target.body+'” and its instructions?'))return
    target.removed=true
    if(selected===target){
      selected=null
      $('main').hidden=true
    }
    notice.replaceChildren()
    render()
    sync()
  }
})
function normalize(text){
  return text.toLowerCase().replace(/theatre/g,'theater').replace(/[^\p{L}\p{N}]/gu,'')
}
function command(query){
  const key=normalize(query)
  const candidates=notes.filter(n=>!n.removed && key && normalize(n.body).includes(key))
  const exact=candidates.filter(n=>normalize(n.body)===key)
  const matches=exact.length?exact:candidates
  if(matches.length===1)return execute(matches[0])
  $('main').hidden=true
  notice.textContent=matches.length?'Choose an item':key?'No match for “'+query.trim()+'”':'Say Do followed by an item name.'
  for(const note of matches){
    const button=document.createElement('button')
    button.textContent=note.body
    button.onclick=()=>execute(note)
    notice.append(button)
  }
}
function execute(note){
  const text=note.instructions?.trim()
  if(!text){select(note);editor.focus();return}
  select(note,false)
  const panel=$('#run')
  panel.replaceChildren()
  const edit=document.createElement('button')
  edit.textContent='Edit'
  edit.onclick=()=>{select(note);editor.focus()}
  const info=document.createElement('p')
  panel.append(edit,info,document.createTextNode(text))
  const match=text.match(/(?:https?:\/\/|www\.)[^\s<>"']+/i)
  if(!match){info.textContent='Add a URL to run these instructions.';return}
  let address
  try{
    address=new URL(match[0].replace(/[.,;!?)]+$/,'').replace(/^www\./i,'https://www.'))
  }catch{info.textContent='Check the URL in Edit.';return}
  const rest=text.slice(match.index+match[0].length).trim()
  const todaySheet=address.hostname==='docs.google.com' && address.pathname.startsWith('/spreadsheets/d/') &&
    /^scroll to today['’]?s date\.?$/i.test(rest)
  const now=new Date()
  const key=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
  const row=todaySheet && note.sheet_rows?.[key]
  if(Number.isInteger(row)){
    const params=new URLSearchParams(address.hash.slice(1))
    params.set('range','A'+row)
    address.hash=params
  }
  const link=document.createElement('a')
  link.href=address.href
  link.target='_blank'
  link.rel='noopener noreferrer'
  link.textContent='Open '+address.hostname
  panel.insertBefore(link,info)
  edit.style.marginRight='16px'
  if(rest && document.documentElement.dataset.voiceRunner && (!todaySheet || document.documentElement.dataset.sheetToday)){
    info.textContent='Starting…'
    const id=crypto.randomUUID()
    window.addEventListener('voice-result',function result(e){
      if(e.detail.id!==id)return
      info.textContent=e.detail.message
      if(e.detail.done)window.removeEventListener('voice-result',result)
    })
    window.dispatchEvent(new CustomEvent('voice-run',{detail:{id,url:address.href,rest}}))
    return
  }
  if(todaySheet && row){
    const tab=window.open('about:blank','_blank')
    if(tab){tab.opener=null;tab.location.replace(address.href)}
    info.textContent=tab?'Opening today’s date at A'+row:'Pop-up blocked. Use the link above.'
    return
  }
  if(rest){
    const download=document.createElement('a')
    download.href='Voice01.zip'
    download.download='Voice01.zip'
    download.textContent='Download Chrome extension'
    panel.append(document.createElement('hr'),download,document.createTextNode('\nExtract the ZIP. In chrome://extensions turn on Developer mode, choose Load unpacked, and select the extracted folder. Reload Voice01.'))
  }
  const tab=window.open('about:blank','_blank')
  if(tab){tab.opener=null;tab.location.replace(address.href)}
  info.textContent=(tab?'':'Pop-up blocked. Use the link above. ')+(rest?'Use the Voice01 extension to automate the remaining steps.':'')
}
