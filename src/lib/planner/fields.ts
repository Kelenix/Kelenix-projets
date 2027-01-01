import type { Data } from "./store"
import { formatDate } from "./dates"

export type FieldType = "text" | "long" | "date" | "time" | "number" | "money" | "select" | "check" | "url"

/** Description d'un champ : sert au formulaire, à la liste, à la recherche et à l'export. */
export type Field = {
  key: string
  label: string
  type?: FieldType
  /** Choix possibles ; `{ value, label }` quand la valeur enregistrée diffère du libellé. */
  options?: readonly (string | { value: string; label: string })[]
  required?: boolean
  placeholder?: string
  hint?: string
  /** Affiché dans la liste (oui par défaut, sauf pour les textes longs). */
  list?: boolean
  /** Modifiable directement dans la liste : cases à cocher et listes de choix. */
  inline?: boolean
}

/** « 1 400,50 » → 1400.5 ; `null` si ce n'est pas un nombre. */
export function parseNumber(input: string) {
  const text = input.replace(/[\s\u00a0\u202f€]/g, "").replace(",", ".")
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null
  return Number(text)
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" })
const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })

/** Montant en centimes → « 1 400,50 € ». */
export const formatEuros = (cents: number) => euros.format(cents / 100)
export const formatNumber = (n: number) => decimal.format(n)

/** Valeur lisible d'un champ (liste, recherche). */
export function displayValue(field: Field, value: unknown) {
  if (value === null || value === undefined || value === "") return ""
  if (field.type === "date") return formatDate(String(value))
  if (field.type === "money") return formatEuros(Number(value))
  if (field.type === "number") return formatNumber(Number(value))
  if (field.type === "check") return value ? "Oui" : "Non"
  const option = field.options?.find((o) => typeof o !== "string" && o.value === value)
  return option && typeof option !== "string" ? option.label : String(value)
}

/** Valeur à placer dans un champ de saisie. */
export function inputValue(field: Field, value: unknown) {
  if (value === null || value === undefined) return ""
  if (field.type === "money") return String(Number(value) / 100).replace(".", ",")
  if (field.type === "number") return String(value).replace(".", ",")
  return String(value)
}

/** Lit un formulaire : valeurs typées, ou erreurs par champ. */
export function parseFields(fields: Field[], form: FormData) {
  const values: Data = {}
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const raw = form.get(field.key)
    const text = typeof raw === "string" ? raw.trim() : ""
    if (field.type === "check") {
      values[field.key] = raw === "on"
      continue
    }
    if (!text) {
      if (field.required) errors[field.key] = "Ce champ est obligatoire."
      values[field.key] = null
      continue
    }
    if (field.type === "number" || field.type === "money") {
      const n = parseNumber(text)
      if (n === null || Math.abs(n) > 100_000_000) errors[field.key] = "Saisissez un nombre (ex. 1 400,50)."
      else values[field.key] = field.type === "money" ? Math.round(n * 100) : n
    } else if (field.type === "url" && !/^https?:\/\/\S+$/i.test(text)) {
      errors[field.key] = "Saisissez une adresse commençant par http:// ou https://."
    } else if (text.length > (field.type === "long" ? 4000 : 300)) {
      errors[field.key] = "Texte trop long."
    } else {
      values[field.key] = text
    }
  }
  return { values, errors }
}

/** Un élément contient-il le texte cherché ? */
export function matches(fields: Field[], data: Data, query: string) {
  const q = query.trim().toLocaleLowerCase("fr")
  return !q || fields.some((f) => displayValue(f, data[f.key]).toLocaleLowerCase("fr").includes(q))
}

/** Export CSV (séparateur point-virgule, lisible par Excel en français). */
export function toCsv(fields: Field[], rows: Data[]) {
  const cell = (text: string) => (/[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text)
  const raw = (f: Field, value: unknown) => {
    if (value === null || value === undefined) return ""
    if (f.type === "money") return String(Number(value) / 100).replace(".", ",")
    if (f.type === "number") return String(value).replace(".", ",")
    return displayValue(f, value)
  }
  const label = (f: Field) => (f.type === "money" && !f.label.includes("€") ? `${f.label} (€)` : f.label)
  return [fields.map((f) => cell(label(f))).join(";"), ...rows.map((row) => fields.map((f) => cell(raw(f, row[f.key]))).join(";"))].join("\r\n")
}

/** Télécharge un fichier texte créé dans le navigateur. */
export function downloadText(content: string, fileName: string, type: string) {
  // Marque d'ordre des octets : Excel lit alors les accents d'un CSV correctement.
  const url = URL.createObjectURL(new Blob([type.includes("csv") ? "\ufeff" : "", content], { type }))
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName })
  document.body.append(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
