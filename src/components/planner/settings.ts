"use client"

import type { Profile } from "@/lib/domain"
import { useDoc } from "./data"

export type Settings = { name: string; year: number }

/** Réglages de l'agenda : prénom affiché et année suivie, modifiables à tout moment. */
export function useSettings(viewer: Pick<Profile, "full_name">) {
  const [saved, save] = useDoc<Settings>("settings", "settings")
  const settings: Settings = {
    name: saved.name?.trim() || viewer.full_name.trim().split(/\s+/)[0] || "Mon",
    year: saved.year ?? 2027,
  }
  return [settings, save] as const
}

/** Titre de l'agenda : « Paola's Life Planner 2027 ». */
export const plannerTitle = ({ name, year }: Settings) => `${name}'s Life Planner ${year}`
