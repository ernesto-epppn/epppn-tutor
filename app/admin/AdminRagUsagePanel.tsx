"use client";
import {useEffect,useMemo,useState} from "react";
import {createClient} from "@supabase/supabase-js";
type Source={title?:string;source?:string;chunk_index?:number|null;similarity?:number};
type EventRow={id:number;user_email?:string|null;project_title?:string|null;question:string;mode?:string|null;rag_used:number;top_similarity?:number|null;sources?:Source[]|null;created_at:string};
type UserSummary={email:string;questions:number;without_rag:number;last:string};
type Summary={responses:number;responses_with_rag:number;retrieval_rate:number;avg_top_similarity:number|null;users:UserSummary[];top_documents:{title:string;source:string;count:number}[]};
const periods=[["1","24 heures"],["7","7 jours"],["30","30 jours"],["90","90 jours"],["365","1 an"],["all","Tout l’historique"]];
const PAGE_SIZE=25;
const pct=(n?:number|null)=>n==null||!Number.isFinite(n)?"—":Math.round(n*100)+" %";
const date=(s:string)=>new Date(s).toLocaleString("fr-FR",{timeZone:"Europe/Paris",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
export default function AdminRagUsagePanel(){
  const supabase=useMemo(()=>{
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    return url&&key?createClient(url,key):null;
  },[]);
  const [period,setPeriod]=useState("30"),[user,setUser]=useState(""),[rag,setRag]=useState("all");
  const [search,setSearch]=useState(""),[query,setQuery]=useState(""),[page,setPage]=useState(0),[revision,setRevision]=useState(0);
  const [summary,setSummary]=useState<Summary|null>(null),[events,setEvents]=useState<EventRow[]>([]),[total,setTotal]=useState(0);
  const [summaryBusy,setSummaryBusy]=useState(true),[loading,setLoading]=useState(true),[summaryError,setSummaryError]=useState(""),[error,setError]=useState("");
  useEffect(()=>{
    const abort=new AbortController();
    setSummaryBusy(true);setSummaryError("");setSummary(null);
    async function run(){
      try{
        const session=await supabase?.auth.getSession(),token=session?.data.session?.access_token;
        if(!token)throw Error("Session administrateur introuvable.");
        const res=await fetch("/api/admin/rag-usage?"+new URLSearchParams({period,view:"summary"}),{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:abort.signal});
        if(!res.ok)throw Error("Statistiques indisponibles.");
        const data=await res.json();
        if(!abort.signal.aborted)setSummary(data.summary);
      }catch(e){if(!abort.signal.aborted)setSummaryError(e instanceof Error?e.message:"Erreur");}
      finally{if(!abort.signal.aborted)setSummaryBusy(false);}
    }
    void run();return()=>abort.abort();
  },[supabase,period,revision]);
  useEffect(()=>{
    const abort=new AbortController();
    setLoading(true);setError("");setEvents([]);
    async function run(){
      try{
        const session=await supabase?.auth.getSession(),token=session?.data.session?.access_token;
        if(!token)throw Error("Session administrateur introuvable.");
        const params=new URLSearchParams({period,user,rag,q:query,page:String(page)});
        const res=await fetch("/api/admin/rag-usage?"+params,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:abort.signal});
        if(!res.ok)throw Error("Journal indisponible.");
        const data=await res.json();
        if(!abort.signal.aborted){setEvents(data.events);setTotal(data.total);if(page>0&&page*PAGE_SIZE>=data.total)setPage(Math.max(0,Math.ceil(data.total/PAGE_SIZE)-1));}
      }catch(e){if(!abort.signal.aborted){setError(e instanceof Error?e.message:"Erreur");setTotal(0);}}
      finally{if(!abort.signal.aborted)setLoading(false);}
    }
    void run();return()=>abort.abort();
  },[supabase,period,user,rag,query,page,revision]);
  function chooseUser(value:string){setUser(value);setPage(0);}
  return <section className="ragLog"><style>{css}</style>
    <div className="ragLogHead"><div><small>CONTRÔLE INTERNE · RAG</small><h2>Journal des questions</h2><p>Questions enregistrées et passages EPPPN mobilisés. Les statistiques couvrent toute la période choisie.</p></div><button type="button" disabled={loading||summaryBusy} onClick={()=>{setPage(0);setRevision(n=>n+1);}}>Actualiser</button></div>
    <label className="ragPeriod">Période <select value={period} onChange={e=>{setPeriod(e.target.value);setUser("");setPage(0);}}>{periods.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    {summaryError&&<p role="alert">{summaryError}</p>}
    <div className="ragLogMetrics">{[["Questions",summary?.responses],["Utilisateurs actifs",summary?.users.length],["Avec RAG",summary?pct(summary.retrieval_rate):null],["Sans RAG",summary?summary.responses-summary.responses_with_rag:null],["Similarité moyenne",summary?pct(summary.avg_top_similarity):null]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value??"—"}</strong></div>)}</div>
    <details className="ragUserList" open><summary>Activité par utilisateur {summaryBusy?"· chargement…":summary?"· "+summary.users.length:""}</summary>
      <div className="ragScroll"><table><thead><tr><th>Utilisateur</th><th>Questions</th><th>Sans RAG</th><th>Dernière question</th></tr></thead><tbody>{summary?.users.map(u=><tr key={u.email}><td><button className="ragLink" type="button" onClick={()=>chooseUser(u.email||"__unknown")}>{u.email||"Non identifié"}</button></td><td>{u.questions}</td><td>{u.without_rag}</td><td>{date(u.last)}</td></tr>)}</tbody></table></div>
      {summary&&!summary.users.length&&<p>Aucune activité sur cette période.</p>}
    </details>
    <form className="ragLogFilters" onSubmit={e=>{e.preventDefault();setQuery(search.trim());setPage(0);}}>
      <label>Utilisateur<select value={user} onChange={e=>chooseUser(e.target.value)}><option value="">Tous</option>{summary?.users.map(u=><option key={u.email} value={u.email||"__unknown"}>{u.email||"Non identifié"}</option>)}</select></label>
      <label>Retrieval<select value={rag} onChange={e=>{setRag(e.target.value);setPage(0);}}><option value="all">Tous</option><option value="without">Sans RAG</option><option value="with">Avec RAG</option></select></label>
      <label>Recherche dans les questions<input type="search" maxLength={150} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Mot ou expression…"/></label>
      <button type="submit">Rechercher</button><button type="button" onClick={()=>{setUser("");setRag("all");setSearch("");setQuery("");setPage(0);}}>Effacer les filtres</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    <div className="ragLogCount" role="status">{loading?"Chargement…":total+" question(s) · "+(total?page*PAGE_SIZE+1:0)+"–"+Math.min((page+1)*PAGE_SIZE,total)}</div>
    <div className="ragRows">{events.map(row=><details key={row.id} className="ragRow"><summary><div className="ragRowMain"><strong>{row.question}</strong><small>{date(row.created_at)} · {row.user_email||"Utilisateur non identifié"}</small></div><span className={row.rag_used>0?"ragGood":"ragNo"}>{row.rag_used>0?row.rag_used+" passage(s)":"Sans RAG"}</span><span>{pct(row.top_similarity)}</span></summary>
      <div className="ragRowDetail"><p>{row.question}</p><small>{row.project_title?"Dossier : "+row.project_title:""} {row.mode?" · "+row.mode:""}</small>
      {row.sources?.length?<div className="ragDocGrid">{row.sources.map((s,i)=><div key={i}><strong>{s.title||"Document EPPPN"}</strong><small>{s.source||"EPPPN"} · Fragment {typeof s.chunk_index==="number"?s.chunk_index+1:"—"} · {pct(s.similarity)}</small></div>)}</div>:<p>Aucun fragment enregistré.</p>}</div>
    </details>)}</div>
    {!loading&&!error&&!events.length&&<p>Aucune question ne correspond aux filtres.</p>}
    <div className="ragPager"><button type="button" disabled={loading||page===0} onClick={()=>setPage(p=>p-1)}>← Précédent</button><span>Page {page+1} / {Math.max(1,Math.ceil(total/PAGE_SIZE))}</span><button type="button" disabled={loading||(page+1)*PAGE_SIZE>=total} onClick={()=>setPage(p=>p+1)}>Suivant →</button></div>
    {summary?.top_documents.length?<details className="ragUserList"><summary>Documents les plus mobilisés · période sélectionnée</summary><ul>{summary.top_documents.map(d=><li key={d.title+"|"+d.source}>{d.title} · {d.count}</li>)}</ul></details>:null}
  </section>;
}
const css=`
.ragLog{max-width:1180px;margin:18px auto;padding:24px;background:white;border:1px solid #e0e6dc;border-radius:18px;color:#172132;display:grid;gap:15px}.ragLogHead{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.ragLogHead h2{margin:4px 0;font-size:23px}.ragLogHead p{color:#64748b;font-size:13px;margin:0}.ragLogHead small{font-weight:850;color:#627052}.ragLog button,.ragLog select,.ragLog input{font:inherit;border:1px solid #d6dfd0;border-radius:8px;padding:8px;color:#435331;background:white}.ragLog button{cursor:pointer;font-weight:700}.ragLog button:disabled{opacity:.5;cursor:default}.ragPeriod{display:flex;align-items:center;gap:9px;font-size:13px}.ragLogMetrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px}.ragLogMetrics>div{background:#f7f9f5;border:1px solid #e3e8df;border-radius:10px;padding:12px}.ragLogMetrics small,.ragLogMetrics strong{display:block}.ragLogMetrics small{color:#687567;font-size:11px}.ragLogMetrics strong{font-size:23px;margin-top:3px}.ragUserList{border:1px solid #dfe7da;border-radius:10px;padding:12px}.ragLog summary{cursor:pointer}.ragUserList>summary{font-weight:800;font-size:13px}.ragScroll{overflow:auto;max-height:300px;margin-top:10px}.ragLog table{border-collapse:collapse;width:100%;font-size:12px;text-align:left}.ragLog td,.ragLog th{padding:7px;border-bottom:1px solid #e5e9e2;white-space:nowrap}.ragLog .ragLink{padding:0;border:0;text-align:left;text-decoration:underline;font-weight:650}.ragLogFilters{display:flex;flex-wrap:wrap;gap:9px;align-items:end}.ragLogFilters label{display:grid;gap:4px;font-size:12px;font-weight:700;min-width:120px}.ragLogFilters label:nth-child(3){flex:1;min-width:190px}.ragLogCount{font-size:12px;color:#627052}.ragRows{display:grid;gap:5px}.ragRow{border:1px solid #e4e9e0;border-radius:9px}.ragRow>summary{display:grid;grid-template-columns:minmax(0,1fr) 108px 48px;align-items:center;gap:8px;padding:10px;font-size:12px}.ragRowMain{min-width:0}.ragRowMain strong,.ragRowMain small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ragRowMain small{font-size:10px;color:#64748b;margin-top:3px}.ragGood,.ragNo{font-weight:800;font-size:11px}.ragGood{color:#435331}.ragNo{color:#9a543b}.ragRowDetail{padding:0 12px 12px;overflow-wrap:anywhere}.ragRowDetail p{white-space:pre-wrap;font-size:14px}.ragDocGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:6px;margin-top:10px}.ragDocGrid>div{background:#f4f7f0;padding:8px;border-radius:8px;font-size:12px}.ragDocGrid small{display:block;color:#687567}.ragPager{display:flex;align-items:center;justify-content:center;gap:14px;font-size:12px}.ragLog [role=alert]{color:#a12b24}@media(max-width:680px){.ragLog{margin:12px;padding:13px}.ragLogHead{display:grid}.ragRow>summary{grid-template-columns:minmax(0,1fr) 80px 38px}.ragLogFilters label{flex:1}.ragLogFilters select{width:100%}}
`;
