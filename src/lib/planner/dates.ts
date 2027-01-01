/**
 * Dates de l'agenda personnel : jours au format AAAA-MM-JJ, fuseau Europe/Rome, semaine du lundi
 * au dimanche. Les calculs se font en UTC pour ne jamais dépendre du changement d'heure.
 */
export const TIME_ZONE = "Europe/Rome"

const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(Date.UTC(y!, m! - 1, d ?? 1))
}
const toISO = (d: Date) => d.toISOString().slice(0, 10)

/** Jour courant à Rome. */
export function today(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE }).format(now)
}

/** Heure courante à Rome, sur 24 h (HH:MM). */
export function currentTime(now = new Date()) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false }).format(now)
}

export function addDays(iso: string, days: number) {
  const d = parse(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return toISO(d)
}

/** Ajoute des mois en gardant le jour, ramené au dernier jour du mois s'il n'existe pas (31 → 30). */
export function addMonths(iso: string, months: number) {
  const d = parse(iso)
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + months)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, last))
  return toISO(d)
}

/** Lundi = 0 … dimanche = 6. */
export const weekdayIndex = (iso: string) => (parse(iso).getUTCDay() + 6) % 7

/** Lundi de la semaine du jour donné. */
export const weekStart = (iso: string) => addDays(iso, -weekdayIndex(iso))

/** Les sept jours de la semaine, du lundi au dimanche. */
export const weekDays = (iso: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(iso), i))

/** Mois (AAAA-MM) d'un jour. */
export const monthOf = (iso: string) => iso.slice(0, 7)

/** Jours d'un mois (AAAA-MM). */
export function monthDays(month: string) {
  const first = `${month}-01`
  const count = parse(addMonths(first, 1)).getTime() - parse(first).getTime()
  return Array.from({ length: Math.round(count / 86_400_000) }, (_, i) => addDays(first, i))
}

export const DAY_NAMES = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"] as const
export const DAY_SHORT = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"] as const
export const MONTH_NAMES = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
] as const

/** jj/mm/aaaa. */
export function formatDate(iso: string | null | undefined) {
  if (!iso) return ""
  const [y, m, d] = iso.split("-")
  return `${d}/${m}/${y}`
}

/** « vendredi 1 janvier 2027 ». */
export function formatLong(iso: string) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(parse(iso))
}

/** « 4 au 10 janvier 2027 » pour la semaine d'un jour. */
export function formatWeek(iso: string) {
  const days = weekDays(iso)
  return `Du ${formatDate(days[0])} au ${formatDate(days[6])}`
}

/** « Janvier 2027 » pour un mois AAAA-MM. */
export function formatMonth(month: string) {
  const [y, m] = month.split("-").map(Number)
  return `${MONTH_NAMES[m! - 1]} ${y}`
}
