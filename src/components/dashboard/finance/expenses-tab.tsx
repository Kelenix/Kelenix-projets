"use client"

import { Pause, Pencil, Play, Plus, Repeat, Square, Trash2, Wallet } from "lucide-react"
import { useState } from "react"
import { useConfirm } from "@/components/confirm"
import { Field } from "@/components/field"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { formatDate } from "@/lib/domain"
import { CATEGORIES, CATEGORY_LABELS, monthLabel, monthSummary, pendingRecurring, type Category, type Expense, type Recurring } from "@/lib/finance"
import { useDeleteFinance, useSaveFinance, useSetExpensePaid } from "@/lib/finance-queries"
import { recurringSchema } from "@/lib/finance-schemas"
import { cn } from "@/lib/utils"
import { CategoryPicker } from "./forms"
import { CategoryDot, Empty, Envelopes, FormDialog, moneyInput, Panel, useFinanceContext } from "./ui"

export function ExpensesTab() {
  const { data, month, money, edit } = useFinanceContext()
  const save = useSaveFinance("fin_expenses", "Dépense enregistrée.")
  const remove = useDeleteFinance("fin_expenses", "Dépense supprimée.")
  const setPaid = useSetExpensePaid()
  const confirm = useConfirm()
  const [category, setCategory] = useState<Category | "">("")

  const summary = monthSummary(month, data)
  const pending = pendingRecurring(month, data)
  const expenses = data.expenses.filter((e) => e.spent_on.slice(0, 7) === month.slice(0, 7) && (!category || e.category === category))
  const shownTotal = expenses.reduce((s, e) => s + e.amount_cents, 0)
  const paidCount = expenses.filter((e) => e.paid).length

  async function onDelete(e: Expense) {
    const ok = await confirm({
      title: "Supprimer cette dépense ?",
      description: `${e.description} : ${money(e.amount_cents)} du ${formatDate(e.spent_on)}.`,
      confirmLabel: "Supprimer",
      destructive: true,
    })
    if (ok) remove.mutate(e.id)
  }

  return (
    <>
      <Panel
        title={`Les 4 types de dépense (${monthLabel(month)})`}
        description="Chaque dépense est rangée dans une enveloppe de votre répartition ; son montant est déduit du budget de cette enveloppe."
      >
        <Envelopes summary={summary} legend />
      </Panel>

      {pending.length > 0 && (
        <Panel title="Dépenses récurrentes prévues ce mois-ci" description="Confirmez-les quand elles sont débitées.">
          <ul className="divide-y">
            {pending.map(({ recurring: r, dueOn }) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-2">
                <CategoryDot category={r.category} />
                <span className="min-w-0 flex-1 truncate">{r.description}</span>
                <span className="text-xs text-muted-foreground">prévue le {formatDate(dueOn)}</span>
                <span className="w-28 text-right font-medium tabular-nums">{money(r.amount_cents)}</span>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={`Confirmer « ${r.description} »`}
                  onClick={() =>
                    save.mutate({
                      values: {
                        amount_cents: r.amount_cents,
                        spent_on: dueOn,
                        description: r.description,
                        category: r.category,
                        subcategory: r.subcategory,
                        payment_method: r.payment_method,
                        recurring_id: r.id,
                        paid: true,
                      },
                    })
                  }
                >
                  Confirmer
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel
        title={`Dépenses de ${monthLabel(month)}`}
        description={`${expenses.length} dépense${expenses.length > 1 ? "s" : ""} · ${money(shownTotal)}${paidCount ? ` · ${paidCount} payée${paidCount > 1 ? "s" : ""}` : ""}`}
        actions={
          <NativeSelect aria-label="Type de dépense affiché" value={category} onChange={(e) => setCategory(e.target.value as Category | "")} className="w-52">
            <option value="">Tous les types</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </NativeSelect>
        }
      >
        {expenses.length === 0 ? (
          <Empty title="Aucune dépense">
            {category
              ? `Aucune dépense ${CATEGORY_LABELS[category]} en ${monthLabel(month)}.`
              : `Aucune dépense en ${monthLabel(month)}. Ajoutez-en avec « Ajouter une dépense », en haut de la page.`}
          </Empty>
        ) : (
          <>
            <ul className="divide-y" aria-label="Liste des dépenses">
              {expenses.map((e) => (
                <li key={e.id} className={cn("flex flex-wrap items-center gap-3 py-2.5", e.paid && "-mx-2 rounded-md bg-success/15 px-2")}>
                  <Checkbox
                    checked={e.paid}
                    onCheckedChange={(checked) => setPaid.mutate({ id: e.id, paid: checked === true })}
                    aria-label={`« ${e.description} » payée`}
                  />
                  <CategoryDot category={e.category} />
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate font-medium", e.paid && "text-muted-foreground line-through")}>
                      {e.description}
                      {e.recurring_id && <Repeat className="ml-1.5 inline size-3.5 text-muted-foreground" aria-label="récurrente" />}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {formatDate(e.spent_on)} · {CATEGORY_LABELS[e.category]}
                      {e.subcategory && ` · ${e.subcategory}`}
                      {e.payment_method && ` · ${e.payment_method}`}
                    </p>
                  </div>
                  <span className={cn("w-28 text-right font-semibold tabular-nums", e.paid && "text-muted-foreground line-through")}>{money(e.amount_cents)}</span>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`Modifier « ${e.description} »`} onClick={() => edit({ kind: "expense", item: e })}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Supprimer « ${e.description} »`} onClick={() => onDelete(e)}>
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex items-center gap-3 rounded-lg border border-primary/25 bg-primary/10 px-3 py-3 font-semibold text-primary">
              <Wallet aria-hidden className="size-4 shrink-0" />
              <span className="flex-1">{category ? `Total ${CATEGORY_LABELS[category]}` : "Total des dépenses"}</span>
              <span className="w-28 text-right text-lg font-bold tabular-nums">{money(shownTotal)}</span>
              <span aria-hidden className="w-12 shrink-0" />
            </p>
          </>
        )}
      </Panel>

      <RecurringPanel />
    </>
  )
}

/** Dépenses récurrentes : modifier, suspendre, reprendre, arrêter ou supprimer. */
function RecurringPanel() {
  const { data, month, money } = useFinanceContext()
  const save = useSaveFinance("fin_recurring_expenses", "Dépense récurrente enregistrée.")
  const remove = useDeleteFinance("fin_recurring_expenses", "Dépense récurrente supprimée.")
  const confirm = useConfirm()
  const [editing, setEditing] = useState<Recurring | "new" | null>(null)

  return (
    <Panel
      title="Dépenses récurrentes"
      description="Loyer, abonnements… Elles apparaissent chaque mois comme dépenses prévues jusqu'à leur arrêt."
      actions={
        <Button variant="outline" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> Nouvelle dépense récurrente
        </Button>
      }
    >
      {data.recurring.length === 0 ? (
        <Empty title="Aucune dépense récurrente">Loyer, abonnements… : créez-les une fois, elles seront proposées chaque mois.</Empty>
      ) : (
        <ul className="divide-y" aria-label="Dépenses récurrentes">
          {data.recurring.map((r) => {
            const ended = !!r.end_month && r.end_month < month
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <CategoryDot category={r.category} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.description}</p>
                  <p className="text-xs text-muted-foreground">
                    Le {r.day_of_month} de chaque mois · depuis {monthLabel(r.start_month)}
                    {r.end_month && ` · jusqu'en ${monthLabel(r.end_month)}`}
                    {r.paused && " · suspendue"}
                    {ended && " · arrêtée"}
                  </p>
                </div>
                <span className="w-28 text-right font-semibold tabular-nums">{money(r.amount_cents)}</span>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={r.paused ? `Reprendre « ${r.description} »` : `Suspendre « ${r.description} »`}
                    onClick={() => save.mutate({ id: r.id, values: { paused: !r.paused } })}
                  >
                    {r.paused ? <Play /> : <Pause />}
                  </Button>
                  {!r.end_month && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Arrêter « ${r.description} » après ce mois`}
                      onClick={async () => {
                        const ok = await confirm({
                          title: "Arrêter cette dépense récurrente ?",
                          description: `« ${r.description} » ne sera plus prévue après ${monthLabel(month)}. Les dépenses déjà enregistrées sont conservées.`,
                          confirmLabel: "Arrêter",
                        })
                        if (ok) save.mutate({ id: r.id, values: { end_month: month < r.start_month ? r.start_month : month } })
                      }}
                    >
                      <Square />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon-sm" aria-label={`Modifier « ${r.description} »`} onClick={() => setEditing(r)}>
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Supprimer « ${r.description} »`}
                    onClick={async () => {
                      const ok = await confirm({
                        title: "Supprimer cette dépense récurrente ?",
                        description: "Les dépenses déjà enregistrées sont conservées, mais ne seront plus rattachées à cette récurrence.",
                        confirmLabel: "Supprimer",
                        destructive: true,
                      })
                      if (ok) remove.mutate(r.id)
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <FormDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Nouvelle dépense récurrente" : "Modifier la dépense récurrente"}
        schema={recurringSchema}
        pending={save.isPending}
        onSubmit={(values) => save.mutate({ id: editing && editing !== "new" ? editing.id : undefined, values }, { onSuccess: () => setEditing(null) })}
      >
        {(errors) => {
          const r = editing === "new" ? null : editing
          return (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Montant (€)" error={errors.amount_cents}>
                  <Input name="amount_cents" inputMode="decimal" defaultValue={moneyInput(r?.amount_cents)} autoFocus />
                </Field>
                <Field label="Jour du mois (1 à 28)" error={errors.day_of_month}>
                  <Input name="day_of_month" type="number" min={1} max={28} defaultValue={r?.day_of_month ?? 1} />
                </Field>
              </div>
              <Field label="Description" error={errors.description}>
                <Input name="description" placeholder="ex. Loyer" defaultValue={r?.description ?? ""} maxLength={200} />
              </Field>
              <CategoryPicker value={r?.category} error={errors.category} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Sous-catégorie (facultatif)" error={errors.subcategory}>
                  <Input name="subcategory" defaultValue={r?.subcategory ?? ""} maxLength={80} />
                </Field>
                <Field label="Premier mois" error={errors.start_month}>
                  <Input type="month" name="start_month" defaultValue={(r?.start_month ?? month).slice(0, 7)} />
                </Field>
                <Field label="Dernier mois (facultatif)" error={errors.end_month}>
                  <Input type="month" name="end_month" defaultValue={r?.end_month?.slice(0, 7) ?? ""} />
                </Field>
                <Field label="Moyen de paiement (facultatif)" error={errors.payment_method}>
                  <Input name="payment_method" defaultValue={r?.payment_method ?? ""} maxLength={40} />
                </Field>
              </div>
            </>
          )
        }}
      </FormDialog>
    </Panel>
  )
}
