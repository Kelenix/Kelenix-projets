import { describe, expect, it } from "vitest"
import { durationLabel, personalProjectSchema, sortProjects, type PersonalProject } from "./personal-projects"

const project = (over: Partial<PersonalProject>): PersonalProject => ({
  id: "1",
  title: "Projet",
  duration_value: null,
  duration_unit: null,
  note: null,
  done_at: null,
  ...over,
})

describe("durationLabel", () => {
  it("accorde l'unité avec le nombre", () => {
    expect(durationLabel({ duration_value: 1, duration_unit: "weeks" })).toBe("1 semaine")
    expect(durationLabel({ duration_value: 3, duration_unit: "weeks" })).toBe("3 semaines")
    expect(durationLabel({ duration_value: 2, duration_unit: "months" })).toBe("2 mois")
  })
  it("ne renvoie rien sans temps prévu", () => {
    expect(durationLabel({ duration_value: null, duration_unit: null })).toBeNull()
  })
})

describe("sortProjects", () => {
  it("place les projets réalisés après les autres, sans changer l'ordre de création", () => {
    const sorted = sortProjects([
      project({ id: "a", done_at: "2027-02-01T10:00:00Z" }),
      project({ id: "b" }),
      project({ id: "c", done_at: "2027-01-05T10:00:00Z" }),
      project({ id: "d" }),
    ])
    expect(sorted.map((p) => p.id)).toEqual(["b", "d", "a", "c"])
  })
})

describe("personalProjectSchema", () => {
  const parse = (values: Record<string, string>) => personalProjectSchema.safeParse({ title: "Site vitrine", duration_value: "", duration_unit: "weeks", note: "", ...values })

  it("accepte un projet sans temps prévu et n'enregistre alors aucune unité", () => {
    expect(parse({}).data).toEqual({ title: "Site vitrine", duration_value: null, duration_unit: null, note: null })
  })
  it("enregistre le temps prévu avec son unité", () => {
    expect(parse({ duration_value: "6", duration_unit: "months", note: " À lancer au printemps " }).data).toEqual({
      title: "Site vitrine",
      duration_value: 6,
      duration_unit: "months",
      note: "À lancer au printemps",
    })
  })
  it("refuse un nom vide et un temps invalide", () => {
    expect(parse({ title: "  " }).success).toBe(false)
    expect(parse({ duration_value: "0" }).success).toBe(false)
    expect(parse({ duration_value: "1,5" }).success).toBe(false)
    expect(parse({ duration_value: "1000" }).success).toBe(false)
  })
})
