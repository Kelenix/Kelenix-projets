"use client"

import { Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { Field } from "@/components/field"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  addMonths,
  ALL_MONTHS,
  allocate,
  CATEGORIES,
  CATEGORY_INFO,
  CATEGORY_LABELS,
  DEFAULT_RULE,
  isValidRule,
  monthLabel,
  monthSummary,
  ruleFor,
  ruleTotal,
  TRANSFER_ACTIONS,
  type Category,
  type Rule,
  type RuleScope,
  type TransferAction,
} from "@/lib/finance"
import { useDeleteFinance, useSaveFinance, useSaveRule } from "@/lib/finance-queries"
import { transferSchema } from "@/lib/finance-schemas"
import { cn } from "@/lib/utils"
import { CategoryDot, FormDialog, formatPct, moneyInput, Panel, useFinanceContext } from "./ui"

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const toInputs = (rule: Rule) => Object.fromEntries(CATEGORIES.map((c) => [c, formatPct(rule[c])])) as Record<Category, string>

export function AllocationTab() {
  const { data, month } = useFinanceContext()
  const { rule } = ruleFor(month, data.rules)
  return (
    <>
      {/* Remonté à chaque changement enregistré : les champs repartent de la règle en vigueur. */}
      <RuleEditor key={`${month}-${JSON.stringify(rule)}`} />
      <CarryOver />
      <RuleHistory />
    </>
  )
}

/** Pourcentages modifiables, total vérifié en direct, montants du mois recalculés immédiatement. */
function RuleEditor() {
  const { data, month, money } = useFinanceContext()
  const summary = monthSummary(month, data)
  const current = ruleFor(month, data.rules)
  const saveRule = useSaveRule()
  const [values, setValues] = useState(() => toInputs(current.rule))
  const [scope, setScope] = useState<RuleScope>(current.source === "only" ? "only" : "all")
  const rule = Object.fromEntries(CATEGORIES.map((c) => [c, Number(values[c].replace(",", ".")) || 0])) as Rule
  const total = ruleTotal(rule)
  const valid = isValidRule(rule) && CATEGORIES.every((c) => /^\d+([.,]\d{1,2})?$/.test(values[c].trim()))
  const changed = CATEGORIES.some((c) => rule[c] !== current.rule[c])
  const preview = allocate(summary.income, rule)
  const label = monthLabel(month)
  const scopes: Record<RuleScope, { label: string; hint: string }> = {
    all: { label: "Tous les mois", hint: "Tous vos mois, passés et à venir, utilisent cette répartition." },
    from: { label: `À partir de ${label}`, hint: `${capitalize(label)} et les mois suivants utilisent cette répartition ; les mois précédents gardent la leur.` },
    only: { label: `${capitalize(label)} uniquement`, hint: `Exception : seul ${label} utilise cette répartition.` },
  }

  return (
    <Panel
      title="Votre répartition"
      description={
        current.source === "only"
          ? `${capitalize(label)} utilise une répartition qui lui est propre.`
          : current.source === "default"
            ? "Répartition par défaut : 25 / 15 / 50 / 10. Adaptez-la à votre situation."
            : current.since === ALL_MONTHS
              ? "Appliquée à tous les mois."
              : `En vigueur depuis ${monthLabel(current.since!)}.`
      }
    >
      <p className="mb-3 text-sm text-muted-foreground">
        Chaque revenu reçu est réparti automatiquement dans ces 4 enveloppes. Après enregistrement, la vue d&apos;ensemble, les dépenses et
        l&apos;historique se recalculent aussitôt.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {CATEGORIES.map((c) => (
          <label key={c} className="flex flex-col gap-1 rounded-lg border p-3">
            <span className="flex items-center gap-2 text-sm font-medium">
              <CategoryDot category={c} /> {CATEGORY_LABELS[c]}
            </span>
            <span className="text-xs text-muted-foreground">{CATEGORY_INFO[c].purpose}</span>
            <span className="text-xs text-muted-foreground">Ex. : {CATEGORY_INFO[c].examples}.</span>
            <span className="mt-auto flex items-center gap-2 pt-2">
              <Input
                aria-label={`Pourcentage ${CATEGORY_LABELS[c]}`}
                inputMode="decimal"
                value={values[c]}
                onChange={(e) => setValues({ ...values, [c]: e.target.value })}
                className="h-9 w-20 text-right tabular-nums"
              />
              <span className="text-sm text-muted-foreground">%</span>
              <span className="ml-auto text-sm font-semibold tabular-nums">{money(preview[c])}</span>
            </span>
          </label>
        ))}
      </div>
      <p role="status" className={cn("mt-3 text-sm font-medium", total === 100 ? "text-muted-foreground" : "text-destructive")}>
        Total : {formatPct(total)} %{total !== 100 && " — la somme doit être égale à 100 %."}
        {summary.income > 0 && total === 100 && ` · ${money(summary.income)} reçus en ${label}`}
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <Field label="S'applique à" className="w-full sm:w-64">
          <NativeSelect value={scope} onChange={(e) => setScope(e.target.value as RuleScope)}>
            {(Object.keys(scopes) as RuleScope[]).map((s) => (
              <option key={s} value={s}>
                {scopes[s].label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Button disabled={!valid || saveRule.isPending} onClick={() => saveRule.mutate({ month, scope, rule, rules: data.rules })}>
          Enregistrer la répartition
        </Button>
        <Button variant="ghost" onClick={() => setValues(toInputs(DEFAULT_RULE))}>
          Revenir à 25 / 15 / 50 / 10
        </Button>
        {changed && <span className="text-sm font-medium text-[oklch(0.5_0.14_55)] dark:text-warning">Modifications non enregistrées</span>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{scopes[scope].hint}</p>
    </Panel>
  )
}

/** Règles enregistrées, affichées seulement s'il en existe plus d'une (ou une exception). */
function RuleHistory() {
  const { data } = useFinanceContext()
  if (!data.rules.some((r) => !(r.scope === "from" && r.month === ALL_MONTHS))) return null
  return (
    <Panel title="Répartitions enregistrées" description="Un mois utilise sa répartition propre, sinon la plus récente « à partir de » qui le précède.">
      <ul className="divide-y text-sm">
        {data.rules.map((r) => (
          <li key={`${r.month}-${r.scope}`} className="flex flex-wrap items-center gap-3 py-2">
            <span className="w-56 font-medium first-letter:uppercase">
              {r.month === ALL_MONTHS ? "Tous les mois" : r.scope === "only" ? `${monthLabel(r.month)} uniquement` : `À partir de ${monthLabel(r.month)}`}
            </span>
            {CATEGORIES.map((c) => (
              <span key={c} className="flex items-center gap-1.5 text-muted-foreground">
                <CategoryDot category={c} /> {formatPct(Number(r[c]))} %
              </span>
            ))}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/**
 * Argent non utilisé : reporter sur le mois suivant, transférer vers Croissance ou Stabilité, ou
 * le laisser disponible. Un transfert interne déplace un budget, jamais un revenu.
 */
function CarryOver() {
  const { data, month, money } = useFinanceContext()
  const summary = monthSummary(month, data)
  const save = useSaveFinance("fin_transfers", "Opération enregistrée.")
  const remove = useDeleteFinance("fin_transfers", "Opération annulée.")
  const confirm = useConfirm()
  const [open, setOpen] = useState(false)
  const transfers = data.transfers.filter((t) => t.month === month)
  const incoming = data.transfers.filter((t) => t.month === addMonths(month, -1) && t.action === "next_month")
  const leftovers = CATEGORIES.filter((c) => summary.remaining[c] > 0)

  return (
    <Panel
      title={`Argent non utilisé — ${monthLabel(month)}`}
      description="Reportez le reste d'une enveloppe sur le mois suivant, ou transférez-le vers Croissance ou Stabilité."
      actions={
        <Button variant="outline" disabled={leftovers.length === 0} onClick={() => setOpen(true)}>
          Reporter ou transférer
        </Button>
      }
    >
      <ul className="grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
        {CATEGORIES.map((c) => (
          <li key={c} className="flex items-center gap-2 rounded-lg border px-3 py-2">
            <CategoryDot category={c} /> {CATEGORY_LABELS[c]}
            <span className={cn("ml-auto font-medium tabular-nums", summary.remaining[c] < 0 && "text-destructive")}>{money(summary.remaining[c])}</span>
          </li>
        ))}
      </ul>
      {(transfers.length > 0 || incoming.length > 0) && (
        <ul className="mt-4 divide-y border-t text-sm" aria-label="Opérations du mois">
          {incoming.map((t) => (
            <li key={t.id} className="flex items-center gap-2 py-2 text-muted-foreground">
              <CategoryDot category={t.from_category} />
              Reçu de {monthLabel(t.month)} ({CATEGORY_LABELS[t.from_category]}) : <span className="font-medium text-foreground">{money(t.amount_cents)}</span>
            </li>
          ))}
          {transfers.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
              <CategoryDot category={t.from_category} />
              <span>
                {CATEGORY_LABELS[t.from_category]} → {TRANSFER_ACTIONS[t.action as TransferAction]}
              </span>
              <span className="ml-auto font-medium tabular-nums">{money(t.amount_cents)}</span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Annuler cette opération"
                onClick={async () => {
                  if (await confirm({ title: "Annuler cette opération ?", description: "Les budgets concernés seront recalculés.", confirmLabel: "Annuler l'opération", destructive: true }))
                    remove.mutate(t.id)
                }}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Reporter ou transférer"
        description={`Argent non utilisé en ${monthLabel(month)}.`}
        schema={transferSchema}
        pending={save.isPending}
        onSubmit={(values) => {
          const max = summary.remaining[values.from_category]
          if (values.amount_cents > max) return void toast.error(`Au maximum ${money(max)} disponibles.`)
          save.mutate({ values: { ...values, month } }, { onSuccess: () => setOpen(false) })
        }}
      >
        {(errors) => <CarryFields categories={leftovers} remaining={summary.remaining} errors={errors} />}
      </FormDialog>
    </Panel>
  )
}

function CarryFields({ categories, remaining, errors }: { categories: Category[]; remaining: Record<Category, number>; errors: Record<string, string> }) {
  const { settings, money } = useFinanceContext()
  const defaults = (settings.carry_defaults ?? {}) as Record<string, TransferAction>
  const [from, setFrom] = useState<Category>(categories[0] ?? "essentials")
  const actions = (Object.keys(TRANSFER_ACTIONS) as TransferAction[]).filter((a) => a !== from)
  const [action, setAction] = useState<TransferAction>(defaults[from] ?? "next_month")
  const [amount, setAmount] = useState(moneyInput(remaining[from]))

  return (
    <>
      <Field label="Enveloppe" error={errors.from_category}>
        <NativeSelect
          name="from_category"
          value={from}
          onChange={(e) => {
            const c = e.target.value as Category
            setFrom(c)
            setAction(defaults[c] && defaults[c] !== c ? defaults[c] : "next_month")
            setAmount(moneyInput(remaining[c]))
          }}
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]} — reste {money(remaining[c])}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Que faire de cet argent ?" error={errors.action}>
        <NativeSelect name="action" value={actions.includes(action) ? action : "next_month"} onChange={(e) => setAction(e.target.value as TransferAction)}>
          {actions.map((a) => (
            <option key={a} value={a}>
              {TRANSFER_ACTIONS[a]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Montant (€)" error={errors.amount_cents}>
        <Input name="amount_cents" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <input type="hidden" name="note" value="" />
    </>
  )
}
