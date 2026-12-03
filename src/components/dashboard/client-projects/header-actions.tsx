"use client"

import { CircleAlert, CloudCheck, ExternalLink, FilePlus, FileUp, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useSyncState } from "@/lib/client-project-queries"
import { cn } from "@/lib/utils"
import { useDashboard } from "../state"

/** Actions de l'en-tête de la section Projets clients (chaque action n'existe qu'ici). */
export function ProjectsHeaderActions() {
  const { isOwner, openDialog, studioUrl } = useDashboard()
  return (
    <>
      <SyncStatus />
      {studioUrl && (
        <Button variant="ghost" asChild>
          <a href={studioUrl} target="_blank" rel="noopener noreferrer" aria-label="Studio de contenus (nouvel onglet)">
            <ExternalLink aria-hidden />
            <span className="hidden xl:inline">Studio de contenus</span>
          </a>
        </Button>
      )}
      {isOwner && (
        <>
          <Button variant="outline" onClick={() => openDialog({ type: "project" })} aria-label="Projet vide">
            <FilePlus aria-hidden />
            <span className="hidden lg:inline">Projet vide</span>
          </Button>
          <Button onClick={() => openDialog({ type: "import" })} aria-label="Importer un cahier des charges">
            <FileUp aria-hidden />
            <span className="hidden lg:inline">Importer un cahier des charges</span>
          </Button>
        </>
      )}
    </>
  )
}

const SYNC = {
  saving: { icon: Loader2, label: "Enregistrement…", className: "text-muted-foreground [&_svg]:animate-spin" },
  error: { icon: CircleAlert, label: "Échec de l'enregistrement", className: "text-destructive" },
  synced: { icon: CloudCheck, label: "Synchronisé", className: "text-muted-foreground" },
}

/** Toute modification est enregistrée aussitôt ; l'indicateur le confirme. */
function SyncStatus() {
  const { icon: Icon, label, className } = SYNC[useSyncState()]
  return (
    <span role="status" className={cn("inline-flex shrink-0 items-center gap-1.5 text-xs", className)}>
      <Icon className="size-4" aria-hidden />
      <span className="sr-only xl:not-sr-only">{label}</span>
    </span>
  )
}
