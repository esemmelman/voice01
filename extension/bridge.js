document.documentElement.dataset.sheetToday='1'
document.documentElement.dataset.voiceRunner='1'
window.addEventListener('voice-run',async e=>{
  const {id,url,rest}=e.detail
  let message
  try{message=await chrome.runtime.sendMessage({url,rest})}
  catch{message='Reload Voice01 to reconnect the extension.'}
  window.dispatchEvent(new CustomEvent('voice-result',{detail:{id,message,done:true}}))
})
