const crypto=require('node:crypto')
const QR=require('qrcode')
const {createClient}=require('@supabase/supabase-js')
const {z}=require('zod')
const {rateLimit}=require('express-rate-limit')
const express=require('express')
const env=process.env
const configured=()=>/^rzp_live_[a-zA-Z0-9]+$/.test(env.RAZORPAY_KEY_ID||'')&&!!env.RAZORPAY_KEY_SECRET&&!!env.SUPABASE_SECRET_KEY
const error=(msg,code=503)=>{throw Object.assign(new Error(msg),{http:code})}
const unavailable=()=>error('Razorpay is not activated yet. Your letter is pending. Please check again later.')
const failed=()=>error('Could not verify payment. Check the status again before retrying.')
async function gateway(path='',method='GET',body){
 const auth=Buffer.from(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET).toString('base64')
 const r=await fetch('https://api.razorpay.com/v1/payment_links'+path,{
  method,headers:{Authorization:'Basic '+auth,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(8500)
 })
 if(!r.ok)failed()
 return r.json()
}
const paise=n=>Math.round(Number(n)*100)
const ref=p=>p.id.replaceAll('-','')
function verify(p,link){
 if(!link||link.id!==p.link_id||link.reference_id!==ref(p)||link.accept_partial!==false||
 link.currency!=='INR'||paise(p.amount)!==link.amount)failed()
 if(link.status==='paid'){
  if(link.amount_paid!==link.amount||!link.payments?.some(x=>x.status==='captured'&&x.amount===link.amount&&x.payment_id))failed()
  return 'paid'
 }
 if(link.amount_paid!==0)failed()
 if(['cancelled','expired'].includes(link.status))return 'closed'
 if(link.status!=='created'||!/^https:\/\/(?:rzp\.io|rzp\.io\.in|[\w-]+\.razorpay\.com|razorpay\.com)\//.test(link.short_url))failed()
 return 'active'
}
function signed(raw,header,key){
 if(!key||!/^([a-f0-9]{64})$/i.test(header||''))return false
 return crypto.timingSafeEqual(crypto.createHmac('sha256',key).update(raw).digest(),Buffer.from(header,'hex'))
}
function install(app,api,config,read,origin,client){
 const db=client||(configured()?createClient(config.url,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}}):null)
 const payments=()=>db.from('selection_payments')
 async function reconcile(p,cancel=false,showQR=false){
  if(!p.link_id)error('Checkout is being prepared. Try again shortly.',409)
  const path='/'+encodeURIComponent(p.link_id)
  let link=await gateway(path)
  let state=verify(p,link)
  if(cancel&&state==='active'){
   await gateway(path+'/cancel','POST')
   link=await gateway(path);state=verify(p,link)
  }
  if(state==='paid'){
   read(await db.rpc('settle_selection',{checkout:p.id,provider_id:p.link_id,account:p.merchant,verified_amount:p.amount}))
   return {state}
  }
  if(state==='closed'){
   read(await payments().update({state}).eq('id',p.id).eq('state','active'))
   return {state}
  }
  return {state,url:link.short_url,qr:showQR?await QR.toDataURL(link.short_url,{width:320,margin:4}):undefined}
 }
 // Recheck unsettled links while the service is awake, including after a missed webhook.
 let scanning=false
 async function scan(){
  if(scanning)return
  scanning=true
  try{
   const stale=new Date(Date.now()-120000).toISOString()
   read(await payments().delete().eq('state','creating').lt('created_at',stale))
   const rows=read(await payments().select('*').eq('state','active').order('last_check').limit(20))
   for(const row of rows){
    await payments().update({last_check:new Date().toISOString()}).eq('id',row.id)
    try{await reconcile(row)}catch{console.warn('Razorpay checkout pending verification')}
   }
  }catch{console.warn('Payment status refresh unavailable')}finally{scanning=false}
 }
 if(db&&!client)setInterval(scan,60000).unref()
 app.get('/api/razorpay/status',(q,s)=>s.set('Cache-Control','no-store').json({configured:!!db,webhook:!!env.RAZORPAY_WEBHOOK_SECRET}))
 app.post('/api/razorpay/webhook',rateLimit({windowMs:60000,limit:120}),express.raw({type:'application/json',limit:'128kb'}),async(q,s)=>{
  if(!db)return s.sendStatus(503)
  if(!Buffer.isBuffer(q.body)||!signed(q.body,q.get('X-Razorpay-Signature'),env.RAZORPAY_WEBHOOK_SECRET))return s.sendStatus(401)
  const event=JSON.parse(q.body.toString())
  const id=event.payload?.payment_link?.entity?.id
  if(!id||!['payment_link.paid','payment_link.cancelled','payment_link.expired'].includes(event.event))return s.sendStatus(204)
  const row=read(await payments().select('*').eq('link_id',String(id)).eq('state','active').maybeSingle())
  if(row)await reconcile(row)
  s.sendStatus(204)
 })
 api.post('/selection/payment/:letter',rateLimit({limit:24,windowMs:60000,keyGenerator:q=>q.uid}),async(q,s)=>{
  const id=z.uuid().parse(q.params.letter)
  const {action,expected,mail,mobile}=z.strictObject({action:z.enum(['start','check','resume','cancel']),expected:z.int().positive(),mail:z.email().max(254).optional(),mobile:z.string().regex(/^[+]?[0-9]{7,15}$/).optional()}).parse(q.body)
  const l=read(await q.db.from('selection_letters').select('id,recipient,host_id,version,fee,status,batch:selection_batches(deadline)').eq('id',id).eq('recipient',q.uid).maybeSingle())
  if(!l||l.version!==expected||+l.fee<=0)error('Letter unavailable. Refresh your inbox.',409)
  if(l.status==='Accepted')return s.json({state:'paid'})
  if(l.status!=='Pending')error('This letter has already been answered.',409)
  if(!db){
   if(action==='resume')return s.json({state:'unavailable'})
   unavailable()
  }
  const p=read(await payments().select('*').eq('letter_id',id).neq('state','closed').maybeSingle())
  if(p){
   if(p.state==='creating'&&Date.now()-Date.parse(p.created_at)>120000){
    read(await payments().delete().eq('id',p.id).eq('state','creating'))
    return s.json({state:'closed'})
   }
   return s.json(await reconcile(p,action==='cancel',action==='start'||action==='resume'))
  }
  if(action!=='start')return s.json({state:'none'})
  if(env.RAZORPAY_HOST_IDS&&env.RAZORPAY_HOST_IDS!=='*'&&!env.RAZORPAY_HOST_IDS.split(',').map(x=>x.trim()).includes(l.host_id))error('Payments are not enabled for this host.',403)
  if(+l.fee<1)error('Razorpay requires a fee of at least ₹1. Contact the host.',422)
  if(!mail||!mobile)error('Enter your email and phone number.',422)
  const created=await payments().insert({letter_id:id,version:expected,recipient:q.uid,merchant:env.RAZORPAY_KEY_ID,amount:l.fee,mail,mobile}).select().single()
  if(created.error?.code==='23505')error('Checkout already started. Reopen this letter.',409)
  const order=read(created)
  let link
  try{
   const expire_by=Math.min(Math.floor(Date.parse(l.batch.deadline+'T23:59:59+05:30')/1000),Math.floor(Date.now()/1000)+1800)
   link=await gateway('','POST',{amount:paise(order.amount),currency:'INR',accept_partial:false,
    reference_id:ref(order),description:'Arena OS participation fee',expire_by,
    callback_url:origin+'/selection-letters.html',callback_method:'get',
    notify:{email:false,sms:false},reminder_enable:false})
   if(!/^plink_[a-zA-Z0-9]+$/.test(link.id))failed()
   order.link_id=link.id
   if(verify(order,link)!=='active')failed()
  }catch(e){
   await payments().delete().eq('id',order.id).eq('state','creating')
   error('Razorpay checkout could not start. Your selection is pending. Please retry.')
  }
  read(await payments().update({state:'active',link_id:order.link_id}).eq('id',order.id).eq('state','creating').select('id').single())
  s.json({state:'active',url:link.short_url,qr:await QR.toDataURL(link.short_url,{width:320,margin:4})})
 })
}
module.exports={install,verify,signed,configured,gateway}
