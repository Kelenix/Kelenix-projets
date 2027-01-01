import type { Item } from "./store"

export const UNITS = ["pièce", "g", "kg", "ml", "l", "paquet"] as const
export const AISLES = ["Fruits et légumes", "Frais", "Boulangerie", "Épicerie", "Surgelés", "Boissons", "Hygiène et maison", "Autre"] as const

/** Ingrédient d'un repas de la semaine ; `stock` est ce que j'ai déjà. */
export type Ingredient = { week: string; name: string; qty?: number | null; unit?: string | null; aisle?: string | null; stock?: number | null; cost?: number | null; bought?: boolean }

export type ShoppingRow = { key: string; name: string; unit: string; qty: number; aisle: string; cost: number; bought: boolean; ids: string[] }

/**
 * Liste de courses : les ingrédients de même nom et de même unité sont regroupés, le stock est
 * déduit, et seul ce qui manque est gardé, trié par rayon. Une ligne est achetée quand tous ses
 * ingrédients le sont.
 */
export function shoppingList(ingredients: Item<Ingredient>[]): ShoppingRow[] {
  const rows = new Map<string, ShoppingRow & { stock: number }>()
  for (const { id, data } of ingredients) {
    const name = data.name.trim()
    const unit = data.unit ?? "pièce"
    const key = `${name.toLocaleLowerCase("fr")}|${unit}`
    const row = rows.get(key) ?? { key, name, unit, qty: 0, stock: 0, aisle: data.aisle ?? "Autre", cost: 0, bought: true, ids: [] }
    row.qty += Number(data.qty) || 1
    row.stock += Number(data.stock) || 0
    row.cost += Number(data.cost) || 0
    row.bought = row.bought && !!data.bought
    row.ids.push(id)
    rows.set(key, row)
  }
  const rank = (aisle: string) => {
    const index = (AISLES as readonly string[]).indexOf(aisle)
    return index < 0 ? AISLES.length : index
  }
  return [...rows.values()]
    .map(({ stock, ...row }) => ({ ...row, qty: Math.round((row.qty - stock) * 100) / 100 }))
    .filter((row) => row.qty > 0)
    .sort((a, b) => rank(a.aisle) - rank(b.aisle) || a.name.localeCompare(b.name, "fr"))
}

/** Coût des lignes déjà achetées, en centimes. */
export const shoppingSpent = (rows: ShoppingRow[]) => rows.filter((r) => r.bought).reduce((total, r) => total + r.cost, 0)

export const MOODS = ["Rayonnante", "Sereine", "Neutre", "Fatiguée", "Triste", "Anxieuse"] as const

/** Pages du journal contenant un mot-clé (ou une date jj/mm/aaaa), de la plus récente à la plus ancienne. */
export function searchJournal<T extends Record<string, unknown>>(pages: Item<T>[], query: string, formatDate: (day: string) => string) {
  const q = query.trim().toLocaleLowerCase("fr")
  if (!q) return []
  return pages
    .filter((page) => {
      const day = String(page.data.key ?? "")
      return formatDate(day).includes(q) || Object.entries(page.data).some(([key, value]) => key !== "key" && typeof value === "string" && value.toLocaleLowerCase("fr").includes(q))
    })
    .sort((a, b) => String(b.data.key).localeCompare(String(a.data.key)))
}

/**
 * Menu personnalisé : rubriques masquées retirées, et ordre choisi appliqué à l'intérieur de chaque
 * groupe. Une rubrique absente de l'ordre enregistré (nouvelle) garde sa place d'origine, à la suite.
 */
export function arrangeNav<P extends { id: string }, G extends { pages: readonly P[] }>(nav: readonly G[], hidden: readonly string[] = [], order: readonly string[] = []) {
  const rank = (id: string) => {
    const index = order.indexOf(id)
    return index < 0 ? Number.MAX_SAFE_INTEGER : index
  }
  return nav
    .map((group) => ({ ...group, pages: [...group.pages].sort((a, b) => rank(a.id) - rank(b.id)).filter((page) => !hidden.includes(page.id)) }))
    .filter((group) => group.pages.length > 0)
}

/** Déplace une rubrique d'un cran parmi celles de son groupe ; renvoie le nouvel ordre complet. */
export function moveInNav<P extends { id: string }>(nav: readonly { pages: readonly P[] }[], order: readonly string[], id: string, step: 1 | -1) {
  const groups = arrangeNav(nav, [], order).map((group) => group.pages.map((page) => page.id))
  const group = groups.find((ids) => ids.includes(id))
  if (!group) return [...order]
  const from = group.indexOf(id)
  const to = from + step
  if (to < 0 || to >= group.length) return groups.flat()
  ;[group[from], group[to]] = [group[to]!, group[from]!]
  return groups.flat()
}
