import { redirect } from "next/navigation"
import { Dashboard } from "@/components/dashboard/dashboard"
import { getViewer } from "@/lib/supabase/server"

export default async function DashboardPage() {
  const viewer = await getViewer()
  if (!viewer) redirect("/login")
  // Lu à l'exécution : une même image Docker sert la préproduction et la production.
  const studioUrl = viewer.role === "owner" && /^https?:\/\//.test(process.env.STUDIO_URL ?? "") ? process.env.STUDIO_URL : undefined
  return <Dashboard viewer={viewer} studioUrl={studioUrl} />
}
