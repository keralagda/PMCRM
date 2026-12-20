"use client";
import { useEffect, useState } from "react";
export default function OnlineStatus() {
  const [onLine, setOnLine] = useState(true);
  useEffect(() => {
    setOnLine(navigator.onLine);
    const on = () => setOnLine(true);
    const off = () => setOnLine(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return <p aria-live="polite" style={{ fontSize: 12 }}>{onLine ? "Online" : "Offline — changes are saved on device until sync"}</p>;
}
