"use client"

import { CalendarClock, ListChecks, MoreHorizontal, Pencil, Plus, Repeat as RepeatIcon, Search, Star, Trash2 } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { addDays, formatDate, weekStart } from "@/lib/planner/dates"
import { downloadText, matches, toCsv, type Field } from "@/lib/planner/fields"
import type { Data, Item } from "@/lib/planner/store"
import {
  canStar,
  compareTasks,
  DOMAINS,
  isLate,
  isOpen,
  nextOccurrence,
  priorities,
  REPEAT_LABELS,
  reschedule,
  TASK_STATUS_LABELS,
  type Repeat,
  type Task,
} from "@/lib/planner/tasks"
import { cn } from "@/lib/utils"
import { useItems, usePlanner, useToday } from "./data"
import { Card, Check, Chip, EmptyState, ItemDialog, PageHeader } from "./ui"

export const TASK_KIND = "task"

const TASK_FIELDS: Field[] = [
  { key: "title", label: "Action", required: true, placeholder: "Ex. Réviser le chapitre 3" },
  { key: "domain", label: "Domaine", type: "select", options: DOMAINS },
  { key: "date", label: "Jour prévu", type: "date" },
  { key: "duration", label: "Durée prévue (min)", type: "number" },
  {
    key: "repeat",
    label: "Répétition",
    type: "select",
    options: (Object.keys(REPEAT_LABELS) as Repeat[]).filter(Boolean).map((value) => ({ value, label: REPEAT_LABELS[value] })),
  },
  { key: "notes", label: "Notes", type: "long" },
]
const EXPORT_FIELDS: Field[] = [
  ...TASK_FIELDS,
  { key: "due", label: "Échéance initiale", type: "date" },
  { key: "status", label: "Statut", type: "select", options: Object.entries(TASK_STATUS_LABELS).map(([value, label]) => ({ value, label })) },
  { key: "star", label: "Priorité", type: "check" },
]

type TaskItem = Item<Task>

/** Actions sur les tâches, avec annulation de la dernière et choix de la priorité à remplacer. */
export function useTaskActions() {
  const { put, patch, remove } = usePlanner()
  const tasks = useItems<Task>(TASK_KIND)
  const today = useToday()
  const confirm = useConfirm()
  const [replacing, setReplacing] = useState<TaskItem | null>(null)
  const [editing, setEditing] = useState<TaskItem | "new" | null>(null)

  /** Applique un changement et propose de l'annuler. */
  function change(task: TaskItem, next: Task, message: string, undo?: () => void) {
    put(TASK_KIND, next, task.id)
    toast.success(message, {
      action: {
        label: "Annuler",
        onClick: () => {
          put(TASK_KIND, task.data, task.id)
          undo?.()
        },
      },
    })
  }

  const actions = {
    today,
    add: (title: string, extra: Partial<Task> = {}) =>
      put(TASK_KIND, { title: title.trim(), status: "todo", date: today, due: today, ...extra } satisfies Task),
    toggle(task: TaskItem) {
      if (task.data.status === "done") return put(TASK_KIND, { ...task.data, status: "todo", done_at: null }, task.id)
      // Une tâche répétée prépare son occurrence suivante ; l'annulation la retire.
      const next = nextOccurrence(task.data)
      const nextId = next ? put(TASK_KIND, next) : null
      change(task, { ...task.data, status: "done", done_at: new Date().toISOString() }, "Tâche terminée. Bravo !", () => nextId && remove(nextId))
    },
    notApplicable: (task: TaskItem) => change(task, { ...task.data, status: "na", star: false }, "Tâche marquée N/A."),
    reopen: (task: TaskItem) => put(TASK_KIND, { ...task.data, status: "todo", done_at: null }, task.id),
    move: (task: TaskItem, to: string) =>
      change(task, reschedule(task.data, to, new Date().toISOString()), `Tâche reportée au ${formatDate(to)}.`),
    /** Ramène toutes les tâches en retard à aujourd'hui, en gardant leur échéance initiale. */
    bringLate(late: TaskItem[]) {
      const at = new Date().toISOString()
      late.forEach((t) => put(TASK_KIND, reschedule(t.data, today, at), t.id))
      toast.success(late.length > 1 ? `${late.length} tâches ramenées à aujourd'hui.` : "Tâche ramenée à aujourd'hui.", {
        action: { label: "Annuler", onClick: () => late.forEach((t) => put(TASK_KIND, t.data, t.id)) },
      })
    },
    star(task: TaskItem) {
      if (task.data.star) return patch(task.id, { star: false })
      if (canStar(tasks)) return patch(task.id, { star: true })
      setReplacing(task)
    },
    edit: (task: TaskItem | "new") => setEditing(task),
    async remove(task: TaskItem) {
      const ok = await confirm({
        title: "Supprimer cette tâche ?",
        description: `« ${task.data.title} » sera supprimée définitivement.`,
        confirmLabel: "Supprimer",
        destructive: true,
      })
      if (ok) remove(task.id)
    },
  }

  const dialogs = (
    <>
      <ItemDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Nouvelle tâche" : "Modifier la tâche"}
        fields={TASK_FIELDS}
        initial={editing === "new" ? { date: today } : (editing?.data as Data | undefined)}
        onSubmit={(values) => {
          const form = values as unknown as Pick<Task, "title" | "domain" | "date" | "duration" | "repeat" | "notes">
          if (editing === "new" || !editing) return void put(TASK_KIND, { ...form, due: form.date, status: "todo" })
          // Changer le jour prévu depuis la fiche est un report : l'échéance initiale reste.
          const moved = form.date && form.date !== editing.data.date ? reschedule(editing.data, form.date, new Date().toISOString()) : editing.data
          put(TASK_KIND, { ...moved, ...form }, editing.id)
        }}
      />
      <Dialog open={replacing !== null} onOpenChange={(o) => !o && setReplacing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-pl-prune">Trois priorités, pas plus</DialogTitle>
            <DialogDescription>Choisissez la priorité que « {replacing?.data.title} » remplace.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2">
            {priorities(tasks).map((current) => (
              <li key={current.id}>
                <Button
                  variant="outline"
                  className="h-auto w-full justify-start py-2 text-left whitespace-normal"
                  onClick={() => {
                    patch(current.id, { star: false })
                    if (replacing) patch(replacing.id, { star: true })
                    setReplacing(null)
                  }}
                >
                  <Star className="fill-pl-jaune text-pl-jaune" /> {current.data.title}
                </Button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
  return { actions, dialogs, tasks }
}
export type TaskActions = ReturnType<typeof useTaskActions>["actions"]

/** Ajout rapide : une ligne, la touche Entrée, la tâche est prévue aujourd'hui. */
export function QuickAdd({ onAdd, placeholder = "Ajouter une tâche pour aujourd'hui…", label = "Ajout rapide d'une tâche" }: { onAdd: (title: string) => void; placeholder?: string; label?: string }) {
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        const input = e.currentTarget.elements.namedItem("title") as HTMLInputElement
        if (!input.value.trim()) return
        onAdd(input.value)
        input.value = ""
      }}
    >
      <Input name="title" aria-label={label} placeholder={placeholder} maxLength={300} className="bg-card" />
      <Button type="submit" size="icon-lg" aria-label="Ajouter">
        <Plus />
      </Button>
    </form>
  )
}

/** Une tâche : étoile, case « fait », détails, et le menu Reporter / N/A / Modifier / Supprimer. */
export function TaskRow({ task, actions }: { task: TaskItem; actions: TaskActions }) {
  const { data } = task
  const late = isLate(data, actions.today)
  const closed = data.status !== "todo"
  return (
    <li className={cn("flex items-start gap-2 rounded-xl border bg-card p-2.5 transition-colors hover:border-pl-rose sm:gap-3", closed && "bg-muted/50")}>
      <Check checked={data.status === "done"} onChange={() => actions.toggle(task)} label={`Terminer « ${data.title} »`} />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium break-words", closed && "text-muted-foreground line-through")}>{data.title}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {data.status === "na" && <Chip tone="prune">N/A</Chip>}
          {late && <Chip tone="rose">En retard</Chip>}
          {data.date && (
            <Chip tone={late ? "rose" : "lilas"}>
              <CalendarClock className="size-3" /> {data.date === actions.today ? "Aujourd'hui" : formatDate(data.date)}
            </Chip>
          )}
          {data.due && data.due !== data.date && <Chip tone="jaune">Échéance initiale : {formatDate(data.due)}</Chip>}
          {data.domain && <Chip tone="sauge">{data.domain}</Chip>}
          {!!data.duration && <Chip tone="jaune">{data.duration} min</Chip>}
          {data.repeat && (
            <Chip tone="lilas">
              <RepeatIcon className="size-3" /> {REPEAT_LABELS[data.repeat]}
            </Chip>
          )}
        </div>
      </div>
      {!closed && (
        <Button
          variant="ghost"
          size="icon"
          aria-pressed={!!data.star}
          aria-label={data.star ? `Retirer « ${data.title} » des priorités` : `Mettre « ${data.title} » en priorité`}
          onClick={() => actions.star(task)}
        >
          <Star className={cn("transition-transform", data.star ? "pl-pop fill-pl-jaune text-pl-jaune" : "text-muted-foreground")} />
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions pour « ${data.title} »`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {closed ? (
            <DropdownMenuItem onSelect={() => actions.reopen(task)}>Rouvrir la tâche</DropdownMenuItem>
          ) : (
            <>
              {data.date !== actions.today && <DropdownMenuItem onSelect={() => actions.move(task, actions.today)}>Ramener à aujourd&apos;hui</DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => actions.move(task, addDays(actions.today, 1))}>Reporter à demain</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.move(task, addDays(weekStart(actions.today), 7))}>Reporter à lundi prochain</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.notApplicable(task)}>Marquer N/A</DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => actions.edit(task)}>
            <Pencil /> Modifier
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(task)}>
            <Trash2 /> Supprimer
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

export function TaskList({ tasks, actions, empty }: { tasks: TaskItem[]; actions: TaskActions; empty: ReactNode }) {
  if (tasks.length === 0) return <EmptyState>{empty}</EmptyState>
  return (
    <ul className="space-y-2">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} actions={actions} />
      ))}
    </ul>
  )
}

const VIEWS = {
  today: "Aujourd'hui",
  late: "En retard",
  upcoming: "À venir",
  undated: "Sans date",
  closed: "Terminées et N/A",
  all: "Toutes",
} as const
type View = keyof typeof VIEWS

export function TasksPage() {
  const { actions, dialogs, tasks } = useTaskActions()
  const { today } = actions
  const [view, setView] = useState<View>("today")
  const [query, setQuery] = useState("")
  const [domain, setDomain] = useState("")

  const sorted = useMemo(() => [...tasks].sort((a, b) => compareTasks(a.data, b.data)), [tasks])
  const inView: Record<View, (t: Task) => boolean> = {
    today: (t) => isOpen(t) && t.date === today,
    late: (t) => isLate(t, today),
    upcoming: (t) => isOpen(t) && !!t.date && t.date > today,
    undated: (t) => isOpen(t) && !t.date,
    closed: (t) => t.status !== "todo",
    all: () => true,
  }
  const late = sorted.filter((t) => isLate(t.data, today))
  const shown = sorted.filter((t) => inView[view](t.data) && (!domain || t.data.domain === domain) && matches(TASK_FIELDS, t.data as unknown as Data, query))

  return (
    <div className="space-y-5">
      <PageHeader title="Tâches" subtitle="Ce que je fais aujourd'hui, ce que je reporte, ce qui ne s'applique plus.">
        <Button variant="outline" onClick={() => downloadText(toCsv(EXPORT_FIELDS, sorted.map((t) => t.data as unknown as Data)), "taches.csv", "text/csv;charset=utf-8")}>
          Exporter en CSV
        </Button>
        <Button onClick={() => actions.edit("new")}>
          <Plus /> Nouvelle tâche
        </Button>
      </PageHeader>

      {late.length > 0 && (
        <div className="pl-rise flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-pl-rose-soft p-4">
          <p className="text-sm font-medium text-pl-prune">
            {late.length} tâche{late.length > 1 ? "s" : ""} en retard. L&apos;échéance initiale reste notée.
          </p>
          <Button onClick={() => actions.bringLate(late)}>Ramener à aujourd&apos;hui</Button>
        </div>
      )}

      <Card title="Mes tâches" tone="lilas" icon={<ListChecks />} description={`${tasks.filter((t) => isOpen(t.data)).length} ouvertes`}>
        <div className="space-y-4">
          <QuickAdd onAdd={(title) => actions.add(title)} />
          <div className="flex flex-wrap gap-2">
            <div role="tablist" aria-label="Filtrer les tâches" className="flex flex-wrap gap-1.5">
              {(Object.keys(VIEWS) as View[]).map((v) => {
                const count = sorted.filter((t) => inView[v](t.data)).length
                return (
                  <button
                    key={v}
                    type="button"
                    role="tab"
                    aria-selected={view === v}
                    onClick={() => setView(v)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                      view === v ? "border-pl-rose bg-pl-rose-soft text-pl-prune" : "bg-card text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {VIEWS[v]} <span className="tabular-nums opacity-70">{count}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Rechercher une tâche" placeholder="Rechercher…" value={query} onChange={(e) => setQuery(e.target.value)} className="bg-card pl-9" />
            </div>
            <NativeSelect aria-label="Filtrer par domaine" value={domain} onChange={(e) => setDomain(e.target.value)}>
              <option value="">Tous les domaines</option>
              {DOMAINS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </NativeSelect>
          </div>
          <TaskList tasks={shown} actions={actions} empty={query || domain ? "Aucune tâche ne correspond." : "Rien ici pour le moment."} />
        </div>
      </Card>
      {dialogs}
    </div>
  )
}
