const {z}=require('zod')
const str=n=>z.string().trim().min(1).max(n), name=str(100).min(2)
const phone=z.string().regex(/^\+?\d{7,15}$/), email=z.email().max(254)
exports.team=z.strictObject({team_name:name,
 players:z.array(z.strictObject({full_name:name,phone,email,dob:z.iso.date().refine(d=>{
 const today=new Date().toISOString().slice(0,10)
 const age=Number(today.slice(0,4))-Number(d.slice(0,4))-Number(today.slice(5)<d.slice(5))
 return age>=1&&age<=120
},'Check the date of birth.')})).min(1).max(100)})
exports.player=exports.team.shape.players.element
exports.event=z.strictObject({
 tournament_name:str(120).min(2),description:str(3000),location:str(200),sport:str(60),
 maps_link:str(1000).url().regex(/^https:\/\/((www\.|maps\.)?google\.com\/maps|maps\.google\.com\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/),
 start_date:z.iso.date(),end_date:z.iso.date(),registration_start:z.iso.datetime(),registration_deadline:z.iso.datetime(),
 tournament_format:z.enum(['Knockout','League','Hybrid']),match_timings:z.string().max(150),
 min_players:z.int().min(1).max(100),players_per_team:z.int().min(1).max(100),maximum_teams:z.int().min(1).max(10000),
 registration_fee:z.number().nonnegative().max(99999999.99).multipleOf(.01),
 status:z.enum(['draft','published']),closed:z.boolean(),poster_url:z.string().regex(/^[a-f0-9-]+\/[a-f0-9-]+\.webp$/)
}).refine(t=>t.start_date<=t.end_date && Date.parse(t.registration_start)<Date.parse(t.registration_deadline) && t.registration_deadline.slice(0,10)<=t.start_date,'Check registration and tournament dates.')
.refine(t=>t.min_players<=t.players_per_team,'Minimum players cannot exceed maximum.')
exports.deletion=z.strictObject({confirmation:z.string().min(1),version_at:z.iso.datetime({offset:true})})
exports.id=z.uuid()
exports.state=z.union([z.strictObject({closed:z.boolean()}),z.strictObject({status:z.enum(['published','draft'])})])
