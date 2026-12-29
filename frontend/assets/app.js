// Canvas colors come from the same global palette as the page.
const arenaColor = (() => {
 const palette = new Map()
 return key => {
  if(!palette.has(key))palette.set(key,getComputedStyle(document.documentElement).getPropertyValue('--arena-'+key).trim())
  return palette.get(key)
 }
})()
const $=s=>document.querySelector(s),main=$('main'),nav=$('nav')
const storageKey='sb-'+new URL(arena.url).hostname.split('.')[0]+'-auth-token'
// The SDK may discard a revoked refresh token during initialization.
let hadSession=false,leaving=false,loggingOut=false
try{hadSession=!!localStorage.getItem(storageKey)}catch{}
const db=supabase.createClient(arena.url,arena.key,{auth:{flowType:'pkce',storageKey}})
function leaveSession(){
 if(!leaving){
  leaving=true
  main.replaceChildren()
  nav.replaceChildren()
  $('#notice').hidden=true
  try{sessionStorage.removeItem('message')}catch{}
  try{localStorage.removeItem(storageKey)}catch{}
  location.replace(loggingOut?'login.html':'signup.html')
 }
 // Stop dependent page rendering and error handlers while navigating.
 return new Promise(()=>{})
}
document.querySelector('footer')?.insertAdjacentHTML('beforeend','<div class="policy-links"><a href="/privacy.html">Privacy Policy</a><a href="/terms.html">Terms</a><a href="/delete-account.html">Delete account</a><a href="/safety.html">Safety</a><a href="/support.html">Support</a></div>')
const page=location.pathname.split('/').pop().replace('.html','')||'index'
const id=new URLSearchParams(location.search).get('id')
const path='/tournaments/'+encodeURIComponent(id)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=n=>'<i aria-hidden="true" class="bi bi-'+n+'"></i>'
const link=(href,label,gold=false)=>`<a class="btn ${gold?'gold':''}" href="${esc(href)}">${label}</a>`
const details=t=>'tournament-details.html?id='+t.id
const date=v=>new Date(v.length===10?v+'T12:00':v).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric',...(v.length>10?{hour:'2-digit',minute:'2-digit'}:{})})
const status=t=>t.status==='draft'?'Draft':t.closed||Date.now()>=Date.parse(t.registration_deadline)?'Closed':t.registered>=t.maximum_teams?'Full':Date.now()<Date.parse(t.registration_start)?'Upcoming':'Open'
let user,timer
function notice(msg){clearTimeout(timer);$('#notice').textContent=msg;$('#notice').hidden=false;timer=setTimeout(()=>$('#notice').hidden=true,6500)}
function go(url,msg){if(msg)sessionStorage.setItem('message',msg);location.assign(url)}
async function api(url,method='GET',data){
 const session=(await db.auth.getSession()).data.session
 if(!session)return leaveSession()
 const file=data instanceof File
 const r=await fetch('/api'+url,{method,headers:{Authorization:'Bearer '+session.access_token,...(data?{'Content-Type':file?data.type:'application/json'}:{})},body:file?data:JSON.stringify(data)})
 if(r.status===401){
  // An earlier request can finish after a fresh sign-in in another tab.
  const current=(await db.auth.getSession()).data.session
  if(current&&current.access_token!==session.access_token){
   location.reload()
   return new Promise(()=>{})
  }
  return leaveSession()
 }
 const json=await r.json().catch(()=>({}))
 if(!r.ok)throw Error(json.error||'Unable to complete request.')
 return json
}
function submit(fn){
 $('form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,body=Object.fromEntries(new FormData(f))
 const buttons=[...f.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true)
 try{await fn(body,e.submitter,f)}catch(err){notice(err.message)}finally{buttons.forEach(b=>b.disabled=false)}}
}
function field(key,title,type='text',value='',attrs=''){
 const a=`name="${key}" ${attrs} ${attrs.includes('data-optional')?'':'required'}`
 return `<label>${title}${Array.isArray(type)?`<select ${a}>${type.map(x=>`<option ${x===value?'selected':''}>${esc(x)}</option>`).join('')}</select>`:type==='textarea'?`<textarea rows="4" ${a}>${esc(value)}</textarea>`:`<input type="${type}" value="${esc(value)}" ${a}>`}</label>`
}
function home(){
 main.innerHTML=`<section class="hero"><div><span class="tag">ArenaOS by FinviseAI</span><h1>Your game.<br><b>Your arena.</b></h1><p>Host a tournament, bring your team to the pitch, and manage every registration in one place.</p><div class="actions">${link(user?'selection-letters.html':'signup.html',(user?'Selection Letters <span class="letter-count" aria-live="polite" hidden></span>':'Get started')+' &nbsp; '+icon('arrow-up-right'),true)}${link(user?'join-tournament.html':'login.html',user?'Join a tournament':'Sign in')}</div></div><canvas width="1200" height="1200" aria-label="Gold and midnight football"></canvas></section>`
 ball($('canvas'))
}
// Only identifiers are sent. The database resolves the author of each item.
function safetyButton(kind,id,owner){
 if(!id||id===user.id||owner===user.id)return ''
 return '<button type="button" class="safety-action" data-safety="'+kind+'" data-ref="'+esc(id)+'">'+icon('shield-exclamation')+' Report or block</button>'
}
async function safetyCall(op,p={}){
 const {data,error}=await db.rpc('safety',{op,p})
 if(error)throw Error(error.code==='P0001'?error.message:'Safety service unavailable. Please refresh or contact support.')
 return data
}
const safetyChoice=`<label>Who manages this account?<select required name="account"><option value="">Select one</option><option value="personal">I am 18 or older and manage my own account</option><option value="guardian">I am a parent or guardian managing a minor’s account</option><option value="minor">I am under 18</option></select></label>
<p class="safety-help">For players aged 13–17, a verified parent or guardian must manage the account. Use only the adult’s name and contact details at sign-up. Guardian accounts stay out of member search and only receive new selection letters from hosts who accepted their trial application. Never share passwords, private photos or payment codes.</p>`
function safetyModal(title,body,mandatory=false){
 const d=document.createElement('dialog')
 d.className='arena-safety'
 d.setAttribute('aria-label',title)
 d.innerHTML='<h2>'+esc(title)+'</h2>'+body+'<p role="alert"></p>'+(mandatory?'':'<button type="button" class="btn" data-dismiss>Close</button>')
 document.body.append(d)
 if(mandatory)d.oncancel=e=>e.preventDefault()
 else d.querySelector('[data-dismiss]').onclick=()=>d.close()
 d.onclose=()=>d.remove()
 d.showModal()
 return d
}
async function safetyConsent(){
 const child=sessionStorage.getItem('teenConsent')===user.id||await adultCheck()
 const d=safetyModal('Play safely',`<form>${safetyChoice}
 <label class="policy-check"><input type="checkbox" required><span>I agree to the <a href="/terms.html">Terms of Use</a>, <a href="/safety.html">Community Standards</a> and <a href="/privacy.html">Privacy Policy</a>.</span></label>
 <button class="btn gold">Continue</button> <button type="button" class="btn" data-exit>Sign out</button></form><a href="/delete-account.html">Delete account</a>`,true)
 if(child){d.querySelector('select').value='guardian';d.querySelector('option[value=personal]').disabled=true}
 d.querySelector('[data-exit]').onclick=()=>$('#logout').click()
 return new Promise(resolve=>{
  d.querySelector('form').onsubmit=async e=>{
   e.preventDefault()
   const account=e.target.elements.account.value
   try{
    if(account==='minor')throw Error('Please ask your parent or guardian to take over. Do not continue on your own.')
    await safetyCall('accept',{version:'safety-1',account})
    d.close();resolve()
   }catch(err){d.querySelector('[role=alert]').textContent=err.message}
  }
 })
}
async function safetyCenter(){
 const s=await safetyCall('state')
 const d=safetyModal('Safety centre',`<p><a href="/safety.html">Community Standards</a> · <a href="/support.html">Get help or appeal</a></p>
 <h3>Family supervision</h3><button class="btn" data-family>Set up guardian controls</button><p>For ages 13–17. This locks sharing until a guardian verifies their identity.</p>
 <h3>Player privacy</h3>${s.protected?'<p>Protected mode is on. Your account is hidden from member search. Only hosts who accepted your trial application can send new letters.</p>':'<p>Hide your name from member search and limit new letters to hosts who accepted your trial application.</p><button class="btn" data-protect>Enable protected mode</button>'}
 <h3>Blocked members and hidden content</h3>
 ${s.filters.map((x,i)=>`<p>${esc(x.label)} · ${esc(x.kind)} <button class="btn mini" data-undo="${i}">${x.kind==='member'?'Unblock':'Show again'}</button></p>`).join('')||'<p>Nothing blocked or hidden.</p>'}
 <h3>My reports</h3>${s.reports.map(x=>`<p>#${esc(x.id)} · ${esc(x.category)} · ${esc(x.kind)}<br><strong>${esc(x.status)}</strong></p>`).join('')||'<p>No reports yet.</p>'}`)
 d.onclick=async e=>{
  const i=e.target.dataset.undo
  try{
   if(e.target.hasAttribute('data-family')){
    if(!confirm('Switch to guardian management? Sharing will lock immediately. Support verification is required to unlock.'))return
    await familyAction('enrol')
   }else if(i!==undefined)await safetyCall('restore',s.filters[i])
   else if(e.target.hasAttribute('data-protect')&&confirm('Enable protected mode? Only support can review a request to turn this off.'))await safetyCall('protect')
   else return
   location.reload()
  }catch(err){d.querySelector('[role=alert]').textContent=err.message}
 }
}
document.addEventListener('click',e=>{
 const trigger=e.target.closest('[data-safety]')
 if(!trigger)return
 e.preventDefault();e.stopPropagation()
 const kind=trigger.dataset.safety,id=trigger.dataset.ref
 const d=safetyModal('Report or block',`<p>Reports go privately to FinviseAI. For immediate danger, contact local emergency services. Never attach or forward abusive images.</p>
 <form>${kind==='member'?'<strong>Report this member</strong>':'<label>Report<select name="target"><option value="content">This '+esc(kind)+'</option><option value="member">The member who shared it</option></select></label>'}
 <label>Reason<select name="category" required><option value="">Choose a reason</option>${['Child safety','Harassment or threats','Sexual or violent content','Hate or discrimination','Fraud or impersonation','Privacy violation','Spam or other'].map(x=>'<option>'+x+'</option>').join('')}</select></label>
 <label>What happened? (optional)<textarea name="note" rows="3" maxlength="1000" placeholder="Leave out passwords and financial information"></textarea></label>
 <button class="btn gold">Submit report</button></form>
 <hr><p>Blocking limits new interactions and hides public listings. Shared membership and transaction records remain. Manage blocks in Profile → Safety centre.</p>
 ${kind==='member'?'':'<button class="btn" data-op="hide">Hide this '+esc(kind)+'</button>'}
 <button class="btn danger" data-op="block">Block member</button>`)
 const run=async(op,fields={})=>{
  if(op!=='report'&&!confirm(op==='block'?'Block this member and reload the page? Unsaved edits will be lost.':'Hide this item and reload the page?'))return
  try{
   const result=await safetyCall(op,{kind,id,...fields})
   if(op!=='report')return location.reload()
   d.querySelector('form').replaceWith(document.createTextNode(result.message))
   d.querySelector('[role=alert]').textContent=''
  }catch(err){d.querySelector('[role=alert]').textContent=err.message}
 }
 d.querySelector('form').onsubmit=ev=>{ev.preventDefault();run('report',Object.fromEntries(new FormData(ev.target)))}
 d.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>run(b.dataset.op))
},true)

async function familyAction(action,secret='',activation=''){
 const {data,error}=await db.rpc('family_control',{action,secret,activation})
 if(error||data?.error||!data)throw Error(data?.error||(error?.code==='P0001'?error.message:'Guardian controls unavailable. Please reload.'))
 return data
}
function adultCheck(){
 const d=safetyModal('Age check',`<form><p>Enter your date of birth. This check stays on your device.</p>
 <label>Date of birth<input type="date" required name="born"></label>
 <button class="btn gold">Continue</button></form><a href="/">Home</a>`,true)
 return new Promise(resolve=>{
  d.querySelector('form').onsubmit=e=>{
   e.preventDefault()
   const v=e.target.elements.born.value
   const now=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'})
   if(!/^\d{4}-/.test(v)||v<'1900-01-01'||v>now){d.querySelector('[role=alert]').textContent='Check your date of birth.';return}
   if(v>String(Number(now.slice(0,4))-13)+now.slice(4)){
    d.querySelector('form').innerHTML='<p>ArenaOS is available to people aged 13 and older. You cannot continue. An adult can manage sports arrangements from their own account.</p><a href="/support.html">Contact support</a> · <a href="/delete-account.html">Delete account</a>'
    return
   }
   if(v>String(Number(now.slice(0,4))-18)+now.slice(4)){
    d.querySelector('form').innerHTML='<p>Please give the device to your parent or guardian. They must manage registration and sharing for you.</p><button type="button" class="btn gold">Parent or guardian continues</button>'
    d.querySelector('button').onclick=()=>{d.close();d.remove();resolve(true)}
   }else{d.close();d.remove();resolve(false)}
  }
 })
}
async function familyGate(){
 const state=await familyAction('status')
 if(!state.managed)return
 if(state.allowed){
  const b=document.createElement('button')
  b.className='btn';b.textContent='Lock sharing'
  $('#safetyCentre').before(b)
  b.onclick=async()=>{try{await familyAction('lock');location.reload()}catch(e){notice(e.message)}}
  const expiry=Date.parse(state.until)
  setTimeout(()=>location.reload(),Math.max(0,expiry-Date.now()+500))
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()>=expiry)location.reload()})
  return
 }
 const d=safetyModal('Guardian controls',`<p>Players aged 13–17 need a parent or legal guardian to manage this account. Sharing is locked.</p>
 ${state.verified?'':'<p>Use <a href="/support.html">Support → Guardian request</a> to arrange verification. Give only your own contact details. Do not upload ID documents or child details. After verification, use your one-time code within 30 minutes.</p>'}
 <form>${state.verified?'':'<label>Activation code<input required autocomplete="off" name="activation" maxlength="24" minlength="24"></label>'}
 <label>${state.verified?'Guardian PIN':'Create a private guardian PIN'}<input type="password" required name="secret" inputmode="numeric" autocomplete="off" pattern="[0-9]{6,12}" placeholder="6–12 digits"></label>
 <p>Keep your PIN private. Strangers can misrepresent themselves. Never share your address, passwords or private photos. Meet coaches only with a trusted adult. Report unsafe contact in the Safety centre.</p>
 <label class="policy-check"><input type="checkbox" required><span>As the guardian, I consent to supervised use and sharing registration, training and payment information with the selected organisers for 30 minutes. I can lock sharing in Profile.</span></label>
 <button class="btn gold">Unlock for 30 minutes</button></form>
 <button class="btn" data-exit>Sign out</button> <a href="/support.html">Help or PIN reset</a> · <a href="/delete-account.html">Delete account</a>`,true)
 d.querySelector('[data-exit]').onclick=()=>$('#logout').click()
 d.querySelector('form').onsubmit=async e=>{
  e.preventDefault()
  const f=e.target,b=f.querySelector('button')
  b.disabled=true
  try{
   const result=await familyAction('unlock',f.elements.secret.value,f.elements.activation?.value)
   if(result.allowed)location.reload()
   else throw Error('Sharing remains locked.')
  }catch(err){d.querySelector('[role=alert]').textContent=err.message;f.elements.secret.value='';b.disabled=false}
 }
 return new Promise(()=>{})
}

async function auth(signup){
 const child=await adultCheck()

 main.innerHTML=`<form class="panel auth"><div class="tag">ArenaOS by FinviseAI</div><h1>${signup?'Create account':'Welcome back'}</h1>${signup?field('full_name','Full name','text','','maxlength="100" autocomplete="name"')+field('phone','Mobile number (optional)','tel','','data-optional autocomplete="tel" pattern="[+]?[0-9]{7,15}"'):''}${field('email','Email address','email','','autocomplete="email"')}${field('password','Password','password','','minlength="'+(signup?8:1)+'" autocomplete="'+(signup?'new':'current')+'-password"')}${signup?safetyChoice+'<label class="policy-check"><input required type="checkbox" name="policy_version" value="2026-12-28"><span>I accept the <a href="/privacy.html">Privacy Policy</a>, <a href="/terms.html">Terms of Use</a> and <a href="/safety.html">Community Standards</a>. I understand how to <a href="/delete-account.html">delete my account</a>.</span></label>':''}<button class="btn gold">${signup?'Create account':'Sign in'}</button><p class="text-center mt-3"><a href="${signup?'login':'signup'}.html">${signup?'Already registered? Sign in':'New to Arena OS? Create an account'}</a></p></form>`
 if(signup){
  const manager=$('[name=account]')
  if(child){manager.value='guardian';manager.querySelector('option[value=personal]').disabled=true}
  manager.onchange=()=>{
   const family=manager.value==='guardian'
   $('[name=full_name]').parentElement.firstChild.textContent=family?'Guardian’s full name':'Full name'
   $('[name=email]').parentElement.firstChild.textContent=family?'Guardian’s email':'Email address'
   $('[name=phone]').parentElement.hidden=family
   $('[name=phone]').disabled=family
  }
  manager.onchange()
 }
 submit(async({email,password,full_name,phone,policy_version,account})=>{
 if(signup&&!['personal','guardian'].includes(account))throw Error('Please ask a parent or guardian to manage your account before signing up.')
 email=email.trim().toLowerCase()
 if(signup){
  const response=await fetch(arena.url+'/functions/v1/arena-signup',{
   method:'POST',headers:{apikey:arena.key,Authorization:'Bearer '+arena.key,'Content-Type':'application/json'},
   body:JSON.stringify({email,password,policy_version,account,standards:'safety-1',full_name:full_name.trim()})
  })
  if(!response.ok){
   const reason=await response.json().catch(()=>({}))
   throw Error(reason.message||'Registration unavailable. Please try again.')
  }
 }
 const {error,data}=await db.auth.signInWithPassword({email,password})
 if(error||!data.session){
  if(signup)return go('login.html','Account created. Please sign in with your password.')
  throw error||Error('Sign in failed. Please retry.')
 }
 if(!signup&&child){
  const consent=await safetyCall('consent')
  if(consent.accepted)await familyAction('enrol')
  else sessionStorage.setItem('teenConsent',data.user.id)
 }
 sessionStorage.setItem('ageCheck13',data.user.id)
 if(signup)await safetyCall('accept',{version:'safety-1',account})
 if(signup&&phone){
  const {error}=await db.from('profiles').update({phone}).eq('id',data.user.id)
  if(error)return go('dashboard.html','Signed in. Mobile number could not be saved.')
 }
 go('dashboard.html')
 })
}
const features=[
 ['trophy','Host a Tournament','Set the rules, upload your poster and open team registrations.','host-tournament','Create tournament'],
 ['people','Join a Tournament','Find a competition and register your team.','join-tournament','Explore tournaments'],
 ['collection','My registered tournaments','Find the tournaments you’ve joined.','registered-tournaments','View tournaments'],
 ['clipboard-check','My Hosted Tournaments','Manage your drafts, registrations and player rosters.','my-tournaments','Manage tournaments']]
function dashboard(){
 document.body.classList.add('arena-home')
 const sections=[
 ['Trials','bullseye',[
 ['envelope-paper','Selection letters','Read and respond to invitations','selection-letters.html','letter-count'],
 ['person-raised-hand','Apply for trials','Browse open trials and apply','dashboard.html?view=apply']]],
 ['Tournaments','trophy',[
 ['collection','My registered tournaments','Your past and upcoming events','registered-tournaments.html?view=mine'],
 ['calendar-event','Upcoming tournaments','Explore and register a team','join-tournament.html?view=upcoming'],
 ['person-plus','Add player','Update a registered team','add-player.html']]],
 ['Host','clipboard-check',[
 ['megaphone','Host trials','Trial details and letter template','host-selection.html?trial=new'],
 ['people','Manage trials','Applicants, letters and payments','host-selection.html','host-count'],
 ['plus-circle','Host tournament','Create a new competition','host-tournament.html'],
 ['sliders','Manage tournaments','Your events and team rosters','my-tournaments.html']]]]
 const badge=c=>c?'<span hidden class="'+c+'"></span>':''
 main.innerHTML= `<div class="dash-tabs arena-sections" role="tablist" aria-label="Dashboard sections">${sections.map(([name,i],k)=>`<button id="tab${k}" role="tab" aria-controls="part${k}">${icon(i)}${name}${badge(['letter-count','','host-count'][k])}</button>`).join('')}<button type="button" id="academyLink" aria-label="Academy Management">${icon('mortarboard')}<strong>Academy<em> Management</em></strong><span id="academyBadge" hidden></span></button></div>
 ${sections.map(([name,i,items],k)=>`<section hidden class="dash-items" role="tabpanel" id="part${k}" aria-labelledby="tab${k}">${items.map(([symbol,title,desc,url,c])=>`<a href="${url}">${icon(symbol)}<div><strong>${title} ${badge(c)}</strong><small>${desc}</small></div>${icon('chevron-right')}</a>`).join('')}</section>`).join('')}
 <section id="trialBoard"></section>`
 $('#academyLink').onclick=()=>go('academy.html')
 const checkAcademy=()=>{if(!document.hidden)api('/academy','POST',{op:'unread'}).then(n=>{
  const badge=$('#academyBadge');if(badge){badge.hidden=!(n>0);badge.textContent=n}
 }).catch(()=>{})}
 checkAcademy();setInterval(checkAcademy,30000)
 const tabs=[...main.querySelectorAll('[role=tab]')]
 function activate(n){
  tabs.forEach((tab,k)=>{
   tab.setAttribute('aria-selected',k===n)
   tab.tabIndex=k===n?0:-1
   $('#part'+k).hidden=k!==n
  })
  $('#trialBoard').hidden=n!==0
  feed.hidden=n===0
  search.value=''
  search.placeholder=['Search trials, teams or venues','Search tournaments or locations','Search your tournaments'][n]
  search.setAttribute('aria-label',search.placeholder)
  current=n
  if(n)loadEvents(n)
  filterHome()
 }
 tabs.forEach((tab,k)=>{
  tab.onclick=()=>activate(k)
  tab.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight'].includes(e.key))return
   e.preventDefault()
   const n=(k+(e.key==='ArrowRight'?1:2))%3
   tabs[n].focus()
   activate(n)
  }
 })
 let current=0,sequence=0
 const sectionsBar=$('.arena-sections')

 nav.querySelector('.letter-nav').insertAdjacentHTML('beforeend','<span class="nav-caption">Selection letters</span>')
 nav.querySelector('a[href="dashboard.html"]').insertAdjacentHTML('afterbegin',icon('grid-fill'))

 sectionsBar.insertAdjacentHTML('afterend','<input id="home-search" type="search" autocomplete="off">')
 const search=$('#home-search')
 main.insertAdjacentHTML('beforeend','<section id="eventsFeed" hidden></section><p id="noResults" hidden>No matches. Try a different search.</p>')
 const feed=$('#eventsFeed')
 function filterHome(){
  const q=search.value.trim().toLowerCase(),area=current?feed:$('#trialBoard')
  const cards=[...area.querySelectorAll('article')]
  for(const el of cards)el.hidden=!el.textContent.toLowerCase().includes(q)
  $('#noResults').hidden=!q||!cards.length||cards.some(el=>!el.hidden)
 }
 search.oninput=filterHome
 new MutationObserver(filterHome).observe($('#trialBoard'),{childList:true})
 async function loadEvents(n){
  const ticket=++sequence
  feed.innerHTML='<p>Loading tournaments…</p>'
  try{
   let rows=await api(n===1?'/tournaments':'/my-tournaments')
   if(ticket!==sequence||current!==n)return
   if(n===1)rows=rows.filter(t=>t.start_date>=letterDate()).sort((a,b)=>a.start_date.localeCompare(b.start_date))
   feed.innerHTML='<div class="intro"><h2>'+ (n===1?'Upcoming tournaments':'My hosted tournaments')+'</h2></div><div class="home-list">'+(rows.map(t=>`<article><a href="${esc(details(t))}"><img loading="lazy" alt="" src="${esc(t.image)}"><strong>${esc(t.tournament_name)}</strong><small>${esc(t.sport)} · ${esc(t.location)}</small><small>${date(t.start_date)} · ${esc(status(t))}</small></a>${safetyButton('tournament',t.id,t.host_user_id)}</article>`).join('')||'<p>No tournaments yet.</p>')+'</div>'
   filterHome()
  }catch(err){if(ticket===sequence)feed.textContent=err.message}
 }
 activate(0)
 trialBoard(false).then(()=>{
  if(new URLSearchParams(location.search).get('view')==='apply'&&current===0)$('#trialBoard').scrollIntoView()
 }).catch(()=>{$('#trialBoard').textContent='Unable to load trials. Please refresh.'})
}
const pictureInput=(key,title)=>`<label>${title}<input type="file" name="${key}" required accept="image/jpeg,image/png,image/webp"></label>`
function feeInputs(k,title){
 return `<section class="fee-box"><h3>${title}</h3><label>Fee type<select name="${k}_type"><option value="free">Free</option><option value="paid">Paid</option></select></label><fieldset hidden disabled class="fields">${field(k+'_amount','Amount (INR)','number','','min="0.01" max="9999999999.99" step="0.01"')}${pictureInput(k+'_qr',title+' QR')}</fieldset></section>`
}
function trialValidation(form){
 form.noValidate=true
 const examples={title:'District football trials',team:'United FC',venue:'City Stadium, Pune',maps:'https://www.google.com/maps/search/?api=1&query=Pune',details:'Under 17, report at 9 AM',federation:'District Sports Association',reference:'DSA/024',address:'12 Park Road, Pune',phone:'+91 9876543210',email:'office@example.org',trial_amount:'150.00',letter_amount:'500.00'}
 const summary=document.createElement('div')
 summary.className='trial-errors';summary.hidden=true;summary.setAttribute('role','alert')
 form.prepend(summary)
 const controls=[...form.querySelectorAll('input,textarea')]
 const title=el=>({trial_amount:'Trial fee',letter_amount:'Selection letter fee',deadline:'Trial application deadline',trial_date:'Trial date',due:'Letter acceptance deadline',issued:'Letter issue date'})[el.name]||el.closest('label').firstChild.textContent.trim()
 const fmt=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'})
 function clear(){
  summary.replaceChildren();summary.hidden=true
  form.querySelectorAll('.field-problem').forEach(n=>n.remove())
  for(const el of controls){el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby')}
 }
 function show(issues,scroll=true){
  clear()
  if(!issues.size)return true
  summary.hidden=false
  summary.textContent=issues.size===1?'Please correct this field.':'Please correct '+issues.size+' fields.'
  for(const [name,msg] of issues){
   const el=form.elements.namedItem(name)
   const line=document.createElement('small')
   line.className='field-problem';line.id='problem-'+name;line.textContent=msg
   el.closest('label').append(line)
   el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby',line.id)
   const btn=document.createElement('button');btn.type='button';btn.textContent=msg
   btn.onclick=()=>el.focus()
   summary.append(btn)
  }
  if(scroll)summary.scrollIntoView({block:'start'})
  return false
 }
 function problem(key,message){show(new Map([[key,message]]))}
 function validate(b,scroll=true){
  const issues=new Map(),today=letterDate()
  const later=days=>new Date(Date.parse(today)+days*86400000).toISOString().slice(0,10)
  const sample={trial_date:later(7),deadline:later(5),issued:later(7),due:later(14)}
  for(const el of controls){
   if(el.matches(':disabled'))continue
   const k=el.name,label=title(el),value=el.value.trim(),v=el.validity
   const example=sample[k]?fmt(sample[k]):examples[k]
   const input='You entered “'+value.slice(0,160)+'”. '
   let msg
   if(el.type==='file'){
    const f=el.files[0]
    if(!f)msg='Choose a JPG, PNG or WebP image up to 5 MB.'
    else if(!['image/jpeg','image/png','image/webp'].includes(f.type))msg='“'+f.name+'” is not supported. Use JPG, PNG or WebP.'
    else if(!f.size||f.size>5242880)msg='“'+f.name+'” is '+(f.size/1048576).toFixed(2)+' MB. Choose a nonempty image up to 5 MB.'
   }else if(!value||v.badInput)msg='Enter a valid '+label.toLowerCase()+' such as '+example+'.'
   else if(k==='maps'&&!/^https:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/|(?:www\.)?google\.com\/maps(?:\/|\?)|maps\.google\.com\/)[^\s]+$/i.test(value))msg='Invalid map link. '+input+'Paste a Google Maps location, for example '+example
   else if(el.type==='date'&&k!=='issued'&&value<today)msg=fmt(value)+' is in the past. Choose '+fmt(today)+' (today in India) or later.'
   else if(el.type==='number'&&!v.valid)msg=input+'Enter ₹0.01 to ₹9,999,999,999.99 with at most two decimals, for example ₹'+example+'. Choose Free for ₹0.'
   else if(k==='phone'&&(!v.valid||!/^\+?[0-9]{7,15}$/.test(value.replace(/[ ()-]/g,''))))msg=input+'Use 7–15 digits, for example '+example+'.'
   else if(k==='email'&&(!v.valid||!/^\S+@[^\s@]+\.[a-z]{2,}$/i.test(value)))msg=input+'Use an email such as '+example+'.'
   else if(!v.valid)msg=input+'Try '+example+'.'
   if(msg)issues.set(k,label+' — '+msg)
   if(typeof b[k]==='string')b[k]=value
  }
  if(b.deadline&&b.trial_date&&b.deadline>b.trial_date&&!issues.has('deadline'))issues.set('deadline','Trial application deadline ('+fmt(b.deadline)+') is after the trial date ('+fmt(b.trial_date)+'). Choose '+fmt(b.trial_date)+' or earlier.')
  if(b.due&&!issues.has('due')){
   const last=[b.issued,b.trial_date].filter(Boolean).sort().pop()
   if(last&&b.due<last)issues.set('due','Letter acceptance deadline ('+fmt(b.due)+') is before '+[b.trial_date>b.due?'the trial ('+fmt(b.trial_date)+')':'',b.issued>b.due?'the letter issue date ('+fmt(b.issued)+')':''].filter(Boolean).join(' and ')+'. Choose '+fmt(last)+' or later.')
  }
  return show(issues,scroll)
 }
 form.addEventListener('input',()=>{if(!summary.hidden)validate(Object.fromEntries(new FormData(form)),false)})
 return {validate,problem}
}
function publishTrial(){
 main.innerHTML=`<a class="back" href="dashboard.html">← Dashboard</a><h1>Host trials</h1>
 <p>Publish the trial now. Choose recipients and send letters later, as often as needed.</p>
 <form><section class="panel"><h2>1 · Trial details</h2><div class="fields">${field('title','Trial / tournament name','text','','maxlength="120"')}${field('team','Team name','text','','maxlength="100"')}${field('venue','Full address','text','','maxlength="180"')}${field('maps','Google Maps link','url')}${field('trial_date','Trial date','date','','min="'+letterDate()+'"')}${field('deadline','Last day to apply (IST)','date','','min="'+letterDate()+'"')}</div>
 ${field('details','Eligibility, timings and instructions','textarea','','maxlength="1200"')}${feeInputs('trial','Trial fee')}</section>
 <section class="panel mt-3"><h2>2 · Selection letter</h2><p>We’ll reuse the tournament and team above. You can update the dates before sending.</p>
 <div class="fields">${field('federation','Federation name','text','','maxlength="100"')}${field('reference','Reference number','text','','maxlength="60"')}${field('address','Registered office address','text','','maxlength="180"')}${field('phone','Federation phone','tel',user.phone||'','pattern="[+0-9 ()\\-]{7,24}"')}${field('email','Official email','email',user.email,'maxlength="160"')}${field('issued','Letter date','date',letterDate())}${field('due','Last day to accept (IST)','date','','min="'+letterDate()+'"')}${pictureInput('logo','Federation logo')}${pictureInput('signature','Signature')}${pictureInput('stamp','Official stamp')}</div>
 ${feeInputs('letter','Selection letter fee')}<small>Use a separate QR upload for each paid stage. Images up to 5 MB.</small>
 <div class="actions mt-3"><button class="btn gold">Publish trial & save template</button></div></section></form>`
 for(const select of main.querySelectorAll('.fee-box select')){
  select.onchange=()=>{const box=select.closest('section').querySelector('fieldset');box.hidden=box.disabled=select.value==='free'}
 }
 const check=trialValidation($('form'))
 submit(async b=>{
  if(!check.validate(b))return
  const upload=async key=>{
   const f=b[key]
   if(!f)return null
   try{return (await api('/selection/logo','POST',f)).key}
   catch(err){
    const label=$('form').elements.namedItem(key).closest('label').firstChild.textContent.trim()
    const msg=label+' — Could not upload “'+f.name+'”. '+(err.message.includes('valid PNG')?'Use a readable JPG, PNG or WebP up to 5 MB and 24 megapixels.':err.message)
    check.problem(key,msg);throw Error(msg)
   }
  }
  const info={...pickLetter(b,['title','team','venue','maps','details','deadline','trial_date']),fee:Number(b.trial_amount||0),qr:await upload('trial_qr')}
  const letter={...pickLetter(b,['federation','reference','phone','email','issued','address','team']),tournament:b.title,deadline:b.due,payment_qr:await upload('letter_qr')}
  for(const k of ['logo','signature','stamp'])letter[k]=await upload(k)
  const {error}=await db.rpc('publish_trial',{info,letter,price:Number(b.letter_amount||0)})
  if(error){
   if(error.code==='23514'&&error.message.includes('maps'))return check.problem('maps','Invalid map link “'+b.maps+'”. Use the HTTPS link from Google Maps → Share.')
   if(error.message.includes('Upload your own images'))throw Error('A saved image is missing. Reselect your images and publish again.')
   if(error.code==='42501')throw Error('You cannot publish from this session. Sign in again.')
   if(error.code==='22003')throw Error('Check trial fee ₹'+info.fee+' and letter fee ₹'+(b.letter_amount||0)+'. Maximum ₹9,999,999,999.99.')
   throw Error('Trial publication was not confirmed. Check Manage trials before retrying. '+(error.code?'Reference '+error.code:'Check your internet connection.'))
  }
  go('host-selection.html','Trial published. Template saved. No letters sent.')
 })
}
async function uploadProof(file,kind,target){
 if(!file||!file.size||file.size>5242880||!['image/png','image/webp','image/jpeg'].includes(file.type))throw Error('Choose a JPG, PNG or WebP screenshot up to 5 MB.')
 const img=await createImageBitmap(file)
 const c=document.createElement('canvas'),scale=Math.min(1,2200/Math.max(img.width,img.height))
 c.width=img.width*scale;c.height=img.height*scale
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close()
 const blob=await new Promise(resolve=>c.toBlob(resolve,'image/webp',.92))
 const key=user.id+'/'+kind+'/'+target+'/'+crypto.randomUUID()+'.webp'
 if(!blob||blob.type!=='image/webp'||(await db.storage.from('payment-proofs').upload(key,blob)).error)throw Error('Could not upload payment screenshot. Please retry.')
 return key
}
async function showProof(container,key){
 const {data,error}=await db.storage.from('payment-proofs').download(key)
 if(error){container.textContent='Could not load screenshot. Refresh before verifying.';return}
 const image=new Image()
 image.alt='Payment screenshot';image.className='proof-image'
 image.onload=()=>URL.revokeObjectURL(image.src)
 image.src=URL.createObjectURL(data);container.replaceChildren(image)
}
function trialActions(t,i,host){
 const people=t.trial_applications,expired=t.deadline<letterDate(),fee=Number(t.fee)
 const status=p=>p.status==='Verifying'?'Payment verification pending':esc(p.status)
 if(host)return `${people.map((p,j)=>p.status!=='Verifying'?'':`<div class="trial-player"><strong>${esc(p.player)} · Payment pending</strong>${safetyButton('member',p.player_id)}
 ${p.proof?`<details data-receipt="${i}" data-person="${j}"><summary>Payment screenshot</summary><div>Loading…</div>
 ${p.status==='Verifying'?`<p>Check ${money(fee)} against your bank transactions.</p><button class="btn gold" data-review-trial="${i}" data-person="${j}" data-ok="1">Confirm payment</button> <button class="btn danger" data-review-trial="${i}" data-person="${j}">Reject payment</button>`:''}</details>`:''}</div>`).join('')}
 <div class="actions mt-3"><button class="btn gold" data-pick="${i}">Send selection letters</button>${expired?'':'<button class="btn" data-toggle="'+i+'">'+(t.open?'Close':'Reopen')+' applications</button>'}<button type="button" class="btn danger" data-delete-trial="${i}">Delete trial</button></div>
 <small>Choose applicants or search other members on the next screen. Reuse this template anytime.</small>`
 if(people.length)return '<strong>'+status(people[0])+'</strong><p>Trial acceptance does not guarantee selection.</p>'
 if(!fee)return '<button class="btn gold" data-apply="'+i+'">Apply for free</button>'
 return `<details data-pay="${i}"><summary>Apply · Pay ${money(fee)}</summary><p>Verify the host and payee before paying. Trial payment does not guarantee selection.</p><canvas class="pay-code" hidden></canvas>${pictureInput('receipt','Payment screenshot (up to 5 MB)')}<button class="btn gold mt-2" data-apply="${i}">Submit for verification</button></details>`
}
async function trialBoard(host){
 const area=$('#trialBoard')
 area.textContent='Loading trials…'
 let query=db.from('trials').select('*,trial_applications(player_id,player,applied_at,status,proof)'+(host?',trial_templates(fixed,fee)':'')).order('trial_date')
 query=host?query.eq('host_id',user.id):query.neq('host_id',user.id)
 const {data,error}=await query
 if(error){area.textContent='Unable to load trials. Please refresh.';return}
 area.innerHTML=`<div class="intro"><h2>${host?'My trials':'Trials & applications'}</h2>${host?link('host-selection.html?trial=new','+ Host trial'):''}</div>`+
 (data.length?data.map((t,i)=>`<article class="panel mb-3"><small class="tag">${esc(t.team)} · ${t.deadline<letterDate()?'Expired':t.open?'Open':'Closed'} · ${+t.fee?money(t.fee):'Free'}</small><h2>${esc(t.title)}</h2>
 <p>${icon('geo-alt')} ${esc(t.venue)} · ${date(t.trial_date)} ${t.maps?link(t.maps,'View map'):''}<br>Apply by ${date(t.deadline)} (IST)</p>
 <p class="trial-copy">${esc(t.details)}</p>${trialActions(t,i,host)}${host?'':safetyButton('trial',t.id,t.host_id)}</article>`).join(''):'<p class="panel">No trials yet.</p>')
 if(!host&&document.body.classList.contains('arena-home')){
  const shelf=document.createElement('div')
  shelf.className='home-list'
  for(const card of area.querySelectorAll('article'))shelf.append(card)
  area.append(shelf)
 }
 for(const d of area.querySelectorAll('[data-receipt]'))d.ontoggle=()=>{if(d.open)showProof(d.querySelector('div'),data[d.dataset.receipt].trial_applications[d.dataset.person].proof)}
 for(const d of area.querySelectorAll('[data-pay]'))d.ontoggle=async()=>{
  if(!d.open)return
  try{const img=await letterLogo(data[d.dataset.pay].qr),c=d.querySelector('canvas')
  c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);c.hidden=false}
  catch{notice('Unable to load QR. Refresh before paying.')}
 }
 area.onclick=async e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled)return
  b.disabled=true
  try{
   const k=b.dataset,t=data[k.pick??k.toggle??k.apply??k.reviewTrial??k.deleteTrial]
   if(k.deleteTrial!==undefined){
    if(!confirm('Permanently delete “'+t.title+'”, its letter template and '+t.trial_applications.length+' application(s), including trial payment screenshots? Already sent letters will remain. This cannot be undone and does not refund payments.'))return
    const result=await api('/selection/trials/'+encodeURIComponent(t.id),'DELETE')
    await trialBoard(true)
    refreshLetterCount()
    notice(result.cleanupPending?'Trial deleted. Some uploads still need cleanup.':'Trial deleted.')
    return
   }
   if(k.pick!==undefined)return await composeLetter(null,false,{...t,selected:[]})
   let result
   if(k.reviewTrial!==undefined){
    const person=t.trial_applications[k.person]
    if(!confirm((k.ok?'Approve':'Reject')+' payment for '+person.player+'?'))return
    result=await db.rpc('review_trial',{event_id:t.id,member_id:person.player_id,approve:!!k.ok})
   }else if(host)result=await db.from('trials').update({open:!t.open}).eq('id',t.id).select('id').single()
   else{
    const proof=+t.fee?await uploadProof(b.closest('details').querySelector('input').files[0],'trial',t.id):null
    result=await db.from('trial_applications').insert({trial_id:t.id,proof})
   }
   if(result.error)throw Error(result.error.code==='23505'?'Already applied.':'Trial unavailable. Refresh and try again.')
   notice(host?'Trial updated.':+t.fee?'Payment verification pending':'Trial application accepted.')
   await trialBoard(host)
   refreshLetterCount()
  }catch(err){notice(err.message)}finally{b.disabled=false}
 }
}

function facts(t){
 return `<div class="facts">${Object.entries({'Venue':t.location,'Host':t.host_name,'Starts':date(t.start_date),'Ends':date(t.end_date),'Registration opens':date(t.registration_start),'Deadline':date(t.registration_deadline),'Sport':t.sport,'Format':t.tournament_format,'Players incl. captain':range(t),'Teams':t.registered+' / '+t.maximum_teams,'Available slots':t.maximum_teams-t.registered,'Entry fee':+t.registration_fee?'₹'+t.registration_fee:'Free','Match timings':t.match_timings||'Not specified'}).map(([k,v])=>`<div><small>${k}</small>${esc(v)}</div>`).join('')}</div>`
}
const poster=t=>`<img class="poster" src="${esc(t.image)}" alt="${esc(t.tournament_name)} poster"><div class="status">${esc(t.status)} · ${status(t)}</div>`
async function entries(){
 const {data,error}=await db.rpc('my_entries')
 if(error)throw Error('Could not load your player IDs. Please refresh.')
 return data
}
async function list(mode){
 const personal=mode===2
 const [mine,rosters]=mode===2?await Promise.all([entries(),api('/my-rosters')]):[{},[]]
 const teamsFor=t=>rosters.filter(b=>b.event_id===t.id)
 const tabs=personal?`<details class="mb-3"><summary>Link a tournament with a player ID (optional)</summary><p>If a teammate registered you, use the player ID they sent and the email on their roster.</p><form class="actions mx-0" id="linkPlayer"><label>Player ID<input name="code" required maxlength="15" placeholder="AO-XXXXXXXXXXXX"></label><button class="btn gold align-self-end">Link tournament</button></form></details>`:''
 const rows=(await api(['/tournaments','/registered-tournaments','/my-tournaments'][mode-1])).filter(t=>!personal||mine[t.id]||teamsFor(t).length)
 if(mode===1&&new URLSearchParams(location.search).get('view')==='upcoming'){
  for(let i=rows.length-1;i>=0;i--)if(rows[i].start_date<letterDate())rows.splice(i,1)
  rows.sort((a,b)=>a.start_date.localeCompare(b.start_date))
 }
 const filter=(k,n,opts)=>`<select aria-label="${n}" id="${k}"><option value="">${n}</option>${opts.map(o=>'<option>'+esc(o)+'</option>').join('')}</select>`
 const choices=k=>[...new Set(rows.map(t=>t[k]))].sort()
 main.innerHTML=`<div class="intro"><h1>${features[mode][1]}</h1>${mode===3?link('host-tournament.html','+ Host a tournament',true):''}</div><p>${features[mode][2]}</p>${tabs}<section class="filters"><input type="search" placeholder="Search tournaments" aria-label="Search tournaments">${filter('sport','All sports',choices('sport'))}${filter('location','All locations',choices('location'))}${personal?filter('period','All dates',['Upcoming','Ongoing','Past']):''+filter('tournament_format','All formats',choices('tournament_format'))+filter('state','All statuses',choicesStatus())+filter('sort','Earliest first',['Latest first'])}</section><div class="grid"></div>`
 function choicesStatus(){return [...new Set(rows.map(status))]}
 function render(){
 const matches=rows.filter(t=>t.tournament_name.toLowerCase().includes($('.filters input').value.trim().toLowerCase())&&(!personal||!$('#period').value||$('#period').value===(t.end_date<letterDate()?'Past':t.start_date>letterDate()?'Upcoming':'Ongoing'))&&(personal?['sport','location']:['sport','location','tournament_format','state']).every(k=>!$('#'+k).value||$('#'+k).value===(k==='state'?status(t):t[k])))
 if($('#sort')?.value)matches.reverse()
 $('.grid').innerHTML=matches.map(t=>`<article class="tile">${poster(t)}<h2>${esc(t.tournament_name)}</h2><p class="summary">${esc(t.description)}</p>${facts(t)}${safetyButton('tournament',t.id,t.host_user_id)}${teamsFor(t).map(rosterLink).join("")}<div class="actions mt-auto">${link(details(t),'View details',!mine[t.id])}${mine[t.id]?link(details(t)+'#cards','My player ID',true):''}${t.host_user_id===user.id?link(details(t)+'#manage','Manage'):''}</div></article>`).join('')||'<p class="panel">'+(rows.length?'No matching tournaments.':personal?'No tournaments linked yet.':mode===3?'Your tournaments will appear here.':mode===2?'No published tournaments have received registrations yet.':'No tournaments have been published yet.')+'</p>'
 }
 $('.filters').oninput=render;render()
 if(personal)submit(async({code})=>{
  const {data,error}=await db.rpc('link_player',{code:code.trim().toUpperCase()})
  if(error||!data)throw Error('Check your player ID and roster email with the captain.')
  go('tournament-details.html?id='+data+'#cards','Player card linked.')
 })
}
const local=v=>v?new Date(Date.parse(v)-new Date(v).getTimezoneOffset()*60000).toISOString().slice(0,16):''
async function host(){
 const t=id?await api(path):{}
 if(id&&t.host_user_id!==user.id)throw Error('Only the host can edit this tournament.')
 const f=(k,n,type='text',attrs='')=>field(k,n,type,t[k]??'',attrs)
 const section=(n,body)=>'<section class="panel"><h2>'+n+'</h2><div class="fields">'+body+'</div></section>'
 main.innerHTML=`<form><span class="tag">Tournament setup</span><h1>${id?'Edit tournament':'Host a Tournament'}</h1>
 ${section('Event details',f('tournament_name','Tournament name','text','minlength="2" maxlength="120"')+f('sport','Sport','text','placeholder="Football" maxlength="60"')+'<div class="wide">'+f('description','Description','textarea','maxlength="3000"')+'</div>'+f('location','Location','text','maxlength="200"')+f('maps_link','Google Maps link','url','placeholder="https://maps.app.goo.gl/…"')+`<div class="wide"><label>Poster · JPEG, PNG or WebP up to 5 MB<input name="poster" type="file" accept="image/jpeg,image/png,image/webp" ${id?'':'required'}></label><img class="poster mt-3" id="preview" alt="Poster preview" ${id?'src="'+esc(t.image)+'"':'hidden'}></div>`)}
 ${section('Dates & registration',f('start_date','Start date','date')+f('end_date','End date','date')+field('registration_start','Opens · local time','datetime-local',local(t.registration_start))+field('registration_deadline','Closes · local time','datetime-local',local(t.registration_deadline))+f('match_timings','Match timings (optional)','text','data-optional maxlength="150"'))}
 ${section('Team rules',f('tournament_format','Format',['League','Knockout','Hybrid'])+f('min_players','Minimum players incl. captain','number','min="1" max="100" '+(t.registered?'readonly':''))+f('players_per_team','Maximum players incl. captain','number','min="1" max="100" '+(t.registered?'readonly':''))+f('maximum_teams','Maximum teams','number','min="'+(t.registered||1)+'" max="10000"')+field('feeType','Registration type',['Free','Paid'],+t.registration_fee?'Paid':'Free')+f('registration_fee','Fee per team (INR)','number','min="0.01" step="0.01" max="99999999.99"'))}
 <div class="actions"><button class="btn gold" value="published">${t.status==='published'?'Save changes':'Publish tournament'}</button><button class="btn" value="draft">Save as draft</button></div></form>`
 const form=$('form'),fee=form.elements.registration_fee
 function fees(){fee.disabled=form.feeType.value==='Free';fee.parentElement.hidden=fee.disabled}
 form.feeType.onchange=fees;fees()
 let uploaded
 form.poster.onchange=()=>{
 const file=form.poster.files[0];uploaded=null
 form.poster.setCustomValidity(file&&(file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type))?'Use JPEG, PNG or WebP up to 5 MB.':'')
 if(file&&form.poster.reportValidity()){$('#preview').src=URL.createObjectURL(file);$('#preview').hidden=false}
 }
 submit(async(body,btn)=>{
 const {poster,feeType,...data}=body
 for(const key of ['registration_start','registration_deadline'])data[key]=new Date(data[key]).toISOString()
 if(data.start_date>data.end_date||data.registration_start>=data.registration_deadline||data.registration_deadline.slice(0,10)>data.start_date)throw Error('Check your tournament dates and registration window.')
 if(!/^https:\/\/((www\.|maps\.)?google\.com\/maps|maps\.google\.com\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/.test(data.maps_link))throw Error('Enter a Google Maps URL.')
 if(+data.min_players>+data.players_per_team)throw Error('Minimum players cannot exceed maximum.')
 if(poster.size&&!uploaded)uploaded=(await api('/poster','POST',poster)).key
 Object.assign(data,{registration_fee:+data.registration_fee||0,min_players:+data.min_players,players_per_team:+data.players_per_team,maximum_teams:+data.maximum_teams,poster_url:uploaded||t.poster_url,status:btn.value,closed:t.closed||false})
 const saved=await api(id?path:'/tournaments',id?'PUT':'POST',data)
 go(details(saved),btn.value==='draft'?'Draft saved.':'Tournament saved and published.')
 })
}
async function detail(){
 const t=await api(path),mine=t.host_user_id===user.id
 main.innerHTML=`<section class="detail"><article>${poster(t)}<h1>${esc(t.tournament_name)}</h1><p class="summary">${esc(t.description)}</p></article><article class="panel"><h2>Tournament details</h2>${facts(t)}${safetyButton('tournament',t.id,t.host_user_id)}<a href="${esc(t.maps_link)}" rel="noopener noreferrer" target="_blank">${icon('geo-alt')} Open Google Maps</a><div class="actions">${status(t)==='Open'?link('register-team.html?id='+id,'Join tournament',true):'Registration '+status(t).toLowerCase()}${mine?link('#manage','Manage'):''}</div></article></section>`
 const [cards,personal]=await Promise.all([api(path+'/cards'),entries()])
 showCards(t,cards,personal[t.id])
 if(!mine)return
 const teams=await api(path+'/registrations')
 main.insertAdjacentHTML('beforeend',`<section class="panel mt-4" id="manage"><div class="tag">Host controls</div><h2 class="mt-2">Manage tournament</h2><div class="actions">${link('host-tournament.html?id='+id,'Edit tournament')}<button class="btn" id="publish">${t.status==='draft'?'Publish':'Unpublish'}</button><button class="btn" id="closeReg" ${t.closed&&(Date.parse(t.registration_deadline)<=Date.now()||t.registered>=t.maximum_teams)?'disabled':''}>${t.closed?'Reopen':'Close'} registration</button><button id="remove" class="btn danger">Delete tournament</button></div><h2 class="mt-5">Registered teams (${teams.length})</h2>${teams.map(x=>`<details><summary>${esc(x.team_name)} · ${esc(x.registration_status)}</summary><p class="mt-3">Captain · ${esc(x.captain_name)} · ${esc(x.captain_email)} · ${esc(x.captain_phone)}</p>${safetyButton('member',x.registered_by||x.captain_user_id)}<ol>${x.team_players.map(p=>`<li>${esc(p.full_name)}${p.is_captain?' (Captain)':''}, age ${ageOf(p.dob)} · ${esc(p.player_id)} · ${esc(p.email)} · ${esc(p.phone)} <button class="btn mini danger my-2" data-member="${esc(p.id)}">Remove player</button></li>`).join('')}</ol></details>`).join('')||'<p>No registrations yet.</p>'}</section>`)
 $('#manage').addEventListener('click',e=>{
  const member=e.target.dataset.member
  if(!member)return
  const team=teams.find(x=>x.team_players.some(p=>p.id===member))
  const player=team.team_players.find(p=>p.id===member)
  const others=team.team_players.filter(p=>p.id!==member)
  const warning=!others.length?'This is the last player. The team will be removed and its slot released.':others.length<t.min_players?'The team will fall below the minimum and be marked incomplete.':'The other players will remain registered.'
  const dialog=document.createElement('dialog')
  dialog.className='panel deletion'
  dialog.innerHTML=`<form><h2>Remove ${esc(player.full_name)}?</h2><p>${esc(team.team_name)} · ${esc(player.player_id)}</p><p>${warning} This permanently removes the registration and online player ID. Downloaded copies will remain.</p>${player.is_captain&&others.length?`<label>New captain<select required name="successor"><option value="">Choose a teammate</option>${others.map(p=>`<option value="${esc(p.id)}">${esc(p.full_name)} · ${esc(p.player_id)}</option>`).join('')}</select></label>`:''}<div class="actions"><button type="button" class="btn">Cancel</button><button class="btn btn-danger">Confirm removal</button></div><p class="danger mt-2" role="alert"></p></form>`
  main.append(dialog)
  dialog.onclose=()=>dialog.remove()
  dialog.querySelector('[type=button]').onclick=()=>dialog.close()
  dialog.querySelector('form').onsubmit=async ev=>{
   ev.preventDefault()
   const confirm=dialog.querySelector('.btn-danger')
   confirm.disabled=true
   try{
    const {message}=await api(path+'/players/'+member,'DELETE',{successor:dialog.querySelector('select')?.value||null,version_at:t.updated_at})
    sessionStorage.setItem('message',message)
    location.reload()
   }catch(err){dialog.querySelector('[role=alert]').textContent=err.message;confirm.disabled=false}
  }
  dialog.showModal()
 })
 const patch=data=>api(path,'PATCH',data).then(()=>location.reload()).catch(e=>notice(e.message))
 $('#publish').onclick=()=>patch({status:t.status==='draft'?'published':'draft'})
 $('#closeReg').onclick=()=>patch({closed:!t.closed})
 $('#remove').onclick=()=>{
  const dialog=document.createElement('dialog')
  dialog.className='panel deletion'
  dialog.innerHTML=`<form><h2>Delete tournament?</h2><p>Deleting <strong>${esc(t.tournament_name)}</strong> permanently removes its poster, ${t.registered} registered teams, all player records and online ID cards. Downloaded copies will remain. This cannot be undone.</p><label>Type the tournament name to confirm<input name="confirmation" autocomplete="off" required></label><div class="actions"><button type="button" class="btn">Cancel</button><button class="btn btn-danger" disabled>Delete permanently</button></div><p role="alert" class="danger mt-3"></p></form>`
  main.append(dialog)
  const input=dialog.querySelector('input'),del=dialog.querySelector('.btn-danger')
  dialog.onclose=()=>dialog.remove()
  dialog.querySelector('[type=button]').onclick=()=>dialog.close()
  input.oninput=()=>del.disabled=input.value!==t.tournament_name
  dialog.querySelector('form').onsubmit=async e=>{
   e.preventDefault()
   if(input.value!==t.tournament_name)return
   del.disabled=true
   try{
    const result=await api(path,'DELETE',{confirmation:input.value,version_at:t.updated_at})
    go('my-tournaments.html',result.posterRemoved?'Tournament deleted.':'Tournament deleted. Poster cleanup failed.')
   }catch(error){dialog.querySelector('[role=alert]').textContent=error.message;del.disabled=false}
  }
  dialog.showModal()
 }
 if(location.hash==='#manage')$('#manage').scrollIntoView()
}
function ageOf(dob){
 if(!dob)return ''
 const today=new Date().toISOString().slice(0,10)
 return Number(today.slice(0,4))-Number(dob.slice(0,4))-Number(today.slice(5)<dob.slice(5))
}
function range(t){return t.min_players===t.players_per_team?String(t.min_players):t.min_players+'–'+t.players_per_team}
function paintCard(canvas,t,p){
 canvas.width=1200;canvas.height=752
 const c=canvas.getContext('2d'),gold=arenaColor('highlight'),white=arenaColor('text'),muted=arenaColor('muted')
 const grad=c.createLinearGradient(0,0,1200,752)
 grad.addColorStop(0,arenaColor('raised'));grad.addColorStop(.6,arenaColor('bg'));grad.addColorStop(1,arenaColor('surface'))
 c.fillStyle=grad;c.fillRect(0,0,1200,752)
 function line(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function label(txt,x,y,size,width,color=white,weight=700){
  c.fillStyle=color;c.font=weight+' '+size+'px "Segoe UI",Arial,sans-serif'
  c.fillText(String(txt),x,y,width)
 }
 c.save();c.translate(980,330);c.rotate(-.32)
 for(let r=165;r<800;r+=27){c.beginPath();c.ellipse(0,0,r*.72,r,0,0,Math.PI*2);c.strokeStyle=arenaColor('cta')+'18';c.lineWidth=2;c.stroke()}
 c.restore()
 line(0,0,1200,10,arenaColor('cta'));line(60,154,1080,2,arenaColor('text')+'33')
 c.fillStyle=arenaColor('logo');c.fill(new Path2D('M94 44 L128 111 H109 L94 80 L79 111 H60 Z M94 92 L104 114 H84 Z'))
 label('ARENA OS',150,86,42,325);label('BY FINVISEAI',152,115,18,300,gold)
 label('P L A Y E R   /   I D',887,92,25,265,gold)
 label(t.tournament_name,60,233,45,1060,gold)
 label(t.sport+'   /   '+date(t.start_date)+' – '+date(t.end_date),62,282,27,1050,muted,500)
 const initials=p.full_name.trim().split(/\s+/).slice(0,2).map(n=>Array.from(n)[0]).join('').toUpperCase()
 c.beginPath();c.arc(981,439,112,0,Math.PI*2);c.fillStyle=arenaColor('nav');c.fill();c.lineWidth=4;c.strokeStyle=gold;c.stroke()
 c.textAlign='center';label(initials,981,464,76,170,gold);c.textAlign='left'
 label(p.is_captain?'TEAM CAPTAIN':'PLAYER',60,375,23,720,muted)
 label(p.full_name,57,451,63,760)
 label(p.team_name,60,522,38,760,gold,600)
 line(0,594,1200,158,arenaColor('nav'));line(60,594,1080,2,arenaColor('cta')+'60')
 label('TOURNAMENT PLAYER ID',60,646,21,640,muted)
 label(p.player_id,58,707,44,650,white)
 label('ArenaOS by FinviseAI',817,685,30,330,gold)
}
function showCards(t,cards,own){
 cards.sort((a,b)=>Number(b.player_id===own)-Number(a.player_id===own))
 if(!cards.length)return
 const box=document.createElement('section');box.id='cards';box.className='mt-4'
 box.innerHTML='<div class="tag">Arena OS · Registration confirmed</div><h2 class="mt-2">Player ID cards</h2><p>Download a PNG for each player. Share each ID only with its player. They can link it under My registered tournaments.</p><div class="grid"></div>'
 const grid=box.querySelector('.grid')
 for(const p of cards){
  const item=document.createElement('article');item.className='pass'
  item.innerHTML=`<canvas aria-label="${esc(p.full_name)} · ${esc(p.player_id)}"></canvas><div class="actions mt-2"><span>${p.player_id===own?'<b class="d-block">Your player ID</b>':''}${esc(p.full_name)}<small class="d-block">${esc(p.player_id)}</small></span><button class="btn mini gold">${icon('download')} Download ID</button></div>`
  const canvas=item.querySelector('canvas')
  const draw=()=>{if(!canvas.dataset.ready){paintCard(canvas,t,p);canvas.dataset.ready='1'}}
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){draw();observer.disconnect()}},{rootMargin:'300px'})
  observer.observe(canvas)
  item.querySelector('button').onclick=()=>{
   draw()
   canvas.toBlob(blob=>{
    if(!blob)return notice('Could not create the card. Try again.')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download=p.player_id+'.png'
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   },'image/png')
  }
  grid.append(item)
 }
 main.append(box)
 if(location.hash==='#cards')box.scrollIntoView()
}
async function register(){
 const t=await api(path)
 if(status(t)!=='Open')throw Error('Registration unavailable.')
 main.innerHTML=`<form><span class="tag">Join tournament</span><h1>${esc(t.tournament_name)}</h1><p>Enter ${range(t)} players including the captain. Use a different email for each player. Share each player’s ID privately so they can link it under My registered tournaments.</p><section class="panel">${field('team_name','Team name','text','','minlength="2" maxlength="100"')}</section><div class="intro"><h2>Team roster</h2><strong id="count" aria-live="polite"></strong></div><div id="roster"></div><div class="actions"><button type="button" class="btn" id="add">${icon('plus-lg')} Add player</button><button class="btn gold">Register team</button></div></form>`
 const roster=$('#roster'),add=$('#add')
 let next=0
 function update(){
  const count=roster.children.length
  $('#count').textContent=count+' / '+t.players_per_team+' players'
  add.hidden=count>=t.players_per_team
  Array.from(roster.children).forEach((row,i)=>{
   row.querySelector('h2').textContent=i?'Player '+(i+1):'Player 1 · Captain'
   row.querySelector('button').hidden=!i||count<=t.min_players
  })
 }
 function append(){
  if(roster.children.length>=t.players_per_team)return
  const i=next++,row=document.createElement('section')
  row.className='panel';row.dataset.key=i
  row.innerHTML=`<div class="intro rosterhead"><h2></h2><button type="button" class="btn mini danger">Remove</button></div><div class="fields">${field('n'+i,'Full name','text',i?'':user.full_name,'minlength="2" maxlength="100"')+field('e'+i,'Email','email',i?'':user.email)+field('p'+i,'Phone','tel','','pattern="[+]?[0-9]{7,15}" placeholder="+919876543210"')+field('d'+i,'Date of birth','date','','max="'+new Date().toISOString().slice(0,10)+'"')}<output class="wide muted" aria-live="polite">Age calculated from date of birth</output></div>`
  const dob=row.querySelector('[type=date]')
  dob.oninput=()=>{
   const age=ageOf(dob.value),ok=age>=1&&age<=120
   dob.setCustomValidity(!dob.value||ok?'':'Enter a valid birth date for age 1–120.')
   row.querySelector('output').textContent=ok?'Age · '+age+' years':'Check date of birth'
  }
  row.querySelector('button').onclick=()=>{if(i&&roster.children.length>t.min_players){row.remove();update()}}
  roster.append(row)
 }
 for(let n=0;n<t.min_players;n++)append()
 update()
 add.onclick=()=>{append();update();roster.lastElementChild.querySelector('input').focus()}
 submit(async d=>{
  const players=Array.from(roster.children,row=>{
   const i=row.dataset.key
   return {full_name:d['n'+i],email:d['e'+i],phone:d['p'+i],dob:d['d'+i]}
  })
  if(new Set(players.map(p=>p.email.trim().toLowerCase())).size!==players.length)throw Error('Enter a unique email for each player.')
  await api(path+'/register','POST',{team_name:d.team_name,players})
  go(details(t)+'#cards','Registration confirmed for '+d.team_name+'!')
 })
}
function rosterLink(b){
 const full=b.count>=b.max
 const action=!b.open?'Registration closed':full?'Roster full':link('add-player.html?team='+b.team_id,icon('person-plus')+' Add player',true)
 return `<div class="roster-line"><div><strong>${esc(b.team_name)}</strong><small class="d-block">${b.count} / ${b.max} players · ${esc(b.status)}</small></div>${action}</div>`
}
async function addPlayer(){
 const teams=await api('/my-rosters')
 const key=new URLSearchParams(location.search).get('team')
 const team=teams.find(t=>t.team_id===key)
 const mine='registered-tournaments.html?view=mine'
 const heading='<div class="tag">My registered tournaments</div><h1>Add a player</h1>'
 if(!team){
  main.innerHTML=heading+'<p>Select a team you registered. Each addition gets a new tournament player ID.</p>'+
   (teams.length?'<section class="grid">'+teams.map(b=>`<article class="panel"><h2>${esc(b.tournament_name)}</h2><p>Registration deadline · ${date(b.deadline)}</p>${rosterLink(b)}${link('tournament-details.html?id='+b.event_id,'View tournament')}</article>`).join('')+'</section>':'<section class="panel"><p>You haven’t registered a team in a published tournament yet.</p>'+link('join-tournament.html','Join a tournament',true)+'</section>')
  return
 }
 const detailsURL='tournament-details.html?id='+team.event_id+'#cards'
 const canAdd=team.open&&team.count<team.max
 main.innerHTML=`<section class="roster-form">${heading}<article class="panel"><h2>${esc(team.team_name)}</h2><p>${esc(team.tournament_name)}</p><div class="status">${team.count} / ${team.max} players · ${team.max-team.count} places left</div><p>Captain included · Registration deadline ${date(team.deadline)}</p></article>
 ${canAdd?`<form class="panel mt-3"><h2>New player</h2><div class="fields">${field('full_name','Full name','text','','minlength="2" maxlength="100"')+field('email','Player email','email','','maxlength="254"')+field('phone','Phone','tel','','pattern="[+]?[0-9]{7,15}"')+field('dob','Date of birth','date','','max="'+new Date().toISOString().slice(0,10)+'"')}<output class="muted wide" aria-live="polite">Age calculated from date of birth</output></div><div class="actions"><button class="btn gold">Add player</button>${link(mine,'Cancel')}</div></form>`:'<p class="mt-3">'+(team.open?'This team has reached its player limit.':'Registration is closed.')+'</p>'}
 <div class="actions">${link('add-player.html','Choose another team')}${link(detailsURL,'View ID cards')}</div></section>`
 if(!canAdd)return
 const dob=$('[name=dob]')
 dob.oninput=()=>{
  const age=ageOf(dob.value)
  const valid=age>=1&&age<=120
  dob.setCustomValidity(valid?'':'Enter a valid date of birth.')
  $('output').textContent=valid?'Age · '+age+' years':'Check date of birth'
 }
 submit(async data=>{
  const saved=await api('/tournaments/'+team.event_id+'/teams/'+team.team_id+'/players','POST',data)
  const left=team.max-team.count-1
  $('form').outerHTML=`<article class="panel mt-3"><h2>${esc(data.full_name)} added</h2><p>Share this player ID privately so the player can link their card.</p><b class="fs-4">${esc(saved.player_id)}</b><p class="mt-2">${left?left+' places remaining.':'This roster is now full.'}</p><div class="actions">${left?link('add-player.html?team='+team.team_id,'Add another player',true):''}${link(mine,'My registered tournaments')}</div></article>`
  $('.roster-form .status').textContent=(team.count+1)+' / '+team.max+' players · '+left+' places left'
 })
}
async function start(){
 const {data:{session},error}=await db.auth.getSession()
 if(error?.name==='AuthRetryableFetchError')throw Error('Connection interrupted. Please refresh.')
 if(!session&&hadSession)return leaveSession()
 if(session)user=await api('/profile')
 const authPage=['login','signup'].includes(page)
 if(sessionStorage.message&&authPage){notice(sessionStorage.message);sessionStorage.removeItem('message')}
 if(!session&&!authPage&&page!=='index')return location.replace('login.html')
 if(session&&authPage)return location.replace('dashboard.html')
 nav.innerHTML=session?'<a href="dashboard.html">Dashboard</a>':'<a href="login.html">Sign in</a>'+link('signup.html','Get started',true)
 if(session){
 mountAccount()
 $('#logout').onclick=async()=>{if(!confirm('Are you sure you want to sign out of Arena OS?'))return;loggingOut=true;const {error}=await db.auth.signOut({scope:'local'});if(error){loggingOut=false;notice(error.message)}else leaveSession()}
 db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')leaveSession()})
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 }
 if(session){
 if(user.safetyAccepted===false)await safetyConsent()
 else if(sessionStorage.getItem('ageCheck13')!==user.id&&await adultCheck())await familyAction('enrol')
 sessionStorage.setItem('ageCheck13',user.id)
 sessionStorage.removeItem('teenConsent')
 await familyGate()
 nav.insertAdjacentHTML('afterbegin','<a class="letter-nav" href="selection-letters.html" aria-label="Selection letters">'+icon('envelope')+' <span class="letter-count" hidden></span></a>')
 refreshLetterCount()
 setInterval(()=>{if(!document.hidden)refreshLetterCount()},12000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLetterCount()})
 }
 if(page==='index')return home()
 if(page==='academy')return academyPage()
 if(authPage)return auth(page==='signup')
 const i=features.findIndex(x=>x[3]===page)
 if(page==='dashboard')dashboard()
 else{
 if(i===0)await host()
 else if(i>0)await list(i)
 else if(page==='register-team')await register()
 else if(page==='selection-letters'||page==='host-selection')await selectionPage()
 else if(page==='add-player')await addPlayer()
 else await detail()
 if(page!=='selection-letters')main.insertAdjacentHTML('afterbegin','<a class="back" href="dashboard.html">← Dashboard</a>')
 }
 if(sessionStorage.message){notice(sessionStorage.message);sessionStorage.removeItem('message')}
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
start().catch(e=>{main.innerHTML='<div class="panel"><h2>Unable to load this page</h2><p>'+esc(e.message)+'</p>'+link('dashboard.html','Dashboard')+'</div>'})
function ball(canvas){
 const c=canvas.getContext('2d'),tau=Math.PI*2
 c.translate(600,600)
 function glow(x,y,r,colors){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
 }
 function circle(r,color,width=1){c.beginPath();c.arc(0,0,r,0,tau);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
 c.fillStyle=glow(0,0,600,[arenaColor('cta')+'aa',arenaColor('cta')+'50',arenaColor('bg')+'00']);c.fillRect(-600,-600,1200,1200)
 for(const r of [405,464,548])circle(r,arenaColor('highlight')+'2e',2)
 for(let i=0;i<120;i++){c.rotate(tau/120);c.fillStyle=i%5?arenaColor('text')+'3a':arenaColor('highlight');c.fillRect(464,0,i%5?6:21,2)}
 for(let i=0;i<550;i++){c.rotate(2.4);c.fillStyle=arenaColor('highlight')+(i%3?'77':'cc');const s=i%7;c.fillRect(340+Math.random()*240,0,s,s)}
 c.rotate(-.36);c.scale(1,.31);circle(580,arenaColor('cta')+'88',3);circle(566,arenaColor('highlight')+'44');c.scale(1,1/.31);c.rotate(.36)
 const vertices=[],faces=[],R=360
 for(const sign of [1,-1]){
 vertices.push([0,0,sign])
 for(let i=0;i<5;i++){const a=tau*i/5+.4;vertices.push([sign*2*Math.cos(a)/Math.sqrt(5),sign*2*Math.sin(a)/Math.sqrt(5),sign/Math.sqrt(5)])}
 }
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),near=(a,b)=>dot(a,b)>.4&&dot(a,b)<.5
 const cut=(a,b)=>a.map((v,i)=>(2*v+b[i])/Math.sqrt(5+4/Math.sqrt(5)))
 for(const a of vertices){
 const adj=vertices.filter(b=>near(a,b)),order=[adj.pop()]
 while(adj.length)order.push(adj.splice(adj.findIndex(b=>near(order.at(-1),b)),1)[0])
 faces.push(order.map(b=>cut(a,b)))
 for(const b of order)for(const d of order)if(near(b,d)&&vertices.indexOf(a)<vertices.indexOf(b)&&vertices.indexOf(b)<vertices.indexOf(d))
 faces.push([cut(a,b),cut(b,a),cut(b,d),cut(d,b),cut(d,a),cut(a,d)])
 }
 c.beginPath();c.arc(0,0,R,0,tau);c.fillStyle=arenaColor('bg');c.fill()
 for(const face of faces){
 const pts=[]
 face.forEach((v,i)=>{
 for(let j=0;j<18;j++){
 const p=v.map((x,k)=>x+(face[(i+1)%face.length][k]-x)*j/18)
 const [x,y,z]=p.map(x=>x/Math.hypot(...p))
 const u=.96*x-.28*z,w=.28*x+.96*z
 pts.push([u*R,(.98*y-.199*w)*R,.199*y+.98*w])
 }})
 const front=pts.filter(p=>p[2]>=0)
 if(!front.length)continue
 c.beginPath()
 const k=pts.findIndex(p=>p[2]>=0)
 for(let j=0;j<pts.length;j++){
 const [x,y,z]=pts[(k+j)%pts.length],f=z<0?R/Math.hypot(x,y):1
 c.lineTo(x*f,y*f)
 }
 c.closePath()
 c.fillStyle=face.length===5?glow(-145,-210,550,[arenaColor('bg'),arenaColor('surface'),arenaColor('border')]):glow(-145,-210,554,[arenaColor('raised'),arenaColor('cta'),arenaColor('gold-edge'),arenaColor('highlight')])
 c.fill();c.lineWidth=7;c.strokeStyle=arenaColor('highlight');c.stroke();c.lineWidth=1.5;c.strokeStyle=arenaColor('highlight')+'99';c.stroke()
 }
 circle(R,arenaColor('highlight'),3)
 c.fillStyle=glow(-216,-258,175,[arenaColor('bg')+'88',arenaColor('highlight')+'00']);c.fillRect(-450,-450,900,900)
}

function mountAccount(){
 const box=document.createElement('div')
 box.className='account-box'
 box.innerHTML=`<button id="accountToggle" aria-label="Profile" aria-expanded="false" aria-controls="accountPanel"></button>
 <section id="accountPanel" hidden><div class="account-id"></div>
 <button id="editAccount">${icon('pencil-square')} Edit details</button>
 <button id="safetyCentre">${icon('shield-check')} Safety centre</button>
 <a class="delete-link"  href="/delete-account.html">${icon("trash")} Delete account</a>
 <button id="logout">${icon('box-arrow-right')} Sign out</button></section>`
 nav.after(box)
 const trigger=$('#accountToggle'),panel=$('#accountPanel')
 function refresh(){
  const initials=user.full_name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase()
  trigger.innerHTML=/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(user.profile_picture)?`<img src="${esc(user.profile_picture)}" alt="">`:`<b>${esc(initials)}</b>`
  $('.account-id').innerHTML=trigger.innerHTML+`<div><strong>${esc(user.full_name)}</strong><small>${esc(user.email)}</small></div>`
 }
 refresh()
 function close(){panel.hidden=true;trigger.setAttribute('aria-expanded','false')}
 trigger.onclick=()=>{if(panel.hidden){panel.hidden=false;trigger.setAttribute('aria-expanded','true')}else close()}
 for(const event of ['click','focusin'])document.addEventListener(event,e=>{if(!box.contains(e.target))close()})
 box.onkeydown=e=>{if(e.key==='Escape'){close();trigger.focus()}}
 $('#safetyCentre').onclick=()=>{close();safetyCenter().catch(e=>notice(e.message))}
 $('#editAccount').onclick=()=>{
  close()
  const modal=document.createElement('dialog')
  modal.id='accountEditor'
  modal.setAttribute('aria-labelledby','accountTitle')
  modal.innerHTML=`<form><h2 id="accountTitle">Edit details</h2>
   <label>Full name<input name="full_name" autocomplete="name" required maxlength="100" pattern=".*\\S.*" value="${esc(user.full_name)}"></label>
   <label>Mobile number<input name="phone" type="tel" required autocomplete="tel" maxlength="16" pattern="[+]?[0-9]{7,15}" title="Enter 7 to 15 digits, optionally starting with +" value="${esc(user.phone)}"></label>
   <p role="alert"></p><button class="btn gold">Save changes</button> <button class="btn" type="button">Cancel</button></form>`
  document.body.append(modal)
  const form=modal.querySelector('form')
  form.querySelector('[type=button]').onclick=()=>modal.close()
  modal.onclose=()=>{modal.remove();trigger.focus()}
  form.onsubmit=async e=>{
   e.preventDefault()
   const full_name=form.elements.full_name.value.trim(),phone=form.elements.phone.value
   if(!full_name)return
   const buttons=form.querySelectorAll('button')
   buttons.forEach(b=>b.disabled=true)
   modal.oncancel=e=>e.preventDefault()
   try{
    const {data,error}=await db.from('profiles').update({full_name,phone}).eq('id',user.id).select('full_name,phone').single()
    if(error)throw error
    Object.assign(user,data)
    refresh()
    modal.close()
    notice('Profile updated')
   }catch{form.querySelector('p').textContent='Unable to save your details. Please try again.'}
   finally{buttons.forEach(b=>b.disabled=false);modal.oncancel=null}
  }
  modal.showModal()
 }
}
