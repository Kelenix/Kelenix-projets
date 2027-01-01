"use client"

import { ArrowLeftRight, PiggyBank, Repeat, TriangleAlert, Wallet } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { addMonths, formatDate, formatMonth, monthDays, monthOf } from "@/lib/planner/dates"
import { formatEuros, parseNumber, type Field } from "@/lib/planner/fields"
import { budget, CATEGORIES, isOver, missingRecurring, savedTotal, SAVING_IN, SAVING_OUT, type Operation } from "@/lib/planner/money"
import type { Data } from "@/lib/planner/store"
import { cn } from "@/lib/utils"
import { Collection } from "./collection"
import { useDoc, useItems, usePlanner, useToday } from "./data"
import { AutoText, Bar, Card, Chip, PageHeader, PeriodNav, Stat } from "./ui"

export const OPERATION_KIND = "operation"

const OPERATION_FIELDS: Field[] = [
  { key: "label", label: "Libellé", required: true, placeholder: "Ex. Loyer de mars" },
  { key: "amount", label: "Montant (€)", type: "money", required: true, hint: "Un nombre positif, sans le symbole euro." },
  { key: "category", label: "Catégorie", type: "select", options: CATEGORIES, required: true },
  { key: "date", label: "Date", type: "date", required: true },
  { key: "status", label: "Statut", type: "select", options: ["Prévu", "Réalisé"], required: true },
  { key: "recurring", label: "Revient chaque mois", type: "check" },
]

/** Montant saisi en euros → centimes ; `null` si la case est vide ou illisible. */
const cents = (text: string | null | undefined) => {
  const n = parseNumber(text ?? "")
  return n === null ? null : Math.round(n * 100)
}

/** Reste disponible du mois en cours (accueil). */
export function useMonthAvailable() {
  const today = useToday()
  const days = monthDays(monthOf(today))
  const operations = useItems<Operation>(OPERATION_KIND).map((o) => o.data)
  return operations.length ? budget(operations, days[0]!, days[days.length - 1]!).available.actual : null
}

export function BudgetPage() {
  const today = useToday()
  const { put, patch } = usePlanner()
  const [picked, setPicked] = useState<string | null>(null)
  const month = picked ?? monthOf(today)
  const days = monthDays(month)
  const items = useItems<Operation>(OPERATION_KIND)
  const operations = items.map((o) => o.data)
  const result = budget(operations, days[0]!, days[days.length - 1]!)
  const [limits, setLimits] = useDoc<Record<string, string>>("budget", month)
  const [savings, setSavings] = useDoc<{ target: string; date: string }>("savings", "savings")
  const recurring = missingRecurring(items, month)
  const saved = savedTotal(operations)
  const target = cents(savings.target)
  const overspent = result.lines.filter((line) => isOver(line, cents(limits[line.category])))

  const rows: { label: string; planned: number; actual: number; strong?: boolean }[] = [
    { label: "Solde avant épargne", ...result.balance },
    { label: "Épargne mise de côté", ...result.savings },
    { label: "Reste disponible", ...result.available, strong: true },
  ]
  const grid = "grid grid-cols-2 items-center gap-2 md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]"

  return (
    <div className="space-y-5">
      <PageHeader title="Mon budget mensuel" subtitle="Je sépare les montants attendus des sommes réellement reçues ou dépensées.">
        <PeriodNav unit="Mois" label={formatMonth(month)} onPrev={() => setPicked(monthOf(addMonths(`${month}-01`, -1)))} onNext={() => setPicked(monthOf(addMonths(`${month}-01`, 1)))} onReset={month !== monthOf(today) && (() => setPicked(null))} />
      </PageHeader>

      <div className="pl-rise grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Revenus reçus" value={formatEuros(result.income.actual)} tone="sauge" hint={`${formatEuros(result.income.planned)} attendus`} />
        <Stat label="Dépenses payées" value={formatEuros(result.expense.actual)} tone="rose" hint={`${formatEuros(result.expense.planned)} prévues`} />
        <Stat label="Épargne nette" value={formatEuros(result.savings.actual)} tone="jaune" hint="Versements moins retraits" />
        <Stat label="Reste disponible" value={formatEuros(result.available.actual)} tone={result.available.actual < 0 ? "rose" : "lilas"} hint="Solde moins épargne" />
      </div>

      {(result.available.actual < 0 || overspent.length > 0) && (
        <p role="alert" className="pl-rise flex items-start gap-2 rounded-2xl bg-pl-rose-soft p-3 text-sm font-medium text-pl-prune">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            {result.available.actual < 0 && "Le reste disponible est négatif ce mois-ci. "}
            {overspent.length > 0 && `Budget dépassé : ${overspent.map((l) => l.category).join(", ")}.`}
          </span>
        </p>
      )}

      {recurring.length > 0 && (
        <div className="pl-rise flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-pl-lilas-soft p-3 text-sm text-pl-prune">
          <p className="flex items-center gap-2 font-medium">
            <Repeat className="size-4 shrink-0" /> {recurring.length} opération{recurring.length > 1 ? "s" : ""} récurrente{recurring.length > 1 ? "s" : ""} à prévoir pour ce mois : {recurring.map((o) => o.label).join(", ")}.
          </p>
          <Button
            size="sm"
            onClick={() => {
              recurring.forEach((operation) => put(OPERATION_KIND, operation))
              toast.success("Opérations récurrentes ajoutées en « Prévu ».")
            }}
          >
            Les ajouter
          </Button>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card title="Mes entrées et sorties" tone="sauge" icon={<Wallet />} description="Le budget est un plafond facultatif par catégorie ; sans lui, le prévu est la somme des opérations du mois">
          <div className="space-y-2">
            <div aria-hidden className={cn(grid, "hidden px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase md:grid")}>
              <span>Catégorie</span>
              <span>Budget (€)</span>
              <span>Prévu</span>
              <span>Réel</span>
            </div>
            {result.lines.map((line) => {
              const over = isOver(line, cents(limits[line.category]))
              return (
                <div key={line.category} className={cn(grid, "rounded-xl border bg-card p-2", over && "border-pl-rose bg-pl-rose-soft/50")}>
                  <p className="col-span-2 flex flex-wrap items-center gap-2 text-sm font-medium md:col-span-1">
                    {line.category}
                    <Chip tone={line.income ? "sauge" : "lilas"}>{line.income ? "Revenu" : "Dépense"}</Chip>
                    {over && <Chip tone="rose">Dépassement</Chip>}
                  </p>
                  <label className="col-span-2 block min-w-0 md:col-span-1">
                    <span className="text-xs text-muted-foreground md:sr-only">Budget (€)</span>
                    <AutoText id={`${month}-${line.category}`} rows={1} label={`Budget, ${line.category}`} placeholder="—" value={limits[line.category]} onSave={(value) => setLimits({ [line.category]: value })} />
                  </label>
                  <p className="text-sm tabular-nums">
                    <span className="text-xs text-muted-foreground md:hidden">Prévu : </span>
                    {formatEuros(line.planned)}
                  </p>
                  <p className="text-sm font-semibold tabular-nums">
                    <span className="text-xs font-normal text-muted-foreground md:hidden">Réel : </span>
                    {formatEuros(line.actual)}
                  </p>
                </div>
              )
            })}
            {rows.map((row) => (
              <div key={row.label} className={cn(grid, "rounded-xl p-2.5 text-sm", row.strong ? "bg-pl-prune font-semibold text-white" : "bg-pl-sauge-soft font-medium text-pl-prune")}>
                <p className="col-span-2 md:col-span-2">{row.label}</p>
                <p className="tabular-nums">
                  <span className="text-xs font-normal opacity-80 md:hidden">Prévu : </span>
                  {formatEuros(row.planned)}
                </p>
                <p className="tabular-nums">
                  <span className="text-xs font-normal opacity-80 md:hidden">Réel : </span>
                  {formatEuros(row.actual)}
                </p>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Mon épargne" tone="jaune" icon={<PiggyBank />} delay={1} description="Ce que j'ai mis de côté, à part de ce que je peux encore dépenser">
          <div className="space-y-4">
            <p className="font-display text-4xl font-semibold text-pl-prune tabular-nums">{formatEuros(saved)}</p>
            {target !== null && target > 0 && (
              <>
                <Bar value={Math.max(0, (saved / target) * 100)} label="Progression vers mon objectif d'épargne" tone="jaune" />
                <p className="text-sm text-muted-foreground">
                  {Math.max(0, Math.round((saved / target) * 100))} % de mon objectif de {formatEuros(target)}
                  {savings.date ? `, visé pour le ${/^\d{4}-\d{2}-\d{2}$/.test(savings.date) ? formatDate(savings.date) : savings.date}` : ""}. {saved >= target ? "Objectif atteint !" : `Il manque ${formatEuros(target - saved)}.`}
                </p>
              </>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-sm font-medium">
                Montant cible (€)
                <AutoText id="savings-target" rows={1} label="Montant cible de mon épargne" placeholder="Ex. 2 000" value={savings.target} onSave={(value) => setSavings({ target: value })} />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Date visée
                <AutoText id="savings-date" rows={1} label="Date visée pour mon épargne" placeholder="jj/mm/2027" value={savings.date} onSave={(value) => setSavings({ date: value })} />
              </label>
            </div>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <ArrowLeftRight className="mt-0.5 size-3.5 shrink-0" /> Un versement ou un retrait s&apos;ajoute comme une opération, avec la catégorie « {SAVING_IN} » ou « {SAVING_OUT} ». Un transfert vers l&apos;épargne ne compte pas comme une dépense.
            </p>
          </div>
        </Card>
      </div>

      <Collection
        kind={OPERATION_KIND}
        title={`Mes opérations de ${formatMonth(month).toLowerCase()}`}
        tone="lilas"
        icon={<ArrowLeftRight />}
        delay={2}
        description="Une bourse ou un salaire attendu reste « Prévu » jusqu'au versement : je mets alors à jour la même opération"
        fields={OPERATION_FIELDS}
        filter={(data) => monthOf(String(data.date)) === month}
        defaults={{ date: month === monthOf(today) ? today : days[0]!, status: "Réalisé", category: "Courses et repas" } as Data}
        addLabel="Nouvelle opération"
        empty="Aucune opération ce mois-ci."
        sort={(a, b) => String(b.date).localeCompare(String(a.date))}
        csv={`operations-${month}`}
        extra={(o) => (o.data.status === "Prévu" ? <Chip tone="jaune">Prévu</Chip> : null)}
        actions={(o) =>
          o.data.status === "Prévu" ? (
            <DropdownMenuItem onSelect={() => patch(o.id, { status: "Réalisé" })}>
              <Wallet /> Marquer comme réalisée
            </DropdownMenuItem>
          ) : null
        }
      />
    </div>
  )
}
