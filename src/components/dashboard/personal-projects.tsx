"use client"

import { Clock, Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { useConfirm } from "@/components/confirm"
import { ErrorState } from "@/components/empty-state"
import { Field } from "@/components/field"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { formatDate } from "@/lib/domain"
import {
  DURATION_UNITS,
  durationLabel,
  personalProjectSchema,
  PROJECTS_YEAR,
  sortProjects,
  unitLabel,
  type PersonalProject,
} from "@/lib/personal-projects"
import { useDeletePersonalProject, usePersonalProjects, useSavePersonalProject, useSetPersonalProjectDone } from "@/lib/personal-project-queries"
import { cn } from "@/lib/utils"
import { Empty, FormDialog, Panel } from "./finance/ui"

/**
 * Projets personnels de l'année (administrateurs, données privées) : la liste de ce que l'on compte
 * réaliser, le temps prévu pour chacun, et une case à cocher quand le projet est réalisé.
 */
export function PersonalProjectsSection() {
  const query = usePersonalProjects()
  const save = useSavePersonalProject()
  const remove = useDeletePersonalProject()
  const setDone = useSetPersonalProjectDone()
  const confirm = useConfirm()
  const [editing, setEditing] = useState<PersonalProject | "new" | null>(null)

  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />
  if (query.isPending) return <Skeleton className="h-72 rounded-xl" />

  const projects = sortProjects(query.data)
  const done = projects.filter((p) => p.done_at).length
  const current = editing === "new" ? null : editing
  const addButton = (
    <Button onClick={() => setEditing("new")}>
      <Plus aria-hidden /> Ajouter un projet
    </Button>
  )

  async function onDelete(p: PersonalProject) {
    const ok = await confirm({
      title: "Supprimer ce projet ?",
      description: `« ${p.title} » sera retiré de vos projets ${PROJECTS_YEAR}.`,
      confirmLabel: "Supprimer",
      destructive: true,
    })
    if (ok) remove.mutate(p.id)
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Panel
        title={`Mes projets pour ${PROJECTS_YEAR}`}
        description="Ce que vous comptez réaliser cette année. Cochez un projet dès qu'il est réalisé."
        actions={projects.length > 0 && addButton}
      >
        {projects.length === 0 ? (
          <Empty title="Aucun projet pour l'instant" action={addButton}>
            Ajoutez les projets que vous voulez réaliser en {PROJECTS_YEAR}, avec le temps que vous prévoyez pour chacun.
          </Empty>
        ) : (
          <>
            <div className="mb-4 space-y-1.5">
              <p className="text-sm font-medium tabular-nums">
                {done} / {projects.length} projet{projects.length > 1 ? "s" : ""} réalisé{done > 1 ? "s" : ""}
              </p>
              <Progress value={(done / projects.length) * 100} aria-label="Part des projets réalisés" className="h-2" />
            </div>
            <ul className="divide-y" aria-label={`Projets ${PROJECTS_YEAR}`}>
              {projects.map((p) => {
                const duration = durationLabel(p)
                return (
                  <li key={p.id} className={cn("flex items-start gap-3 py-3", p.done_at && "-mx-2 rounded-md bg-success/15 px-2")}>
                    <Checkbox
                      className="mt-0.5"
                      checked={!!p.done_at}
                      onCheckedChange={(checked) => setDone.mutate({ id: p.id, done_at: checked === true ? new Date().toISOString() : null })}
                      aria-label={`« ${p.title} » réalisé`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-medium break-words", p.done_at && "text-muted-foreground line-through")}>{p.title}</p>
                      {p.note && <p className="mt-0.5 text-sm break-words whitespace-pre-line text-muted-foreground">{p.note}</p>}
                      {(duration || p.done_at) && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          {duration && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="size-3.5" aria-hidden /> Temps prévu : {duration}
                            </span>
                          )}
                          {p.done_at && <span>Réalisé le {formatDate(p.done_at)}</span>}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon-sm" aria-label={`Modifier « ${p.title} »`} onClick={() => setEditing(p)}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Supprimer « ${p.title} »`} onClick={() => onDelete(p)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Panel>

      <FormDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={current ? "Modifier le projet" : "Ajouter un projet"}
        schema={personalProjectSchema}
        pending={save.isPending}
        onSubmit={(values) => save.mutate({ id: current?.id, values }, { onSuccess: () => setEditing(null) })}
      >
        {(errors) => (
          <>
            <Field label="Nom du projet" error={errors.title}>
              <Input name="title" placeholder="ex. Lancer ma boutique en ligne" defaultValue={current?.title ?? ""} maxLength={200} autoFocus />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Temps prévu (facultatif)" error={errors.duration_value}>
                <Input name="duration_value" type="number" inputMode="numeric" min={1} max={999} placeholder="ex. 3" defaultValue={current?.duration_value ?? ""} />
              </Field>
              <Field label="Unité">
                <NativeSelect name="duration_unit" defaultValue={current?.duration_unit ?? "weeks"}>
                  {DURATION_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {unitLabel(u)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <Field label="Note (facultatif)" error={errors.note}>
              <Textarea name="note" rows={3} defaultValue={current?.note ?? ""} maxLength={1000} />
            </Field>
          </>
        )}
      </FormDialog>
    </div>
  )
}
