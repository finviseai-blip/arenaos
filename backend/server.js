const express=require('express'), helmet=require('helmet'),cors=require('cors'),{rateLimit}=require('express-rate-limit')
const {createClient}=require('@supabase/supabase-js'), sharp=require('sharp'),path=require('path')
const v=require('./src/validate'),config=require('../config'),app=express(),api=express.Router()
const origin=process.env.APP_ORIGIN||process.env.RENDER_EXTERNAL_URL||'http://localhost:3000'
if(process.env.RENDER)app.set('trust proxy',1)
app.use(helmet({contentSecurityPolicy:{directives:{'connect-src':["'self'",config.url],'media-src':["'self'","blob:",config.url],'img-src':["'self'",'data:','blob:',config.url,'https://*.googleusercontent.com'],'upgrade-insecure-requests':origin.startsWith('https')?[]:null}}}))
app.get('/health',(q,s)=>s.json({ok:true}))
app.get('/config.js',(q,s)=>s.type('js').send('window.arena='+JSON.stringify(config)))
const assets=path.resolve(__dirname,'../node_modules')
for(const [url,folder] of Object.entries({bootstrap:'bootstrap/dist',icons:'bootstrap-icons/font',sdk:'@supabase/supabase-js/dist/umd'}))
 app.use('/'+url,express.static(path.join(assets,folder)))
app.use(express.static(path.resolve(__dirname,'../frontend')))
app.use('/api',api)
function fail(status,message){throw Object.assign(new Error(message),{http:status})}
function read({data,error}){
 if(error){
  if(error.code==='23505')fail(409,'This team name or player email is already registered in this tournament.')
  if(error.code==='P0001')fail(409,error.message)
  if(error.code==='42501')fail(403,'Access denied.')
  if(error.code==='23514')fail(422,'Check the dates, roster and capacity.')
  console.error('Supabase',error.code||error.status);fail(502,'Database or storage request failed.')
 }
 return data
}
api.use(cors({origin}),rateLimit({limit:150,windowMs:60000,standardHeaders:true,legacyHeaders:false,message:{error:'Please wait a minute.'}}))
api.use(async(q,s,next)=>{
 s.set('Cache-Control','no-store')
 if(q.headers.origin && q.headers.origin!==origin)fail(403,'Invalid origin.')
 const token=q.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
 if(!token)fail(401,'Please sign in.')
 q.db=createClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:'Bearer '+token}}})
 const {data:{user},error}=await q.db.auth.getUser(token)
 if(error&&(error.status>=500||error.status===429||error.name==='AuthRetryableFetchError'))fail(503,'Sign-in service temporarily unavailable. Please retry.')
 if(error||!user)fail(401,'Sign in again.')
 q.uid=user.id;q.bucket=q.db.storage.from('posters');next()
})
api.use(express.json({limit:'128kb'}))
const academyImage=require('./src/academy-image')
api.post('/academy/image/:kind',express.raw({type:()=>true,limit:'25mb'}),async(q,s)=>{
 const {kind}=q.params
 if(!['public','proof','qr'].includes(kind))fail(400,'Invalid image purpose.')
 let bytes
 try{bytes=await academyImage(q.body,kind)}
 catch{fail(422,'Cannot decode this image. Choose a smaller photo or export it as JPEG or PNG.')}
 const key=q.uid+'/'+kind+'/'+crypto.randomUUID()+'.webp'
 const {error}=await q.db.storage.from('academy-assets').upload(key,bytes,{contentType:'image/webp'})
 if(error){
  console.error('Academy image storage',error.statusCode||error.name)
  fail(502,'Could not store the image. Your form is still here. Please try saving again.')
 }
 s.status(201).json({key})
})
api.post('/academy',async(q,s)=>{
 const {op,p={}}=q.body||{}
 if(typeof op!=='string'||!p||typeof p!=='object'||Array.isArray(p))fail(400,'Invalid academy request.')
 const {data,error}=await q.db.rpc('academy_action',{op,p})
 if(error){
  if(error.code==='23505')fail(409,({pay:'Payment already pending or reference already used.',save:'Use a unique branch name and distinct slot times.',join:'You already have an enrollment or pending request.'})[op]||'This record already exists.')
  if(error.code==='P0002')fail(409,'Record unavailable. Refresh and check the selection.')
  if(error.code==='23514'||error.code==='23502'||error.code?.startsWith('22'))fail(422,'Check required values, dates, times, map link, phone and PIN.')
  read({error})
 }
 s.json(data)
})
require('./src/selections')(api,read,fail)
api.get('/profile',async(q,s)=>{
 const [profile,state]=await Promise.all([q.db.from('profiles').select('*').eq('id',q.uid).single(),q.db.rpc('safety',{op:'consent',p:{}})])
 s.json({...read(profile),safetyAccepted:read(state).accepted})
})
api.post('/poster',rateLimit({windowMs:60000,limit:10}),express.raw({type:['image/jpeg','image/png','image/webp'],limit:'5mb'}),async(q,s)=>{
 let bytes
 try{
  if(!Buffer.isBuffer(q.body))throw Error()
  const img=sharp(q.body,{limitInputPixels:24000000})
  if(!['jpeg','png','webp'].includes((await img.metadata()).format))throw Error()
  bytes=await img.rotate().resize({width:1800,height:1800,fit:'inside',withoutEnlargement:true}).webp({quality:85}).toBuffer()
 }catch{fail(422,'Use a valid JPEG, PNG or WebP up to 24 megapixels.')}
 const key=q.uid+'/'+crypto.randomUUID()+'.webp'
 read(await q.bucket.upload(key,bytes,{contentType:'image/webp'}));s.status(201).json({key})
})
async function posters(q,rows){
 if(rows.length){
 const urls=read(await q.bucket.createSignedUrls(rows.map(t=>t.poster_url),3600))
 rows.forEach((t,i)=>t.image=urls[i]?.signedUrl)
 }
 return rows
}
api.get(['/tournaments','/registered-tournaments','/my-tournaments'],async(q,s)=>{
 const rows=[]
 for(let i=0;;i+=100){
 let query=q.db.from('tournaments').select('*').order('start_date').order('id').range(i,i+99)
 query=q.path==='/my-tournaments'?query.eq('host_user_id',q.uid):query.eq('status','published')
 if(q.path==='/registered-tournaments')query=query.gt('registered',0)
 const batch=read(await query);rows.push(...await posters(q,batch));if(batch.length<100)break
 }
 s.json(rows)
})
const route='/tournaments/:id'
api.param('id',async(q,s,next,id)=>{
 q.t=read(await q.db.from('tournaments').select('*').eq('id',v.id.parse(id)).maybeSingle())
 if(!q.t)fail(404,'Tournament unavailable.')
 next()
})
function owner(q,s,next){if(q.uid!==q.t.host_user_id)fail(403,'Host access required.');next()}
api.get(route,async(q,s)=>s.json((await posters(q,[q.t]))[0]))
async function save(q,s){
 const data=q.method==='PATCH'?v.state.parse(q.body):v.event.parse(q.body)
 if(data.poster_url){
 if(!data.poster_url.startsWith(q.uid+'/')||!read(await q.bucket.exists(data.poster_url)))fail(422,'Upload a poster first.')
 }
 const table=q.db.from('tournaments')
 const row=read(await (q.t?table.update(data).eq('id',q.t.id).eq('updated_at',q.t.updated_at):table.insert(data)).select().maybeSingle())
 if(!row)fail(409,'Tournament changed. Refresh and try again.')
 if(q.t&&row.poster_url!==q.t.poster_url)await q.bucket.remove([q.t.poster_url])
 s.status(q.t?200:201).json(row)
}
api.post('/tournaments',save)
api.put(route,owner,save)
api.patch(route,owner,save)
api.delete(route,owner,async(q,s)=>{
 const input=v.deletion.parse(q.body)
 const poster=read(await q.db.rpc('delete_event',{event_id:q.t.id,...input}))
 const {error}=await q.bucket.remove([poster])
 s.json({ok:true,posterRemoved:!error})
})
api.get('/my-rosters',async(q,s)=>s.json(read(await q.db.rpc('my_rosters'))))
api.post(route+'/teams/:team/players',async(q,s)=>{
 const roster_id=v.id.parse(q.params.team)
 const player=v.player.parse(q.body)
 const {data,error}=await q.db.rpc('add_player',{event_id:q.t.id,roster_id,player})
 if(error?.message==='Only the team registrant can add players')fail(403,error.message)
 if(error?.code==='23505')fail(409,'That player email is already registered in this tournament.')
 s.status(201).json({player_id:read({data,error})})
})
api.get(route+'/cards',async(q,s)=>s.json(read(await q.db.rpc('player_cards',{event_id:q.t.id}))))
api.post(route+'/register',async(q,s)=>{
 const entry=v.team.parse(q.body)
 if(entry.players.length<q.t.min_players||entry.players.length>q.t.players_per_team)fail(422,'Enter '+q.t.min_players+' to '+q.t.players_per_team+' players.')
 s.status(201).json({id:read(await q.db.rpc('register_team',{event_id:q.t.id,entry}))})
})
api.delete(route+'/players/:player',owner,async(q,s)=>{
 const member_id=v.id.parse(q.params.player)
 const successor=q.body?.successor==null?null:v.id.parse(q.body.successor)
 if(!q.body?.version_at||q.body.version_at!==q.t.updated_at)fail(409,'Roster changed. Refresh to continue.')
 const message=read(await q.db.rpc('remove_player',{event_id:q.t.id,member_id,successor,version_at:q.t.updated_at}))
 s.json({message})
})
api.get(route+'/registrations',owner,async(q,s)=>{
 let rows=[]
 for(let i=0;;i+=100){
 const batch=read(await q.db.from('teams').select('*,team_players(*)').eq('tournament_id',q.t.id).order('created_at').range(i,i+99))
 rows.push(...batch);if(batch.length<100)break
 }
 s.json(rows)
})
api.use((q,s)=>s.status(404).json({error:'Unknown endpoint.'}))
app.use((e,q,s,next)=>{
 const issue=e.issues?.[0]
 s.status(e.http||e.status|| (issue?422:500)).json({error:e.http?e.message:issue?[issue.path.join(' '),issue.message].join(' '):e.status===413?(q.originalUrl.startsWith('/api/academy/image/')?'Maximum image size is 25 MB.':'Maximum upload is 5 MB.'):'Request failed. Please try again.'})
})
app.listen(process.env.PORT||3000,()=>console.log('Arena OS running at '+origin))
