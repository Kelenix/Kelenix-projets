"use client"

import { Check as CheckIcon, Pause, Play, RotateCcw, SkipForward, Sunrise } from "lucide-react"
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  elapsed,
  formatClock,
  isRunning,
  newTimer,
  pause,
  remaining,
  RITUAL_MINUTES,
  RITUAL_STEPS,
  skipStep,
  start,
  stepIndex,
  type Timer,
} from "@/lib/planner/timer"
import { cn } from "@/lib/utils"
import { useDoc, useToday } from "./data"
import { Card } from "./ui"

const STORAGE_KEY = "planner-ritual"
const STEP_MINUTES = RITUAL_STEPS.map((s) => s.minutes)

type Ritual = { timer: Timer; update: (next: Timer) => void }
const Context = createContext<Ritual | null>(null)

/** Minuteur mémorisé dans le navigateur : un rechargement en cours de rituel ne le remet pas à zéro. */
function stored(day: string): Timer {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as { day: string; timer: Timer } | null
    if (saved?.day === day && saved.timer.total === RITUAL_MINUTES * 60) return saved.timer
  } catch {
    // Mémoire du navigateur indisponible ou illisible : le rituel repart de zéro.
  }
  return newTimer(RITUAL_MINUTES)
}

/** Le minuteur du rituel vit au-dessus des rubriques : il continue quand on change de page. */
export function RitualProvider({ children }: { children: ReactNode }) {
  const day = useToday()
  const [state, setState] = useState(() => ({ day, timer: stored(day) }))
  // Un nouveau jour commence avec un minuteur neuf.
  const timer = state.day === day ? state.timer : newTimer(RITUAL_MINUTES)
  const update = useCallback(
    (next: Timer) => {
      setState({ day, timer: next })
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ day, timer: next }))
      } catch {
        // Sans mémoire du navigateur, le minuteur reste valable jusqu'au rechargement.
      }
    },
    [day]
  )
  const value = useMemo(() => ({ timer, update }), [timer, update])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/** Instant courant, rafraîchi chaque seconde tant que `active`. */
export function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [active])
  return now
}

/** Rituel du matin : quatre étapes, quinze minutes, avec pause, reprise et passage à la suite. */
export function RitualCard({ delay }: { delay?: number }) {
  const ritual = useContext(Context)
  if (!ritual) throw new Error("RitualCard doit être utilisé dans RitualProvider")
  const { timer, update } = ritual
  const day = useToday()
  const [doc, setDoc] = useDoc<{ ritual_done: boolean }>("day", day)
  const running = isRunning(timer)
  const ticking = useNow(running)
  // À l'arrêt, le temps affiché ne dépend d'aucune horloge.
  const now = running ? Math.max(ticking, timer.startedAt ?? 0) : 0
  const spent = elapsed(timer, now)
  const left = remaining(timer, now)
  const current = stepIndex(STEP_MINUTES, spent)
  const started = spent > 0 || running
  const finished = left === 0

  const finish = () => {
    update(newTimer(RITUAL_MINUTES))
    setDoc({ ritual_done: true })
  }

  return (
    <Card
      title="Mon rituel du matin"
      tone="jaune"
      icon={<Sunrise />}
      delay={delay}
      description={`${RITUAL_MINUTES} minutes pour bien commencer la journée`}
      actions={doc.ritual_done && <span className="flex items-center gap-1 text-xs font-medium text-success"><CheckIcon className="size-3.5" /> Fait aujourd&apos;hui</span>}
    >
      <div className="grid items-center gap-5 md:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-3">
          <div
            role="timer"
            aria-label="Temps restant du rituel"
            className="relative grid size-36 place-items-center rounded-full"
            style={{ background: `conic-gradient(var(--pl-rose) ${(spent / timer.total) * 360}deg, var(--muted) 0deg)` }}
          >
            <div className="grid size-28 place-items-center rounded-full bg-card">
              <span className="font-display text-3xl font-semibold text-pl-prune tabular-nums">{formatClock(left)}</span>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {finished ? (
              <Button onClick={finish}>
                <CheckIcon /> Terminer
              </Button>
            ) : running ? (
              <Button onClick={() => update(pause(timer, Date.now()))}>
                <Pause /> Pause
              </Button>
            ) : (
              <Button onClick={() => update(start(timer, Date.now()))}>
                <Play /> {started ? "Reprendre" : "Démarrer"}
              </Button>
            )}
            {started && !finished && (
              <>
                <Button variant="outline" onClick={() => update(skipStep(timer, STEP_MINUTES, Date.now()))}>
                  <SkipForward /> Passer
                </Button>
                <Button variant="outline" onClick={finish}>
                  <CheckIcon /> Terminer
                </Button>
              </>
            )}
            {started && (
              <Button variant="ghost" onClick={() => update(newTimer(RITUAL_MINUTES))}>
                <RotateCcw /> Recommencer
              </Button>
            )}
          </div>
        </div>
        <ol className="grid gap-2 sm:grid-cols-2">
          {RITUAL_STEPS.map((step, i) => {
            const active = started && !finished && i === current
            const done = started && (finished || i < current)
            return (
              <li
                key={step.label}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "rounded-xl border p-3 transition-colors",
                  active ? "border-pl-rose bg-pl-rose-soft" : done ? "border-transparent bg-pl-sauge-soft" : "bg-card"
                )}
              >
                <p className="flex items-center justify-between gap-2 text-sm font-semibold text-pl-prune">
                  {step.label}
                  <span className="text-xs font-medium text-pl-prune/70">{done ? "Fait" : `${step.minutes} min`}</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{step.action}</p>
              </li>
            )
          })}
        </ol>
      </div>
    </Card>
  )
}
