import type { Json } from "@/lib/database.types"
import { fetchAll } from "@/lib/queries"
import { getSupabase } from "@/lib/supabase/client"

/** Champs d'un élément de l'agenda : chaque rubrique décrit les siens. */
export type Data = Record<string, unknown>

/** Un élément de l'agenda (tâche, habitude, rendez-vous, fiche…) : `kind` dit ce que c'est. */
export type Item<T = Data> = { id: string; kind: string; data: T; created_at: string }

/** Où l'agenda est enregistré. */
export interface PlannerStore {
  load(): Promise<Item[]>
  save(item: Item): Promise<void>
  remove(ids: string[]): Promise<void>
}

/** Enregistrement en ligne (Supabase) : la RLS ne renvoie et n'accepte que les éléments de la personne connectée. */
export const supabaseStore: PlannerStore = {
  load: async () =>
    (await fetchAll((from, to) =>
      getSupabase().from("planner_items").select("id, kind, data, created_at").order("created_at").order("id").range(from, to)
    )) as Item[],
  save: async ({ id, kind, data }) => {
    const { error } = await getSupabase().from("planner_items").upsert({ id, kind, data: data as Json })
    if (error) throw error
  },
  remove: async (ids) => {
    const { error } = await getSupabase().from("planner_items").delete().in("id", ids)
    if (error) throw error
  },
}

/** Enregistrement en mémoire (tests et aperçu local) : rien n'est conservé. */
export function memoryStore(initial: Item[] = []): PlannerStore {
  let items = [...initial]
  return {
    load: async () => items,
    save: async (item) => {
      items = [...items.filter((i) => i.id !== item.id), item]
    },
    remove: async (ids) => {
      items = items.filter((i) => !ids.includes(i.id))
    },
  }
}
