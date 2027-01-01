"use client"

import { Milestone, ShieldAlert, Target } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import type { Field } from "@/lib/planner/fields"
import { Collection } from "./collection"
import { useDoc, useItems } from "./data"
import { useTaskActions } from "./tasks"
import { AutoText, Bar, Card, Check, PageHeader } from "./ui"

export const GOAL_KIND = "goal"
export const GOAL_DOMAINS = ["Master", "Data science", "Carrière", "Finances", "Foi et bien-être", "Vie personnelle", "Activité et contenu"] as const
const QUARTERS = ["Janvier à mars", "Avril à juin", "Juillet à septembre", "Octobre à décembre"] as const

const GOAL_FIELDS: Field[] = [
  { key: "result", label: "Résultat souhaité", required: true, placeholder: "Ex. Valider mes examens de la session d'été" },
  { key: "domain", label: "Domaine", type: "select", options: GOAL_DOMAINS, required: true },
  { key: "deadline", label: "Échéance", type: "date" },
  { key: "measure", label: "Comment le mesurer", type: "long", list: true },
  { key: "done", label: "Atteint", type: "check" },
]
const OBSTACLE_FIELDS: Field[] = [
  { key: "obstacle", label: "Obstacle probable", required: true },
  { key: "plan", label: "Mon plan de rechange", type: "long", list: true },
]

type Goal = { result: string; domain: string; done?: boolean }
type Year = Record<string, string | boolean>

/** Objectifs de l'année atteints, sur le total. */
export function useGoalsProgress() {
  const goals = useItems<Goal>(GOAL_KIND)
  return { done: goals.filter((g) => g.data.done).length, total: goals.length }
}

export function GoalsPage({ year }: { year: number }) {
  const { done, total } = useGoalsProgress()
  const [doc, setDoc] = useDoc<Year>("year", String(year))
  const { actions } = useTaskActions()
  const text = (key: string) => (doc[key] as string | undefined) ?? ""

  return (
    <div className="space-y-5">
      <PageHeader title={`Mes objectifs de ${year}`} subtitle="Quel progrès concret puis-je mesurer cette année ?" />

      <Collection
        kind={GOAL_KIND}
        title="Ce qui compte pour moi"
        tone="rose"
        icon={<Target />}
        description={total ? `${done} objectif${done > 1 ? "s" : ""} atteint${done > 1 ? "s" : ""} sur ${total}` : "Un résultat souhaité par domaine, et la façon de le mesurer"}
        fields={GOAL_FIELDS}
        doneKey="done"
        addLabel="Nouvel objectif"
        empty="Aucun objectif pour le moment. Commencez par le domaine qui compte le plus."
        sort={(a, b) => GOAL_DOMAINS.indexOf(a.domain as never) - GOAL_DOMAINS.indexOf(b.domain as never)}
        csv="objectifs"
      >
        {total > 0 && <Bar value={(done / total) * 100} label="Objectifs atteints" tone="rose" />}
      </Collection>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Mes étapes par trimestre" tone="lilas" icon={<Milestone />} delay={1} description="Une étape à franchir, et la première action pour la lancer">
          <ul className="space-y-3">
            {QUARTERS.map((quarter, i) => (
              <li key={quarter} className="space-y-2 rounded-xl border bg-card p-3">
                <div className="flex items-center gap-3">
                  <Check checked={!!doc[`q_${i}_done`]} onChange={(checked) => setDoc({ [`q_${i}_done`]: checked })} label={`Étape « ${quarter} » franchie`} />
                  <p className="text-sm font-semibold text-pl-prune">{quarter}</p>
                </div>
                <AutoText id={`${year}-q_${i}_step`} rows={1} label={`Étape à franchir, ${quarter.toLowerCase()}`} placeholder="Étape à franchir" value={text(`q_${i}_step`)} onSave={(value) => setDoc({ [`q_${i}_step`]: value })} />
                <div className="flex gap-2">
                  <AutoText id={`${year}-q_${i}_action`} rows={1} label={`Première action, ${quarter.toLowerCase()}`} placeholder="Première action" value={text(`q_${i}_action`)} onSave={(value) => setDoc({ [`q_${i}_action`]: value })} />
                  <Button
                    variant="outline"
                    disabled={!text(`q_${i}_action`).trim()}
                    onClick={() => {
                      actions.add(text(`q_${i}_action`))
                      toast.success("Première action ajoutée à mes tâches d'aujourd'hui.")
                    }}
                  >
                    En faire une tâche
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Collection
          kind="obstacle"
          title="Si un obstacle se présente…"
          tone="jaune"
          icon={<ShieldAlert />}
          delay={2}
          description="Un obstacle probable, et mon plan de rechange"
          fields={OBSTACLE_FIELDS}
          addLabel="Nouvel obstacle"
          empty="Aucun obstacle noté. Prévoir un plan de rechange aide à tenir le cap."
        />
      </div>
    </div>
  )
}
