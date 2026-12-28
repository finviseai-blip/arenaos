const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.env.BASE_URL||'http://localhost:3089'
async function run(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const mode of ['deleted','expired','signup','valid','guest','revoked']){
 const p=await browser.newPage({viewport:{width:390,height:844}})
 p.setDefaultTimeout(9000)
 const key='sb-lwiltnxebivuhyfhkhzs-auth-token'
 await p.addInitScript(({mode,key})=>{
 if(mode==='guest'||sessionStorage.seeded)return
 sessionStorage.seeded='yes'
 localStorage.setItem(key,JSON.stringify({access_token:'test',refresh_token:'test',user:{id:'tester'},expires_at:Date.now()/1000+(mode==='expired'?-500:3600)}))
 },{mode,key})
 await p.route('https://*.supabase.co/**',r=>r.fulfill({status:400,json:{error:'invalid_grant',message:'Invalid refresh token'}}))
 await p.route('**/api/**',r=>r.fulfill(['valid','revoked'].includes(mode)&&!r.request().url().endsWith('/count')?{json:{full_name:'Tester',email:'tester@example.org'}}:mode==='valid'?{json:{count:0,payments:0}}:{status:401,json:{error:'Sign in again.'}}))
 await p.goto(base+(mode==='signup'?'/signup.html':'/dashboard.html'),{waitUntil:'commit'})
 if(mode==='valid')await p.locator('#accountToggle').waitFor()
 else{
 await p.waitForURL('**/'+(mode==='guest'?'login':'signup')+'.html')
 await p.locator('form.auth').waitFor()
 assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null)
 assert.equal(await p.locator('#notice:visible,#accountToggle,nav a[href="dashboard.html"]').count(),0)
 }
 console.log(mode,'passed')
 await p.close()
 }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message.slice(0,450));process.exitCode=1})