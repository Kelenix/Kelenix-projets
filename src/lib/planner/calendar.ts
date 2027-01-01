import { addDays, addMonths } from "./dates"
import type { Item } from "./store"
import type { Repeat } from "./tasks"

/** Rendez-vous du calendrier. Sans heure de début, il dure toute la journée. */
export type CalEvent = {
  title: string
  date: string
  start?: string | null
  end?: string | null
  place?: string | null
  category?: string | null
  repeat?: Repeat | null
  /** Dernier jour de la série (compris). */
  until?: string | null
  /** Jours retirés de la série. */
  skip?: string[]
  reminder?: boolean
  notes?: string | null
}

export const EVENT_CATEGORIES = ["Cours", "Examen", "Travail", "Client", "Contenu", "Rendez-vous", "Activité", "Personnel", "Famille et amis", "Santé"] as const

/** Un rendez-vous placé sur un jour : une série en produit un par jour concerné. */
export type Occurrence = { id: string; date: string; event: CalEvent }

/** Sécurité : une série sans fin ne produit jamais plus d'occurrences que cela par calcul. */
const MAX_OCCURRENCES = 800

/** Jours où un rendez-vous a lieu entre deux dates (comprises). */
export function occurrenceDates(event: CalEvent, from: string, to: string) {
  const last = event.until && event.until < to ? event.until : to
  const dates: string[] = []
  for (let n = 0; n < MAX_OCCURRENCES; n++) {
    // Chaque occurrence part de la date d'origine : une série mensuelle du 31 retrouve le 31 après février.
    const date = !event.repeat || n === 0 ? event.date : event.repeat === "daily" ? addDays(event.date, n) : event.repeat === "weekly" ? addDays(event.date, 7 * n) : addMonths(event.date, n)
    if (date > last) break
    if (date >= from && !event.skip?.includes(date)) dates.push(date)
    if (!event.repeat) break
  }
  return dates
}

const byTime = (a: Occurrence, b: Occurrence) =>
  a.date.localeCompare(b.date) || (a.event.start ?? "").localeCompare(b.event.start ?? "") || a.event.title.localeCompare(b.event.title, "fr")

/** Tous les rendez-vous d'une période, séries dépliées, dans l'ordre. */
export function expand(events: Item<CalEvent>[], from: string, to: string): Occurrence[] {
  return events
    .flatMap(({ id, data }) => occurrenceDates(data, from, to).map((date) => ({ id, date, event: data })))
    .sort(byTime)
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** Plage horaire en minutes ; sans heure de fin, un rendez-vous dure une heure. `null` pour une journée entière. */
function span(event: CalEvent) {
  if (!event.start) return null
  const start = minutes(event.start)
  const end = event.end && minutes(event.end) > start ? minutes(event.end) : start + 60
  return [start, end] as const
}

/** Clé d'une occurrence (rendez-vous + jour). */
export const occurrenceKey = (o: Pick<Occurrence, "id" | "date">) => `${o.id}@${o.date}`

/** Occurrences dont les horaires se chevauchent avec un autre rendez-vous du même jour. */
export function conflicts(occurrences: Occurrence[]) {
  const keys = new Set<string>()
  occurrences.forEach((a, i) => {
    const sa = span(a.event)
    if (!sa) return
    for (const b of occurrences.slice(i + 1)) {
      const sb = span(b.event)
      if (b.date !== a.date || !sb || sa[0] >= sb[1] || sb[0] >= sa[1]) continue
      keys.add(occurrenceKey(a))
      keys.add(occurrenceKey(b))
    }
  })
  return keys
}

/** Retire un jour d'une série. */
export const skipOccurrence = (event: CalEvent, date: string): CalEvent => ({ ...event, skip: [...(event.skip ?? []), date].sort() })

/**
 * Modifie une seule occurrence d'une série : le jour est retiré de la série et devient un
 * rendez-vous à part, sans répétition.
 */
export function detachOccurrence(event: CalEvent, date: string, changes: Partial<CalEvent>): { series: CalEvent; single: CalEvent } {
  return {
    series: skipOccurrence(event, date),
    single: { ...event, ...changes, date: changes.date ?? date, repeat: null, until: null, skip: [] },
  }
}

/** « 09:00 – 10:30 », « 09:00 » ou « Toute la journée ». */
export function timeLabel(event: CalEvent) {
  if (!event.start) return "Toute la journée"
  return event.end ? `${event.start} – ${event.end}` : event.start
}

/** Question de réflexion de chaque mois (janvier → décembre). */
export const MONTH_QUESTIONS = [
  "Quelle petite habitude rendrait mes journées de cours plus faciles ?",
  "Sur quel chapitre ai-je le plus progressé grâce à mes exercices ?",
  "Quel résultat des trois derniers mois mérite que je m'y attarde ?",
  "Quelle compétence ai-je utilisée dans une situation réelle ?",
  "Qu'est-ce qui m'a aidée à rester concentrée quand j'avais peu de temps ?",
  "À mi-parcours, quel objectif ai-je envie de revoir ?",
  "Quel projet puis-je expliquer plus clairement aujourd'hui ?",
  "Quel moment de repos m'a fait du bien ?",
  "Quelle organisation me permet de protéger mes heures de révision ?",
  "Quelle difficulté ai-je appris à résoudre par moi-même ?",
  "Quelle démarche professionnelle ai-je envie de poursuivre ?",
  "Quelle réussite de cette année ai-je envie de célébrer ?",
] as const
