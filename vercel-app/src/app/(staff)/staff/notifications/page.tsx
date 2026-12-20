"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { timeDubai } from "@/lib/format";
export default function Notifications() {
  const [items, setItems] = useState<any[]>([]); const [unread, setUnread] = useState(0); const [err, setErr] = useState("");
  async function load() { const r = await fetch("/api/staff/notifications"); const b = await r.json(); if(b.error) return setErr(b.error); setItems(b.notifications); setUnread(b.unread); }
  useEffect(()=>{load();},[]);
  if (err) return <p role="alert">{err}</p>;
  return <section><h1>Notifications ({unread} unread)</h1><button type="button" onClick={async()=>{await fetch("/api/staff/notifications",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({markAll:true})}); load();}}>Mark all read</button>{items.map((n:any)=><p key={n.id}>{n.is_read?"":"• "}<strong>{n.title}</strong> {n.body} · {timeDubai(n.created_at)} {n.href && <Link href={n.href}>Open</Link>}</p>)}</section>;
}
