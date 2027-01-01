import type { CalEvent } from "./calendar"
import { monthOf } from "./dates"
import { parseNumber } from "./fields"
import type { Item } from "./store"

export const EXAM_STATUSES = ["Prévu", "Passé", "Validé"] as const

/** Fiche d'une matière, du cours à l'examen. */
export type Exam = {
  subject: string
  semester?: string | null
  cfu?: number | null
  materials?: string | null
  format?: string | null
  enroll_by?: string | null
  date?: string | null
  time?: string | null
  target?: string | null
  status?: (typeof EXAM_STATUSES)[number] | null
  /** Note sur 30 ; « 30L » pour 30 e lode. */
  grade?: string | null
}

/** Un 30 e lode compte 30 dans la moyenne, sauf réglage contraire. */
export const DEFAULT_LODE = 30

/** « 28 » → 28 ; « 30L » ou « 30 e lode » → la valeur de la mention ; `null` si la note est illisible. */
export function parseGrade(input: string | null | undefined, lodeValue = DEFAULT_LODE) {
  const text = (input ?? "").trim().toLowerCase().replace(/\s+/g, "")
  if (/^30(l|elode|\+)$/.test(text)) return { value: lodeValue, lode: true }
  const n = parseNumber(text)
  return n !== null && n > 0 && n <= 30 ? { value: n, lode: false } : null
}

/**
 * Moyenne pondérée : somme des notes × CFU, divisée par les CFU des mêmes examens. Seuls comptent
 * les examens validés dont la note et les crédits sont positifs ; sans eux, la moyenne reste vide.
 */
export function average(exams: Exam[], lodeValue = DEFAULT_LODE) {
  let products = 0
  let cfu = 0
  let validatedCfu = 0
  let lodes = 0
  for (const exam of exams) {
    if (exam.status !== "Validé") continue
    const credits = Number(exam.cfu) > 0 ? Number(exam.cfu) : 0
    validatedCfu += credits
    const grade = parseGrade(exam.grade, lodeValue)
    if (!grade) continue
    if (grade.lode) lodes++
    products += grade.value * credits
    cfu += credits
  }
  return { products, cfu, validatedCfu, lodes, average: cfu > 0 ? Math.round((products / cfu) * 10) / 10 : null }
}

/** Échéances d'examen reportées dans le calendrier : inscription et épreuve. */
export function examEvents(exams: Item<Exam>[]): Item<CalEvent>[] {
  return exams.flatMap((exam) => {
    const make = (prefix: string, title: string, date: string, start?: string | null): Item<CalEvent> => ({
      ...exam,
      id: `${prefix}:${exam.id}`,
      kind: "event",
      data: { title, date, start: start ?? undefined, category: "Examen" },
    })
    return [
      ...(exam.data.date ? [make("exam", `Examen : ${exam.data.subject}`, exam.data.date, exam.data.time)] : []),
      ...(exam.data.enroll_by && exam.data.status !== "Validé" ? [make("enroll", `Inscription avant ce soir : ${exam.data.subject}`, exam.data.enroll_by)] : []),
    ]
  })
}

/** Un rendez-vous déduit d'une fiche (examen) : il se modifie depuis sa fiche, pas depuis le calendrier. */
export const isDerived = (id: string) => id.includes(":")

/** Séance de révision : ce qui était prévu, ce qui a été fait. */
export type Session = { date?: string | null; course: string; planned?: number | null; actual?: number | null }

/** Total par mois (« 2027-03 ») d'une valeur datée. */
function byMonth<T>(rows: T[], date: (row: T) => string | null | undefined, value: (row: T) => number) {
  const totals: Record<string, number> = {}
  for (const row of rows) {
    const day = date(row)
    const amount = value(row)
    if (day && amount > 0) totals[monthOf(day)] = (totals[monthOf(day)] ?? 0) + amount
  }
  return totals
}

/** Heures réellement étudiées par mois, d'après les séances. */
export const studyHoursByMonth = (sessions: Session[]) =>
  Object.fromEntries(Object.entries(byMonth(sessions, (s) => s.date, (s) => Number(s.actual) || 0)).map(([month, minutes]) => [month, Math.round((minutes / 60) * 10) / 10]))

/** CFU acquis par mois : examens validés, au mois de l'épreuve. */
export const cfuByMonth = (exams: Exam[]) => byMonth(exams.filter((e) => e.status === "Validé"), (e) => e.date, (e) => Number(e.cfu) || 0)

/** Niveaux d'autonomie d'une compétence. */
export const SKILL_LEVELS = ["À évaluer", "Avec de l'aide", "Seule", "Je peux l'expliquer"] as const
export const SUGGESTED_SKILLS = [
  { tool: "Python", exercise: "Nettoyer des données et tracer une distribution." },
  { tool: "R", exercise: "Estimer un modèle et interpréter un coefficient." },
  { tool: "SQL", exercise: "Joindre deux tables et vérifier les doublons." },
  { tool: "Excel", exercise: "Construire un tableau croisé et vérifier un total." },
] as const

export const APPLICATION_STATUSES = ["À préparer", "Envoyée", "Entretien", "Offre reçue", "Refusée", "Sans réponse"] as const
/** Une candidature attend encore une relance tant qu'elle est envoyée ou en entretien. */
export const needsFollowUp = (a: { status?: string | null; follow_up?: string | null }, day: string) =>
  !!a.follow_up && a.follow_up <= day && (a.status === "Envoyée" || a.status === "Entretien")
