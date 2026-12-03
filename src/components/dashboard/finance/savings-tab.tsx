"use client"

import { CATEGORY_INFO, type Category } from "@/lib/finance"
import { GoalsTab } from "./goals-tab"
import { GrowthTab } from "./growth-tab"
import { StabilityTab } from "./stability-tab"
import { CategoryDot } from "./ui"

function Heading({ title, category }: { title: string; category?: Category }) {
  return (
    <div className="pt-2">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        {category && <CategoryDot category={category} />} {title}
      </h2>
      {category && <p className="text-sm text-muted-foreground">{CATEGORY_INFO[category].purpose}</p>}
    </div>
  )
}

/** Ce que vous mettez de côté : fonds d'urgence (Stabilité), investissements (Croissance), objectifs. */
export function SavingsTab() {
  return (
    <>
      <Heading title="Fonds d'urgence (Stabilité)" category="stability" />
      <StabilityTab />
      <Heading title="Investissements (Croissance)" category="growth" />
      <GrowthTab />
      <Heading title="Objectifs" />
      <GoalsTab />
    </>
  )
}
