"use client";
import { use, useEffect, useState } from "react";
import { timeDubai } from "@/lib/format";
import GpsCapture, { type Gps } from "@/app/components/staff/GpsCapture";
import SignaturePad from "@/app/components/staff/SignaturePad";
import AiHelper from "@/app/components/staff/AiHelper";

export default function JobWorkspace({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = use(params);
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [step, setStep] = useState(1);
  const [note, setNote] = useState(""); const [cat, setCat] = useState("Work Performed");
  const [meter, setMeter] = useState(""); const [meterEx, setMeterEx] = useState("");
  const [gps, setGps] = useState<Gps | null>(null); const [gpsEx, setGpsEx] = useState("");
  const [serial, setSerial] = useState("");
  const [haz, setHaz] = useState<any[]>([{item:"Hazard checklist", result:"Pass", notes:""}]);
  const [insp, setInsp] = useState<any>({ item: "", result: "Pass", notes: "" });
  const [fix, setFix] = useState<any>({ symptom: "", tests: "", suspected: "" });
  const [parts, setParts] = useState<any[]>([]);
  const [stage, setStage] = useState("before"); const [caption, setCaption] = useState("");
  const [comp, setComp] = useState<any>({ summary: "", testResults: "", meter: "", outstanding: "", exceptionReason: "" });
  const [sig, setSig] = useState<any>({ signerName: "", designation: "", phone: "", acknowledged: false });
  const [esc, setEsc] = useState<any>({ category: "Missing Parts", diagnostics: "", urgency: "normal", requestedAction: "" });

  async function load() { const r = await fetch(`/api/staff/jobs/${jobId}`); const b = await r.json(); if(!r.ok) return setErr(b.error ?? "Load failed."); setD(b); }
  useEffect(()=>{ load(); },[jobId]);

  async function call(url: string, body: any, okMsg?:string) {
    const r = await fetch(url, { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify(body) });
    const b = await r.json(); if(!r.ok) { setErr(b.error ?? "Failed."); return null; }
    setErr(""); setMsg(okMsg ?? "Saved."); load(); return b;
  }
  async function patch(body: any, okMsg?:string) {
    const r = await fetch(`/api/staff/jobs/${jobId}`, { method:"PATCH", headers:{"content-type":"application/json"}, body: JSON.stringify(body) });
    const b = await r.json(); if(!r.ok) { setErr(b.error ?? "Failed."); return null; }
    setErr(""); setMsg(okMsg ?? "Saved."); load(); return b;
  }

  if (err) return <p role="alert">{err}</p>;
  if (!d) return <p>Loading…</p>;
  const j = d.job;

  return (
    <section>
      <h1>{j.ref}: {j.title}</h1>
      <p>State {j.visit_state} · Priority {j.priority} · Due {timeDubai(j.due_at)} {j.safety_hold && <strong style={{color:"#dc2626"}}>SAFETY HOLD</strong>}</p>
      <AiHelper jobId={jobId} />
      <ol style={{display:"flex",gap:6,flexWrap:"wrap",listStyle:"none",padding:0}}>
        {["Job Details","Do the Work","Record Work & Evidence","Submit Report","Review & Close"].map((l,i)=>(
          <li key={l}><button type="button" onClick={()=>setStep(i+1)} aria-current={step===i+1?"step":undefined} style={{minHeight:44}}>{i+1}. {l}</button></li>
        ))}
      </ol>
      {msg && <p>{msg}</p>}

      {step===1 && (
        <div>
          <h2>1. Job Details & Machine</h2>
          <p>{j.customer} · {j.site_name ?? ""} {j.site_address ?? ""}</p>
          <p>Machine: {j.make} {j.model} · Serial {j.serial} · Engine {j.engine_model ?? "—"} · Meter {j.machine_meter} · Coverage {j.coverage_badge}</p>
          <h3>Maintenance Kit</h3>
          {d.kit.length === 0 && <p>No maintenance kit is linked to this machine.</p>}
          {d.kit.map((k:any)=><p key={k.sku}>{k.kit_name} ({k.interval_hours}-hr): {k.sku} {k.part_name ? `· ${k.part_name}` : ""} × {k.qty} {k.alternative_sku ? `(alt ${k.alternative_sku})` : ""}</p>)}
          <p style={{fontSize:12,color:"#64748b"}}>Part numbers and quantities only. No prices.</p>
          <h3>QR Verification</h3>
          <form onSubmit={async(e)=>{e.preventDefault(); await patch({verifySerial: serial}, "QR verified.");}}>
            <input value={serial} onChange={e=>setSerial(e.target.value)} placeholder="Type / scan serial" required />
            <button type="submit" style={{minHeight:44}}>Verify QR</button>
          </form>
          <h3>Visit & GPS</h3>
          <p style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            <button type="button" onClick={()=>patch({visitState:"ACCEPTED"})}>Accept Job</button>
            <button type="button" onClick={()=>patch({visitState:"TRAVELLING"})}>Start Travel</button>
            <button type="button" onClick={()=>patch({visitState:"ARRIVED", gps, gpsException: gpsEx})}>Arrive (GPS)</button>
          </p>
          <GpsCapture onCapture={setGps} onException={setGpsEx} />
          {gps && <p>GPS: {gps.lat}, {gps.lng} ±{Math.round(gps.accuracy)}m</p>}
        </div>
      )}

      {step===2 && (
        <div>
          <h2>2. Do the Work</h2>
          <button type="button" onClick={()=>patch({safetyHold:!j.safety_hold}, j.safety_hold?"Safety hold cleared.":"Stop Work — Safety Hold set.")} style={{minHeight:44, background:"#dc2626", color:"#fff"}}>{j.safety_hold ? "Clear Safety Hold" : "Stop Work (Safety Hold)"}</button>
          <h3>Safety Readiness Gate</h3>
          {haz.map((h,i)=><div key={i} style={{display:"flex",gap:8,flexWrap:"wrap"}}><input value={h.item} onChange={e=>setHaz(haz.map((x,xi)=>xi===i?{...x,item:e.target.value}:x))} /><select value={h.result} onChange={e=>setHaz(haz.map((x,xi)=>xi===i?{...x,result:e.target.value}:x))}><option>Pass</option><option>Fail</option><option>Needs Attention</option><option>N/A</option></select><input placeholder="notes" value={h.notes} onChange={e=>setHaz(haz.map((x,xi)=>xi===i?{...x,notes:e.target.value}:x))} /></div>)}
          <button type="button" onClick={()=>patch({hazardItems:haz}, "Hazard checklist saved.")}>Save Safety Checklist</button>
          <p><button type="button" onClick={()=>patch({visitState:"IN_PROGRESS"})}>Start Work (IN_PROGRESS)</button></p>
          <h3>Meter Reading</h3>
          <form onSubmit={async(e)=>{e.preventDefault(); await patch({meter, meterException: meterEx || undefined}, "Meter saved.");}}>
            <input type="number" step="0.01" value={meter} onChange={e=>setMeter(e.target.value)} required /> <span>engine hours</span>
            <input placeholder="Exception if lower (audited)" value={meterEx} onChange={e=>setMeterEx(e.target.value)} />
            <button type="submit" style={{minHeight:44}}>Save Meter</button>
          </form>
          <h3>Inspections</h3>
          <form onSubmit={async(e)=>{e.preventDefault(); await call("/api/staff/inspections", {workOrderId: jobId, ...insp}, "Inspection saved.");}}>
            <input placeholder="Item" value={insp.item} onChange={e=>setInsp({...insp,item:e.target.value})} required />
            <select value={insp.result} onChange={e=>setInsp({...insp,result:e.target.value})}><option>Pass</option><option>Fail</option><option>Needs Attention</option><option>N/A</option></select>
            <input placeholder="notes" value={insp.notes} onChange={e=>setInsp({...insp,notes:e.target.value})} />
            <button type="submit" style={{minHeight:44}}>Save Inspection</button>
          </form>
          {d.inspections.map((i:any)=><p key={i.id}>{i.item}: {i.result} {i.fix_id ? "(Fix created)" : ""}</p>)}
          <h3>Fixes</h3>
          <form onSubmit={async(e)=>{e.preventDefault(); await call("/api/staff/fixes", {workOrderId: jobId, ...fix}, "Fix saved.");}}>
            <input placeholder="Symptom" value={fix.symptom} onChange={e=>setFix({...fix,symptom:e.target.value})} required />
            <input placeholder="Tests" value={fix.tests} onChange={e=>setFix({...fix,tests:e.target.value})} />
            <input placeholder="Suspected cause" value={fix.suspected} onChange={e=>setFix({...fix,suspected:e.target.value})} />
            <button type="submit" style={{minHeight:44}}>Save Fix</button>
          </form>
          {d.fixes.map((f:any)=><p key={f.id}>{f.symptom} — {f.status} <button type="button" onClick={()=>call("/api/staff/fixes", {id:f.id,status:"Fixed"})}>Mark Fixed</button></p>)}
        </div>
      )}

      {step===3 && (
        <div>
          <h2>3. Record Work, Parts & Evidence</h2>
          <form onSubmit={async(e)=>{e.preventDefault(); await call("/api/staff/worklogs", {workOrderId: jobId, body: note, category: cat}, "Work log saved."); setNote("");}}>
            <select value={cat} onChange={e=>setCat(e.target.value)}><option>Work Performed</option><option>Labour</option><option>Travel</option><option>Waiting</option><option>Diagnosis</option><option>Parts</option><option>Blocker</option></select>
            <input value={note} onChange={e=>setNote(e.target.value)} placeholder="New log entry" required />
            <button type="submit" style={{minHeight:44}}>Add Work Log</button>
          </form>
          {d.logs.map((l:any)=><p key={l.id}>[{l.category}] {l.body} · {timeDubai(l.at)}</p>)}
          <h3>Parts Usage & Requests</h3>
          <p style={{display:"flex",gap:8,flexWrap:"wrap"}}><input placeholder="SKU" id="psku" /> <input placeholder="Qty" id="pqty" type="number" defaultValue="1" /><button type="button" onClick={async()=>{const s=(document.getElementById("psku") as HTMLInputElement).value; const qv=Number((document.getElementById("pqty") as HTMLInputElement).value); await call("/api/staff/parts", {workOrderId:jobId, sku:s, qty:qv, kind:"Consumed"}, "Part consumed.");}}>Record Consumed</button><button type="button" onClick={async()=>{const s=(document.getElementById("psku") as HTMLInputElement).value; const qv=Number((document.getElementById("pqty") as HTMLInputElement).value); await call("/api/staff/parts", {workOrderId:jobId, sku:s, qty:qv, mode:"request", urgency:"normal"}, "Parts requested.");}}>Request Parts</button></p>
          {d.partsUsage.map((p:any)=><p key={p.id}>{p.sku} x {p.qty} {p.kind}</p>)}
          <h3>Evidence</h3>
          <p><input type="file" accept="image/*" capture="user" id="evi" /> <select value={stage} onChange={e=>setStage(e.target.value)}><option>before</option><option>during</option><option>after</option><option>defect</option><option>test_result</option><option>nameplate</option></select> <input placeholder="caption" value={caption} onChange={e=>setCaption(e.target.value)} /></p>
          <button type="button" style={{minHeight:44}} onClick={async()=>{const f=(document.getElementById("evi") as HTMLInputElement).files?.[0]; if(f){ const up=await fetch("/api/uploads",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:f.name,mime:f.type,sizeBytes:f.size,entityType:"work_order",entityId:jobId})}); const b=await up.json(); if(!up.ok){setErr(b.error);return;} await call("/api/staff/evidence",{workOrderId:jobId, fileId:b.file.id, stage, caption}, "Photo saved.");} else { await call("/api/staff/evidence",{workOrderId:jobId, fileId:"", stage, caption}, "Evidence noted.");}}}>Upload Photo</button>
          {d.evidence.map((e:any)=><p key={e.id}>{e.stage}: {e.caption ?? ""}</p>)}
          <h3>Request Expert Help</h3>
          <form onSubmit={async(e)=>{e.preventDefault(); await call("/api/staff/escalations", {workOrderId: jobId, ...esc}, "Expert help requested.");}}>
            <select value={esc.category} onChange={e=>setEsc({...esc,category:e.target.value})}><option>Specialist Expertise Needed</option><option>Missing Parts</option><option>Special Tools Required</option><option>Site Access Denied</option><option>Customer Approval Needed</option><option>Safety Hazard</option><option>Repeat Unresolved Failure</option></select>
            <input placeholder="Diagnostics attempted" value={esc.diagnostics} onChange={e=>setEsc({...esc,diagnostics:e.target.value})} />
            <button type="submit" style={{minHeight:44}}>Request Help</button>
          </form>
          {d.escalations.map((e:any)=><p key={e.id}>{e.blocker_category} · {e.status}</p>)}
        </div>
      )}

      {step===4 && (
        <div>
          <h2>4. Submit Report & Customer Sign-Off</h2>
          <label style={{display:"block"}}>Summary of work performed<textarea value={comp.summary} onChange={e=>setComp({...comp,summary:e.target.value})} rows={3} style={{width:"100%"}} required /></label>
          <label style={{display:"block"}}>Test results<textarea value={comp.testResults} onChange={e=>setComp({...comp,testResults:e.target.value})} rows={2} style={{width:"100%"}} required /></label>
          <label style={{display:"block"}}>Final meter<input value={comp.meter} onChange={e=>setComp({...comp,meter:e.target.value})} /></label>
          <label style={{display:"block"}}>Outstanding issues<textarea value={comp.outstanding} onChange={e=>setComp({...comp,outstanding:e.target.value})} rows={2} style={{width:"100%"}} /></label>
          <label style={{display:"block"}}>Customer unavailable exception (optional)<input value={comp.exceptionReason} onChange={e=>setComp({...comp,exceptionReason:e.target.value})} placeholder="Reason + photo proof required" /></label>
          <h3>Customer Signature</h3>
          <SignaturePad onDraw={()=>{}} />
          <label style={{display:"block"}}>Representative name<input value={sig.signerName} onChange={e=>setSig({...sig,signerName:e.target.value})} /></label>
          <label style={{display:"block"}}>Designation / Phone<input value={sig.designation} onChange={e=>setSig({...sig,designation:e.target.value})} /></label>
          <label><input type="checkbox" checked={sig.acknowledged} onChange={e=>setSig({...sig,acknowledged:e.target.checked})} /> I acknowledge the technical work described above was completed.</label>
          <p><button type="button" onClick={()=>patch({completion:{...comp, signature:{...sig, signatureFileId:""}}}, "Submitted for Review.")} style={{minHeight:44}}>Submit for Review</button></p>
        </div>
      )}

      {step===5 && (
        <div>
          <h2>5. Review Status & History</h2>
          <p>Status: {j.visit_state}</p>
          {d.escalations.map((e:any)=><p key={e.id}>Escalation: {e.blocker_category} · {e.status}</p>)}
          <p>Work logs: {d.logs.length} · Inspections: {d.inspections.length} · Fixes: {d.fixes.length} · Evidence: {d.evidence.length}</p>
          {j.visit_state==="RETURNED" && <p style={{color:"#dc2626"}}>Returned for correction. See supervisor comments on the report.</p>}
        </div>
      )}
    </section>
  );
}
