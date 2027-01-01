import { BookHeart, BookOpenCheck, BriefcaseBusiness, CalendarDays, CalendarRange, ChartNoAxesColumn, ClipboardCheck, Feather, FolderGit2, GraduationCap, HeartHandshake, ListChecks, Megaphone, MessagesSquare, PackageCheck, Settings as SettingsIcon, Sparkles, SunMedium, Target, Utensils, Wallet, type LucideIcon } from "lucide-react"

/** Rubriques de l'agenda, par groupe, dans leur ordre d'origine. */
export const NAV = [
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
  {
    group: "Mon équilibre",
    pages: [
      { id: "habitudes", label: "Habitudes", icon: Sparkles },
      { id: "repas", label: "Repas et courses", icon: Utensils },
      { id: "vie-spirituelle", label: "Vie spirituelle", icon: Feather },
      { id: "vie-personnelle", label: "Vie personnelle", icon: HeartHandshake },
    ],
  },
  {
    group: "Mes bilans",
    pages: [
      { id: "journal", label: "Mon journal", icon: BookHeart },
      { id: "bilan", label: "Bilan de la semaine", icon: ClipboardCheck },
    ],
  },
  { group: "Mon agenda", pages: [{ id: "reglages", label: "Réglages", icon: SettingsIcon }] },
] as const satisfies readonly { group: string; pages: readonly { id: string; label: string; icon: LucideIcon }[] }[]

export type PageId = (typeof NAV)[number]["pages"][number]["id"]
export const PAGES = NAV.flatMap((g) => g.pages.map((p) => p.id as PageId))
export type NavGroup = { group: string; pages: readonly { id: PageId; label: string; icon: LucideIcon }[] }
/** Le menu, sans le détail de chaque libellé : pour le masquer, l'ordonner et l'afficher. */
export const GROUPS: readonly NavGroup[] = NAV
