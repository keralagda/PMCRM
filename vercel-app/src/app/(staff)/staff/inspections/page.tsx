"use client";
import { useState } from "react";
export default function Inspections() {
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  return (
    <section>
      <h1>Inspections</h1>
      <p>Use the 5-step job workspace for checklist items. Failed items auto-create Fix items.</p>
      <p>Open a job from <a href="/staff/jobs">My Jobs</a> to run inspections.</p>
      {msg && <p>{msg}</p>}{err && <p role="alert">{err}</p>}
    </section>
  );
}
