"use client"

import { Check, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { formatDate } from "@/lib/domain"
import { addMonths, CATEGORIES, CATEGORY_LABELS, forecast, monthLabel, monthRange, monthSummary, parseAmount, type Income } from "@/lib/finance"
import { useDeleteFinance, useSaveFinance, useSaveForecast } from "@/lib/finance-queries"
import { ForecastChart } from "./charts"
import { CategoryDot, Delta, Empty, formatPct, moneyInput, Panel, StatCard, useFinanceContext } from "./ui"

export function IncomesTab() {
  const { data, month, money, edit } = useFinanceContext()
  const save = useSaveFinance("fin_incomes", "Revenu reçu : il est réparti dans vos enveloppes.")
  const remove = useDeleteFinance("fin_incomes", "Revenu supprimé.")
  const confirm = useConfirm()

  const summary = monthSummary(month, data)
  const previous = monthSummary(addMonths(month, -1), data)
  const incomes = data.incomes.filter((i) => i.received_on.slice(0, 7) === month.slice(0, 7))

  async function onDelete(income: Income) {
    const ok = await confirm({
      title: "Supprimer ce revenu ?",
      description: `${income.source} : ${money(income.amount_cents)} du ${formatDate(income.received_on)}. La répartition du mois sera recalculée.`,
      confirmLabel: "Supprimer",
      destructive: true,
    })
    if (ok) remove.mutate(income.id)
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label={`Revenus reçus (${monthLabel(month)})`} value={money(summary.income)}>
          <Delta current={summary.income} previous={previous.income} format={(d) => money(d, true)} />
        </StatCard>
        <StatCard label="Revenus prévus, non encore reçus" value={money(summary.expectedIncome)} />
      </div>

      <Panel title={`Revenus de ${monthLabel(month)}`} description="Plusieurs revenus par mois possibles ; seuls les revenus reçus sont répartis.">
        {incomes.length === 0 ? (
          <Empty title="Aucun revenu pour ce mois">
            Ajoutez le montant réellement reçu avec « Ajouter un revenu », en haut de la page : il sera réparti automatiquement selon votre
            répartition.
          </Empty>
        ) : (
          <ul className="divide-y" aria-label="Revenus du mois">
            {incomes.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{i.source}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(i.received_on)}
                    {i.note && ` · ${i.note}`}
                  </p>
                </div>
                <span
                  className={
                    i.status === "received"
                      ? "rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-[oklch(0.42_0.11_155)] dark:text-success"
                      : "rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-[oklch(0.5_0.14_55)] dark:text-warning"
                  }
                >
                  {i.status === "received" ? "Reçu" : "Prévu"}
                </span>
                <span className="w-32 text-right font-semibold tabular-nums">{money(i.amount_cents)}</span>
                <div className="flex gap-1">
                  {i.status === "expected" && (
                    <Button variant="ghost" size="icon-sm" aria-label={`Marquer « ${i.source} » comme reçu`} onClick={() => save.mutate({ id: i.id, values: { status: "received" } })}>
                      <Check />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon-sm" aria-label={`Modifier « ${i.source} »`} onClick={() => edit({ kind: "income", item: i })}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Supprimer « ${i.source} »`} onClick={() => onDelete(i)}>
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {summary.income > 0 && (
          <div className="mt-4 grid gap-2 border-t pt-4 sm:grid-cols-4" aria-label="Répartition des revenus reçus">
            {CATEGORIES.map((c) => (
              <div key={c} className="flex items-center gap-2 text-sm">
                <CategoryDot category={c} />
                <span className="text-muted-foreground">
                  {CATEGORY_LABELS[c]} ({formatPct(summary.rule[c])} %)
                </span>
                <span className="ml-auto font-medium tabular-nums">{money(summary.allocated[c])}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <ForecastPanel />
    </>
  )
}

/** Revenus prévisionnels des 12 prochains mois ; sans saisie, la moyenne historique sert d'estimation. */
function ForecastPanel() {
  const { data, month, money } = useFinanceContext()
  const saveForecast = useSaveForecast()
  const rows = forecast(month, data)
  const chartRows = [
    ...monthRange(addMonths(month, -5), month).map((m) => {
      const s = monthSummary(m, data)
      return { month: m, actualIncome: s.hasData ? s.income : null }
    }),
    ...rows.map((p) => ({ month: p.month, forecastIncome: p.income, forecastExpenses: p.expenses, cumulative: p.cumulative })),
  ]

  return (
    <Panel
      title="Prévisions sur 12 mois"
      description={
        rows.some((r) => r.incomeKind === "estimation")
          ? "Traits pleins : réel. Pointillés : prévisions. Sans montant saisi ci-dessous, le revenu d'un mois est estimé par la moyenne de vos 12 derniers mois."
          : "Traits pleins : réel. Pointillés : prévisions (revenus saisis ci-dessous, dépenses récurrentes et moyenne des dépenses ponctuelles)."
      }
    >
      <ForecastChart rows={chartRows} />
      <h3 className="mt-4 mb-2 text-sm font-medium">Revenus attendus (facultatif)</h3>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => {
          const entered = data.forecasts.find((f) => f.month === r.month)
          return (
            <form
              key={`${r.month}-${entered?.amount_cents ?? "none"}`}
              className="flex items-center gap-2 rounded-lg border px-3 py-2"
              onSubmit={(e) => {
                e.preventDefault()
                const value = String(new FormData(e.currentTarget).get("amount") ?? "").trim()
                const amount = value === "" ? null : parseAmount(value)
                if (value !== "" && amount === null) return void toast.error("Montant invalide (ex. 1 500,00).")
                if (amount !== (entered?.amount_cents ?? null)) saveForecast.mutate({ month: r.month, amount })
              }}
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium first-letter:uppercase">{monthLabel(r.month)}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {r.incomeKind === "saisi" ? "Montant saisi" : r.incomeKind === "estimation" ? `Estimation : ${money(r.income!)}` : "Pas d'historique pour estimer"}
                </p>
              </div>
              <Input
                name="amount"
                aria-label={`Revenu prévisionnel de ${monthLabel(r.month)}`}
                inputMode="decimal"
                placeholder="Montant"
                defaultValue={moneyInput(entered?.amount_cents)}
                className="h-8 w-28"
                onBlur={(e) => e.currentTarget.form?.requestSubmit()}
              />
            </form>
          )
        })}
      </div>
    </Panel>
  )
}
