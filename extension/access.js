const origin=new URL(location.hash.slice(1)).origin+'/*'
document.querySelector('p').textContent='Allow Voice01 to follow your saved instructions on '+origin+'?'
document.querySelector('button').onclick=async()=>{
  if(await chrome.permissions.request({origins:[origin]}))window.close()
}
