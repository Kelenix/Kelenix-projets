"use client"

import { useQueryClient } from "@tanstack/react-query"
import { BookOpenCheck, BriefcaseBusiness, CalendarDays, CalendarRange, ChartNoAxesColumn, Check, ClipboardCheck, CloudOff, Flower2, FolderGit2, GraduationCap, ListChecks, Megaphone, MessagesSquare, PackageCheck, Loader2, LogOut, Menu, Settings as SettingsIcon, Sparkles, SunMedium, Target, Wallet, type LucideIcon } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import type { Profile } from "@/lib/domain"
import { getSupabase } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import { BudgetPage } from "./budget"
import { ActivityPage, ContentPage, MessagesPage } from "./business"
import { CalendarPage } from "./calendar"
import { CareerPage, DataSciencePage } from "./career"
import { DashboardPage } from "./dashboard"
import { usePlanner } from "./data"
import { GoalsPage } from "./goals"
import { HabitsPage } from "./habits"
import { ReviewPage } from "./review"
import { plannerTitle, useSettings } from "./settings"
import { SettingsPage } from "./settings-page"
import { TasksPage } from "./tasks"
import { RevisionsPage, UniversityPage } from "./studies"
import { TodayPage } from "./today"
import { WeekPage } from "./week"

const NAV = [
  {
    group: "Au quotidien",
    pages: [
      { id: "aujourdhui", label: "Aujourd'hui", icon: SunMedium },
      { id: "taches", label: "Tâches", icon: ListChecks },
      { id: "semaine", label: "Ma semaine", icon: CalendarRange },
      { id: "calendrier", label: "Calendrier", icon: CalendarDays },
      { id: "messages", label: "Messages et relances", icon: MessagesSquare },
    ],
  },
  {
    group: "Mon année",
    pages: [
      { id: "objectifs", label: "Objectifs", icon: Target },
      { id: "tableau-de-bord", label: "Tableau de bord", icon: ChartNoAxesColumn },
    ],
  },
  {
    group: "Mes études et ma carrière",
    pages: [
      { id: "universite", label: "Université et examens", icon: GraduationCap },
      { id: "revisions", label: "Révisions", icon: BookOpenCheck },
      { id: "data-science", label: "Data science et portfolio", icon: FolderGit2 },
      { id: "carriere", label: "Carrière et candidatures", icon: BriefcaseBusiness },
    ],
  },
  { group: "Mes finances", pages: [{ id: "budget", label: "Budget et épargne", icon: Wallet }] },
  {
    group: "Mon activité",
    pages: [
      { id: "clients", label: "Clients et commandes", icon: PackageCheck },
      { id: "contenu", label: "Contenu et partenariats", icon: Megaphone },
    ],
  },
  { group: "Mon équilibre", pages: [{ id: "habitudes", label: "Habitudes", icon: Sparkles }] },
  { group: "Mes bilans", pages: [{ id: "bilan", label: "Bilan de la semaine", icon: ClipboardCheck }] },
  { group: "Mon agenda", pages: [{ id: "reglages", label: "Réglages", icon: SettingsIcon }] },
] as const satisfies readonly { group: string; pages: readonly { id: string; label: string; icon: LucideIcon }[] }[]

type PageId = (typeof NAV)[number]["pages"][number]["id"]
const PAGES = NAV.flatMap((g) => g.pages.map((p) => p.id as PageId))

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

function PlannerMenu({ page, go, title, onSignOut }: { page: PageId; go: (page: PageId) => void; title: string; onSignOut: () => void }) {
  return (
    <div className="flex h-full flex-col gap-5 p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-pl-rose to-pl-lilas text-white shadow-sm">
          <Flower2 className="size-5" />
        </span>
        <p className="font-display text-lg leading-tight font-semibold text-pl-prune">{title}</p>
      </div>
      <nav aria-label="Rubriques" className="flex-1 space-y-4 overflow-y-auto">
        {NAV.map(({ group, pages }) => (
          <div key={group}>
            <p className="mb-1 px-3 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase">{group}</p>
            <ul className="space-y-0.5">
              {pages.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={page === id ? "page" : undefined}
                    onClick={() => go(id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium outline-none transition-all focus-visible:ring-3 focus-visible:ring-ring/50",
                      page === id ? "bg-pl-rose-soft text-pl-prune shadow-xs" : "text-foreground/80 hover:translate-x-0.5 hover:bg-muted"
                    )}
                  >
                    <Icon aria-hidden className={cn("size-4", page === id ? "text-pl-prune" : "text-muted-foreground")} /> {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-3 border-t pt-3">
        <SaveStatus />
        <Button variant="ghost" className="w-full justify-start" onClick={onSignOut}>
          <LogOut /> Se déconnecter
        </Button>
      </div>
    </div>
  )
}

/** Cadre de l'agenda : menu fixe à gauche sur ordinateur, repliable sur téléphone ; la page occupe toute la largeur. */
export function Shell({ viewer }: { viewer: Profile }) {
  const params = useSearchParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [settings] = useSettings(viewer)
  const [menuOpen, setMenuOpen] = useState(false)
  const page = PAGES.find((p) => p === params.get("p")) ?? "aujourdhui"
  const title = plannerTitle(settings)

  useEffect(() => {
    // L'agenda est toujours clair, même si le thème sombre a été choisi sur cet appareil.
    document.documentElement.classList.remove("dark")
  }, [])

  function go(next: PageId) {
    setMenuOpen(false)
    window.history.pushState(null, "", next === "aujourdhui" ? window.location.pathname : `?p=${next}`)
    window.scrollTo({ top: 0 })
  }

  async function signOut() {
    await getSupabase().auth.signOut()
    queryClient.clear()
    router.replace("/login")
    router.refresh()
  }

  const menu = <PlannerMenu page={page} go={go} title={title} onSignOut={signOut} />
  return (
    <div className="lg:pl-64 xl:pl-72">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r bg-card/80 backdrop-blur lg:block xl:w-72">{menu}</aside>
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-card/90 px-4 py-2.5 backdrop-blur lg:hidden">
        <p className="truncate font-display text-base font-semibold text-pl-prune">{title}</p>
        <div className="flex items-center gap-3">
          <SaveStatus />
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon-lg" aria-label="Ouvrir le menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetHeader className="sr-only">
                <SheetTitle>Menu</SheetTitle>
                <SheetDescription>Rubriques de l&apos;agenda</SheetDescription>
              </SheetHeader>
              {menu}
            </SheetContent>
          </Sheet>
        </div>
      </header>
      <main key={page} className="p-4 sm:p-6 xl:p-8">
        {page === "aujourdhui" ? (
          <TodayPage name={settings.name} go={go} />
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
