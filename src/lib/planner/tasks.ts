import { addDays, addMonths } from "./dates"

export type TaskStatus = "todo" | "done" | "na"
export type Repeat = "" | "daily" | "weekly" | "monthly"

export type Task = {
  title: string
  domain?: string | null
  /** Jour prévu actuel : change à chaque report. */
  date?: string | null
  /** Échéance initiale : conservée quand la tâche est reportée. */
  due?: string | null
  /** Durée prévue, en minutes. */
  duration?: number | null
  notes?: string | null
  repeat?: Repeat
  /** Priorité du jour (trois au maximum). */
  star?: boolean
  status: TaskStatus
  done_at?: string | null
  /** Historique des reports. */
  history?: { at: string; from: string | null; to: string }[]
  archived?: boolean
}

export const MAX_PRIORITIES = 3
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = { todo: "À faire", done: "Fait", na: "N/A" }
export const REPEAT_LABELS: Record<Repeat, string> = { "": "Aucune", daily: "Chaque jour", weekly: "Chaque semaine", monthly: "Chaque mois" }
export const DOMAINS = ["Études", "Data science", "Carrière", "Finances", "Activité", "Contenu", "Foi et bien-être", "Vie personnelle"] as const

/** Priorités du jour : tâches ouvertes marquées d'une étoile. */
export const priorities = <T extends { data: Task }>(tasks: T[]) => tasks.filter((t) => t.data.star && isOpen(t.data))

/** Une étoile de plus est-elle possible sans en retirer une ? */
export const canStar = (tasks: { data: Task }[]) => priorities(tasks).length < MAX_PRIORITIES

export const isOpen = (task: Task) => task.status === "todo" && !task.archived

/** En retard : encore ouverte alors que son jour prévu est passé. */
export const isLate = (task: Task, today: string) => isOpen(task) && !!task.date && task.date < today

/**
 * Reporte une tâche à un autre jour : le jour prévu change, l'échéance initiale est conservée et
 * le report est noté dans l'historique.
 */
export function reschedule(task: Task, to: string, at: string): Task {
  if (task.date === to) return task
  return {
    ...task,
    date: to,
    due: task.due ?? task.date ?? null,
    history: [...(task.history ?? []), { at, from: task.date ?? null, to }],
  }
}

/**
 * Taux de réalisation (%) : tâches terminées ÷ tâches prévues sur la période, d'après leur jour prévu
 * actuel, hors N/A. Arrondi au dixième. `null` quand aucune tâche n'est admissible.
 */
export function completionRate(tasks: Task[], from: string, to: string) {
  const planned = tasks.filter((t) => !!t.date && t.date >= from && t.date <= to && t.status !== "na")
  if (planned.length === 0) return null
  return Math.round((planned.filter((t) => t.status === "done").length / planned.length) * 1000) / 10
}

/** Prochaine occurrence d'une tâche répétée, créée quand l'occurrence courante est terminée. */
export function nextOccurrence(task: Task): Task | null {
  if (!task.repeat || !task.date) return null
  const date = task.repeat === "daily" ? addDays(task.date, 1) : task.repeat === "weekly" ? addDays(task.date, 7) : addMonths(task.date, 1)
  return { ...task, date, due: date, status: "todo", done_at: null, star: false, history: [] }
}

/** Ordre d'affichage : priorités d'abord, puis par jour prévu (sans date en dernier), puis par titre. */
export function compareTasks(a: Task, b: Task) {
  return (
    Number(!!b.star) - Number(!!a.star) ||
    (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
    a.title.localeCompare(b.title, "fr")
  )
}
