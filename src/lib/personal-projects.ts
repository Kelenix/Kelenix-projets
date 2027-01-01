import { z } from "zod"
import type { Database } from "@/lib/database.types"

/** Année affichée par l'espace « Projets 2027 ». */
export const PROJECTS_YEAR = 2027

export type PersonalProject = Pick<
  Database["public"]["Tables"]["personal_projects"]["Row"],
  "id" | "title" | "duration_value" | "duration_unit" | "note" | "done_at"
>

export const DURATION_UNITS = ["hours", "days", "weeks", "months"] as const
export type DurationUnit = (typeof DURATION_UNITS)[number]

/** Singulier et pluriel de chaque unité. */
const UNIT_LABELS: Record<DurationUnit, [string, string]> = {
  hours: ["heure", "heures"],
  days: ["jour", "jours"],
  weeks: ["semaine", "semaines"],
  months: ["mois", "mois"],
}
export const unitLabel = (unit: DurationUnit) => UNIT_LABELS[unit][1]

/** « 3 semaines », « 1 mois » ; rien si le temps prévu n'est pas renseigné. */
export function durationLabel({ duration_value: value, duration_unit: unit }: Pick<PersonalProject, "duration_value" | "duration_unit">) {
  if (!value || !unit) return null
  return `${value} ${UNIT_LABELS[unit as DurationUnit][value > 1 ? 1 : 0]}`
}

/** Projets à réaliser d'abord, réalisés ensuite ; l'ordre de création est conservé dans chaque groupe. */
export const sortProjects = (projects: PersonalProject[]) => [...projects].sort((a, b) => Number(!!a.done_at) - Number(!!b.done_at))

export const personalProjectSchema = z
  .object({
    title: z.string().trim().min(1, "Le nom du projet est obligatoire.").max(200, "200 caractères maximum."),
    duration_value: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (!v) return null
        const n = Number(v)
        if (!Number.isInteger(n) || n < 1 || n > 999) {
          ctx.addIssue({ code: "custom", message: "Nombre entier de 1 à 999." })
          return z.NEVER
        }
        return n
      }),
    duration_unit: z.enum(DURATION_UNITS),
    note: z
      .string()
      .trim()
      .max(1000, "1000 caractères maximum.")
      .transform((v) => v || null),
  })
  // Sans nombre, pas d'unité : les deux colonnes sont renseignées ensemble.
  .transform((v) => ({ ...v, duration_unit: v.duration_value === null ? null : v.duration_unit }))
