import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Dashboard } from "@/components/dashboard/dashboard"
import { Planner } from "@/components/planner/planner"
import { getViewer } from "@/lib/supabase/server"

/** L'onglet d'un compte « Espace personnel » ne porte pas le nom de Kelenix. */
export async function generateMetadata(): Promise<Metadata> {
  return (await getViewer())?.role === "personal" ? { title: "Life Planner" } : {}
}

export default async function DashboardPage() {
  const viewer = await getViewer()
  if (!viewer) redirect("/login")
  // Un compte « Espace personnel » n'a que son agenda : rien de Kelenix ne lui est servi (ADR-037).
  if (viewer.role === "personal") return <Planner viewer={viewer} />
  // Lu à l'exécution : une même image Docker sert la préproduction et la production.
  const studioUrl = viewer.role === "owner" && /^https?:\/\//.test(process.env.STUDIO_URL ?? "") ? process.env.STUDIO_URL : undefined
  return <Dashboard viewer={viewer} studioUrl={studioUrl} />
}
