const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.env.BASE_URL||'http://localhost:3000',users=Array.from({length:3},()=>({email:'direct-qa-'+crypto.randomUUID()+'@example.com',pw:crypto.randomUUID()}))
async function run(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const conf=require('./config')
 for(const u of users){
 const r=await fetch(conf.url+'/functions/v1/arena-signup',{method:'POST',headers:{apikey:conf.key,Authorization:'Bearer '+conf.key,'Content-Type':'application/json'},body:JSON.stringify({email:u.email,password:u.pw,full_name:'Direct QA'})})
 assert.equal(r.status,201)
 }
 const pages=[]
 for(const [i,u] of users.entries()){
 const p=await browser.newPage({viewport:i?{width:390,height:844}:{width:1440,height:900}})
 pages.push(p)
 p.setDefaultTimeout(35000)
 p.on('pageerror',e=>console.error(e.message))
 p.on('response',async r=>{if(r.status()>=400&&r.url().includes('/api/'))console.log(r.status(),await r.text().catch(()=>''))})
 await p.goto(base+'/dashboard.html')
 await p.waitForURL('**/login.html')
 await fill(p,{email:u.email,password:u.pw})
 await p.locator('form .gold').click()
 await p.waitForSelector('.tile')
 await p.reload()
 await p.waitForSelector('.tile')
 assert.equal(await p.locator('.tile').count(),4)
 await size(p)
 }
 console.log('Sign in, session, protected routes, four cards passed')
 const [h,c,member]=pages
 await h.locator('a[href="host-tournament.html"]').click()
 const name='Arena QA '+Date.now(),time=d=>new Date(Date.now()+86400000*d).toISOString().slice(0,16)
 await fill(h,{tournament_name:name,sport:'Football',location:'Mumbai',maps_link:'https://www.google.com/maps',description:'Test tournament',start_date:time(4).slice(0,10),end_date:time(5).slice(0,10),registration_start:time(-2),registration_deadline:time(2),min_players:'2',players_per_team:'3',maximum_teams:'2'})
 await h.locator('[name=poster]').setInputFiles({name:'poster.png',mimeType:'image/png',buffer:await h.screenshot()})
 await h.locator('[value=draft]').click()
 await h.waitForSelector('#publish')
 const path='/tournaments/'+new URL(h.url()).searchParams.get('id')
 const call=(page,suffix='',method='GET',body)=>page.evaluate(async({suffix,method,body})=>{
 const token=(await db.auth.getSession()).data.session.access_token
 const r=await fetch('/api'+suffix,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 return {status:r.status,data:await r.json()}
 },{suffix:path+suffix,method,body})
 assert.equal((await call(c)).status,404)
 await h.locator('#publish').click()
 await h.getByText('Unpublish',{exact:true}).waitFor()
 const players=users.slice(1).map((u,i)=>({full_name:i?'Test Member':'Test Captain',email:u.email,phone:'1234567890',dob:'2001-02-03'}))
 assert.equal((await call(c,'/register','POST',{team_name:'QA United',players})).status,201)
 const team=(await call(h,'/registrations')).data[0]
 const cap=team.team_players.find(p=>p.is_captain),other=team.team_players.find(p=>!p.is_captain)
 assert.equal((await call(member,'/cards')).data.length,0)
 await member.goto(base+'/registered-tournaments.html?view=mine')
 await member.fill('[name=code]',other.player_id)
 await member.click('#linkPlayer button')
 await member.waitForSelector('#cards canvas')
 assert.equal(await member.locator('#cards canvas').count(),1)
 console.log('Card linking passed')
 const version_at=(await call(h)).data.updated_at
 assert.equal((await call(c,'/players/'+cap.id,'DELETE',{version_at,successor:other.id})).status,403)
 assert.equal((await call(h,'/players/'+cap.id,'DELETE',{version_at})).status,409)
 await h.reload()
 await h.locator('summary').filter({hasText:'QA United'}).click()
 await h.locator('[data-member="'+cap.id+'"]').click()
 await h.selectOption('dialog select',other.id)
 await h.click('dialog .btn-danger')
 await h.getByText(/QA United · Incomplete/).waitFor()
 assert.equal((await call(c,'/cards')).data.length,0)
 assert.equal((await call(member,'/cards')).data[0].is_captain,true)
 await h.locator('summary').click()
 await h.locator('[data-member="'+other.id+'"]').click()
 await h.click('dialog .btn-danger')
 await h.getByText('Registered teams (0)').waitFor()
 assert.equal((await call(h)).data.registered,0)
 assert.equal((await call(member,'/cards')).data.length,0)
 console.log('Removal, role checks, successor, ID revocation and slot release passed')
 await h.locator('#remove').click()
 await h.locator('dialog input').fill('wrong')
 assert(await h.locator('dialog .btn-danger').isDisabled())
 await h.locator('dialog input').fill(name)
 await h.locator('dialog .btn-danger').click()
 await h.waitForURL('**/my-tournaments.html')
 assert.equal((await call(h)).status,404)
 assert.equal(await h.evaluate(async eventId=>(await db.rpc('player_cards',{event_id:eventId})).data.length,path.split("/").pop()),0)
 console.log('Confirmed published event deletion passed')
 await c.locator('#logout').click()
 await c.waitForURL('**/login.html')
 await c.goto(base+'/dashboard.html')
 await c.waitForURL('**/login.html')
 console.log('Registered listing, host-only management, rosters, unpublish and logout passed')
 }catch(e){for(const context of browser.contexts())for(const p of context.pages())console.log(p.url(),(await p.locator('#notice').allTextContents()));throw e}
 finally{await browser.close()}
}
async function fill(p,values){for(const [k,v] of Object.entries(values))await p.locator('[name='+k+']').fill(v)}
async function size(p){assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
run().catch(e=>{console.error(e);process.exitCode=1})
