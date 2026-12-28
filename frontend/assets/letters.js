const letterDate=()=>new Date(Date.now()+19800000).toISOString().slice(0,10)
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
const letterDay=s=>new Date(s+'T12:00').toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})
const letterStatus=l=>'<span class="ls '+l.status+'">'+(l.status==='Verifying'?'Payment verification pending':l.status==='Rejected'&&l.payer_name?'Payment rejected':l.status)+'</span>'
const letterAction=(key,title,gold=false)=>'<button type="button" id="'+key+'" class="btn '+(gold?'gold':'')+'">'+title+'</button>'
const letterFields=['federation','address','email','phone','logo','signature','stamp','payment_qr','reference','issued','deadline','team','tournament']
const memberFields=['recipient','player','fee']
const pickLetter=(obj,fields)=>Object.fromEntries(fields.map(k=>[k,obj[k]]))
const letterLogos=new Map()
let countSerial=0
async function refreshLetterCount(){
 const serial=++countSerial
 try{
  const {count,payments,trialReviews=0}=await api('/selection/count')
  if(serial!==countSerial)return
  document.querySelectorAll('.letter-count').forEach(el=>{el.textContent=count;el.hidden=count===0})
  document.querySelectorAll('.host-count').forEach(el=>{
   const total=payments+(page==='dashboard'?trialReviews:0)
   el.textContent=total
   el.hidden=!total
   el.setAttribute('aria-label',total+' payments awaiting verification')
  })
  const table=$('#hostPayments')
  if(table&&Number(table.dataset.count)!==payments&&!document.querySelector('dialog[open]')&&!table.contains(document.activeElement)){
   await renderHostLetters()
  }
 }catch{}
}
async function letterLogo(key){
 if(letterLogos.has(key))return letterLogos.get(key)
 const {data,error}=await db.storage.from('selection-logos').download(key)
 if(error)throw Error('Could not load federation logo. Refresh and try again.')
 const img=await createImageBitmap(data)
 letterLogos.set(key,img)
 return img
}
const artKeys=['logo','signature','stamp','payment_qr']
async function loadArt(f){
 return Object.fromEntries(await Promise.all(artKeys.map(async k=>[k,f[k]?await letterLogo(f[k]):null])))
}
function letterImage(canvas,f,m,art){
 const img=art.logo
 canvas.width=1440;canvas.height=2036
 const c=canvas.getContext('2d'),ink=arenaColor('text'),gold=arenaColor('highlight'),faint=arenaColor('muted')
 const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
 const text=(s,x,y,size,width=1200,col=ink,bold=400,font='Arial')=>{
  c.fillStyle=col;c.font=bold+' '+size+'px '+font;c.fillText(String(s),x,y,width)
 }
 const block=(str,x,y,width,limit,size,leading,color=ink,bold=400,font='Georgia')=>{
  let lines=[]
  for(;;size--){
   c.font=bold+' '+size+'px '+font
   lines=['']
   for(const word of str.trim().split(/\s+/)){
    const line=(lines.at(-1)+' '+word).trim()
    if(lines.at(-1)&&c.measureText(line).width>width)lines.push(word)
    else lines[lines.length-1]=line
   }
   if(lines.length<=limit||size<=16)break
  }
  lines.forEach((line,i)=>text(line,x,y+leading*i,size,width,color,bold,font))
 }
 rect(0,0,1440,2036,arenaColor('bg'));rect(0,0,1440,28,ink);rect(0,28,1440,8,arenaColor('cta'))
 const ratio=Math.min(178/img.width,178/img.height)
 c.drawImage(img,204-img.width*ratio/2,191-img.height*ratio/2,img.width*ratio,img.height*ratio)
 rect(337,99,3,195,arenaColor('highlight'))
 text(f.federation,379,146,51,946,ink,700,'Georgia')
 block(f.address,379,201,940,2,28,35,faint,400,'Arial')
 text('Contact No.  '+f.phone+'     •     Email  '+f.email,379,283,26,940,faint)
 rect(112,348,1216,3,ink)
 text('Ref. No.  '+f.reference,112,405,29,740,ink,700)
 c.textAlign='right';text('Date  '+letterDay(f.issued),1328,405,29,445,faint);c.textAlign='center'
 text('OFFICIAL PLAYER SELECTION LETTER',720,563,50,1220,ink,700,'Georgia')
 rect(627,606,186,5,arenaColor('cta'))
 c.textAlign='left'
 text('To,',112,704,36,1200,ink,400,'Georgia')
 text(m.player,112,764,42,1200,ink,700,'Georgia')
 block('Subject: Selection for participation in '+f.tournament,112,872,1216,2,37,48,ink,700)
 text('Dear '+m.player+',',112,1017,37,1216,ink,400,'Georgia')
 block('We are pleased to inform you that you have been officially selected to represent '+f.team+' in the upcoming '+f.tournament+', organised by '+f.federation+'.',112,1106,1216,5,38,52)
 block('Your selection is based on your performance, skills and dedication. We congratulate you on this achievement and look forward to your participation in the tournament.',112,1395,1216,4,35,46)
 block('Last date of acceptance: '+letterDay(f.deadline)+'.  Participation fee: '+(m.fee===null?'[Individual fee]':money(m.fee))+'.',112,1610,1216,2,31,39)
 for(const [key,x,label,width] of [['signature',325,'Host signature',390],['stamp',1120,'Official stamp',210]]){
  const mark=art[key]
  if(!mark)continue
  const scale=Math.min(width/mark.width,188/mark.height)
  c.drawImage(mark,x-mark.width*scale/2,1763-mark.height*scale/2,mark.width*scale,mark.height*scale)
  c.textAlign='center';text(label,x,1896,25,420,faint,700)
 }
 rect(0,1932,1440,104,ink)
 text('ARENA OS',112,1998,34,240,arenaColor('cta'),700)
 text('BY FINVISEAI',318,1998,22,220,arenaColor('bg'),700)
 c.textAlign='right';text(f.federation,1328,1998,26,755,arenaColor('bg'))
}
function saveLetter(canvas,name){
 canvas.toBlob(blob=>{
  if(!blob)return notice('Could not generate PNG.')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download='Selection-'+name.replace(/[^\p{L}\p{N}-]+/gu,'-').slice(0,80)+'.png'
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 },'image/png')
}
async function letterDialog(f,m,canAnswer=false,image=null){
 try{
 const img=image||await loadArt(f)
 const dialog=document.createElement('dialog')
 dialog.className='letter-modal'
 if(canAnswer){
  if(!inboxItems.some(item=>item.id===m.id&&item.version===m.version))return
  dialog.dataset.received=m.id
  dialog.dataset.version=m.version
 }
 const paidLetter=Number(m.fee)>0
 const needsQR=paidLetter&&!img.payment_qr
 const expired=f.deadline<letterDate()
 dialog.innerHTML=`<div class="letter-bar"><strong>${esc(m.player)}</strong>${m.status?letterStatus(m):''}${letterAction('dismiss','Close')}</div>
 <div class="letter-info">${canAnswer?safetyButton('letter',m.id):safetyButton('member',m.recipient)}<p>${esc(f.team)} · ${esc(f.tournament)} · ${money(m.fee)}</p><small><span id="currentContact">${esc(m.contact_email||'')} ${esc(m.mobile||'')}</span> · Deadline ${letterDay(f.deadline)} IST</small>
 ${canAnswer?'<p class="mt-2">Sent by an Arena OS member. Confirm the federation and any fee independently before paying.</p>':'<small class="d-block">Member ID · '+esc(m.recipient)+'</small>'}
 ${canAnswer&&m.status==='Pending'&&!expired?`<form class="accept-form" hidden>
 <div class="accept-body">
 ${paidLetter?`<h2><span>1</span> Pay ${money(m.fee)}</h2>
 <div class="qr-panel">
 <button id="zoomQR" type="button" aria-label="Enlarge payment QR" aria-expanded="false"><canvas id="hostQR" aria-label="Host payment QR"></canvas></button>
 <div><p>Scan to pay the host. Check the payee and amount.</p>
 <button id="toggleQR" type="button">Enlarge QR</button>
 <a id="saveQR" download="payment-qr.png">Download QR</a></div></div>
 <h2><span>2</span> Enter your details</h2>
 <p>After paying, share these details for host verification.</p>
 ${pictureInput('screenshot','Selection payment screenshot (up to 5 MB)')}
 <label>Bank account holder’s name<input name="payer" required maxlength="100" autocomplete="off" placeholder="Name on the paying account"></label>`:'<h2>Confirm participation</h2><p>Share your email and phone with this host to accept.</p>'}
 <div class="fields">${field('mail','Email','email','','maxlength="254" autocomplete="email"')}${field('mobile','Phone number','tel','','maxlength="24" autocomplete="tel"')}</div>
 </div>
 <div class="accept-actions">${letterAction('cancelAccept','Back')}<button class="btn gold">${paidLetter?'Submit for verification':'Confirm acceptance'}</button></div></form>`:''}
 ${m.payer_name?`<section class="payment-review">${m.proof?'<div id="paymentProof">Loading screenshot…</div>':''}<strong>Paid from · ${esc(m.payer_name)}</strong><p>${money(m.fee)} · Submitted ${date(m.responded_at)}</p>
 ${m.status==='Rejected'?(canAnswer?'The host rejected this payment. Contact the host before paying again.':'Payment rejected.'):m.verified_at?'Payment confirmed · '+date(m.verified_at):canAnswer?'Waiting for the host to confirm receipt. Please do not pay again.':'Check this name and amount against a credit in your bank statement before accepting.'}
 ${!canAnswer&&m.status==='Verifying'?letterAction('verifyPayment','Confirm payment & accept',true)+letterAction('rejectPayment','Reject payment'):''}</section>`:''}
 ${canAnswer&&m.status==='Pending'&&needsQR?'<p>Ask the host to add a payment QR before accepting.</p>':''}
 ${!canAnswer&&!image&&m.id?`<div class="actions">${!m.ever_accepted&&!['Accepted','Verifying'].includes(m.status)?letterAction('removeRecipient','Remove player'):''}${letterAction('deleteList','Delete entire list')}</div>`:''}
 <canvas class="paper" aria-label="Selection letter for ${esc(m.player)}"></canvas></div>
 <div class="letter-bar">${letterAction('downloadLetter',icon('download')+' PNG')}${canAnswer&&m.status==='Pending'?(expired?'<span>Deadline passed</span>':letterAction('rejectLetter','Reject')+(needsQR?'':letterAction('acceptLetter','Accept',true))):''}<span role="alert"></span></div>`
 document.body.append(dialog)
 dialog.onclose=()=>dialog.remove()
 const canvas=dialog.querySelector('canvas.paper')
 letterImage(canvas,f,m,img)
 dialog.querySelector('#dismiss').onclick=()=>dialog.close()
 dialog.querySelector('#downloadLetter').onclick=()=>saveLetter(canvas,m.player+'-'+f.reference)
 const verify=dialog.querySelector('#verifyPayment'),reject=dialog.querySelector('#rejectPayment')
 if(verify){
  verify.onclick=()=>reviewPayment('accept')
  reject.onclick=()=>reviewPayment('reject')
 }
 async function reviewPayment(decision){
  const accepted=decision==='accept'
  if(!confirm(accepted?'Confirm you received '+money(m.fee)+' from '+m.payer_name+' and accept '+m.player+'?':'Reject the payment submission for '+m.player+' ('+money(m.fee)+')? The letter will be marked rejected. This does not issue a refund.'))return
  verify.disabled=reject.disabled=true
  try{
   await api('/selection/verify/'+m.id,'POST',{expected:m.version,decision})
   dialog.close();go('host-selection.html',accepted?'Payment verified · Selection accepted':'Payment rejected')
  }catch(e){verify.disabled=reject.disabled=false;dialog.querySelector('[role=alert]').textContent=e.message}
 }
 const qr=dialog.querySelector('#hostQR')
 if(qr&&img.payment_qr){
  const zoom=dialog.querySelector('#zoomQR'),toggle=dialog.querySelector('#toggleQR')
  zoom.onclick=toggle.onclick=()=>{
   const expanded=zoom.parentElement.classList.toggle('expanded')
   zoom.setAttribute('aria-expanded',String(expanded))
   toggle.textContent=expanded?'Shrink QR':'Enlarge QR'
   zoom.setAttribute('aria-label',toggle.textContent)
   zoom.scrollIntoView({block:'nearest'})
  }
  qr.width=img.payment_qr.width;qr.height=img.payment_qr.height
  qr.getContext('2d').drawImage(img.payment_qr,0,0)
  dialog.querySelector('#saveQR').href=qr.toDataURL('image/png')
 }
 if(m.proof&&m.payer_name)showProof(dialog.querySelector('#paymentProof'),m.proof)
 const contact=dialog.querySelector('form')
 if(contact){
  contact.onsubmit=e=>{
   e.preventDefault()
   const mail=contact.elements.mail.value.trim(),mobile=contact.elements.mobile.value.replace(/[ ()-]/g,'')
   if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)||!/^[+]?[0-9]{7,15}$/.test(mobile)){
    dialog.querySelector('[role=alert]').textContent='Enter a valid email and 7–15 phone digits.'
    return
   }
   answer('Accepted',{mail,mobile,...(paidLetter?{payer:contact.elements.payer.value.trim()}:{})})
  }
  contact.querySelector('#cancelAccept').onclick=()=>{
   dialog.classList.remove('answering')
   contact.hidden=true
   dialog.querySelector('#acceptLetter').hidden=false
   dialog.querySelector('#acceptLetter').focus()
   dialog.querySelector('[role=alert]').textContent=''
  }
 }
 async function withdraw(whole){
  if(!confirm(whole?'Permanently delete the entire list for '+f.tournament+' (Ref. '+f.reference+')? All '+f.total+' letters, including accepted letters, and their responses and contact details will be deleted from Arena OS and every recipient’s inbox. This cannot be undone.':'Remove '+m.player+' and delete their letter? This cannot be undone.'))return
  try{
   await api('/selection/letters/'+m.id,'DELETE',{whole,expected:f.revision})
   dialog.close();location.replace('host-selection.html')
  }catch(err){dialog.querySelector('[role=alert]').textContent=err.message}
 }
 for(const key of ['removeRecipient','deleteList']){
  const button=dialog.querySelector('#'+key)
  if(button)button.onclick=()=>withdraw(key==='deleteList')
 }
 async function answer(decision,details={}){
  if(!confirm(decision==='Accepted'&&paidLetter?'Submit your payment details for the host to verify?':(decision==='Accepted'?'Accept':'Reject')+' this selection for '+f.tournament+'? Your response will be shared with the host.'))return
  const buttons=dialog.querySelectorAll('button')
  buttons.forEach(b=>b.disabled=true)
  try{
   if(decision==='Accepted'&&paidLetter)details.screenshot=await uploadProof(contact.elements.screenshot.files[0],'letter',m.id)
   const result=await api('/selection/answer/'+m.id,'POST',{expected:m.version,decision,...details})
   dialog.close();await inbox();notice(result.status==='Verifying'?'Payment verification pending':'Response saved · '+decision)
  }catch(e){dialog.querySelector('[role=alert]').textContent=e.message;buttons.forEach(b=>b.disabled=false)}
 }
 if(dialog.querySelector('#acceptLetter')){
  dialog.querySelector('#acceptLetter').onclick=e=>{e.currentTarget.hidden=true
   dialog.classList.add('answering')
   contact.hidden=false
   contact.querySelector('.accept-body').scrollTop=0
   if(paidLetter)dialog.querySelector('#zoomQR').focus({preventScroll:true})
   else contact.elements.mail.focus()}
 }
 if(dialog.querySelector('#rejectLetter'))dialog.querySelector('#rejectLetter').onclick=()=>answer('Rejected')
 dialog.showModal()
 }catch(e){notice(e.message)}
}
let inboxItems=[],inboxSerial=0,inboxTimer
async function inbox(background=false){
 const serial=++inboxSerial
 const items=await api('/selection/inbox')
 if(serial!==inboxSerial)return
 if(!inboxTimer){
  const sync=()=>{if(!document.hidden)inbox(true).catch(()=>{})}
  inboxTimer=setInterval(sync,12000)
  document.addEventListener('visibilitychange',sync)
 }
 if(background&&JSON.stringify(items)===JSON.stringify(inboxItems))return
 const search=$('#findLetter')?.value,filter=$('#replyFilter')?.value
 inboxItems=items
 for(const dialog of document.querySelectorAll('dialog[data-received]')){
  if(!items.some(m=>m.id===dialog.dataset.received&&String(m.version)===dialog.dataset.version))dialog.close()
 }
 main.innerHTML=`<a class="back" href="dashboard.html">← Dashboard</a><span class="tag">Player inbox</span><div class="intro"><h1>Selection Letters (${items.length})</h1></div>
 <p>${items.filter(l=>l.status==='Pending'&&l.batch.deadline>=letterDate()).length} awaiting your response · Deadlines end at midnight in India.</p>
 ${letterRegister(items,false)}
 `
 bindRegister(items,false)
 if($('#findLetter')&&(search||filter)){
  $('#findLetter').value=search||''
  $('#replyFilter').value=filter||''
  $('#findLetter').oninput()
 }
 refreshLetterCount()
}
function recipientTable(rows,editable=false,host=false){
 if(!rows.length)return '<p class="panel">Select members from the list above, then enter their fees here.</p>'
 return `<div class="table-scroll"><table class="selection-table"><thead><tr><th>Player</th><th>Fee (INR)</th>${host?'<th>Status</th>':''}<th>Actions</th></tr></thead><tbody>${rows.map((r,i)=>{
  const cell=(key,label,type,attrs)=>editable?`<input type="${type}" aria-label="${label} ${i+1}" data-key="${key}" data-index="${i}" value="${esc(r[key])}" ${attrs}>`:esc(r[key]||'—')
  return `<tr><td>${cell('player','Player','text','required maxlength="100"')}</td><td>${editable?cell('fee','Fee','number','required min="0" max="9999999999.99" step="0.01"'):money(r.fee)}</td>${host?'<td>'+letterStatus(r)+(r.responded_at?'<small class="d-block">'+date(r.responded_at)+'</small>':'')+'</td>':''}<td>${editable?(r.id?'Sent':'<button type="button" class="btn mini danger" data-drop="'+i+'">Remove</button>'):'<button type="button" class="btn mini" data-review="'+i+'">'+(host?'Details':'Preview')+'</button>'}</td></tr>`
 }).join('')}</tbody></table></div>`
}
function letterRegister(rows,host){
 if(!rows.length)return '<p class="panel">'+(host?'Finalized letters and player responses will appear here.':'Your letters will appear here when a host selects you.')+'</p>'
 return `<div class="register-tools">
 <input type="search" id="findLetter" aria-label="Search letters" placeholder="${host?'Search player, email, team or tournament':'Search tournament, team or federation'}">
 <select id="replyFilter" aria-label="Filter by response"><option value="">All responses</option><option>Pending</option><option value="Verifying">Payment verification pending</option><option>Accepted</option><option>Rejected</option></select>
 <small id="matching" role="status"></small></div>
 <div class="table-scroll"><table class="letter-register" aria-label="${host?'Sent':'Received'} selection letters">
 <thead><tr><th>${host?'Player':'Tournament'}</th><th>Status</th><th>Letter</th><th class="extra">Fee</th><th class="extra">Deadline (IST)</th>${host?'<th>Edit</th>':''}</tr></thead>
 <tbody>${rows.map((m,i)=>{
 const f=m.batch
 return `<tr>
 <td><strong>${esc(host?m.player:f.tournament)}</strong>
 <small>${esc(host?f.tournament:f.federation)} · ${esc(f.team)}</small><small>Ref. ${esc(f.reference)}</small>
 <small class="compact">${money(m.fee)} · ${date(f.deadline)}</small>
 ${host?'<a class="add-members" href="host-selection.html?id='+encodeURIComponent(f.id)+'&amp;add=1">'+icon('person-plus')+' Add players</a>':''}</td>
 <td>${letterStatus(m)}${m.responded_at?'<small>'+date(m.responded_at)+'</small>':m.status==='Pending'&&f.deadline<letterDate()?'<small>Expired</small>':''}</td>
 <td><button type="button" class="btn mini" ${host?'data-review':'data-open'}="${i}" aria-label="Open letter and details for ${esc(m.player)}">Open</button></td>
 <td class="extra">${money(m.fee)}</td><td class="extra">${date(f.deadline)}</td>
 ${host?'<td><a class="edit-letter" href="host-selection.html?id='+encodeURIComponent(f.id)+'&amp;edit=1" aria-label="Edit selection list for '+esc(f.tournament)+'">'+icon('pencil')+'</a></td>':''}</tr>`
 }).join('')}</tbody></table><p id="noLetters" class="p-3 m-0" hidden>No matching letters. Try another search or response.</p></div>`
}
function bindRegister(rows,host){
 if(!rows.length)return
 const lines=[...main.querySelectorAll('.letter-register tbody tr')]
 const terms=rows.map(({batch:f,...m})=>[m.player,m.payer_name,m.contact_email,m.mobile,m.recipient,f.federation,f.tournament,f.reference,f.team].join(' ').toLowerCase())
 lines.forEach((line,i)=>line.onclick=e=>{
  if(!e.target.closest('a'))letterDialog(rows[i].batch,rows[i],!host)
 })
 function filter(){
  const q=$('#findLetter').value.trim().toLowerCase(),status=$('#replyFilter').value
  let found=0
  lines.forEach((line,i)=>{
   line.hidden=!terms[i].includes(q)||!!status&&rows[i].status!==status
   if(!line.hidden)found++
  })
  $('#matching').textContent=found+' of '+rows.length
  $('#noLetters').hidden=!!found
 }
 $('#findLetter').oninput=$('#replyFilter').onchange=filter
 filter()
}
async function selectionPage(){
 if(page==='selection-letters')return inbox()
 const params=new URLSearchParams(location.search)
 if(params.get('trial')==='new')return publishTrial()
 if(params.has('new'))return publishTrial()
 if(id&&(params.has('edit')||params.has('add')))return composeLetter(await api('/selection/hosted/'+encodeURIComponent(id)),params.has('add'))
 await renderHostLetters()
}
let hostSerial=0
async function renderHostLetters(){
 const serial=++hostSerial
 const groups=await api('/selection/hosted')
 const rows=groups.flatMap(({letters,...batch})=>letters.map(m=>({...m,batch:{...batch,total:letters.length}})))
 if(serial!==hostSerial)return
 const payments=rows.filter(m=>m.status==='Verifying').length
 const query=$('#findLetter')?.value,filter=$('#replyFilter')?.value
 const heading=`Manage trials <span class="host-count" aria-live="polite" ${payments?'':'hidden'}>${payments}</span>`
 if($('#hostPayments')){
  if(document.querySelector('dialog[open]')||$('#hostPayments').contains(document.activeElement))return
  $('#hostHeading').innerHTML=heading
  $('#hostPayments').dataset.count=payments
  $('#hostPayments').innerHTML=letterRegister(rows,true)
  $('#sentTitle').textContent='Sent letters ('+rows.length+')'
 }else main.innerHTML=`<div class="intro"><h1 id="hostHeading">${heading}</h1></div>
 <section id="trialBoard"></section><div class="letter-row"><h2 id="sentTitle" class="m-0">Sent letters (${rows.length})</h2>${letterAction('reloadList',icon('arrow-clockwise')+' Refresh')}</div>
 <div id="hostPayments" data-count="${payments}">${letterRegister(rows,true)}</div>`
 if($('#trialBoard')&&!$('#trialBoard').childNodes.length)trialBoard(true)
 bindRegister(rows,true)
 if(rows.length&&query!==undefined){
  $('#findLetter').value=query
  $('#replyFilter').value=filter
  $('#replyFilter').onchange()
 }
 $('#reloadList').onclick=()=>location.reload()
}
async function composeLetter(existing,adding=false,trial=null){
 const group_id=existing?.id||crypto.randomUUID(),expected=existing?.revision||0
 let fixed=existing?pickLetter(existing,letterFields):{issued:letterDate(),email:user.email,phone:user.phone||''}
 const template=trial?.trial_templates
 if(template)fixed={...template.fixed}
 const art=existing||template?await loadArt(fixed):{},files={}
 const sent=existing?existing.letters.map(m=>({...pickLetter(m,memberFields),id:m.id})):[]
 const previous=adding?sent:[]
 const rows=adding?[]:sent
 if(trial){
  fixed.tournament=trial.title
  fixed.team=trial.team
  rows.push(...trial.selected.map(p=>({recipient:p.player_id,player:p.player,fee:template?.fee??''})))
 }
 const selectedAlready=id=>previous.some(r=>r.recipient===id)||rows.some(r=>r.recipient===id)
 const sender='host-selection.html'+(existing?'?id='+group_id:'')
 function step(n){
  main.innerHTML=`<a class="back" href="${sender}">← Hosted letters</a><span class="tag">Host Selection Letter · ${n} of 4</span><h1>${['Federation & tournament','Preview your letter','Select players','Review & send'][n-1]}</h1>
  <div class="letter-steps">${['Details','Preview','Players','Review'].map((s,i)=>'<span class="'+(i<n?'active':'')+'">'+s+'</span>').join('')}</div><section id="stage"></section>`
  window.scrollTo(0,0)
  return $('#stage')
 }
 function detailsStep(){
  const input=(key,title,type='text',max=100,attrs='')=>field(key,title,type,fixed[key]||'','maxlength="'+max+'" '+attrs)
  step(1).innerHTML=`<form class="panel"><h2>Federation</h2><div class="fields">${input('federation','Federation name')}${input('reference','Reference number','text',60)}<div class="wide">${input('address','Registered office address','textarea',180)}</div>${input('phone','Contact number','tel',24,'pattern="[+0-9 ()\\-]{7,24}"')}${input('email','Official email address','email',160)}
  <div class="wide"><small>Upload JPEG, PNG or WebP images up to 5 MB each. Use a transparent or white background.</small></div>
  ${artKeys.map((key,i)=>`<label>${['Federation logo','Host signature','Official stamp','Payment QR · required for paid letters'][i]}<input name="${key}" type="file" accept="image/jpeg,image/png,image/webp" ${art[key]||key==='payment_qr'?'':'required'}><canvas class="art-preview" width="280" height="120" hidden></canvas></label>`).join('')}</div>
  <h2 class="mt-4">Tournament</h2><div class="fields">${input('tournament','Tournament name','text',120)}${input('team','Team name')}${input('issued','Letter date','date')}${input('deadline','Last date of acceptance (IST)','date',100,'min="'+letterDate()+'"')}</div>
  <div class="actions">${link(sender,'Cancel')}<button class="btn gold">Next · Preview</button></div></form>`
  let loading=0
  for(const key of artKeys){
   const upload=$('[name='+key+']'),canvas=upload.nextElementSibling
   function preview(){
    const img=art[key],scale=Math.min(280/img.width,120/img.height),ctx=canvas.getContext('2d')
    ctx.clearRect(0,0,280,120)
    ctx.drawImage(img,(280-img.width*scale)/2,(120-img.height*scale)/2,img.width*scale,img.height*scale)
    canvas.hidden=false
   }
   if(art[key])preview()
   upload.onchange=async()=>{
    const chosen=upload.files[0]
    if(!chosen)return
    const next=$('form button.gold');loading++;next.disabled=true;upload.disabled=true
    try{
     if(chosen.size>5242880||!['image/jpeg','image/png','image/webp'].includes(chosen.type))throw Error()
     const img=await createImageBitmap(chosen)
     if(img.width*img.height>24000000)throw Error()
     art[key]=img;files[key]=chosen;fixed[key]='';preview()
     upload.setCustomValidity('')
    }catch{upload.setCustomValidity('Choose a valid image up to 5 MB and 24 megapixels.')}
    finally{upload.disabled=false;next.disabled=--loading>0;upload.reportValidity()}
   }
  }
  submit(async({logo,signature,stamp,payment_qr,...values})=>{
   for(const k in values){values[k]=values[k].trim();if(!values[k])throw Error('Complete all federation and tournament details.')}
   if(loading||artKeys.some(k=>k!=='payment_qr'&&!art[k]))throw Error('Choose a logo, signature and stamp.')
   if(values.issued>values.deadline)throw Error('Issue date ('+date(values.issued)+') is after the acceptance deadline ('+date(values.deadline)+'). Set the deadline to '+date(values.issued)+' or later.')
   fixed={...fixed,...values}
   previewStep()
  })
 }
 function previewStep(){
  step(2).innerHTML=`<p>The name and fee will be personalized for each player.</p><canvas class="paper" aria-label="Letter template preview"></canvas><div class="actions justify-content-center">${letterAction('previous','Previous')}${letterAction('next','Next · Select players',true)}</div>`
  letterImage($('.paper'),fixed,{player:'[Player name]',fee:null},art)
  $('#previous').onclick=detailsStep;$('#next').onclick=memberStep
 }
 function memberStep(){
  const applicants=trial?.trial_applications||[],registered=new Set(applicants.map(p=>p.player_id))
  const roster=trial?`<section class="panel mb-3"><h2>${esc(trial.title)} · Registered players (${applicants.length})</h2>
  <p>${applicants.length?'Select accepted applicants to receive a letter.':'No applications yet. You can invite other members below.'}</p>
  <div id="trialRoster">${applicants.map((p,j)=>`<button type="button" class="roster-person" data-person="${j}" ${p.status==='Accepted'?'':'disabled'}><span><strong>${esc(p.player)}</strong><small> · ${esc(p.player_id.slice(0,8))}</small></span><span>${p.status==='Verifying'?'Payment pending':p.status==='Rejected'?'Rejected':'+ Add'}</span></button>${safetyButton('member',p.player_id)}`).join('')}</div></section>`:''
  step(3).innerHTML=`${roster}${adding?'<p><strong>'+esc(fixed.tournament)+'</strong> · '+esc(fixed.team)+' · '+esc(fixed.reference)+'<br>'+previous.length+' already sent. Only new players receive a letter.</p>':''}<section class="panel"><label for="findMember">${trial?"Search other members who did not apply":"Registered members"}</label><div class="member-picker"><input id="findMember" role="combobox" aria-controls="found" aria-expanded="true" aria-autocomplete="list" autocomplete="off" type="search" placeholder="Search by name, full email or user ID" maxlength="254">${icon('search')}</div><div id="found" role="listbox" aria-multiselectable="true" aria-label="Registered members"></div><small id="directoryStatus" role="status"></small></section>
  <form class="member-form"><h2 class="mt-4" id="total"></h2><div id="memberRows"></div><div class="actions">${letterAction('previous','Previous')}<button class="btn gold">Next · Review</button></div></form>`
  const search=$('#findMember'),found=$('#found'),table=$('#memberRows')
  for(const option of main.querySelectorAll('#trialRoster button:enabled')){
   const p=applicants[option.dataset.person]
   option.onclick=()=>{
    const pos=rows.findIndex(r=>r.recipient===p.player_id)
    if(pos<0)choose({id:p.player_id,full_name:p.player})
    else{rows.splice(pos,1);update()}
   }
  }
  function update(){
   for(const option of main.querySelectorAll('#trialRoster button:enabled')){
    const selected=selectedAlready(applicants[option.dataset.person].player_id)
    option.setAttribute('aria-pressed',String(selected))
    option.lastElementChild.textContent=selected?'✓ Selected':'+ Add'
   }
   $('#total').textContent=rows.length+' selected · '+(150-previous.length)+' available for this step'
   for(const option of found.querySelectorAll('[data-member]')){
    const selected=selectedAlready(option.dataset.member)
    option.disabled=selected
    option.setAttribute('aria-selected',String(selected))
    option.lastElementChild.textContent=selected?'✓ Added':'+ Add'
   }
   table.innerHTML=recipientTable(rows,true)
   table.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{rows.splice(+b.dataset.drop,1);update()})
  }
  table.oninput=e=>{
   const {index,key}=e.target.dataset
   if(key)rows[index][key]=e.target.value
  }
  const status=$('#directoryStatus')
  let timer,seq=0,cursor=null,more=true,busy=false,active=null
  function highlight(option){
   active?.classList.remove('highlight')
   active=option
   if(!option){search.removeAttribute('aria-activedescendant');return}
   option.classList.add('highlight')
   search.setAttribute('aria-activedescendant',option.id)
   option.scrollIntoView({block:'nearest'})
  }
  function choose(person){
   if(selectedAlready(person.id))return
   if(rows.length+previous.length>=150)return notice('This list is full.')
   rows.push({recipient:person.id,player:person.full_name,fee:template?.fee??''})
   highlight(null)
   update()
   status.textContent=person.full_name+' added · '+rows.length+' selected'
  }
  async function loadMore(){
   if(!more||busy||!found.isConnected)return
   const request=seq
   busy=true;found.setAttribute('aria-busy','true')
   status.textContent='Loading members…'
   try{
    const people=await api('/selection/search','POST',{term:search.value.trim(),after_id:cursor})
    if(request!==seq||!found.isConnected)return
    for(const person of people){
     if(registered.has(person.id))continue
     const option=document.createElement('button')
     option.type='button';option.tabIndex=-1;option.id='member-'+person.id
     option.dataset.member=person.id
     option.setAttribute('role','option')
     option.disabled=selectedAlready(person.id)
     option.setAttribute('aria-selected',String(option.disabled))
     option.innerHTML='<span><strong>'+esc(person.full_name)+'</strong><small>'+esc(person.id)+'</small></span><span>'+(option.disabled?'✓ Added':'+ Add')+'</span>'
     option.onclick=()=>choose(person)
     found.append(option)
     option.insertAdjacentHTML('afterend',safetyButton('member',person.id))
    }
    cursor=people.at(-1)?.id
    more=people.length===25
    status.textContent=found.childElementCount?(more?'Scroll for more members':'All matching members shown'):'No matching members.'
    if(more&&found.scrollHeight<=found.clientHeight)requestAnimationFrame(loadMore)
   }catch(e){
    if(request!==seq)return
    more=false
    status.textContent=e.message+' '
    const retry=document.createElement('button')
    retry.className='btn mini';retry.type='button';retry.textContent='Retry'
    retry.onclick=()=>{more=true;loadMore()}
    status.append(retry)
   }finally{if(request===seq){busy=false;found.setAttribute('aria-busy','false')}}
  }
  found.onscroll=()=>{if(found.scrollTop+found.clientHeight>=found.scrollHeight-90)loadMore()}
  search.onkeydown=async e=>{
   if(e.key==='Escape'){e.preventDefault();search.value='';search.oninput();return}
   if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return
   e.preventDefault()
   const options=()=>[...found.querySelectorAll('[data-member]:enabled')]
   const index=options().indexOf(active)
   if(e.key==='Enter')return (active||options()[0])?.click()
   if(e.key==='ArrowUp')return highlight(options()[Math.max(0,index-1)])
   if(index+1===options().length&&more)await loadMore()
   highlight(options()[index+1]||active)
  }
  search.onblur=()=>highlight(null)
  search.oninput=()=>{
   seq++;clearTimeout(timer);highlight(null);cursor=null;busy=false;more=true
   found.replaceChildren();found.scrollTop=0
   status.textContent='Loading members…'
   if(search.value.trim())timer=setTimeout(loadMore,200)
   else loadMore()
  }
  loadMore()
  if(adding){
   $('#previous').textContent='Cancel'
   $('#previous').onclick=()=>go(sender)
  }else $('#previous').onclick=previewStep
  update()
  submit(async()=>{
   if(!rows.length)throw Error('Select at least one member.')
   if(trial&&(!fixed.deadline||fixed.deadline<letterDate())){
    const old=fixed.deadline
    detailsStep()
    notice(old?'The letter acceptance deadline ('+date(old)+') has passed. Choose '+date(letterDate())+' or later.':'Complete your letter details. Your recipients are saved.')
    return
   }
   for(const r of rows){
    r.player=r.player.trim()
    if(!r.player||r.fee==='')throw Error('Enter a player name and fee for everyone. Use 0 for free.')
    r.fee=Number(r.fee)
   }
   if(rows.some(r=>r.fee>0))return chooseQR()
   reviewStep()
  })
 }
 async function chooseQR(){
  const box=step(4)
  box.innerHTML=`<section class="panel"><h2>Confirm the selection fee QR</h2>
  <p>Check the payee before sending. This choice applies to the letters you’re preparing.</p>
  <label>Saved payment codes<select id="savedCode"></select></label>
  <canvas id="qrPreview" class="pay-code" hidden></canvas>
  <p id="qrState" role="status"></p>
  <label>Upload a different QR (JPG, PNG or WebP up to 5 MB)<input type="file" id="newCode" accept="image/jpeg,image/png,image/webp"></label>
  <div class="actions mt-3">${letterAction('backToMembers','Back to players')}${letterAction('useCode','Continue with this QR',true)}</div></section>`
  const picker=$('#savedCode'),preview=$('#qrPreview'),state=$('#qrState'),upload=$('#newCode'),next=$('#useCode')
  const codes=new Map()
  let chosen=null,seq=0
  next.disabled=true
  $('#backToMembers').onclick=memberStep
  function add(key,title){
   if(!key||codes.has(key))return
   codes.set(key,title);picker.add(new Option(title,key))
  }
  function display(img,key,file){
   preview.width=img.width;preview.height=img.height
   preview.getContext('2d').drawImage(img,0,0);preview.hidden=false
   chosen={img,key,file};next.disabled=false
   state.textContent=file?'Replacement QR ready.':key===trial?.qr?'This is the trial payment QR. Confirm you also want to use it for selection fees.':'Saved QR ready. No upload needed.'
  }
  function reset(){
   chosen=null;next.disabled=true;preview.hidden=true
   return ++seq
  }
  picker.onchange=async()=>{
   const task=reset(),key=picker.value
   upload.value=''
   if(!key){state.textContent='Choose a saved QR or upload one to collect a fee.';return}
   state.textContent='Loading QR…'
   try{
    const img=await letterLogo(key)
    if(seq===task)display(img,key,null)
   }catch{if(seq===task)state.textContent='Could not load this QR. Choose another code or retry.'}
  }
  upload.onchange=async()=>{
   const file=upload.files[0]
   if(!file)return
   const task=reset()
   picker.value=''
   try{
    if(file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error()
    const img=await createImageBitmap(file)
    if(img.width*img.height>24000000)throw Error()
    if(task===seq)display(img,'',file)
   }catch{if(task===seq)state.textContent='Choose a readable JPG, PNG or WebP up to 5 MB and 24 megapixels.'}
  }
  next.onclick=()=>{
   if(!chosen)return
   fixed.payment_qr=chosen.key
   art.payment_qr=chosen.img
   if(chosen.file)files.payment_qr=chosen.file
   else delete files.payment_qr
   reviewStep()
  }
  picker.add(new Option('Choose a saved QR',''))
  add(fixed.payment_qr,'Current selection QR')
  add(template?.fixed.payment_qr,'Original selection QR')
  add(trial?.qr,'This trial’s payment QR')
  if(art.payment_qr){
   picker.value=fixed.payment_qr||''
   display(art.payment_qr,fixed.payment_qr,files.payment_qr)
  }else if(trial?.qr){
   picker.value=trial.qr;picker.onchange()
  }else state.textContent='Checking for saved codes…'
  const [batches,templates]=await Promise.all([
   db.from('selection_batches').select('payment_qr,tournament,reference').eq('host_id',user.id).not('payment_qr','is',null).order('updated_at',{ascending:false}),
   db.from('trial_templates').select('fixed').eq('host_id',user.id)
  ])
  if(!box.isConnected)return
  for(const x of batches.data||[])add(x.payment_qr,x.tournament+' · '+x.reference)
  for(const x of templates.data||[])add(x.fixed?.payment_qr,x.fixed?.tournament+' · template')
  if(!chosen&&!seq)state.textContent=codes.size?'Select a saved QR to preview it, or upload a different one.':batches.error||templates.error?'Could not load saved codes. Go back and retry.':'No selection QR saved. Upload one for these paid letters.'
 }

 function reviewStep(){
  const separate=adding&&(!fixed.payment_qr||fixed.payment_qr!==existing.payment_qr)&&rows.some(r=>r.fee>0)
  const sendId=separate?crypto.randomUUID():group_id
  step(4).innerHTML=`<div class="letter-review"><canvas class="paper" aria-label="Sample personalized letter"></canvas><article class="panel"><span class="tag">Shared details</span><h2 class="mt-2">${esc(fixed.federation)}</h2><p>${esc(fixed.address)}<br>${esc(fixed.email)} · ${esc(fixed.phone)}</p><p>Ref. ${esc(fixed.reference)} · ${letterDay(fixed.issued)}</p><h3>${esc(fixed.tournament)}</h3><p>${esc(fixed.team)} · Respond by ${letterDay(fixed.deadline)}</p><p>${adding?'Only the new players below will receive letters. Existing replies stay unchanged.':expected?'Accepted letters and submitted payments keep their status and fee. Other changed letters return to Pending.':'Letters go directly to the selected Arena OS inboxes. No external email is sent.'}</p></article></div>
  <h2 class="mt-4">Recipients (${rows.length})</h2>${recipientTable(rows)}<div class="actions">${letterAction('previous','Previous')}${letterAction('finalize',adding?'Send to new players ('+rows.length+')':expected?'Finalize changes':'Finalize & send ('+rows.length+')',true)}</div>`
  if(separate)$('#stage').insertAdjacentHTML('afterbegin','<p>These new recipients will receive a separate list so existing recipients keep their original payment QR.</p>')
  letterImage($('.paper'),fixed,rows[0],art)
  main.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>letterDialog(fixed,rows[b.dataset.review],false,art))
  $('#previous').onclick=memberStep
  $('#finalize').onclick=async()=>{
   $('#finalize').disabled=true;$('#previous').disabled=true
   try{
    for(const k of artKeys)if(!fixed[k]&&files[k])fixed[k]=(await api('/selection/logo','POST',files[k])).key
    await api('/selection/send','POST',{group_id:sendId,expected:separate?0:expected,fixed,members:(separate?rows:[...previous,...rows]).map(m=>pickLetter(m,memberFields))})
    go('host-selection.html?id='+sendId,adding?'New players added and notified.':expected?'Selection list updated.':'Selection letters delivered.')
   }catch(e){notice(e.message);$('#finalize').disabled=false;$('#previous').disabled=false}
  }
 }
 if(trial){
  memberStep()
 }else if(adding&&fixed.deadline>=letterDate()&&art.logo&&art.signature&&art.stamp){
  memberStep()
 }else{
  if(adding){
   rows.unshift(...previous.splice(0));adding=false
   notice('Update the deadline or missing images before adding players. Your details are prefilled.')
  }
  detailsStep()
 }
}
