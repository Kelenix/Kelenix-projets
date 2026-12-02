"use client"

import { Field } from "@/components/field"
import { NativeSelect } from "@/components/native-select"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { todayISO } from "@/lib/domain"
import { CATEGORIES, CATEGORY_INFO, CATEGORY_LABELS, type Category } from "@/lib/finance"
import { useSaveFinance } from "@/lib/finance-queries"
import { expenseSchema, incomeSchema } from "@/lib/finance-schemas"
import { CategoryDot, FormDialog, moneyInput, useFinanceContext, type EditTarget } from "./ui"

/** Choix du type de dépense : chaque enveloppe avec ses exemples, pour savoir où ranger la dépense. */
export function CategoryPicker({ value, error }: { value?: Category; error?: string }) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1.5 text-sm font-medium">Type de dépense</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {CATEGORIES.map((c) => (
          <label
            key={c}
            className="flex cursor-pointer gap-2.5 rounded-lg border p-2.5 transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary/5"
          >
            <input type="radio" name="category" value={c} defaultChecked={(value ?? "essentials") === c} className="mt-1 accent-primary" />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <CategoryDot category={c} /> {CATEGORY_LABELS[c]}
              </span>
              <span className="block text-xs text-muted-foreground">{CATEGORY_INFO[c].examples}</span>
            </span>
          </label>
        ))}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </fieldset>
  )
}

/** Fenêtres d'ajout et de modification d'un revenu ou d'une dépense, communes à tous les onglets. */
export function EntryDialogs({ target, onClose }: { target: EditTarget | null; onClose: () => void }) {
  const { month } = useFinanceContext()
  const saveIncome = useSaveFinance("fin_incomes", "Revenu enregistré : il est réparti dans vos enveloppes.")
  const saveExpense = useSaveFinance("fin_expenses", "Dépense enregistrée.")
  // Date proposée : aujourd'hui pour le mois en cours, sinon le 1er du mois affiché.
  const defaultDate = todayISO().slice(0, 7) === month.slice(0, 7) ? todayISO() : month
  const income = target?.kind === "income" ? (target.item ?? null) : null
  const expense = target?.kind === "expense" ? (target.item ?? null) : null

  return (
    <>
      <FormDialog
        open={target?.kind === "income"}
        onClose={onClose}
        title={income ? "Modifier le revenu" : "Ajouter un revenu"}
        description="Seuls les revenus reçus sont répartis dans vos enveloppes."
        schema={incomeSchema}
        pending={saveIncome.isPending}
        onSubmit={(values) => saveIncome.mutate({ id: income?.id, values }, { onSuccess: onClose })}
      >
        {(errors) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Montant (€)" error={errors.amount_cents}>
                <Input name="amount_cents" inputMode="decimal" placeholder="ex. 1 450,00" defaultValue={moneyInput(income?.amount_cents)} autoFocus />
              </Field>
              <Field label="Date de réception" error={errors.received_on}>
                <Input type="date" name="received_on" defaultValue={income?.received_on ?? defaultDate} />
              </Field>
              <Field label="Source" error={errors.source}>
                <Input name="source" placeholder="ex. Salaire, mission, vente" defaultValue={income?.source ?? ""} maxLength={120} />
              </Field>
              <Field label="Statut">
                <NativeSelect name="status" defaultValue={income?.status ?? "received"}>
                  <option value="received">Reçu</option>
                  <option value="expected">Prévu (pas encore reçu)</option>
                </NativeSelect>
              </Field>
            </div>
            <Field label="Note (facultatif)" error={errors.note}>
              <Textarea name="note" rows={2} defaultValue={income?.note ?? ""} />
            </Field>
          </>
        )}
      </FormDialog>

      <FormDialog
        open={target?.kind === "expense"}
        onClose={onClose}
        title={expense ? "Modifier la dépense" : "Ajouter une dépense"}
        description="Le montant est déduit de l'enveloppe du type choisi."
        schema={expenseSchema}
        pending={saveExpense.isPending}
        onSubmit={(values) => saveExpense.mutate({ id: expense?.id, values }, { onSuccess: onClose })}
      >
        {(errors) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Montant (€)" error={errors.amount_cents}>
                <Input name="amount_cents" inputMode="decimal" defaultValue={moneyInput(expense?.amount_cents)} autoFocus />
              </Field>
              <Field label="Date" error={errors.spent_on}>
                <Input type="date" name="spent_on" defaultValue={expense?.spent_on ?? defaultDate} />
              </Field>
            </div>
            <Field label="Description" error={errors.description}>
              <Input name="description" placeholder="ex. Courses de la semaine" defaultValue={expense?.description ?? ""} maxLength={200} />
            </Field>
            <CategoryPicker value={expense?.category} error={errors.category} />
            {/* Champs facultatifs repliés : la saisie courante se limite à l'essentiel. */}
            <details open={!!(expense?.subcategory || expense?.payment_method || expense?.note)} className="rounded-lg border px-3 py-2">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground">Détails facultatifs</summary>
              <div className="mt-3 space-y-4 pb-1">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Sous-catégorie" error={errors.subcategory}>
                    <Input name="subcategory" placeholder="ex. Alimentation" defaultValue={expense?.subcategory ?? ""} maxLength={80} />
                  </Field>
                  <Field label="Moyen de paiement" error={errors.payment_method}>
                    <Input name="payment_method" placeholder="ex. Carte" defaultValue={expense?.payment_method ?? ""} maxLength={40} />
                  </Field>
                </div>
                <Field label="Note" error={errors.note}>
                  <Textarea name="note" rows={2} defaultValue={expense?.note ?? ""} />
                </Field>
              </div>
            </details>
          </>
        )}
      </FormDialog>
    </>
  )
}
