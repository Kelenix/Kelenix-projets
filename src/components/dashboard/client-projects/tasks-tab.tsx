"use client"

import { Check, FileUp, ListPlus, Pencil, Plus, Sparkles, Trash2, UserPlus, X } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { useDeletePhase, useSavePhase } from "@/lib/client-project-queries"
import { formatHours, HOURS_PER_DAY, parseHours, type Phase } from "@/lib/client-projects"
import type { Profile, Task } from "@/lib/domain"
import { useCreateTask, useDeleteTask, useProfiles, useUpdateTask } from "@/lib/queries"
import { cn } from "@/lib/utils"
import { useDashboard } from "../state"
import { AssigneeMenu } from "../tasks/card-actions"
import type { ProjectRow } from "./section"

/** Tâches du projet regroupées par phase ; « Modifier » ouvre le panneau de détail habituel. */
export function TasksTab({ row, phases }: { row: ProjectRow; phases: Phase[] }) {
  const { viewer, isOwner, canManage, openDialog } = useDashboard()
  const { project, tasks, progress } = row
  const manage = canManage(project.id)
  const { data: profileList = [] } = useProfiles()
  const profiles = useMemo(() => new Map(profileList.map((p) => [p.id, p])), [profileList])
  // Une tâche ajoutée ici revient à son auteur, s'il est membre du projet (elle apparaît dans « Mes tâches »).
  const assignee = project.member_ids.includes(viewer.id) ? viewer.id : null
  const savePhase = useSavePhase()
  const [addingPhase, setAddingPhase] = useState(false)
  const orphans = tasks.filter((t) => !t.phase_id || !phases.some((p) => p.id === t.phase_id))
  const groups = [
    ...phases.map((phase) => ({ phase, tasks: tasks.filter((t) => t.phase_id === phase.id) })),
    // « Sans phase » : tâches hors phase, ou premières tâches d'un projet pas encore découpé.
    ...(orphans.length || !phases.length ? [{ phase: null, tasks: orphans }] : []),
  ]

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="text-sm">
          <strong className="tabular-nums">
            {progress.done}/{progress.total}
          </strong>{" "}
          tâches faites · {progress.percent} % · {formatHours(progress.totalHours)} estimées · reste {formatHours(progress.remainingHours)}
          {progress.remainingDays > 0 && (
            <span className="text-muted-foreground">
              {" "}
              (≈ {progress.remainingDays} jour{progress.remainingDays > 1 ? "s" : ""} à {HOURS_PER_DAY} h/jour)
            </span>
          )}
        </p>
        {project.source_file && <p className="text-xs text-muted-foreground">Source : {project.source_file}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        {isOwner && (
          <Button variant="outline" size="sm" onClick={() => openDialog({ type: "import", projectId: project.id })}>
            <FileUp aria-hidden /> Importer le cahier des charges
          </Button>
        )}
        {isOwner && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (project.description) return openDialog({ type: "import", projectId: project.id, resplit: true })
              toast.info("Décrivez d'abord le projet : l'IA le découpe à partir de sa description.")
              openDialog({ type: "project", project })
            }}
          >
            <Sparkles aria-hidden /> Redécouper avec l&apos;IA
          </Button>
        )}
        {manage && (
          <Button variant="secondary" size="sm" onClick={() => setAddingPhase(true)}>
            <ListPlus aria-hidden /> Phase
          </Button>
        )}
      </div>

      {addingPhase && (
        <NameForm
          label="Nom de la nouvelle phase"
          initial=""
          pending={savePhase.isPending}
          onCancel={() => setAddingPhase(false)}
          onSave={(name) =>
            savePhase.mutate(
              { values: { project_id: project.id, name, position: (phases.at(-1)?.position ?? -1) + 1 } },
              { onSuccess: () => (setAddingPhase(false), toast.success("Phase ajoutée.")) }
            )
          }
        />
      )}

      {tasks.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune tâche pour l&apos;instant.{isOwner && " Importez le cahier des charges, ou ajoutez des phases et des tâches."}
        </p>
      )}
      {groups.map((g) => (
        <PhaseCard
          key={g.phase?.id ?? "none"}
          projectId={project.id}
          phase={g.phase}
          tasks={g.tasks}
          manage={manage}
          profiles={profiles}
          assignee={assignee}
        />
      ))}
    </div>
  )
}

function PhaseCard({
  projectId,
  phase,
  tasks,
  manage,
  profiles,
  assignee,
}: {
  projectId: string
  phase: Phase | null
  tasks: Task[]
  manage: boolean
  profiles: Map<string, Profile>
  assignee: string | null
}) {
  const confirm = useConfirm()
  const savePhase = useSavePhase()
  const deletePhase = useDeletePhase()
  const [renaming, setRenaming] = useState(false)
  const name = phase?.name ?? "Sans phase"
  const done = tasks.filter((t) => t.status === "done").length
  const minutes = tasks.reduce((sum, t) => sum + (t.estimated_minutes ?? 0), 0)

  async function remove() {
    const ok = await confirm({
      title: `Supprimer la phase « ${name} » ?`,
      description:
        tasks.length > 0
          ? `Ses ${tasks.length} tâche${tasks.length > 1 ? "s" : ""} seront supprimées aussi, avec le temps chronométré dessus.`
          : "La phase est vide.",
      confirmLabel: "Supprimer",
      destructive: true,
    })
    if (ok) deletePhase.mutate(phase!.id, { onSuccess: () => toast.success("Phase supprimée.") })
  }

  return (
    <section aria-label={`Phase ${name}`} className="rounded-xl border bg-background">
      <header className="flex items-center gap-2 border-b px-3 py-2">
        {renaming && phase ? (
          <NameForm
            label={`Nouveau nom de la phase « ${name} »`}
            initial={phase.name}
            pending={savePhase.isPending}
            onCancel={() => setRenaming(false)}
            onSave={(next) => savePhase.mutate({ id: phase.id, values: { project_id: projectId, name: next } }, { onSuccess: () => setRenaming(false) })}
          />
        ) : (
          <>
            <h3 className="min-w-0 flex-1 truncate font-medium">{name}</h3>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {done}/{tasks.length}
              {minutes > 0 && ` · ${formatHours(minutes / 60)}`}
            </span>
            {manage && phase && (
              <>
                <Button variant="ghost" size="icon-sm" aria-label={`Renommer la phase « ${name} »`} onClick={() => setRenaming(true)}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={`Supprimer la phase « ${name} »`} onClick={remove}>
                  <Trash2 />
                </Button>
              </>
            )}
          </>
        )}
      </header>
      {tasks.length > 0 && (
        <ul className="divide-y">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} manage={manage} profiles={profiles} />
          ))}
        </ul>
      )}
      <AddTask
        projectId={projectId}
        phaseId={phase?.id ?? null}
        position={(tasks.at(-1)?.position ?? -1) + 1}
        phaseName={name}
        assignee={assignee}
      />
    </section>
  )
}

const affectButton =
  "inline-flex h-7 shrink-0 items-center gap-1 rounded-md border bg-card px-2 text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"

function TaskRow({ task, manage, profiles }: { task: Task; manage: boolean; profiles: Map<string, Profile> }) {
  const { navigate } = useDashboard()
  const confirm = useConfirm()
  const updateTask = useUpdateTask()
  const deleteTask = useDeleteTask()
  const done = task.status === "done"
  const unassigned = !task.assignee_id && task.assignees.length === 0

  async function remove() {
    const ok = await confirm({
      title: "Supprimer la tâche ?",
      description: `« ${task.title} » sera définitivement supprimée, avec sa checklist, ses commentaires et ses liens.`,
      confirmLabel: "Supprimer",
      destructive: true,
    })
    if (ok) deleteTask.mutate(task.id)
  }

  return (
    <li className="flex items-start gap-3 px-3 py-2">
      <Checkbox
        className="mt-0.5"
        checked={done}
        onCheckedChange={(checked) => updateTask.mutate({ id: task.id, values: { status: checked === true ? "done" : "todo" } })}
        aria-label={`${task.title} : ${done ? "faite" : "à faire"}`}
      />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm break-words", done && "text-muted-foreground line-through")}>{task.title}</p>
        {task.description && <p className="line-clamp-2 text-xs whitespace-pre-line text-muted-foreground">{task.description}</p>}
        {task.checklist.length > 0 && (
          <p className="text-xs text-muted-foreground tabular-nums">
            Checklist : {task.checklist.filter((i) => i.done).length}/{task.checklist.length}
          </p>
        )}
      </div>
      {task.estimated_minutes ? <span className="shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums">{formatHours(task.estimated_minutes / 60)}</span> : null}
      {/* Avatars des affectés, ou « Affecter » tant que personne ne l'est. */}
      {unassigned ? (
        <AssigneeMenu task={task} profiles={profiles} className={affectButton} label={`Affecter « ${task.title} »`}>
          <UserPlus className="size-3.5" aria-hidden /> Affecter
        </AssigneeMenu>
      ) : (
        <AssigneeMenu task={task} profiles={profiles} />
      )}
      <Button variant="ghost" size="icon-sm" aria-label={`Modifier « ${task.title} »`} onClick={() => navigate({ taskId: task.id })}>
        <Pencil />
      </Button>
      {manage && (
        <Button variant="ghost" size="icon-sm" aria-label={`Supprimer « ${task.title} »`} onClick={remove}>
          <Trash2 />
        </Button>
      )}
    </li>
  )
}

/** Ajout rapide d'une tâche dans la phase : titre et heures estimées. */
function AddTask({
  projectId,
  phaseId,
  position,
  phaseName,
  assignee,
}: {
  projectId: string
  phaseId: string | null
  position: number
  phaseName: string
  assignee: string | null
}) {
  const createTask = useCreateTask()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [hours, setHours] = useState("")

  if (!open)
    return (
      <Button variant="ghost" size="sm" className="m-1 text-muted-foreground" onClick={() => setOpen(true)}>
        <Plus aria-hidden /> Ajouter une tâche
      </Button>
    )

  return (
    <form
      className="flex flex-wrap items-center gap-2 border-t p-2"
      onSubmit={(e) => {
        e.preventDefault()
        const minutes = parseHours(hours)
        if (!title.trim()) return toast.error("Le titre est obligatoire.")
        if (minutes === undefined) return toast.error("Indiquez un nombre d'heures valide (ex. 1,5).")
        createTask.mutate(
          { project_id: projectId, phase_id: phaseId, title: title.trim().slice(0, 200), estimated_minutes: minutes, position, assignee_id: assignee },
          { onSuccess: () => (setTitle(""), setHours("")) }
        )
      }}
    >
      <Input
        aria-label={`Nouvelle tâche dans « ${phaseName} »`}
        placeholder="Nouvelle tâche"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={200}
        autoFocus
        className="min-w-40 flex-1"
      />
      <Input aria-label="Heures estimées" placeholder="Heures" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} className="w-24" />
      <Button type="submit" size="sm" disabled={createTask.isPending}>
        Ajouter
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Fermer l'ajout de tâche" onClick={() => setOpen(false)}>
        <X />
      </Button>
    </form>
  )
}

function NameForm({
  label,
  initial,
  pending,
  onSave,
  onCancel,
}: {
  label: string
  initial: string
  pending: boolean
  onSave: (name: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial)
  return (
    <form
      className="flex flex-1 items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return toast.error("Le nom est obligatoire.")
        onSave(name.trim().slice(0, 120))
      }}
    >
      <Input aria-label={label} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus className="h-8 flex-1" />
      <Button type="submit" size="icon-sm" aria-label="Enregistrer le nom" disabled={pending}>
        <Check />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Annuler" onClick={onCancel}>
        <X />
      </Button>
    </form>
  )
}
