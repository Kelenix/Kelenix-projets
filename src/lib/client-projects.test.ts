import { describe, expect, it } from "vitest"
import {
  addDays,
  buildSchedule,
  clientRecap,
  daysBetween,
  daysLate,
  formatAmount,
  formatByCurrency,
  formatHours,
  hoursInput,
  installmentStates,
  parseHours,
  matchesFilter,
  nextInstallment,
  parseAmount,
  parseContact,
  amountInput,
  paymentSummary,
  taskSummary,
  watchlist,
  type Installment,
} from "./client-projects"

const nbsp = (s: string) => s.replace(/[  ]/g, " ")
const installment = (id: string, due_date: string, amount_cents: number, project_id = "p1"): Installment => ({
  id,
  project_id,
  label: `Tranche ${id}`,
  due_date,
  amount_cents,
  position: 0,
})

describe("montants", () => {
  it("formate selon la devise, sans décimales pour le FCFA et le GNF", () => {
    expect(nbsp(formatAmount(160_000, "EUR"))).toBe("1 600,00 €")
    expect(nbsp(formatAmount(25_000_000, "XAF"))).toBe("250 000 FCFA")
    expect(nbsp(formatAmount(25_000_000, "XOF"))).toBe("250 000 FCFA")
    expect(nbsp(formatAmount(100_000_000, "GNF"))).toContain("1 000 000")
  })

  it("lit un montant saisi, refuse les décimales là où la devise n'en a pas", () => {
    expect(parseAmount("1 600,50", "EUR")).toBe(160_050)
    expect(parseAmount("1600.5 €", "EUR")).toBe(160_050)
    expect(parseAmount("250 000", "XAF")).toBe(25_000_000)
    expect(parseAmount("250 000 FCFA", "XAF")).toBe(25_000_000)
    expect(parseAmount(formatAmount(25_000_000, "XOF"), "XOF")).toBe(25_000_000)
    expect(parseAmount("10,5", "XAF")).toBeNull()
    expect(parseAmount("-3", "EUR")).toBeNull()
    expect(parseAmount("abc", "EUR")).toBeNull()
    expect(parseAmount("", "EUR")).toBeNull()
  })

  it("préremplit un champ dans le format de saisie", () => {
    expect(amountInput(160_050, "EUR")).toBe("1600,50")
    expect(amountInput(25_000_000, "XAF")).toBe("250000")
  })

  it("additionne par devise sans mélanger", () => {
    expect(nbsp(formatByCurrency({ EUR: 160_000, XAF: 25_000_000 }))).toBe("250 000 FCFA · 1 600,00 €")
    expect(formatByCurrency({})).toBe("0")
  })
})

describe("paiements", () => {
  it("calcule payé, reste et pourcentage", () => {
    expect(paymentSummary(100_000, [{ amount_cents: 30_000 }, { amount_cents: 10_000 }])).toEqual({
      paid: 40_000,
      remaining: 60_000,
      percent: 40,
    })
  })

  it("ne descend jamais sous zéro et affiche 100 % une fois soldé", () => {
    expect(paymentSummary(100_000, [{ amount_cents: 120_000 }])).toEqual({ paid: 120_000, remaining: 0, percent: 100 })
    expect(paymentSummary(0, [])).toEqual({ paid: 0, remaining: 0, percent: 0 })
    expect(paymentSummary(300, [{ amount_cents: 299 }]).percent).toBe(99)
  })

  it("marque les échéances réglées et en retard, et trouve la prochaine", () => {
    const states = installmentStates(
      [installment("c", "2026-12-20", 100), installment("a", "2026-11-01", 100), installment("b", "2026-11-20", 100)],
      [{ installment_id: "a" }, { installment_id: null }],
      "2026-12-03"
    )
    expect(states.map((s) => [s.id, s.paid, s.overdue])).toEqual([
      ["a", true, false],
      ["b", false, true],
      ["c", false, false],
    ])
    expect(nextInstallment(states)?.id).toBe("b")
    expect(nextInstallment(states.filter((s) => s.paid))).toBeNull()
  })
})

describe("avancement", () => {
  it("compte les tâches, les heures et les jours de 6 h restants", () => {
    const summary = taskSummary([
      { status: "done", estimated_minutes: 120 },
      { status: "todo", estimated_minutes: 300 },
      { status: "in_progress", estimated_minutes: 150 },
      { status: "todo", estimated_minutes: null },
    ])
    expect(summary).toEqual({ total: 4, done: 1, percent: 25, totalHours: 9.5, remainingHours: 7.5, remainingDays: 2 })
    expect(taskSummary([]).percent).toBe(0)
  })

  it("lit et préremplit les heures saisies", () => {
    expect(parseHours("1,5")).toBe(90)
    expect(parseHours(" ")).toBeNull()
    expect(parseHours("deux")).toBeUndefined()
    expect(parseHours("-1")).toBeUndefined()
    expect(hoursInput(90)).toBe("1,5")
    expect(hoursInput(null)).toBe("")
  })

  it("écrit les heures à la française", () => {
    expect(nbsp(formatHours(217.5))).toBe("217,5 h")
    expect(formatHours(6)).toBe("6 h")
  })

  it("compte les jours de retard d'un projet en cours seulement", () => {
    expect(daysLate({ status: "in_progress", due_date: "2026-11-28" }, "2026-12-03")).toBe(5)
    expect(daysLate({ status: "in_progress", due_date: "2026-12-03" }, "2026-12-03")).toBe(0)
    expect(daysLate({ status: "done", due_date: "2026-11-28" }, "2026-12-03")).toBe(0)
    expect(daysLate({ status: "in_progress", due_date: null }, "2026-12-03")).toBe(0)
  })
})

describe("à surveiller", () => {
  it("retient les retards et les échéances non réglées dépassées ou à 7 jours, hors projets clos", () => {
    const projects = [
      { id: "p1", status: "in_progress" as const, due_date: "2026-11-30" },
      { id: "p2", status: "closed" as const, due_date: "2026-11-30" },
    ]
    const result = watchlist(
      projects,
      [
        installment("late", "2026-11-25", 100),
        installment("soon", "2026-12-10", 100),
        installment("far", "2026-12-11", 100),
        installment("paid", "2026-12-04", 100),
        installment("closed", "2026-12-04", 100, "p2"),
      ],
      [{ installment_id: "paid" }],
      "2026-12-03"
    )
    expect(result.late.map((p) => p.id)).toEqual(["p1"])
    expect(result.dueSoon.map((i) => i.id)).toEqual(["late", "soon"])
  })
})

describe("échéancier en un clic", () => {
  it("répartit 30/40/30 du début à la livraison", () => {
    expect(buildSchedule("thirds", 480_000, "EUR", "2026-11-01", "2026-12-31")).toEqual([
      { label: "Acompte au démarrage (30 %)", due_date: "2026-11-01", amount_cents: 144_000, position: 0 },
      { label: "Étape intermédiaire (40 %)", due_date: "2026-12-01", amount_cents: 192_000, position: 1 },
      { label: "Solde à la livraison (30 %)", due_date: "2026-12-31", amount_cents: 144_000, position: 2 },
    ])
  })

  it("arrondit au franc et fait absorber le reste par la dernière tranche", () => {
    const schedule = buildSchedule("thirds", 100_000_100, "XAF", "2026-11-01", "2026-12-31")
    expect(schedule.map((s) => s.amount_cents)).toEqual([30_000_000, 40_000_000, 30_000_100])
    expect(schedule.every((s) => s.amount_cents % 100 === 0)).toBe(true)
    const half = buildSchedule("half", 100_001, "EUR", null, null, "2026-12-03")
    expect(half.map((s) => s.amount_cents)).toEqual([50_001, 50_000])
    expect(half.map((s) => s.due_date)).toEqual(["2026-12-03", "2026-12-03"])
  })

  it("place un paiement unique à la livraison", () => {
    expect(buildSchedule("single", 5_000, "EUR", "2026-11-01", "2026-12-31")).toEqual([
      { label: "Paiement unique", due_date: "2026-12-31", amount_cents: 5_000, position: 0 },
    ])
  })
})

describe("dates", () => {
  it("compte et ajoute des jours sans dérive de fuseau", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2)
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02")
  })
})

describe("filtres de la liste", () => {
  it("classe les projets", () => {
    expect(matchesFilter("active", "planned", 0)).toBe(true)
    expect(matchesFilter("active", "done", 0)).toBe(false)
    expect(matchesFilter("delivered", "done", 10)).toBe(true)
    expect(matchesFilter("balance", "done", 10)).toBe(true)
    expect(matchesFilter("balance", "planned", 10)).toBe(false)
    expect(matchesFilter("balance", "closed", 10)).toBe(false)
    expect(matchesFilter("balance", "in_progress", 0)).toBe(false)
    expect(matchesFilter("all", "closed", 0)).toBe(true)
  })
})

describe("contact du client", () => {
  it("reconnaît un e-mail ou un téléphone, refuse le reste", () => {
    expect(parseContact("")).toEqual({})
    expect(parseContact(" Julie@Exemple.test ")).toEqual({ email: "julie@exemple.test" })
    expect(parseContact("+237 6 99 00 00 00")).toEqual({ phone: "+237 6 99 00 00 00" })
    expect(parseContact("julie@")).toBeNull()
    expect(parseContact("appelez-moi")).toBeNull()
  })
})

describe("récapitulatif client", () => {
  it("résume l'avancement, l'argent et l'échéancier, et se termine par la signature", () => {
    const text = nbsp(
      clientRecap({
        title: "Site vitrine",
        currency: "EUR",
        budgetCents: 160_000,
        tasksPercent: 40,
        installments: installmentStates([installment("a", "2026-11-25", 100_000)], [{ installment_id: "a" }], "2026-12-03"),
        payments: [{ amount_cents: 100_000 }],
        dueDate: "2026-12-20",
        signature: "Lionel, Kelenix Tech",
      })
    )
    expect(text).toContain("« Site vitrine »")
    expect(text).toContain("40 % des tâches terminées")
    expect(text).toContain("Reste à régler : 600,00 €")
    expect(text).toContain("Tranche a : 1 000,00 €, échéance le 25 nov. 2026, réglé")
    expect(text).toContain("Livraison prévue le 20 déc. 2026.")
    expect(text.endsWith("Merci pour votre confiance,\nLionel, Kelenix Tech")).toBe(true)
  })
})
