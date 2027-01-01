"use client"

import { Check as CheckIcon, ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { Field } from "@/components/field"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { inputValue, parseFields, type Field as FieldDef } from "@/lib/planner/fields"
import type { Data } from "@/lib/planner/store"
import { cn } from "@/lib/utils"

/** Couleurs de repère de l'agenda. */
export type Tone = "rose" | "sauge" | "lilas" | "jaune" | "prune"
const SOFT: Record<Tone, string> = {
  rose: "bg-pl-rose-soft",
  sauge: "bg-pl-sauge-soft",
  lilas: "bg-pl-lilas-soft",
  jaune: "bg-pl-jaune-soft",
  prune: "bg-pl-prune/10",
}
const SOLID: Record<Tone, string> = {
  rose: "bg-pl-rose",
  sauge: "bg-pl-sauge",
  lilas: "bg-pl-lilas",
  jaune: "bg-pl-jaune",
  prune: "bg-pl-prune",
}
export const toneSoft = (tone: Tone) => SOFT[tone]
export const toneSolid = (tone: Tone) => SOLID[tone]

/** En-tête de rubrique : occupe toute la largeur, les actions passent sous le titre sur téléphone. */
/** Niveau du titre de page : `h1` dans l'agenda, `h2` quand l'écran est affiché sous le titre d'une autre page (Kelenix). */
export const TitleLevel = createContext<"h1" | "h2">("h1")

/** Titre de page, au niveau voulu par le contexte. */
export function PageTitle({ className, children }: { className?: string; children: ReactNode }) {
  const props = { className: cn("font-display font-semibold tracking-tight text-pl-prune", className), children }
  return useContext(TitleLevel) === "h2" ? <h2 {...props} /> : <h1 {...props} />
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pl-rise flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <PageTitle className="text-3xl sm:text-4xl">{title}</PageTitle>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}

/** Carte d'une rubrique, avec une pastille de couleur devant le titre. */
export function Card({ title, tone = "rose", icon, description, actions, children, className, delay = 0 }: {
  title: string
  tone?: Tone
  icon?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  /** Rang d'apparition : les cartes d'une page arrivent l'une après l'autre. */
  delay?: number
}) {
  return (
    <section
      aria-label={title}
      style={{ animationDelay: `${delay * 60}ms` }}
      className={cn("pl-rise rounded-2xl border bg-card p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5", className)}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-xl text-pl-prune [&_svg]:size-4.5", SOFT[tone])}>
            {icon}
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg leading-tight font-semibold text-pl-prune">{title}</h2>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
      <p>{children}</p>
      {action}
    </div>
  )
}

/** Case ronde : vert sauge une fois cochée. */
export function Check({ checked, onChange, label, className }: { checked: boolean; onChange: (checked: boolean) => void; label: string; className?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full border-2 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
        checked ? "border-pl-sauge bg-pl-sauge text-white" : "border-input bg-card hover:border-pl-sauge hover:bg-pl-sauge-soft",
        className
      )}
    >
      {checked && <CheckIcon aria-hidden className="pl-pop size-4" strokeWidth={3} />}
    </button>
  )
}

/** Barre d'avancement, limitée à 100 %. */
export function Bar({ value, label, tone = "sauge", className }: { value: number; label: string; tone?: Tone; className?: string }) {
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className={cn("h-2 overflow-hidden rounded-full bg-muted", className)}>
      <div className={cn("h-full rounded-full transition-[width] duration-500 ease-out", SOLID[tone])} style={{ width: `${pct}%` }} />
    </div>
  )
}

/** Indicateur chiffré d'un résumé. */
export function Stat({ label, value, tone, hint, onClick }: { label: string; value: ReactNode; tone: Tone; hint?: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div"
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn("block rounded-2xl p-4 text-left transition-transform hover:-translate-y-0.5", onClick && "cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50", SOFT[tone])}
    >
      <span className="block text-xs font-medium text-pl-prune/70">{label}</span>
      <span className="block font-display text-3xl font-semibold text-pl-prune tabular-nums">{value}</span>
      {hint && <span className="block text-xs text-pl-prune/70">{hint}</span>}
    </Tag>
  )
}

/** Étiquette colorée (domaine, statut, date). */
export function Chip({ children, tone = "lilas", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-pl-prune", SOFT[tone], className)}>{children}</span>
}

/**
 * Zone de texte enregistrée toute seule : à la sortie du champ, et une seconde après la dernière
 * frappe. `id` désigne la fiche affichée : en changer recharge le texte.
 */
export function AutoText({ id, value, onSave, label, placeholder, rows = 3, className }: {
  id: string
  value: string | null | undefined
  onSave: (text: string) => void
  label: string
  placeholder?: string
  rows?: number
  className?: string
}) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const saved = useRef(value ?? "")
  const save = (text: string) => {
    clearTimeout(timer.current)
    if (text === saved.current) return
    saved.current = text
    onSave(text)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  const props = {
    "aria-label": label,
    placeholder,
    defaultValue: value ?? "",
    maxLength: 4000,
    className,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const text = e.currentTarget.value
      clearTimeout(timer.current)
      timer.current = setTimeout(() => save(text), 1000)
    },
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => save(e.currentTarget.value),
  }
  return rows > 1 ? <Textarea key={id} rows={rows} {...props} /> : <Input key={id} {...props} />
}

/** Champ de saisie d'un formulaire, d'après sa description. */
/** Champ de saisie d'un élément. Les attributs reçus de `Field` (id, aria) vont au contrôle, pour le relier à son libellé. */
function Control({ field, value, ...wired }: { field: FieldDef; value: unknown; id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) {
  const initial = inputValue(field, value)
  if (field.type === "select")
    return (
      <NativeSelect {...wired} name={field.key} defaultValue={initial}>
        {!field.required && <option value="">—</option>}
        {field.options?.map((o) => {
          const option = typeof o === "string" ? { value: o, label: o } : o
          return (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          )
        })}
      </NativeSelect>
    )
  if (field.type === "long") return <Textarea {...wired} name={field.key} defaultValue={initial} rows={3} maxLength={4000} placeholder={field.placeholder} />
  return (
    <Input
      {...wired}
      name={field.key}
      defaultValue={initial}
      placeholder={field.placeholder}
      maxLength={300}
      type={field.type === "date" ? "date" : field.type === "time" ? "time" : field.type === "url" ? "url" : "text"}
      inputMode={field.type === "number" || field.type === "money" ? "decimal" : undefined}
    />
  )
}

/** Fenêtre d'ajout ou de modification d'un élément, construite d'après ses champs. */
export function ItemDialog({ open, onClose, title, fields, initial, onSubmit, submitLabel = "Enregistrer" }: {
  open: boolean
  onClose: () => void
  title: string
  fields: FieldDef[]
  initial?: Data
  onSubmit: (values: Data) => void
  submitLabel?: string
}) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const close = () => {
    setErrors({})
    onClose()
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-pl-prune">{title}</DialogTitle>
          <DialogDescription className="sr-only">{title}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            const parsed = parseFields(fields, new FormData(e.currentTarget))
            if (Object.keys(parsed.errors).length) return setErrors(parsed.errors)
            onSubmit(parsed.values)
            close()
          }}
        >
          {fields.map((field) =>
            field.type === "check" ? (
              <label key={field.key} className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" name={field.key} defaultChecked={!!initial?.[field.key]} className="size-4 accent-[var(--pl-sauge)]" />
                {field.label}
              </label>
            ) : (
              <Field
                key={field.key}
                label={field.label}
                error={errors[field.key]}
                hint={field.hint}
                className={cn((field.type === "long" || field.key === fields[0]?.key) && "sm:col-span-2")}
              >
                <Control field={field} value={initial?.[field.key]} />
              </Field>
            )
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={close}>
              Annuler
            </Button>
            <Button type="submit">{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Navigation d'une période à l'autre (jour, semaine, mois, année), avec retour à la période en cours. */
export function PeriodNav({ label, unit, onPrev, onNext, onReset }: { label: string; unit: string; onPrev: () => void; onNext: () => void; onReset?: (() => void) | false }) {
  return (
    <>
      <div className="flex items-center gap-1 rounded-full border bg-card p-1">
        <Button variant="ghost" size="icon" aria-label={`${unit} précédent${unit === "Mois" || unit === "Jour" ? "" : "e"}`} onClick={onPrev}>
          <ChevronLeft />
        </Button>
        <span aria-live="polite" className="px-1 text-sm font-medium tabular-nums first-letter:uppercase">
          {label}
        </span>
        <Button variant="ghost" size="icon" aria-label={`${unit} suivant${unit === "Mois" || unit === "Jour" ? "" : "e"}`} onClick={onNext}>
          <ChevronRight />
        </Button>
      </div>
      {onReset && (
        <Button variant="outline" onClick={onReset}>
          Revenir à aujourd&apos;hui
        </Button>
      )}
    </>
  )
}

/** Onglets en pastilles (vues d'une rubrique, filtres). */
export function Pills<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: ReactNode }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "rounded-full border px-3 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
            value === option.id ? "border-pl-rose bg-pl-rose-soft text-pl-prune" : "bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="flex min-h-[60dvh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 aria-hidden className="size-4 animate-spin" /> {label}
    </div>
  )
}
