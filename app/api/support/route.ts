import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";

export const runtime="nodejs";
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
function client(){
  const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}):null;
}
type ServerClient=NonNullable<ReturnType<typeof client>>;
async function userFor(req:Request,db:ServerClient){
  const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if(!token)return null;
  const {data,error}=await db.auth.getUser(token);
  return error?null:data.user;
}
async function isAdmin(db:ServerClient,id:string,email:string){
  const [{data:profile,error},{data:allowed}]=await Promise.all([
    db.from("profiles").select("role").eq("user_id",id).maybeSingle(),
    db.from("epppn_allowed_emails").select("app_role").eq("email",email).maybeSingle()
  ]);
  if(error)return false;
  const env=(process.env.ERNESTO_ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
  return profile?.role==="admin"||allowed?.app_role==="admin"||env.includes(email);
}
export async function POST(req:Request){
  const db=client();if(!db)return reply({error:"unavailable"},503);
  const user=await userFor(req,db);if(!user?.email)return reply({error:"auth_required"},401);
  const raw=await req.text();if(raw.length>16000)return reply({error:"too_large"},413);
  let body:unknown;try{body=JSON.parse(raw);}catch{return reply({error:"invalid"},400);}
  if(!body||typeof body!=="object")return reply({error:"invalid"},400);
  const {subject:s,message:m}=body as Record<string,unknown>;
  const subject=typeof s==="string"?s.trim():"",message=typeof m==="string"?m.trim():"";
  if(!subject||subject.length>120||message.length<10||message.length>4000)return reply({error:"invalid"},400);
  const {count,error:countError}=await db.from("ernesto_support_requests").select("id",{count:"exact",head:true}).eq("user_id",user.id).gte("created_at",new Date(Date.now()-3600000).toISOString());
  if(countError)return reply({error:"unavailable"},503);
  if((count??0)>=5)return reply({error:"rate_limit"},429);
  const {error}=await db.from("ernesto_support_requests").insert({user_id:user.id,email:user.email,subject,message});
  return error?reply({error:"unavailable"},503):reply({ok:true},201);
}
export async function GET(req:Request){
  const db=client();if(!db)return reply({error:"unavailable"},503);
  const user=await userFor(req,db);if(!user)return reply({error:"auth_required"},401);
  if(!await isAdmin(db,user.id,(user.email||"").trim().toLowerCase()))return reply({error:"admin_required"},403);
  const page=Number(new URL(req.url).searchParams.get("page")||0);
  if(!Number.isSafeInteger(page)||page<0||page>10000)return reply({error:"invalid"},400);
  const {data,error}=await db.from("ernesto_support_requests").select("id,email,subject,message,status,created_at").order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*50,page*50+49);
  return error?reply({error:"unavailable"},503):reply({requests:data});
}
export async function PATCH(req:Request){
  const db=client();if(!db)return reply({error:"unavailable"},503);
  const user=await userFor(req,db);if(!user)return reply({error:"auth_required"},401);
  if(!await isAdmin(db,user.id,(user.email||"").trim().toLowerCase()))return reply({error:"admin_required"},403);
  const body=await req.json().catch(()=>null);
  if(typeof body?.id!=="string"||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.id)||!["open","resolved"].includes(body.status))return reply({error:"invalid"},400);
  const {data,error}=await db.from("ernesto_support_requests").update({status:body.status}).eq("id",body.id).select("id").maybeSingle();
  return error?reply({error:"unavailable"},503):!data?reply({error:"not_found"},404):reply({ok:true});
}
