const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
const browser=await chromium.launch({channel:'chrome'})
const origin=process.env.BASE_URL||'http://localhost:3089'
try{
for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:800}})
 p.setDefaultTimeout(4500)
 let errors=[],last
 p.on('pageerror',x=>{errors.push(x.message);console.log(x.stack)})
 p.on('dialog',d=>d.accept())
 await p.addInitScript(()=>localStorage.setItem('sb-lwiltnxebivuhyfhkhzs-auth-token',JSON.stringify({access_token:'test',refresh_token:'test',user:{id:'tester'},expires_at:Date.now()/1000+3600})))
 let data={today:'2026-12-26',now:'20:00:00'}
 const full={schools:[{id:'s',sport:'Football',contact:'name',name:'Academy'}],branches:[{id:'b',school:'s',name:'East',phone:'1234567890',address:'Street',city:'Delhi',state:'Delhi',pin:'110001',map:'https://maps.app.goo.gl/test',qr:'img'}],slots:[{id:'l',branch:'b',starts:'06:00:00',ends:'08:00:00',capacity:10,used:1,listed:true}],days:[0,1,2,3,4,5,6].map(dow=>({dow,branch:'b',since:'2026-10-01'})),plans:[1,3,6,12].map(months=>({months,amount:100*months,branch:'b'}))}
 const m={id:'r',name:'Player',branch:'b',joined:'2026-12-01',slot:'l',created:'2026-12-01T00:00Z',status:'Accepted'}
 await p.route('**/api/**',r=>{
 let json={full_name:'Tester',id:'tester',email:'qa@example.invalid'}
 if(r.request().url().includes('/academy/image/'))return r.fulfill({json:{key:'tester/qr/test.webp'}})
 if(r.request().url().endsWith('/academy')){
 last=r.request().postDataJSON()
 if(last.op==='role')data.role=last.p.role
 if(last.op==='save')Object.assign(data,full)
 json=last.op==='unread'?2:data
 }
 return r.fulfill({json})
 })
 await p.route('**/storage/v1/**',r=>r.fulfill({json:r.request().url().includes('sign')?[]:{Key:'test'}}))
 const click=(a,v)=>p.locator('[data-a="'+a+'"]'+(v!==undefined?'[data-v="'+v+'"]':'')).first().click()
 const safe=async()=>{await p.waitForSelector('main:not([aria-busy]) h1');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+await p.title());assert.deepEqual(errors,[])}
 const visit=async()=>{await p.goto(origin+'/academy.html');await safe()}
 await p.goto(origin+'/dashboard.html');await p.click('#academyLink');await safe()
 await click('role','Coach');await p.waitForSelector('.ab');await safe()
 await click('addBranch');await click('addSlot')
 assert.equal(await p.locator('.ab').count(),2);assert.equal(await p.locator('.aslot').count(),3)
 await p.evaluate(()=>{for(const x of document.querySelectorAll('input[required]'))x.value=({pin:'110001',phone:'9876543210',map:'https://maps.app.goo.gl/example'})[x.name]||(x.type==='number'?100:'Test')
 document.querySelectorAll('[name="startsHour"]')[1].value='7'})
 for(const el of await p.locator('[data-kind=qr] input').all())await el.setInputFiles({name:'qr.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')})
 await p.click('[data-op=save] [type=submit]')
 await p.waitForSelector('.adock').catch(async e=>{console.log(await p.locator('#notice').textContent());throw e})
 assert.equal(last.p.branches.length,2);await safe()
 data.role='Player';await visit()
 assert(await p.locator('[data-card]').isVisible());assert(!(await p.locator('[data-op=search]').isVisible()))
 await p.click('.afilters summary');await p.fill('[name=s2]','Pune');await p.click('[data-op=search] [type=submit]')
 assert(await p.locator('#none').isVisible());await p.click('.afilters summary');await click('clearFilters')
 await click('joinBox');await p.waitForSelector('[data-op=join]');await safe()
 data.requests=[m];await visit();await click('plan','3');await safe();assert((await p.textContent('main')).includes('2027-03-01'))
 m.due='2027-01-01';m.plan=1;m.status='Active'
 data.payments=[{member:'r',id:'p',months:1,paid:'2026-12-01',status:'Pending',amount:100,proof:'img'}]
 data.reports=[{member:'r',id:'z',day:'2026-12-25',stats:{Goals:1},status:'Pending'}]
 for(const role of ['Player','Coach']){
 data.role=role;await visit()
 for(let i=0;i<6;i++){await click('tab',i);await p.waitForSelector('[data-v="'+i+'"][aria-selected=true]');await safe()}
 if(role==='Coach'){
 await click('tab',0);await click('sub','Players');await click('profile');await p.waitForSelector('[data-op=remarks]');await safe()
 await click('tab',1);await click('all','Present');await p.click('[data-op=mark] [type=submit]');await safe();assert.equal(last.p.marks[0].mark,'Present')
 }
 }
 console.log(width,'Academy browser flows passed')
 await p.close()
}
}finally{await browser.close()}
})()