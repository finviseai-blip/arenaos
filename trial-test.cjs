const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
 const pic={name:'qa.png',mimeType:'image/png',buffer:png}
 try{
 for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:850}})
 p.setDefaultTimeout(7000)
 p.on('pageerror',e=>console.error(e.message))
 const origin=process.env.BASE_URL||'http://localhost:3089'
 await p.addInitScript(()=>localStorage.setItem('sb-lwiltnxebivuhyfhkhzs-auth-token',JSON.stringify({access_token:'test',refresh_token:'test',user:{id:'tester'},expires_at:Date.now()/1000+3600})))
 let published,applied,uploads=0,answered=false
 const letter={id:'letter',player:'Student',status:'Pending',fee:40,version:1}
 const events=['2001','2098'].map((y,i)=>({id:'e'+i,sport:['Football','Tennis'][i],location:['Mumbai','Delhi'][i],tournament_name:'Cup '+y,start_date:y+'-01-01',end_date:y+'-01-02',status:'published',registration_start:y+'-01-01',registration_deadline:y+'-01-01'}))
 await p.route('**/api/**',r=>{
 const path=new URL(r.request().url()).pathname
 if(path.endsWith('/answer/letter'))answered=r.request().postDataJSON()
 const json=path.endsWith('/hosted')||path.endsWith('/search')||path.endsWith('/my-rosters')?[]:path.endsWith('/registered-tournaments')?events:path.endsWith('/logo')?{key:'tester/'+(++uploads)+'.webp'}:path.endsWith('/inbox')?[{...letter,batch:published.letter}]:{id:'tester',full_name:'Test member',email:'tester@example.org',count:2,payments:1}
 return r.fulfill({json})
 })
 await p.route('**/storage/v1/**',r=>r.request().method()==='POST'?r.fulfill({json:{Key:'test'}}):r.fulfill({body:png,contentType:'image/png'}))
 await p.route('**/rest/v1/**',r=>{
 const req=r.request()
 if(req.url().includes('my_entries'))return r.fulfill({json:{e0:1,e1:1}})
 if(req.method()==='POST'){
 if(req.url().includes('trial_applications'))applied=req.postDataJSON()
 if(req.url().includes('publish_trial'))published=req.postDataJSON()
 return r.fulfill({status:201,json:'ok'})
 }
 const host=req.url().includes('trial_templates')
 return r.fulfill({json:[{...published.info,open:true,id:'123',trial_templates:{fixed:published.letter,fee:published.price},trial_applications:host||applied?[{player_id:'tester123',player:'Tester',status:host?'Accepted':'Verifying'}]:[]}]})
 })
 await p.goto(origin+'/dashboard.html')
 await p.waitForSelector('#tab0[aria-selected=true]')
 for(const [i,n] of [[1,3],[2,4],[0,2]]){
 await p.click('#tab'+i)
 assert.equal(await p.locator('.dash-items:visible a').count(),n)
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
 }
 await p.goto(origin+'/registered-tournaments.html')
 await p.waitForSelector('#period')
 assert(!await p.isVisible('#linkPlayer'))
 await p.selectOption('#period','Past')
 assert.equal(await p.locator('.tile').count(),1)
 await p.selectOption('#period','Upcoming')
 await p.selectOption('#sport','Tennis')
 await p.selectOption('#location','Delhi')
 assert.equal(await p.locator('.tile').count(),1)
 await p.goto(origin+'/host-selection.html?trial=new')
 for(const [k,v] of Object.entries({title:'Cup',team:'United',venue:'Arena',maps:'https://maps.app.goo.gl/test',trial_date:'2030-10-11',deadline:'2030-10-10',details:'Open',federation:'Sports',reference:'T1',address:'Central',phone:'1234567890',due:'2030-11-01'}))await p.fill('[name='+k+']',v)
 for(const k of ['trial','letter']){
 await p.selectOption('[name='+k+'_type]','paid')
 await p.fill('[name='+k+'_amount]',k==='trial'?'10':'40')
 }
 for(const k of ['trial_qr','letter_qr','logo','signature','stamp'])await p.setInputFiles('[name='+k+']',pic)
 await p.click('form button.gold')
 await p.click('summary')
 assert(published&&published.info.qr!==published.letter.payment_qr)
 await p.check('.applicant input')
 await p.click('[data-pick]')
 await p.waitForSelector('#findMember')
 assert.equal(await p.inputValue('[data-key=fee]'),'40')
 await p.goto(origin+'/host-selection.html')
 await p.click('[data-pick]')
 await p.waitForSelector('#findMember')
 assert.equal(await p.locator('[data-key=fee]').count(),0)
 await p.goto(origin+'/dashboard.html?view=apply')
 await p.click('[data-pay] summary')
 await p.waitForSelector('canvas.pay-code')
 await p.setInputFiles('[name=receipt]',pic)
 await p.click('[data-apply]')
 await p.getByText('Payment verification pending',{exact:true}).first().waitFor()
 assert(applied.proof.includes('/trial/'))
 await p.goto(origin+'/selection-letters.html')
 await p.click('[data-open]')
 await p.click('#acceptLetter')
 await p.setInputFiles('[name=screenshot]',pic)
 for(const [k,v] of Object.entries({mail:'tester@example.org',mobile:'1234567890',payer:'Test'}))await p.fill('[name='+k+']',v)
 p.on('dialog',d=>d.accept())
 await Promise.all([p.waitForResponse('**/api/selection/answer/letter'),p.click('.accept-actions button.gold')])
 assert(answered.screenshot.includes('/letter/'))
 console.log(width,'filters, paid trial, template reuse, search and both screenshots passed')
 await p.close()
 }
 }finally{await browser.close()}
})()
