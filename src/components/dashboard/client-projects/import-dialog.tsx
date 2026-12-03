"use client"

import { CircleCheck, FileUp, Loader2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { Field } from "@/components/field"
import { FormDialog, SubmitBar } from "@/components/form-dialog"
import { Input } from "@/components/ui/input"
import { useApplyPlan } from "@/lib/client-project-queries"
import type { Project } from "@/lib/domain"
import { useProjects, useTasks } from "@/lib/queries"
import type { Plan } from "@/lib/schemas"
import { cn } from "@/lib/utils"
import { useDashboard } from "../state"

/** Sans projet : nouveau projet. Avec un projet : ses phases et tâches sont refaites (fichier ou description). */
type Target = { projectId?: string; resplit?: boolean }
type Step = "read" | "analyze" | "save"

const COLOR_KEY = "kelenix:import-color-code"
const MAX_BYTES = 20 * 1024 * 1024
const ACCEPT = ".pdf,.docx,.txt,.md,application/pdf,image/*"

export function ImportDialog({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const project = useProjects().data?.find((p) => p.id === target?.projectId)
  const title = target?.resplit ? "Redécouper avec l'IA" : `Importer ${project ? "le" : "un"} cahier des charges`
  return (
    <FormDialog open={!!target} onClose={onClose} title={title}>
      {target && <ImportForm target={target} project={project} onClose={onClose} />}
    </FormDialog>
  )
}

function ImportForm({ target, project, onClose }: { target: Target; project?: Project; onClose: () => void }) {
  const { navigate } = useDashboard()
  const confirm = useConfirm()
  const applyPlan = useApplyPlan()
  const taskCount = (useTasks().data ?? []).filter((t) => t.project_id === project?.id).length
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [colorCode, setColorCode] = useState(readColorCode)
  const [step, setStep] = useState<Step | null>(null)
  const [error, setError] = useState("")
  // Fermer la fenêtre interrompt l'analyse en cours.
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])

  const steps: Step[] = target.resplit ? ["analyze", "save"] : ["read", "analyze", "save"]
  const labels = { read: "Lecture du fichier", analyze: "Analyse par l'IA", save: project ? "Mise à jour du projet" : "Création du projet" }

  function pick(next?: File) {
    if (!next) return
    setError(next.size > MAX_BYTES ? "Fichier trop lourd (20 Mo maximum)." : "")
    setFile(next.size > MAX_BYTES ? null : next)
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const client = String(new FormData(e.currentTarget).get("client") ?? "")
    const body = new FormData()
    if (target.resplit) {
      if (!project?.description) return setError("Ajoutez d'abord une description au projet (Modifier).")
      body.set("text", `${project.name}\n\n${project.description}`)
    } else {
      if (!file) return setError("Choisissez le fichier du cahier des charges.")
      setStep("read")
      try {
        localStorage.setItem(COLOR_KEY, colorCode.trim())
      } catch {}
      body.set("file", await shrinkImage(file))
      body.set("colorCode", colorCode)
      body.set("client", client)
    }
    setError("")
    setStep("analyze")

    let plan: Plan
    try {
      abort.current = new AbortController()
      const response = await fetch("/api/import-plan", { method: "POST", body, signal: abort.current.signal })
      const result = await response.json().catch(() => ({ error: "Réponse inattendue du serveur." }))
      if (!response.ok || !result.plan) throw new Error(result.error ?? "L'analyse par l'IA a échoué.")
      plan = result.plan
    } catch (err) {
      if (abort.current?.signal.aborted) return
      setStep(null)
      return setError(err instanceof TypeError ? "Connexion au serveur impossible. Réessayez." : (err as Error).message)
    }

    const tasks = plan.phases.reduce((sum, phase) => sum + phase.tasks.length, 0)
    const summary = `${tasks} tâche${tasks > 1 ? "s" : ""} en ${plan.phases.length} phase${plan.phases.length > 1 ? "s" : ""}`
    if (
      taskCount > 0 &&
      !(await confirm({
        title: "Remplacer les tâches du projet ?",
        description: `Les ${taskCount} tâches actuelles seront remplacées par ${summary}. Le temps chronométré sur les tâches actuelles sera supprimé.`,
        confirmLabel: "Remplacer",
        destructive: true,
      }))
    )
      return setStep(null)

    setStep("save")
    applyPlan.mutate(
      { projectId: project?.id ?? null, plan },
      {
        onSuccess: (id) => {
          toast.success(project ? `Tâches mises à jour : ${summary}.` : `Projet créé : ${plan.title} (${summary}).`)
          navigate({ section: "projects", projectId: id })
          onClose()
        },
        onError: () => setStep(null),
      }
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {step ? (
        <div className="space-y-3 py-2">
          <ol aria-label="Progression" className="space-y-2">
            {steps.map((s, i) => {
              const current = steps.indexOf(step)
              return (
                <li key={s} className={cn("flex items-center gap-2 text-sm", i > current && "text-muted-foreground")}>
                  {i < current ? (
                    <CircleCheck className="size-4 text-success" aria-label="Terminé" />
                  ) : i === current ? (
                    <Loader2 className="size-4 animate-spin" aria-label="En cours" />
                  ) : (
                    <span className="size-4 rounded-full border" aria-hidden />
                  )}
                  {labels[s]}
                </li>
              )
            })}
          </ol>
          {step === "analyze" && <p className="text-xs text-muted-foreground">L&apos;analyse prend en général une à deux minutes.</p>}
        </div>
      ) : target.resplit ? (
        <p className="text-sm">
          Les phases et les tâches de « {project?.name} » seront refaites à partir de sa description
          {taskCount > 0 && `, après confirmation (${taskCount} tâches actuelles)`}.
        </p>
      ) : (
        <>
          <label
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              pick(e.dataTransfer.files[0])
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:bg-muted/50",
              dragging && "border-primary bg-primary/5"
            )}
          >
            <FileUp className="size-6 text-muted-foreground" aria-hidden />
            <span className="text-sm font-medium break-all">{file ? file.name : "Déposez le fichier ici ou cliquez pour le choisir"}</span>
            <span className="text-xs text-muted-foreground">PDF, Word (.docx), texte ou photo du document · 20 Mo maximum</span>
            <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {!project && (
            <Field label="Nom du client (facultatif)" hint="Sinon, l'IA le cherche dans le document.">
              <Input name="client" maxLength={120} autoComplete="off" />
            </Field>
          )}
          <Field label="Code couleur" hint="Mémorisé. Les passages marqués ainsi, barrés ou à 100 % sont importés comme des tâches faites.">
            <Input value={colorCode} onChange={(e) => setColorCode(e.target.value)} maxLength={200} placeholder="vert = déjà réalisé" />
          </Field>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <SubmitBar pending={!!step} label={target.resplit ? "Redécouper" : "Analyser le document"} onCancel={onClose} />
    </form>
  )
}

function readColorCode() {
  try {
    return localStorage.getItem(COLOR_KEY) ?? "vert = déjà réalisé"
  } catch {
    return "vert = déjà réalisé"
  }
}

/** Photo du document : réduite à 2000 px de côté au plus (JPEG), pour rester sous la limite de l'API. */
async function shrinkImage(file: File) {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file
  } catch {
    return file
  }
}
