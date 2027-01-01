"use client"

import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { toast } from "sonner"
import type { TablesInsert, TablesUpdate } from "@/lib/database.types"
import type { Absence, Client, Holiday, Milestone, PauseReason, Profile, Project, ProjectRole, Tag, Task } from "@/lib/domain"
import { getSupabase } from "@/lib/supabase/client"

type PgError = { code?: string; message: string }

/** Message d'erreur compréhensible à partir d'une erreur Supabase/Postgres. */
export function errorMessage(error: unknown) {
  const { code, message } = (error ?? {}) as PgError
  if (code === "42501") return "Vous n'avez pas les droits pour cette action."
  if (code === "P0001") return message
  if (code === "23514" || code === "22P02") return "Certaines informations sont invalides."
  if (code === "23505") return "Cette information existe déjà (même date ou même élément)."
  if (message?.includes("Failed to fetch")) return "Connexion au serveur impossible. Réessayez."
  return message || "Une erreur inattendue est survenue."
}

function unwrap<T>({ data, error }: { data: T; error: PgError | null }) {
  if (error) throw error
  return data as NonNullable<T>
}

const PAGE_SIZE = 1000 // limite de lignes par requête côté API (max_rows)

/** Charge toutes les lignes, page par page, pour ne jamais tronquer une liste au-delà de la limite. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PgError | null }>) {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const batch = unwrap(await page(from, from + PAGE_SIZE - 1))
    rows.push(...batch)
    if (batch.length < PAGE_SIZE) return rows
  }
}

export const keys = {
  profiles: ["profiles"] as const,
  clients: ["clients"] as const,
  projects: ["projects"] as const,
  tasks: ["tasks"] as const,
  taskDetails: (id: string) => ["task-details", id] as const,
}

/**
 * Membres de l'équipe. Les comptes « Espace personnel » (agenda personnel, sans accès à Kelenix) ne
 * font pas partie de l'équipe : seul l'écran d'administration les demande, avec `includePersonal`.
 */
export function useProfiles(includePersonal = false) {
  return useQuery({
    queryKey: keys.profiles,
    queryFn: async (): Promise<Profile[]> =>
      unwrap(await getSupabase().from("profiles").select("*").order("full_name")),
    select: (profiles) => (includePersonal ? profiles : profiles.filter((p) => p.role !== "personal")),
  })
}

export function useClients() {
  return useQuery({
    queryKey: keys.clients,
    queryFn: async (): Promise<Client[]> =>
      fetchAll((from, to) => getSupabase().from("clients").select("*").order("name").order("id").range(from, to)),
  })
}

export function useProjects() {
  return useQuery({
    queryKey: keys.projects,
    queryFn: async (): Promise<Project[]> => {
      const rows = await fetchAll((from, to) =>
        getSupabase()
          .from("projects")
          .select("*, project_members(user_id, role), project_tags(tag_id)")
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to)
      )
      return rows.map(({ project_members, project_tags, ...project }) => ({
        ...project,
        tag_ids: project_tags.map((t) => t.tag_id),
        member_ids: project_members.map((m) => m.user_id),
        manager_ids: project_members.filter((m) => m.role === "manager").map((m) => m.user_id),
      }))
    },
  })
}

export function useTasks() {
  return useQuery({
    queryKey: keys.tasks,
    queryFn: async (): Promise<Task[]> => {
      const rows = await fetchAll((from, to) =>
        getSupabase()
          .from("tasks")
          .select("*, task_checklist_items(id, label, done), task_assignees(user_id, estimated_minutes), task_comments(count), task_links(count), task_tags(tag_id), time_entries(id, user_id, started_at, ended_at, kind, description, source, edited_at, pause_reason, billable, approved_at)")
          .order("created_at")
          .order("id")
          .order("created_at", { referencedTable: "task_checklist_items" })
          .range(from, to)
      )
      return rows.map(({ task_checklist_items, task_assignees, task_comments, task_links, task_tags, ...task }) => ({
        ...task,
        tag_ids: task_tags.map((t) => t.tag_id),
        checklist: task_checklist_items,
        assignees: task_assignees,
        comment_count: task_comments[0]?.count ?? 0,
        link_count: task_links[0]?.count ?? 0,
      }))
    },
  })
}

export function useTaskDetails(taskId: string | null) {
  return useQuery({
    queryKey: keys.taskDetails(taskId ?? ""),
    enabled: !!taskId,
    queryFn: async () => {
      const supabase = getSupabase()
      const [comments, links] = await Promise.all([
        supabase.from("task_comments").select("*").eq("task_id", taskId!).order("created_at"),
        supabase.from("task_links").select("*").eq("task_id", taskId!).order("created_at"),
      ])
      return { comments: unwrap(comments), links: unwrap(links) }
    },
  })
}

/** Mutation qui invalide les requêtes concernées et signale les erreurs. */
function useAction<TVars, TResult = unknown>(
  fn: (vars: TVars) => Promise<TResult>,
  invalidate: (vars: TVars) => QueryKey[],
  success?: string
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (_data, vars) => {
      invalidate(vars).forEach((queryKey) => queryClient.invalidateQueries({ queryKey }))
      if (success) toast.success(success)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
}

// ─── Clients ────────────────────────────────────────────────────────────────
export function useSaveClient() {
  return useAction(
    async ({ id, values }: { id?: string; values: TablesInsert<"clients"> }) => {
      const table = getSupabase().from("clients")
      return unwrap(await (id ? table.update(values).eq("id", id) : table.insert(values)).select().single())
    },
    () => [keys.clients],
    "Client enregistré."
  )
}

export function useDeleteClient() {
  return useAction(
    async (id: string) => unwrap(await getSupabase().from("clients").delete().eq("id", id)),
    () => [keys.clients, keys.projects],
    "Client supprimé."
  )
}

// ─── Projets ────────────────────────────────────────────────────────────────
/** Client d'un projet, retrouvé (`id`) ou à créer, et ses coordonnées saisies dans la fiche. */
export type ProjectClient = { id?: string; name: string; email?: string; phone?: string }

export function useSaveProject() {
  return useAction(
    async ({
      id,
      values,
      members,
      client,
      billing,
    }: {
      id?: string
      values: TablesInsert<"projects">
      members: Record<string, ProjectRole>
      /** Administrateurs : client (null = aucun) et facturation ; absents pour un chef de projet. */
      client?: ProjectClient | null
      billing?: TablesUpdate<"project_billing">
    }) => {
      const supabase = getSupabase()
      if (client !== undefined) {
        const contact = { ...(client?.email && { email: client.email }), ...(client?.phone && { phone: client.phone }) }
        let clientId = client?.id ?? null
        if (client && !clientId) clientId = unwrap(await supabase.from("clients").insert({ name: client.name, ...contact }).select("id").single()).id
        else if (clientId && Object.keys(contact).length) unwrap(await supabase.from("clients").update(contact).eq("id", clientId))
        values = { ...values, client_id: clientId }
      }
      const table = supabase.from("projects")
      const project = unwrap(await (id ? table.update(values).eq("id", id) : table.insert(values)).select().single())
      if (billing) unwrap(await supabase.from("project_billing").update(billing).eq("project_id", project.id))

      // Accès : ajouts, retraits et changements de rôle par rapport à l'existant.
      const current = unwrap(await supabase.from("project_members").select("user_id, role").eq("project_id", project.id))
      const before = new Map(current.map((m) => [m.user_id, m.role]))
      const toRemove = current.map((m) => m.user_id).filter((uid) => !members[uid])
      const toUpsert = Object.entries(members)
        .filter(([uid, role]) => before.get(uid) !== role)
        .map(([user_id, role]) => ({ project_id: project.id, user_id, role }))
      if (toUpsert.length) unwrap(await supabase.from("project_members").upsert(toUpsert))
      if (toRemove.length)
        unwrap(await supabase.from("project_members").delete().eq("project_id", project.id).in("user_id", toRemove))
      return project
    },
    () => [keys.projects, keys.tasks, keys.clients, ["client-money"]],
    "Projet enregistré."
  )
}

export function useUpdateProject() {
  return useAction(
    async ({ id, values }: { id: string; values: TablesUpdate<"projects"> }) =>
      unwrap(await getSupabase().from("projects").update(values).eq("id", id)),
    () => [keys.projects]
  )
}

/**
 * Accès d'un membre à un projet : aucun (`null`), collaborateur ou chef de projet.
 * Mis à jour de façon optimiste.
 */
export function useSetProjectAccess() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ projectId, userId, role }: { projectId: string; userId: string; role: ProjectRole | null }) => {
      const table = getSupabase().from("project_members")
      if (!role) return unwrap(await table.delete().eq("project_id", projectId).eq("user_id", userId))
      return unwrap(await table.upsert({ project_id: projectId, user_id: userId, role }))
    },
    onMutate: async ({ projectId, userId, role }) => {
      await queryClient.cancelQueries({ queryKey: keys.projects })
      const previous = queryClient.getQueryData<Project[]>(keys.projects)
      const without = (ids: string[]) => ids.filter((id) => id !== userId)
      queryClient.setQueryData<Project[]>(keys.projects, (projects) =>
        projects?.map((p) =>
          p.id !== projectId
            ? p
            : {
                ...p,
                member_ids: role ? [...without(p.member_ids), userId] : without(p.member_ids),
                manager_ids: role === "manager" ? [...without(p.manager_ids), userId] : without(p.manager_ids),
              }
        )
      )
      return { previous }
    },
    onError: (error, _vars, context) => {
      queryClient.setQueryData(keys.projects, context?.previous)
      toast.error(errorMessage(error))
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: keys.projects })
      queryClient.invalidateQueries({ queryKey: keys.tasks })
    },
  })
}

// ─── Tâches ─────────────────────────────────────────────────────────────────
export function useCreateTask() {
  return useAction(
    async (values: TablesInsert<"tasks">) =>
      unwrap(await getSupabase().from("tasks").insert(values).select().single()),
    () => [keys.tasks],
    "Tâche créée."
  )
}

/** Mise à jour optimiste : le Kanban et les compteurs réagissent immédiatement. */
export function useUpdateTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: TablesUpdate<"tasks"> }) =>
      unwrap(await getSupabase().from("tasks").update(values).eq("id", id).select().single()),
    onMutate: async ({ id, values }) => {
      await queryClient.cancelQueries({ queryKey: keys.tasks })
      const previous = queryClient.getQueryData<Task[]>(keys.tasks)
      queryClient.setQueryData<Task[]>(keys.tasks, (tasks) =>
        tasks?.map((t) => (t.id === id ? { ...t, ...values } : t))
      )
      return { previous }
    },
    onError: (error, _vars, context) => {
      queryClient.setQueryData(keys.tasks, context?.previous)
      toast.error(errorMessage(error))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.tasks }),
  })
}

export function useDeleteTask() {
  return useAction(
    async (id: string) => unwrap(await getSupabase().from("tasks").delete().eq("id", id)),
    () => [keys.tasks],
    "Tâche supprimée."
  )
}

/** Affecte ou désaffecte un collaborateur d'une tâche. */
export function useSetAssigned() {
  return useAction(
    async ({ taskId, userId, assigned }: { taskId: string; userId: string; assigned: boolean }) => {
      const table = getSupabase().from("task_assignees")
      return unwrap(
        await (assigned
          ? table.insert({ task_id: taskId, user_id: userId })
          : table.delete().eq("task_id", taskId).eq("user_id", userId))
      )
    },
    () => [keys.tasks]
  )
}

/** Temps estimé d'un collaborateur affecté (minutes, `null` pour l'effacer). */
export function useSetEstimate() {
  return useAction(
    async ({ taskId, userId, minutes }: { taskId: string; userId: string; minutes: number | null }) =>
      unwrap(
        await getSupabase()
          .from("task_assignees")
          .update({ estimated_minutes: minutes })
          .eq("task_id", taskId)
          .eq("user_id", userId)
      ),
    () => [keys.tasks],
    "Temps estimé enregistré."
  )
}

type DetailTable = "task_checklist_items" | "task_comments" | "task_links"

export function useAddTaskItem<T extends DetailTable>(table: T, taskId: string) {
  return useAction(
    async (values: Omit<TablesInsert<T>, "task_id">) =>
      // Le générique T ne se résout pas côté client Supabase : les colonnes restent typées par l'appelant.
      unwrap(await getSupabase().from(table).insert({ ...values, task_id: taskId } as never)),
    () => [keys.taskDetails(taskId), keys.tasks]
  )
}

export type TimerAction =
  | { type: "start" | "resume" | "stop"; taskId: string }
  | { type: "pause"; taskId: string; reason: PauseReason }

/**
 * Chronomètre de l'utilisateur : démarrer, mettre en pause (temps de pause compté à part),
 * reprendre, terminer. Optimiste : une seule session ouverte par personne, comme en base.
 */
export function useTimer(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (action: TimerAction) => {
      const supabase = getSupabase()
      if (action.type === "start") return unwrap(await supabase.rpc("start_timer", { p_task_id: action.taskId }))
      if (action.type === "pause") return unwrap(await supabase.rpc("pause_timer", { p_reason: action.reason }))
      return unwrap(await supabase.rpc(action.type === "resume" ? "resume_timer" : "stop_timer"))
    },
    onMutate: async (action) => {
      await queryClient.cancelQueries({ queryKey: keys.tasks })
      const previous = queryClient.getQueryData<Task[]>(keys.tasks)
      const now = new Date().toISOString()
      const next = action.type === "start" || action.type === "resume" ? "work" : action.type === "pause" ? "pause" : null
      queryClient.setQueryData<Task[]>(keys.tasks, (tasks) =>
        tasks?.map((t) => {
          const entries = t.time_entries.map((e) => (e.user_id === userId && !e.ended_at ? { ...e, ended_at: now } : e))
          if (next && t.id === action.taskId)
            entries.push({
              user_id: userId,
              started_at: now,
              ended_at: null,
              kind: next,
              pause_reason: action.type === "pause" ? action.reason : null,
            })
          return { ...t, time_entries: entries }
        })
      )
      return { previous }
    },
    onError: (error, _vars, context) => {
      queryClient.setQueryData(keys.tasks, context?.previous)
      toast.error(errorMessage(error))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.tasks }),
  })
}

/** Coche / décoche un élément, de façon optimiste (cartes et panneau de détail). */
export function useToggleChecklistItem(taskId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }) =>
      unwrap(await getSupabase().from("task_checklist_items").update({ done }).eq("id", id)),
    onMutate: async ({ id, done }) => {
      await queryClient.cancelQueries({ queryKey: keys.tasks })
      const previous = queryClient.getQueryData<Task[]>(keys.tasks)
      queryClient.setQueryData<Task[]>(keys.tasks, (tasks) =>
        tasks?.map((t) =>
          t.id !== taskId ? t : { ...t, checklist: t.checklist.map((i) => (i.id === id ? { ...i, done } : i)) }
        )
      )
      return { previous }
    },
    onError: (error, _vars, context) => {
      queryClient.setQueryData(keys.tasks, context?.previous)
      toast.error(errorMessage(error))
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: keys.tasks })
      queryClient.invalidateQueries({ queryKey: keys.taskDetails(taskId) })
    },
  })
}

export function useDeleteTaskItem(table: DetailTable, taskId: string) {
  return useAction(
    async (id: string) => unwrap(await getSupabase().from(table).delete().eq("id", id)),
    () => [keys.taskDetails(taskId), keys.tasks]
  )
}

// ─── Profils ────────────────────────────────────────────────────────────────
export function useUpdateProfile() {
  return useAction(
    async ({ id, values }: { id: string; values: TablesUpdate<"profiles"> }) =>
      unwrap(await getSupabase().from("profiles").update(values).eq("id", id)),
    () => [keys.profiles],
    "Profil mis à jour."
  )
}

// ─── Sessions de temps : historique des modifications, ajout, correction, description ────
export const timeKeys = {
  changes: (scope: { projectId?: string; taskId?: string }) => ["time-changes", scope] as const,
}

/** Journal des modifications de sessions d'une tâche ou d'un projet. */
export function useTimeChanges(scope: { projectId?: string; taskId?: string }) {
  return useQuery({
    queryKey: timeKeys.changes(scope),
    queryFn: async () => {
      const base = getSupabase().from("time_entry_changes")
      const query = scope.taskId
        ? base.select("*").eq("task_id", scope.taskId)
        : base.select("*, tasks!inner(project_id)").eq("tasks.project_id", scope.projectId!)
      return unwrap(await query.order("changed_at", { ascending: false }))
    },
  })
}

function useTimeWrite<TVars>(fn: (vars: TVars) => Promise<unknown>, success: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.tasks })
      queryClient.invalidateQueries({ queryKey: ["time-changes"] })
      toast.success(success)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
}

/** Heures oubliées, enregistrées au nom de l'utilisateur connecté. */
export function useLogTime() {
  return useTimeWrite(
    async (v: { taskId: string; startedAt: string; endedAt: string; description: string | null }) =>
      unwrap(
        await getSupabase().rpc("log_time", {
          p_task_id: v.taskId,
          p_started_at: v.startedAt,
          p_ended_at: v.endedAt,
          p_description: v.description ?? "",
        })
      ),
    "Temps ajouté."
  )
}

/** Correction d'une session : la justification et l'ancienne plage sont conservées. */
export function useEditTimeEntry() {
  return useTimeWrite(
    async (v: { id: string; startedAt: string; endedAt: string; reason: string }) =>
      unwrap(
        await getSupabase().rpc("edit_time_entry", {
          p_id: v.id,
          p_started_at: v.startedAt,
          p_ended_at: v.endedAt,
          p_reason: v.reason,
        })
      ),
    "Session modifiée."
  )
}

/** Description du travail réalisé pendant une session. */
export function useSetTimeDescription() {
  return useTimeWrite(
    async (v: { id: string; description: string }) =>
      unwrap(await getSupabase().rpc("set_time_entry_description", { p_id: v.id, p_description: v.description })),
    "Description enregistrée."
  )
}

/** Motif d'une pause (corrigeable après coup). */
export function useSetPauseReason() {
  return useTimeWrite(
    async (v: { id: string; reason: PauseReason }) =>
      unwrap(await getSupabase().rpc("set_pause_reason", { p_id: v.id, p_reason: v.reason })),
    "Motif de pause enregistré."
  )
}

// ─── Jalons de projet ───────────────────────────────────────────────────────
const milestoneKey = (projectId: string) => ["milestones", projectId] as const

export function useMilestones(projectId: string) {
  return useQuery({
    queryKey: milestoneKey(projectId),
    queryFn: async (): Promise<Milestone[]> =>
      unwrap(await getSupabase().from("project_milestones").select("*").eq("project_id", projectId).order("due_date")),
  })
}

export function useAddMilestone(projectId: string) {
  return useAction(
    async (values: { title: string; due_date: string }) =>
      unwrap(await getSupabase().from("project_milestones").insert({ ...values, project_id: projectId })),
    () => [milestoneKey(projectId)],
    "Jalon ajouté."
  )
}

/** Marquer un jalon atteint (ou le rouvrir), le renommer ou le décaler. */
export function useUpdateMilestone(projectId: string) {
  return useAction(
    async ({ id, values }: { id: string; values: TablesUpdate<"project_milestones"> }) =>
      unwrap(await getSupabase().from("project_milestones").update(values).eq("id", id)),
    () => [milestoneKey(projectId)]
  )
}

export function useDeleteMilestone(projectId: string) {
  return useAction(
    async (id: string) => unwrap(await getSupabase().from("project_milestones").delete().eq("id", id)),
    () => [milestoneKey(projectId)],
    "Jalon supprimé."
  )
}

// ─── Synchronisation entre navigateurs ─────────────────────────────────────
/**
 * Recharge les données partagées dès qu'un autre utilisateur modifie quelque chose : la base
 * tient un compteur de modifications, consulté toutes les `intervalMs` (requête minime, en pause
 * quand l'onglet est en arrière-plan, relancée au retour sur l'onglet).
 */
export function useLiveSync(intervalMs = 4000) {
  const queryClient = useQueryClient()
  const last = useRef<number | null>(null)
  const { data: version } = useQuery({
    queryKey: ["data-version"],
    queryFn: async () => Number(unwrap(await getSupabase().rpc("data_version"))),
    refetchInterval: intervalMs,
    staleTime: 0,
    retry: false,
  })
  useEffect(() => {
    if (version === undefined) return
    if (last.current !== null && version !== last.current)
      for (const queryKey of [keys.projects, keys.tasks, keys.clients, keys.profiles, ["task-details"], ["time-changes"], ["milestones"], ["tags"], ["absences"], ["holidays"], ["time-audit"], ["phases"], ["client-money"]])
        queryClient.invalidateQueries({ queryKey })
    last.current = version
  }, [version, queryClient])
}

// ─── Tags ───────────────────────────────────────────────────────────────────
export function useTags() {
  return useQuery({
    queryKey: ["tags"],
    queryFn: async (): Promise<Tag[]> => unwrap(await getSupabase().from("tags").select("*").order("name")),
  })
}

export function useCreateTag() {
  return useAction(
    async (values: { name: string; color: string }): Promise<Tag> =>
      unwrap(await getSupabase().from("tags").insert(values).select().single()),
    () => [["tags"]]
  )
}

export function useDeleteTag() {
  return useAction(
    async (id: string) => unwrap(await getSupabase().from("tags").delete().eq("id", id)),
    () => [["tags"], keys.tasks, keys.projects],
    "Tag supprimé."
  )
}

/** Ajoute ou retire un tag d'une tâche ou d'un projet. */
export function useSetTag() {
  return useAction(
    async ({ target, id, tagId, on }: { target: "task" | "project"; id: string; tagId: string; on: boolean }) => {
      const db = getSupabase()
      if (target === "task") {
        const table = db.from("task_tags")
        return unwrap(await (on ? table.insert({ task_id: id, tag_id: tagId }) : table.delete().eq("task_id", id).eq("tag_id", tagId)))
      }
      const table = db.from("project_tags")
      return unwrap(await (on ? table.insert({ project_id: id, tag_id: tagId }) : table.delete().eq("project_id", id).eq("tag_id", tagId)))
    },
    ({ target }) => [target === "task" ? keys.tasks : keys.projects]
  )
}

// ─── Absences et jours fériés ───────────────────────────────────────────────
export function useAbsences() {
  return useQuery({
    queryKey: ["absences"],
    queryFn: async (): Promise<Absence[]> => unwrap(await getSupabase().from("absences").select("*").order("start_date", { ascending: false })),
  })
}

export function useSaveAbsence() {
  return useAction(
    async ({ id, values }: { id?: string; values: { kind: string; start_date: string; end_date: string; user_id?: string } }) => {
      const table = getSupabase().from("absences")
      return unwrap(await (id ? table.update(values).eq("id", id) : table.insert(values)))
    },
    () => [["absences"]],
    "Absence enregistrée."
  )
}

export function useDeleteAbsence() {
  return useAction(async (id: string) => unwrap(await getSupabase().from("absences").delete().eq("id", id)), () => [["absences"]], "Absence supprimée.")
}

export function useHolidays() {
  return useQuery({
    queryKey: ["holidays"],
    queryFn: async (): Promise<Holiday[]> => unwrap(await getSupabase().from("holidays").select("*").order("day")),
  })
}

export function useSaveHolidays() {
  return useAction(
    async (days: { day: string; name: string }[]) => unwrap(await getSupabase().from("holidays").upsert(days, { onConflict: "day" })),
    () => [["holidays"]],
    "Jours fériés enregistrés."
  )
}

export function useDeleteHoliday() {
  return useAction(async (day: string) => unwrap(await getSupabase().from("holidays").delete().eq("day", day)), () => [["holidays"]], "Jour férié supprimé.")
}

// ─── Contrôle des heures : validation, facturation, sessions oubliées, audit ─
/** Valide (ou retire la validation de) sessions terminées : chefs de projet et administrateurs. */
export function useApproveTimeEntries() {
  return useTimeWrite(
    async ({ ids, approved }: { ids: string[]; approved: boolean }) =>
      unwrap(await getSupabase().rpc("approve_time_entries", { p_ids: ids, p_approved: approved })),
    "Validation des heures mise à jour."
  )
}

export function useSetBillable() {
  return useTimeWrite(
    async ({ id, billable }: { id: string; billable: boolean }) =>
      unwrap(await getSupabase().rpc("set_time_entry_billable", { p_id: id, p_billable: billable })),
    "Facturation mise à jour."
  )
}

/** Termine sa session oubliée à l'heure réelle d'arrêt (le temps au-delà n'est pas compté). */
export function useStopTimerAt() {
  return useTimeWrite(
    async (endedAt: string) => unwrap(await getSupabase().rpc("stop_timer_at", { p_ended_at: endedAt })),
    "Session terminée à l'heure indiquée."
  )
}

export type AuditRow = {
  id: number
  entry_id: string
  task_id: string
  entry_user_id: string | null
  actor_id: string | null
  action: string
  old_value: Record<string, unknown> | null
  new_value: Record<string, unknown> | null
  created_at: string
}

/** Journal d'audit des heures visibles (les siennes ; celles de son équipe pour un chef de projet). */
export function useTimeAudit() {
  return useQuery({
    queryKey: ["time-audit"],
    queryFn: async () =>
      (await fetchAll((from, to) =>
        getSupabase().from("time_entry_audit").select("*").order("created_at", { ascending: false }).range(from, to)
      )) as AuditRow[],
  })
}
