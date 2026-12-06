import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function normalizeEmail(value: unknown) {
  return String(value || "").trim().toLowerCase();
}

function envAdminEmails() {
  return (process.env.ERNESTO_ADMIN_EMAILS || "")
    .split(",")
    .map(normalizeEmail)
    .filter(Boolean);
}

function serverSupabase() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function requireAdmin(req: Request) {
  const supabase = serverSupabase();
  if (!supabase) return { response: NextResponse.json({ error: "server_not_configured" }, { status: 500 }) };

  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!bearer) return { response: NextResponse.json({ error: "auth_required" }, { status: 401 }) };

  const { data: userData, error: userError } = await supabase.auth.getUser(bearer);
  const user = userData?.user;
  if (userError || !user) return { response: NextResponse.json({ error: "invalid_session" }, { status: 401 }) };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  const isAdmin = profile?.role === "admin" || envAdminEmails().includes(normalizeEmail(user.email));
  if (!isAdmin) return { response: NextResponse.json({ error: "admin_required" }, { status: 403 }) };

  return { supabase };
}

const PAGE_SIZE=25;
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if ("response" in auth) return auth.response;
  const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
  const params=new URL(req.url).searchParams;
  const period=params.get("period")||"30";
  if(!["1","7","30","90","365","all"].includes(period))return reply({error:"Période invalide"},400);
  const since=period==="all"?"1970-01-01T00:00:00.000Z":new Date(Date.now()-Number(period)*86400000).toISOString();
  if(params.get("view")==="summary"){
    const {data,error}=await auth.supabase.rpc("ernesto_rag_admin_summary",{p_since:since,p_include_documents:true});
    if(error)return reply({error:"Statistiques indisponibles"},503);
    return reply({summary:data});
  }
  const page=Number(params.get("page")||0);
  if(!Number.isSafeInteger(page)||page<0||page>100000)return reply({error:"Page invalide"},400);
  const user=params.get("user")||"";
  const search=(params.get("q")||"").trim().slice(0,150);
  const rag=params.get("rag")||"all";
  if(!["all","without","with"].includes(rag)||user.length>320)return reply({error:"Filtre invalide"},400);
  let query=auth.supabase.from("ernesto_rag_usage_events")
    .select("id,user_id,user_email,project_title,question,response_index,mode,rag_used,top_similarity,sources,created_at",{count:"exact"})
    .gte("created_at",since);
  if(user==="__unknown")query=query.is("user_email",null);
  else if(user)query=query.ilike("user_email",user.replace(/[\\%_]/g,"\\$&"));
  if(search)query=query.ilike("question","%"+search.replace(/[\\%_]/g,"\\$&")+"%");
  if(rag==="without")query=query.eq("rag_used",0);
  if(rag==="with")query=query.gt("rag_used",0);
  const {data,error,count}=await query.order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
  if(error)return reply({error:"Journal indisponible"},503);
  return reply({events:data||[],total:count??0,page,page_size:PAGE_SIZE});
}
