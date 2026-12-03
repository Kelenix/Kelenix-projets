"use client"

import { ArrowLeft, ClipboardCopy, Pencil, Trash2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { Field } from "@/components/field"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useDeleteProject, useSaveBilling } from "@/lib/client-project-queries"
import {
  clientRecap,
  formatAmount,
  installmentStates,
  nextInstallment,
  PROJECT_KIND_LABELS,
  type Phase,
} from "@/lib/client-projects"
import { formatDate, PROJECT_ROLE_LABELS, PROJECT_STATUS_LABELS, type Project, type ProjectStatus, type Task } from "@/lib/domain"
import { useProfiles, useUpdateProject } from "@/lib/queries"
import { cn } from "@/lib/utils"
import { ProjectProgress } from "../project-progress"
import { BudgetMeter, Milestones, TaskCountsRow } from "../project-tracking"
import { useDashboard } from "../state"
import { TagChips, TagPicker } from "../tags"
import { Assignee } from "../tasks/task-meta"
import { TaskViews } from "../tasks/task-views"
import { ProjectTime } from "../time-sessions"
import { PaymentsTab } from "./payments-tab"
import { Bar, type ProjectRow } from "./section"
import { TasksTab } from "./tasks-tab"

/** Demande confirmation avant de passer un projet « Livré » si des tâches restent ouvertes. */
export function useConfirmClosure() {
  const confirm = useConfirm()
  return (project: Project, tasks: Task[]) => {
    const open = tasks.filter((t) => t.project_id === project.id && t.status !== "done").length
    return confirm({
      title: `Marquer « ${project.name} » comme livré ?`,
      description:
        open > 0 ? (
          <p>
            <strong className="text-destructive">
              {open} {open > 1 ? "tâches sont encore ouvertes" : "tâche est encore ouverte"}.
            </strong>{" "}
            Le projet passera au statut « Livré » ; les tâches restent consultables et modifiables.
          </p>
        ) : (
          "Toutes les tâches sont terminées. Le projet passera au statut « Livré »."
        ),
      confirmLabel: "Marquer livré",
    })
  }
}

/** Prénom de l'utilisateur, pour signer le récapitulatif (« Lionel — Kelenix Tech »). */
const firstName = (fullName: string) => fullName.replace(/\(.*?\)/g, "").trim().split(/\s+/)[0] ?? fullName

export function ProjectSheet({ row, phases }: { row: ProjectRow; phases: Phase[] }) {
  const { isOwner, canManage, openDialog, navigate, viewer } = useDashboard()
  const { project, client, tasks, billing, money } = row
  const manage = canManage(project.id)
  const updateProject = useUpdateProject()
  const deleteProject = useDeleteProject()
  const confirm = useConfirm()
  const confirmClosure = useConfirmClosure()
  const [tab, setTab] = useState("tasks")
  const ref = useRef<HTMLElement>(null)
  const installments = installmentStates(row.installments, row.payments)
  const next = nextInstallment(installments)

  // La fiche remplace la liste : on l'affiche depuis son début, où que l'on était dans la liste.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start" })
  }, [])

  async function changeStatus(status: ProjectStatus) {
    if (status === "done" && !(await confirmClosure(project, tasks))) return
    updateProject.mutate({ id: project.id, values: { status } }, { onSuccess: () => toast.success(`Statut : ${PROJECT_STATUS_LABELS[status]}.`) })
  }

  async function remove() {
    const ok = await confirm({
      title: `Supprimer « ${project.name} » ?`,
      description: (
        <p>
          Le projet sera <strong>définitivement</strong> supprimé avec ses {tasks.length} tâche{tasks.length > 1 ? "s" : ""}, les heures
          chronométrées, ses phases, son échéancier et ses {row.payments.length} paiement{row.payments.length > 1 ? "s" : ""} enregistré
          {row.payments.length > 1 ? "s" : ""}. Cette action est irréversible.
        </p>
      ),
      confirmLabel: "Supprimer définitivement",
      destructive: true,
    })
    if (ok)
      deleteProject.mutate(project.id, {
        onSuccess: () => {
          toast.success("Projet supprimé.")
          navigate({ projectId: null, taskId: null })
        },
      })
  }

  async function copyRecap() {
    const text = clientRecap({
      title: project.name,
      currency: billing?.currency ?? "XAF",
      budgetCents: billing?.budget_cents ?? 0,
      tasksPercent: row.progress.percent,
      installments,
      payments: row.payments,
      dueDate: project.due_date,
      signature: `${firstName(viewer.full_name)}, Kelenix Tech`,
    })
    try {
      await navigator.clipboard.writeText(text)
      toast.success("Récapitulatif copié : collez-le dans votre message au client.")
    } catch {
      toast.error("Copie impossible : autorisez l'accès au presse-papiers.")
    }
  }

  const contact = client?.email ?? client?.phone
  return (
    <section ref={ref} aria-label={`Fiche du projet ${project.name}`} className="min-w-0 scroll-mt-20 space-y-5 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <div className="space-y-3">
        <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={() => navigate({ projectId: null, taskId: null })}>
          <ArrowLeft aria-hidden /> Tous les projets
        </Button>
        <p className="text-sm text-muted-foreground">
          {[client?.name ?? "Sans client", contact, PROJECT_KIND_LABELS[project.kind]].filter(Boolean).join(" · ")}
        </p>
        <h2 className="text-xl font-semibold tracking-tight break-words">{project.name}</h2>
        <div className="flex flex-wrap items-center gap-2">
          {manage ? (
            <NativeSelect aria-label="Statut du projet" value={project.status} onChange={(e) => changeStatus(e.target.value as ProjectStatus)} className="w-44">
              {Object.entries(PROJECT_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          ) : (
            <span className="text-sm">Statut : {PROJECT_STATUS_LABELS[project.status]}</span>
          )}
          {manage && (
            <Button variant="outline" onClick={() => openDialog({ type: "project", project })}>
              <Pencil aria-hidden /> Modifier
            </Button>
          )}
          {isOwner && (
            <Button variant="outline" onClick={copyRecap}>
              <ClipboardCopy aria-hidden /> Copier le récapitulatif pour le client
            </Button>
          )}
          {isOwner && (
            <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={remove} disabled={deleteProject.isPending}>
              <Trash2 aria-hidden /> Supprimer
            </Button>
          )}
        </div>
      </div>

      {billing && money && (
        <div className="space-y-2">
          <dl className="grid grid-cols-3 gap-2">
            <Amount label="Budget" value={formatAmount(billing.budget_cents, billing.currency)} />
            <Amount label="Payé" value={formatAmount(money.paid, billing.currency)} className="text-[oklch(0.45_0.12_155)] dark:text-success" />
            <Amount label="Reste" value={formatAmount(money.remaining, billing.currency)} className={cn(money.remaining > 0 && "text-[oklch(0.5_0.14_55)]")} />
          </dl>
          <Bar value={money.percent} label="Part du budget payée" className="bg-emerald-500" />
          <p className="text-xs text-muted-foreground">
            {money.percent} % payé
            {next && ` · prochaine échéance : ${next.label}, ${formatAmount(next.amount_cents, billing.currency)} le ${formatDate(next.due_date)}`}
          </p>
        </div>
      )}

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span>
          <span className="text-muted-foreground">Début : </span>
          {formatDate(project.start_date) ?? "à définir"}
        </span>
        <span>
          <span className="text-muted-foreground">Livraison : </span>
          {formatDate(project.due_date) ?? "à définir"}
        </span>
        {row.late > 0 && <span className="font-medium text-destructive">en retard de {row.late} j</span>}
        <span className="text-muted-foreground">Modifié le {formatDate(project.updated_at)}</span>
      </p>

      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <div className="-mx-4 overflow-x-auto overflow-y-hidden px-4 py-0.5 sm:mx-0 sm:px-0">
          <TabsList aria-label="Rubriques du projet" className="w-max">
            <TabsTrigger value="tasks">Tâches</TabsTrigger>
            {billing && <TabsTrigger value="payments">Paiements</TabsTrigger>}
            {billing && <TabsTrigger value="notes">Notes</TabsTrigger>}
            <TabsTrigger value="tracking">Suivi</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="tasks">{tab === "tasks" && <TasksTab row={row} phases={phases} />}</TabsContent>
        {billing && (
          <TabsContent value="payments">{tab === "payments" && <PaymentsTab row={row} installments={installments} billing={billing} />}</TabsContent>
        )}
        {billing && <TabsContent value="notes">{tab === "notes" && <NotesTab projectId={project.id} notes={billing.notes} />}</TabsContent>}
        <TabsContent value="tracking">{tab === "tracking" && <TrackingTab project={project} tasks={tasks} manage={manage} />}</TabsContent>
      </Tabs>
    </section>
  )
}

function Amount({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="min-w-0 rounded-lg border bg-background px-2.5 py-2 sm:px-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-sm font-semibold break-words tabular-nums sm:text-base", className)}>{value}</dd>
    </div>
  )
}

/** Notes internes : enregistrées 1 s après la dernière frappe, et en quittant le champ. */
function NotesTab({ projectId, notes }: { projectId: string; notes: string }) {
  const { mutate } = useSaveBilling()
  const [value, setValue] = useState(notes)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const save = (text: string) => {
    clearTimeout(timer.current)
    if (text !== notes) mutate({ projectId, values: { notes: text } })
  }

  return (
    <Field label="Notes internes" hint="Visibles des administrateurs seulement · enregistrées automatiquement.">
      <Textarea
        value={value}
        rows={14}
        maxLength={20000}
        placeholder="Accès, contacts, décisions, idées…"
        onChange={(e) => {
          const text = e.target.value
          setValue(text)
          clearTimeout(timer.current)
          timer.current = setTimeout(() => save(text), 1000)
        }}
        onBlur={() => save(value)}
      />
    </Field>
  )
}

/** Suivi d'équipe : avancement, heures investies, membres, tags, jalons, Kanban et calendrier, temps passé. */
function TrackingTab({ project, tasks, manage }: { project: Project; tasks: Task[]; manage: boolean }) {
  const { openDialog } = useDashboard()
  const { data: profiles = [] } = useProfiles()
  const members = profiles.filter((p) => project.member_ids.includes(p.id))
  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Avancement</h3>
          <ProjectProgress tasks={tasks} />
          <TaskCountsRow tasks={tasks} />
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Heures investies</h3>
          <BudgetMeter project={project} tasks={tasks} />
        </div>
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Membres ({members.length})</h3>
        <ul className="flex flex-wrap gap-2">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-2 rounded-full border bg-background py-0.5 pr-3 pl-0.5 text-sm">
              <Assignee profile={m} />
              {m.full_name}
              {project.manager_ids.includes(m.id) && <span className="text-xs font-medium text-primary">· {PROJECT_ROLE_LABELS.manager}</span>}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          {manage && <TagPicker target="project" id={project.id} selected={project.tag_ids} label={`Tags du projet « ${project.name} »`} />}
          <TagChips ids={project.tag_ids} />
        </div>
      </div>
      <Milestones projectId={project.id} canManage={manage} />
      <section aria-label="Toutes les tâches" className="space-y-3">
        <h3 className="text-sm font-semibold">Tableau des tâches</h3>
        <TaskViews tasks={tasks} emptyAction={<Button onClick={() => openDialog({ type: "task", projectId: project.id })}>Ajouter une tâche</Button>} />
      </section>
      <ProjectTime projectId={project.id} tasks={tasks} profiles={profiles} />
    </div>
  )
}
