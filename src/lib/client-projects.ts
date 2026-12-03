// Projets clients (sans interface) : argent du client, avancement, retards, échéancier, récapitulatif.
// Montants en centimes entiers, y compris pour les devises sans décimales (FCFA, GNF).
import type { Enums, Tables } from "@/lib/database.types"
import { formatDate, todayISO, type ProjectStatus, type Task } from "@/lib/domain"

export type Billing = Pick<Tables<"project_billing">, "project_id" | "currency" | "budget_cents" | "notes">
export type Installment = Pick<Tables<"project_installments">, "id" | "project_id" | "label" | "due_date" | "amount_cents" | "position">
export type Payment = Pick<
  Tables<"project_payments">,
  "id" | "project_id" | "installment_id" | "amount_cents" | "paid_on" | "method" | "note" | "created_at"
>
export type Phase = Pick<Tables<"project_phases">, "id" | "project_id" | "name" | "position" | "created_at">
export type PaymentMethod = Enums<"payment_method">
export type ProjectKind = Enums<"project_kind">

// ─── Devises ────────────────────────────────────────────────────────────────
export type Currency = "XAF" | "XOF" | "EUR" | "USD" | "GNF"
export const CURRENCIES: Record<Currency, { label: string; decimals: 0 | 2 }> = {
  XAF: { label: "FCFA CEMAC (XAF)", decimals: 0 },
  XOF: { label: "FCFA UEMOA (XOF)", decimals: 0 },
  EUR: { label: "Euro (EUR)", decimals: 2 },
  USD: { label: "Dollar américain (USD)", decimals: 2 },
  GNF: { label: "Franc guinéen (GNF)", decimals: 0 },
}
export const DEFAULT_CURRENCY: Currency = "XAF"
export const asCurrency = (value: string): Currency => (value in CURRENCIES ? (value as Currency) : DEFAULT_CURRENCY)

/** Plus petit montant saisissable, en centimes : 1 FCFA (100) ou 0,01 € (1). */
const step = (currency: string) => (CURRENCIES[asCurrency(currency)].decimals === 0 ? 100 : 1)

/** « 250 000 FCFA », « 1 600,00 € » (format fr-FR, sans décimales pour FCFA et GNF). */
export function formatAmount(cents: number, currency: string) {
  const code = asCurrency(currency)
  const digits = CURRENCIES[code].decimals
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: code,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
    .format(cents / 100)
    .replace(/F[\s  ]CFA/, "FCFA")
}

/** Montant saisi (« 250 000 », « 1 600,50 ») → centimes ; null si invalide pour la devise. */
export function parseAmount(input: string, currency: string): number | null {
  const text = input.replace(/F[\s  ]?CFA|GNF|XAF|XOF|EUR|USD|[\s  €$]/gi, "").replace(",", ".")
  const decimals = CURRENCIES[asCurrency(currency)].decimals
  if (!(decimals === 0 ? /^\d+$/ : /^\d+(\.\d{1,2})?$/).test(text)) return null
  const [units, fraction = ""] = text.split(".")
  const cents = Number(units) * 100 + Number(fraction.padEnd(2, "0"))
  return cents <= 100_000_000_000_000 ? cents : null
}

/** Montant en centimes → texte à préremplir dans un champ (« 1600,50 », « 250000 »). */
export function amountInput(cents: number, currency: string) {
  return CURRENCIES[asCurrency(currency)].decimals === 0 ? String(Math.round(cents / 100)) : (cents / 100).toFixed(2).replace(".", ",")
}

/** Totaux regroupés par devise : « 250 000 FCFA · 1 600,00 € », dans l'ordre des devises. */
export function formatByCurrency(totals: Partial<Record<Currency, number>>) {
  const parts = (Object.keys(CURRENCIES) as Currency[]).filter((c) => totals[c]).map((c) => formatAmount(totals[c]!, c))
  return parts.length ? parts.join(" · ") : "0"
}

// ─── Libellés ───────────────────────────────────────────────────────────────
export const PROJECT_KIND_LABELS: Record<ProjectKind, string> = {
  site: "Site web",
  app: "Application mobile",
  saas: "SaaS",
  automation: "Automatisation IA",
  training: "Formation",
  other: "Autre",
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  mobile_money: "Mobile Money",
  transfer: "Virement",
  cash: "Espèces",
  card: "Carte",
  paypal: "PayPal",
  other: "Autre",
}

// ─── Dates ──────────────────────────────────────────────────────────────────
const dayNumber = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000
export const daysBetween = (from: string, to: string) => Math.round(dayNumber(to) - dayNumber(from))
export const addDays = (iso: string, days: number) => new Date((dayNumber(iso) + days) * 86_400_000).toISOString().slice(0, 10)

// ─── Paiements ──────────────────────────────────────────────────────────────
/** Payé = somme des paiements ; reste = max(0, budget − payé) ; % payé arrondi à l'inférieur. */
export function paymentSummary(budgetCents: number, payments: Pick<Payment, "amount_cents">[]) {
  const paid = payments.reduce((sum, p) => sum + p.amount_cents, 0)
  const remaining = Math.max(0, budgetCents - paid)
  const percent = budgetCents > 0 ? (remaining === 0 ? 100 : Math.floor((paid / budgetCents) * 100)) : 0
  return { paid, remaining, percent }
}

/**
 * Statuts dont le budget est dû par le client : un devis n'est pas encore accepté, un projet clos
 * est soldé. Sert au « reste à encaisser » et au filtre « Avec un reste à payer ».
 */
export const isReceivable = (status: ProjectStatus) => status === "in_progress" || status === "paused" || status === "done"

export type InstallmentState = Installment & { paid: boolean; overdue: boolean }

/** Échéances triées par date ; réglée = au moins un paiement lié ; en retard = date dépassée sans paiement. */
export function installmentStates(installments: Installment[], payments: Pick<Payment, "installment_id">[], today = todayISO()) {
  const settled = new Set(payments.map((p) => p.installment_id).filter(Boolean))
  return [...installments]
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.position - b.position)
    .map((i): InstallmentState => ({ ...i, paid: settled.has(i.id), overdue: !settled.has(i.id) && i.due_date < today }))
}

/** Prochaine échéance : la plus proche non réglée (y compris en retard). */
export const nextInstallment = (states: InstallmentState[]) => states.find((s) => !s.paid) ?? null

// ─── Avancement ─────────────────────────────────────────────────────────────
export const HOURS_PER_DAY = 6

/** Tâches faites, heures estimées totales et restantes, équivalent en jours de 6 h. */
export function taskSummary(tasks: Pick<Task, "status" | "estimated_minutes">[]) {
  const done = tasks.filter((t) => t.status === "done").length
  const minutes = (list: typeof tasks) => list.reduce((sum, t) => sum + (t.estimated_minutes ?? 0), 0)
  const remainingMinutes = minutes(tasks.filter((t) => t.status !== "done"))
  return {
    total: tasks.length,
    done,
    percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    totalHours: minutes(tasks) / 60,
    remainingHours: remainingMinutes / 60,
    remainingDays: Math.ceil(remainingMinutes / 60 / HOURS_PER_DAY),
  }
}

/** Heures saisies (« 1,5 » ou « 1.5 ») → minutes ; `null` si vide, `undefined` si invalide. */
export function parseHours(value: string) {
  if (!value.trim()) return null
  const hours = Number(value.replace(",", "."))
  return Number.isFinite(hours) && hours >= 0 && hours <= 1600 ? Math.round(hours * 60) : undefined
}

/** Minutes → texte à préremplir dans un champ d'heures (« 1,5 »). */
export const hoursInput = (minutes: number | null) => (minutes === null ? "" : String(minutes / 60).replace(".", ","))

/** « 217,5 h » */
export const formatHours = (hours: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(hours)} h`

/** Retard d'un projet « En cours » dont la livraison est dépassée, en jours (0 sinon). */
export function daysLate(project: { status: ProjectStatus; due_date: string | null }, today = todayISO()) {
  if (project.status !== "in_progress" || !project.due_date || project.due_date >= today) return 0
  return daysBetween(project.due_date, today)
}

// ─── À surveiller ───────────────────────────────────────────────────────────
export const WATCH_DAYS = 7

/**
 * Projets en retard et échéances non réglées dont la date est dépassée ou dans les 7 jours
 * (hors projets clos).
 */
export function watchlist<P extends { id: string; status: ProjectStatus; due_date: string | null }>(
  projects: P[],
  installments: Installment[],
  payments: Pick<Payment, "installment_id">[],
  today = todayISO()
) {
  const open = new Set(projects.filter((p) => p.status !== "closed").map((p) => p.id))
  const limit = addDays(today, WATCH_DAYS)
  return {
    late: projects.filter((p) => daysLate(p, today) > 0),
    dueSoon: installmentStates(installments, payments, today).filter((i) => !i.paid && open.has(i.project_id) && i.due_date <= limit),
  }
}

// ─── Échéancier en un clic ──────────────────────────────────────────────────
export type ScheduleKind = "single" | "half" | "thirds"
export const SCHEDULES: Record<ScheduleKind, { label: string; parts: { label: string; percent: number }[] }> = {
  single: { label: "Paiement unique", parts: [{ label: "Paiement unique", percent: 100 }] },
  half: {
    label: "50/50",
    parts: [
      { label: "Acompte (50 %)", percent: 50 },
      { label: "Solde (50 %)", percent: 50 },
    ],
  },
  thirds: {
    label: "30/40/30",
    parts: [
      { label: "Acompte au démarrage (30 %)", percent: 30 },
      { label: "Étape intermédiaire (40 %)", percent: 40 },
      { label: "Solde à la livraison (30 %)", percent: 30 },
    ],
  },
}

/**
 * Tranches calculées à partir du budget et des dates : dates réparties du début à la livraison
 * (paiement unique : à la livraison), montants arrondis à l'unité de la devise, la dernière
 * tranche absorbant les arrondis. Sans dates, on part d'aujourd'hui.
 */
export function buildSchedule(kind: ScheduleKind, budgetCents: number, currency: string, start: string | null, end: string | null, today = todayISO()) {
  const parts = SCHEDULES[kind].parts
  const unit = step(currency)
  const from = start ?? today
  const to = end && end >= from ? end : from
  const span = daysBetween(from, to)
  let allocated = 0
  return parts.map((part, i) => {
    const amount = i === parts.length - 1 ? budgetCents - allocated : Math.round((budgetCents * part.percent) / 100 / unit) * unit
    allocated += amount
    return {
      label: part.label,
      due_date: parts.length === 1 ? to : addDays(from, Math.round((span * i) / (parts.length - 1))),
      amount_cents: amount,
      position: i,
    }
  })
}

// ─── Filtres de la liste ────────────────────────────────────────────────────
export type ListFilter = "active" | "all" | "delivered" | "balance"
export const LIST_FILTERS: Record<ListFilter, string> = {
  active: "Actifs",
  all: "Tous",
  delivered: "Livrés",
  balance: "Avec un reste à payer",
}
/** Projets actifs : devis envoyé, en cours ou en pause. */
export const isActive = (status: ProjectStatus) => status === "planned" || status === "in_progress" || status === "paused"

export function matchesFilter(filter: ListFilter, status: ProjectStatus, remainingCents: number) {
  if (filter === "active") return isActive(status)
  if (filter === "delivered") return status === "done"
  if (filter === "balance") return isReceivable(status) && remainingCents > 0
  return true
}

// ─── Contact du client ──────────────────────────────────────────────────────
const PHONE = /^\+?[0-9 ().-]{6,30}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** « Téléphone ou e-mail » saisi dans un seul champ : vide, e-mail, téléphone ou invalide. */
export function parseContact(input: string): { email?: string; phone?: string } | null {
  const value = input.trim()
  if (!value) return {}
  if (value.includes("@")) return EMAIL.test(value) && value.length <= 254 ? { email: value.toLowerCase() } : null
  return PHONE.test(value) ? { phone: value } : null
}

// ─── Récapitulatif pour le client ───────────────────────────────────────────
export function clientRecap(input: {
  title: string
  currency: string
  budgetCents: number
  tasksPercent: number
  installments: InstallmentState[]
  payments: Pick<Payment, "amount_cents">[]
  dueDate: string | null
  signature: string
}) {
  const money = (cents: number) => formatAmount(cents, input.currency)
  const { paid, remaining } = paymentSummary(input.budgetCents, input.payments)
  const lines = [
    "Bonjour,",
    "",
    `Voici le point sur votre projet « ${input.title} » :`,
    `• Avancement : ${input.tasksPercent} % des tâches terminées`,
    `• Budget : ${money(input.budgetCents)}`,
    `• Déjà réglé : ${money(paid)}`,
    `• Reste à régler : ${money(remaining)}`,
  ]
  if (input.installments.length) {
    lines.push("", "Échéancier :")
    for (const i of input.installments)
      lines.push(`• ${i.label} : ${money(i.amount_cents)}, échéance le ${formatDate(i.due_date)}, ${i.paid ? "réglé" : "à régler"}`)
  }
  if (input.dueDate) lines.push("", `Livraison prévue le ${formatDate(input.dueDate)}.`)
  lines.push("", "Merci pour votre confiance,", input.signature)
  return lines.join("\n")
}
