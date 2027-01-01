"use client"

import { ChartNoAxesColumn, Gauge } from "lucide-react"
import { useState } from "react"
import { addDays, MONTH_NAMES, monthDays, monthOf, weekDays } from "@/lib/planner/dates"
import { formatNumber, parseNumber } from "@/lib/planner/fields"
import type { Habit } from "@/lib/planner/habits"
import { moneyByMonth, type Operation } from "@/lib/planner/money"
import { doneCount, habitsRate, monthTaskRate, stepped } from "@/lib/planner/review"
import { cfuByMonth, studyHoursByMonth, type Exam, type Session } from "@/lib/planner/studies"
import { completionRate, isLate, isOpen, type Task } from "@/lib/planner/tasks"
import { cn } from "@/lib/utils"
import { useItems, usePlanner, useToday } from "./data"
import { useGoalsProgress } from "./goals"
import { HABIT_KIND } from "./habits"
import { TASK_KIND } from "./tasks"
import { AutoText, Bar, Card, PageHeader, Pills, Stat } from "./ui"

/** Indicateurs saisis en fin de mois. Une case vide est une donnée manquante ; zéro est un résultat mesuré. */
const INDICATORS = [
  { key: "study_hours", label: "Étude (h)" },
  { key: "cfu", label: "CFU acquis" },
  { key: "spent", label: "Dépensé (€)" },
  { key: "saved", label: "Épargné (€)" },
] as const

const PERIODS = [
  { id: "day", label: "Jour" },
  { id: "week", label: "Semaine" },
  { id: "month", label: "Mois" },
  { id: "year", label: "Année" },
] as const
type Period = (typeof PERIODS)[number]["id"]

const pct = (value: number | null) => (value === null ? "—" : `${formatNumber(value)} %`)

export function DashboardPage({ year }: { year: number }) {
  const today = useToday()
  const { byKind, setDoc } = usePlanner()
  const tasks = useItems<Task>(TASK_KIND).map((t) => t.data)
  const habits = useItems<Habit>(HABIT_KIND).filter((h) => !h.data.archived).map((h) => h.data)
  const goals = useGoalsProgress()
  const [period, setPeriod] = useState<Period>("week")

  const week = weekDays(today)
  const month = monthDays(monthOf(today))
  const [from, to] = {
    day: [today, today],
    week: [week[0]!, week[6]!],
    month: [month[0]!, month[month.length - 1]!],
    year: [`${year}-01-01`, `${year}-12-31`],
  }[period] as [string, string]
  // Habitudes : moyenne des semaines complètes ou entamées de la période.
  const weeks: string[][] = []
  for (let d = weekDays(from)[0]!; d <= to && d <= today; d = addDays(d, 7)) weeks.push(weekDays(d))
  const rates = weeks.map((days) => habitsRate(habits, period === "day" ? [today] : days)).filter((r): r is number => r !== null)
  const habitRate = rates.length ? Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 10) / 10 : null

  const months = byKind.get("month") ?? []
  // Sans saisie : heures d'étude des séances, CFU des examens validés, dépenses et épargne du budget.
  const sessions = useItems<Session>("session").map((s) => s.data)
  const exams = useItems<Exam>("exam").map((e) => e.data)
  const operations = useItems<Operation>("operation").map((o) => o.data)
  const computed: Record<string, Record<string, number>> = { study_hours: studyHoursByMonth(sessions), cfu: cfuByMonth(exams), ...moneyByMonth(operations) }
  const entered = (id: string, key: string) => parseNumber(String(months.find((d) => d.data.key === id)?.data[key] ?? ""))
  const totals = INDICATORS.map(({ key }) => {
    const values = MONTH_NAMES.map((_, m) => `${year}-${String(m + 1).padStart(2, "0")}`)
      .map((id) => entered(id, key) ?? computed[key]?.[id] ?? null)
      .filter((v): v is number => v !== null)
    return values.length ? values.reduce((a, b) => a + b, 0) : null
  })

  return (
    <div className="space-y-5">
      <PageHeader title="Mon tableau de bord" subtitle="Où j'en suis, du jour à l'année.">
        <Pills label="Période du tableau de bord" options={PERIODS} value={period} onChange={setPeriod} />
      </PageHeader>

      <div className="pl-rise grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Tâches réalisées" value={pct(completionRate(tasks, from, to))} tone="lilas" hint="Terminées ÷ prévues, hors N/A" />
        <Stat label="Tâches terminées" value={doneCount(tasks, from, to)} tone="sauge" hint="Sur la période" />
        <Stat label="En retard" value={tasks.filter((t) => isLate(t, today)).length} tone="rose" hint={`${tasks.filter(isOpen).length} ouvertes en tout`} />
        <Stat label="Habitudes tenues" value={pct(habitRate)} tone="jaune" hint="Face à mes objectifs" />
        <Stat label="Objectifs atteints" value={`${goals.done}/${goals.total}`} tone="prune" hint={`En ${year}`} />
      </div>

      <Card title={`Mes indicateurs mensuels de ${year}`} tone="sauge" icon={<ChartNoAxesColumn />} delay={1} description="En fin de mois, je reporte mes résultats. Une case vide indique une donnée manquante ; je garde le zéro pour un résultat mesuré. En grisé : valeurs déduites de mes séances, de mes examens validés et de mon budget.">
        <div className="space-y-2">
          <div aria-hidden className="hidden gap-2 px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase lg:grid lg:grid-cols-[8rem_minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]">
            <span>Mois</span>
            <span>Tâches (%)</span>
            {INDICATORS.map((i) => (
              <span key={i.key}>{i.label}</span>
            ))}
          </div>
          {MONTH_NAMES.map((name, m) => {
            const id = `${year}-${String(m + 1).padStart(2, "0")}`
            const doc = months.find((d) => d.data.key === id)?.data ?? {}
            const rate = monthTaskRate(tasks, id)
            return (
              <div key={id} className={cn("grid grid-cols-2 items-center gap-2 rounded-xl border bg-card p-2 lg:grid-cols-[8rem_minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]", id === monthOf(today) && "border-pl-rose bg-pl-rose-soft/40")}>
                <p className="col-span-2 text-sm font-semibold text-pl-prune lg:col-span-1">{name}</p>
                <div className="col-span-2 flex items-center gap-2 lg:col-span-1">
                  <Bar value={rate === null ? 0 : stepped(rate)} label={`Tâches réalisées en ${name.toLowerCase()}`} className="flex-1" />
                  <span className="w-16 shrink-0 text-right text-xs font-medium tabular-nums">{pct(rate)}</span>
                </div>
                {INDICATORS.map((indicator) => (
                  <label key={indicator.key} className="block min-w-0 space-y-1">
                    <span className="text-xs text-muted-foreground lg:sr-only">{indicator.label}</span>
                    <AutoText
                      id={`${id}-${indicator.key}`}
                      rows={1}
                      label={`${indicator.label}, ${name.toLowerCase()}`}
                      placeholder={computed[indicator.key]?.[id] === undefined ? "—" : formatNumber(computed[indicator.key]![id]!)}
                      value={doc[indicator.key] as string | undefined}
                      onSave={(value) => setDoc("month", id, { [indicator.key]: value })}
                    />
                  </label>
                ))}
              </div>
            )
          })}
          <div className="grid grid-cols-2 items-center gap-2 rounded-xl bg-pl-sauge-soft p-3 text-sm font-semibold text-pl-prune lg:grid-cols-[8rem_minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]">
            <p className="col-span-2 flex items-center gap-2 lg:col-span-1">
              <Gauge className="size-4" /> Année
            </p>
            <p className="col-span-2 tabular-nums lg:col-span-1">Tâches : {pct(completionRate(tasks, `${year}-01-01`, `${year}-12-31`))}</p>
            {INDICATORS.map((indicator, i) => (
              <p key={indicator.key} className="tabular-nums">
                <span className="font-normal lg:sr-only">{indicator.label} : </span>
                {totals[i] === null ? "—" : formatNumber(totals[i]!)}
              </p>
            ))}
          </div>
        </div>
      </Card>
    </div>
  )
}
