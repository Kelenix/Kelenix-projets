/**
 * Minuteur (rituel du matin, séances de révision) : un compte à rebours qui se met en pause et
 * reprend. L'état ne contient que des instants : il reste juste après un changement de page ou un
 * rechargement.
 */
export type Timer = {
  /** Durée totale, en secondes. */
  total: number
  /** Secondes écoulées avant la dernière reprise. */
  elapsed: number
  /** Instant (ms) de la dernière reprise ; `null` en pause ou à l'arrêt. */
  startedAt: number | null
}

export const newTimer = (minutes: number): Timer => ({ total: minutes * 60, elapsed: 0, startedAt: null })

export const isRunning = (t: Timer) => t.startedAt !== null

/** Secondes écoulées, pauses déduites. */
export function elapsed(t: Timer, now: number) {
  const running = t.startedAt === null ? 0 : Math.max(0, Math.floor((now - t.startedAt) / 1000))
  return Math.min(t.total, t.elapsed + running)
}

export const remaining = (t: Timer, now: number) => t.total - elapsed(t, now)

export const start = (t: Timer, now: number): Timer => (t.startedAt === null ? { ...t, startedAt: now } : t)

export const pause = (t: Timer, now: number): Timer => ({ ...t, elapsed: elapsed(t, now), startedAt: null })

/** Étape en cours d'un minuteur découpé en étapes (durées en minutes). */
export function stepIndex(minutes: readonly number[], elapsedSeconds: number) {
  let end = 0
  for (let i = 0; i < minutes.length; i++) {
    end += minutes[i]! * 60
    if (elapsedSeconds < end) return i
  }
  return minutes.length - 1
}

/** Passe à l'étape suivante : le temps restant de l'étape en cours est considéré comme écoulé. */
export function skipStep(t: Timer, minutes: readonly number[], now: number): Timer {
  const current = stepIndex(minutes, elapsed(t, now))
  const end = minutes.slice(0, current + 1).reduce((sum, m) => sum + m * 60, 0)
  return { ...t, elapsed: Math.min(t.total, end), startedAt: t.startedAt === null ? null : now }
}

/** 754 → « 12:34 ». */
export function formatClock(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
}

/** Rituel du matin : quatre étapes, 15 minutes en tout. */
export const RITUAL_STEPS = [
  { minutes: 2, label: "Mon résumé", action: "Je relis mes rendez-vous, mes retards et mon budget." },
  { minutes: 5, label: "Mails et marques", action: "Je réponds aux urgences et je date mes relances." },
  { minutes: 5, label: "Cours et contenu", action: "Je choisis un exercice ou une publication à préparer." },
  { minutes: 3, label: "Priorités et gratitude", action: "Je choisis trois actions et je note un motif de gratitude." },
] as const
export const RITUAL_MINUTES = RITUAL_STEPS.reduce((sum, s) => sum + s.minutes, 0)
