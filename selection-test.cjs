const {chromium}=require('playwright'),assert=require('node:assert/strict'),config=require('./config'),sharp=require('sharp')
const base=process.env.BASE_URL||'http://localhost:3068'
const users=JSON.parse(process.env.QA)
async function run(){
 const browser=await chromium.launch({channel:'chrome'})
 const pages=[]
 try{
 for(const [i,u] of users.entries()){
 const page=await (await browser.newContext({viewport:i?{width:390,height:844}:{width:1380,height:930}})).newPage()
 pages.push(page)
 page.setDefaultTimeout(18000)
 page.on('pageerror',e=>console.log('JS',e.message))
 page.on('response',async r=>{if(r.status()>=400&&r.url().includes('/api/'))console.log(r.status(),(await r.text().catch(()=>'' )).slice(0,130))})
 await page.goto(base+'/login.html')
 await page.fill('[name=email]',u.email)
 await page.fill('[name=password]',u.pw)
 await page.click('form .gold')
 await page.waitForSelector('.letter-links')
 assert.equal(await page.locator('.letter-links a').count(),2)
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 const [h,a,b]=pages
 await a.click('.letter-links a:first-child')
 assert.equal(await a.locator('summary').count(),0)
 await h.click('.letter-links a:last-child')
 await h.click('a[href*="new=1"]')
 const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10)
 const fill=async data=>{for(const [name,value] of Object.entries(data))await h.fill('[name='+name+']',value)}
 await fill({federation:'Western Football Federation',phone:'+91 9876543210',address:'28 Sports Avenue, Mumbai, India',reference:'TEST/'+Date.now(),tournament:'Intercity Football Cup',team:'Western United',deadline:day(3)})
 const logo=await sharp('frontend/assets/mark.svg').resize(220).png().toBuffer()
 for(const key of ['logo','signature','stamp','payment_qr'])await h.locator('[name='+key+']').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:logo})
 await h.click('form button.gold')
 await h.waitForSelector('.paper')
 await h.click('#previous')
 assert.equal(await h.inputValue('[name=team]'),'Western United')
 await h.click('form button.gold')
 await h.click('#next')
 await h.waitForSelector('#found button')
 assert.equal(await h.inputValue('#findMember'),'')
 assert(await h.isVisible('#found'))
 if(process.env.CHECK_DIRECTORY){
  for(const width of [1366,360]){
   await h.setViewportSize({width,height:820})
   assert(await h.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await h.fill('#findMember','')
   await h.waitForSelector('#found button')
   const count=await h.locator('#found button').count()
   if(count===25){
    await h.locator('#found').evaluate(el=>el.scrollTop=el.scrollHeight)
    await h.waitForFunction(()=>document.querySelectorAll('#found button').length>25||document.querySelector('#directoryStatus').textContent.includes('All matching'))
   }
   const ids=await h.locator('#found button').evaluateAll(nodes=>nodes.map(n=>n.dataset.member))
   assert.equal(ids.length,new Set(ids).size)
   const player=idx=>h.locator('#found button').filter({has:h.getByText(users[idx].name,{exact:true})})
   await player(1).click()
   assert(await player(1).isDisabled())
   await h.fill('[aria-label="Fee 1"]','100')
   await player(2).click()
   assert.equal(await h.inputValue('[aria-label="Fee 1"]'),'100')
   await h.click('[data-drop="1"]')
   assert(await player(2).isEnabled())
   await h.click('[data-drop="0"]')
   await h.fill('#findMember','z')
   await h.waitForSelector('#found button')
   assert(await player(1).isVisible())
   console.log('Directory scroll, select, deduplicate, preserve fee, remove and one-letter search passed',width,ids.length)
  }
  await h.setViewportSize({width:1366,height:900})
 }
 for(const [i,u] of users.slice(1).entries()){
 await h.fill('#findMember',u.email)
 await h.waitForSelector('#found button:enabled')
 if(i)await h.click('#found button:enabled')
 else{await h.press('#findMember','ArrowDown');await h.press('#findMember','Enter')}
 assert(await h.isVisible('#found'))
 assert.equal(await h.inputValue('[aria-label="Player '+(i+1)+'"]'),u.name)
 assert.equal(await h.locator('#memberRows input').count(),(i+1)*2)
 await h.fill('[aria-label="Fee '+(i+1)+'"]',i?'500':'1250')
 }
 if(process.env.CHECK_DIRECTORY)return
 await h.click('form button.gold')
 await h.click('[data-review="0"]')
 await h.click('#dismiss')
 assert.equal(await a.evaluate(async()=> (await api('/selection/inbox')).length),0)
 console.log('Dashboard, signature, stamp, previous, search, names, fee and no premature delivery passed')
 await h.click('#finalize')
 await h.waitForSelector('#reloadList')
 const batchId=new URL(h.url()).searchParams.get('id')
 console.log('List finalized',batchId)
 await b.reload()
 await b.waitForSelector('.letter-links .letter-count:not([hidden])')
 assert.equal(await b.innerText('.letter-links .letter-count'),'1')
 await b.click('.letter-links a:first-child')
 await a.reload()
 for(const p of [a,b]){
 await p.waitForSelector('[data-open]')
 assert.equal(await p.locator('[data-open]').count(),1)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 const al=await a.evaluate(async()=> (await api('/selection/inbox'))[0])
 const other=await b.evaluate(async id=>{const {data}=await db.from('selection_letters').select('*').eq('id',id);return data},al.id)
 assert.deepEqual(other,[])
 assert.equal(await b.evaluate(async id=>{try{await api('/selection/hosted/'+id);return true}catch{return false}},batchId),false)
 assert.equal(await b.evaluate(async id=>{try{await api('/selection/answer/'+id,'POST',{decision:'Accepted',expected:1});return true}catch{return false}},al.id),false)
 for(const [i,p] of [a,b].entries()){
 await p.click('tbody tr td:first-child')
 await p.waitForSelector('dialog canvas.paper')
 const downloaded=p.waitForEvent('download')
 await p.click('#downloadLetter')
 const dl=await downloaded
 const meta=await sharp(await dl.path()).metadata()
 assert.equal(meta.width,1440);assert.equal(meta.height,2036)
 if(!i&&process.env.PREVIEW)await sharp(await dl.path()).resize(540).png().toFile(process.env.PREVIEW)
 p.once('dialog',d=>d.accept())
 await p.click(i?'#rejectLetter':'#acceptLetter')
 if(!i){
  await p.click('.accept-form button.gold')
  assert(await p.isVisible('.accept-form'))
  await p.fill('[name=mail]',users[1].email)
  await p.waitForSelector('#hostQR:visible')
  await p.fill('[name=payer]','Alex QA Bank')
  await p.fill('[name=mobile]','919999999444')
  await p.click('.accept-form button.gold')
 }
 await p.waitForSelector(i?'.ls.Rejected':'.ls.Verifying')
 await p.waitForSelector('.letter-count',{state:'hidden'})
 assert.equal(await p.evaluate(async()=> (await api('/selection/count')).count),0)
 }
 assert.equal(await a.evaluate(async id=>{const {error}=await db.rpc('verify_selection',{letter_id:id,expected:1});return !!error},al.id),true)
 await h.reload()
 await h.waitForSelector('td .ls.Verifying')
 await h.click('tr:has(.Verifying) td:first-child')
 assert.match(await h.innerText('.payment-review'),/Alex QA Bank/)
 h.once('dialog',d=>d.accept())
 await h.click('#verifyPayment')
 await h.waitForSelector('td .ls.Accepted')
 await a.reload()
 await a.waitForSelector('td .ls.Accepted')
 assert.equal(await h.evaluate(async id=>{const {error}=await db.rpc('verify_selection',{letter_id:id,expected:1});return !!error},al.id),true)
 console.log('Payment QR, bank name, pending verification, host-only confirmation and replay denial passed')
 await h.waitForSelector('td .ls.Rejected')
 await h.click('tr:has(.Accepted) td:first-child')
 await h.waitForSelector('dialog canvas.paper')
 assert.equal(await h.locator('#removeRecipient').count(),0)
 assert((await h.innerText('#currentContact')).includes('919999999444'))
 assert.equal(await h.evaluate(async id=>{const f=await api('/selection/hosted/'+id);try{await api('/selection/letters/'+f.letters.find(l=>l.status==='Accepted').id,'DELETE',{expected:f.revision,whole:false});return true}catch{return false}},batchId),false)
 assert(await h.isVisible('#deleteList'))
 {
  assert.equal(await a.evaluate(async id=>{try{await api('/selection/letters/'+id,'DELETE',{expected:1,whole:true});return true}catch{return false}},al.id),false)
  await a.click('tbody tr td:first-child')
  await a.waitForSelector('dialog canvas.paper')
  h.once('dialog',d=>d.accept())
  await h.click('#deleteList')
  await h.waitForSelector('dialog',{state:'detached'})
  await h.waitForSelector('#reloadList')
  for(const p of [a,b]){
   await p.waitForSelector('tbody tr',{state:'detached',timeout:35000})
   assert.equal(await p.locator('dialog[open]').count(),0)
   assert.equal(await p.evaluate(async()=> (await api('/selection/inbox')).length),0)
  }
  assert.equal(await h.evaluate(async()=> (await api('/selection/hosted')).length),0)
  console.log('Full deletion including accepted player, open dialog and inbox sync passed')
  return
 }

 }catch(e){for(const p of pages)console.log(p.url(),await p.locator('#notice').allTextContents(),await p.locator('input:invalid').evaluateAll(es=>es.map(el=>el.name)));throw e}
 finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
