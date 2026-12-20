"use client";
import { useRef } from "react";
export default function SignaturePad({ onDraw }: { onDraw: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  function pos(e: React.PointerEvent) {
    const c = ref.current!; const r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  return (
    <canvas ref={ref} width={500} height={160} style={{ border: "1px solid #94a3b8", width: "100%", touchAction: "none", background: "#fff" }}
      onPointerDown={(e) => { drawing.current = true; const c = ref.current!; c.setPointerCapture(e.pointerId); const p = pos(e); const ctx = c.getContext("2d")!; ctx.beginPath(); ctx.moveTo(p.x, p.y); }}
      onPointerMove={(e) => { if (!drawing.current) return; const p = pos(e); const ctx = ref.current!.getContext("2d")!; ctx.lineTo(p.x, p.y); ctx.stroke(); onDraw(); }}
      onPointerUp={() => { drawing.current = false; }} aria-label="Customer signature pad" />
  );
}
