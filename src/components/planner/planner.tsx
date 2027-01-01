"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Suspense, useState } from "react"
import { ConfirmProvider } from "@/components/confirm"
import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { Profile } from "@/lib/domain"
import { supabaseStore, type PlannerStore } from "@/lib/planner/store"
import { PlannerDataProvider } from "./data"
import { RitualProvider } from "./ritual"
import { Shell } from "./shell"
import { Loading } from "./ui"

/**
 * Agenda personnel (« Life Planner », ADR-037) : l'interface des comptes « Espace personnel ».
 * La classe `planner` active son thème sur toute la page.
 */
export function Planner({ viewer, store = supabaseStore }: { viewer: Profile; store?: PlannerStore }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }))
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ConfirmProvider>
          <div className="planner min-h-dvh">
            <PlannerDataProvider store={store}>
              {(state, retry) =>
                state === "loading" ? (
                  <Loading label="Ouverture de votre agenda…" />
                ) : state === "error" ? (
                  <div role="alert" className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 p-6 text-center text-sm">
                    <p>Votre agenda n&apos;a pas pu être chargé. Vérifiez votre connexion.</p>
                    <Button onClick={retry}>Réessayer</Button>
                  </div>
                ) : (
                  <RitualProvider>
                    <Suspense>
                      <Shell viewer={viewer} />
                    </Suspense>
                  </RitualProvider>
                )
              }
            </PlannerDataProvider>
          </div>
        </ConfirmProvider>
      </TooltipProvider>
    </QueryClientProvider>
  )
}
