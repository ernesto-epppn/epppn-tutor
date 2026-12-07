"use client";
import {useCallback,useEffect,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";

type RequestRow={id:string;email:string;subject:string;message:string;status:"open"|"resolved";created_at:string};
export default function AdminSupportPanel({supabase}:{supabase:SupabaseClient|null}){
  const [rows,setRows]=useState<RequestRow[]>([]);
  const [page,setPage]=useState(0);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const request=useCallback(async(path:string,init?:RequestInit)=>{
    const session=await supabase?.auth.getSession();
    const token=session?.data.session?.access_token;
    if(!token)throw Error("Session expirée.");
    const r=await fetch(path,{...init,cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token}});
    if(!r.ok)throw Error("Impossible de charger ou modifier les demandes.");
    return r.json();
  },[supabase]);
  const load=useCallback(async()=>{
    setBusy(true);setError("");
    try{const data=await request("/api/support?page="+page);setRows(data.requests);}
    catch(e){setError(e instanceof Error?e.message:"Erreur");}
    finally{setBusy(false);}
  },[request,page]);
  useEffect(()=>{void load();},[load]);
  async function toggle(row:RequestRow){
    setBusy(true);setError("");
    try{await request("/api/support",{method:"PATCH",body:JSON.stringify({id:row.id,status:row.status==="open"?"resolved":"open"})});await load();}
    catch(e){setError(e instanceof Error?e.message:"Erreur");setBusy(false);}
  }
  return <section style={{maxWidth:1000,margin:"0 auto",padding:"24px 18px",display:"grid",gap:12}}>
    <h2>Demandes d’assistance</h2>
    <button disabled={busy} onClick={load} type="button">Actualiser</button>
    {error&&<p role="alert">{error}</p>}
    {busy&&<p role="status">Chargement…</p>}
    {!busy&&!error&&!rows.length&&<p>Aucune demande sur cette page.</p>}
    {rows.map(row=><article key={row.id} style={{background:"white",border:"1px solid #dbe2d6",borderRadius:14,padding:16,overflowWrap:"anywhere"}}>
      <strong>{row.subject}</strong>
      <p style={{fontSize:12,color:"#627052"}}>{row.email} · {new Date(row.created_at).toLocaleString("fr-FR",{timeZone:"Europe/Paris"})} · {row.status==="open"?"À traiter":"Résolue"}</p>
      <p style={{whiteSpace:"pre-wrap"}}>{row.message}</p>
      <button type="button" disabled={busy} onClick={()=>toggle(row)}>{row.status==="open"?"Marquer comme résolue":"Rouvrir"}</button>
    </article>)}
    <div style={{display:"flex",gap:12,alignItems:"center"}}><button disabled={busy||page===0} onClick={()=>setPage(p=>p-1)}>Précédent</button><span>Page {page+1}</span><button disabled={busy||rows.length<50} onClick={()=>setPage(p=>p+1)}>Suivant</button></div>
  </section>;
}
