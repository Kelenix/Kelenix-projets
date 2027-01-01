"use client"

import { ChevronLeft, ChevronRight, HeartPulse, MoreHorizontal, Pencil, Plus, Sparkles, Trash2 } from "lucide-react"
import { useState } from "react"
import { useConfirm } from "@/components/confirm"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { addDays, DAY_NAMES, DAY_SHORT, formatDate, formatWeek, weekDays, weekStart } from "@/lib/planner/dates"
import { formatNumber, parseNumber, type Field } from "@/lib/planner/fields"
import { habitProgress, SUGGESTED_HABITS, toggleCheck, type Habit } from "@/lib/planner/habits"
import type { Data, Item } from "@/lib/planner/store"
import { DOMAINS } from "@/lib/planner/tasks"
import { cn } from "@/lib/utils"
import { useDoc, useItems, usePlanner, useToday } from "./data"
import { AutoText, Bar, Card, Check, EmptyState, ItemDialog, PageHeader } from "./ui"

export const HABIT_KIND = "habit"

const HABIT_FIELDS: Field[] = [
  { key: "name", label: "Habitude", required: true, placeholder: "Ex. Lire quelques pages" },
  { key: "target", label: "Objectif (jours par semaine)", type: "select", required: true, options: ["1", "2", "3", "4", "5", "6", "7"] },
  { key: "domain", label: "Domaine", type: "select", options: DOMAINS },
]

/** Forme de la semaine, notée avec les habitudes. */
export type WeekForm = { sleep_hours: string; focus_hours: string; energy: number }

/** Habitudes actives, dans l'ordre de création. */
export const useHabits = () => useItems<Habit>(HABIT_KIND).filter((h) => !h.data.archived)

/** Ligne d'une habitude : sept jours à cocher et l'avancement face à l'objectif. */
function HabitRow({ habit, days, today, onEdit }: { habit: Item<Habit>; days: string[]; today: string; onEdit: () => void }) {
  const { patch, remove } = usePlanner()
  const confirm = useConfirm()
  const { done, target, pct, bar } = habitProgress(habit.data, days)
  return (
    <li className="rounded-xl border bg-card p-3 transition-colors hover:border-pl-sauge">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-sm font-medium break-words">{habit.data.name}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <Bar value={bar} label={`Avancement de « ${habit.data.name} »`} className="flex-1" />
            <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
              {done}/{target} · {formatNumber(pct)} %
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1 sm:gap-1.5">
          {days.map((day, i) => (
            <div key={day} className="flex flex-col items-center gap-1">
              <span className={cn("text-[0.65rem] font-medium uppercase", day === today ? "text-pl-prune" : "text-muted-foreground")}>{DAY_SHORT[i]}</span>
              <Check
                checked={!!habit.data.checks?.includes(day)}
                onChange={() => patch(habit.id, { checks: toggleCheck(habit.data.checks, day) })}
                label={`${habit.data.name}, ${DAY_NAMES[i]!.toLowerCase()} ${formatDate(day)}`}
                className={cn("size-8", day === today && "ring-2 ring-pl-rose ring-offset-2 ring-offset-card")}
              />
            </div>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Actions pour « ${habit.data.name} »`} className="self-end">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> Modifier
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={async () => {
                  const ok = await confirm({
                    title: "Supprimer cette habitude ?",
                    description: `« ${habit.data.name} » et tout son suivi seront supprimés définitivement.`,
                    confirmLabel: "Supprimer",
                    destructive: true,
                  })
                  if (ok) remove(habit.id)
                }}
              >
                <Trash2 /> Supprimer
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </li>
  )
}

export function HabitsPage() {
  const { put } = usePlanner()
  const habits = useHabits()
  const today = useToday()
  const [day, setDay] = useState<string | null>(null)
  const anchor = day ?? today
  const days = weekDays(anchor)
  const week = weekStart(anchor)
  const [editing, setEditing] = useState<Item<Habit> | "new" | null>(null)
  const [form, setForm] = useDoc<WeekForm>("week", week)

  const totalDone = habits.reduce((sum, h) => sum + Math.min(habitProgress(h.data, days).done, h.data.target), 0)
  const totalTarget = habits.reduce((sum, h) => sum + h.data.target, 0)

  return (
    <div className="space-y-5">
      <PageHeader title="Habitudes" subtitle="Je coche les jours réalisés : l'avancement suit mon objectif de la semaine.">
        <div className="flex items-center gap-1 rounded-full border bg-card p-1">
          <Button variant="ghost" size="icon" aria-label="Semaine précédente" onClick={() => setDay(addDays(week, -7))}>
            <ChevronLeft />
          </Button>
          <span className="px-1 text-sm font-medium tabular-nums">{formatWeek(anchor)}</span>
          <Button variant="ghost" size="icon" aria-label="Semaine suivante" onClick={() => setDay(addDays(week, 7))}>
            <ChevronRight />
          </Button>
        </div>
        {week !== weekStart(today) && (
          <Button variant="outline" onClick={() => setDay(null)}>
            Cette semaine
          </Button>
        )}
        <Button onClick={() => setEditing("new")}>
          <Plus /> Nouvelle habitude
        </Button>
      </PageHeader>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
        <Card
          title="Mes habitudes"
          tone="sauge"
          icon={<Sparkles />}
          description={totalTarget ? `${totalDone} jours tenus sur ${totalTarget} visés cette semaine` : "Le plus important avance un peu chaque jour"}
        >
          {habits.length === 0 ? (
            <EmptyState
              action={
                <Button variant="outline" onClick={() => SUGGESTED_HABITS.forEach((name) => put(HABIT_KIND, { name, target: 4, checks: [] } satisfies Habit))}>
                  Partir des habitudes proposées
                </Button>
              }
            >
              Aucune habitude pour le moment. Ajoutez la vôtre, ou partez de la liste proposée : tout reste modifiable.
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {habits.map((habit) => (
                <HabitRow key={habit.id} habit={habit} days={days} today={today} onEdit={() => setEditing(habit)} />
              ))}
            </ul>
          )}
        </Card>

        <Card title="Ma forme cette semaine" tone="rose" icon={<HeartPulse />} delay={1} description="Trois repères pour comprendre ma semaine">
          <div className="space-y-4">
            <label className="block space-y-1.5 text-sm font-medium">
              Sommeil moyen (heures par nuit)
              <AutoText id={`${week}-sleep`} rows={1} label="Sommeil moyen (heures par nuit)" placeholder="Ex. 7,5" value={form.sleep_hours} onSave={(sleep_hours) => setForm({ sleep_hours })} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Étude concentrée (heures)
              <AutoText id={`${week}-focus`} rows={1} label="Étude concentrée (heures)" placeholder="Ex. 12" value={form.focus_hours} onSave={(focus_hours) => setForm({ focus_hours })} />
            </label>
            {[form.sleep_hours, form.focus_hours].some((v) => v && parseNumber(v) === null) && (
              <p role="alert" className="text-xs text-destructive">
                Saisissez des nombres (ex. 7,5) pour que ces repères comptent dans les bilans.
              </p>
            )}
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Énergie sur 5</p>
              <div role="radiogroup" aria-label="Énergie sur 5" className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={form.energy === n}
                    onClick={() => setForm({ energy: n })}
                    className={cn(
                      "grid size-10 place-items-center rounded-full border-2 text-sm font-semibold outline-none transition-all focus-visible:ring-3 focus-visible:ring-ring/50",
                      form.energy === n ? "scale-110 border-pl-rose bg-pl-rose text-white" : (form.energy ?? 0) > n ? "border-pl-rose-soft bg-pl-rose-soft text-pl-prune" : "bg-card text-muted-foreground hover:border-pl-rose"
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <ItemDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Nouvelle habitude" : "Modifier l'habitude"}
        fields={HABIT_FIELDS}
        initial={editing === "new" || !editing ? { target: "4" } : ({ ...editing.data, target: String(editing.data.target) } as Data)}
        onSubmit={(values) => {
          const habit = { name: String(values.name), domain: (values.domain as string | null) ?? null, target: Number(values.target) }
          if (editing === "new" || !editing) put(HABIT_KIND, { ...habit, checks: [] } satisfies Habit)
          else put(HABIT_KIND, { ...editing.data, ...habit }, editing.id)
        }}
      />
    </div>
  )
}
