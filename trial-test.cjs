const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:850}})
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>console.error(e.message))
 const origin=process.env.BASE_URL||'http://localhost:3089'
 await p.addInitScript(()=>localStorage.setItem('sb-lwiltnxebivuhyfhkhzs-auth-token',JSON.stringify({access_token:'test',refresh_token:'test',user:{id:'tester'},expires_at:Date.now()/1000+3600})))
 await p.route('**/api/**',r=>r.fulfill({json:r.request().url().endsWith('hosted')?[]:{id:'tester',full_name:'Test member',email:'tester@example.org',count:2,payments:1}}))
 let applied=false,published=false
 await p.route('**/rest/v1/**',r=>{
 const req=r.request()
 if(req.method()==='POST'){
 if(req.url().includes('trial_applications'))applied=true
 else published=true
 return r.fulfill({status:201,body:''})
 }
 return r.fulfill({json:[{title:'Cup',team:'United',venue:'Arena',deadline:'2030-10-10',trial_date:'2030-10-11',open:true,id:'123',details:'Open',trial_applications:applied?[{player_id:'tester123',player:'Tester'}]:[]}]})
 })
 await p.goto(origin+'/dashboard.html')
 await p.waitForSelector('#tab0[aria-selected=true]')
 for(const [i,n] of [[1,4],[2,4],[0,2]]){
 await p.click('#tab'+i)
 assert.equal(await p.locator('.dash-items:visible a').count(),n)
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
 }
 await p.click('a[href*="view=apply"]')
 await p.click('[data-apply]')
 await p.getByText('✓ Applied').waitFor()
 assert(applied)
 await p.goto(origin+'/host-selection.html?trial=new')
 for(const [k,v] of Object.entries({title:'Cup',team:'United',venue:'Arena',trial_date:'2030-10-11',deadline:'2030-10-10',details:'Open'}))await p.fill('[name='+k+']',v)
 await p.click('form button.gold')
 await p.click('summary')
 assert(published)
 await p.check('.applicant input')
 await p.click('[data-pick]')
 assert.equal(await p.inputValue('[name=tournament]'),'Cup')
 console.log(width,'dashboard, apply, publish and shortlist passed')
 await p.close()
 }
 }finally{await browser.close()}
})()
