"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { ExperienceLevel } from "@/lib/format";

const Ctx = createContext<{ level: ExperienceLevel; setLevel: (l: ExperienceLevel) => void; dark: boolean; setDark: (d: boolean) => void }>({ level: "standard", setLevel: () => {}, dark: false, setDark: () => {} });

export const useExperience = () => useContext(Ctx);

export function ExperienceProvider({ children }: { children: ReactNode }) {
  const [level, setLevel] = useState<ExperienceLevel>("standard");
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const l = localStorage.getItem("pl-experience") as ExperienceLevel | null;
    if (l) setLevel(l);
    const t = localStorage.getItem("pl-theme");
    if (t === "dark") setDark(true);
    else if (t === "light") setDark(false);
  }, []);

  useEffect(() => {
    localStorage.setItem("pl-experience", level);
  }, [level]);

  useEffect(() => {
    localStorage.setItem("pl-theme", dark ? "dark" : "light");
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);

  return <Ctx.Provider value={{ level, setLevel, dark, setDark }}>{children}</Ctx.Provider>;
}
