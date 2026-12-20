"use client";
import { useEffect, useState } from "react";
import AiHelper from "@/app/components/staff/AiHelper";
export default function Expenses() {
  const [list, setList] = useState<any[]>([]); const [err, setErr] = useState("");
  const [category, setCategory] = useState("Fuel"); const [merchant, setMerchant] = useState(""); const [amount, setAmount] = useState(""); const [date, setDate] = useState("");
  async function load() { const r = await fetch("/api/staff/expenses"); const b = await r.json(); b.error ? setErr(b.error) : setList(b.expenses); }
  useEffect(()=>{load();},[]);
  if (err) return <p role="alert">{err}</p>;
  return (
    <section>
      <h1>My Expenses</h1>
      <AiHelper />
      <form onSubmit={async(e)=>{e.preventDefault(); const r=await fetch("/api/staff/expenses",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({category,merchant,amountFils:Number(amount),expenseDate:date})}); const b=await r.json(); if(!r.ok) return setErr(b.error); setMerchant(""); load();}}>
        <select value={category} onChange={e=>setCategory(e.target.value)}><option>Fuel</option><option>Transport</option><option>Site Consumables</option><option>Tools</option><option>Accommodation</option></select>
        <input placeholder="Merchant" value={merchant} onChange={e=>setMerchant(e.target.value)} required />
        <input placeholder="Amount (fils, e.g. 5000 = AED 50)" value={amount} onChange={e=>setAmount(e.target.value)} required />
        <input type="date" value={date} onChange={e=>setDate(e.target.value)} required />
        <input type="file" accept="image/*" capture="user" id="receipt" />
        <button type="submit" style={{minHeight:44}}>Submit Expense</button>
      </form>
      {list.map((x:any)=><p key={x.id}>{x.category} · {x.merchant} · {x.amount_fils} fils · {x.status}</p>)}
    </section>
  );
}
