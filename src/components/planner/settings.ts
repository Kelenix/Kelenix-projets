"use client"

import type { Profile } from "@/lib/domain"
import { useDoc } from "./data"

export type Settings = {
  name: string
  year: number
  /** Rubriques masquées dans le menu. */
  hidden: string[]
  /** Ordre choisi des rubriques, à l'intérieur de chaque groupe. */
  order: string[]
  /** Sur l'accueil : le reste du budget du mois (affiché par défaut). */
  home_budget: boolean
  /** Sur l'accueil : mes textes privés (gratitude, note du journal), masqués par défaut. */
  home_private: boolean
}

/** Réglages de l'agenda : prénom affiché et année suivie, modifiables à tout moment. */
export function useSettings(viewer: Pick<Profile, "full_name">) {
  const [saved, save] = useDoc<Settings>("settings", "settings")
  const settings: Settings = {
    name: saved.name?.trim() || viewer.full_name.trim().split(/\s+/)[0] || "Mon",
    year: saved.year ?? 2027,
    hidden: saved.hidden ?? [],
    order: saved.order ?? [],
    home_budget: saved.home_budget ?? true,
    home_private: saved.home_private ?? false,
  }
  return [settings, save] as const
}

/** Titre de l'agenda : « Paola's Life Planner 2027 ». */
export const plannerTitle = ({ name, year }: Settings) => `${name}'s Life Planner ${year}`
