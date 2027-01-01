import { describe, expect, it } from "vitest"
import { conflicts, detachOccurrence, expand, occurrenceDates, occurrenceKey, skipOccurrence, type CalEvent } from "./calendar"
import { addDays, addMonths, formatDate, formatWeek, monthDays, today, weekDays, weekStart } from "./dates"
import { habitProgress, toggleCheck } from "./habits"
import { doneCount, gap, habitsRate, monthTaskRate, stepped } from "./review"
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
