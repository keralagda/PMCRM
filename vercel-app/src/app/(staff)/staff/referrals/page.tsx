"use client";
import { useEffect, useState } from "react";
import { moneyAed } from "@/lib/format";
export default function Referrals() {
  const [refs, setRefs] = useState<any[]>([]); const [rewards, setRewards] = useState<any[]>([]); const [err, setErr] = useState("");
  const [company, setCompany] = useState(""); const [contact, setContact] = useState(""); const [phone, setPhone] = useState("");
  async function load() { const r = await fetch("/api/staff/referrals"); const b = await r.json(); if(b.error) return setErr(b.error); setRefs(b.referrals); setRewards(b.rewards); }
  useEffect(()=>{load();},[]);
  if (err) return <p role="alert">{err}</p>;
  return (
    <section>
      <h1>My Referrals & Rewards</h1>
      <form onSubmit={async(e)=>{e.preventDefault(); const r=await fetch("/api/staff/referrals",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({companyName:company,contactPerson:contact,contactPhone:phone})}); const b=await r.json(); if(!r.ok) return setErr(b.error); setCompany(""); load();}}>
        <input placeholder="Company name" value={company} onChange={e=>setCompany(e.target.value)} required />
        <input placeholder="Contact person" value={contact} onChange={e=>setContact(e.target.value)} required />
        <input placeholder="Phone" value={phone} onChange={e=>setPhone(e.target.value)} />
        <button type="submit" style={{minHeight:44}}>Submit Referral</button>
      </form>
      <h2>My Referrals</h2>
      {refs.map((r:any)=><div key={r.id} style={{borderBottom:"1px solid #e2e8f0",padding:8}}><p>{r.company_name} · {r.stage}</p><div role="progressbar" aria-valuenow={Number(r.threshold_progress_percent)} aria-valuemin={0} aria-valuemax={100} style={{height:8,background:"#e2e8f0"}}><div style={{width:`${r.threshold_progress_percent}%`,height:"100%",background:"#2563EB"}} /></div><p>Progress: {r.threshold_progress_percent}%</p></div>)}
      <h2>Reward Ledger (own only)</h2>
      {rewards.map((r:any)=><p key={r.id}>{moneyAed(Number(r.amount_fils))} · {r.status}</p>)}
    </section>
  );
}
