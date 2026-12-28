import { createClient } from "npm:@supabase/supabase-js@2.120.1"

Deno.serve(async req=>{
 const origin=req.headers.get("origin")
 const headers={"Access-Control-Allow-Origin":origin==="http://localhost:3000"?origin:"https://arenaos.onrender.com","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Vary":"Origin"}
 const reply=(status:number,message:string)=>Response.json({message},{status,headers})
 if(origin && origin!==headers["Access-Control-Allow-Origin"])return reply(403,"Invalid origin.")
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers})
 if(req.method!=="POST"||!req.headers.get("content-type")?.startsWith("application/json"))return reply(400,"Invalid request.")
 const body=await req.json().catch(()=>null)
 if(body?.action==="contact"){
  const sender=String(body.email||"").trim().toLowerCase(),details=String(body.message||"").trim()
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(sender)||sender.length>254||details.length<5||details.length>1000||!["Account deletion","Access or correct data","Privacy question","Guardian request"].includes(body.topic))return reply(400,"Check your email, topic and message.")
  const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)
  const {data,error}=await admin.rpc("arena_privacy_contact",{sender,category:body.topic,details})
  if(error)return reply(503,"Unable to send. Please try later.")
  return data?reply(202,"Request received. FinviseAI will need to verify your identity before making account changes."):reply(429,"Request limit reached. Try again in an hour.")
 }
 if(body?.confirm!=="DELETE"||typeof body.email!=="string"||body.email.length>254||typeof body.password!=="string"||body.password.length>256)return reply(400,"Enter your credentials and type DELETE.")
 const unavailable=()=>reply(503,"Unable to confirm the request. Please contact support before retrying.")
 try{
  const url=Deno.env.get("SUPABASE_URL")!
  const opts={auth:{persistSession:false,autoRefreshToken:false}}
  const auth=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,opts)
  const {data,error}=await auth.auth.signInWithPassword({email:body.email.trim(),password:body.password})
  if(error?.status===429)return reply(429,"Too many attempts. Please wait and try again.")
  if(error||!data.user||!data.session)return reply(403,"Check your email and password. No deletion requested.")
  const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default
  const admin=createClient(url,secret,opts)
  const subject=data.user.id
  const request=await admin.rpc("arena_request_deletion",{subject})
  if(request.error){await auth.auth.signOut({scope:"local"});return unavailable()}
  const logout=await auth.auth.signOut({scope:"global"})
  if(request.data===true&&!logout.error){
   const result=await admin.auth.admin.deleteUser(subject)
   if(!result.error)return reply(200,"Your ArenaOS account and profile have been deleted.")
  }
  return reply(202,"Your deletion request is saved for review. Your account has not yet been deleted. FinviseAI must review linked records and files before completing deletion.")
 }catch{return unavailable()}
})
