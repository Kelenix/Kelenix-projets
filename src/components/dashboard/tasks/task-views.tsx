"use client"

import { CalendarDays, Columns3, List, SquareCheck } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { EmptyState } from "@/components/empty-state"
import { NativeSelect } from "@/components/native-select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePhases } from "@/lib/client-project-queries"
import { compareByDueDate, compareByProject, isOverdue, type Task } from "@/lib/domain"
import { useProfiles, useTags } from "@/lib/queries"
import { useDashboard } from "../state"
import { TaskBoard } from "./task-board"
import { TaskCalendar } from "./task-calendar"
import { TaskList } from "./task-list"

type Filter = "all" | "late" | "blocked"
type Sort = "project" | "due"

/** Bascule Kanban / Liste / Calendrier, avec filtres (projet, retard / bloquées, tag) et tri par projet ou par échéance. */
export function TaskViews({
  tasks,
  projectNames,
  emptyAction,
  emptyDescription,
}: {
  tasks: Task[]
  projectNames?: Map<string, string>
  emptyAction?: ReactNode
  emptyDescription?: string
}) {
  const { navigate } = useDashboard()
  const { data: profiles = [] } = useProfiles()
  const [view, setView] = useState<"board" | "list" | "calendar">("board")
  const [filter, setFilter] = useState<Filter>("all")
  const [tagId, setTagId] = useState("")
  const [projectId, setProjectId] = useState("")
  const [sort, setSort] = useState<Sort>("project")
  const { data: tags = [] } = useTags()
  const { data: phases = [] } = usePhases()

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles])
  // Projets présents dans ces tâches, pour le filtre (seulement s'il y en a plusieurs).
  const projectOptions = useMemo(() => {
    if (!projectNames) return []
    const ids = [...new Set(tasks.map((t) => t.project_id))]
    return ids.map((id) => ({ id, name: projectNames.get(id) ?? "Projet" })).sort((a, b) => a.name.localeCompare(b.name, "fr"))
  }, [tasks, projectNames])
  const visible = useMemo(() => {
    const byProject = compareByProject(projectNames ?? new Map(), new Map(phases.map((p) => [p.id, p.position])))
    return tasks
      .filter((t) => !projectId || t.project_id === projectId)
      .filter((t) => filter === "all" || (filter === "late" ? isOverdue(t) : t.is_blocked))
      .filter((t) => !tagId || t.tag_ids.includes(tagId))
      .sort(sort === "project" ? byProject : compareByDueDate)
  }, [tasks, projectNames, phases, projectId, filter, tagId, sort])
  const groupByProject = sort === "project" && !projectId && projectOptions.length > 1
  const open = (taskId: string) => navigate({ taskId })

  if (tasks.length === 0)
    return (
      <EmptyState
        icon={SquareCheck}
        title="Aucune tâche"
        description={emptyDescription ?? "Ajoutez une première tâche pour suivre l'avancement."}
        action={emptyAction}
      />
    )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={view} onValueChange={(v) => setView(v as "board" | "list" | "calendar")}>
          <TabsList aria-label="Affichage des tâches">
            <TabsTrigger value="board">
              <Columns3 aria-hidden /> Kanban
            </TabsTrigger>
            <TabsTrigger value="list">
              <List aria-hidden /> Liste
            </TabsTrigger>
            <TabsTrigger value="calendar">
              <CalendarDays aria-hidden /> Calendrier
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex flex-wrap gap-2">
          {projectOptions.length > 1 && (
            <NativeSelect aria-label="Filtrer par projet" value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-56">
              <option value="">Tous les projets</option>
              {projectOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          )}
          <NativeSelect aria-label="Trier les tâches" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="w-48">
            <option value="project">Trier par projet</option>
            <option value="due">Trier par échéance</option>
          </NativeSelect>
          {tags.length > 0 && (
            <NativeSelect aria-label="Filtrer par tag" value={tagId} onChange={(e) => setTagId(e.target.value)} className="w-48">
              <option value="">Tous les tags</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </NativeSelect>
          )}
          <NativeSelect
            aria-label="Filtrer les tâches"
            value={filter}
            onChange={(e) => setFilter(e.target.value as Filter)}
            className="w-56"
          >
            <option value="all">Toutes les tâches</option>
            <option value="late">En retard</option>
            <option value="blocked">Bloquées</option>
          </NativeSelect>
        </div>
      </div>
      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card/60 px-6 py-10 text-center text-sm text-muted-foreground">
          Aucune tâche ne correspond à ce filtre.
        </p>
      ) : view === "calendar" ? (
        <TaskCalendar tasks={visible} profiles={profileMap} onOpen={open} />
      ) : view === "board" ? (
        <TaskBoard tasks={visible} profiles={profileMap} projectNames={projectNames} groupByProject={groupByProject} onOpen={open} />
      ) : (
        <TaskList tasks={visible} profiles={profileMap} projectNames={projectNames} groupByProject={groupByProject} onOpen={open} />
      )}
    </div>
  )
}
