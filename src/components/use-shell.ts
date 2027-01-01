"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { getSupabase } from "@/lib/supabase/client"

/** Préférence locale (par navigateur) : menu latéral réduit aux icônes. */
export function useCollapsed(key: string) {
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    try {
      // Lu après le montage : le rendu serveur ne connaît pas le stockage du navigateur.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(localStorage.getItem(key) === "1")
    } catch {}
  }, [key])
  const toggle = () =>
    setCollapsed((value) => {
      try {
        localStorage.setItem(key, value ? "0" : "1")
      } catch {}
      return !value
    })
  return [collapsed, toggle] as const
}

/** Déconnexion : ferme la session, vide les données en mémoire et revient à la page de connexion. */
export function useSignOut() {
  const queryClient = useQueryClient()
  const router = useRouter()
  return async () => {
    await getSupabase().auth.signOut()
    queryClient.clear()
    router.replace("/login")
    router.refresh()
  }
}
