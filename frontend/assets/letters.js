const letterDate=()=>new Date(Date.now()+19800000).toISOString().slice(0,10)
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
const letterDay=s=>new Date(s+'T12:00').toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})
const letterStatus=l=>'<span class="ls '+l.status+'">'+l.status+'</span>'
const letterAction=(key,title,gold=false)=>'<button type="button" id="'+key+'" class="btn '+(gold?'gold':'')+'">'+title+'</button>'
const letterFields=['federation','address','email','phone','logo','reference','issued','deadline','team','tournament']
const memberFields=['recipient','player','contact_email','mobile','fee']
const pickLetter=(obj,fields)=>Object.fromEntries(fields.map(k=>[k,obj[k]]))
const letterLogos=new Map()
function letterShortcuts(){
 return `<section class="letter-links"><a href="selection-letters.html">${icon('envelope-paper')}<div><strong>Selection Letters <span class="letter-count" hidden></span></strong><small>View invitations and respond</small></div>${icon('arrow-up-right')}</a><a href="host-selection.html">${icon('send')}<div><strong>Host Selection Letter</strong><small>Create letters and track replies</small></div>${icon('arrow-up-right')}</a></section>`
}
let countSerial=0
async function refreshLetterCount(){
 const serial=++countSerial
 try{
  const {count}=await api('/selection/count')
  if(serial!==countSerial)return
  document.querySelectorAll('.letter-count').forEach(el=>{el.textContent=count;el.hidden=count===0})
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
function letterImage(canvas,f,m,img){
 canvas.width=1440;canvas.height=2036
 const c=canvas.getContext('2d'),ink='#101b32',gold='#946715',faint='#465369'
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
 rect(0,0,1440,2036,'#fffefb');rect(0,0,1440,28,ink);rect(0,28,1440,8,'#d6ac59')
 const ratio=Math.min(178/img.width,178/img.height)
 c.drawImage(img,204-img.width*ratio/2,191-img.height*ratio/2,img.width*ratio,img.height*ratio)
 rect(337,99,3,195,'#e4d6b6')
 text(f.federation,379,146,51,946,ink,700,'Georgia')
 block(f.address,379,201,940,2,28,35,faint,400,'Arial')
 text('Contact No.  '+f.phone+'     •     Email  '+f.email,379,283,26,940,faint)
 rect(112,348,1216,3,ink)
 text('Ref. No.  '+f.reference,112,405,29,740,ink,700)
 c.textAlign='right';text('Date  '+letterDay(f.issued),1328,405,29,445,faint);c.textAlign='center'
 text('OFFICIAL PLAYER SELECTION LETTER',720,563,50,1220,ink,700,'Georgia')
 rect(627,606,186,5,'#c6973e')
 c.textAlign='left'
 text('To,',112,704,36,1200,ink,400,'Georgia')
 text(m.player,112,764,42,1200,ink,700,'Georgia')
 block('Subject: Selection for participation in '+f.tournament,112,872,1216,2,37,48,ink,700)
 text('Dear '+m.player+',',112,1017,37,1216,ink,400,'Georgia')
 block('We are pleased to inform you that you have been officially selected to represent '+f.team+' in the upcoming '+f.tournament+', organised by '+f.federation+'.',112,1106,1216,5,38,52)
 block('Your selection is based on your performance, skills and dedication. We congratulate you on this achievement and look forward to your participation in the tournament.',112,1416,1216,4,38,52)
 rect(112,1660,1216,186,'#f6f2e8');rect(112,1660,8,186,'#be933e')
 text('LAST DATE OF ACCEPTANCE',158,1725,24,635,gold,700)
 text(letterDay(f.deadline),158,1794,41,630,ink,700,'Georgia')
 text('PARTICIPATION FEE',861,1725,24,410,gold,700)
 text(m.fee===null?'[Individual fee]':money(m.fee),861,1794,41,409,ink,700)
 rect(0,1932,1440,104,ink)
 text('ARENA OS',112,1998,34,240,'#f6cb73',700)
 text('BY FINVISEAI',318,1998,22,220,'#fff',700)
 c.textAlign='right';text(f.federation,1328,1998,26,755,'#fff')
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
 const img=image||await letterLogo(f.logo)
 const dialog=document.createElement('dialog')
 dialog.className='letter-modal'
 const expired=f.deadline<letterDate()
 dialog.innerHTML=`<div class="letter-bar"><strong>${esc(m.player)}</strong>${m.status?letterStatus(m):''}${letterAction('dismiss','Close')}</div>
 <div class="letter-info"><p>${esc(f.team)} · ${esc(f.tournament)} · ${money(m.fee)}</p><small><span id="currentContact">${esc(m.contact_email||'')} ${esc(m.mobile||'')}</span> · Deadline ${letterDay(f.deadline)} IST</small>
 ${canAnswer?'<p class="mt-2">Sent by an Arena OS member. Confirm the federation and any fee independently before paying.</p>':'<small class="d-block">Member ID · '+esc(m.recipient)+'</small>'}
 ${canAnswer?`<details class="correct-contact"><summary>Edit contact for this letter</summary>
 <form><div class="fields">${field('mail','Email','email',m.contact_email||user.selection_email||user.email,'data-optional maxlength="254"')}${field('mobile_number','Mobile','tel',m.mobile||user.phone||'','data-optional maxlength="24"')}</div>
 <small>Saving shares these details with this host only. Your response stays the same.</small>
 <button class="btn mini" type="submit">Save contact</button><output role="status"></output></form></details>`:''}
 <canvas class="paper" aria-label="Selection letter for ${esc(m.player)}"></canvas></div>
 <div class="letter-bar">${letterAction('downloadLetter',icon('download')+' PNG')}${canAnswer&&m.status==='Pending'?(expired?'<span>Deadline passed</span>':letterAction('rejectLetter','Reject')+letterAction('acceptLetter','Accept',true)):''}<span role="alert"></span></div>`
 document.body.append(dialog)
 dialog.onclose=()=>dialog.remove()
 const canvas=dialog.querySelector('canvas')
 letterImage(canvas,f,m,img)
 dialog.querySelector('#dismiss').onclick=()=>dialog.close()
 dialog.querySelector('#downloadLetter').onclick=()=>saveLetter(canvas,m.player+'-'+f.reference)
 const contact=dialog.querySelector('form')
 if(contact)contact.onsubmit=async e=>{
  e.preventDefault()
  const mail=contact.elements.mail.value.trim(),mobile_number=contact.elements.mobile_number.value.trim()
  const output=contact.querySelector('output')
  const controls=dialog.querySelectorAll('button')
  controls.forEach(b=>b.disabled=true)
  try{
   const {version}=await api('/selection/letters/'+m.id+'/contact','PUT',{mail,mobile_number,expected:m.version})
   Object.assign(m,{version,contact_email:mail,mobile:mobile_number})
   dialog.querySelector('#currentContact').textContent=mail+' '+mobile_number
   output.textContent='Saved for this letter.'
  }catch(err){output.textContent=err.message}finally{controls.forEach(b=>b.disabled=false)}
 }
 async function answer(decision){
  if(!confirm((decision==='Accepted'?'Accept':'Reject')+' this selection for '+f.tournament+'? Your response will be shared with the host.'))return
  const buttons=dialog.querySelectorAll('#acceptLetter,#rejectLetter')
  buttons.forEach(b=>b.disabled=true)
  try{
   await api('/selection/answer/'+m.id,'POST',{expected:m.version,decision})
   dialog.close();await inbox();notice('Response saved · '+decision)
  }catch(e){dialog.querySelector('[role=alert]').textContent=e.message;buttons.forEach(b=>b.disabled=false)}
 }
 if(dialog.querySelector('#acceptLetter')){
  dialog.querySelector('#acceptLetter').onclick=()=>answer('Accepted')
  dialog.querySelector('#rejectLetter').onclick=()=>answer('Rejected')
 }
 dialog.showModal()
 }catch(e){notice(e.message)}
}
async function inbox(){
 const items=await api('/selection/inbox')
 main.innerHTML=`<a class="back" href="dashboard.html">← Dashboard</a><span class="tag">Player inbox</span><div class="intro"><h1>Selection Letters (${items.length})</h1></div>
 <p>${items.filter(l=>l.status==='Pending'&&l.batch.deadline>=letterDate()).length} awaiting your response · Deadlines end at midnight in India.</p>
 ${letterRegister(items,false)}
 <details class="panel mt-4"><summary>My selection contact details</summary><p class="mt-3">Member ID · ${esc(user.id)}</p><form><small>These defaults are separate from your sign-in email.</small>${field('selection_email','Contact email','email',user.selection_email||user.email,'maxlength="254"')}${field('phone','Mobile number','tel',user.phone||'','data-optional maxlength="24"')}<label class="share"><input type="checkbox" name="share" ${user.share_selection_contact?'checked':''}> Share my email and phone with members searching for players</label><button class="btn">Save contact preferences</button></form></details>`
 bindRegister(items,false)
 submit(async d=>{await api('/selection/contact','PUT',{selection_email:d.selection_email.trim(),phone:d.phone.trim(),share_selection_contact:!!d.share});user.selection_email=d.selection_email.trim();user.phone=d.phone.trim();user.share_selection_contact=!!d.share;notice('Contact preferences saved.')})
 refreshLetterCount()
}
function recipientTable(rows,editable=false,host=false){
 if(!rows.length)return '<p class="panel">Search for members above to start your selection list.</p>'
 return `<div class="table-scroll"><table class="selection-table"><thead><tr><th>Player / Account ID</th><th>Email</th><th>Mobile</th><th>Fee (INR)</th>${host?'<th>Status</th>':''}<th>Actions</th></tr></thead><tbody>${rows.map((r,i)=>{
  const cell=(key,label,type,attrs)=>editable?`<input type="${type}" aria-label="${label} ${i+1}" data-key="${key}" data-index="${i}" value="${esc(r[key])}" ${attrs}>`:esc(r[key]||'—')
  return `<tr><td>${cell('player','Player','text','required maxlength="100"')}<small class="d-block">${esc(r.recipient)}</small></td><td>${cell('contact_email','Email','email','maxlength="254"')}</td><td>${cell('mobile','Mobile','tel','maxlength="24" pattern="[+0-9 ()\\-]{7,24}"')}</td><td>${editable?cell('fee','Fee','number','required min="0" max="9999999999.99" step="0.01"'):money(r.fee)}</td>${host?'<td>'+letterStatus(r)+(r.responded_at?'<small class="d-block">'+date(r.responded_at)+'</small>':'')+'</td>':''}<td>${editable?(r.id?'Sent':'<button type="button" class="btn mini danger" data-drop="'+i+'">Remove</button>'):'<button type="button" class="btn mini" data-review="'+i+'">'+(host?'Details':'Preview')+'</button>'}</td></tr>`
 }).join('')}</tbody></table></div>`
}
function letterRegister(rows,host){
 if(!rows.length)return '<p class="panel">'+(host?'Finalized letters and player responses will appear here.':'Your letters will appear here when a host selects you.')+'</p>'
 return `<div class="register-tools">
 <input type="search" id="findLetter" aria-label="Search letters" placeholder="${host?'Search player, email, team or tournament':'Search tournament, team or federation'}">
 <select id="replyFilter" aria-label="Filter by response"><option value="">All responses</option><option>Pending</option><option>Accepted</option><option>Rejected</option></select>
 <small id="matching" role="status"></small></div>
 <div class="table-scroll"><table class="letter-register" aria-label="${host?'Sent':'Received'} selection letters">
 <thead><tr><th>${host?'Player':'Tournament'}</th><th>Status</th><th>Letter</th><th class="extra">Fee</th><th class="extra">Deadline (IST)</th>${host?'<th>Edit</th>':''}</tr></thead>
 <tbody>${rows.map((m,i)=>{
 const f=m.batch
 return `<tr>
 <td><strong>${esc(host?m.player:f.tournament)}</strong>
 <small>${esc(host?f.tournament:f.federation)} · ${esc(f.team)}</small><small>Ref. ${esc(f.reference)}</small>
 <small class="compact">${money(m.fee)} · ${date(f.deadline)}</small></td>
 <td>${letterStatus(m)}${m.responded_at?'<small>'+date(m.responded_at)+'</small>':m.status==='Pending'&&f.deadline<letterDate()?'<small>Expired</small>':''}</td>
 <td><button type="button" class="btn mini" ${host?'data-review':'data-open'}="${i}" aria-label="Open letter and details for ${esc(m.player)}">Open</button></td>
 <td class="extra">${money(m.fee)}</td><td class="extra">${date(f.deadline)}</td>
 ${host?'<td><a class="edit-letter" href="host-selection.html?id='+encodeURIComponent(f.id)+'&amp;edit=1" aria-label="Edit selection list for '+esc(f.tournament)+'">'+icon('pencil')+'</a></td>':''}</tr>`
 }).join('')}</tbody></table><p id="noLetters" class="p-3 m-0" hidden>No matching letters. Try another search or response.</p></div>`
}
function bindRegister(rows,host){
 if(!rows.length)return
 const lines=[...main.querySelectorAll('.letter-register tbody tr')]
 const terms=rows.map(({batch:f,...m})=>[m.player,m.contact_email,m.mobile,m.recipient,f.federation,f.tournament,f.reference,f.team].join(' ').toLowerCase())
 lines.forEach((line,i)=>line.querySelector('button').onclick=()=>letterDialog(rows[i].batch,rows[i],!host))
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
 if(params.has('new'))return composeLetter()
 if(id&&params.has('edit'))return composeLetter(await api('/selection/hosted/'+encodeURIComponent(id)))
 const groups=await api('/selection/hosted')
 const rows=groups.flatMap(({letters,...batch})=>letters.map(m=>({...m,batch})))
 main.innerHTML=`<div class="intro"><h1>Host Selection Letter</h1>${link('host-selection.html?new=1','+ Create selection list',true)}</div>
 <div class="letter-row"><h2 class="m-0">Sent letters (${rows.length})</h2>${letterAction('reloadList',icon('arrow-clockwise')+' Refresh')}</div>
 ${letterRegister(rows,true)}`
 bindRegister(rows,true)
 $('#reloadList').onclick=()=>location.reload()
}
async function composeLetter(existing){
 const group_id=existing?.id||crypto.randomUUID(),expected=existing?.revision||0
 let fixed=existing?pickLetter(existing,letterFields):{issued:letterDate(),email:user.email,phone:user.phone||''}
 let logo=existing?await letterLogo(existing.logo):null,file=null
 const rows=existing?existing.letters.map(m=>({...pickLetter(m,memberFields),id:m.id})):[]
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
  <label class="wide">Federation logo · JPEG, PNG or WebP up to 5 MB<input name="image" type="file" accept="image/jpeg,image/png,image/webp" ${logo?'':'required'}></label><canvas id="crest" width="180" height="180" ${logo?'':'hidden'}></canvas></div>
  <h2 class="mt-4">Tournament</h2><div class="fields">${input('tournament','Tournament name','text',120)}${input('team','Team name')}${input('issued','Letter date','date')}${input('deadline','Last date of acceptance (IST)','date',100,'min="'+letterDate()+'"')}</div>
  <div class="actions">${link(sender,'Cancel')}<button class="btn gold">Next · Preview</button></div></form>`
  function crest(){
   const canvas=$('#crest'),ctx=canvas.getContext('2d')
   ctx.clearRect(0,0,180,180)
   const ratio=Math.min(180/logo.width,180/logo.height)
   ctx.drawImage(logo,(180-logo.width*ratio)/2,(180-logo.height*ratio)/2,logo.width*ratio,logo.height*ratio)
   canvas.hidden=false
  }
  if(logo)crest()
  const upload=$('[name=image]')
  upload.onchange=async()=>{
   const chosen=upload.files[0]
   if(!chosen)return
   const next=$('form button.gold');next.disabled=true
   try{
    if(chosen.size>5242880||!['image/jpeg','image/png','image/webp'].includes(chosen.type))throw Error()
    const img=await createImageBitmap(chosen)
    if(img.width*img.height>24000000)throw Error()
    logo=img;file=chosen;fixed.logo='';crest()
    upload.setCustomValidity('')
   }catch{upload.setCustomValidity('Choose a valid JPEG, PNG or WebP under 5 MB and 24 megapixels.');upload.reportValidity()}
   finally{next.disabled=false}
  }
  submit(async({image,...values})=>{
   for(const k in values){values[k]=values[k].trim();if(!values[k])throw Error('Complete all federation and tournament details.')}
   if(!logo)throw Error('Choose a logo first.')
   if(values.issued>values.deadline)throw Error('Issue date must be on or before the deadline.')
   fixed={...values,logo:fixed.logo||''}
   previewStep()
  })
 }
 function previewStep(){
  step(2).innerHTML=`<p>The name and fee will be personalized for each player.</p><canvas class="paper" aria-label="Letter template preview"></canvas><div class="actions justify-content-center">${letterAction('previous','Previous')}${letterAction('next','Next · Select players',true)}</div>`
  letterImage($('.paper'),fixed,{player:'[Player name]',fee:null},logo)
  $('#previous').onclick=detailsStep;$('#next').onclick=memberStep
 }
 function memberStep(){
  step(3).innerHTML=`<section class="panel"><label for="findMember">Find a member</label><div class="member-picker"><input id="findMember" role="combobox" aria-controls="found" aria-expanded="false" aria-autocomplete="list" autocomplete="off" type="search" placeholder="Name, full email or user ID" maxlength="254">${icon('chevron-down')}<div id="found" hidden role="listbox" aria-label="Matching members"></div></div><small>Type at least two characters. Shared contact details fill automatically. Delivery follows the account ID, even if you edit an email.</small></section>
  <form class="member-form"><h2 class="mt-4" id="total"></h2><div id="memberRows"></div><div class="actions">${letterAction('previous','Previous')}<button class="btn gold">Next · Review</button></div></form>`
  const search=$('#findMember'),found=$('#found'),table=$('#memberRows')
  function update(){
   $('#total').textContent=rows.length+' selected · up to 150'
   table.innerHTML=recipientTable(rows,true)
   table.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{rows.splice(+b.dataset.drop,1);update()})
  }
  table.oninput=e=>{
   const {index,key}=e.target.dataset
   if(key)rows[index][key]=e.target.value
  }
  let timer,seq=0,active=-1
  function closeResults(){
   seq++;clearTimeout(timer);active=-1
   found.hidden=true;found.replaceChildren()
   search.setAttribute('aria-expanded','false');search.removeAttribute('aria-activedescendant')
  }
  search.onblur=closeResults
  found.onmousedown=e=>e.preventDefault()
  search.onkeydown=e=>{
   if(e.key==='Escape')return closeResults()
   const options=[...found.querySelectorAll('button:enabled')]
   if(!options.length)return
   if(e.key==='Enter'){e.preventDefault();return options[Math.max(active,0)].click()}
   if(!['ArrowDown','ArrowUp'].includes(e.key))return
   e.preventDefault()
   active=e.key==='ArrowDown'?(active+1)%options.length:active<=0?options.length-1:active-1
   options.forEach((o,i)=>o.setAttribute('aria-selected',String(active===i)))
   search.setAttribute('aria-activedescendant',options[active].id)
   options[active].scrollIntoView({block:'nearest'})
  }
  search.onfocus=()=>{if(search.value.trim())search.oninput()}
  search.oninput=()=>{
   closeResults()
   const term=search.value.trim(),request=seq
   clearTimeout(timer);found.replaceChildren()
   if(term.length<2)return
   found.hidden=false;search.setAttribute('aria-expanded','true');found.textContent='Searching…'
   timer=setTimeout(async()=>{
    try{
     const people=await api('/selection/search','POST',{term})
     if(seq!==request)return
     found.innerHTML=people.map((p,i)=>`<button type="button" role="option" id="member-${i}" tabindex="-1" data-person="${i}" ${rows.some(m=>m.recipient===p.id)?'disabled':''}><strong>${esc(p.full_name)}</strong> ${esc(p.email||'')}<small>${esc(p.id)}</small></button>`).join('')||'No matching member. Try the full email or user ID.'
     found.querySelectorAll('button').forEach(b=>b.onclick=()=>{
      const p=people[b.dataset.person]
      if(rows.length>=150)return notice('This list is full.')
      if(rows.some(m=>m.recipient===p.id))return
      rows.push({recipient:p.id,player:p.full_name,contact_email:p.email||'',mobile:p.phone||'',fee:''})
      search.value='';closeResults();update();search.focus();table.querySelector('tbody tr:last-child').scrollIntoView({block:'nearest'})
     })
    }catch(e){if(request===seq)found.textContent=e.message}
   },260)
  }
  $('#previous').onclick=previewStep
  update()
  submit(async()=>{
   if(!rows.length)throw Error('Select at least one member.')
   for(const r of rows){
    r.player=r.player.trim();r.contact_email=r.contact_email.trim();r.mobile=r.mobile.trim()
    if(!r.player||r.fee==='')throw Error('Enter a player name and fee for everyone. Use 0 for free.')
    r.fee=Number(r.fee)
   }
   reviewStep()
  })
 }
 function reviewStep(){
  step(4).innerHTML=`<div class="letter-review"><canvas class="paper" aria-label="Sample personalized letter"></canvas><article class="panel"><span class="tag">Shared details</span><h2 class="mt-2">${esc(fixed.federation)}</h2><p>${esc(fixed.address)}<br>${esc(fixed.email)} · ${esc(fixed.phone)}</p><p>Ref. ${esc(fixed.reference)} · ${letterDay(fixed.issued)}</p><h3>${esc(fixed.tournament)}</h3><p>${esc(fixed.team)} · Respond by ${letterDay(fixed.deadline)}</p><p>${expected?'Changed letters return to Pending for a fresh decision. Unchanged responses stay intact.':'Letters go directly to the selected Arena OS inboxes. No external email is sent.'}</p></article></div>
  <h2 class="mt-4">Recipients (${rows.length})</h2>${recipientTable(rows)}<div class="actions">${letterAction('previous','Previous')}${letterAction('finalize',expected?'Finalize changes':'Finalize & send ('+rows.length+')',true)}</div>`
  letterImage($('.paper'),fixed,rows[0],logo)
  main.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>letterDialog(fixed,rows[b.dataset.review],false,logo))
  $('#previous').onclick=memberStep
  $('#finalize').onclick=async()=>{
   $('#finalize').disabled=true;$('#previous').disabled=true
   try{
    if(!fixed.logo)fixed.logo=(await api('/selection/logo','POST',file)).key
    await api('/selection/send','POST',{group_id,expected,fixed,members:rows.map(m=>pickLetter(m,memberFields))})
    go('host-selection.html?id='+group_id,expected?'Selection list updated.':'Selection letters delivered.')
   }catch(e){notice(e.message);$('#finalize').disabled=false;$('#previous').disabled=false}
  }
 }
 detailsStep()
}
