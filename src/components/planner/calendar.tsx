"use client"

import { AlarmClock, CalendarDays, MapPin, MoreHorizontal, NotebookPen, Pencil, Plus, Repeat as RepeatIcon, Trash2, TriangleAlert } from "lucide-react"
import { useMemo, useState } from "react"
import { useConfirm } from "@/components/confirm"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import {
  conflicts,
  detachOccurrence,
  EVENT_CATEGORIES,
  expand,
  MONTH_QUESTIONS,
  occurrenceKey,
  skipOccurrence,
  timeLabel,
  type CalEvent,
  type Occurrence,
} from "@/lib/planner/calendar"
import { addDays, addMonths, DAY_NAMES, DAY_SHORT, formatDate, formatLong, formatMonth, formatWeek, MONTH_NAMES, monthDays, monthOf, weekdayIndex, weekDays, weekStart } from "@/lib/planner/dates"
import type { Field } from "@/lib/planner/fields"
import { postEvents, type Post } from "@/lib/planner/money"
import type { Data, Item } from "@/lib/planner/store"
import { examEvents, isDerived, type Exam } from "@/lib/planner/studies"
import { REPEAT_LABELS, type Repeat, type Task } from "@/lib/planner/tasks"
import { cn } from "@/lib/utils"
import { useDoc, useItems, usePlanner, useToday } from "./data"
import { TaskRow, useTaskActions, type TaskActions } from "./tasks"
import { AutoText, Card, Chip, EmptyState, ItemDialog, PageHeader, PeriodNav, Pills } from "./ui"

export const EVENT_KIND = "event"

const EVENT_FIELDS: Field[] = [
  { key: "title", label: "Rendez-vous", required: true, placeholder: "Ex. Cours de statistiques" },
  { key: "date", label: "Jour", type: "date", required: true },
  { key: "category", label: "Catégorie", type: "select", options: EVENT_CATEGORIES },
  { key: "start", label: "Début", type: "time" },
  { key: "end", label: "Fin", type: "time" },
  { key: "place", label: "Lieu" },
  {
    key: "repeat",
    label: "Répétition",
    type: "select",
    options: (Object.keys(REPEAT_LABELS) as Repeat[]).filter(Boolean).map((value) => ({ value, label: REPEAT_LABELS[value] })),
  },
  { key: "until", label: "Répéter jusqu'au", type: "date" },
  { key: "reminder", label: "Me le rappeler sur l'accueil", type: "check" },
  { key: "notes", label: "Notes", type: "long" },
]
/** Une occurrence isolée d'une série ne se répète pas. */
const SINGLE_FIELDS = EVENT_FIELDS.filter((f) => f.key !== "repeat" && f.key !== "until")

type Editing = { item?: Item<CalEvent>; date: string; single?: boolean }

/** Rendez-vous d'une période, séries dépliées, avec ceux qui se chevauchent. */
export function useOccurrences(from: string, to: string) {
  const events = useItems<CalEvent>(EVENT_KIND)
  const exams = useItems<Exam>("exam")
  const posts = useItems<Post>("post")
  return useMemo(() => {
    const list = expand([...events, ...examEvents(exams), ...postEvents(posts)], from, to)
    return { list, clashing: conflicts(list) }
  }, [events, exams, posts, from, to])
}

/** Ajout, modification et suppression d'un rendez-vous : pour une série, une occurrence ou toute la série. */
export function useEventActions() {
  const { put, remove } = usePlanner()
  const events = useItems<CalEvent>(EVENT_KIND)
  const confirm = useConfirm()
  const [editing, setEditing] = useState<Editing | null>(null)
  const find = (o: Occurrence) => events.find((e) => e.id === o.id)

  const actions = {
    add: (date: string) => setEditing({ date }),
    edit: (o: Occurrence, single = false) => setEditing({ item: find(o), date: o.date, single }),
    skip: (o: Occurrence) => put(EVENT_KIND, skipOccurrence(o.event, o.date), o.id),
    async remove(o: Occurrence) {
      const ok = await confirm({
        title: o.event.repeat ? "Supprimer toute la série ?" : "Supprimer ce rendez-vous ?",
        description: `« ${o.event.title} » sera supprimé définitivement${o.event.repeat ? ", à toutes ses dates" : ""}.`,
        confirmLabel: "Supprimer",
        destructive: true,
      })
      if (ok) remove(o.id)
    },
  }

  const item = editing?.item
  const dialog = (
    <ItemDialog
      open={editing !== null}
      onClose={() => setEditing(null)}
      title={!item ? "Nouveau rendez-vous" : editing?.single ? "Modifier cette occurrence" : item.data.repeat ? "Modifier toute la série" : "Modifier le rendez-vous"}
      fields={editing?.single ? SINGLE_FIELDS : EVENT_FIELDS}
      initial={item ? ({ ...item.data, ...(editing?.single && { date: editing.date }) } as Data) : { date: editing?.date }}
      onSubmit={(values) => {
        const form = values as unknown as CalEvent
        if (!item) return void put(EVENT_KIND, form)
        if (!editing?.single) return void put(EVENT_KIND, { ...item.data, ...form }, item.id)
        const { series, single } = detachOccurrence(item.data, editing.date, form)
        put(EVENT_KIND, series, item.id)
        put(EVENT_KIND, single)
      }}
    />
  )
  return { actions, dialog }
}
type EventActions = ReturnType<typeof useEventActions>["actions"]

/** Un rendez-vous d'un jour, avec son menu. */
export function EventRow({ occurrence, clash, actions }: { occurrence: Occurrence; clash: boolean; actions: EventActions }) {
  const { event } = occurrence
  return (
    <li className={cn("flex items-start gap-3 rounded-xl border bg-card p-2.5 transition-colors hover:border-pl-lilas", clash && "border-pl-rose bg-pl-rose-soft/50")}>
      <span className="w-24 shrink-0 rounded-lg bg-pl-lilas-soft px-2 py-1 text-center text-xs font-semibold text-pl-prune tabular-nums">{timeLabel(event)}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium break-words">{event.title}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {clash && (
            <Chip tone="rose">
              <TriangleAlert className="size-3" /> Conflit d&apos;horaire
            </Chip>
          )}
          {event.category && <Chip tone="sauge">{event.category}</Chip>}
          {isDerived(occurrence.id) && <Chip tone="jaune">{occurrence.id.startsWith("post:") ? "Depuis mon calendrier éditorial" : "Depuis mes examens"}</Chip>}
          {event.place && (
            <Chip tone="jaune">
              <MapPin className="size-3" /> {event.place}
            </Chip>
          )}
          {event.repeat && (
            <Chip tone="lilas">
              <RepeatIcon className="size-3" /> {REPEAT_LABELS[event.repeat]}
            </Chip>
          )}
          {event.reminder && (
            <Chip tone="rose">
              <AlarmClock className="size-3" /> Rappel
            </Chip>
          )}
        </div>
        {event.notes && <p className="mt-1.5 text-xs break-words whitespace-pre-line text-muted-foreground">{event.notes}</p>}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions pour « ${event.title} »`} className={cn(isDerived(occurrence.id) && "hidden")}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {event.repeat ? (
            <>
              <DropdownMenuItem onSelect={() => actions.edit(occurrence, true)}>
                <Pencil /> Modifier cette occurrence
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.edit(occurrence)}>
                <Pencil /> Modifier toute la série
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => actions.skip(occurrence)}>
                <Trash2 /> Supprimer cette occurrence
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(occurrence)}>
                <Trash2 /> Supprimer toute la série
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem onSelect={() => actions.edit(occurrence)}>
                <Pencil /> Modifier
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(occurrence)}>
                <Trash2 /> Supprimer
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

/** Rendez-vous d'un jour (accueil, calendrier). */
export function DayEvents({ day, actions, empty }: { day: string; actions: EventActions; empty: string }) {
  const { list, clashing } = useOccurrences(day, day)
  if (list.length === 0) return <EmptyState>{empty}</EmptyState>
  return (
    <ul className="space-y-2">
      {list.map((o) => (
        <EventRow key={occurrenceKey(o)} occurrence={o} clash={clashing.has(occurrenceKey(o))} actions={actions} />
      ))}
    </ul>
  )
}

/** Le jour choisi : ses rendez-vous et ses tâches. */
function DayPanel({ day, events, tasks, taskActions }: { day: string; events: EventActions; tasks: Item<Task>[]; taskActions: TaskActions }) {
  const planned = tasks.filter((t) => t.data.date === day && !t.data.archived)
  return (
    <Card
      title={formatLong(day).replace(/^./, (c) => c.toUpperCase())}
      tone="rose"
      icon={<CalendarDays />}
      actions={
        <Button size="sm" onClick={() => events.add(day)}>
          <Plus /> Rendez-vous
        </Button>
      }
    >
      <div className="space-y-4">
        <DayEvents day={day} actions={events} empty="Aucun rendez-vous ce jour-là." />
        {planned.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Tâches prévues</p>
            <ul className="space-y-2">
              {planned.map((task) => (
                <TaskRow key={task.id} task={task} actions={taskActions} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  )
}

type Month = { p_0: string; p_1: string; p_2: string; review: string; answer: string }

/** Priorités, bilan et question de réflexion du mois. */
function MonthNotes({ month }: { month: string }) {
  const [doc, setDoc] = useDoc<Month>("month", month)
  return (
    <Card title={`Mon mois de ${formatMonth(month).toLowerCase()}`} tone="jaune" icon={<NotebookPen />} delay={2}>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-2">
          <p className="text-sm font-medium">Mes trois priorités du mois</p>
          {(["p_0", "p_1", "p_2"] as const).map((key, i) => (
            <AutoText key={key} id={`${month}-${key}`} rows={1} label={`Priorité ${i + 1} du mois`} placeholder={`Priorité ${i + 1}`} value={doc[key]} onSave={(text) => setDoc({ [key]: text })} />
          ))}
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Bilan du mois</p>
          <AutoText id={`${month}-review`} rows={5} label="Bilan du mois" placeholder="Ce que je retiens de ce mois…" value={doc.review} onSave={(review) => setDoc({ review })} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">{MONTH_QUESTIONS[Number(month.slice(5)) - 1]}</p>
          <AutoText id={`${month}-answer`} rows={5} label="Ma réponse à la question du mois" placeholder="Ma réponse…" value={doc.answer} onSave={(answer) => setDoc({ answer })} />
        </div>
      </div>
    </Card>
  )
}

const VIEWS = [
  { id: "day", label: "Jour" },
  { id: "week", label: "Semaine" },
  { id: "month", label: "Mois" },
  { id: "year", label: "Année" },
] as const
type View = (typeof VIEWS)[number]["id"]

export function CalendarPage() {
  const today = useToday()
  const [view, setView] = useState<View>("month")
  const [picked, setPicked] = useState<string | null>(null)
  const day = picked ?? today
  const month = monthOf(day)
  const year = day.slice(0, 4)
  const { actions: events, dialog } = useEventActions()
  const { actions: taskActions, dialogs: taskDialogs, tasks } = useTaskActions()

  // Jours affichés : la semaine, le mois complété par ses semaines, ou l'année.
  const gridDays = useMemo(() => {
    if (view === "year") return [`${year}-01-01`, `${year}-12-31`]
    if (view !== "month") return weekDays(day)
    const days = monthDays(month)
    const first = weekStart(days[0]!)
    const last = addDays(weekStart(days[days.length - 1]!), 6)
    const all: string[] = []
    for (let d = first; d <= last; d = addDays(d, 1)) all.push(d)
    return all
  }, [view, day, month, year])
  const { list, clashing } = useOccurrences(gridDays[0]!, gridDays[gridDays.length - 1]!)
  const byDay = useMemo(() => {
    const map = new Map<string, Occurrence[]>()
    list.forEach((o) => map.set(o.date, [...(map.get(o.date) ?? []), o]))
    return map
  }, [list])
  const taskDays = useMemo(() => new Set(tasks.filter((t) => t.data.status === "todo" && t.data.date).map((t) => t.data.date!)), [tasks])

  const move = (dir: 1 | -1) => setPicked(view === "day" ? addDays(day, dir) : view === "week" ? addDays(day, 7 * dir) : addMonths(day, view === "month" ? dir : 12 * dir))
  const nav = {
    day: { unit: "Jour", label: formatDate(day) },
    week: { unit: "Semaine", label: formatWeek(day) },
    month: { unit: "Mois", label: formatMonth(month) },
    year: { unit: "Année", label: year },
  }[view]

  const dayCell = (d: string, compact = false) => {
    const items = byDay.get(d) ?? []
    const outside = view === "month" && monthOf(d) !== month
    return (
      <button
        key={d}
        type="button"
        aria-label={`${formatLong(d)}, ${items.length} rendez-vous`}
        aria-pressed={d === day}
        onClick={() => setPicked(d)}
        className={cn(
          "flex min-h-14 flex-col gap-1 rounded-xl border p-1.5 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-24",
          d === day ? "border-pl-rose bg-pl-rose-soft" : "bg-card hover:border-pl-rose",
          outside && "opacity-45"
        )}
      >
        <span className={cn("grid size-6 place-items-center rounded-full text-xs font-semibold tabular-nums", d === today ? "bg-pl-prune text-white" : "text-pl-prune")}>
          {Number(d.slice(8))}
        </span>
        <span className="flex flex-wrap gap-0.5 sm:hidden">
          {items.slice(0, 4).map((o) => (
            <span key={occurrenceKey(o)} className={cn("size-1.5 rounded-full", clashing.has(occurrenceKey(o)) ? "bg-destructive" : "bg-pl-lilas")} />
          ))}
          {taskDays.has(d) && <span className="size-1.5 rounded-full bg-pl-sauge" />}
        </span>
        <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
          {items.slice(0, compact ? 6 : 3).map((o) => (
            <span
              key={occurrenceKey(o)}
              className={cn("truncate rounded-md px-1 py-0.5 text-[0.7rem] leading-tight font-medium text-pl-prune", clashing.has(occurrenceKey(o)) ? "bg-pl-rose" : "bg-pl-lilas-soft")}
            >
              {o.event.start && <span className="tabular-nums">{o.event.start} </span>}
              {o.event.title}
            </span>
          ))}
          {items.length > (compact ? 6 : 3) && <span className="text-[0.7rem] text-muted-foreground">+ {items.length - (compact ? 6 : 3)}</span>}
          {taskDays.has(d) && <span className="truncate rounded-md bg-pl-sauge-soft px-1 py-0.5 text-[0.7rem] leading-tight text-pl-prune">Tâches prévues</span>}
        </span>
      </button>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Calendrier" subtitle="Mes rendez-vous, mes séries et mes tâches, du jour à l'année.">
        <Pills label="Vue du calendrier" options={VIEWS} value={view} onChange={setView} />
        <PeriodNav unit={nav.unit} label={nav.label} onPrev={() => move(-1)} onNext={() => move(1)} onReset={day !== today && (() => setPicked(null))} />
        <Button onClick={() => events.add(day)}>
          <Plus /> Nouveau rendez-vous
        </Button>
      </PageHeader>

      {clashing.size > 0 && view !== "year" && (
        <p role="alert" className="pl-rise flex items-center gap-2 rounded-2xl bg-pl-rose-soft p-3 text-sm font-medium text-pl-prune">
          <TriangleAlert className="size-4 shrink-0" /> Des rendez-vous se chevauchent sur cette période : ils sont signalés en rose.
        </p>
      )}

      {view === "year" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {MONTH_NAMES.map((name, m) => {
            const id = `${year}-${String(m + 1).padStart(2, "0")}`
            const days = monthDays(id)
            const count = days.reduce((sum, d) => sum + (byDay.get(d)?.length ?? 0), 0)
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setPicked(id === monthOf(today) ? today : `${id}-01`)
                  setView("month")
                }}
                style={{ animationDelay: `${m * 30}ms` }}
                className="pl-rise rounded-2xl border bg-card p-4 text-left shadow-sm outline-none transition-all hover:-translate-y-0.5 hover:border-pl-rose hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-lg font-semibold text-pl-prune">{name}</span>
                  <span className="text-xs text-muted-foreground">{count} rendez-vous</span>
                </span>
                <span aria-hidden className="mt-2 grid grid-cols-7 gap-1">
                  {Array.from({ length: weekdayIndex(days[0]!) }, (_, i) => (
                    <span key={`pad-${i}`} />
                  ))}
                  {days.map((d) => (
                    <span
                      key={d}
                      className={cn(
                        "grid aspect-square place-items-center rounded-full text-[0.65rem] tabular-nums",
                        d === today ? "bg-pl-prune font-semibold text-white" : byDay.has(d) ? "bg-pl-lilas-soft font-semibold text-pl-prune" : taskDays.has(d) ? "bg-pl-sauge-soft text-pl-prune" : "text-muted-foreground"
                      )}
                    >
                      {Number(d.slice(8))}
                    </span>
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <div className={cn("grid gap-5", view !== "day" && "xl:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]")}>
          {view !== "day" && (
            <section aria-label={view === "month" ? "Grille du mois" : "Grille de la semaine"} className="pl-rise min-w-0 rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {DAY_SHORT.map((name, i) => (
                  <span key={name} title={DAY_NAMES[i]} className="pb-1 text-center text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase">
                    {name}
                  </span>
                ))}
                {gridDays.map((d) => dayCell(d, view === "week"))}
              </div>
            </section>
          )}
          <div className="min-w-0">
            <DayPanel day={day} events={events} tasks={tasks} taskActions={taskActions} />
          </div>
        </div>
      )}

      {view === "month" && <MonthNotes month={month} />}
      {dialog}
      {taskDialogs}
    </div>
  )
}
