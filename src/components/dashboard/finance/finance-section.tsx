"use client"

import { Plus, Settings } from "lucide-react"
import { useState } from "react"
import { ErrorState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { currentMonth, formatMoney } from "@/lib/finance"
import { useFinance } from "@/lib/finance-queries"
import { AllocationTab } from "./allocation-tab"
import { ExpensesTab } from "./expenses-tab"
import { EntryDialogs } from "./forms"
import { HistoryTab } from "./history-tab"
import { IncomesTab } from "./incomes-tab"
import { OverviewTab } from "./overview-tab"
import { SavingsTab } from "./savings-tab"
import { SettingsDialog } from "./settings-dialog"
import { FinanceProvider, MonthNavigator, type EditTarget } from "./ui"

/** Onglets dans l'ordre d'utilisation : voir, répartir, saisir les revenus puis les dépenses, suivre. */
const TABS = [
  { value: "overview", label: "Vue d'ensemble", Content: OverviewTab },
  { value: "allocation", label: "Répartition", Content: AllocationTab },
  { value: "incomes", label: "Revenus", Content: IncomesTab },
  { value: "expenses", label: "Dépenses", Content: ExpensesTab },
  { value: "savings", label: "Épargne et investissements", Content: SavingsTab },
  { value: "history", label: "Historique", Content: HistoryTab },
] as const

/**
 * Espace financier personnel (administrateurs) : données privées, chargées une fois et partagées
 * par tous les onglets ; le mois affiché est commun à tous. Toute saisie recalcule aussitôt
 * l'ensemble des onglets. Les ajouts de revenu et de dépense se font depuis un seul endroit.
 */
export function FinanceSection() {
  const query = useFinance()
  const [tab, setTab] = useState<string>("overview")
  const [month, setMonth] = useState(currentMonth)
  const [entry, setEntry] = useState<EditTarget | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />
  if (query.isPending)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full max-w-2xl rounded-lg" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </div>
    )

  const { data, settings } = query.data
  return (
    <FinanceProvider
      value={{
        data,
        settings,
        month,
        setMonth,
        money: (cents, signed) => formatMoney(cents, settings.currency, { signed }),
        openTab: setTab,
        edit: setEntry,
      }}
    >
      <Tabs value={tab} onValueChange={setTab} className="gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Défilement horizontal seulement (mobile) : pas de barre verticale parasite. */}
          <div className="-mx-4 max-w-[calc(100%+2rem)] overflow-x-auto overflow-y-hidden px-4 py-0.5 md:mx-0 md:max-w-full md:px-0">
            <TabsList aria-label="Rubriques de l'espace financier" className="w-max">
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <MonthNavigator />
              <Button variant="ghost" size="icon-sm" aria-label="Paramètres des finances" onClick={() => setSettingsOpen(true)}>
                <Settings />
              </Button>
            </div>
            <Button size="sm" onClick={() => setEntry({ kind: "income" })}>
              <Plus aria-hidden /> Ajouter un revenu
            </Button>
            <Button size="sm" variant="outline" onClick={() => setEntry({ kind: "expense" })}>
              <Plus aria-hidden /> Ajouter une dépense
            </Button>
          </div>
        </div>
        {TABS.map(({ value, Content }) => (
          <TabsContent key={value} value={value} className="space-y-5">
            {tab === value && <Content />}
          </TabsContent>
        ))}
      </Tabs>
      <EntryDialogs target={entry} onClose={() => setEntry(null)} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </FinanceProvider>
  )
}
