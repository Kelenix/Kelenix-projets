"use client"

import { Trash2 } from "lucide-react"
import { useState } from "react"
import { useConfirm } from "@/components/confirm"
import { Field } from "@/components/field"
import { FormDialog, SubmitBar } from "@/components/form-dialog"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useClientMoney } from "@/lib/client-project-queries"
import { amountInput, CURRENCIES, DEFAULT_CURRENCY, PROJECT_KIND_LABELS } from "@/lib/client-projects"
import {
  PROJECT_ROLE_LABELS,
  PROJECT_STATUS_LABELS,
  ROLE_LABELS,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  type Client,
  type Project,
  type ProjectRole,
} from "@/lib/domain"
import {
  useClients,
  useCreateTask,
  useDeleteClient,
  useProfiles,
  useProjects,
  useSaveClient,
  useSaveProject,
  useTasks,
} from "@/lib/queries"
import { clientSchema, fieldErrors, projectBillingSchema, projectSchema, taskSchema } from "@/lib/schemas"
import { ImportDialog } from "./client-projects/import-dialog"
import { useConfirmClosure } from "./client-projects/project-sheet"
import { useDashboard } from "./state"
import { ProfileDialog, TeamDialog } from "./team"

export function Dialogs() {
  const { dialog, openDialog } = useDashboard()
  const close = () => openDialog(null)
  return (
    <>
      <FormDialog open={dialog?.type === "project"} onClose={close} title={dialog?.type === "project" && dialog.project ? "Modifier le projet" : "Nouveau projet"}>
        {dialog?.type === "project" && <ProjectForm project={dialog.project} onDone={close} />}
      </FormDialog>
      <FormDialog open={dialog?.type === "client"} onClose={close} title={dialog?.type === "client" && dialog.client ? "Modifier le client" : "Nouveau client"}>
        {dialog?.type === "client" && <ClientForm client={dialog.client} onDone={close} />}
      </FormDialog>
      <FormDialog open={dialog?.type === "task"} onClose={close} title="Nouvelle tâche">
        {dialog?.type === "task" && <TaskForm projectId={dialog.projectId} onDone={close} />}
      </FormDialog>
      <ImportDialog target={dialog?.type === "import" ? dialog : null} onClose={close} />
      <TeamDialog open={dialog?.type === "team"} onClose={close} />
      <ProfileDialog open={dialog?.type === "profile"} onClose={close} />
    </>
  )
}

function ProjectForm({ project, onDone }: { project?: Project; onDone: () => void }) {
  const { viewer, isOwner, navigate } = useDashboard()
  const { data: clients = [] } = useClients()
  const { data: profiles = [] } = useProfiles()
  const { data: tasks = [] } = useTasks()
  const billing = useClientMoney(isOwner).data?.billing.get(project?.id ?? "")
  const saveProject = useSaveProject()
  const confirmClosure = useConfirmClosure()
  const [access, setAccess] = useState<Record<string, ProjectRole>>(() =>
    project
      ? Object.fromEntries(project.member_ids.map((id) => [id, project.manager_ids.includes(id) ? "manager" : "member"]))
      : { [viewer.id]: "member" }
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const client = clients.find((c) => c.id === project?.client_id)
  const currency = billing?.currency ?? DEFAULT_CURRENCY

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const parsed = projectSchema.safeParse({ ...form, member_ids: Object.keys(access) })
    // Client, contact, devise et budget : administrateurs seulement.
    const money = isOwner ? projectBillingSchema.safeParse(form) : null
    if (!parsed.success || money?.success === false)
      return setErrors({ ...(money?.error && fieldErrors(money.error)), ...(parsed.error && fieldErrors(parsed.error)) })
    setErrors({})
    const { member_ids, ...values } = parsed.data
    if (project && values.status === "done" && project.status !== "done" && !(await confirmClosure(project, tasks))) return
    const members = Object.fromEntries(member_ids.map((id) => [id, access[id]!]))
    const extra = money?.data && {
      client: money.data.client_name
        ? {
            id: clients.find((c) => c.name.trim().toLowerCase() === money.data.client_name!.toLowerCase())?.id,
            name: money.data.client_name,
            ...money.data.contact,
          }
        : null,
      billing: { currency: money.data.currency, budget_cents: money.data.budget_cents },
    }
    saveProject.mutate(
      { id: project?.id, values, members, ...extra },
      {
        onSuccess: (saved) => {
          onDone()
          if (!project) navigate({ section: "projects", projectId: saved.id, taskId: null })
        },
      }
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {isOwner ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client (facultatif)" error={errors.client_name} hint="Choisissez un client existant ou saisissez un nouveau nom.">
            <div>
              <Input name="client_name" list="project-client-names" defaultValue={client?.name ?? ""} maxLength={120} autoComplete="off" />
              <datalist id="project-client-names">
                {clients.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>
          </Field>
          <Field label="Contact (téléphone ou e-mail)" error={errors.contact}>
            <Input name="contact" defaultValue={client?.email ?? client?.phone ?? ""} maxLength={254} />
          </Field>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Client : {client?.name ?? "aucun"}</p>
      )}
      <Field label="Titre du projet" error={errors.name}>
        <Input name="name" defaultValue={project?.name} autoFocus required maxLength={120} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <NativeSelect name="kind" defaultValue={project?.kind ?? "site"}>
            {Object.entries(PROJECT_KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Statut">
          <NativeSelect name="status" defaultValue={project?.status ?? "planned"}>
            {Object.entries(PROJECT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {isOwner && (
          <>
            <Field label="Devise">
              <NativeSelect name="currency" defaultValue={currency}>
                {Object.entries(CURRENCIES).map(([code, { label }]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Budget (facultatif)" error={errors.budget}>
              <Input
                name="budget"
                inputMode="decimal"
                placeholder="ex. 250000"
                defaultValue={billing?.budget_cents ? amountInput(billing.budget_cents, currency) : ""}
              />
            </Field>
          </>
        )}
        <Field label="Début (facultatif)" error={errors.start_date}>
          <Input type="date" name="start_date" defaultValue={project?.start_date ?? ""} />
        </Field>
        <Field label="Livraison (facultatif)" error={errors.due_date}>
          <Input type="date" name="due_date" defaultValue={project?.due_date ?? ""} />
        </Field>
      </div>
      <Field label="Description (facultatif)" error={errors.description}>
        <Textarea name="description" defaultValue={project?.description ?? ""} rows={3} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="billable_default" defaultChecked={project?.billable_default ?? true} className="size-4 accent-primary" />
          Heures facturables par défaut
        </label>
        <Field label="Budget d'heures (facultatif)" error={errors.budget_minutes} hint="Alerte à 80 % et en cas de dépassement.">
          <Input
            name="budget_minutes"
            inputMode="decimal"
            placeholder="ex. 40"
            defaultValue={project?.budget_minutes ? String(project.budget_minutes / 60).replace(".", ",") : ""}
          />
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Membres autorisés</legend>
        <p className="text-xs text-muted-foreground">
          Seuls les membres voient le projet et peuvent recevoir ses tâches. Le chef de projet le modifie, gère ses
          collaborateurs et voit les pauses de l&apos;équipe.
        </p>
        <ul className="max-h-56 space-y-1 overflow-y-auto rounded-lg border p-2">
          {profiles.map((p) => {
            const role = access[p.id] ?? ""
            // Un chef de projet ne nomme ni ne retire un autre chef, ni un administrateur.
            const locked = !isOwner && (p.role === "owner" || project?.manager_ids.includes(p.id))
            return (
              <li key={p.id} className="flex items-center gap-2 px-1 py-1">
                <span className="min-w-0 flex-1 truncate text-sm">
                  {p.full_name}
                  {p.id === viewer.id && <span className="text-muted-foreground"> (vous)</span>}
                  {p.role === "owner" && <span className="text-xs text-muted-foreground"> · {ROLE_LABELS.owner}</span>}
                </span>
                <NativeSelect
                  aria-label={`Accès de ${p.full_name}`}
                  value={role}
                  disabled={locked}
                  onChange={(e) =>
                    setAccess((current) => {
                      const next = { ...current }
                      if (e.target.value) next[p.id] = e.target.value as ProjectRole
                      else delete next[p.id]
                      return next
                    })
                  }
                  className="w-40"
                >
                  <option value="">Aucun accès</option>
                  <option value="member">{PROJECT_ROLE_LABELS.member}</option>
                  {(isOwner || role === "manager") && <option value="manager">{PROJECT_ROLE_LABELS.manager}</option>}
                </NativeSelect>
              </li>
            )
          })}
        </ul>
      </fieldset>
      <SubmitBar pending={saveProject.isPending} label={project ? "Enregistrer" : "Créer le projet"} onCancel={onDone} />
    </form>
  )
}

function ClientForm({ client, onDone }: { client?: Client; onDone: () => void }) {
  const saveClient = useSaveClient()
  const deleteClient = useDeleteClient()
  const confirm = useConfirm()
  const [errors, setErrors] = useState<Record<string, string>>({})

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const parsed = clientSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)))
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    saveClient.mutate({ id: client?.id, values: parsed.data }, { onSuccess: onDone })
  }

  async function remove() {
    const ok = await confirm({
      title: "Supprimer le client ?",
      description: `« ${client!.name} » sera supprimé. Ses projets sont conservés, sans client associé.`,
      confirmLabel: "Supprimer",
      destructive: true,
    })
    if (ok) deleteClient.mutate(client!.id, { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Field label="Nom" error={errors.name}>
        <Input name="name" defaultValue={client?.name} autoFocus required maxLength={120} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Entreprise (facultatif)" error={errors.company}>
          <Input name="company" defaultValue={client?.company ?? ""} maxLength={120} />
        </Field>
        <Field label="E-mail (facultatif)" error={errors.email}>
          <Input name="email" type="email" defaultValue={client?.email ?? ""} />
        </Field>
        <Field label="Téléphone (facultatif)" error={errors.phone}>
          <Input name="phone" type="tel" defaultValue={client?.phone ?? ""} maxLength={30} />
        </Field>
      </div>
      <Field label="Notes" error={errors.notes}>
        <Textarea name="notes" defaultValue={client?.notes ?? ""} rows={4} />
      </Field>
      <SubmitBar
        pending={saveClient.isPending}
        label={client ? "Enregistrer" : "Créer le client"}
        onCancel={onDone}
        extra={
          client && (
            <Button type="button" variant="destructive" onClick={remove}>
              <Trash2 aria-hidden /> Supprimer
            </Button>
          )
        }
      />
    </form>
  )
}

function TaskForm({ projectId, onDone }: { projectId?: string; onDone: () => void }) {
  const { viewer, navigate } = useDashboard()
  const { data: projects = [] } = useProjects()
  const { data: profiles = [] } = useProfiles()
  const createTask = useCreateTask()
  const [errors, setErrors] = useState<Record<string, string>>({})

  const available = projects.filter((p) => p.status !== "closed")
  const [selectedProjectId, setSelectedProjectId] = useState(projectId ?? available[0]?.id ?? "")
  const project = projects.find((p) => p.id === selectedProjectId)
  const members = profiles.filter((p) => project?.member_ids.includes(p.id))
  // En solo comme en équipe, la tâche revient par défaut à l'utilisateur connecté s'il est membre.
  const defaultAssignee = members.some((m) => m.id === viewer.id) ? viewer.id : members.length === 1 ? members[0]!.id : ""

  if (available.length === 0)
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Une tâche appartient toujours à un projet. Créez d&apos;abord un projet.</p>
        <DialogFooter>
          <Button onClick={() => (onDone(), navigate({ section: "projects" }))}>Aller aux projets</Button>
        </DialogFooter>
      </div>
    )

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.currentTarget))
    const parsed = taskSchema.safeParse({ ...form, status: "todo", is_blocked: false, blocked_reason: "" })
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    if (!selectedProjectId) return setErrors({ project_id: "Choisissez un projet." })
    setErrors({})
    createTask.mutate({ ...parsed.data, project_id: selectedProjectId }, { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Field label="Projet" error={errors.project_id}>
        <NativeSelect value={selectedProjectId} onChange={(e) => setSelectedProjectId(e.target.value)}>
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Titre" error={errors.title}>
        <Input name="title" autoFocus required maxLength={200} />
      </Field>
      <Field label="Description (facultatif)" error={errors.description}>
        <Textarea name="description" rows={3} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Responsable">
          <NativeSelect key={selectedProjectId} name="assignee_id" defaultValue={defaultAssignee}>
            <option value="">À assigner</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Priorité">
          <NativeSelect name="priority" defaultValue="normal">
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {TASK_PRIORITY_LABELS[p]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Échéance" error={errors.due_date}>
          <Input type="date" name="due_date" />
        </Field>
      </div>
      <SubmitBar pending={createTask.isPending} label="Créer la tâche" onCancel={onDone} />
    </form>
  )
}
