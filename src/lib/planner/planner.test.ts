import { describe, expect, it } from "vitest"
import { exportBackup, parseBackup } from "./backup"
import { arrangeNav, moveInNav, searchJournal, shoppingList, shoppingSpent, type Ingredient } from "./life"
import { memoryStore, type Item } from "./store"
import { conflicts, detachOccurrence, expand, occurrenceDates, occurrenceKey, skipOccurrence, type CalEvent } from "./calendar"
import { addDays, addMonths, formatDate, formatWeek, monthDays, today, weekDays, weekStart } from "./dates"
import { habitProgress, toggleCheck } from "./habits"
import { doneCount, gap, habitsRate, monthTaskRate, stepped } from "./review"
import { amountDue, budget, isOver, missingRecurring, moneyByMonth, netRevenue, postEvents, savedTotal, SAVING_IN, SAVING_OUT, type Operation, type Payment } from "./money"
import { average, cfuByMonth, examEvents, needsFollowUp, parseGrade, studyHoursByMonth, type Exam } from "./studies"
import { canStar, completionRate, isLate, nextOccurrence, priorities, reschedule, type Task } from "./tasks"
import { displayValue, matches, parseFields, parseNumber, toCsv, type Field } from "./fields"
import { elapsed, formatClock, newTimer, pause, remaining, RITUAL_MINUTES, RITUAL_STEPS, skipStep, start, stepIndex } from "./timer"

const task = (over: Partial<Task>): Task => ({ title: "Tâche", status: "todo", ...over })

describe("dates (Europe/Rome, semaine du lundi au dimanche)", () => {
  it("donne le jour de Rome, même quand il est encore la veille en UTC", () => {
    expect(today(new Date("2027-01-01T23:30:00Z"))).toBe("2027-01-02")
  })
  it("fait commencer la semaine le lundi", () => {
    expect(weekStart("2027-01-01")).toBe("2026-12-28") // le 1er janvier 2027 est un vendredi
    expect(weekDays("2027-01-03")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"])
    expect(formatWeek("2027-01-06")).toBe("Du 04/01/2027 au 10/01/2027")
  })
  it("passe les mois et les changements d'heure sans décalage", () => {
    expect(addDays("2027-03-27", 2)).toBe("2027-03-29")
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28")
    expect(monthDays("2027-02")).toHaveLength(28)
    expect(formatDate("2027-02-03")).toBe("03/02/2027")
  })
})

describe("tâches", () => {
  it("reporte une tâche en gardant son échéance initiale et son historique", () => {
    const moved = reschedule(task({ date: "2027-01-04" }), "2027-01-06", "2027-01-05T08:00:00Z")
    expect(moved.date).toBe("2027-01-06")
    expect(moved.due).toBe("2027-01-04")
    const again = reschedule(moved, "2027-01-08", "2027-01-06T08:00:00Z")
    expect(again.due).toBe("2027-01-04")
    expect(again.history).toEqual([
      { at: "2027-01-05T08:00:00Z", from: "2027-01-04", to: "2027-01-06" },
      { at: "2027-01-06T08:00:00Z", from: "2027-01-06", to: "2027-01-08" },
    ])
  })
  it("signale un retard seulement pour une tâche ouverte dont le jour prévu est passé", () => {
    expect(isLate(task({ date: "2027-01-04" }), "2027-01-05")).toBe(true)
    expect(isLate(task({ date: "2027-01-05" }), "2027-01-05")).toBe(false)
    expect(isLate(task({ date: "2027-01-04", status: "done" }), "2027-01-05")).toBe(false)
    expect(isLate(task({}), "2027-01-05")).toBe(false)
  })
  it("calcule le taux de réalisation hors N/A : deux faites, une ouverte, une N/A → 66,7 %", () => {
    const tasks = [
      task({ date: "2027-01-04", status: "done" }),
      task({ date: "2027-01-05", status: "done" }),
      task({ date: "2027-01-06" }),
      task({ date: "2027-01-07", status: "na" }),
      task({ date: "2027-02-01", status: "done" }),
    ]
    expect(completionRate(tasks, "2027-01-01", "2027-01-31")).toBe(66.7)
    expect(completionRate([task({ date: "2027-01-07", status: "na" })], "2027-01-01", "2027-01-31")).toBeNull()
  })
  it("limite les priorités du jour à trois tâches ouvertes", () => {
    const stars = [task({ star: true }), task({ star: true }), task({ star: true, status: "done" })].map((data) => ({ data }))
    expect(priorities(stars)).toHaveLength(2)
    expect(canStar(stars)).toBe(true)
    expect(canStar([...stars, { data: task({ star: true }) }])).toBe(false)
  })
  it("prépare l'occurrence suivante d'une tâche répétée", () => {
    expect(nextOccurrence(task({ date: "2027-01-04", repeat: "weekly", status: "done", star: true }))).toMatchObject({ date: "2027-01-11", status: "todo", star: false })
    expect(nextOccurrence(task({ date: "2027-01-04" }))).toBeNull()
  })
})

describe("habitudes", () => {
  const week = weekDays("2027-01-04")
  it("trois jours cochés sur quatre visés donnent 75 %", () => {
    expect(habitProgress({ target: 4, checks: [week[0]!, week[2]!, week[4]!] }, week)).toEqual({ done: 3, target: 4, pct: 75, bar: 75 })
  })
  it("limite la barre à 100 % en gardant le nombre réel de jours", () => {
    expect(habitProgress({ target: 2, checks: week.slice(0, 5) }, week)).toEqual({ done: 5, target: 2, pct: 250, bar: 100 })
  })
  it("coche puis décoche un jour", () => {
    expect(toggleCheck(toggleCheck([], "2027-01-05"), "2027-01-05")).toEqual([])
  })
})

describe("minuteur", () => {
  it("après 2 minutes sur 15, la pause conserve 13 minutes, puis la reprise repart de là", () => {
    const t0 = 1_000_000
    let timer = start(newTimer(RITUAL_MINUTES), t0)
    timer = pause(timer, t0 + 120_000)
    expect(remaining(timer, t0 + 120_000)).toBe(13 * 60)
    // Le temps passé en pause (changement de rubrique compris) n'est pas décompté.
    expect(remaining(timer, t0 + 900_000)).toBe(13 * 60)
    timer = start(timer, t0 + 900_000)
    expect(remaining(timer, t0 + 960_000)).toBe(12 * 60)
  })
  it("suit les quatre étapes du rituel et passe à la suivante", () => {
    const steps = RITUAL_STEPS.map((s) => s.minutes)
    expect(stepIndex(steps, 0)).toBe(0)
    expect(stepIndex(steps, 2 * 60)).toBe(1)
    expect(stepIndex(steps, 15 * 60)).toBe(3)
    const skipped = skipStep(start(newTimer(RITUAL_MINUTES), 0), steps, 30_000)
    expect(remaining(skipped, 30_000)).toBe(13 * 60)
    expect(stepIndex(steps, elapsed(skipped, 30_000))).toBe(1)
  })
  it("s'arrête à zéro", () => {
    const timer = start(newTimer(1), 0)
    expect(elapsed(timer, 600_000)).toBe(60)
    expect(formatClock(remaining(timer, 600_000))).toBe("00:00")
    expect(formatClock(754)).toBe("12:34")
  })
})

describe("champs (formulaires, recherche, export)", () => {
  const fields: Field[] = [
    { key: "title", label: "Titre", required: true },
    { key: "amount", label: "Montant", type: "money" },
    { key: "date", label: "Date", type: "date" },
    { key: "repeat", label: "Répétition", type: "select", options: [{ value: "weekly", label: "Chaque semaine" }] },
  ]
  const form = (values: Record<string, string>) => {
    const data = new FormData()
    Object.entries(values).forEach(([k, v]) => data.set(k, v))
    return data
  }
  it("lit les nombres à la française", () => {
    expect(parseNumber("1 400,50")).toBe(1400.5)
    expect(parseNumber("12 €")).toBe(12)
    expect(parseNumber("douze")).toBeNull()
  })
  it("valide un formulaire et convertit les montants en centimes", () => {
    expect(parseFields(fields, form({ title: " Loyer ", amount: "650,5", date: "2027-01-05" }))).toEqual({
      values: { title: "Loyer", amount: 65050, date: "2027-01-05", repeat: null },
      errors: {},
    })
    expect(parseFields(fields, form({ title: "", amount: "abc" })).errors).toEqual({
      title: "Ce champ est obligatoire.",
      amount: "Saisissez un nombre (ex. 1 400,50).",
    })
  })
  it("affiche, cherche et exporte en CSV", () => {
    const row = { title: 'Loyer ; "janvier"', amount: 65050, date: "2027-01-05", repeat: "weekly" }
    expect(displayValue(fields[2]!, row.date)).toBe("05/01/2027")
    expect(displayValue(fields[3]!, row.repeat)).toBe("Chaque semaine")
    expect(matches(fields, row, "JANVIER")).toBe(true)
    expect(matches(fields, row, "février")).toBe(false)
    expect(toCsv(fields, [row])).toBe('Titre;Montant (€);Date;Répétition\r\n"Loyer ; ""janvier""";650,5;05/01/2027;Chaque semaine')
  })
})

describe("calendrier", () => {
  const event = (over: Partial<CalEvent>): CalEvent => ({ title: "Cours", date: "2027-01-04", ...over })
  const item = (id: string, data: CalEvent) => ({ id, kind: "event", data, created_at: "" })

  it("déplie une série hebdomadaire jusqu'à sa date de fin", () => {
    expect(occurrenceDates(event({ repeat: "weekly", until: "2027-01-25" }), "2027-01-01", "2027-12-31")).toEqual(["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"])
    expect(occurrenceDates(event({ repeat: "weekly" }), "2027-01-10", "2027-01-20")).toEqual(["2027-01-11", "2027-01-18"])
    expect(occurrenceDates(event({}), "2027-01-05", "2027-01-31")).toEqual([])
  })
  it("garde le 31 pour une série mensuelle, après un mois plus court", () => {
    expect(occurrenceDates(event({ date: "2027-01-31", repeat: "monthly" }), "2027-01-01", "2027-03-31")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"])
  })
  it("retire une occurrence ou la détache sans toucher au reste de la série", () => {
    const series = event({ repeat: "daily", until: "2027-01-06", start: "09:00" })
    expect(occurrenceDates(skipOccurrence(series, "2027-01-05"), "2027-01-01", "2027-01-31")).toEqual(["2027-01-04", "2027-01-06"])
    const { series: rest, single } = detachOccurrence(series, "2027-01-05", { start: "14:00" })
    expect(occurrenceDates(rest, "2027-01-01", "2027-01-31")).toEqual(["2027-01-04", "2027-01-06"])
    expect(single).toMatchObject({ date: "2027-01-05", start: "14:00", repeat: null })
  })
  it("signale les rendez-vous qui se chevauchent le même jour", () => {
    const list = expand(
      [
        item("a", event({ start: "09:00", end: "10:30" })),
        item("b", event({ title: "Dentiste", start: "10:00" })),
        item("c", event({ title: "Déjeuner", start: "10:30", end: "11:00" })),
        item("d", event({ title: "Anniversaire" })),
        item("e", event({ title: "Autre jour", date: "2027-01-05", start: "09:00" })),
      ],
      "2027-01-01",
      "2027-01-31"
    )
    expect(list.map((o) => o.id)).toEqual(["d", "a", "b", "c", "e"])
    // b (10:00 → 11:00 par défaut) chevauche a et c ; a et c se suivent sans se chevaucher.
    expect([...conflicts(list)].sort()).toEqual(["a", "b", "c"].map((id) => occurrenceKey({ id, date: "2027-01-04" })))
    expect(conflicts(list.filter((o) => o.id !== "b")).size).toBe(0)
  })
})

describe("bilans et tableau de bord", () => {
  it("calcule l'écart entre le prévu et le réalisé", () => {
    expect(gap("10", "7,5")).toBe(-2.5)
    expect(gap("", "3")).toBeNull()
    expect(gap("0", "0")).toBe(0)
  })
  it("affiche l'avancement par tranches de 10 %", () => {
    expect([0, 9.9, 66.7, 100, 250].map(stepped)).toEqual([0, 0, 60, 100, 100])
  })
  it("mesure les tâches et les habitudes d'une période", () => {
    const tasks = [task({ date: "2027-01-04", status: "done" }), task({ date: "2027-01-05" }), task({ date: "2027-02-01", status: "done" })]
    expect(doneCount(tasks, "2027-01-01", "2027-01-31")).toBe(1)
    expect(monthTaskRate(tasks, "2027-01")).toBe(50)
    expect(monthTaskRate(tasks, "2027-03")).toBeNull()
    const week = weekDays("2027-01-04")
    expect(habitsRate([{ target: 4, checks: week.slice(0, 3) }, { target: 2, checks: week.slice(0, 5) }], week)).toBe(83.3)
    expect(habitsRate([], week)).toBeNull()
  })
})

describe("études", () => {
  const exam = (grade: string | null, cfu: number | null, status: Exam["status"] = "Validé", date = "2027-02-10"): Exam => ({ subject: "Matière", grade, cfu, status, date })

  it("lit une note sur 30 et la mention 30L", () => {
    expect(parseGrade("28")).toEqual({ value: 28, lode: false })
    expect(parseGrade("27,5")).toEqual({ value: 27.5, lode: false })
    expect(parseGrade("30L")).toEqual({ value: 30, lode: true })
    expect(parseGrade("30 e lode", 31)).toEqual({ value: 31, lode: true })
    expect(parseGrade("31")).toBeNull()
    expect(parseGrade("")).toBeNull()
    expect(parseGrade("bien")).toBeNull()
  })

  it("calcule la moyenne pondérée du cahier des charges : 28 sur 6 CFU et 30L sur 9 CFU", () => {
    expect(average([exam("28", 6), exam("30L", 9)])).toEqual({ products: 438, cfu: 15, validatedCfu: 15, lodes: 1, average: 29.2 })
  })

  it("ne compte que les examens validés, notés, aux crédits positifs", () => {
    const stats = average([exam("28", 6), exam("30", 9, "Passé"), exam("25", 0), exam(null, 3), exam("30L", 6, "Prévu")])
    expect(stats).toMatchObject({ cfu: 6, validatedCfu: 9, lodes: 0, average: 28 })
  })

  it("laisse la moyenne vide sans crédit noté et applique la convention choisie pour la mention", () => {
    expect(average([]).average).toBeNull()
    expect(average([exam(null, 6)]).average).toBeNull()
    expect(average([exam("30L", 6), exam("28", 6)], 32).average).toBe(30)
  })

  it("reporte l'épreuve et la date limite d'inscription dans le calendrier", () => {
    const item = { id: "e1", kind: "exam", created_at: "", data: { subject: "Stats", date: "2027-02-10", time: "09:00", enroll_by: "2027-01-31", status: "Prévu" } as Exam }
    const events = examEvents([item])
    expect(events.map((e) => [e.id, e.data.date, e.data.start])).toEqual([
      ["exam:e1", "2027-02-10", "09:00"],
      ["enroll:e1", "2027-01-31", undefined],
    ])
    expect(examEvents([{ ...item, data: { ...item.data, status: "Validé" } }])).toHaveLength(1)
    expect(examEvents([{ ...item, data: { subject: "Sans date" } }])).toEqual([])
  })

  it("additionne par mois les heures étudiées et les CFU acquis", () => {
    expect(studyHoursByMonth([{ course: "a", date: "2027-03-02", actual: 90 }, { course: "b", date: "2027-03-20", actual: 45 }, { course: "c", date: "2027-04-01", actual: null }])).toEqual({ "2027-03": 2.3 })
    expect(cfuByMonth([exam("28", 6), exam("30L", 9, "Validé", "2027-06-15"), exam("30", 9, "Passé")])).toEqual({ "2027-02": 6, "2027-06": 9 })
  })

  it("signale une relance due seulement pour une candidature en attente", () => {
    expect(needsFollowUp({ status: "Envoyée", follow_up: "2027-03-01" }, "2027-03-01")).toBe(true)
    expect(needsFollowUp({ status: "Envoyée", follow_up: "2027-03-02" }, "2027-03-01")).toBe(false)
    expect(needsFollowUp({ status: "Refusée", follow_up: "2027-03-01" }, "2027-03-05")).toBe(false)
    expect(needsFollowUp({ status: "Entretien" }, "2027-03-05")).toBe(false)
  })
})

describe("budget, épargne et activité", () => {
  const op = (category: string, euros: number, status: Operation["status"] = "Réalisé", date = "2027-03-10", extra: Partial<Operation> = {}): Operation => ({ date, label: category, category, amount: euros * 100, status, ...extra })
  const march = ["2027-03-01", "2027-03-31"] as const

  it("vérifie le cas du cahier des charges : 1 000 € reçus, 650 € dépensés, 100 € épargnés, il reste 250 €", () => {
    const ops = [op("Salaire et missions", 1000), op("Logement et charges", 500), op("Courses et repas", 150), op(SAVING_IN, 100)]
    const result = budget(ops, ...march)
    expect(result.balance.actual).toBe(35000)
    expect(result.savings.actual).toBe(10000)
    expect(result.available.actual).toBe(25000)
    // Une bourse attendue ne change pas le réel ; elle apparaît seulement dans le prévu.
    const withGrant = budget([...ops, op("Bourse ERDIS", 800, "Prévu")], ...march)
    expect(withGrant.available.actual).toBe(25000)
    expect(withGrant.income).toEqual({ planned: 180000, actual: 100000 })
  })

  it("ne compte pas un transfert vers l'épargne comme une dépense, et déduit les retraits", () => {
    const result = budget([op("Salaire et missions", 500), op(SAVING_IN, 200), op(SAVING_OUT, 50)], ...march)
    expect(result.expense.actual).toBe(0)
    expect(result.savings.actual).toBe(15000)
    expect(result.available.actual).toBe(35000)
    expect(savedTotal([op(SAVING_IN, 200), op(SAVING_OUT, 50), op(SAVING_IN, 300, "Prévu")])).toBe(15000)
  })

  it("autorise un reste négatif, ignore les autres mois et signale un dépassement", () => {
    const result = budget([op("Loisirs et autres", 80), op("Loisirs et autres", 50, "Prévu", "2027-03-02"), op("Salaire et missions", 900, "Réalisé", "2027-04-01")], ...march)
    expect(result.available.actual).toBe(-8000)
    const leisure = result.lines.find((l) => l.category === "Loisirs et autres")!
    expect(leisure).toMatchObject({ planned: 13000, actual: 8000 })
    expect(isOver(leisure, null)).toBe(false)
    expect(isOver(leisure, 8000)).toBe(false)
    expect(isOver(leisure, 5000)).toBe(true)
    expect(isOver({ income: true, actual: 8000 }, 5000)).toBe(false)
  })

  it("reconduit une charge récurrente une seule fois par mois, au bon jour", () => {
    const item = (id: string, data: Operation) => ({ id, kind: "operation", created_at: "", data })
    const rent = item("r1", op("Logement et charges", 400, "Réalisé", "2027-01-31", { recurring: true }))
    const once = item("o1", op("Loisirs et autres", 20, "Réalisé", "2027-01-15"))
    expect(missingRecurring([rent, once], "2027-02")).toEqual([{ ...rent.data, series: "r1", status: "Prévu", date: "2027-02-28" }])
    const february = item("r2", { ...rent.data, series: "r1", date: "2027-02-28", status: "Prévu" })
    expect(missingRecurring([rent, february], "2027-02")).toEqual([])
    expect(missingRecurring([rent, february], "2027-03").map((o) => o.date)).toEqual(["2027-03-28"])
    expect(missingRecurring([rent], "2027-01")).toEqual([])
  })

  it("totalise par mois les dépenses payées et l'épargne nette", () => {
    expect(moneyByMonth([op("Transports", 40), op("Transports", 10, "Prévu"), op(SAVING_IN, 100), op(SAVING_OUT, 30), op("Salaire et missions", 900)])).toEqual({ spent: { "2027-03": 40 }, saved: { "2027-03": 70 } })
  })

  it("distingue le chiffre d'affaires encaissé du montant encore dû", () => {
    const pay = (type: Payment["type"], euros: number, order: string | null = "c1", date = "2027-03-05"): Payment => ({ date, order, type, amount: euros * 100 })
    const payments = [pay("Acompte", 60), pay("Solde", 100), pay("Remboursement", 20), pay("Acompte", 50, "c2", "2027-04-01")]
    expect(netRevenue(payments, ...march)).toBe(14000)
    const order = (status: string) => ({ id: "c1", kind: "order", created_at: "", data: { ref: "Client A", price: 20000, status } })
    expect(amountDue(order("Livrée"), payments)).toBe(6000)
    expect(amountDue(order("Annulée"), payments)).toBe(0)
    expect(amountDue(order("Livrée"), [...payments, pay("Solde", 500)])).toBe(0)
  })

  it("reporte les publications datées dans le calendrier", () => {
    const post = (id: string, date: string | null) => ({ id, kind: "post", created_at: "", data: { topic: "Routine d'étude", platform: "Instagram", date } })
    expect(postEvents([post("p1", "2027-03-12"), post("p2", null)]).map((e) => [e.id, e.data.title, e.data.date])).toEqual([["post:p1", "Publication : Routine d'étude", "2027-03-12"]])
  })
})

describe("repas, journal et menu", () => {
  const ingredient = (id: string, data: Partial<Ingredient>): Item<Ingredient> => ({ id, kind: "ingredient", created_at: "", data: { week: "2027-03-01", name: "Riz", ...data } })

  it("regroupe les quantités de même unité, déduit le stock et trie par rayon", () => {
    const rows = shoppingList([
      ingredient("a", { name: "Riz", qty: 200, unit: "g", aisle: "Épicerie", cost: 150 }),
      ingredient("b", { name: "riz ", qty: 300, unit: "g", aisle: "Épicerie", stock: 100, cost: 100 }),
      ingredient("c", { name: "Riz", qty: 1, unit: "paquet", aisle: "Épicerie" }),
      ingredient("d", { name: "Tomates", qty: 4, unit: "pièce", aisle: "Fruits et légumes" }),
      ingredient("e", { name: "Lait", qty: 1, unit: "l", aisle: "Frais", stock: 2 }),
    ])
    expect(rows.map((r) => [r.name, r.qty, r.unit])).toEqual([
      ["Tomates", 4, "pièce"],
      ["Riz", 400, "g"],
      ["Riz", 1, "paquet"],
    ])
    expect(rows[1]).toMatchObject({ cost: 250, ids: ["a", "b"], bought: false })
  })

  it("ne compte une ligne comme achetée que si tous ses ingrédients le sont", () => {
    const rows = shoppingList([ingredient("a", { qty: 1, cost: 200, bought: true }), ingredient("b", { qty: 1, cost: 100, bought: false }), ingredient("c", { name: "Pain", qty: 1, cost: 120, bought: true })])
    expect(rows.find((r) => r.name === "Riz")!.bought).toBe(false)
    expect(shoppingSpent(rows)).toBe(120)
  })

  it("cherche dans le journal par mot-clé ou par date", () => {
    const page = (key: string, moment: string) => ({ id: key, kind: "journal", created_at: "", data: { key, moment } })
    const pages = [page("2027-03-01", "Un café avec Léa"), page("2027-03-05", "Examen réussi"), page("2027-04-02", "Café au soleil")]
    const date = (day: string) => day.split("-").reverse().join("/")
    expect(searchJournal(pages, "café", date).map((p) => p.data.key)).toEqual(["2027-04-02", "2027-03-01"])
    expect(searchJournal(pages, "05/03/2027", date).map((p) => p.data.key)).toEqual(["2027-03-05"])
    expect(searchJournal(pages, "  ", date)).toEqual([])
    expect(searchJournal(pages, "2027-03", date)).toEqual([])
  })

  const nav = [{ group: "A", pages: [{ id: "a1" }, { id: "a2" }, { id: "a3" }] }, { group: "B", pages: [{ id: "b1" }] }]

  it("masque des rubriques, retire un groupe vide et applique l'ordre choisi", () => {
    expect(arrangeNav(nav, ["a2", "b1"], ["a3", "a1"]).map((g) => [g.group, g.pages.map((p) => p.id)])).toEqual([["A", ["a3", "a1"]]])
    expect(arrangeNav(nav).map((g) => g.pages.map((p) => p.id))).toEqual([["a1", "a2", "a3"], ["b1"]])
  })

  it("déplace une rubrique d'un cran dans son groupe, sans en sortir", () => {
    expect(moveInNav(nav, [], "a2", -1)).toEqual(["a2", "a1", "a3", "b1"])
    expect(moveInNav(nav, ["a2", "a1", "a3", "b1"], "a2", 1)).toEqual(["a1", "a2", "a3", "b1"])
    expect(moveInNav(nav, [], "a1", -1)).toEqual(["a1", "a2", "a3", "b1"])
    expect(moveInNav(nav, [], "b1", 1)).toEqual(["a1", "a2", "a3", "b1"])
  })
})

describe("sauvegarde et restauration", () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
  const items: Item[] = [
    { id: id(1), kind: "task", created_at: "2027-01-02T08:00:00.000Z", data: { title: "Réviser", date: "2027-03-04", due: "2027-03-01", status: "done", notes: "Chapitre 3" } },
    { id: id(2), kind: "operation", created_at: "2027-01-03T08:00:00.000Z", data: { label: "Loyer", amount: 65000, status: "Prévu", date: "2027-03-01" } },
  ]

  it("restitue dates, notes, montants et statuts à l'identique, sans doublon", async () => {
    const parsed = parseBackup(exportBackup(items, "2027-03-05T10:00:00.000Z"))
    expect(parsed).toMatchObject({ ok: true, exportedAt: "2027-03-05T10:00:00.000Z", summary: [{ label: "Opérations du budget", count: 1 }, { label: "Tâches", count: 1 }] })
    if (!parsed.ok) throw new Error(parsed.error)
    expect(parsed.items).toEqual(items)
    // Réimportée deux fois dans un agenda qui contient déjà ces éléments : toujours deux éléments.
    const store = memoryStore(items)
    for (const item of [...parsed.items, ...parsed.items]) await store.save(item)
    expect(await store.load()).toHaveLength(2)
  })

  it("ne garde qu'une fois un identifiant répété dans le fichier", () => {
    const parsed = parseBackup(exportBackup([items[0]!, { ...items[0]!, data: { title: "Version récente" } }], ""))
    expect(parsed.ok && parsed.items).toEqual([{ ...items[0]!, data: { title: "Version récente" } }])
  })

  it("refuse un fichier invalide en entier", () => {
    const file = (body: unknown) => JSON.stringify(body)
    const bad = [
      "ceci n'est pas du JSON",
      file({ items: [] }),
      file({ app: "life-planner", version: 2, items: [] }),
      file({ app: "life-planner", version: 1, items: [items[0], { id: "pas-un-identifiant", kind: "task", data: {} }] }),
      file({ app: "life-planner", version: 1, items: [{ id: id(3), kind: "Tâche !", data: {} }] }),
      file({ app: "life-planner", version: 1, items: [{ id: id(3), kind: "task", data: [] }] }),
      file({ app: "life-planner", version: 1, items: [{ id: id(3), kind: "task", data: { notes: "x".repeat(20001) } }] }),
      file(null),
    ]
    for (const text of bad) expect(parseBackup(text).ok).toBe(false)
  })
})
