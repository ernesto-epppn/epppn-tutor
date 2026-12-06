"use client";

import Link from "next/link";
import {useMemo,useState,type FormEvent} from "react";
import {createClient} from "@supabase/supabase-js";

export default function ContactPage() {
  const supabase=useMemo(()=>{
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    return url&&key?createClient(url,key):null;
  },[]);
  const [subject,setSubject]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [sent,setSent]=useState(false);
  const [needsLogin,setNeedsLogin]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    setError("");setSent(false);setNeedsLogin(false);
    if(!subject.trim()||message.trim().length<10){setError("Indiquez un sujet et décrivez le problème (10 caractères minimum).");return;}
    setBusy(true);
    try{
      const session=await supabase?.auth.getSession();
      const token=session?.data.session?.access_token;
      if(!token){setNeedsLogin(true);throw Error("Connectez-vous à Ernesto pour envoyer une demande.");}
      const response=await fetch("/api/support",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({subject,message})});
      if(response.status===401){setNeedsLogin(true);throw Error("Votre session a expiré. Reconnectez-vous.");}
      if(response.status===429)throw Error("Trop de demandes récentes. Réessayez plus tard.");
      if(!response.ok)throw Error("Envoi impossible. Votre message est conservé dans le formulaire ; réessayez.");
      setSubject("");setMessage("");setSent(true);
    }catch(e){setError(e instanceof Error?e.message:"Envoi impossible.");}
    finally{setBusy(false);}
  }
  return <main style={styles.page}><section style={styles.card}>
    <div style={styles.kicker}>Ernesto · Assistance</div>
    <h1 style={styles.title}>Un problème technique ?</h1>
    <p style={styles.intro}>Décrivez le problème rencontré. Votre demande sera transmise directement à l’équipe EPPPN, sans ouvrir votre messagerie.</p>
    <form onSubmit={submit} style={{display:"grid",gap:14,marginTop:24}}>
      <label style={{display:"grid",gap:6,fontWeight:700}}>Sujet<input style={styles.field} required maxLength={120} value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Ex. : difficulté avec une recette"/></label>
      <label style={{display:"grid",gap:6,fontWeight:700}}>Description<textarea style={{...styles.field,resize:"vertical"}} required minLength={10} maxLength={4000} rows={6} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Que s’est-il passé ? Dans quelle rubrique ?"/></label>
      <p style={styles.hint}>N’indiquez aucun mot de passe ni donnée sensible. Votre demande et votre adresse de compte sont conservées pour le traitement par l’équipe.</p>
      <button style={{...styles.button,opacity:busy ? 0.65 : 1}} disabled={busy} type="submit">{busy?"Envoi…":"Envoyer ma demande"}</button>
      {error&&<p role="alert" style={{color:"#a12b24",margin:0}}>{error}</p>}
      {needsLogin&&<Link href="/connexion">Se connecter</Link>}
      {sent&&<p role="status" style={{color:"#315d45",margin:0}}>Votre demande a bien été enregistrée. Merci.</p>}
    </form>
    <Link href="/" style={styles.back}>← Retour à Ernesto</Link>
  </section></main>;
}
const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    padding: "28px 20px",
    background: "linear-gradient(145deg, #f3f1e9, #e8eddf)",
    color: "#172132",
    fontFamily: "Arial, Helvetica, sans-serif",
  },
  card: {
    width: "min(560px, 100%)",
    background: "rgba(255,255,255,.96)",
    border: "1px solid rgba(67,83,49,.16)",
    borderRadius: 26,
    padding: "34px",
    boxShadow: "0 22px 60px rgba(23,33,50,.09)",
  },
  kicker: {
    fontSize: 11,
    fontWeight: 900,
    letterSpacing: ".13em",
    textTransform: "uppercase",
    color: "#6f7f43",
  },
  title: {
    margin: "10px 0 12px",
    fontSize: 36,
    lineHeight: 1.05,
    letterSpacing: "-.03em",
  },
  intro: {
    margin: 0,
    fontSize: 17,
    lineHeight: 1.55,
    color: "#52606d",
  },
  button: {
    display: "inline-block",
    border: 0,
    cursor: "pointer",
    marginTop: 0,
    padding: "12px 17px",
    borderRadius: 999,
    background: "linear-gradient(135deg, #52633c, #3f4f2f)",
    color: "white",
    textDecoration: "none",
    fontWeight: 850,
    fontSize: 14,
    boxShadow: "0 8px 20px rgba(67,83,49,.18)",
  },
  field: { width: "100%", boxSizing:"border-box", padding:"12px", border:"1px solid #cbd4c4", borderRadius:10, fontSize:16, fontFamily:"inherit", color:"#172132", background:"white" },
  hint: {
    marginTop: 11,
    fontSize: 12,
    lineHeight: 1.45,
    color: "#7b8492",
  },
  back: {
    display: "inline-block",
    marginTop: 28,
    color: "#64748b",
    fontWeight: 750,
    fontSize: 13,
    textDecoration: "none",
  },
};
