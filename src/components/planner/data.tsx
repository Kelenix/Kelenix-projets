"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createContext, useCallback, useContext, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { toast } from "sonner"
import { today } from "@/lib/planner/dates"
import type { Data, Item, PlannerStore } from "@/lib/planner/store"
import { errorMessage } from "@/lib/queries"

const KEY = ["planner"] as const

export type SaveStatus = "saved" | "saving" | "error"

type PlannerData = {
  items: Item[]
  byKind: Map<string, Item[]>
  /** Ajoute un élément (ou le remplace, avec `id`) et renvoie son identifiant. */
  put: (kind: string, data: object, id?: string) => string
  /** Modifie quelques champs d'un élément. */
  patch: (id: string, partial: object) => void
  remove: (id: string) => void
  /** Modifie la fiche unique d'une période (`kind` + `key`), créée à la première saisie. */
  setDoc: (kind: string, key: string, partial: object) => void
  /** Remplace tout l'agenda (restauration d'une sauvegarde). */
  replaceAll: (items: Item[]) => Promise<void>
  status: SaveStatus
}

const Context = createContext<PlannerData | null>(null)

export function usePlanner() {
  const ctx = useContext(Context)
  if (!ctx) throw new Error("usePlanner doit être utilisé dans l'agenda")
  return ctx
}

/** Éléments d'un type, dans l'ordre de création. */
export function useItems<T>(kind: string) {
  return (usePlanner().byKind.get(kind) ?? EMPTY) as Item<T>[]
}
const EMPTY: Item[] = []

/**
 * Fiche unique d'une période (« ma semaine du 4 janvier », « mon journal du 12 ») : ses champs, et
 * de quoi les modifier. La fiche est créée à la première saisie.
 */
export function useDoc<T extends object>(kind: string, key: string) {
  const { byKind, setDoc } = usePlanner()
  const doc = byKind.get(kind)?.find((i) => i.data.key === key)
  const set = useCallback((partial: Partial<T>) => setDoc(kind, key, partial), [kind, key, setDoc])
  return [(doc?.data ?? {}) as Partial<T>, set] as const
}

const subscribeMinute = (onChange: () => void) => {
  const id = setInterval(onChange, 30_000)
  return () => clearInterval(id)
}
/** Jour courant (Europe/Rome), mis à jour au passage de minuit. */
export const useToday = () => useSyncExternalStore(subscribeMinute, today, today)

/**
 * Données de l'agenda : chargées une fois, partagées par toutes les rubriques, et enregistrées après
 * chaque modification. L'affichage est immédiat ; l'état de l'enregistrement est indiqué en continu.
 */
export function PlannerDataProvider({ store, children }: { store: PlannerStore; children: (state: "loading" | "error" | "ready", retry: () => void) => ReactNode }) {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: KEY, queryFn: () => store.load(), staleTime: 60_000 })
  const [status, setStatus] = useState<SaveStatus>("saved")
  // Enregistrements en file par élément : deux modifications rapprochées arrivent toujours dans l'ordre.
  const chains = useRef(new Map<string, Promise<void>>())
  const pending = useRef(0)
  const failed = useRef(false)

  const current = useCallback(() => queryClient.getQueryData<Item[]>(KEY) ?? [], [queryClient])
  const write = useCallback(
    (update: (items: Item[]) => Item[]) => {
      void queryClient.cancelQueries({ queryKey: KEY })
      queryClient.setQueryData<Item[]>(KEY, (old) => update(old ?? []))
    },
    [queryClient]
  )

  const sync = useCallback(
    (id: string) => {
      pending.current++
      setStatus("saving")
      const run = async () => {
        // L'état le plus récent est envoyé : des modifications en rafale se résument à la dernière.
        const item = current().find((i) => i.id === id)
        await (item ? store.save(item) : store.remove([id]))
      }
      const next = (chains.current.get(id) ?? Promise.resolve())
        .then(run)
        .catch((error) => {
          failed.current = true
          toast.error(`Enregistrement impossible : ${errorMessage(error)}`)
        })
        .finally(() => {
          if (--pending.current > 0) return
          chains.current.clear()
          setStatus(failed.current ? "error" : "saved")
          // Après un échec, l'agenda est relu : l'écran montre ce qui est réellement enregistré.
          if (failed.current) void queryClient.invalidateQueries({ queryKey: KEY })
          failed.current = false
        })
      chains.current.set(id, next)
    },
    [current, store, queryClient]
  )

  const put = useCallback(
    (kind: string, data: object, id: string = crypto.randomUUID()) => {
      write((items) => {
        const existing = items.find((i) => i.id === id)
        const item: Item = { id, kind, data: data as Data, created_at: existing?.created_at ?? new Date().toISOString() }
        return existing ? items.map((i) => (i.id === id ? item : i)) : [...items, item]
      })
      sync(id)
      return id
    },
    [write, sync]
  )
  const patch = useCallback(
    (id: string, partial: object) => {
      write((items) => items.map((i) => (i.id === id ? { ...i, data: { ...i.data, ...partial } } : i)))
      sync(id)
    },
    [write, sync]
  )
  const remove = useCallback(
    (id: string) => {
      write((items) => items.filter((i) => i.id !== id))
      sync(id)
    },
    [write, sync]
  )
  const setDoc = useCallback(
    (kind: string, key: string, partial: object) => {
      // L'agenda est lu au moment de l'écriture : deux saisies rapprochées ne créent pas deux fiches.
      const doc = current().find((i) => i.kind === kind && i.data.key === key)
      if (doc) patch(doc.id, partial)
      else put(kind, { key, ...partial })
    },
    [current, put, patch]
  )
  const replaceAll = useCallback(
    async (items: Item[]) => {
      const before = current()
      setStatus("saving")
      try {
        const kept = new Set(items.map((i) => i.id))
        for (const item of items) await store.save(item)
        const stale = before.filter((i) => !kept.has(i.id)).map((i) => i.id)
        if (stale.length) await store.remove(stale)
        setStatus("saved")
      } catch (error) {
        setStatus("error")
        throw error
      } finally {
        await queryClient.invalidateQueries({ queryKey: KEY })
      }
    },
    [current, store, queryClient]
  )

  const items = query.data
  const value = useMemo(() => {
    const byKind = new Map<string, Item[]>()
    for (const item of items ?? []) {
      const list = byKind.get(item.kind)
      if (list) list.push(item)
      else byKind.set(item.kind, [item])
    }
    return { items: items ?? [], byKind, put, patch, remove, setDoc, replaceAll, status }
  }, [items, put, patch, remove, setDoc, replaceAll, status])

  return <Context.Provider value={value}>{children(query.isError ? "error" : query.isPending ? "loading" : "ready", () => void query.refetch())}</Context.Provider>
}
