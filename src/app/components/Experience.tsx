import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import type { ExperienceLevel } from '../../shared/types'

// Adaptive Experience (prompt section 3): decoupled from security roles.
// Stored locally so it works before the server settings load; the server
// copy in Field Settings is the shared default.
type Ctx = { level: ExperienceLevel; theme: 'light' | 'dark'; setLevel: (l: ExperienceLevel) => void; toggleTheme: () => void; show: (min: ExperienceLevel) => boolean }
const order: ExperienceLevel[] = ['basic', 'standard', 'advanced', 'architect']
const C = createContext<Ctx>({ level: 'standard', theme: 'light', setLevel: () => {}, toggleTheme: () => {}, show: () => true })
export const useExperience = () => useContext(C)

export function ExperienceProvider({ children }: { children: ReactNode }) {
  const [level, setLevelState] = useState<ExperienceLevel>(() => (localStorage.getItem('pl-level') as ExperienceLevel) || 'standard')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('pl-theme') as 'light' | 'dark') || 'light')
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('pl-theme', theme) }, [theme])
  useEffect(() => { localStorage.setItem('pl-level', level) }, [level])
  return <C.Provider value={{ level, theme, setLevel: setLevelState, toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), show: (min) => order.indexOf(level) >= order.indexOf(min) }}>{children}</C.Provider>
}
