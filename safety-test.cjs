const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict')
;(async()=>{
const browser=await chromium.launch({channel:'chrome'})
try{
const metrics={}
for(const width of [320,390,1280]){
const p=await browser.newPage({viewport:{width,height:850}})
p.setDefaultTimeout(12000)
let errors=[]
p.on('pageerror',err=>errors.push(err.message))
for(const page of ['dashboard']){
if(page==='dashboard'){
await p.addInitScript(()=>localStorage.setItem('sb-lwiltnxebivuhyfhkhzs-auth-token',JSON.stringify({access_token:'test',refresh_token:'test',user:{id:'tester'},expires_at:Date.now()/1000+3600})))
await p.route('**/api/**',r=>r.fulfill({json:r.request().url().endsWith('/academy')?{role:'Player',today:'2026-12-26'}:{count:2,payments:1,safetyAccepted:false,full_name:'Arjun Sharma',id:'tester',email:'qa@example.invalid'}}))}
await p.route('**/rest/v1/trials**',r=>r.fulfill({json:['City football trials','Regional selection','Athletic trials'].map((title,i)=>({id:String(i+1),host_id:'coach',title,team:'United FC',venue:'Mumbai',details:'',open:true,fee:0,deadline:'2028-06-01',trial_date:'2028-06-04',trial_applications:[]}))}))
await p.route('**/api/*tournaments',r=>r.fulfill({json:[]}))
await p.route('**/rest/v1/rpc/family_control',r=>r.fulfill({json:{managed:false}}))
let ops=[]
await p.route('**/rest/v1/rpc/safety',r=>{
 const x=r.request().postDataJSON();ops.push(x)
 return r.fulfill({json:{message:'Sent for review',reports:[],filters:[],protected:true}})
})
await p.goto((process.env.BASE_URL||'http://localhost:3089')+'/'+page+'.html')
await p.waitForSelector('#accountToggle')

await p.fill('[name=born]','1980-01-01')
await p.click('.arena-safety .gold')
await p.selectOption('[name=account]','minor')
await p.check('.arena-safety input')
await p.click('.arena-safety .gold')
assert.equal(ops.length,0)
await p.selectOption('[name=account]','guardian')
await p.click('.arena-safety .gold')
await p.locator('[data-safety=trial]').first().click()
assert.equal(ops[0].p.account,'guardian')
await p.selectOption('[name=category]','Child safety')
await p.click('.arena-safety .gold')
await p.waitForSelector('text=Sent for review')
assert.equal(ops[1].op,'report')
assert(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=innerWidth))
await p.click('[data-dismiss]')
await p.click('#accountToggle')
await p.click('#safetyCentre')
await p.waitForSelector('text=Protected mode is on',{timeout:3500}).catch(()=>p.waitForSelector('.arena-safety h3'))
await p.click('[data-dismiss]')
for(const i of [1,2,0]){await p.click('#tab'+i);assert(await p.locator('#part'+i).isVisible());assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
assert.deepEqual(errors,[])
console.log('Safety flow passed at',width)
await p.close()
}
}
}finally{await browser.close()}
})()
