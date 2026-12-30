chrome.runtime.onMessage.addListener((request,sender,reply)=>{
  if(!sender.url?.startsWith('https://esemmelman.github.io/voice01/'))return
  run(request).then(reply,err=>reply(err.message))
  return true
})
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function run({url,rest}){
  const site=new URL(url)
  if(site.protocol!=='https:')return 'Automation requires an HTTPS URL.'
  const permission={origins:[site.origin+'/*']}
  if(!await chrome.permissions.contains(permission)){
    const access=await chrome.tabs.create({url:chrome.runtime.getURL('access.html')+'#'+site.origin})
    for(let i=0;i<60;i++){
      if(await chrome.permissions.contains(permission))break
      if(!await chrome.tabs.get(access.id).catch(()=>null))break
      await delay(500)
    }
    if(!await chrome.permissions.contains(permission))return 'Site access needed. Run again to allow it.'
  }
  if(site.hostname==='docs.google.com' && /^\/spreadsheets\/d\/[\w-]+\/edit$/.test(site.pathname) &&
     /^scroll to today['’]?s date\.?$/i.test(rest))return openToday(site)
  const tab=await chrome.tabs.create({url})
  const starlight=site.origin==='https://www.starlightcinemas.com' &&
    /^click on the ["“]?person["”]? icon and use the default values and click submit\.?$/i.test(rest)
  const steps=starlight?['Click loyalty access','Submit prefilled Starlight login']:rest.split(/[\n;]+|[.,]?\s+(?:and\s+)?then\s+|\.\s+|,\s+(?=click|select|search|type|enter)/i)
    .map(s=>s.replace(/^[\s.,:\-\d)]*(?:(?:and|then|please)\s+)*/i,'').replace(/[.]+$/,'')).filter(Boolean)
  for(const step of steps){
    let done=false
    for(let i=0;i<(starlight?90:30);i++){
      await delay(400)
      const current=await chrome.tabs.get(tab.id)
      if(step==='Submit prefilled Starlight login'){
        const [res]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:watchLogin})
        return res.result || 'Check the Starlight tab.'
      }
      if(current.status!=='complete')continue
      if(!current.url || new URL(current.url).origin!==site.origin)return 'Site changed. Continue manually at “'+step+'”.'
      const [response]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:perform,args:[step,site.origin]})
      if(response.result==='stop')return 'Continue manually at “'+step+'”.'
      if(response.result==='ok'){done=true;break}
    }
    if(!done && starlight)return 'Complete sign-in in the Starlight tab. The login controls were unavailable or not autofilled.'
    if(!done)return 'Could not find a unique control for “'+step+'”.'
  }
  return 'Ran '+steps.length+' steps. Check the opened tab.'
}
function perform(step,origin){
  if(location.origin!==origin)return 'stop'
  const clean=s=>s.trim().replace(/^["“']|["”']$/g,'').toLowerCase().replace(/\s+/g,' ')
  const visible=selector=>Array.from(document.querySelectorAll(selector)).filter(el=>el.getClientRects().length && !el.disabled && getComputedStyle(el).visibility==='visible')
  const click=step.match(/^(?:click|tap|select|choose|press|open)(?: on)?\s+(?:the )?(.+?)(?: button| link)?$/i)
  if(click){
    const label=clean(click[1])
    if(/\b(pay|confirm|delete|send|submit|purchase|buy|order|book|reserve|checkout|subscribe|agree|authorize|donate|transfer)\b/i.test(label))return 'stop'
    const hits=visible('a[href],button,[role=button],input[type=button]').filter(el=>[el.innerText,el.getAttribute('aria-label'),el.value].some(v=>v && clean(v)===label))
    if(hits.length!==1)return false
    const el=hits[0]
    if(el.form && el.type==='submit' || el.href && new URL(el.href).origin!==origin)return 'stop'
    el.click()
    return 'ok'
  }
  const search=step.match(/^search(?: for)?\s+(.+)$/i)
  const fill=step.match(/^(?:type|enter)\s+(.+?)\s+(?:in|into)\s+(?:the )?(.+?)(?: field)?$/i)
  if(!search && !fill)return 'stop'
  const inputs=visible('input[type=search],input[type=text],input:not([type])').filter(el=>{
    const labels=[el.name,el.placeholder,el.getAttribute('aria-label'),el.labels?.[0]?.innerText].filter(Boolean)
    return search ? el.type==='search'||labels.some(l=>/search|^q$/i.test(l)) : labels.some(l=>clean(l)===clean(fill[2]))
  })
  if(inputs.length!==1)return false
  const input=inputs[0]
  const value=(search||fill)[1].replace(/^["“']|["”']$/g,'')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value)
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
  if(search){
    if(!input.form || input.form.method!=='get' || new URL(input.form.action).origin!==origin)return 'stop'
    input.form.requestSubmit()
  }
  return 'ok'
}

function watchLogin(){
  if(location.origin!=='https://www.starlightcinemas.com')return 'Site changed.'
  return new Promise(resolve=>{
    const banner=document.createElement('div')
    banner.setAttribute('role','status')
    banner.style.cssText='position:fixed;bottom:22px;left:16px;z-index:2147483647;background:#292347;color:white;font:15px/1.45 system-ui;padding:14px;border-radius:10px;max-width:min(365px,85vw);box-shadow:0 3px 16px #0004'
    document.body.append(banner)
    const show=msg=>{banner.textContent='Voice01 1.2 · '+msg}
    const start=Date.now()
    let finished=false, enabledAt=0, checkedAt=0, attempts=0, currentForm
    const finish=msg=>{
      if(finished)return
      finished=true
      clearInterval(timer)
      document.removeEventListener('submit',submitted,true)
      show(msg)
      setTimeout(()=>banner.remove(),6500)
      resolve(msg)
    }
    function submitted(e){
      if(e.target===currentForm)finish('Login form submitted. Check Starlight for the result.')
    }
    document.addEventListener('submit',submitted,true)
    const timer=setInterval(()=>{
      const now=Date.now()
      if(now-start>90000)return finish('Timed out waiting for Starlight. Please sign in manually.')
      const email=Array.from(document.querySelectorAll('#subHeader-login-loyalty-username')).find(el=>el.getClientRects().length)
      const form=email?.form
      const password=form?.querySelector('#subHeader-login-loyalty-password')
      const button=form?.querySelector('button[type=submit]')
      if(!password || !button || !button.getClientRects().length || !/^log\s*in$/i.test(button.innerText.trim())){
        if(currentForm)return finish('Login panel closed.')
        show('Waiting for the Starlight login form…')
        return
      }
      currentForm=form
      if(button.disabled || button.matches(':disabled')){
        enabledAt=0
        if(!email.value || !password.value.length){
          show('Waiting for Chrome autofill. Click the email field and select your saved login if needed.')
          return
        }
        show('Waiting for Starlight to enable Log In…')
        if(attempts>=3 || now-checkedAt<1600)return
        attempts++
        checkedAt=now
        const address=email.value
        password.dispatchEvent(new Event('input',{bubbles:true}))
        password.dispatchEvent(new Event('change',{bubbles:true}))
        if(!email.value)Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(email,address)
        email.dispatchEvent(new Event('input',{bubbles:true}))
        email.dispatchEvent(new Event('change',{bubbles:true}))
        return
      }
      if(!enabledAt)enabledAt=now
      if(now-enabledAt<450)return
      clearInterval(timer)
      show('Submitting…')
      button.click()
      if(!finished && form.isConnected && !button.disabled && form.checkValidity())form.requestSubmit(button)
      if(!finished)finish('Starlight did not submit. Check the login fields.')
    },200)
    show('Waiting for Starlight…')
  })
}

async function openToday(site){
  const hash=new URLSearchParams(site.hash.slice(1))
  const gid=hash.get('gid') || site.searchParams.get('gid') || '0'
  hash.set('gid',gid)
  const now=new Date()
  const lookup=new URL(site.pathname.replace(/edit$/,'gviz/tq'),site.origin)
  lookup.search=new URLSearchParams({gid,range:'A1:A',headers:'0',tqx:'out:json'})
  let message
  try{
    const response=await fetch(lookup,{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(7000)})
    if(!response.ok)throw Error()
    const source=await response.text()
    const {table}=JSON.parse(source.slice(source.indexOf('{'),source.lastIndexOf('}')+1))
    const target=[now.getFullYear(),now.getMonth(),now.getDate()].join(',')
    const serial=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000+25569
    const index=table.rows.findIndex(row=>{
      const value=row.c?.[0]?.v
      if(typeof value==='number')return Math.floor(value)===serial
      const parts=/^Date\((\d+),(\d+),(\d+)/.exec(value)
      return parts && parts.slice(1).map(Number).join(',')===target
    })
    if(index<0)throw Error()
    hash.set('range','A'+(index+1))
    message='Opening today’s date at A'+(index+1)
  }catch{
    message=hash.has('range')?'Using saved location '+hash.get('range')+' because the live date could not be verified.':'Could not locate today in column A. Opening the sheet.'
  }
  site.hash=hash
  await chrome.tabs.create({url:site.href})
  return message
}
