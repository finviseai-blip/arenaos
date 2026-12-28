const form=document.querySelector('main form')
if(form){
 const erase=form.id==='erase',result=document.querySelector('[role=status]')
 if(!erase&&new URLSearchParams(location.search).get('topic')==='delete')form.elements.topic.value='Account deletion'
 form.onsubmit=async event=>{
  event.preventDefault()
  const body=Object.fromEntries(new FormData(form))
  if(erase&&!confirm('Permanently delete the ArenaOS account for '+body.email+' and its data? This cannot be undone.'))return
  if(!erase)body.action='contact'
  const button=form.querySelector('button')
  button.disabled=true
  result.textContent='Submitting…'
  try{
   const response=await fetch(arena.url+'/functions/v1/arena-delete',{method:'POST',headers:{apikey:arena.key,Authorization:'Bearer '+arena.key,'Content-Type':'application/json'},body:JSON.stringify(body)})
   const json=await response.json()
   result.textContent=json.message||'Request could not be confirmed. Please contact support.'
   if(response.ok){
    form.reset()
    form.hidden=true
    if(erase){
     const key='sb-'+new URL(arena.url).hostname.split('.')[0]+'-auth-token'
     try{if(JSON.parse(localStorage.getItem(key))?.user?.email?.toLowerCase()===body.email.trim().toLowerCase())localStorage.removeItem(key)}catch{}
    }
   }
  }catch{result.textContent='Connection interrupted. Contact support to check your request before retrying.'}
  finally{button.disabled=false;result.focus()}
 }
 const fields=form.querySelector('fieldset')
 if(fields&&window.arena?.url&&window.arena?.key)fields.disabled=false
 else if(fields)result.textContent='Unable to load the secure form. Please refresh.'
}
