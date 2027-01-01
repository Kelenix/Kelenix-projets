"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type { z } from "zod"
import { PROJECTS_YEAR, type PersonalProject, type personalProjectSchema } from "@/lib/personal-projects"
import { errorMessage } from "@/lib/queries"
import { getSupabase } from "@/lib/supabase/client"

const KEY = ["personal-projects", PROJECTS_YEAR] as const
const table = () => getSupabase().from("personal_projects")

const check = ({ error }: { error: unknown }) => {
  if (error) throw error
}

/** Projets de l'année de l'utilisateur connecté (la RLS ne renvoie que les siens), dans l'ordre de création. */
export function usePersonalProjects() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<PersonalProject[]> => {
      const { data, error } = await table()
        .select("id, title, duration_value, duration_unit, note, done_at")
        .eq("year", PROJECTS_YEAR)
        .order("created_at")
      if (error) throw error
      return data
    },
  })
}

function useProjectMutation<TVars>(fn: (vars: TVars) => Promise<unknown>, success: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEY })
      toast.success(success)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
}

/** Ajout ou modification (avec `id`) d'un projet. */
export function useSavePersonalProject() {
  return useProjectMutation(
    async ({ id, values }: { id?: string; values: z.output<typeof personalProjectSchema> }) =>
      check(await (id ? table().update(values).eq("id", id) : table().insert({ ...values, year: PROJECTS_YEAR }))),
    "Projet enregistré."
  )
}

export function useDeletePersonalProject() {
  return useProjectMutation(async (id: string) => check(await table().delete().eq("id", id)), "Projet supprimé.")
}

/** Projet réalisé ou non : la case répond aussitôt, rétablie si l'enregistrement échoue. */
export function useSetPersonalProjectDone() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, done_at }: { id: string; done_at: string | null }) => check(await table().update({ done_at }).eq("id", id)),
    onMutate: async ({ id, done_at }) => {
      await queryClient.cancelQueries({ queryKey: KEY })
      const previous = queryClient.getQueryData<PersonalProject[]>(KEY)
      queryClient.setQueryData<PersonalProject[]>(KEY, (old) => old?.map((p) => (p.id === id ? { ...p, done_at } : p)))
      return { previous }
    },
    onError: (error, _vars, context) => {
      queryClient.setQueryData(KEY, context?.previous)
      toast.error(errorMessage(error))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}
