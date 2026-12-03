"use client"

import { Minus, Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { formatDate, todayISO } from "@/lib/domain"
import { addMonths, coverageMonths, emergencyBalance, monthRange, monthSummary, parseAmount, unspentBudgets } from "@/lib/finance"
import { useDeleteFinance, useSaveFinance, useSaveSettings } from "@/lib/finance-queries"
import { savingsSchema } from "@/lib/finance-schemas"
import { cn } from "@/lib/utils"
import { SavingsArea } from "./charts"
import { Empty, FormDialog, Meter, moneyInput, Panel, StatCard, useFinanceContext } from "./ui"

/** Fonds d'urgence (enveloppe Stabilité) : solde, objectif, couverture, versements et retraits. */
export function StabilityTab() {
  const { data, month, money, settings, edit } = useFinanceContext()
  const save = useSaveFinance("fin_savings_movements", "Mouvement enregistré.")
  const remove = useDeleteFinance("fin_savings_movements", "Mouvement supprimé.")
  const saveSettings = useSaveSettings()
  const confirm = useConfirm()
  const [kind, setKind] = useState<"deposit" | "withdrawal" | null>(null)
  const [goalInput, setGoalInput] = useState(moneyInput(settings.emergency_goal_cents))

  const unspent = unspentBudgets(data)
  const balance = emergencyBalance(data, undefined, unspent)
  // Budget Stabilité compté dans le fonds dès réception du revenu, pas encore versé sur l'épargne (ADR-028).
  const pending = unspent().stability
  const goal = settings.emergency_goal_cents
  const coverage = coverageMonths(data, month)
  const summary = monthSummary(month, data)
  const rows = monthRange(addMonths(month, -11), month).map((m) => ({ month: m, balance: emergencyBalance(data, m, unspent) }))
  const progress = goal ? Math.min(100, Math.round((balance / goal) * 100)) : null
  // Versements et retraits, plus les dépenses Stabilité (argent mis de côté), du plus récent au plus ancien.
  const movements = [
    ...data.savings.map((s) => ({ key: s.id, date: s.occurred_on, label: s.kind === "deposit" ? "Versement" : "Retrait", note: s.note, cents: s.kind === "deposit" ? s.amount_cents : -s.amount_cents, savings: s, expense: null })),
    ...data.expenses
      .filter((e) => e.category === "stability")
      .map((e) => ({ key: e.id, date: e.spent_on, label: "Dépense Stabilité", note: e.description, cents: e.amount_cents, savings: null, expense: e })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  function saveGoal(e: React.FormEvent) {
    e.preventDefault()
    const value = goalInput.trim()
    const cents = value === "" ? null : parseAmount(value)
    if (value !== "" && cents === null) return void toast.error("Montant invalide (ex. 6 000).")
    saveSettings.mutate({ emergency_goal_cents: cents })
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Solde du fonds d'urgence" value={money(balance)} accent="stability" />
        <StatCard label="Progression vers l'objectif" value={progress === null ? "Aucun objectif" : `${progress} %`}>
          {goal ? (
            <Meter value={balance} max={goal} threshold={101} label="Progression du fonds d'urgence" color="var(--fin-stability)" />
          ) : (
            <span className="text-xs text-muted-foreground">Définissez un objectif ci-dessous</span>
          )}
        </StatCard>
        <StatCard label="Mois de dépenses essentielles couverts" value={coverage === null ? "Non calculé" : String(coverage).replace(".", ",")}>
          <span className="text-xs text-muted-foreground">
            {coverage === null ? "Il faut des dépenses essentielles enregistrées" : "Sur la moyenne des 3 derniers mois"}
          </span>
        </StatCard>
        <StatCard label="Budget Stabilité du mois" value={money(summary.budget.stability)} accent="stability">
          <span className="text-xs text-muted-foreground">
            Ajouté au fonds d&apos;urgence dès réception du revenu · déjà versé sur votre épargne : {money(summary.consumed.stability)}
          </span>
        </StatCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Objectif d'épargne" className="xl:col-span-1">
          <form onSubmit={saveGoal} className="flex items-end gap-2">
            <Field label="Montant visé (€)">
              <Input value={goalInput} onChange={(e) => setGoalInput(e.target.value)} inputMode="decimal" placeholder="ex. 6 000" />
            </Field>
            <Button type="submit" variant="secondary" disabled={saveSettings.isPending}>
              Enregistrer
            </Button>
          </form>
          {goal !== null && balance >= goal && <p className="mt-3 text-sm font-medium text-[oklch(0.45_0.12_155)] dark:text-success">Objectif atteint.</p>}
          {goal !== null && balance < goal && <p className="mt-3 text-sm text-muted-foreground">Il reste {money(goal - balance)} à épargner.</p>}
          <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
            <Button onClick={() => setKind("deposit")}>
              <Plus aria-hidden /> Versement
            </Button>
            <Button variant="outline" onClick={() => setKind("withdrawal")}>
              <Minus aria-hidden /> Retrait
            </Button>
          </div>
        </Panel>
        <Panel title="Évolution du fonds d'urgence" className="xl:col-span-2">
          <SavingsArea rows={rows} goal={goal} />
        </Panel>
      </div>

      <Panel title="Mouvements du fonds d'urgence">
        {movements.length === 0 && pending === 0 ? (
          <Empty title="Aucun mouvement">
            Votre budget Stabilité, vos versements, retraits et dépenses de type Stabilité apparaîtront ici.
          </Empty>
        ) : (
          <ul className="divide-y text-sm" aria-label="Mouvements du fonds d'urgence">
            {pending > 0 && (
              <li className="flex flex-wrap items-center gap-3 py-2">
                <span className="w-28 text-muted-foreground">Automatique</span>
                <span className="min-w-0 flex-1">
                  Budget Stabilité pas encore versé
                  <span className="text-muted-foreground"> · compté dès réception de vos revenus ; un versement le transfère sur votre épargne</span>
                </span>
                <span className="font-medium tabular-nums">+{money(pending)}</span>
                <span className="size-7" aria-hidden />
              </li>
            )}
            {movements.map((m) => (
              <li key={m.key} className="flex flex-wrap items-center gap-3 py-2">
                <span className="w-28 text-muted-foreground">{formatDate(m.date)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {m.label}
                  {m.note && <span className="text-muted-foreground"> · {m.note}</span>}
                </span>
                <span className={cn("font-medium tabular-nums", m.cents < 0 && "text-destructive")}>
                  {m.cents < 0 ? "−" : "+"}
                  {money(Math.abs(m.cents))}
                </span>
                {m.expense ? (
                  <Button variant="ghost" size="icon-sm" aria-label={`Modifier la dépense « ${m.expense.description} »`} onClick={() => edit({ kind: "expense", item: m.expense })}>
                    <Pencil />
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Supprimer ce mouvement"
                    onClick={async () => {
                      if (await confirm({ title: "Supprimer ce mouvement ?", description: "Le solde sera recalculé.", confirmLabel: "Supprimer", destructive: true })) remove.mutate(m.key)
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <FormDialog
        open={kind !== null}
        onClose={() => setKind(null)}
        title={kind === "withdrawal" ? "Retrait du fonds d'urgence" : "Versement sur le fonds d'urgence"}
        schema={savingsSchema}
        pending={save.isPending}
        onSubmit={(values) => {
          if (values.kind === "withdrawal" && values.amount_cents > balance) return void toast.error(`Le solde n'est que de ${money(balance)}.`)
          save.mutate({ values }, { onSuccess: () => setKind(null) })
        }}
      >
        {(errors) => (
          <>
            <input type="hidden" name="kind" value={kind ?? "deposit"} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Montant (€)" error={errors.amount_cents}>
                <Input name="amount_cents" inputMode="decimal" autoFocus />
              </Field>
              <Field label="Date" error={errors.occurred_on}>
                <Input type="date" name="occurred_on" defaultValue={todayISO()} />
              </Field>
            </div>
            <Field label="Note (facultatif)" error={errors.note}>
              <Textarea name="note" rows={2} />
            </Field>
          </>
        )}
      </FormDialog>
    </>
  )
}
