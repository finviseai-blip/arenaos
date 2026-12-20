const $=s=>document.querySelector(s),main=$('main'),nav=$('nav')
const db=supabase.createClient(arena.url,arena.key,{auth:{flowType:'pkce'}})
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
 if(!session){location.replace('login.html');throw Error('Sign in required')}
 const file=data instanceof File
 const r=await fetch('/api'+url,{method,headers:{Authorization:'Bearer '+session.access_token,...(data?{'Content-Type':file?data.type:'application/json'}:{})},body:file?data:JSON.stringify(data)})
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
 main.innerHTML=`<section class="hero"><div><span class="tag">ArenaOS by FinviseAI</span><h1>Your game.<br><b>Your arena.</b></h1><p>Host a tournament, bring your team to the pitch, and manage every registration in one place.</p><div class="actions">${link(user?'dashboard.html':'signup.html',(user?'Open dashboard':'Get started')+' &nbsp; '+icon('arrow-up-right'),true)}${link(user?'join-tournament.html':'login.html',user?'Join a tournament':'Sign in')}</div></div><canvas width="1200" height="1200" aria-label="Gold and midnight football"></canvas></section>`
 ball($('canvas'))
}
function auth(signup){
 main.innerHTML=`<form class="panel auth"><div class="tag">ArenaOS by FinviseAI</div><h1>${signup?'Create account':'Welcome back'}</h1><button type="button" id="google" class="btn">${icon('google')} &nbsp; Continue with Google</button><p class="text-center my-3">or use email</p>${signup?field('full_name','Full name','text','','maxlength="100" autocomplete="name"'):''}${field('email','Email address','email','','autocomplete="email"')}${field('password','Password','password','','minlength="'+(signup?8:1)+'" autocomplete="'+(signup?'new':'current')+'-password"')}<button class="btn gold">${signup?'Create account':'Sign in'}</button><p class="text-center mt-3"><a href="${signup?'login':'signup'}.html">${signup?'Already registered? Sign in':'New to Arena OS? Create an account'}</a></p></form>`
 const redirectTo=location.origin+'/dashboard.html'
 $('#google').onclick=async e=>{
 const button=e.currentTarget
 button.disabled=true
 try{
  const settings=await fetch(arena.url+'/auth/v1/settings',{headers:{apikey:arena.key},cache:'no-store'})
  if(settings.ok && (await settings.json()).external?.google===false){
   notice('Google sign-in is not enabled yet. Please use email or contact the host.')
   return
  }
  const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo}})
  if(error)notice(error.message)
 }catch{notice('Could not reach Google sign-in. Please try again.')}
 finally{button.disabled=false}
 }
 submit(async({email,password,full_name})=>{
 const {error,data}=signup?await db.auth.signUp({email,password,options:{data:{full_name},emailRedirectTo:redirectTo}}):await db.auth.signInWithPassword({email,password})
 if(error){
  if(signup&&['email_address_not_authorized','over_email_send_rate_limit','unexpected_failure'].includes(error.code)){
   notice('The confirmation email could not be sent. Try Google sign-in or contact the host.')
   return
  }
  throw error
 }
 if(data.session)go('dashboard.html')
 else main.innerHTML='<div class="panel auth"><h2>Check your email</h2><p>Open the confirmation link in this browser, then sign in.</p>'+link('login.html','Sign in',true)+'</div>'
 })
}
const features=[
 ['trophy','Host a Tournament','Set the rules, upload your poster and open team registrations.','host-tournament','Create tournament'],
 ['people','Join a Tournament','Find a competition and register your full team.','join-tournament','Explore tournaments'],
 ['collection','All Registered Tournaments','Browse published events that already have teams on board.','registered-tournaments','View tournaments'],
 ['clipboard-check','My Hosted Tournaments','Manage your drafts, registrations and player rosters.','my-tournaments','Manage tournaments']]
function dashboard(){
 main.innerHTML=`<section class="profile">${/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(user.profile_picture)?`<img src="${esc(user.profile_picture)}" alt="Profile">`:`<span class="avatar">${esc(user.full_name[0].toUpperCase())}</span>`}<div><h1>Welcome, ${esc(user.full_name)}</h1><small>${esc(user.email)}</small></div></section><section class="grid features">${features.map(([i,n,d,url,a])=>`<a class="tile" href="${url}.html"><span class="symbol">${icon(i)}</span><h2>${n}</h2><p>${d}</p><span class="go">${a} ${icon('arrow-up-right')}</span></a>`).join('')}</section>`
}
function facts(t){
 return `<div class="facts">${Object.entries({'Venue':t.location,'Host':t.host_name,'Starts':date(t.start_date),'Ends':date(t.end_date),'Registration opens':date(t.registration_start),'Deadline':date(t.registration_deadline),'Sport':t.sport,'Format':t.tournament_format,'Players per team':t.players_per_team,'Teams':t.registered+' / '+t.maximum_teams,'Available slots':t.maximum_teams-t.registered,'Entry fee':+t.registration_fee?'₹'+t.registration_fee:'Free','Match timings':t.match_timings||'Not specified'}).map(([k,v])=>`<div><small>${k}</small>${esc(v)}</div>`).join('')}</div>`
}
const poster=t=>`<img class="poster" src="${esc(t.image)}" alt="${esc(t.tournament_name)} poster"><div class="status">${esc(t.status)} · ${status(t)}</div>`
async function list(mode){
 const rows=await api(['/tournaments','/registered-tournaments','/my-tournaments'][mode-1])
 const filter=(k,n,opts)=>`<select aria-label="${n}" id="${k}"><option value="">${n}</option>${opts.map(o=>'<option>'+esc(o)+'</option>').join('')}</select>`
 const choices=k=>[...new Set(rows.map(t=>t[k]))].sort()
 main.innerHTML=`<div class="intro"><h1>${features[mode][1]}</h1>${mode===3?link('host-tournament.html','+ Host a tournament',true):''}</div><p>${features[mode][2]}</p><section class="filters"><input type="search" placeholder="Search tournaments" aria-label="Search tournaments">${filter('sport','All sports',choices('sport'))}${filter('location','All locations',choices('location'))}${filter('tournament_format','All formats',choices('tournament_format'))}${filter('state','All statuses',choicesStatus())}${filter('sort','Earliest first',['Latest first'])}</section><div class="grid"></div>`
 function choicesStatus(){return [...new Set(rows.map(status))]}
 function render(){
 const matches=rows.filter(t=>t.tournament_name.toLowerCase().includes($('input').value.trim().toLowerCase())&&['sport','location','tournament_format','state'].every(k=>!$('#'+k).value||$('#'+k).value===(k==='state'?status(t):t[k])))
 if($('#sort').value)matches.reverse()
 $('.grid').innerHTML=matches.map(t=>`<article class="tile">${poster(t)}<h2>${esc(t.tournament_name)}</h2><p class="summary">${esc(t.description)}</p>${facts(t)}<div class="actions mt-auto">${link(details(t),'View details',true)}${t.host_user_id===user.id?link(details(t)+'#manage','Manage'):''}</div></article>`).join('')||'<p class="panel">'+(rows.length?'No matching tournaments.':mode===3?'Your tournaments will appear here.':mode===2?'No published tournaments have received registrations yet.':'No tournaments have been published yet.')+'</p>'
 }
 $('.filters').oninput=render;render()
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
 ${section('Team rules',f('tournament_format','Format',['League','Knockout','Hybrid'])+f('players_per_team','Exact players per team','number','min="1" max="100" '+(t.registered?'readonly':''))+f('maximum_teams','Maximum teams','number','min="'+(t.registered||1)+'" max="10000"')+field('feeType','Registration type',['Free','Paid'],+t.registration_fee?'Paid':'Free')+f('registration_fee','Fee per team (INR)','number','min="0.01" step="0.01" max="99999999.99"'))}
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
 if(poster.size&&!uploaded)uploaded=(await api('/poster','POST',poster)).key
 Object.assign(data,{registration_fee:+data.registration_fee||0,players_per_team:+data.players_per_team,maximum_teams:+data.maximum_teams,poster_url:uploaded||t.poster_url,status:btn.value,closed:t.closed||false})
 const saved=await api(id?path:'/tournaments',id?'PUT':'POST',data)
 go(details(saved),btn.value==='draft'?'Draft saved.':'Tournament saved and published.')
 })
}
async function detail(){
 const t=await api(path),mine=t.host_user_id===user.id
 main.innerHTML=`<section class="detail"><article>${poster(t)}<h1>${esc(t.tournament_name)}</h1><p class="summary">${esc(t.description)}</p></article><article class="panel"><h2>Tournament details</h2>${facts(t)}<a href="${esc(t.maps_link)}" rel="noopener noreferrer" target="_blank">${icon('geo-alt')} Open Google Maps</a><div class="actions">${status(t)==='Open'?link('register-team.html?id='+id,'Join tournament',true):'Registration '+status(t).toLowerCase()}${mine?link('#manage','Manage'):''}</div></article></section>`
 if(!mine)return
 const teams=await api(path+'/registrations')
 main.insertAdjacentHTML('beforeend',`<section class="panel mt-4" id="manage"><div class="tag">Host controls</div><h2 class="mt-2">Manage tournament</h2><div class="actions">${link('host-tournament.html?id='+id,'Edit tournament')}<button class="btn" id="publish">${t.status==='draft'?'Publish':'Unpublish'}</button><button class="btn" id="closeReg" ${t.closed&&(Date.parse(t.registration_deadline)<=Date.now()||t.registered>=t.maximum_teams)?'disabled':''}>${t.closed?'Reopen':'Close'} registration</button>${t.status==='draft'&&!t.registered?'<button id="remove" class="btn danger">Delete draft</button>':''}</div><h2 class="mt-5">Registered teams (${teams.length})</h2>${teams.map(x=>`<details><summary>${esc(x.team_name)} · ${esc(x.registration_status)}</summary><p class="mt-3">Captain · ${esc(x.captain_name)} · ${esc(x.captain_email)} · ${esc(x.captain_phone)}</p><ol>${x.team_players.map(p=>`<li>${esc(p.full_name)}, age ${p.age} · ${esc(p.email)} · ${esc(p.phone)}</li>`).join('')}</ol></details>`).join('')||'<p>No registrations yet.</p>'}</section>`)
 const patch=data=>api(path,'PATCH',data).then(()=>location.reload()).catch(e=>notice(e.message))
 $('#publish').onclick=()=>patch({status:t.status==='draft'?'published':'draft'})
 $('#closeReg').onclick=()=>patch({closed:!t.closed})
 if($('#remove'))$('#remove').onclick=()=>{if(confirm('Permanently delete this empty draft and its poster?'))api(path,'DELETE').then(()=>go('my-tournaments.html','Draft deleted.')).catch(e=>notice(e.message))}
 if(location.hash==='#manage')$('#manage').scrollIntoView()
}
async function register(){
 const t=await api(path)
 if(status(t)!=='Open')throw Error('Registration unavailable.')
 const phone='pattern="[+]?[0-9]{7,15}" placeholder="+919876543210"'
 main.innerHTML=`<form><span class="tag">Join tournament</span><h1>${esc(t.tournament_name)}</h1><p>Enter exactly ${t.players_per_team} players with distinct email addresses. If the captain plays, include them in the roster.</p><section class="panel fields">${field('team_name','Team name','text','','minlength="2" maxlength="100"')+field('captain_name','Captain’s full name','text',user.full_name,'minlength="2" maxlength="100"')+field('captain_email','Captain’s email','email',user.email)+field('captain_phone','Captain’s phone','tel','',phone)}</section>${Array.from({length:t.players_per_team},(_,i)=>`<section class="panel"><h2>Player ${i+1} of ${t.players_per_team}</h2><div class="fields">${field('n'+i,'Full name','text','','minlength="2" maxlength="100"')+field('e'+i,'Email','email')+field('p'+i,'Phone','tel','',phone)+field('a'+i,'Age','number','','min="1" max="120"')}</div></section>`).join('')}<button class="btn gold">Register team</button></form>`
 submit(async d=>{
 const {team_name,captain_name,captain_email,captain_phone}=d
 const players=Array.from({length:t.players_per_team},(_,i)=>({full_name:d['n'+i],email:d['e'+i],phone:d['p'+i],age:+d['a'+i]}))
 await api(path+'/register','POST',{team_name,captain_name,captain_email,captain_phone,players})
 go(details(t),'Registration confirmed for '+team_name+'!')
 })
}
async function start(){
 const session=(await db.auth.getSession()).data.session
 const authPage=['login','signup'].includes(page)
 if(!session&&!authPage&&page!=='index')return location.replace('login.html')
 if(session&&authPage)return location.replace('dashboard.html')
 nav.innerHTML=session?'<a href="dashboard.html">Dashboard</a><button class="btn mini" id="logout">Sign out</button>':'<a href="login.html">Sign in</a>'+link('signup.html','Get started',true)
 if(session){
 $('#logout').onclick=async()=>{const {error}=await db.auth.signOut({scope:'local'});if(error)notice(error.message);else location.replace('login.html')}
 db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')location.replace('login.html')})
 user=await api('/profile')
 }
 if(page==='index')return home()
 if(authPage)return auth(page==='signup')
 const i=features.findIndex(x=>x[3]===page)
 if(page==='dashboard')dashboard()
 else{
 if(i===0)await host()
 else if(i>0)await list(i)
 else if(page==='register-team')await register()
 else await detail()
 main.insertAdjacentHTML('afterbegin','<a class="back" href="dashboard.html">← Dashboard</a>')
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
 c.fillStyle=glow(0,0,600,['#e9ab43aa','#da912e50','#0b102000']);c.fillRect(-600,-600,1200,1200)
 for(const r of [405,464,548])circle(r,'#f8cc772e',2)
 for(let i=0;i<120;i++){c.rotate(tau/120);c.fillStyle=i%5?'#fff3d33a':'#eac06e';c.fillRect(464,0,i%5?6:21,2)}
 for(let i=0;i<550;i++){c.rotate(2.4);c.fillStyle='#ffcb6d'+(i%3?'77':'cc');const s=i%7;c.fillRect(340+Math.random()*240,0,s,s)}
 c.rotate(-.36);c.scale(1,.31);circle(580,'#fac36588',3);circle(566,'#fbd67644');c.scale(1,1/.31);c.rotate(.36)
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
 c.beginPath();c.arc(0,0,R,0,tau);c.fillStyle='#090c12';c.fill()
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
 c.fillStyle=face.length===5?glow(-145,-210,550,['#525967','#151922','#040609']):glow(-145,-210,554,['#fff4c3','#f7c762','#a16019','#23180e'])
 c.fill();c.lineWidth=7;c.strokeStyle='#100f13';c.stroke();c.lineWidth=1.5;c.strokeStyle='#ffe9ab99';c.stroke()
 }
 circle(R,'#ffdd8a',3)
 c.fillStyle=glow(-216,-258,175,['#fff5cb88','#ffda7900']);c.fillRect(-450,-450,900,900)
}
