import type { CalEvent } from "./calendar"
import { monthDays, monthOf } from "./dates"
import type { Item } from "./store"

/**
 * Argent : budget personnel, épargne et activité. Tous les montants sont en centimes, toujours
 * positifs ; c'est la catégorie (ou le type d'encaissement) qui dit dans quel sens ils comptent.
 */
export const INCOME_CATEGORIES = ["Salaire et missions", "Bourse ERDIS", "Autres revenus"] as const
export const EXPENSE_CATEGORIES = ["Logement et charges", "Courses et repas", "Transports", "Études et matériel", "Loisirs et autres"] as const
export const SAVING_IN = "Versement vers l'épargne"
export const SAVING_OUT = "Retrait de l'épargne"
export const CATEGORIES = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES, SAVING_IN, SAVING_OUT] as const

export type Operation = {
  date: string
  label: string
  category: string
  amount: number
  /** « Prévu » jusqu'au versement ou au paiement ; la même opération passe ensuite à « Réalisé ». */
  status: "Prévu" | "Réalisé"
  /** Charge ou revenu qui revient chaque mois. */
  recurring?: boolean
  /** Identifiant commun aux opérations d'une même récurrence. */
  series?: string | null
}

const isIncome = (category: string) => (INCOME_CATEGORIES as readonly string[]).includes(category)
const isSaving = (category: string) => category === SAVING_IN || category === SAVING_OUT
/** Un transfert vers l'épargne n'est pas une dépense ; tout le reste hors revenus en est une. */
const isExpense = (category: string) => !isIncome(category) && !isSaving(category)

const sum = (ops: Operation[], keep: (op: Operation) => boolean) => ops.filter(keep).reduce((total, op) => total + op.amount, 0)

/**
 * Budget d'une période. « Prévu » additionne tout ce qui est attendu (réalisé ou non) ; « Réel » ne
 * retient que le réalisé. Solde avant épargne = revenus reçus − dépenses payées ; reste disponible =
 * solde − épargne nette (versements − retraits). Le reste peut être négatif.
 */
export function budget(operations: Operation[], from: string, to: string) {
  const ops = operations.filter((op) => op.date >= from && op.date <= to)
  const done = (op: Operation) => op.status === "Réalisé"
  const line = (keep: (op: Operation) => boolean) => ({ planned: sum(ops, keep), actual: sum(ops, (op) => keep(op) && done(op)) })
  const income = line((op) => isIncome(op.category))
  const expense = line((op) => isExpense(op.category))
  const savedIn = line((op) => op.category === SAVING_IN)
  const savedOut = line((op) => op.category === SAVING_OUT)
  const savings = { planned: savedIn.planned - savedOut.planned, actual: savedIn.actual - savedOut.actual }
  const balance = { planned: income.planned - expense.planned, actual: income.actual - expense.actual }
  const categories = [...new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES, ...ops.filter((op) => !isSaving(op.category)).map((op) => op.category)])]
  return {
    income,
    expense,
    balance,
    savings,
    available: { planned: balance.planned - savings.planned, actual: balance.actual - savings.actual },
    lines: categories.map((category) => ({ category, income: isIncome(category), ...line((op) => op.category === category) })),
  }
}

/** Une dépense dépasse son budget quand le réel excède le plafond fixé pour sa catégorie (en centimes). */
export const isOver = (line: { income: boolean; actual: number }, limit: number | null) => !line.income && limit !== null && line.actual > limit

/** Épargne nette réellement mise de côté depuis le début. */
export const savedTotal = (operations: Operation[]) =>
  sum(operations, (op) => op.category === SAVING_IN && op.status === "Réalisé") - sum(operations, (op) => op.category === SAVING_OUT && op.status === "Réalisé")

/**
 * Opérations récurrentes à reconduire pour un mois : une par récurrence née avant ce mois et qui n'y
 * a pas encore d'opération, au même jour (ramené à la fin du mois s'il n'existe pas), en « Prévu ».
 */
export function missingRecurring(operations: Item<Operation>[], month: string): Operation[] {
  const seriesOf = (op: Item<Operation>) => op.data.series ?? op.id
  const present = new Set(operations.filter((op) => monthOf(op.data.date) === month).map(seriesOf))
  const latest = new Map<string, Item<Operation>>()
  for (const op of operations) {
    if (!op.data.recurring || monthOf(op.data.date) >= month) continue
    const known = latest.get(seriesOf(op))
    if (!known || known.data.date < op.data.date) latest.set(seriesOf(op), op)
  }
  const days = monthDays(month)
  return [...latest.entries()]
    .filter(([series]) => !present.has(series))
    .map(([series, op]) => ({ ...op.data, series, status: "Prévu" as const, date: days[Math.min(Number(op.data.date.slice(8)), days.length) - 1]! }))
}

/** Dépenses payées et épargne nette par mois, en euros (tableau de bord). */
export function moneyByMonth(operations: Operation[]) {
  const spent: Record<string, number> = {}
  const saved: Record<string, number> = {}
  for (const op of operations) {
    if (op.status !== "Réalisé") continue
    const month = monthOf(op.date)
    if (isExpense(op.category)) spent[month] = (spent[month] ?? 0) + op.amount / 100
    else if (isSaving(op.category)) saved[month] = (saved[month] ?? 0) + (op.category === SAVING_IN ? op.amount : -op.amount) / 100
  }
  return { spent, saved }
}

export const ORDER_STATUSES = ["À préparer", "En cours", "Livrée", "Annulée"] as const
export type Order = { ref: string; service?: string | null; due?: string | null; status?: string | null; price?: number | null }

export const PAYMENT_TYPES = ["Acompte", "Solde", "Remboursement"] as const
export type Payment = {
  date: string
  /** Commande concernée (identifiant), ou vide pour un encaissement hors commande. */
  order?: string | null
  label?: string | null
  type: (typeof PAYMENT_TYPES)[number]
  amount: number
  /** Opération du budget personnel créée depuis cet encaissement : empêche un double comptage. */
  budget_op?: string | null
}

const signed = (p: Payment) => (p.type === "Remboursement" ? -p.amount : p.amount)

/** Chiffre d'affaires encaissé net : sommes reçues moins remboursements, sur la période. */
export const netRevenue = (payments: Payment[], from: string, to: string) =>
  payments.filter((p) => p.date >= from && p.date <= to).reduce((total, p) => total + signed(p), 0)

/** Montant encore dû sur une commande : prix − encaissé net ; rien n'est dû sur une commande annulée. */
export function amountDue(order: Item<Order>, payments: Payment[]) {
  if (order.data.status === "Annulée") return 0
  const received = payments.filter((p) => p.order === order.id).reduce((total, p) => total + signed(p), 0)
  return Math.max(0, (order.data.price ?? 0) - received)
}

export const POST_STATUSES = ["Idée", "Brouillon", "Prêt", "Programmé", "Publié"] as const
export type Post = { topic: string; platform?: string | null; date?: string | null; status?: string | null }

/** Publications datées, reportées dans le calendrier. */
export const postEvents = (posts: Item<Post>[]): Item<CalEvent>[] =>
  posts
    .filter((post) => post.data.date)
    .map((post) => ({
      ...post,
      id: `post:${post.id}`,
      kind: "event",
      data: { title: `Publication : ${post.data.topic}`, date: post.data.date!, category: "Contenu", place: post.data.platform ?? undefined },
    }))

export const PARTNERSHIP_STATUSES = ["Prospect", "Contact pris", "Accord", "Contenu livré", "Validé", "Payé"] as const
