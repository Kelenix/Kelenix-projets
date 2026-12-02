"use client"

import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react"
import { useMemo } from "react"
import { todayISO } from "@/lib/domain"
import {
  addMonths,
  alerts,
  CATEGORIES,
  currentMonth,
  emergencyBalance,
  monthLabel,
  monthRange,
  monthSavings,
  monthSummary,
  portfolio,
  unspentBudgets,
  type Category,
} from "@/lib/finance"
import { cn } from "@/lib/utils"
import { ExpensesStacked, IncomeLine, SavingsStacked } from "./charts"
import { Delta, Empty, Envelopes, Panel, StatCard, useFinanceContext } from "./ui"

const ALERT_ICON = { info: Info, warning: TriangleAlert, danger: CircleAlert, success: CircleCheck }
const ALERT_TONE = {
  info: "border-border bg-muted/50",
  warning: "border-warning/40 bg-warning/10",
  danger: "border-destructive/40 bg-destructive/5 text-destructive",
  success: "border-success/40 bg-success/10",
}

/** Le mois affiché en un coup d'œil : chiffres clés, enveloppes, tendances sur 12 mois. */
export function OverviewTab() {
  const { data, settings, month, money } = useFinanceContext()

  const view = useMemo(() => {
    const previous = addMonths(month, -1)
    const last12 = monthRange(addMonths(month, -11), month).map((m) => monthSummary(m, data))
    const saved = last12.map(monthSavings)
    const unspent = unspentBudgets(data)
    const filled = saved.filter((_, i) => last12[i]!.hasData)
    return {
      current: last12[11]!,
      before: last12[10]!,
      saved: saved[11]!,
      savedBefore: saved[10]!,
      savedAverage: filled.length ? Math.round(filled.reduce((a, s) => a + s.total, 0) / filled.length) : null,
      savings: emergencyBalance(data, month, unspent),
      savingsBefore: emergencyBalance(data, previous, unspent),
      invested: portfolio(data, month).net,
      investedBefore: portfolio(data, previous).net,
      toInvest: unspent(month).growth,
      savedRows: last12.map((s, i) => {
        const row = { month: s.month, total: s.hasData ? saved[i]!.total : null } as { month: string; total: number | null } & Record<Category, number | null>
        for (const c of CATEGORIES) row[c] = s.hasData ? saved[i]!.saved[c] : null
        return row
      }),
      incomeRows: last12.map((s) => ({
        month: s.month,
        income: data.incomes.some((i) => i.received_on.slice(0, 7) === s.month.slice(0, 7) && i.status === "received") ? s.income : null,
      })),
      expenseRows: last12.map((s) => {
        const row = { month: s.month } as { month: string } & Record<Category, number>
        for (const c of CATEGORIES)
          row[c] = data.expenses.filter((e) => e.category === c && e.spent_on.slice(0, 7) === s.month.slice(0, 7)).reduce((a, e) => a + e.amount_cents, 0)
        return row
      }),
      alerts: alerts(month, data, settings, todayISO()),
    }
  }, [data, settings, month])

  const { current, before } = view
  // Mois vide : le message d'accueil ci-dessous remplace l'alerte « aucun revenu ».
  const shownAlerts = current.hasData ? view.alerts : view.alerts.filter((a) => a.key !== "empty_month")
  return (
    <>
      {shownAlerts.length > 0 && (
        <ul aria-label="Alertes" className="grid gap-2 md:grid-cols-2">
          {shownAlerts.map((a, i) => {
            const Icon = ALERT_ICON[a.level]
            return (
              <li key={i} className={cn("flex items-start gap-2 rounded-lg border px-3 py-2 text-sm", ALERT_TONE[a.level])}>
                <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                {a.message}
              </li>
            )
          })}
        </ul>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Revenus reçus" value={money(current.income)}>
          <Delta current={current.income} previous={before.income} />
          {current.expectedIncome > 0 && <span className="text-xs text-muted-foreground">+ {money(current.expectedIncome)} prévus</span>}
        </StatCard>
        <StatCard label="Dépenses" value={money(current.expenses)}>
          <Delta current={current.expenses} previous={before.expenses} positiveIsGood={false} />
        </StatCard>
        <StatCard
          label={month === currentMonth() ? "Économisé à date" : "Économisé"}
          value={<span className={cn(view.saved.total < 0 && "text-destructive")}>{money(view.saved.total)}</span>}
        >
          <Delta current={view.saved.total} previous={view.savedBefore.total} format={(d) => money(d, true)} />
          {view.saved.rate !== null && <span className="text-xs text-muted-foreground">{view.saved.rate} % de vos revenus reçus</span>}
        </StatCard>
        <StatCard label="Fonds d'urgence" value={money(view.savings)} accent="stability">
          <Delta current={view.savings} previous={view.savingsBefore} format={(d) => money(d, true)} />
        </StatCard>
        <StatCard label="Sommes investies" value={money(view.invested)} accent="growth">
          <Delta current={view.invested} previous={view.investedBefore} format={(d) => money(d, true)} />
          {view.toInvest > 0 && <span className="text-xs text-muted-foreground">+ {money(view.toInvest)} à investir</span>}
        </StatCard>
      </div>

      {!current.hasData && (
        <Empty title={`Aucune opération en ${monthLabel(month)}`}>
          Ajoutez votre salaire avec « Ajouter un revenu », en haut de la page : il est réparti automatiquement dans vos 4 enveloppes, puis
          chaque dépense est déduite de la sienne.
        </Empty>
      )}

      <Panel title={`Vos enveloppes — ${monthLabel(month)}`} description="Revenus reçus répartis selon votre répartition ; chaque dépense est déduite de son enveloppe.">
        <Envelopes summary={current} />
      </Panel>

      <Panel
        title="Économisé sur 12 mois"
        description={
          view.savedAverage === null
            ? "Ce que vous n'avez pas dépensé chaque mois, par enveloppe ; sous zéro, un dépassement."
            : `Ce que vous n'avez pas dépensé chaque mois, par enveloppe ; sous zéro, un dépassement. Moyenne : ${money(view.savedAverage)} par mois renseigné.`
        }
      >
        <SavingsStacked rows={view.savedRows} />
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Revenus sur 12 mois" description="Revenus réellement reçus ; un mois sans revenu enregistré reste vide.">
          <IncomeLine rows={view.incomeRows} />
        </Panel>
        <Panel title="Dépenses sur 12 mois, par type">
          <ExpensesStacked rows={view.expenseRows} />
        </Panel>
      </div>
    </>
  )
}
