"use client"

import { CalendarPage } from "@/components/planner/calendar"
import { PlannerDataProvider } from "@/components/planner/data"
import { RitualProvider } from "@/components/planner/ritual"
import { RevisionsPage } from "@/components/planner/studies"
import { TodayPage } from "@/components/planner/today"
import { Loading, TitleLevel } from "@/components/planner/ui"
import { Button } from "@/components/ui/button"
import { supabaseStore } from "@/lib/planner/store"
import { useDashboard } from "./state"

/**
 * « Aujourd'hui », « Calendrier » et « Mes révisions » dans l'espace Kelenix (ADR-038) : les écrans de l'agenda
 * personnel, avec les données privées de la personne connectée et les couleurs de Kelenix
 * (classe `kelenix-planner`). Seules ces rubriques existent ici : l'accueil n'affiche donc
 * pas ce qui renvoie aux autres (habitudes, relances, budget, journal).
 */
export function MyPlannerSection() {
  const { section, viewer, navigate } = useDashboard()
  const settings = { name: viewer.full_name.trim().split(/\s+/)[0] ?? "", year: new Date().getFullYear(), hidden: [], order: [], home_budget: false, home_private: true }
  return (
    <div className="kelenix-planner">
      <PlannerDataProvider store={supabaseStore}>
        {(state, retry) =>
          state === "loading" ? (
            <Loading label="Ouverture de votre agenda…" />
          ) : state === "error" ? (
            <div role="alert" className="flex min-h-[40dvh] flex-col items-center justify-center gap-3 p-6 text-center text-sm">
              <p>Votre agenda n&apos;a pas pu être chargé. Vérifiez votre connexion.</p>
              <Button onClick={retry}>Réessayer</Button>
            </div>
          ) : (
            <RitualProvider>
              {/* Le titre de la page est déjà dans la barre du haut. */}
              <TitleLevel value="h2">
                {section === "calendrier" ? <CalendarPage /> : section === "revisions" ? <RevisionsPage /> : <TodayPage settings={settings} pages={["calendrier"]} go={() => navigate({ section: "calendrier", projectId: null, taskId: null })} />}
              </TitleLevel>
            </RitualProvider>
          )
        }
      </PlannerDataProvider>
    </div>
  )
}
