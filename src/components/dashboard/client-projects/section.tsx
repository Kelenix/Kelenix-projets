"use client"

import { FileUp, FolderKanban, SearchIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { EmptyState, ErrorState } from "@/components/empty-state"
import { ShowMore } from "@/components/show-more"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useClientMoney, usePhases } from "@/lib/client-project-queries"
import {
  asCurrency,
  daysLate,
  formatAmount,
  formatByCurrency,
  isActive,
  isReceivable,
  LIST_FILTERS,
  matchesFilter,
  paymentSummary,
  taskSummary,
  watchlist,
  type Billing,
  type Currency,
  type Installment,
  type ListFilter,
  type Payment,
} from "@/lib/client-projects"
import { formatDate, normalize, type Client, type Project, type Task } from "@/lib/domain"
import { useClients, useProjects, useTasks } from "@/lib/queries"
import { cn } from "@/lib/utils"
import { useDashboard } from "../state"
import { ProjectStatusBadge } from "../tasks/task-meta"
import { ProjectSheet } from "./project-sheet"

/** Un projet avec tout ce qu'il faut pour sa carte et sa fiche ; `money` absent pour un collaborateur. */
export type ProjectRow = {
  project: Project
  client?: Client
  tasks: Task[]
  progress: ReturnType<typeof taskSummary>
  late: number
  billing?: Billing
  installments: Installment[]
  payments: Payment[]
  money?: ReturnType<typeof paymentSummary>
}

const byPosition = (a: Task, b: Task) => a.position - b.position || a.created_at.localeCompare(b.created_at)

/**
 * Projets clients : indicateurs, puis la liste (recherche et filtres) ou, quand un projet est
 * ouvert, sa fiche, chacune sur toute la largeur.
 */
export function ClientProjectsSection() {
  const { isOwner, projectId, openDialog } = useDashboard()
  const projectsQuery = useProjects()
  const { data: tasks = [] } = useTasks()
  const { data: clients = [] } = useClients()
  const { data: phases = [] } = usePhases()
  const { data: money } = useClientMoney(isOwner)

  const rows = useMemo(() => {
    const clientById = new Map(clients.map((c) => [c.id, c]))
    const tasksByProject = Map.groupBy(tasks, (t) => t.project_id)
    const installmentsByProject = Map.groupBy(money?.installments ?? [], (i) => i.project_id)
    const paymentsByProject = Map.groupBy(money?.payments ?? [], (p) => p.project_id)
    return (projectsQuery.data ?? []).map((project): ProjectRow => {
      const projectTasks = (tasksByProject.get(project.id) ?? []).sort(byPosition)
      const billing = money?.billing.get(project.id)
      const payments = paymentsByProject.get(project.id) ?? []
      return {
        project,
        client: project.client_id ? clientById.get(project.client_id) : undefined,
        tasks: projectTasks,
        progress: taskSummary(projectTasks),
        late: daysLate(project),
        billing,
        installments: installmentsByProject.get(project.id) ?? [],
        payments,
        money: billing && paymentSummary(billing.budget_cents, payments),
      }
    })
  }, [projectsQuery.data, tasks, clients, money])

  if (projectsQuery.isError) return <ErrorState onRetry={() => projectsQuery.refetch()} />
  if (projectsQuery.isPending)
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      </div>
    )

  if (rows.length === 0)
    return (
      <EmptyState
        icon={FolderKanban}
        title="Aucun projet client"
        description={
          isOwner
            ? "Importez un cahier des charges : l'IA crée le projet, ses phases et ses tâches. Ou partez d'un projet vide."
            : "Vous n'avez encore accès à aucun projet."
        }
        action={
          isOwner && (
            <Button onClick={() => openDialog({ type: "import" })}>
              <FileUp aria-hidden /> Importer un cahier des charges
            </Button>
          )
        }
      />
    )

  const selected = rows.find((r) => r.project.id === projectId)
  return (
    <div className="space-y-5">
      <Indicators rows={rows} />
      {projectId && !selected && (
        <p role="status" className="rounded-xl border border-dashed bg-card/60 px-4 py-3 text-sm text-muted-foreground">
          Ce projet n&apos;existe plus ou vous n&apos;y avez pas accès.
        </p>
      )}
      {/* Pleine largeur : la liste, ou la fiche ouverte. La liste est masquée sans être démontée,
          pour retrouver son filtre et sa recherche au retour. */}
      <ProjectList rows={rows} hidden={!!selected} />
      {selected && <ProjectSheet key={selected.project.id} row={selected} phases={phases.filter((p) => p.project_id === selected.project.id)} />}
    </div>
  )
}

// ─── Indicateurs ────────────────────────────────────────────────────────────
function Indicators({ rows }: { rows: ProjectRow[] }) {
  const { isOwner, navigate } = useDashboard()
  const watch = watchlist(
    rows.map((r) => r.project),
    rows.flatMap((r) => r.installments),
    rows.flatMap((r) => r.payments)
  )
  const names = new Map(rows.map((r) => [r.project.id, r.project.name]))
  const cashed: Partial<Record<Currency, number>> = {}
  const due: Partial<Record<Currency, number>> = {}
  for (const r of rows) {
    if (!r.billing || !r.money) continue
    const currency = asCurrency(r.billing.currency)
    cashed[currency] = (cashed[currency] ?? 0) + r.money.paid
    if (isReceivable(r.project.status)) due[currency] = (due[currency] ?? 0) + r.money.remaining
  }
  const alerts = [
    ...watch.late.map((p) => ({ id: p.id, text: `${p.name} — en retard de ${daysLate(p)} j` })),
    ...watch.dueSoon.map((i) => ({ id: i.project_id, text: `${names.get(i.project_id)} — ${i.label}, ${formatDate(i.due_date)}` })),
  ]

  return (
    <div className={cn("grid grid-cols-2 gap-3", isOwner && "xl:grid-cols-4")}>
      <Card label="Projets actifs" value={rows.filter((r) => isActive(r.project.status)).length} />
      {isOwner && (
        <>
          <Card label="Encaissé" value={formatByCurrency(cashed)} />
          <Card label="Reste à encaisser" value={formatByCurrency(due)} />
        </>
      )}
      <Card
        label="À surveiller"
        value={
          isOwner
            ? `${watch.late.length} en retard · ${watch.dueSoon.length} échéance${watch.dueSoon.length > 1 ? "s" : ""} sous 7 jours`
            : `${watch.late.length} en retard`
        }
        alert={alerts.length > 0}
      >
        {alerts.length > 0 && (
          <ul className="mt-1 space-y-0.5">
            {alerts.slice(0, 3).map((a, i) => (
              <li key={i}>
                <button type="button" className="w-full truncate text-left text-xs text-destructive hover:underline" onClick={() => navigate({ projectId: a.id })}>
                  {a.text}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Card({ label, value, alert, children }: { label: string; value: string | number; alert?: boolean; children?: React.ReactNode }) {
  return (
    <div className={cn("min-w-0 rounded-xl border bg-card p-3 shadow-xs sm:p-4", alert && "border-destructive/40")}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-1 font-semibold tracking-tight tabular-nums", typeof value === "number" ? "text-2xl" : "text-base", alert && "text-destructive")}>
        {value}
      </p>
      {children}
    </div>
  )
}

/** Barre de progression fine (vert : payé, bleu : tâches). */
export function Bar({ value, label, className }: { value: number; label: string; className: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full", className)} style={{ width: `${Math.min(value, 100)}%` }} />
    </div>
  )
}

// ─── Liste ──────────────────────────────────────────────────────────────────
function ProjectList({ rows, hidden }: { rows: ProjectRow[]; hidden: boolean }) {
  const { isOwner, projectId, navigate } = useDashboard()
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<ListFilter>("active")
  const filters = (Object.keys(LIST_FILTERS) as ListFilter[]).filter((f) => isOwner || f !== "balance")

  const q = normalize(query.trim())
  const visible = rows.filter(
    (r) =>
      matchesFilter(filter, r.project.status, r.money?.remaining ?? 0) &&
      (!q || [r.project.name, r.client?.name, r.client?.email, r.client?.phone].some((text) => text && normalize(text).includes(q)))
  )

  return (
    <section aria-label="Liste des projets" hidden={hidden} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Rechercher un projet"
            placeholder="Client, projet ou contact"
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div role="group" aria-label="Filtrer les projets" className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {LIST_FILTERS[f]}
            </Button>
          ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card/60 px-4 py-8 text-center text-sm text-muted-foreground">Aucun projet ne correspond.</p>
      ) : (
        <ShowMore key={`${filter}-${q}`} items={visible} pageSize={30}>
          {(page) => (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {page.map((r) => {
                const selected = r.project.id === projectId
                return (
                  <li key={r.project.id}>
                    <button
                      type="button"
                      onClick={() => navigate({ projectId: r.project.id, taskId: null })}
                      aria-current={selected ? "true" : undefined}
                      className={cn(
                        "h-full w-full space-y-2 rounded-xl border bg-card p-3 text-left shadow-xs transition hover:border-blue-500/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                        selected && "border-blue-500 ring-2 ring-blue-500/25"
                      )}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-xs text-muted-foreground">{r.client?.name ?? "Sans client"}</span>
                          <span className="line-clamp-2 font-medium break-words">{r.project.name}</span>
                        </span>
                        <ProjectStatusBadge status={r.project.status} />
                      </span>
                      {r.money && r.billing && r.billing.budget_cents > 0 && (
                        <span className="block space-y-1">
                          <span className="block text-xs text-muted-foreground">
                            Payé {r.money.percent} % · reste {formatAmount(r.money.remaining, r.billing.currency)}
                          </span>
                          <Bar value={r.money.percent} label="Part du budget payée" className="bg-emerald-500" />
                        </span>
                      )}
                      <span className="block space-y-1">
                        <span className="block text-xs text-muted-foreground">Tâches {r.progress.percent} %</span>
                        <Bar value={r.progress.percent} label="Part des tâches faites" className="bg-blue-500" />
                      </span>
                      {r.late > 0 && <span className="block text-xs font-medium text-destructive">en retard de {r.late} j</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </ShowMore>
      )}
    </section>
  )
}
