export type Habit = {
  name: string
  domain?: string | null
  /** Nombre de jours visé par semaine (1 à 7). */
  target: number
  /** Jours où l'habitude a été tenue (AAAA-MM-JJ). */
  checks?: string[]
  archived?: boolean
}

/** Intitulés proposés au départ ; chacun reste modifiable. */
export const SUGGESTED_HABITS = [
  "Réviser sans téléphone",
  "Coder ou pratiquer",
  "Lire quelques pages",
  "Bouger ou marcher",
  "Respecter mon coucher",
  "Prier ou méditer",
  "Prendre du temps pour moi",
]

/**
 * Avancement d'une habitude sur une semaine : jours tenus, pourcentage de la cible (au dixième) et
 * pourcentage de la barre, limité à 100 % (le nombre réel de jours reste affiché à côté).
 */
export function habitProgress(habit: Pick<Habit, "checks" | "target">, days: string[]) {
  const done = days.filter((d) => habit.checks?.includes(d)).length
  const target = Math.max(1, habit.target || 1)
  const pct = Math.round((done / target) * 1000) / 10
  return { done, target, pct, bar: Math.min(100, pct) }
}

/** Coche ou décoche un jour. */
export function toggleCheck(checks: string[] = [], day: string) {
  return checks.includes(day) ? checks.filter((d) => d !== day) : [...checks, day].sort()
}
