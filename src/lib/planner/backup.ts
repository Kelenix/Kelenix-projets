import type { Item } from "./store"

/** Sauvegarde complète de l'agenda : un fichier JSON lisible, restaurable sur un autre appareil. */
export type Backup = { app: "life-planner"; version: 1; exported_at: string; items: Item[] }

const MAX_ITEMS = 20_000
const MAX_DATA_BYTES = 20_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const KIND = /^[a-z][a-z0-9_]{0,39}$/

export const exportBackup = (items: Item[], exportedAt: string): string =>
  JSON.stringify({ app: "life-planner", version: 1, exported_at: exportedAt, items } satisfies Backup, null, 2)

/** Nom des rubriques dans l'aperçu d'une sauvegarde. */
export const KIND_LABELS: Record<string, string> = {
  task: "Tâches",
  habit: "Habitudes",
  event: "Rendez-vous",
  day: "Notes du jour",
  week: "Fiches de la semaine",
  month: "Fiches du mois",
  year: "Étapes de l'année",
  goal: "Objectifs",
  obstacle: "Plans de rechange",
  review: "Bilans de la semaine",
  exam: "Examens",
  admin_step: "Démarches",
  session: "Séances de révision",
  card: "Questions d'entraînement",
  mistake: "Erreurs à revoir",
  skill: "Compétences",
  ds_project: "Projets de portfolio",
  application: "Candidatures",
  certification: "Formations",
  operation: "Opérations du budget",
  budget: "Plafonds du budget",
  order: "Commandes",
  payment: "Encaissements",
  post: "Publications",
  partnership: "Partenariats",
  message: "Messages et relances",
  ingredient: "Ingrédients",
  meals: "Menus de la semaine",
  prayer: "Sujets de prière",
  spirit: "Vie spirituelle",
  personal: "Vie personnelle",
  journal: "Pages du journal",
}

export type ParsedBackup = { ok: true; items: Item[]; exportedAt: string; summary: { label: string; count: number }[] } | { ok: false; error: string }

/**
 * Lit un fichier de sauvegarde sans rien modifier. Tout élément mal formé fait refuser le fichier
 * entier : une restauration partielle laisserait l'agenda dans un état incohérent. Un identifiant
 * répété n'est gardé qu'une fois (le dernier), pour ne jamais créer de doublon.
 */
export function parseBackup(text: string): ParsedBackup {
  const invalid = (error: string): ParsedBackup => ({ ok: false, error })
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return invalid("Ce fichier n'est pas un fichier JSON lisible.")
  }
  const backup = raw as Partial<Backup> | null
  if (!backup || typeof backup !== "object" || backup.app !== "life-planner" || !Array.isArray(backup.items)) return invalid("Ce fichier n'est pas une sauvegarde de l'agenda.")
  if (backup.version !== 1) return invalid("Cette sauvegarde vient d'une version que l'agenda ne sait pas lire.")
  if (backup.items.length > MAX_ITEMS) return invalid("Cette sauvegarde contient trop d'éléments.")
  const byId = new Map<string, Item>()
  for (const item of backup.items as unknown[]) {
    const { id, kind, data, created_at } = (item ?? {}) as Partial<Item>
    const valid =
      typeof id === "string" && UUID.test(id) && typeof kind === "string" && KIND.test(kind) && !!data && typeof data === "object" && !Array.isArray(data) && new TextEncoder().encode(JSON.stringify(data)).length <= MAX_DATA_BYTES
    if (!valid) return invalid("Un élément de cette sauvegarde est illisible : rien n'a été modifié.")
    byId.set(id.toLowerCase(), { id: id.toLowerCase(), kind, data, created_at: typeof created_at === "string" ? created_at : new Date(0).toISOString() })
  }
  const items = [...byId.values()]
  const counts = new Map<string, number>()
  for (const item of items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1)
  const summary = [...counts.entries()].map(([kind, count]) => ({ label: KIND_LABELS[kind] ?? kind, count })).sort((a, b) => a.label.localeCompare(b.label, "fr"))
  return { ok: true, items, exportedAt: typeof backup.exported_at === "string" ? backup.exported_at : "", summary }
}
