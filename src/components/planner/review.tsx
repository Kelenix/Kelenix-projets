"use client"

import { ClipboardCheck, Lightbulb, ListOrdered } from "lucide-react"
import { formatNumber } from "@/lib/planner/fields"
import { doneCount, gap, REVIEW_METRICS } from "@/lib/planner/review"
import type { Task } from "@/lib/planner/tasks"
import { cn } from "@/lib/utils"
import { useDoc, useItems } from "./data"
import { TASK_KIND } from "./tasks"
import { AutoText, Card, PageHeader } from "./ui"
import { useWeekNav } from "./week"

const QUESTIONS = [
  { key: "win", label: "Ma réussite de la semaine" },
  { key: "brake", label: "Ce qui m'a freinée" },
  { key: "change", label: "Ce que je change la semaine prochaine" },
  { key: "keep", label: "Ce que je garde" },
] as const

type Review = Record<string, string>

export function ReviewPage() {
  const { week, days, nav } = useWeekNav()
  const [doc, setDoc] = useDoc<Review>("review", week)
  const tasks = useItems<Task>(TASK_KIND).map((t) => t.data)
  const done = doneCount(tasks, days[0]!, days[6]!)

  return (
    <div className="space-y-5">
      <PageHeader title="Bilan de la semaine" subtitle="Ce que j'avais prévu, ce que j'ai réalisé, et ce que j'en retiens.">
        {nav}
      </PageHeader>

      <Card title="Prévu et réalisé" tone="sauge" icon={<ClipboardCheck />} description={`D'après mes tâches : ${done} terminée${done > 1 ? "s" : ""} cette semaine`}>
        <div className="space-y-2">
          <div aria-hidden className="hidden gap-2 px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase md:grid md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
            <span>Indicateur</span>
            <span>Prévu</span>
            <span>Réalisé</span>
            <span>Écart</span>
          </div>
          {REVIEW_METRICS.map((metric, i) => {
            const diff = gap(doc[`p_${i}`], doc[`r_${i}`])
            return (
              <div key={metric} className="grid grid-cols-3 items-center gap-2 rounded-xl border bg-card p-2 md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
                <p className="col-span-3 text-sm font-semibold text-pl-prune md:col-span-1">{metric}</p>
                {(["p", "r"] as const).map((side) => (
                  <label key={side} className="block min-w-0 space-y-1">
                    <span className="text-xs text-muted-foreground md:sr-only">{side === "p" ? "Prévu" : "Réalisé"}</span>
                    <AutoText
                      id={`${week}-${side}_${i}`}
                      rows={1}
                      label={`${metric}, ${side === "p" ? "prévu" : "réalisé"}`}
                      placeholder="—"
                      value={doc[`${side}_${i}`]}
                      onSave={(value) => setDoc({ [`${side}_${i}`]: value })}
                    />
                  </label>
                ))}
                <p className="min-w-0 space-y-1">
                  <span className="block text-xs text-muted-foreground md:sr-only">Écart</span>
                  <span
                    aria-label={`${metric}, écart`}
                    className={cn("block rounded-lg px-3 py-2 text-sm font-semibold tabular-nums", diff === null ? "bg-muted text-muted-foreground" : diff === 0 ? "bg-pl-sauge-soft text-pl-prune" : "bg-pl-jaune-soft text-pl-prune")}
                  >
                    {diff === null ? "—" : `${diff > 0 ? "+" : ""}${formatNumber(diff)}`}
                  </span>
                </p>
              </div>
            )
          })}
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)]">
        <Card title="Ce que je retiens" tone="rose" icon={<Lightbulb />} delay={1}>
          <div className="grid gap-4 md:grid-cols-2">
            {QUESTIONS.map((q) => (
              <label key={q.key} className="block space-y-1.5 text-sm font-medium">
                {q.label}
                <AutoText id={`${week}-${q.key}`} rows={3} label={q.label} value={doc[q.key]} onSave={(value) => setDoc({ [q.key]: value })} />
              </label>
            ))}
          </div>
        </Card>
        <Card title="Mes trois priorités de la semaine prochaine" tone="jaune" icon={<ListOrdered />} delay={2}>
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <AutoText key={i} id={`${week}-n_${i}`} rows={1} label={`Priorité ${i + 1} de la semaine prochaine`} placeholder={`Priorité ${i + 1}`} value={doc[`n_${i}`]} onSave={(value) => setDoc({ [`n_${i}`]: value })} />
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
