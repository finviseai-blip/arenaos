const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 for(const width of [320,390,1280]){
 const p=await b.newPage({viewport:{width,height:780}})
 const url=process.env.BASE_URL||'http://localhost:3091'
 p.setDefaultTimeout(6500)
 await p.goto(url+'/signup.html')
 await p.fill('[name=born]','2019-02-03')
 await p.click('dialog .gold')
 await p.waitForSelector('text=You cannot continue',{state:'visible'})
 assert.equal(await p.locator('[name=email]').count(),0)
 await p.reload()
 await p.fill('[name=born]',String(new Date().getFullYear()-15)+'-02-03')
 await p.click('dialog .gold')
 await p.click('dialog button')
 assert.equal(await p.inputValue('[name=account]'),'guardian')
 assert(await p.locator('[name=account] option[value=personal]').isDisabled())
 assert(await p.locator('[name=phone]').isHidden())
 await p.addInitScript(()=>localStorage.setItem('sb-lwiltnxebivuhyfhkhzs-auth-token',JSON.stringify({access_token:'test',refresh_token:'test',user:{id:'tester'},expires_at:Date.now()/1000+3600})))
 await p.route('**/api/**',r=>r.fulfill({json:{safetyAccepted:true,full_name:'Test',id:'tester'}}))
 let calls=[]
 await p.route('**/rest/v1/rpc/family_control',r=>{
 const a=r.request().postDataJSON().action;calls.push(a)
 return r.fulfill({json:a==='unlock'?{error:'Incorrect PIN'}:{managed:true,verified:false,allowed:false}})
 })
 await p.goto(url+'/dashboard.html')
 await p.fill('[name=born]','1980-02-03')
 await p.click('dialog .gold')
 await p.fill('[name=activation]','a'.repeat(24))
 await p.fill('[name=secret]','123456')
 await p.check('dialog [type=checkbox]')
 await p.click('dialog .gold')
 await p.waitForSelector('text=Incorrect PIN')
 assert.deepEqual(calls,['status','unlock'])
 assert.equal(await p.locator('#tab0').count(),0)
 assert(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=innerWidth))
 console.log('Guardian lock passed',width)
 await p.close()
 }
 }finally{await b.close()}
})()
