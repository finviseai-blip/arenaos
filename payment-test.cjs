const test=require('node:test'), assert=require('node:assert/strict'),crypto=require('node:crypto')
const {install,signed,verify}=require('./backend/src/razorpay')
const express=require('express')
test('exact capture, reference, amount, currency and webhook validation',()=>{
 const row={id:'qa',link_id:'plink_qa',amount:15.25}
 const link={id:'plink_qa',currency:'INR',reference_id:'qa',amount:1525,amount_paid:1525,status:'paid',accept_partial:false,payments:[{status:'captured',amount:1525,payment_id:'pay_qa'}]}
 assert.equal(verify(row,link),'paid')
 for(const change of [{reference_id:'x'},{amount_paid:10},{amount:1},{id:'plink_x'},{currency:'USD'},{payments:[]},{accept_partial:true}])assert.throws(()=>verify(row,{...link,...change}))
 const key=crypto.randomUUID(),sig=crypto.createHmac('sha256',key).update('test').digest('hex')
 assert(signed(Buffer.from('test'),sig,key))
 assert(!signed(Buffer.from('other'),sig,key))
})
test('Razorpay link reuse, cancellation, retry, capture and settlement',async t=>{
 const http=global.fetch
 const l={id:crypto.randomUUID(),recipient:crypto.randomUUID(),version:1,status:'Pending',fee:400,batch:{deadline:'2035-01-01'}}
 let payment,link,attempts=0,settlements=0
 const db={from(table){
  const q={select:()=>q,eq:()=>q,neq:()=>q,insert:r=>{payment={...r,id:crypto.randomUUID(),state:'creating'};return q},
   update:r=>{Object.assign(payment,r);return q},single:()=>({data:payment}),maybeSingle:()=>({data:table==='selection_letters'?l:payment?.state==='closed'?null:payment})}
  return q
 },rpc(name,d){assert.equal(name,'settle_selection');assert.equal(d.provider_id,link.id);settlements++;payment.state='paid';return {data:null}}}
 const app=express(),api=express.Router()
 api.use(express.json(),(req,res,next)=>{req.uid=l.recipient;req.db=db;next()})
 install(app,api,{},x=>x.data,'https://example.org',db)
 app.use('/api',api)
 app.use((e,q,s,n)=>s.status(e.http||400).json({error:e.message}))
 const server=app.listen(0,'127.0.0.1')
 await new Promise(done=>server.once('listening',done))
 t.after(()=>{global.fetch=http;server.close()})
 global.fetch=async(url,opts)=>{
  assert(url.startsWith('https://api.razorpay.com/v1/payment_links'))
  if(opts.body){
   attempts++
   const data=JSON.parse(opts.body)
   assert.equal(data.amount,40000)
   link={...data,id:'plink_qa'+attempts,amount_paid:0,status:'created',short_url:'https://rzp.io/i/qa'}
  }
  if(url.endsWith('/cancel'))link.status='cancelled'
  return Response.json(link)
 }
 const call=async action=>(await http('http://127.0.0.1:'+server.address().port+'/api/fees/'+l.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expected:1,action})})).json()
 assert((await call('start')).error)
 l.status='Accepted'
 l.fee=0
 assert((await call('start')).error)
 l.fee=400
 assert.match((await call('start')).qr,/^data:image\/png/)
 assert.equal((await call('start')).state,'active')
 assert.equal(attempts,1)
 assert.equal((await call('cancel')).state,'closed')
 assert.equal((await call('start')).state,'active')
 assert.equal(attempts,2)
 link.status='paid';link.amount_paid=40000;link.payments=[{status:'failed',amount:40000,payment_id:'pay_test'}]
 assert((await call('check')).error)
 assert.equal(settlements,0)
 link.payments[0].status='captured'
 assert.equal((await call('check')).state,'paid')
 assert.equal((await call('check')).state,'paid')
 assert.equal(settlements,1)
})
