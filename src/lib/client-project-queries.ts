"use client"

// Projets clients : phases (visibles des membres), argent du client et notes internes
// (administrateurs seulement, garanti par la RLS), import d'un découpage, suppression d'un projet.
import { useMutation, useMutationState, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { toast } from "sonner"
import type { Json, TablesInsert, TablesUpdate } from "@/lib/database.types"
import type { Billing, Installment, Payment, Phase } from "@/lib/client-projects"
import { errorMessage, keys } from "@/lib/queries"
import type { Plan } from "@/lib/schemas"
import { getSupabase } from "@/lib/supabase/client"

export const clientKeys = {
  phases: ["phases"] as const,
  money: ["client-money"] as const,
}

async function rows<T>(query: PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

async function run(query: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await query
  if (error) throw error
}

export function usePhases() {
  return useQuery({
    queryKey: clientKeys.phases,
    queryFn: async (): Promise<Phase[]> =>
      rows(getSupabase().from("project_phases").select("id, project_id, name, position, created_at").order("position").order("created_at")),
  })
}

export type ClientMoney = { billing: Map<string, Billing>; installments: Installment[]; payments: Payment[] }

/** Devise, budget, notes, échéances et paiements de tous les projets (administrateurs). */
export function useClientMoney(enabled: boolean) {
  return useQuery({
    queryKey: clientKeys.money,
    enabled,
    queryFn: async (): Promise<ClientMoney> => {
      const db = getSupabase()
      const [billing, installments, payments] = await Promise.all([
        rows(db.from("project_billing").select("project_id, currency, budget_cents, notes")),
        rows(db.from("project_installments").select("id, project_id, label, due_date, amount_cents, position").order("due_date").order("position")),
        rows(
          db
            .from("project_payments")
            .select("id, project_id, installment_id, amount_cents, paid_on, method, note, created_at")
            .order("paid_on", { ascending: false })
            .order("created_at", { ascending: false })
        ),
      ])
      return { billing: new Map(billing.map((b) => [b.project_id, b])), installments, payments }
    },
  })
}

/** Mutation qui recharge les données concernées et signale les erreurs ; le succès est annoncé par l'appelant. */
function useWrite<TVars, TResult = void>(fn: (vars: TVars) => Promise<TResult>, invalidate: QueryKey[]) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => invalidate.forEach((queryKey) => queryClient.invalidateQueries({ queryKey })),
    onError: (error) => toast.error(errorMessage(error)),
  })
}

// ─── Argent du client ───────────────────────────────────────────────────────
export function useSaveBilling() {
  return useWrite(
    ({ projectId, values }: { projectId: string; values: TablesUpdate<"project_billing"> }) =>
      run(getSupabase().from("project_billing").update(values).eq("project_id", projectId)),
    [clientKeys.money]
  )
}

/** Remplace l'échéancier du projet (les paiements déjà reçus restent, sans échéance liée). */
export function useReplaceSchedule() {
  return useWrite(async ({ projectId, items }: { projectId: string; items: Omit<TablesInsert<"project_installments">, "project_id">[] }) => {
    const table = getSupabase().from("project_installments")
    await run(table.delete().eq("project_id", projectId))
    await run(table.insert(items.map((i) => ({ ...i, project_id: projectId }))))
  }, [clientKeys.money])
}

export function useDeleteInstallment() {
  return useWrite((id: string) => run(getSupabase().from("project_installments").delete().eq("id", id)), [clientKeys.money])
}

export function useSavePayment() {
  return useWrite(({ id, values }: { id?: string; values: TablesInsert<"project_payments"> }) => {
    const table = getSupabase().from("project_payments")
    return run(id ? table.update(values).eq("id", id) : table.insert(values))
  }, [clientKeys.money])
}

export function useDeletePayment() {
  return useWrite((id: string) => run(getSupabase().from("project_payments").delete().eq("id", id)), [clientKeys.money])
}

// ─── Phases ─────────────────────────────────────────────────────────────────
export function useSavePhase() {
  return useWrite(({ id, values }: { id?: string; values: TablesInsert<"project_phases"> }) => {
    const table = getSupabase().from("project_phases")
    return run(id ? table.update({ name: values.name }).eq("id", id) : table.insert(values))
  }, [clientKeys.phases])
}

/** Supprime la phase et ses tâches. */
export function useDeletePhase() {
  return useWrite((id: string) => run(getSupabase().from("project_phases").delete().eq("id", id)), [clientKeys.phases, keys.tasks])
}

// ─── Projet ─────────────────────────────────────────────────────────────────
/** Suppression définitive : tâches, heures, phases, échéances et paiements compris. */
export function useDeleteProject() {
  return useWrite((id: string) => run(getSupabase().from("projects").delete().eq("id", id)), [
    keys.projects,
    keys.tasks,
    clientKeys.phases,
    clientKeys.money,
  ])
}

/** Crée le projet à partir d'un découpage, ou remplace les phases et tâches d'un projet existant. */
export function useApplyPlan() {
  return useWrite(
    async ({ projectId, plan }: { projectId: string | null; plan: Plan }) => {
      const { data, error } = await getSupabase().rpc("apply_project_plan", {
        // La fonction accepte null pour créer le projet (type généré trop strict).
        p_project_id: projectId as string,
        p_plan: plan as unknown as Json,
      })
      if (error) throw error
      return data
    },
    [keys.projects, keys.tasks, keys.clients, clientKeys.phases, clientKeys.money]
  )
}

// ─── Indicateur de synchronisation ──────────────────────────────────────────
export type SyncState = "saving" | "error" | "synced"

/** « Enregistrement… » tant qu'une écriture est en cours, « Échec » si la dernière a échoué. */
export function useSyncState(): SyncState {
  const statuses = useMutationState({ select: (m) => m.state.status })
  if (statuses.includes("pending")) return "saving"
  return statuses.at(-1) === "error" ? "error" : "synced"
}
