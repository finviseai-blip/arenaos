import { createClient } from "npm:@supabase/supabase-js@2.120.1"

const allowed = new Set(["https://arenaos.onrender.com","http://localhost:3000"])
Deno.serve(async req => {
  const origin = req.headers.get("origin") || ""
  const headers = {
    "Access-Control-Allow-Origin": allowed.has(origin) ? origin : "https://arenaos.onrender.com",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Cache-Control": "no-store", "Vary": "Origin"
  }
  const respond = (status: number, message: string) => Response.json({message},{status,headers})
  if (origin && !allowed.has(origin)) return respond(403,"Invalid origin.")
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers})
  if (req.method !== "POST") return respond(405,"POST required.")
  if (!req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length") || 0)>4096) return respond(400,"Invalid request.")
  const body = await req.json().catch(()=>null)
  if (!body || typeof body.email!=="string" || typeof body.full_name!=="string" ||
      typeof body.password!=="string") return respond(400,"Enter name, email and password.")
  if(body.policy_version!=="2026-12-28")return respond(400,"Refresh the signup page and accept the Privacy Policy and Terms before registering.")
  if(body.standards!=="safety-1"||!["personal","guardian"].includes(body.account))return respond(400,"Refresh the page. An adult must accept the Community Standards before registration.")
  const email=body.email.trim().toLowerCase(), full_name=body.full_name.trim(), password=body.password
  if (!full_name || full_name.length>100 || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length<8 || new TextEncoder().encode(password).length>72)
    return respond(422,"Use a valid email, name and a password of 8–72 bytes.")
  try {
    const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default
    const admin=createClient(Deno.env.get("SUPABASE_URL")!,secret,{auth:{persistSession:false,autoRefreshToken:false}})
    const ip=req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown"
    const quota=await admin.rpc("allow_arena_signup",{source_ip:ip})
    if(quota.error) return respond(503,"Registration temporarily unavailable.")
    if(!quota.data) return respond(429,"Too many signups. Try again in a few minutes.")
    const {error}=await admin.auth.admin.createUser({
      email,password,email_confirm:true,user_metadata:{full_name},app_metadata:{arena_direct:true,standards:body.standards,protected:body.account==="guardian",policy_version:body.policy_version,policy_accepted_at:new Date().toISOString()}
    })
    if(error){
      if(error.status>=500)return respond(503,"Registration temporarily unavailable.")
      return respond(422,"Could not create account. Check your details or sign in if you already registered.")
    }
    return respond(201,"Account created.")
  } catch { return respond(503,"Registration temporarily unavailable.") }
})
