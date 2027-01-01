"use client"

import { Check, CloudOff, Flower2, Loader2, LogOut, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react"
import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import type { Profile } from "@/lib/domain"
import { useCollapsed, useSignOut } from "@/components/use-shell"
import { cn } from "@/lib/utils"
import { arrangeNav } from "@/lib/planner/life"
import { BudgetPage } from "./budget"
import { ActivityPage, ContentPage, MessagesPage } from "./business"
import { CalendarPage } from "./calendar"
import { CareerPage, DataSciencePage } from "./career"
import { DashboardPage } from "./dashboard"
import { usePlanner } from "./data"
import { GoalsPage } from "./goals"
import { JournalPage, MealsPage, PersonalPage, SpiritPage } from "./life"
import { GROUPS, PAGES, type NavGroup, type PageId } from "./nav"
import { HabitsPage } from "./habits"
import { ReviewPage } from "./review"
import { plannerTitle, useSettings } from "./settings"
import { SettingsPage } from "./settings-page"
import { TasksPage } from "./tasks"
import { RevisionsPage, UniversityPage } from "./studies"
import { TodayPage } from "./today"
import { WeekPage } from "./week"


/** État de l'enregistrement, rappelé en continu. */
function SaveStatus() {
  const { status } = usePlanner()
  return (
    <p role="status" className={cn("flex items-center gap-1.5 text-xs font-medium", status === "error" ? "text-destructive" : "text-muted-foreground")}>
      {status === "saving" ? (
        <>
          <Loader2 aria-hidden className="size-3.5 animate-spin" /> Enregistrement…
        </>
      ) : status === "error" ? (
        <>
          <CloudOff aria-hidden className="size-3.5" /> Non enregistré
        </>
      ) : (
        <>
          <Check aria-hidden className="size-3.5 text-success" /> Enregistré
        </>
      )}
    </p>
  )
}

/** Menu des rubriques ; `onToggle` (ordinateur) ajoute le bouton qui le réduit aux icônes. */
function PlannerMenu({ nav, page, go, title, collapsed = false, onToggle }: { nav: NavGroup[]; page: PageId; go: (page: PageId) => void; title: string; collapsed?: boolean; onToggle?: () => void }) {
  return (
    <div className={cn("flex h-full flex-col gap-5 py-4", collapsed ? "px-2" : "px-4")}>
      <div className={cn("flex items-center gap-3", collapsed && "flex-col")}>
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-pl-rose to-pl-lilas text-white shadow-sm">
          <Flower2 className="size-5" />
        </span>
        {!collapsed && <p className="min-w-0 flex-1 font-display text-lg leading-tight font-semibold text-pl-prune">{title}</p>}
        {onToggle && (
          <Button variant="ghost" size="icon-sm" onClick={onToggle} aria-label={collapsed ? "Ouvrir le menu latéral" : "Réduire le menu latéral"} aria-expanded={!collapsed} title={collapsed ? "Ouvrir le menu" : "Réduire le menu"} className="shrink-0 text-muted-foreground">
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        )}
      </div>
      {/* Le menu défile à la molette ou au doigt, sans barre visible. */}
      <nav aria-label="Rubriques" className="flex-1 space-y-4 overflow-x-hidden overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {nav.map(({ group, pages }) => (
          <div key={group}>
            {collapsed ? <hr className="mx-2 mb-2" /> : <p className="mb-1 px-3 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase">{group}</p>}
            <ul className="space-y-0.5">
              {pages.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={page === id ? "page" : undefined}
                    onClick={() => go(id)}
                    aria-label={collapsed ? label : undefined}
                    title={collapsed ? label : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                      collapsed ? "justify-center px-0" : "px-3",
                      page === id ? "bg-pl-rose-soft text-pl-prune shadow-xs" : "text-foreground/80 hover:bg-muted"
                    )}
                  >
                    <Icon aria-hidden className={cn("size-4 shrink-0", page === id ? "text-pl-prune" : "text-muted-foreground")} /> {!collapsed && label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  )
}

/** Cadre de l'agenda : menu à gauche (réductible aux icônes sur ordinateur, en tiroir sur téléphone), enregistrement et déconnexion en haut à droite ; la page occupe toute la largeur. */
export function Shell({ viewer }: { viewer: Profile }) {
  const params = useSearchParams()
  const [settings] = useSettings(viewer)
  const [menuOpen, setMenuOpen] = useState(false)
  const [collapsed, toggle] = useCollapsed("planner:menu-collapsed")
  const signOut = useSignOut()
  const page = PAGES.find((p) => p === params.get("p")) ?? "aujourdhui"
  const title = plannerTitle(settings)
  // « Aujourd'hui » et « Réglages » restent toujours accessibles.
  const nav = arrangeNav(GROUPS, settings.hidden.filter((id) => id !== "aujourdhui" && id !== "reglages"), settings.order)

  useEffect(() => {
    // L'agenda est toujours clair, même si le thème sombre a été choisi sur cet appareil.
    document.documentElement.classList.remove("dark")
  }, [])

  function go(next: PageId) {
    setMenuOpen(false)
    window.history.pushState(null, "", next === "aujourdhui" ? window.location.pathname : `?p=${next}`)
    window.scrollTo({ top: 0 })
  }

  return (
    <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-16" : "lg:pl-64 xl:pl-72")}>
      <aside className={cn("fixed inset-y-0 left-0 z-40 hidden border-r bg-card/80 backdrop-blur transition-[width] duration-200 lg:block", collapsed ? "w-16" : "w-64 xl:w-72")}>
        <PlannerMenu nav={nav} page={page} go={go} title={title} collapsed={collapsed} onToggle={toggle} />
      </aside>
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-card/90 px-4 py-2 backdrop-blur sm:px-6 xl:px-8">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Ouvrir le menu" className="shrink-0 lg:hidden">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Menu</SheetTitle>
              <SheetDescription>Rubriques de l&apos;agenda</SheetDescription>
            </SheetHeader>
            <PlannerMenu nav={nav} page={page} go={go} title={title} />
          </SheetContent>
        </Sheet>
        {/* Sur ordinateur, le titre est déjà dans le menu tant qu'il est ouvert. */}
        <p className={cn("min-w-0 flex-1 truncate font-display text-base font-semibold text-pl-prune", !collapsed && "lg:invisible")}>{title}</p>
        <SaveStatus />
        <Button variant="ghost" onClick={signOut} aria-label="Se déconnecter" className="shrink-0">
          <LogOut /> <span className="hidden sm:inline">Se déconnecter</span>
        </Button>
      </header>
      <main key={page} className="p-4 sm:p-6 xl:p-8">
        {page === "aujourdhui" ? (
          <TodayPage settings={settings} go={go} />
        ) : page === "taches" ? (
          <TasksPage />
        ) : page === "semaine" ? (
          <WeekPage />
        ) : page === "calendrier" ? (
          <CalendarPage />
        ) : page === "objectifs" ? (
          <GoalsPage year={settings.year} />
        ) : page === "tableau-de-bord" ? (
          <DashboardPage year={settings.year} />
        ) : page === "universite" ? (
          <UniversityPage />
        ) : page === "revisions" ? (
          <RevisionsPage />
        ) : page === "data-science" ? (
          <DataSciencePage />
        ) : page === "carriere" ? (
          <CareerPage />
        ) : page === "budget" ? (
          <BudgetPage />
        ) : page === "clients" ? (
          <ActivityPage />
        ) : page === "contenu" ? (
          <ContentPage />
        ) : page === "messages" ? (
          <MessagesPage />
        ) : page === "repas" ? (
          <MealsPage />
        ) : page === "vie-spirituelle" ? (
          <SpiritPage />
        ) : page === "vie-personnelle" ? (
          <PersonalPage />
        ) : page === "journal" ? (
          <JournalPage />
        ) : page === "bilan" ? (
          <ReviewPage />
        ) : page === "habitudes" ? (
          <HabitsPage />
        ) : (
          <SettingsPage viewer={viewer} />
        )}
      </main>
    </div>
  )
}
