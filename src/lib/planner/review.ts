import { monthDays } from "./dates"
import { parseNumber } from "./fields"
import { habitProgress, type Habit } from "./habits"
import { completionRate, type Task } from "./tasks"

/** Lignes du bilan de la semaine : ce qui était prévu, ce qui a été réalisé. */
export const REVIEW_METRICS = ["Heures de révision", "Exercices corrigés", "Tâches terminées", "Candidatures", "Dépenses (€)", "Temps pour moi (h)"] as const

/** Écart réalisé − prévu ; `null` tant que l'une des deux valeurs manque ou n'est pas un nombre. */
export function gap(planned: string | null | undefined, actual: string | null | undefined) {
  const p = parseNumber(planned ?? "")
  const a = parseNumber(actual ?? "")
  return p === null || a === null ? null : Math.round((a - p) * 100) / 100
}

/** Avancement affiché par tranches de 10 % (67 % → 60 %). */
export const stepped = (pct: number) => Math.max(0, Math.min(100, Math.floor(pct / 10) * 10))

/** Tâches terminées sur une période, d'après leur jour prévu. */
export const doneCount = (tasks: Task[], from: string, to: string) =>
  tasks.filter((t) => t.status === "done" && !!t.date && t.date >= from && t.date <= to).length

/**
 * Part des jours d'habitude tenus sur une semaine, face aux objectifs (%) ; chaque habitude compte
 * au plus pour son objectif. `null` sans habitude.
 */
export function habitsRate(habits: Pick<Habit, "checks" | "target">[], days: string[]) {
  const target = habits.reduce((sum, h) => sum + Math.max(1, h.target || 1), 0)
  if (target === 0) return null
  const done = habits.reduce((sum, h) => sum + Math.min(habitProgress(h, days).done, Math.max(1, h.target || 1)), 0)
  return Math.round((done / target) * 1000) / 10
}

/** Taux de réalisation des tâches d'un mois (AAAA-MM), hors N/A. */
export function monthTaskRate(tasks: Task[], month: string) {
  const days = monthDays(month)
  return completionRate(tasks, days[0]!, days[days.length - 1]!)
}
