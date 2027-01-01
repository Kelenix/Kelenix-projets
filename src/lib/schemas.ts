import { z } from "zod"
import { CURRENCIES, parseAmount, parseContact } from "@/lib/client-projects"

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères maximum.`)
    .transform((v) => v || null)

const optionalDate = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Date invalide.")
  .transform((v) => v || null)

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Saisissez votre e-mail.").pipe(z.email("Adresse e-mail invalide.")),
  password: z.string().min(1, "Saisissez votre mot de passe."),
})

export const clientSchema = z.object({
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(120, "120 caractères maximum."),
  company: optionalText(120),
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || z.email().safeParse(v).success, "Adresse e-mail invalide.")
    .transform((v) => v || null),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\+?[0-9 ().-]{6,30}$/.test(v), "Numéro de téléphone invalide.")
    .transform((v) => v || null),
  notes: optionalText(5000),
})

export const projectSchema = z
  .object({
    name: z.string().trim().min(1, "Le titre est obligatoire.").max(120, "120 caractères maximum."),
    description: optionalText(5000),
    kind: z.enum(["site", "app", "saas", "automation", "training", "other"]),
    start_date: optionalDate,
    due_date: optionalDate,
    status: z.enum(["planned", "in_progress", "paused", "done", "closed"]),
    /** Budget en heures (« 40 », « 12,5 ») converti en minutes ; vide = sans budget. */
    budget_minutes: z
      .string()
      .trim()
      .refine((v) => v === "" || /^\d+([.,]\d+)?$/.test(v), "Indiquez un nombre d'heures (ex. 40 ou 12,5).")
      .transform((v) => (v ? Math.round(Number(v.replace(",", ".")) * 60) : null))
      .refine((m) => m === null || (m >= 1 && m <= 6_000_000), "Budget entre 1 minute et 100 000 heures."),
    /** Case à cocher : présente (« on ») si les nouvelles heures du projet sont facturables. */
    billable_default: z
      .string()
      .optional()
      .transform((v) => v === "on"),
    member_ids: z.array(z.string()),
  })
  .refine((p) => !p.start_date || !p.due_date || p.start_date <= p.due_date, {
    message: "La livraison doit suivre le début.",
    path: ["due_date"],
  })

/** Client, contact, devise et budget d'un projet (administrateurs). */
export const projectBillingSchema = z
  .object({
    client_name: optionalText(120),
    contact: z.string(),
    currency: z.enum(["XAF", "XOF", "EUR", "USD", "GNF"]),
    budget: z.string(),
  })
  .transform((v, ctx) => {
    const contact = parseContact(v.contact)
    const budget = v.budget.trim() ? parseAmount(v.budget, v.currency) : 0
    if (!contact) ctx.addIssue({ code: "custom", message: "Saisissez un téléphone ou un e-mail valide.", path: ["contact"] })
    if (contact && !v.client_name && v.contact.trim())
      ctx.addIssue({ code: "custom", message: "Indiquez le client de ce contact.", path: ["client_name"] })
    if (budget === null)
      ctx.addIssue({
        code: "custom",
        message: CURRENCIES[v.currency].decimals ? "Montant invalide (ex. 1600 ou 1600,50)." : "Montant entier attendu (ex. 250000).",
        path: ["budget"],
      })
    if (!contact || budget === null) return z.NEVER
    return { client_name: v.client_name, contact, currency: v.currency, budget_cents: budget }
  })

/** Paiement reçu d'un client, dans la devise du projet. */
export const paymentSchema = (currency: string) =>
  z.object({
    amount: z.string().transform((v, ctx) => {
      const cents = parseAmount(v, currency)
      if (cents) return cents
      ctx.addIssue({ code: "custom", message: "Indiquez un montant supérieur à zéro." })
      return z.NEVER
    }),
    paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez une date."),
    method: z.enum(["mobile_money", "transfer", "cash", "card", "paypal", "other"]),
    installment_id: z.string().transform((v) => v || null),
    note: optionalText(500),
  })

/** Découpage d'un projet par l'IA : sortie structurée imposée au modèle, puis revalidée. */
export const planSchema = z.object({
  client: z
    .string()
    .describe("Client : raison sociale de l'entreprise si elle figure, sinon nom de la personne ; chaîne vide s'il n'y figure pas."),
  client_email: z.string().describe("E-mail du client tel qu'écrit dans le document ; chaîne vide sinon."),
  client_phone: z.string().describe("Téléphone du client tel qu'écrit dans le document ; chaîne vide sinon."),
  title: z.string().describe("Titre court du projet."),
  kind: z.enum(["site", "app", "saas", "automation", "training", "other"]),
  description: z.string().describe("Résumé du projet en 2 à 4 phrases."),
  start_date: z.string().describe("Date de démarrage au format AAAA-MM-JJ ; chaîne vide si absente."),
  due_date: z.string().describe("Date de livraison prévue au format AAAA-MM-JJ ; chaîne vide si absente."),
  currency: z.enum(["XAF", "XOF", "EUR", "USD", "GNF", ""]).describe("Devise du budget (FCFA d'Afrique centrale = XAF) ; vide si inconnue."),
  budget: z.number().describe("Montant total du projet dans sa devise ; 0 s'il n'est pas indiqué."),
  installments: z
    .array(
      z.object({
        label: z.string().describe("Nom court de l'échéance, avec son pourcentage s'il est donné."),
        amount: z.number().describe("Montant dans la devise du projet."),
        due_date: z.string().describe("Date prévue au format AAAA-MM-JJ."),
      })
    )
    .describe("Échéancier de paiement du client, dans l'ordre ; vide s'il n'y en a pas."),
  payments: z
    .array(
      z.object({
        amount: z.number().describe("Montant reçu dans la devise du projet."),
        paid_on: z.string().describe("Date du paiement au format AAAA-MM-JJ."),
        method: z.enum(["mobile_money", "transfer", "cash", "card", "paypal", "other"]),
        installment: z.number().int().describe("Position (à partir de 0) de l'échéance réglée dans « installments » ; -1 si aucune."),
        note: z.string().describe("Référence du paiement si elle est donnée ; chaîne vide sinon."),
      })
    )
    .describe("Paiements que le document dit clairement reçus, avec montant et date ; vide sinon. Ne devine jamais."),
  notes: z
    .string()
    .describe(
      "Notes internes : conditions utiles sans autre place (moyens de paiement acceptés, garantie, maintenance, contact principal, risques), en lignes courtes ; chaîne vide s'il n'y a rien."
    ),
  phases: z.array(
    z.object({
      name: z.string(),
      tasks: z.array(
        z.object({
          title: z.string().describe("Titre court qui commence par un verbe."),
          detail: z.string().describe("Une phrase."),
          hours: z.number().describe("Estimation en heures."),
          done: z.boolean().describe("Vrai seulement si le document dit clairement que c'est déjà fait."),
          checklist: z
            .array(
              z.object({
                label: z.string().describe("Étape courte et vérifiable, qui commence par un verbe."),
                done: z.boolean().describe("Vrai seulement si le document dit clairement que cette étape est faite."),
              })
            )
            .describe("Checklist de 2 à 5 étapes concrètes pour terminer la tâche, dans l'ordre."),
        })
      ),
    })
  ),
})
export type Plan = z.infer<typeof planSchema> & { source_file?: string }

export const milestoneSchema = z.object({
  title: z.string().trim().min(1, "Le titre est obligatoire.").max(200, "200 caractères maximum."),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez une date."),
})

export const taskSchema = z
  .object({
    title: z.string().trim().min(1, "Le titre est obligatoire.").max(200, "200 caractères maximum."),
    description: optionalText(10000),
    status: z.enum(["todo", "in_progress", "rescheduled", "done"]),
    priority: z.enum(["low", "normal", "high"]),
    assignee_id: z.string().transform((v) => v || null),
    due_date: optionalDate,
    is_blocked: z.boolean(),
    blocked_reason: optionalText(1000),
  })
  .refine((t) => !t.is_blocked || t.blocked_reason, {
    message: "Expliquez ce qui bloque la tâche.",
    path: ["blocked_reason"],
  })

export const linkSchema = z.object({
  label: optionalText(120),
  url: z
    .string()
    .trim()
    .min(1, "Saisissez une adresse.")
    .refine((v) => /^https?:\/\/\S+$/i.test(v), "L'adresse doit commencer par http:// ou https://."),
})

export const memberSchema = z.object({
  full_name: z.string().trim().min(1, "Le nom est obligatoire.").max(120, "120 caractères maximum."),
  email: z.string().trim().toLowerCase().pipe(z.email("Adresse e-mail invalide.")),
  password: z.string().min(8, "8 caractères minimum."),
  role: z.enum(["owner", "collaborator", "personal"]),
})

export const passwordSchema = z.string().min(8, "8 caractères minimum.")

/** Erreurs Zod → { champ: message } pour l'affichage sous chaque champ. */
export function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form")
    errors[key] ??= issue.message
  }
  return errors
}

const timeOfDay = z.string().regex(/^\d{2}:\d{2}$/, "Heure invalide.")

/** Heures oubliées : une date, une heure de début et de fin (même jour), une description facultative. */
export const manualTimeSchema = z
  .object({
    task_id: z.string().min(1, "Choisissez une tâche."),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
    start: timeOfDay,
    end: timeOfDay,
    description: optionalText(1000),
  })
  .refine((v) => v.end > v.start, { message: "La fin doit être après le début.", path: ["end"] })

/** Modification d'une session : nouvelle plage et justification obligatoire. */
export const editSessionSchema = z
  .object({
    started_at: z.string().min(1, "Indiquez le début."),
    ended_at: z.string().min(1, "Indiquez la fin."),
    reason: z.string().trim().min(3, "Expliquez la raison de la modification.").max(1000, "1000 caractères maximum."),
  })
  .refine((v) => v.ended_at > v.started_at, { message: "La fin doit être après le début.", path: ["ended_at"] })
