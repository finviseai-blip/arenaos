async function academyPage(){

 const e=esc,all=(q,root=main)=>[...root.querySelectorAll(q)],find=(arr,k)=>arr.find(x=>x.id===k),by=(arr,k)=>arr.filter(x=>x.member===k)
 const money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2}),sum=(xs,k)=>xs.reduce((a,x)=>a+Number(x[k]||0),0)
 const day=d=>new Date(d+'T00:00:00Z'),iso=d=>d.toISOString().slice(0,10),plus=(d,n)=>iso(new Date(+day(d)+86400000*n)),month=(d,n)=>{const z=day(d.slice(0,7)+'-01');z.setUTCMonth(z.getUTCMonth()+n);return iso(z).slice(0,8)+String(Math.min(+d.slice(8),+plus(next(iso(z)),-1).slice(8))).padStart(2,'0')}
 function next(d){const z=day(d.slice(0,7)+'-01');z.setUTCMonth(z.getUTCMonth()+1);return iso(z)}
 const clock=t=>t?`${(+t.slice(0,2)%12)||12}:${t.slice(3,5)} ${+t.slice(0,2)<12?'AM':'PM'}`:'',stamp=t=>new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})
 const plans={1:'Monthly',3:'Quarterly',6:'Half-yearly',12:'Yearly'},week=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
 const btn=(a,t,v='',gold=false)=>`<button type="button" class="btn ${gold?'gold':''}" data-a="${a}" data-v="${e(v)}">${t}</button>`,ok=t=>`<button type="submit" class="btn gold">${t}</button>`
 const grid=s=>`<div class="ag">${s}</div>`,actions=s=>`<div class="aa">${s}</div>`,panel=(t,s)=>`<section class="panel">${t?`<h2>${t}</h2>`:''}${s}</section>`
 const empty=t=>`<p class="ae">${t||'Nothing to show yet.'}</p>`,tag=t=>`<span class="apill">${e(t)}</span>`
 const inp=(k,t,v='',type='text',attrs='')=>field(k,t,type,v,attrs),opt=(k,t,v='',type='text',attrs='')=>inp(k,t,v,type,'data-optional '+attrs)
 const sel=(k,t,items,value='',attr='')=>`<label>${t}<select name="${k}" ${attr}>${items.map(([v,l])=>`<option value="${e(v)}" ${String(v)===String(value)?'selected':''}>${e(l)}</option>`).join('')}</select></label>`
 const form=(op,s,t='',member='',id='')=>`<form data-op="${op}" data-member="${member}" data-id="${id}">${s}${t?actions(ok(t)):''}</form>`
 const table=(headers,rows)=>rows.length?`<div class="atable"><table><thead><tr>${headers.split('|').map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c??'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:empty()
 const tiles=obj=>`<div class="atiles">${Object.entries(obj).map(([t,v])=>`<div><small>${e(t)}</small><strong>${e(v??'—')}</strong></div>`).join('')}</div>`
 const client=db.storage.from('academy-assets'),call=(op,p={})=>api('/academy','POST',{op,p})
 let D,today,C,B,L,R,M,A,P,H,S,active,bid='',lid='',tab=0,sub='Overview',focus='',detail='',editing='',cal='',chosen='',at='',range='All time',from='',to='',busy=false,plan=1,reportDay='',history='',selection='',period='',last=0
 function set(data){
 D=data;for(const k of 'schools branches slots requests payments reports alerts assignments attendance leaves holidays media activity posts days plans'.split(' '))D[k]??=[]
 today=D.today;C=D.role==='Coach';B=D.branches;L=D.slots;R=D.requests;P=D.payments;A=D.attendance;H=D.reports;S=D.schools
 active=R.filter(r=>r.status==='Active')
 M=C?null:R.find(r=>['Active','Proposed','Accepted','Requested'].includes(r.status))
 if(!C)bid=M?.branch||find(R,history)?.branch||R[0]?.branch||''
 if(C&&!find(B,bid))bid=B[0]?.id||''
 at||=today;cal||=today.slice(0,7);chosen||=today;reportDay||=today;period||=cal
 }
 const branch=k=>find(B,k),school=b=>find(S,b.school),player=id=>find(R,id),slot=k=>find(L,k),slotName=k=>{let x=slot(k);return x?`${x.name||''} ${clock(x.starts)} – ${clock(x.ends)}`:'—'}
 const fee=(b,n)=>D.plans.find(f=>f.branch===b&&f.months==n)?.amount
 const slots=b=>L.filter(l=>l.branch===b&&l.listed).sort((a,b)=>a.starts.localeCompare(b.starts))
 const choices=b=>slots(b).map(l=>[l.id,slotName(l.id)+(l.capacity?` · ${l.used}/${l.capacity}`:'')])
 const days=(b,d=today)=>{let a=D.days.filter(x=>x.branch===b&&x.since<=d).sort((a,b)=>b.since.localeCompare(a.since));return a.filter(x=>x.since===a[0]?.since).map(x=>x.dow)}
 const holiday=(b,d)=>D.holidays.find(x=>x.branch===b&&x.day===d)?.reason||(!days(b,d).includes(day(d).getUTCDay())?'Weekly off':'')
 const assignment=(m,d)=>by(D.assignments,m.id).filter(x=>x.since<=d).sort((a,b)=>b.since.localeCompare(a.since))[0]?.slot||m.slot
 const group=()=>C?R.filter(r=>r.branch===bid&&(!lid||lid===r.slot)):[M||player(history)||R[0]].filter(Boolean)
 const subset=(arr,g)=>{const ids=new Set(g.map(r=>r.id));return arr.filter(x=>ids.has(x.member))}
 const read=f=>Object.fromEntries(new FormData(f)),val=(f,n)=>f.querySelector(`[name="${n}"]`)?.value
 const media=k=>!k?'':`<${/\.(mp4|webm)$/.test(k)?'video controls preload="metadata"':'img alt="Academy media"'} data-src="${e(k)}" class="amedia">${/\.(mp4|webm)$/.test(k)?'</video>':''}`
 async function hydrate(){
 const els=all('[data-src]:not([src])'),keys=[...new Set(els.map(x=>x.dataset.src))]
 if(!keys.length)return
 const {data,error}=await client.createSignedUrls(keys,3600)
 if(error)return notice(error.message)
 for(const x of els){const url=data.find(t=>t.path===x.dataset.src)?.signedUrl;if(url)x.src=url}
 }
 function upload(kind,k='',label='Payment QR',multiple=false){
 return `<div class="au" data-kind="${kind}"><label>${label}<input type="file" accept="image/*,.heic,.heif,.avif,.tif,.tiff,.bmp,.ico${multiple?',video/mp4,video/webm':''}" ${multiple?'multiple':''}></label><div class="aa">${[k].flat().filter(Boolean).map(path=>`<div data-path="${e(path)}">${media(path)}${btn('discard','Remove')}</div>`).join('')}</div></div>`
 }
 async function storeFile(el){
 if(el.dataset.path)return el.dataset.path
 const f=el.file,kind=el.closest('.au').dataset.kind
 try{
 if(f.type.startsWith('video/')){
 const path=user.id+'/'+kind+'/'+crypto.randomUUID()+'.'+f.type.split('/')[1]
 const {error}=await client.upload(path,f,{contentType:f.type})
 if(error)throw error
 el.dataset.path=path
 }else{
 let file=f
 // Downsample large pictures before sending. Use the actual encoded type even on iOS.
 if(f.size>1500000||!/^image\/(jpeg|png|webp|gif|avif|tiff)$/.test(f.type)){
 let bitmap
 try{
 bitmap=await createImageBitmap(f)
 const canvas=document.createElement('canvas'),scale=Math.min(1,1900/Math.max(bitmap.width,bitmap.height))
 canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale))
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
 if(blob&&blob.size<=26214400&&(blob.size<f.size||!/^image\/(jpeg|png|webp|gif|avif|tiff)$/.test(f.type)))file=new File([blob],'image.png',{type:blob.type})
 }catch{/* Send the original for server decoding, including HEIC and TIFF. */}
 finally{bitmap?.close()}
 }
 const {key}=await api('/academy/image/'+kind,'POST',file)
 if(!key)throw Error('Server did not confirm the upload. Please retry.')
 el.dataset.path=key
 }
 return el.dataset.path
 }catch(error){throw Error(f.name+' · '+(/load failed|failed to fetch|networkerror/i.test(error.message)?'Upload interrupted. Check your connection and save again.':error.message))}
 }
 async function paths(f,k){let a=[];for(const el of all(`[data-kind="${k}"] [data-path]`,f))a.push(await storeFile(el));return a}
 function timePicker(k,v){
 let h=+v.slice(0,2)
 return `<fieldset class="atime"><legend>${k==='starts'?'Start':'End'} time</legend>${[['Hour',12,h%12||12],['Minute',60,+v.slice(3,5)],['Period',2,h<12?'AM':'PM']].map(([t,n,val])=>sel(k+t,t,Array.from({length:n},(_,i)=>{let x=n===2?['AM','PM'][i]:i+(n===12?1:0);return [x,n===2?x:String(x).padStart(2,'0')]}),val)).join('')}</fieldset>`
 }
 function slotEditor(l={}){return `<div class="aslot">${grid(opt('slotName','Slot name',l.name)+opt('capacity','Capacity',l.capacity,'number','min="1"')+timePicker('starts',l.starts||'06:00')+timePicker('ends',l.ends||'08:00'))}${btn('discard','Remove slot')}</div>`}
 function branchEditor(b={}){
 const working=b.id?days(b.id):[1,2,3,4,5,6]
 return `<section class="panel ab" data-key="${b.id||''}"><h2>Branch details</h2>${grid(inp('bname','Branch name',b.name)+inp('address','Complete address',b.address)+inp('city','City',b.city)+inp('state','State',b.state)+inp('pin','PIN code',b.pin,'text','pattern="[1-9][0-9]{5}"')+inp('map','Google Maps link',b.map,'url')+inp('phone','Contact number',b.phone,'tel','pattern="[+]?[0-9]{7,15}"'))}
 ${grid(upload('qr',b.qr)+upload('public',D.media.filter(x=>x.branch===b.id).map(x=>x.path),'Photos or videos (optional)',true))}
 <h3>Class days</h3>${actions([1,2,3,4,5,6,0].map(n=>`<label><input type="checkbox" name="dow" value="${n}" ${working.includes(n)?'checked':''}> ${week[n]}</label>`).join(''))}
 <h3>Training slots</h3><div class="slotList">${b.id?slots(b.id).map(slotEditor).join(''):slotEditor()}</div>${btn('addSlot','+ Add slot')}
 <h3>Membership fees · INR</h3>${grid(Object.entries(plans).map(([n,t])=>inp('p'+n,t,fee(b.id,n),'number','min=".01" step=".01"')).join(''))}
 ${!b.id?btn('discard','Remove branch'):''}</section>`
 }
 function editor(){
 const a=S[0]||{}
 return form('save',panel(a.id?'Academy settings':'Create academy',grid(inp('name','Academy name',a.name)+inp('sport','Sport',a.sport)+inp('contact','Contact information',a.contact)+opt('description','Description',a.description,'textarea')+upload('public',a.logo,'Logo (optional)'))+'<small>Images are compressed automatically. Images up to 25 MB, MP4 or WebM videos up to 25 MB each. Changes apply when saved.</small>')+
 `<div id="branches">${branchEditor(editing==='edit'?branch(bid):{})}</div>`+actions(btn('addBranch','+ Add branch')+(a.id?btn('back','Cancel'):'')+ok(a.id?'Save changes':'Create academy')))
 }
 async function save(f){
 const {name,sport,contact,description}=read(f),branches=[]
 for(const el of all('.ab',f)){
 const get=k=>val(el,k)
 if(!/^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|(www\.)?google\.com\/maps|maps\.google\.com\/).+/.test(get('map')))throw Error('Use a Google Maps link such as https://maps.app.goo.gl/…')
 const days=all('[name=dow]:checked',el).map(x=>+x.value)
 const slots=all('.aslot',el).map(z=>{
 const time=k=>String(+val(z,k+'Hour')%12+(val(z,k+'Period')==='PM'?12:0)).padStart(2,'0')+':'+val(z,k+'Minute').padStart(2,'0')
 return {name:val(z,'slotName'),capacity:val(z,'capacity'),starts:time('starts'),ends:time('ends')}
 })
 if(!days.length||!slots.length||slots.some(x=>x.starts>=x.ends)||new Set(slots.map(x=>x.starts+x.ends)).size!==slots.length)throw Error('Select class days and enter distinct slots with end time after start.')
 const [qr]=await paths(el,'qr');if(!qr)throw Error('Add the branch payment QR.')
 branches.push({id:el.dataset.key||undefined,name:get('bname'),address:get('address'),city:get('city'),state:get('state'),pin:get('pin'),map:get('map'),phone:get('phone'),qr,days,slots,media:await paths(el,'public'),fees:Object.fromEntries(Object.keys(plans).map(n=>[n,get('p'+n)]))})
 }
 if(!branches.length)throw Error('Add at least one branch.')
 const [logo]=await paths(f.querySelector('.panel'),'public')
 return {name,sport,contact,description,logo,branches}
 }


 const about=b=>{const s=school(b);if(s.restricted)return '<p>Academy listing hidden. Membership records remain available.</p>';return `${C?'':safetyButton('academy',s.id)}${actions(media(s.logo)+tag(s.sport))}<h2>${e(s.name)} · ${e(b.name)}</h2><p>${e(b.address)}, ${e(b.city)}, ${e(b.state)} ${e(b.pin)}</p>
 ${actions(D.media.filter(x=>x.branch===b.id).map(x=>media(x.path)).join(''))}<p>${days(b.id).map(n=>week[n]).join(' · ')}</p>
 ${choices(b.id).map(([,t])=>tag(t)).join(' ')}${tiles(Object.fromEntries(Object.entries(plans).map(([n,t])=>[t,money(fee(b.id,n))])))}
 ${actions(link(b.map,icon('geo-alt')+' Directions')+btn('details',detail===b.id?'Hide details':'View details',b.id))}
 ${detail===b.id?`<p>${e(s.description)}</p><p>${e(s.contact)} · ${e(b.phone)}</p><small>Academy ID ${s.id}</small>`:''}`}
 function explore(){
 return `<details class="afilters"><summary>${icon('sliders')} Filters <small id="resultCount">${B.length} branches</small> ${icon('chevron-down')}</summary>`+form('search',grid(['Academy','Sport','City','State','Location','Max monthly ₹','Training at'].map((t,i)=>opt('s'+i,t,'',i===5?'number':i===6?'time':'search')).join(''))+actions(ok('Apply filters')+btn('clearFilters','Clear filters')))+`</details><h2 class="apublished">Published academies</h2>`+
 `<div class="acards">${B.map(b=>`<section class="panel" data-card="${b.id}">${about(b)}${!M&&!school(b).restricted?actions(btn('joinBox','Join academy',b.id,true)):''}</section>`).join('')||empty('No academies have been published yet.')}</div><p id="none" hidden>No matching branches.</p>`
 }
 function joinBox(){
 const b=branch(selection),opts=choices(b.id).filter(([id])=>!slot(id).capacity||slot(id).used<slot(id).capacity)
 return panel('Join '+e(school(b).name),btn('back','← Explore')+(opts.length?form('join',grid(sel('branch','Branch',B.filter(x=>x.school===b.school).map(x=>[x.id,x.name]),b.id,'data-update="join"')+sel('slot','Training slot',opts)+inp('day','Joining date',today,'date',`min="${today}"`)+inp('dob','Date of birth','','date',`max="${today}"`)+inp('emergency','Emergency contact','','tel','pattern="[+]?[0-9]{7,15}"')+opt('guardian','Guardian name and contact (required under 18)'))+`<p>Training on ${days(b.id).map(n=>week[n]).join(', ')}</p>`,'Submit join request'):empty('All slots are full. Choose another branch.')))
 }
 const pending=r=>by(P,r.id).some(x=>x.status==='Pending')
 function payment(r){
 const b=branch(r.branch),start=r.due||r.joined,due=month(start,plan)
 return panel(r.due?'Renew membership':'Complete your membership',pending(r)?empty('Payment verification pending. Your coach will check the transaction.'):form('pay',
 `<h3>${e(school(b).name)} · ${e(b.name)}</h3><p>${e(slotName(r.slot))}</p>`+
 `<div class="atiles">${Object.entries(plans).map(([n,t])=>btn('plan',`${t} · ${n} mo<br>${money(fee(b.id,n))}`,n,n==plan)).join('')}</div>`+
 tiles({'Payable':money(fee(b.id,plan)),Starts:start,'Valid through':plus(due,-1),'Next renewal':due})+
 `<div class="ag"><div>${media(b.qr)}${actions(btn('download','Download QR image',b.qr))}<p>Pay using any UPI app. Verify the recipient before paying.</p></div><div>`+inp('reference','UPI transaction ID / UTR','','text','pattern="[A-Za-z0-9]{6,64}"')+inp('day','Actual payment date',today,'date',`max="${today}" min="${new Date(Date.parse(r.created)+19800000).toISOString().slice(0,10)}"`)+upload('proof','','Payment screenshot')+'</div></div>','Submit for verification',r.id))+(r.status==='Accepted'&&!pending(r)?actions(btn('cancel','Cancel enrollment',r.id)):'')
 }
 function payments(g){
 const rows=subset(P,g)
 return (C?panel('Payment approvals',rows.filter(x=>x.status==='Pending').map(x=>form('verify',`<h3>${e(player(x.member).name)} · ${money(x.amount)}</h3><p>${plans[x.months]} · ${x.paid} · ${e(x.reference)}</p>${media(x.proof)}${actions(btn('download','Download proof',x.proof))}`+grid(opt('amount','Confirmed bank amount ₹','','number','step=".01" min="0"')+opt('reason','Reason if rejecting'))+decision(),'',x.member,x.id)).join('')||empty('No payments awaiting review.'))+revenue(rows):'')+
 panel('Payment history',table('Player|Paid|Plan|Amount|Reference|Coverage|Renewal|Review|Status|Receipt',rows.map(x=>[e(player(x.member).name),x.paid,plans[x.months],money(x.amount),e(x.reference),x.starts+' – '+x.ends,x.due,x.reviewed?stamp(x.reviewed):'—',tag(x.status)+' '+e(x.reason),x.status==='Approved'?btn('receipt','Receipt',x.id):'—'])))
 }
 const revMonth=x=>new Date(Date.parse(x.reviewed)+19800000).toISOString().slice(0,7)
 function revenue(rows){
 const approved=rows.filter(x=>x.status==='Approved'&&revMonth(x)===period)
 return panel('Monthly revenue',grid(inp('period','Approval month',period,'month','data-update="period"')+tiles({'Approved':approved.length,'Revenue':money(sum(approved,'amount'))}))+btn('revenue','Export monthly report'))
 }
 const decision=()=>actions('<button class="btn gold" value="Approved">Approve</button><button class="btn" value="Rejected">Reject</button>')
 const profile=r=>`${r.picture&&/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(r.picture)?`<img width="44" alt="" src="${e(r.picture)}">`:icon('person-circle')} ${e(r.name)}`
 const contact=r=>tiles({'Email':r.email,'Phone':r.phone,'Date of birth':r.dob,'Emergency':r.emergency,Guardian:r.guardian||'—','Joining date':r.joined,'Training slot':slotName(r.slot)})
 const percent=rows=>rows.length?Math.round(rows.filter(x=>x.mark==='Present').length*100/rows.length)+'%':'—'
 function requests(g){
 return panel('Join requests',g.filter(r=>['Requested','Proposed','Accepted'].includes(r.status)).map(r=>`<article>${tag(r.status==='Accepted'?'Awaiting payment':r.status)}<h3>${profile(r)}</h3>${safetyButton('member',r.player)}${contact(r)}
 ${r.status==='Requested'?actions(btn('accept','Accept',r.id,true))+form('propose',sel('slot','Suggest another time',choices(bid).filter(([id])=>id!==r.slot)),'Request confirmation',r.id):''}
 ${r.proposed?'Offered '+e(slotName(r.proposed)):''}${actions(r.status==='Accepted'?btn('remove','Withdraw approval',r.id):btn('reject','Reject',r.id))}</article>`).join('')||empty('No open join requests.'))
 }
 const payStatus=r=>pending(r)?'Pending':r.due<=today?'Due':'Paid'
 function roster(g){
 return requests(g)+panel('Players',form('filter',grid(opt('name','Search name or email','','search')+sel('sort','Sort by',[['name','Name'],['joined','Joining date'],['attendance','Attendance']])+opt('date','Joined since','','date')+opt('rate','Minimum attendance %','','number','min="0" max="100"')+sel('plan','Plan',[['','Any'],...Object.entries(plans)])+sel('pay','Payment',['','Due','Pending','Paid'].map(t=>[t,t||'Any']))),'Apply filters')+'<div id="players">'+playerTable(g)+'</div>')
 }
 function playerTable(g,q={}){
 const rate=r=>parseInt(percent(by(A,r.id)))||0
 const rows=g.filter(r=>r.due&&(!q.name||`${r.name} ${r.email}`.toLowerCase().includes(q.name.toLowerCase()))&&(!q.date||r.joined>=q.date)&&(!q.rate||rate(r)>=+q.rate)&&(!q.plan||r.plan==q.plan)&&(!q.pay||payStatus(r)===q.pay))
 rows.sort((a,b)=>q.sort==='attendance'?rate(b)-rate(a):String(a[q.sort||'name']).localeCompare(String(b[q.sort||'name'])))
 return table('Player|Status|Joined|Slot|Attendance|Plan|Valid through|Renewal|Payment|Profile',rows.map(r=>[profile(r),tag(r.status),r.joined,e(slotName(r.slot)),percent(by(A,r.id)),plans[r.plan],plus(r.due,-1),r.due,payStatus(r),btn('profile','View profile',r.id)]))
 }
 function info(r){
 return panel(profile(r),(C?safetyButton('member',r.player):'')+contact(r)+tiles({Plan:plans[r.plan],Status:r.status,Through:plus(r.due,-1),Renewal:r.due,Overall:percent(by(A,r.id)),'This month':percent(by(A,r.id).filter(a=>a.day.startsWith(today.slice(0,7))))})+
 (C?form('remarks',opt('reason','Coach remarks',r.remarks,'textarea'),'Save remarks',r.id)+(r.status==='Active'?form('move',sel('slot','Assigned slot',choices(r.branch),r.slot),'Change slot',r.id)+actions(btn('remove','Remove member',r.id)):''):`<p>${e(r.remarks)}</p>`)+actions(btn('card','Download membership card',r.id)))
 }
 function overview(g){
 const live=g.filter(r=>r.status==='Active'),p=subset(P,g),a=subset(A,g).filter(x=>x.day===today),due=live.filter(r=>r.due<=today)
 return tiles({'Total branches':B.length,'Total players':g.filter(r=>r.due).length,'Active players':live.length,'Present today':a.filter(x=>x.mark==='Present').length,'Absent today':a.filter(x=>x.mark==='Absent').length,'Join requests':g.filter(x=>['Requested','Proposed'].includes(x.status)).length,'Pending payments':p.filter(x=>x.status==='Pending').length,'Pending reports':subset(H,g).filter(x=>x.status==='Pending').length,'Monthly revenue':money(sum(p.filter(x=>x.status==='Approved'&&revMonth(x)===today.slice(0,7)),'amount')),'Renewing in 7 days':live.filter(x=>x.due>today&&x.due<=plus(today,7)).length,'Overdue':due.filter(x=>x.due<today).length,'Due now':money(due.reduce((s,r)=>s+fee(r.branch,r.plan),0))})+
 panel('Training slots',table('Session|Active|Reserved incl. active|Capacity',slots(bid).map(x=>[e(slotName(x.id)),active.filter(r=>r.slot===x.id).length,x.used,x.capacity||'Unlimited'])))+analytics(g)+panel('Coach activity',table('When · IST|Action|Player',D.activity.filter(x=>!x.branch||x.branch===bid).map(x=>[stamp(x.created),e(x.action),e(player(x.member)?.name)])))
 }
 const eligible=(r,d)=>r.due&&r.joined<=d&&(!r.closed||d<r.closed)&&!holiday(r.branch,d)
 function attendance(){
 const list=R.filter(r=>r.branch===bid&&eligible(r,at)&&(!lid||assignment(r,at)===lid))
 return panel('Attendance',inp('day','Class date',at,'date',`max="${today}" data-update="at"`)+(holiday(bid,at)?empty(e(holiday(bid,at))):list.length?form('mark',actions(btn('all','Mark all present','Present')+btn('all','Mark all absent','Absent'))+
 table('Player|Slot|Present|Absent',list.map(r=>[e(r.name),e(slotName(assignment(r,at))),...['Present','Absent'].map(t=>`<label class="${t}"><input type="radio" name="${r.id}" value="${t}" ${by(A,r.id).some(x=>x.day===at&&x.mark===t)?'checked':''}> ${t}</label>`)])),'Save attendance'):empty('No eligible players.')))+attendanceHistory(group())+leaves(group())
 }
 function attendanceHistory(g){
 return panel('Attendance history',actions(btn('excel','Excel')+btn('pdf','Print / PDF'))+table('Date|Player|Slot|Attendance',subset(A,g).sort((a,b)=>b.day.localeCompare(a.day)).map(x=>[x.day,e(player(x.member).name),e(slotName(x.slot)),tag(x.mark)])))
 }
 function leaves(g){
 return panel('Leave requests',(!C&&M?.status==='Active'?form('leave',grid(inp('day','Training date',today,'date',`min="${today}"`)+inp('reason','Reason')),'Request leave',M.id):'')+table('Player|Date|Reason|Status|Review',subset(D.leaves,g).map(x=>[e(player(x.member).name),x.day,e(x.reason),x.status,C&&x.status==='Pending'?form('decide',decision(),'',x.member,x.id):'—'])))
 }


 function statFields(r,stats={}){
 const sport=school(branch(r.branch)).sport.toLowerCase()
 const names=/football|soccer|futsal/.test(sport)?'Goals|Assists|Position|Minutes|Shots on target|Successful passes|Tackles|Saves|Clean sheets':/cricket/.test(sport)?'Runs|Balls|Wickets|Catches|Overs|Minutes':/basket/.test(sport)?'Points|Assists|Rebounds|Steals|Blocks|Minutes':/tennis|badminton/.test(sport)?'Points|Sets|Aces|Winners|Minutes':'Points|Minutes|Distance|Repetitions'
 return grid([...new Set([...names.split('|'),...Object.keys(stats)])].map(k=>opt('stat:'+e(k),e(k),stats[k],k==='Position'?'text':'number',k==='Position'?'maxlength="80"':'min="0" max="999999" step=".01"')).join(''))
 }
 const summary=x=>Object.entries(x).map(([k,v])=>e(k)+' '+e(v)).join(' · ')
 function performance(g){
 const rows=subset(H,g).sort((a,b)=>b.day.localeCompare(a.day))
 const prior=rows.find(x=>x.day===reportDay&&x.member===M?.id)
 return (C?panel('Update player info',rows.filter(x=>x.status==='Pending').map(x=>form('review',`<h3>${e(player(x.member).name)} · ${x.day}</h3><p>${e(x.notes)}</p>`+statFields(player(x.member),x.stats)+opt('reason','Feedback or rejection reason')+decision(),'',x.member,x.id)).join('')||empty('No pending reports.')):
 M?.status==='Active'?panel('Training report',inp('date','Training day',reportDay,'date',`min="${M.joined}" max="${today}" data-update="reportDay"`)+
 (prior&&prior.status!=='Rejected'?tag(prior.status):!eligible(M,reportDay)||reportDay>today||reportDay===today&&slot(assignment(M,reportDay)).ends>D.now?empty('Submit after the session ends on a training day.'):form('report',statFields(M,prior?.stats)+opt('notes','Player notes',prior?.notes,'textarea'),'Submit for review',M.id))):'')+
 panel('Performance history',btn('exportStats','Export performance')+table('Player|Date|Statistics|Notes|Status|Feedback|',rows.map(x=>[e(player(x.member).name),x.day,summary(x.stats),e(x.notes),tag(x.status),e(x.feedback),!C&&x.status==='Rejected'&&M?.id===x.member?btn('retry','Correct',x.day):''])))
 }
 function bars(title,entries){
 let max=Math.max(1,...entries.map(x=>x[1]))
 return panel(title,entries.length?entries.map(([key,n])=>`<details><summary>${e(key)} <progress max="${max}" value="${n}"></progress> ${n}</summary>${e(title)} · ${e(key)} · ${n}</details>`).join(''):empty('No recorded sessions in this range.'))
 }
 function analytics(g){
 const selRange=['All time','This week','This month','Specific month','Quarterly','Half-yearly','Yearly','Custom']
 const first=today.slice(0,8)+'01',start=({'This week':plus(today,-((day(today).getUTCDay()+6)%7)),'This month':first,Quarterly:month(first,-2),'Half-yearly':month(first,-5),Yearly:month(first,-11)})[range]||from
 const inside=x=>(!start||x.day>=start)&&(!to||x.day<=to)
 const a=subset(A,g).filter(inside),reports=subset(H,g).filter(x=>x.status==='Approved'&&inside(x)),stats=reports.map(x=>x.stats)
 const months=[...new Set([...reports,...a].map(x=>x.day.slice(0,7)))].sort()
 const metric=k=>months.map(m=>[m,sum(reports.filter(x=>x.day.startsWith(m)).map(x=>x.stats),k)])
 const positions=[...new Set(stats.map(x=>x.Position).filter(Boolean))]
 let total=0
 for(const r of g.filter(x=>x.due)){
 const end=[today,to,r.closed&&plus(r.closed,-1)].filter(Boolean).sort()[0]
 for(let d=start&&start>r.joined?start:r.joined;d<=end;d=plus(d,1))if(!holiday(r.branch,d))total++
 }
 return panel('Training analytics',form('range',grid(sel('range','Date range',selRange.map(x=>[x,x]),range,'data-update="range"')+(range==='Specific month'?inp('month','Month',(from||today).slice(0,7),'month'):range==='Custom'?inp('from','From',from,'date')+inp('to','To',to,'date'):'')),['Custom','Specific month'].includes(range)?'Apply dates':'')+tiles({Attendance:percent(a),'Training sessions':total,Unmarked:Math.max(0,total-a.length),'Approved reports':stats.length,...Object.fromEntries([...new Set(['Goals','Assists',...stats.flatMap(Object.keys)])].filter(k=>k!=='Position').map(k=>[k,Math.round(sum(stats,k)*100)/100]))}))+
 `<div class="acards">${bars('Monthly reports',months.map(m=>[m,reports.filter(x=>x.day.startsWith(m)).length]))}${bars('Attendance %',months.map(m=>[m,parseInt(percent(a.filter(x=>x.day.startsWith(m))))||0]))}${bars('Goals',metric('Goals'))}${bars('Assists',metric('Assists'))}${bars('Positions',positions.map(k=>[k,stats.filter(x=>x.Position===k).length]))}${bars('Training consistency · sessions attended',months.map(m=>[m,a.filter(x=>x.day.startsWith(m)&&x.mark==='Present').length]))}</div>`
 }
 function calendar(g){
 const first=cal+'-01',stop=next(first),marks=subset(A,g),pays=subset(P,g).filter(x=>x.status==='Approved')
 const color=d=>D.holidays.some(x=>x.branch===bid&&x.day===d)?'Special':holiday(bid,d)?'Off':C?marks.some(x=>x.day===d)?'Present':d>today?'Upcoming':'':!g[0]||!eligible(g[0],d)?'':marks.find(x=>x.day===d)?.mark||(d>today?'Upcoming':'')
 const due=d=>pays.some(x=>x.due===d)?'Due':pays.some(x=>x.ends===d)?'End':''
 let html='<div class="acal">'+week.map(n=>`<small>${n}</small>`).join('')+'<i></i>'.repeat(day(first).getUTCDay())
 for(let d=first;d<stop;d=plus(d,1))html+=`<button type="button" class="${color(d)} ${d===today?'now':''}" data-a="day" data-v="${d}" aria-pressed="${chosen===d}">${+d.slice(8)}<small>${due(d)}</small></button>`
 const off=holiday(bid,chosen),reports=subset(H,g).filter(x=>x.day===chosen)
 return panel('Training calendar',actions(btn('month','‹','-1')+inp('cal','Month',cal,'month','data-update="cal"')+btn('month','›','1'))+html+'</div>'+actions(['Present','Absent','Off','Special','Upcoming'].map(t=>`<small class="${t}">${t==='Special'?'Holiday':C&&t==='Present'?'Recorded':t}</small>`).join('')))+
 panel(date(chosen),`<p>${e(off||due(chosen)||'Training day')}</p>`+
 (C?(off==='Weekly off'?'':off?btn('restore','Restore class day'):form('holiday',opt('reason','Holiday reason'),'Mark holiday')+actions(btn('dateAttendance','Open attendance'))):'')+
 table('Player|Time|Attendance|Report|Statistics',g.filter(r=>eligible(r,chosen)).map(r=>{const x=reports.find(y=>y.member===r.id);return [e(r.name),e(slotName(assignment(r,chosen))),marks.find(y=>y.member===r.id&&y.day===chosen)?.mark||(chosen>today?'Upcoming':'Unmarked'),x?.status,x?summary(x.stats):'—']})))+(!C?leaves(g):'')
 }
 const unread=()=>D.alerts.filter(x=>!x.seen).length
 function inbox(){
 return (C?panel('Announcement',form('post',sel('audience','Send to',[['all','All academy players'],['branch','Current branch'],['slot','Filtered slots'],['selected','Selected players below']])+`<details><summary>Choose players</summary>${active.map(r=>`<label><input type="checkbox" name="target" value="${r.id}"> ${e(r.name)} · ${e(branch(r.branch).name)} · ${e(slotName(r.slot))}</label>`).join('')}</details>`+inp('message','Message','','textarea')+opt('scheduled','Schedule · IST (blank sends now)','','datetime-local'),'Send announcement'))+panel('Sent and scheduled',table('Message|Scheduled IST|Status',D.posts.map(x=>[e(x.message),stamp(x.scheduled),x.delivered?'Sent':'Scheduled']))):'')+
 panel('Notifications · '+unread(),actions(btn('read','Mark all as read'))+(D.alerts.map(x=>`<article>${x.category==='Announcement'?safetyButton('post',x.dedupe):''}${tag(x.category)} <small>${stamp(x.created)} IST</small><p>${x.seen?'':'<b>● </b>'}${e(x.message)}</p>${actions(btn('open','Open',x.id)+(!x.seen?btn('read','Mark as read',x.id):''))}</article>`).join('')||empty('You’re up to date.')))
 }
 function coach(){
 if(!S.length||editing)return editor()
 if(focus){const r=player(focus);return btn('back','← Players')+info(r)+analytics([r])+attendanceHistory([r])+performance([r])+payments([r])}
 const g=group()
 const manage=()=>actions(['Overview','Edit branch','Players','Join requests','Training slots','Fee records'].map(t=>btn('sub',t,t,t===sub)).join('')+btn('new','+ Branch'))+
 (({'Players':()=>roster(g),'Join requests':()=>requests(g),'Training slots':()=>panel('Training slots',table('Batch|Players|Spaces left',slots(bid).map(l=>[e(slotName(l.id)),l.used,l.capacity?l.capacity-l.used:'Unlimited']))+actions(btn('sub','Edit training slots','Edit branch'))),'Fee records':()=>payments(g)})[sub]?.()||'') 
 const header=grid(sel('branch','Branch',B.map(x=>[x.id,x.name]),bid,'data-update="branch"')+sel('slot','Training slot',[['','All slots'],...choices(bid)],lid,'data-update="slot"'))
 return header+[()=>manage()+(sub==='Overview'?overview(g):''),attendance,inbox,()=>performance(g),()=>calendar(g),()=>payments(g)][tab]()
 }
 function student(){
 const g=group(),r=g[0]
 if(selection)return joinBox()
 if(tab===3)return inbox()
 if(tab===1)return (M&&['Accepted','Active'].includes(M.status)?payment(M):'')+payments(R)
 if(tab===2)return performance(R)
 if(tab===4)return r?calendar(g):empty('Join an academy to view the training calendar.')
 if(tab===5)return (M?panel('My academy',about(branch(M.branch))):'')+panel('Membership history',table('Academy|Joined|Status|History',R.map(x=>[e(school(branch(x.branch)).name),x.joined,tag(x.status),x.due?btn('history','Records',x.id):''])))+(r?.due?info(r)+analytics([r])+attendanceHistory(g):'')+leaves(R)
 if(!M)return explore()
 return memberHome(g)+explore()
 }
 function memberHome(g){
 const b=branch(M.branch)
 if(M.status==='Accepted')return payment(M)
 if(M.status!=='Active')return panel('Waiting for Coach Approval',about(b)+`<p>${e(slotName(M.slot))} · ${M.joined}</p>`+(M.proposed?actions(btn('confirm','Confirm '+e(slotName(M.proposed)),M.id,true)):'')+actions(btn('cancel','Cancel request',M.id)))
 return panel(e(school(b).name),tiles({Branch:b.name,Session:slotName(M.slot),Joined:M.joined,'Valid through':plus(M.due,-1),Renewal:M.due,'Fee status':payStatus(M)})+actions(btn('card','Membership card',M.id)+btn('tab','View fees',1,true)))+analytics(g)+attendanceHistory(g)
 }


 function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 function exportRows(type){
 const g=focus?[player(focus)]:C?group():type==='exportStats'?R:group()
 const rows=type==='exportStats'?[['Player','Date','Status','Stats','Feedback'],...subset(H,g).map(x=>[player(x.member).name,x.day,x.status,Object.entries(x.stats).map(([k,v])=>`${k}: ${v}`).join(', '),x.feedback])]:type==='revenue'?[['Player','Reference','Amount INR','Approved IST'],...subset(P,g).filter(x=>x.status==='Approved'&&revMonth(x)===period).map(x=>[player(x.member).name,x.reference,x.amount,stamp(x.reviewed)])]:[['Date','Player','Slot','Status'],...subset(A,g).map(x=>[x.day,player(x.member).name,slotName(x.slot),x.mark])]
 if(type==='pdf')return printSheet('Attendance',table(rows[0].join('|'),rows.slice(1).map(r=>r.map(e))))
 const xml=`<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="ArenaOS"><Table>${rows.map(r=>`<Row>${r.map(x=>`<Cell><Data ss:Type="${typeof x==='number'?'Number':'String'}">${e(x)}</Data></Cell>`).join('')}</Row>`).join('')}</Table></Worksheet></Workbook>`
 download(new Blob([xml],{type:'application/vnd.ms-excel'}),'ArenaOS-'+(type==='excel'?'attendance':type)+'.xml')
 }
 function printSheet(title,html){
 const section=document.createElement('section');section.id='aprint';section.innerHTML=`<h1>Arena OS by FinviseAI</h1><h2>${e(title)}</h2>${html}`
 document.body.append(section);window.print();section.remove()
 }
 function card(id){
 const r=player(id),b=branch(r.branch),canvas=document.createElement('canvas');canvas.width=1200;canvas.height=690
 const ctx=canvas.getContext('2d');ctx.fillStyle=arenaColor('bg');ctx.fillRect(0,0,1200,690);ctx.strokeStyle=arenaColor('highlight');ctx.lineWidth=3;ctx.strokeRect(20,20,1160,650)
 ctx.drawImage($('.brand img'),66,64,82,82)
 const line=(text,x,y,size,color=arenaColor('text'))=>{ctx.fillStyle=color;ctx.font=`bold ${size}px Segoe UI, sans-serif`;ctx.fillText(text,x,y,1100-x)}
 line('ARENA OS  /  BY FINVISEAI',165,121,36,arenaColor('highlight'));line(school(b).name,70,226,52)
 line(r.name,70,320,70,arenaColor('highlight'));line(b.name+'   /   '+slotName(r.slot),70,398,38)
 line(`${r.status}   ·   Joined ${r.joined}   ·   ${r.closed?'Closed '+r.closed:'Valid through '+plus(r.due,-1)}`,70,476,32)
 line('MEMBER   '+r.id,70,555,28);line('ACADEMY   '+b.school,70,609,28)
 canvas.toBlob(blob=>download(blob,'ArenaOS-member.png'))
 }
 const titles=()=>C?['Manage branch','Attendance','Notifications','Update player info','Calendar','Fee management']:['Dashboard','Fees','Update information','Notifications','Calendar','My academy']
 function draw(){
 const symbols=C?['buildings','check2-square','bell','clipboard-data','calendar3','wallet2']:['grid','wallet2','clipboard-data','bell','calendar3','buildings']
 const show=D.role&&(!C||S.length)
 main.innerHTML=`<div class="ahead"><div><div class="tag">Academy management ${D.role?' / '+e(D.role):''}</div><h1>${!D.role?'Choose your role':C&&S.length?e(S[0].name):C?'Coach setup':titles()[tab]}</h1></div>${show?btn('refresh',icon('arrow-clockwise')+' Refresh'):''}</div>`+
 (!D.role?panel('How will you use Academy?',`<p>This role stays with your Arena OS profile. Choose once to continue.</p><div class="acards">${btn('role',icon('person')+' Player','Player',true)}${btn('role',icon('mortarboard')+' Coach / Academy Owner','Coach')}</div>`):C?coach():student())+
 (show?`<div class="dash-tabs adock" aria-label="Academy navigation">${titles().map((t,i)=>`<button type="button" data-a="tab" data-v="${i}" aria-selected="${tab===i}">${icon(symbols[i])}${t}${t==='Notifications'?`<span class="abadge" ${unread()?'':'hidden'}>${unread()}</span>`:''}</button>`).join('')}</div>`:'')
 hydrate().catch(x=>notice(x.message))
 }
 const reset=()=>{focus=editing=selection=detail='';sub='Overview';from=to='';range='All time'}
 async function act(op,p){
 const prev=M?.status
 set(await call(op,p))
 if(op==='save'||op==='remove'||op==='cancel')reset()
 if(!C&&M?.status==='Accepted'&&prev!=='Accepted')tab=1
 if(!C&&op==='join'){selection='';tab=0}
 draw();if(op!=='read')notice('Saved successfully.')
 }
 async function task(fn){
 if(busy)return
 busy=true;main.setAttribute('aria-busy','true')
 try{await fn()}catch(err){notice(err.message||'Unable to save. Please retry.')}finally{busy=false;main.removeAttribute('aria-busy')}
 }
 main.onclick=event=>{
 const button=event.target.closest('[data-a]');if(!button)return
 const {a,v}=button.dataset
 task(async()=>{
 if(['role','cancel','reject','remove','restore','discard','confirm','accept'].includes(a)&&!confirm(({role:`Save ${v} permanently as your academy role?`,cancel:'Cancel this application?',remove:'End this membership? History will be retained.',reject:'Reject this application?',restore:'Restore this training day?',discard:'Remove this item from the form?',confirm:'Accept the new time and continue to fees?',accept:'Approve this application and request payment?'})[a]))return
 if(a==='role')return act(a,{role:v})
 if(a==='discard'){button.parentElement.remove();return}
 if(a==='addBranch')return $('#branches').insertAdjacentHTML('beforeend',branchEditor())
 if(a==='addSlot')return button.closest('.ab').querySelector('.slotList').insertAdjacentHTML('beforeend',slotEditor())
 if(a==='all'){all(`input[value="${v}"]`).forEach(x=>x.checked=true);return}
 if(['accept','confirm','cancel','reject','remove'].includes(a))return act(a,{member:v})
 if(a==='restore')return act('holiday',{branch:bid,day:chosen,mode:'restore'})
 if(a==='download'){const {data,error}=await client.download(v);if(error)throw error;return download(data,'ArenaOS-'+v.split('/')[1]+'.webp')}
 if(a==='card')return card(v)
 if(['excel','pdf','exportStats','revenue'].includes(a))return exportRows(a)
 if(a==='receipt'){
 const x=find(P,v),r=player(x.member),b=branch(r.branch)
 return printSheet('Payment receipt · '+money(x.amount),table('Record|Details',Object.entries({Receipt:x.id,Academy:school(b).name,Branch:b.name,Member:r.name,ID:r.id,Plan:plans[x.months],Amount:money(x.amount),Reference:x.reference,Paid:x.paid,'Approved IST':stamp(x.reviewed),Start:x.starts,Through:x.ends,Renewal:x.due}).map(row=>row.map(e))))
 }
 if(a==='read'||a==='open'){
 if(a==='open'){
 const cat=D.alerts.find(x=>x.id==v).category
 reset();tab=(C?{Fees:5,Leave:1,Performance:3,Join:0}:{Fees:1,Performance:2,Calendar:4,Leave:4,Attendance:4})[cat]||0
 if(C&&cat==='Join')sub='Join requests'
 }
 return act('read',v?{alert:v}:{})
 }
 if(a==='tab'||a==='refresh'){
 set(await call('state'))
 if(a==='tab'){reset();tab=+v}
 }
 if(a==='new')editing='new'
 if(a==='back')reset()
 if(a==='sub'){if(v==='Edit branch')editing='edit';else sub=v}
 if(a==='profile')focus=v
 if(a==='clearFilters'){const f=main.querySelector('[data-op=search]');f.reset();all('[data-card]').forEach(el=>el.hidden=false);$('#none').hidden=true;$('#resultCount').textContent=B.length+' branches';f.closest('details').open=false;return}
 if(a==='details'){detail=detail===v?'':v;const card=button.closest('[data-card]');if(card){card.innerHTML=about(branch(v))+(!M?actions(btn('joinBox','Join academy',v,true)):'');hydrate();return}}
 if(a==='joinBox')selection=v
 if(a==='plan')plan=+v
 if(a==='retry')reportDay=v
 if(a==='history'){history=v;bid=player(v).branch}
 if(a==='day')chosen=v
 if(a==='month'){cal=month(cal+'-01',+v).slice(0,7);chosen=cal+'-01'}
 if(a==='dateAttendance'){at=chosen;tab=1}
 draw()
 if(['tab','joinBox','profile','back','sub','new','retry'].includes(a))window.scrollTo(0,0)
 })
 }


 main.onchange=event=>{
 const t=event.target,k=t.dataset.update
 if(t.type==='file'){
 const root=t.closest('.au').querySelector('.aa')
 for(const file of t.files){
 if(file.size>26214400||!(file.type.startsWith('image/')||/\.(jpe?g|jfif|png|gif|heic|heif|bmp|ico|avif|webp|tiff?|svg)$/i.test(file.name)||t.multiple&&/^video\/(mp4|webm)$/.test(file.type))){notice('Select a supported file up to 25 MB.');continue}
 if(!t.multiple)root.replaceChildren()
 const el=document.createElement('div');el.dataset.path='';el.file=file
 el.innerHTML=(file.type.startsWith('video')?'<video controls class="amedia"></video>':'<img alt="Preview" class="amedia">')+btn('discard','Remove')
 el.firstChild.onerror=()=>{el.firstChild.replaceWith(document.createTextNode(file.name+' · Preview unavailable on this device'))};el.firstChild.src=URL.createObjectURL(file);root.append(el)
 }
 t.value='';return
 }
 if(!k||!t.value&&k!=='slot')return
 if(k==='join')selection=t.value
 if(k==='branch'){bid=t.value;lid=''}
 if(k==='slot')lid=t.value
 if(k==='at')at=t.value
 if(k==='reportDay')reportDay=t.value
 if(k==='cal'){cal=t.value;chosen=cal+'-01'}
 if(k==='period')period=t.value
 if(k==='range'){range=t.value;from=to=''}
 draw()
 }
 main.onsubmit=event=>{
 event.preventDefault()
 const f=event.target,{op,member,id}=f.dataset,q=read(f),status=event.submitter?.value
 task(async()=>{
 if(op==='search'){
 let visible=0
 for(const el of all('[data-card]')){
 const b=branch(el.dataset.card),s=school(b)
 el.hidden=![s.name,s.sport,b.city,b.state,b.name+' '+b.address+' '+b.pin].every((x,i)=>x.toLowerCase().includes(q['s'+i].trim().toLowerCase()))||!!q.s5&&fee(b.id,1)>+q.s5||!!q.s6&&!slots(b.id).some(l=>l.starts.slice(0,5)<=q.s6&&l.ends.slice(0,5)>=q.s6)
 if(!el.hidden)visible++
 }
 $('#none').hidden=!!visible||!B.length;$('#resultCount').textContent=visible+' of '+B.length+' branches';f.closest('details').open=false;return
 }
 if(op==='filter'){$('#players').innerHTML=playerTable(group(),q);return}
 if(op==='range'){from=q.month?q.month+'-01':q.from;to=q.month?plus(next(from),-1):q.to;if(from>to)throw Error('End date must follow start.');return draw()}
 if(op==='save'){
 const button=f.querySelector('[type=submit]'),label=button.textContent
 try{button.textContent='Preparing uploads…';const payload=await save(f);button.textContent='Saving academy…';await act(op,payload);window.scrollTo(0,0)}
 catch(err){if(/^(load failed|failed to fetch|networkerror)/i.test(err.message))throw Error('Connection interrupted. Check My Academy before retrying. Your form is still here.');throw err}
 finally{button.textContent=label}
 return
 }
 if(op==='mark'){const marks=Object.entries(q).map(([member,mark])=>({member,mark}));if(!marks.length)throw Error('Mark attendance first.');return act(op,{branch:bid,day:at,marks})}
 if(op==='holiday')return act(op,{branch:bid,day:chosen,...q})
 if(op==='post'){
 const targets=q.audience==='selected'?new FormData(f).getAll('target'):active.filter(x=>q.audience==='all'||x.branch===bid&&(q.audience==='branch'||!lid||x.slot===lid)).map(x=>x.id)
 return act(op,{targets,message:q.message,scheduled:q.scheduled?q.scheduled+':00+05:30':''})
 }
 if(op==='pay'){
 const [proof]=await paths(f,'proof');if(!proof)throw Error('Upload the payment screenshot.')
 return act(op,{...q,proof,member,months:plan,amount:fee(M.branch,plan),starts:M.due||M.joined,qr:branch(M.branch).qr})
 }
 if(op==='report'||op==='review'){
 const stats=Object.fromEntries(Object.entries(q).filter(([k,v])=>k.startsWith('stat:')&&v!=='').map(([k,v])=>[k.slice(5),k==='stat:Position'?v:+v]))
 return act(op,{stats,member,id:id||undefined,status,notes:q.notes,reason:q.reason,day:reportDay})
 }
 if(op==='verify'&&status==='Approved'&&!confirm('Confirm the amount and reference match your bank statement?'))return
 return act(op,{...q,member:member||undefined,id:id||undefined,status})
 })
 }
 main.classList.add('academy')
 main.innerHTML='<div class="askeleton" aria-label="Loading academy"></div>'
 set(await call('state'));draw()
 setInterval(async()=>{
 if(document.hidden||busy||!D.role)return
 try{
 const n=await call('unread'),el=$('.abadge')
 if(el){el.hidden=!n;el.textContent=n}
 if(n!==unread()&&!busy&&!editing&&!selection&&(!C&&M&&['Requested','Proposed'].includes(M.status)&&tab===0||tab===(C?2:3)&&!main.querySelector('form'))){
 const old=M?.status;set(await call('state'));if(old!==M?.status&&M?.status==='Accepted')tab=1;draw()
 }
 }catch{}
 },15000)

}
