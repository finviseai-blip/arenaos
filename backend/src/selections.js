const {z}=require('zod')
const {rateLimit}=require('express-rate-limit')
const sharp=require('sharp')
const text=n=>z.string().trim().min(1).max(n)
const phone=z.string().trim().regex(/^[+0-9 ()-]{7,24}$/)
const asset=z.string().regex(/^[a-f0-9-]+\/[a-f0-9-]+\.webp$/)
const fixed=z.strictObject({
 federation:text(100),address:text(180),phone,email:z.email().max(160),
 logo:asset,signature:asset,stamp:asset,payment_qr:asset.nullish(),reference:text(60),
 issued:z.iso.date(),deadline:z.iso.date(),tournament:text(120),team:text(100)
}).refine(x=>x.deadline>=x.issued,'Deadline cannot precede issue date.')
const member=z.strictObject({recipient:z.uuid(),player:text(100),fee:z.number().min(0).max(9999999999.99).multipleOf(0.01)})
const send=z.strictObject({group_id:z.uuid(),expected:z.int().min(0),fixed,members:z.array(member).min(1).max(150)})
const answer=z.discriminatedUnion('decision',[
 z.strictObject({expected:z.int().positive(),decision:z.literal('Accepted'),screenshot:z.string().max(180).optional(),payer:text(100).optional(),mail:z.email().max(254),mobile:z.string().regex(/^[+]?[0-9]{7,15}$/)}),
 z.strictObject({expected:z.int().positive(),decision:z.literal('Rejected')})
])

module.exports=function selections(api,read,fail){
 const rate=limit=>rateLimit({limit,windowMs:60000,keyGenerator:q=>q.uid,message:{error:'Please try again in a minute.'}})
 api.post('/selection/search',rate(60),async(q,s)=>{
  const input=z.strictObject({term:z.string().trim().max(254).default(''),after_id:z.uuid().nullable().default(null)}).parse(q.body)
  s.json(read(await q.db.rpc('selection_directory',input)))
 })
 api.delete('/selection/trials/:trial',rate(15),async(q,s)=>{
  const target=z.uuid().parse(q.params.trial)
  const {files,receipts}=read(await q.db.rpc('remove_trial',{target}))
  let cleanupPending=false
  for(const [bucket,paths] of [['selection-logos',files],['payment-proofs',receipts]]){
   for(let i=0;i<paths.length;i+=100){
    const part=paths.slice(i,i+100)
    const {data,error}=await q.db.storage.from(bucket).remove(part)
    if(error||data?.length!==part.length)cleanupPending=true
   }
  }
  if(receipts.length&&(await q.db.rpc('finish_trial_cleanup')).error)cleanupPending=true
  s.json({deleted:true,cleanupPending})
 })
 api.delete('/selection/letters/:letter',rate(30),async(q,s)=>{
  const letter_id=z.uuid().parse(q.params.letter)
  const input=z.strictObject({expected:z.int().positive(),whole:z.boolean()}).parse(q.body)
  const row=read(await q.db.from('selection_letters').select('batch:selection_batches(logo,signature,stamp,payment_qr)').eq('id',letter_id).eq('host_id',q.uid).maybeSingle())
  if(!row)fail(404,'Letter unavailable.')
  const deleted=read(await q.db.rpc('withdraw_selection',{letter_id,...input}))
  if(deleted)await q.db.storage.from('selection-logos').remove(Object.values(row.batch).filter(Boolean))
  s.json({deleted})
 })
 api.post('/selection/logo',rate(40),require('express').raw({type:['image/jpeg','image/png','image/webp'],limit:'5mb'}),async(q,s)=>{
  let bytes
  try{
   if(!Buffer.isBuffer(q.body))throw Error()
   const img=sharp(q.body,{limitInputPixels:24000000})
   if(!['jpeg','png','webp'].includes((await img.metadata()).format))throw Error()
   bytes=await img.rotate().resize({width:650,height:650,fit:'inside',withoutEnlargement:true}).webp({quality:92}).toBuffer()
  }catch{fail(422,'Use a valid PNG, WebP or JPEG logo up to 5 MB.')}
  const key=q.uid+'/'+crypto.randomUUID()+'.webp'
  read(await q.db.storage.from('selection-logos').upload(key,bytes,{contentType:'image/webp'}))
  s.status(201).json({key})
 })
 api.post('/selection/send',rate(12),async(q,s)=>{
  const data=send.parse(q.body)
  if(data.members.some(m=>m.fee>0)&&!data.fixed.payment_qr)fail(422,'Upload a payment QR for paid letters.')
  const result=await q.db.rpc('send_selection',data)
  if(result.error?.code==='23505')fail(409,'Already sent. Check your hosted letters.')
  s.json({id:read(result)})
 })
 api.get('/selection/count',async(q,s)=>{
  const [result,hosted,trials]=await Promise.all([
   q.db.from('selection_letters').select('id,selection_batches!inner(deadline)',{count:'exact',head:true}).eq('recipient',q.uid).eq('status','Pending').gte('selection_batches.deadline',new Date(Date.now()+19800000).toISOString().slice(0,10)),
   q.db.from('selection_letters').select('id',{count:'exact',head:true}).eq('host_id',q.uid).eq('status','Verifying'),
   q.db.from('trial_applications').select('trial_id,trials!inner(host_id)',{head:true,count:'exact'}).eq('trials.host_id',q.uid).eq('status','Verifying')
  ])
  read(result);read(hosted);read(trials)
  s.json({count:result.count,payments:hosted.count,trialReviews:trials.count})
 })
 async function all(query){
  const rows=[]
  for(let i=0;;i+=100){
   const batch=read(await query.range(i,i+99))
   rows.push(...batch)
   if(batch.length<100)return rows
  }
 }
 api.get('/selection/inbox',async(q,s)=>s.json(await all(q.db.from('selection_letters').select('*,batch:selection_batches(*)').eq('recipient',q.uid).order('sent_at',{ascending:false}).order('id'))))
 api.get('/selection/hosted',async(q,s)=>s.json(await all(q.db.from('selection_batches').select('*,letters:selection_letters(*)').eq('host_id',q.uid).order('updated_at',{ascending:false}).order('id'))))
 api.get('/selection/hosted/:batch',async(q,s)=>{
  const row=read(await q.db.from('selection_batches').select('*,letters:selection_letters(*)').eq('host_id',q.uid).eq('id',z.uuid().parse(q.params.batch)).maybeSingle())
  if(!row)fail(404,'Selection list unavailable.')
  s.json(row)
 })
 api.post('/selection/verify/:letter',rate(40),async(q,s)=>{
  const {expected,decision}=z.strictObject({expected:z.int().positive(),decision:z.enum(['accept','reject']).default('accept')}).parse(q.body)
  const letter_id=z.uuid().parse(q.params.letter)
  s.json({status:read(await q.db.rpc(decision==='reject'?'reject_selection_payment':'verify_selection',{letter_id,expected}))})
 })
 api.post('/selection/answer/:letter',async(q,s)=>{
  const data=answer.parse(q.body)
  s.json({status:read(await q.db.rpc('respond_letter',{screenshot:null,payer:null,mail:null,mobile:null,letter_id:z.uuid().parse(q.params.letter),...data}))})
 })
}
