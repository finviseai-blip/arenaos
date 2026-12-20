const {z}=require('zod')
const {rateLimit}=require('express-rate-limit')
const sharp=require('sharp')
const text=n=>z.string().trim().min(1).max(n)
const phone=z.string().trim().regex(/^[+0-9 ()-]{7,24}$/)
const fixed=z.strictObject({
 federation:text(100),address:text(180),phone,email:z.email().max(160),
 logo:z.string().regex(/^[a-f0-9-]+\/[a-f0-9-]+\.webp$/),reference:text(60),
 issued:z.iso.date(),deadline:z.iso.date(),tournament:text(120),team:text(100)
}).refine(x=>x.deadline>=x.issued,'Deadline cannot precede issue date.')
const member=z.strictObject({recipient:z.uuid(),player:text(100),contact_email:z.union([z.email().max(254),z.literal('')]),mobile:z.union([phone,z.literal('')]),fee:z.number().min(0).max(9999999999.99).multipleOf(0.01)})
const send=z.strictObject({group_id:z.uuid(),expected:z.int().min(0),fixed,members:z.array(member).min(1).max(150)})
const answer=z.strictObject({expected:z.int().positive(),decision:z.enum(['Accepted','Rejected'])})

module.exports=function selections(api,read,fail){
 const rate=limit=>rateLimit({limit,windowMs:60000,keyGenerator:q=>q.uid,message:{error:'Please try again in a minute.'}})
 api.post('/selection/search',rate(60),async(q,s)=>{
  const term=text(254).min(2).parse(q.body.term)
  s.json(read(await q.db.rpc('selection_search',{term})))
 })
 api.put('/selection/contact',async(q,s)=>{
  const contact=z.strictObject({selection_email:z.email().max(254).optional(),phone:z.union([phone,z.literal('')]),share_selection_contact:z.boolean()}).parse(q.body)
  read(await q.db.from('profiles').update(contact).eq('id',q.uid).select('id').single())
  s.json({ok:true})
 })
 api.put('/selection/letters/:letter/contact',rate(30),async(q,s)=>{
  const data=z.strictObject({mail:member.shape.contact_email,mobile_number:member.shape.mobile,expected:z.number().int().positive()}).parse(q.body)
  s.json({version:read(await q.db.rpc('correct_letter_contact',{letter_id:z.uuid().parse(q.params.letter),...data}))})
 })
 api.post('/selection/logo',rate(10),require('express').raw({type:['image/jpeg','image/png','image/webp'],limit:'5mb'}),async(q,s)=>{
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
  const result=await q.db.rpc('send_selection',data)
  if(result.error?.code==='23505')fail(409,'Already sent. Check your hosted letters.')
  s.json({id:read(result)})
 })
 api.get('/selection/count',async(q,s)=>{
  const result=await q.db.from('selection_letters').select('id,selection_batches!inner(deadline)',{count:'exact',head:true}).eq('recipient',q.uid).eq('status','Pending').gte('selection_batches.deadline',new Date(Date.now()+19800000).toISOString().slice(0,10))
  read(result);s.json({count:result.count})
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
 api.post('/selection/answer/:letter',async(q,s)=>{
  const data=answer.parse(q.body)
  s.json({status:read(await q.db.rpc('answer_selection',{letter_id:z.uuid().parse(q.params.letter),...data}))})
 })
}
