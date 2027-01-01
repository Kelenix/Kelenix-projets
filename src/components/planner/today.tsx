"use client"

import { CalendarDays, CalendarHeart, Feather, Flag, Plus, Sparkles, Star, SunMedium } from "lucide-react"
import { Button } from "@/components/ui/button"
import { addDays, formatLong, weekDays } from "@/lib/planner/dates"
import { habitProgress, toggleCheck } from "@/lib/planner/habits"
import { compareTasks, isLate, isOpen, MAX_PRIORITIES, priorities } from "@/lib/planner/tasks"
import { formatEuros } from "@/lib/planner/fields"
import { useMonthAvailable } from "./budget"
import type { Settings } from "./settings"
import { DayEvents, useEventActions, useOccurrences } from "./calendar"
import { useDoc, useItems, usePlanner, useToday } from "./data"
import { useHabits } from "./habits"
import { RitualCard } from "./ritual"
import { QuickAdd, TaskList, TaskRow, useTaskActions } from "./tasks"
import { AutoText, Bar, Card, Check, EmptyState, Stat } from "./ui"

type Day = { ritual_done: boolean; gratitude: string; postpone: string }

type Target = "taches" | "habitudes" | "calendrier" | "budget" | "messages" | "journal"

/** `pages` : rubriques disponibles autour de l'accueil (toutes par défaut) ; ce qui renvoie à une rubrique absente n'est pas affiché. */
export function TodayPage({ settings, go, pages }: { settings: Settings; go: (page: Target) => void; pages?: readonly Target[] }) {
  const { name } = settings
  const has = (page: Target) => !pages || pages.includes(page)
  const link = (page: Target) => (has(page) ? () => go(page) : undefined)
  const today = useToday()
  const { patch } = usePlanner()
  const { actions, dialogs, tasks } = useTaskActions()
  const habits = useHabits()
  const [day, setDay] = useDoc<Day>("day", today)

  const sorted = [...tasks].sort((a, b) => compareTasks(a.data, b.data))
  const starred = priorities(sorted)
  const late = sorted.filter((t) => isLate(t.data, today))
  const todays = sorted.filter((t) => t.data.date === today && !t.data.archived && !(t.data.star && isOpen(t.data)))
  const openToday = sorted.filter((t) => isOpen(t.data) && t.data.date === today)
  const doneToday = sorted.filter((t) => t.data.status === "done" && t.data.date === today)
  const upcoming = sorted.filter((t) => isOpen(t.data) && !!t.data.date && t.data.date > today && t.data.date <= addDays(today, 7))
  const habitsToday = habits.filter((h) => h.data.checks?.includes(today)).length
  const week = weekDays(today)
  const available = useMonthAvailable()
  const relances = useItems<{ follow_up?: string; done?: boolean }>("message").filter((m) => !m.data.done && m.data.follow_up && m.data.follow_up <= today).length
  const [yesterday] = useDoc<{ tomorrow: string }>("journal", addDays(today, -1))
  const { actions: events, dialog: eventDialog } = useEventActions()
  const { list: appointments } = useOccurrences(today, today)

  return (
    <div className="space-y-5">
      <header className="pl-rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-pl-rose-soft via-card to-pl-lilas-soft p-5 shadow-sm sm:p-7">
        <Sparkles aria-hidden className="absolute top-4 right-5 size-16 text-pl-rose/40" />
        <p className="text-sm font-medium text-pl-prune/70 first-letter:uppercase">{formatLong(today)}</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-pl-prune sm:text-5xl">Bonjour {name}</h1>
        <p className="mt-1 text-sm text-pl-prune/80">Une chose à la fois : je choisis ce qui compte aujourd&apos;hui.</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7">
          <Stat label="Rendez-vous" value={appointments.length} tone="prune" hint={appointments.find((o) => o.event.start)?.event.start ? `Premier à ${appointments.find((o) => o.event.start)!.event.start}` : appointments.length ? "Aujourd'hui" : "Rien de prévu"} onClick={link("calendrier")} />
          <Stat label="À faire aujourd'hui" value={openToday.length} tone="lilas" hint={doneToday.length ? `${doneToday.length} déjà faite${doneToday.length > 1 ? "s" : ""}` : openToday.length ? "C'est parti" : "Rien de prévu"} onClick={link("taches")} />
          <Stat label="En retard" value={late.length} tone="rose" hint={late.length ? "À ramener ou à reporter" : "Rien en retard"} onClick={link("taches")} />
          {has("habitudes") && <Stat label="Habitudes du jour" value={`${habitsToday}/${habits.length}`} tone="sauge" hint="Cochées aujourd'hui" onClick={link("habitudes")} />}
          {has("messages") && <Stat label="Relances à faire" value={relances} tone="lilas" hint={relances ? "Messages à reprendre" : "Rien de prévu"} onClick={link("messages")} />}
          <Stat label="Rituel du matin" value={day.ritual_done ? "Fait" : "À faire"} tone="jaune" hint="15 minutes" />
          {settings.home_budget && available !== null && <Stat label="Reste ce mois" value={formatEuros(available)} tone={available < 0 ? "rose" : "sauge"} hint="Budget : solde moins épargne" onClick={link("budget")} />}
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
        <div className="min-w-0 space-y-5">
          <RitualCard delay={1} />

          <Card
            title="Mes rendez-vous"
            tone="lilas"
            icon={<CalendarDays />}
            delay={2}
            actions={
              <>
                <Button variant="outline" size="sm" onClick={() => go("calendrier")}>
                  Calendrier
                </Button>
                <Button size="sm" onClick={() => events.add(today)}>
                  <Plus /> Rendez-vous
                </Button>
              </>
            }
          >
            <DayEvents day={today} actions={events} empty="Aucun rendez-vous aujourd'hui." />
          </Card>

          <Card title="Mes trois priorités" tone="jaune" icon={<Star />} delay={2} description={`${starred.length} sur ${MAX_PRIORITIES} choisies`}>
            <div className="space-y-3">
              {starred.length > 0 && (
                <ul className="space-y-2">
                  {starred.map((task) => (
                    <TaskRow key={task.id} task={task} actions={actions} />
                  ))}
                </ul>
              )}
              {starred.length < MAX_PRIORITIES ? (
                <QuickAdd
                  label="Ajouter une priorité"
                  placeholder={starred.length ? "Ajouter une autre priorité…" : "Ma première priorité du jour…"}
                  onAdd={(title) => actions.add(title, { star: true })}
                />
              ) : (
                <p className="text-xs text-muted-foreground">Trois priorités, pas plus : pour en choisir une autre, retirez une étoile.</p>
              )}
            </div>
          </Card>

          <Card
            title="Au programme aujourd'hui"
            tone="lilas"
            icon={<SunMedium />}
            delay={3}
            actions={
              has("taches") && (
                <Button variant="outline" size="sm" onClick={() => go("taches")}>
                  Toutes les tâches
                </Button>
              )
            }
          >
            <div className="space-y-4">
              <QuickAdd onAdd={(title) => actions.add(title)} />
              {late.length > 0 && (
                <div className="space-y-2 rounded-xl bg-pl-rose-soft p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-pl-prune">
                      En retard ({late.length})
                    </p>
                    <Button size="sm" onClick={() => actions.bringLate(late)}>
                      Ramener à aujourd&apos;hui
                    </Button>
                  </div>
                  <ul className="space-y-2">
                    {late.map((task) => (
                      <TaskRow key={task.id} task={task} actions={actions} />
                    ))}
                  </ul>
                </div>
              )}
              <TaskList tasks={todays} actions={actions} empty={starred.length ? "Rien d'autre de prévu aujourd'hui." : "Rien de prévu pour le moment : ajoutez votre première tâche juste au-dessus."} />
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Gratitude" tone="rose" icon={<Feather />} delay={4} description="Un motif de gratitude aujourd'hui">
              {settings.home_private || !day.gratitude?.trim() ? (
                <AutoText id={`${today}-gratitude`} label="Ma gratitude du jour" placeholder="Aujourd'hui, je dis merci pour…" value={day.gratitude} onSave={(gratitude) => setDay({ gratitude })} />
              ) : (
                <p className="rounded-xl bg-pl-sauge-soft p-3 text-sm text-pl-prune">Gratitude notée. Ce texte reste masqué sur l&apos;accueil ; je peux l&apos;afficher depuis mes réglages.</p>
              )}
              {settings.home_private && has("journal") && yesterday.tomorrow?.trim() && (
                <button type="button" onClick={() => go("journal")} className="mt-3 block w-full rounded-xl bg-pl-lilas-soft p-3 text-left text-sm text-pl-prune outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                  <span className="block text-xs font-semibold">Hier, j&apos;ai écrit : aujourd&apos;hui, je commence par…</span>
                  <span className="break-words whitespace-pre-line">{yesterday.tomorrow}</span>
                </button>
              )}
            </Card>
            <Card title="À reporter" tone="lilas" icon={<Flag />} delay={5} description="Ce que je ne ferai pas aujourd'hui, et quand">
              <AutoText id={`${today}-postpone`} label="À reporter" placeholder="Ce que je reporte, et à quel jour…" value={day.postpone} onSave={(postpone) => setDay({ postpone })} />
            </Card>
          </div>
        </div>

        <aside className="min-w-0 space-y-5">
          {has("habitudes") && (
          <Card
            title="Habitudes du jour"
            tone="sauge"
            icon={<Sparkles />}
            delay={2}
            actions={
              <Button variant="outline" size="sm" onClick={() => go("habitudes")}>
                Ma semaine
              </Button>
            }
          >
            {habits.length === 0 ? (
              <EmptyState action={<Button variant="outline" onClick={() => go("habitudes")}>Choisir mes habitudes</Button>}>Aucune habitude suivie pour le moment.</EmptyState>
            ) : (
              <ul className="space-y-3">
                {habits.map((habit) => {
                  const { done, target, bar } = habitProgress(habit.data, week)
                  return (
                    <li key={habit.id} className="flex items-center gap-3">
                      <Check
                        checked={!!habit.data.checks?.includes(today)}
                        onChange={() => patch(habit.id, { checks: toggleCheck(habit.data.checks, today) })}
                        label={`${habit.data.name}, aujourd'hui`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{habit.data.name}</p>
                        <Bar value={bar} label={`Semaine de « ${habit.data.name} »`} className="mt-1 h-1.5" />
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {done}/{target}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
          )}

          <Card title="Échéances à venir" tone="rose" icon={<CalendarHeart />} delay={3} description="Les sept prochains jours">
            <TaskList tasks={upcoming} actions={actions} empty="Aucune échéance dans les sept prochains jours." />
          </Card>
        </aside>
      </div>
      {dialogs}
      {eventDialog}
    </div>
  )
}
