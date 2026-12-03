import { describe, expect, it } from "vitest"
import {
  clientSchema,
  fieldErrors,
  linkSchema,
  loginSchema,
  memberSchema,
  paymentSchema,
  projectBillingSchema,
  projectSchema,
  taskSchema,
} from "./schemas"

const baseTask = {
  title: "Tâche",
  description: "",
  status: "todo",
  priority: "normal",
  assignee_id: "",
  due_date: "",
  is_blocked: false,
  blocked_reason: "",
}

describe("schémas de validation", () => {
  it("connexion : e-mail et mot de passe requis", () => {
    const result = loginSchema.safeParse({ email: "", password: "" })
    expect(result.success).toBe(false)
    expect(fieldErrors(result.error!)).toEqual({ email: "Saisissez votre e-mail.", password: "Saisissez votre mot de passe." })
  })

  it("client : seul le nom est obligatoire, champs vides → null", () => {
    expect(clientSchema.parse({ name: " Julie ", company: "", email: "", phone: "", notes: "" })).toEqual({
      name: "Julie",
      company: null,
      email: null,
      phone: null,
      notes: null,
    })
    expect(clientSchema.safeParse({ name: "J", company: "", email: "pas-un-email", phone: "", notes: "" }).success).toBe(false)
    expect(clientSchema.safeParse({ name: "J", company: "", email: "", phone: "+237 6 99 00 11 22", notes: "" }).success).toBe(true)
    expect(clientSchema.safeParse({ name: "J", company: "", email: "", phone: "appelez-moi", notes: "" }).success).toBe(false)
  })

  it("projet : titre obligatoire, la livraison suit le début", () => {
    const project = {
      name: "Site vitrine",
      description: "",
      kind: "site",
      start_date: "2026-12-10",
      due_date: "2026-12-01",
      status: "planned",
      budget_minutes: "",
      member_ids: [],
    }
    expect(fieldErrors(projectSchema.safeParse(project).error!)).toEqual({ due_date: "La livraison doit suivre le début." })
    expect(projectSchema.parse({ ...project, due_date: "2027-01-15" })).toMatchObject({ budget_minutes: null, billable_default: false })
  })

  it("budget client : montant selon la devise, contact rattaché à un client", () => {
    const billing = { client_name: "Hôtel Akwa", contact: "+237 699 00 11 22", currency: "XAF", budget: "2 500 000" }
    expect(projectBillingSchema.parse(billing)).toEqual({
      client_name: "Hôtel Akwa",
      contact: { phone: "+237 699 00 11 22" },
      currency: "XAF",
      budget_cents: 250_000_000,
    })
    expect(fieldErrors(projectBillingSchema.safeParse({ ...billing, budget: "1600,50" }).error!)).toEqual({
      budget: "Montant entier attendu (ex. 250000).",
    })
    expect(projectBillingSchema.parse({ ...billing, currency: "EUR", budget: "1600,50" }).budget_cents).toBe(160_050)
    expect(fieldErrors(projectBillingSchema.safeParse({ ...billing, client_name: "" }).error!)).toEqual({
      client_name: "Indiquez le client de ce contact.",
    })
  })

  it("paiement : montant positif, hors tranche → null", () => {
    const payment = { amount: "600", paid_on: "2026-12-03", method: "mobile_money", installment_id: "", note: "" }
    expect(paymentSchema("EUR").parse(payment)).toEqual({ ...payment, amount: 60_000, installment_id: null, note: null })
    expect(fieldErrors(paymentSchema("EUR").safeParse({ ...payment, amount: "0" }).error!)).toEqual({
      amount: "Indiquez un montant supérieur à zéro.",
    })
  })

  it("tâche : titre obligatoire, « À assigner » → null", () => {
    expect(taskSchema.safeParse({ ...baseTask, title: "  " }).success).toBe(false)
    expect(taskSchema.parse(baseTask)).toMatchObject({ assignee_id: null, due_date: null })
  })

  it("tâche bloquée : explication obligatoire", () => {
    const result = taskSchema.safeParse({ ...baseTask, is_blocked: true })
    expect(fieldErrors(result.error!)).toEqual({ blocked_reason: "Expliquez ce qui bloque la tâche." })
    expect(taskSchema.safeParse({ ...baseTask, is_blocked: true, blocked_reason: "Accès manquant" }).success).toBe(true)
  })

  it("lien : http(s) uniquement", () => {
    expect(linkSchema.safeParse({ label: "", url: "javascript:alert(1)" }).success).toBe(false)
    expect(linkSchema.safeParse({ label: "", url: "https://exemple.com/doc" }).success).toBe(true)
  })

  it("membre : mot de passe provisoire de 8 caractères minimum", () => {
    const member = { full_name: "Sam", email: "SAM@Exemple.com", password: "court", role: "collaborator" }
    expect(memberSchema.safeParse(member).success).toBe(false)
    expect(memberSchema.parse({ ...member, password: "assez-long" }).email).toBe("sam@exemple.com")
  })
})
