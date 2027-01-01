"use client"

import { BellRing, CalendarClock, HandCoins, Handshake, Lightbulb, Megaphone, MessagesSquare, PackageCheck, Wallet } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { addDays, addMonths, formatMonth, monthDays, monthOf } from "@/lib/planner/dates"
import { formatEuros, type Field } from "@/lib/planner/fields"
import { amountDue, netRevenue, ORDER_STATUSES, PARTNERSHIP_STATUSES, PAYMENT_TYPES, POST_STATUSES, type Order, type Payment } from "@/lib/planner/money"
import type { Data } from "@/lib/planner/store"
import { OPERATION_KIND } from "./budget"
import { EVENT_KIND } from "./calendar"
import { Collection } from "./collection"
import { useDoc, useItems, usePlanner, useToday } from "./data"
import { useTaskActions } from "./tasks"
import { AutoText, Card, Chip, PageHeader, PeriodNav, Stat } from "./ui"

const ORDER_FIELDS: Field[] = [
  { key: "ref", label: "Référence ou client", required: true },
  { key: "service", label: "Produit ou service" },
  { key: "status", label: "Statut", type: "select", options: ORDER_STATUSES, required: true },
  { key: "due", label: "Échéance", type: "date" },
  { key: "price", label: "Prix (€)", type: "money" },
  { key: "notes", label: "Notes", type: "long" },
]
const MEETING_FIELDS: Field[] = [
  { key: "title", label: "Objet", required: true },
  { key: "client", label: "Client" },
  { key: "date", label: "Date", type: "date", required: true },
  { key: "start", label: "Heure", type: "time" },
  { key: "place", label: "Lieu" },
  { key: "reminder", label: "Me le rappeler sur l'accueil", type: "check" },
  { key: "confirmed", label: "Confirmé", type: "check" },
]

/** Rappel d'une relance ou d'un rendez-vous, ajouté aux tâches. */
function useReminder() {
  const { actions } = useTaskActions()
  const today = useToday()
  return (title: string, date: string | null | undefined, domain: string) => {
    actions.add(title, { date: date && date >= today ? date : today, domain })
    toast.success("Rappel ajouté à mes tâches.")
  }
}

export function ActivityPage() {
  const today = useToday()
  const { put, patch } = usePlanner()
  const confirm = useConfirm()
  const remind = useReminder()
  const [picked, setPicked] = useState<string | null>(null)
  const month = picked ?? monthOf(today)
  const days = monthDays(month)
  const orders = useItems<Order>("order")
  const payments = useItems<Payment>("payment").map((p) => p.data)
  const due = orders.reduce((total, order) => total + amountDue(order, payments), 0)
  const orderName = (id: unknown) => orders.find((o) => o.id === id)?.data.ref

  const paymentFields: Field[] = [
    { key: "label", label: "Libellé", required: true, placeholder: "Ex. Acompte, séance photo" },
    { key: "amount", label: "Montant (€)", type: "money", required: true },
    { key: "type", label: "Type", type: "select", options: PAYMENT_TYPES, required: true },
    { key: "date", label: "Date", type: "date", required: true },
    { key: "order", label: "Commande", type: "select", options: orders.map((o) => ({ value: o.id, label: o.data.ref })) },
  ]

  return (
    <div className="space-y-5">
      <PageHeader title="Clients et commandes" subtitle="Je distingue le suivi des commandes, les rendez-vous et les paiements que j'ai réellement reçus.">
        <PeriodNav unit="Mois" label={formatMonth(month)} onPrev={() => setPicked(monthOf(addMonths(`${month}-01`, -1)))} onNext={() => setPicked(monthOf(addMonths(`${month}-01`, 1)))} onReset={month !== monthOf(today) && (() => setPicked(null))} />
      </PageHeader>

      <div className="pl-rise grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="CA encaissé net" value={formatEuros(netRevenue(payments, days[0]!, days[days.length - 1]!))} tone="sauge" hint={`Reçu moins remboursé, ${formatMonth(month).toLowerCase()}. Ce total ne mesure pas mon bénéfice.`} />
        <Stat label="Encore dû" value={formatEuros(due)} tone="jaune" hint="Sur les commandes non annulées" />
        <Stat label="Commandes en cours" value={orders.filter((o) => o.data.status === "À préparer" || o.data.status === "En cours").length} tone="lilas" hint={`${orders.length} en tout`} />
      </div>

      <Collection
        kind="order"
        title="Commandes et prestations"
        tone="lilas"
        icon={<PackageCheck />}
        fields={ORDER_FIELDS}
        defaults={{ status: "À préparer" }}
        addLabel="Nouvelle commande"
        empty="Aucune commande pour le moment."
        sort={(a, b) => String(a.due ?? "9999").localeCompare(String(b.due ?? "9999"))}
        csv="commandes"
        extra={(order) => {
          const rest = amountDue(order as never, payments)
          return order.data.price ? <Chip tone={rest > 0 ? "jaune" : "sauge"}>{rest > 0 ? `Reste dû : ${formatEuros(rest)}` : "Soldée"}</Chip> : null
        }}
      />

      <div className="grid gap-5 xl:grid-cols-2">
        <Collection
          kind="payment"
          title={`Encaissements de ${formatMonth(month).toLowerCase()}`}
          tone="sauge"
          icon={<HandCoins />}
          delay={1}
          description="Acomptes, soldes et remboursements réellement passés"
          fields={paymentFields}
          filter={(data) => monthOf(String(data.date)) === month}
          defaults={{ date: month === monthOf(today) ? today : days[0]!, type: "Acompte" } as Data}
          addLabel="Nouvel encaissement"
          empty="Aucun encaissement ce mois-ci."
          sort={(a, b) => String(b.date).localeCompare(String(a.date))}
          csv={`encaissements-${month}`}
          extra={(p) => (
            <>
              {orderName(p.data.order) && <Chip tone="lilas">{orderName(p.data.order)}</Chip>}
              {p.data.budget_op ? <Chip tone="sauge">Dans mon budget</Chip> : null}
            </>
          )}
          actions={(p) =>
            p.data.type === "Remboursement" ? null : (
              <DropdownMenuItem
                disabled={!!p.data.budget_op}
                onSelect={async () => {
                  const ok = await confirm({
                    title: "Reporter ce revenu dans mon budget ?",
                    description: `${formatEuros(Number(p.data.amount))} seront ajoutés à mon budget personnel, en « Salaire et missions ». Cet encaissement ne pourra être reporté qu'une seule fois.`,
                    confirmLabel: "Reporter",
                  })
                  if (!ok) return
                  const id = put(OPERATION_KIND, { label: String(p.data.label), amount: p.data.amount, category: "Salaire et missions", date: p.data.date, status: "Réalisé" })
                  patch(p.id, { budget_op: id })
                  toast.success("Revenu reporté dans mon budget.")
                }}
              >
                <Wallet /> {p.data.budget_op ? "Déjà reporté dans mon budget" : "Reporter dans mon budget"}
              </DropdownMenuItem>
            )
          }
        />
        <Collection
          kind={EVENT_KIND}
          title="Rendez-vous clients"
          tone="rose"
          icon={<CalendarClock />}
          delay={2}
          description="Ils apparaissent aussi dans mon calendrier"
          fields={MEETING_FIELDS}
          filter={(data) => data.category === "Client" && String(data.date) >= today}
          defaults={{ category: "Client", date: today, reminder: true } as Data}
          addLabel="Nouveau rendez-vous"
          empty="Aucun rendez-vous client à venir."
          sort={(a, b) => `${a.date}${a.start ?? ""}`.localeCompare(`${b.date}${b.start ?? ""}`)}
          actions={(m) => (
            <DropdownMenuItem onSelect={() => remind(`Préparer le rendez-vous : ${String(m.data.title)}`, addDays(String(m.data.date), -1), "Activité")}>
              <BellRing /> Créer une tâche de rappel
            </DropdownMenuItem>
          )}
        />
      </div>
    </div>
  )
}

const POST_FIELDS: Field[] = [
  { key: "topic", label: "Sujet et format", required: true, placeholder: "Ex. Ma routine de révision, en réel" },
  { key: "platform", label: "Plateforme", type: "select", options: ["Instagram", "TikTok", "YouTube", "LinkedIn", "Blog", "Autre"] },
  { key: "status", label: "Statut", type: "select", options: POST_STATUSES, required: true },
  { key: "date", label: "Publication", type: "date" },
  { key: "hook", label: "Accroche", type: "long", list: true },
  { key: "link", label: "Lien", type: "url" },
  { key: "views", label: "Vues", type: "number" },
  { key: "interactions", label: "Interactions", type: "number" },
]
const PARTNERSHIP_FIELDS: Field[] = [
  { key: "brand", label: "Marque et contact", required: true },
  { key: "status", label: "Étape", type: "select", options: PARTNERSHIP_STATUSES, required: true },
  { key: "promised", label: "Contenu promis" },
  { key: "due", label: "À livrer le", type: "date" },
  { key: "rate", label: "Accord (€)", type: "money" },
  { key: "follow_up", label: "Relance le", type: "date" },
  { key: "notes", label: "Notes", type: "long" },
]
const NEXT_POST = [
  ["audience", "Public et objectif"],
  ["hook", "Accroche"],
  ["idea", "Idée principale"],
  ["cta", "Action proposée au public"],
] as const

export function ContentPage() {
  const today = useToday()
  const { put, patch } = usePlanner()
  const confirm = useConfirm()
  const remind = useReminder()
  const [doc, setDoc] = useDoc<Record<string, string>>("content", "content")

  return (
    <div className="space-y-5">
      <PageHeader title="Contenu et partenariats" subtitle="Je pars d'une idée, je fixe la date de publication et je choisis un indicateur pour savoir si le contenu a atteint son public." />

      <Collection
        kind="post"
        title="Mon calendrier éditorial"
        tone="rose"
        icon={<Megaphone />}
        description="De l'idée au brouillon, puis prêt, programmé et publié. Les publications datées apparaissent dans mon calendrier ; rien n'est publié à ma place."
        fields={POST_FIELDS}
        defaults={{ status: "Idée" }}
        addLabel="Nouvelle idée"
        empty="Aucune idée pour le moment."
        sort={(a, b) => String(a.date ?? "9999").localeCompare(String(b.date ?? "9999"))}
        csv="calendrier-editorial"
      />

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="La prochaine publication" tone="lilas" icon={<Lightbulb />} delay={1}>
          <div className="grid gap-3 md:grid-cols-2">
            {NEXT_POST.map(([key, label]) => (
              <label key={key} className="block space-y-1.5 text-sm font-medium">
                {label}
                <AutoText id={`content-${key}`} rows={2} label={label} value={doc[key]} onSave={(value) => setDoc({ [key]: value })} />
              </label>
            ))}
          </div>
          <label className="mt-3 block space-y-1.5 text-sm font-medium">
            Ce que je retiens des résultats
            <AutoText id="content-lessons" rows={3} label="Ce que je retiens des résultats" value={doc.lessons} onSave={(lessons) => setDoc({ lessons })} />
          </label>
        </Card>

        <Collection
          kind="partnership"
          title="Collaborations avec des marques"
          tone="jaune"
          icon={<Handshake />}
          delay={2}
          description="Du prospect au paiement. Aucune réponse à un contact ne part sans moi."
          fields={PARTNERSHIP_FIELDS}
          defaults={{ status: "Prospect" }}
          addLabel="Nouvelle collaboration"
          empty="Aucune collaboration pour le moment."
          sort={(a, b) => String(a.follow_up ?? a.due ?? "9999").localeCompare(String(b.follow_up ?? b.due ?? "9999"))}
          csv="partenariats"
          extra={(p) => (
            <>
              {p.data.follow_up && String(p.data.follow_up) <= today && p.data.status !== "Payé" ? <Chip tone="jaune">À relancer</Chip> : null}
              {p.data.payment ? <Chip tone="sauge">Encaissé</Chip> : null}
            </>
          )}
          actions={(p) => (
            <>
              <DropdownMenuItem onSelect={() => remind(`Relancer : ${String(p.data.brand)}`, p.data.follow_up as string | null, "Contenu")}>
                <BellRing /> Créer la tâche de relance
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!!p.data.payment || !p.data.rate}
                onSelect={async () => {
                  const ok = await confirm({
                    title: "Enregistrer le paiement reçu ?",
                    description: `${formatEuros(Number(p.data.rate))} seront ajoutés une seule fois à mes encaissements, avec la référence « ${String(p.data.brand)} ».`,
                    confirmLabel: "Enregistrer",
                  })
                  if (!ok) return
                  const id = put("payment", { label: `Partenariat : ${String(p.data.brand)}`, amount: p.data.rate, type: "Solde", date: today })
                  patch(p.id, { payment: id, status: "Payé" })
                  toast.success("Paiement ajouté à mes encaissements.")
                }}
              >
                <HandCoins /> {p.data.payment ? "Paiement déjà enregistré" : "Enregistrer le paiement reçu"}
              </DropdownMenuItem>
            </>
          )}
        />
      </div>
    </div>
  )
}

const MESSAGE_FIELDS: Field[] = [
  { key: "contact", label: "Contact ou marque", required: true },
  { key: "subject", label: "Objet et réponse attendue", type: "long", list: true },
  { key: "follow_up", label: "Relance le", type: "date" },
  { key: "sent", label: "Envoyé", type: "check" },
  { key: "tomorrow", label: "À reprendre demain", type: "check" },
  { key: "done", label: "Réponse reçue", type: "check" },
]

export function MessagesPage() {
  const today = useToday()
  const remind = useReminder()
  const due = useItems<{ follow_up?: string; done?: boolean }>("message").filter((m) => !m.data.done && m.data.follow_up && m.data.follow_up <= today).length
  return (
    <div className="space-y-5">
      <PageHeader title="Messages et relances" subtitle="Je note la réponse que j'attends et je date chaque relance. J'envoie moi-même mes messages : rien ne part d'ici." />
      <Collection
        kind="message"
        title="Mes messages à suivre"
        tone="lilas"
        icon={<MessagesSquare />}
        description={due ? `${due} relance${due > 1 ? "s" : ""} à faire aujourd'hui` : "Contacts, marques, administration"}
        fields={MESSAGE_FIELDS}
        doneKey="done"
        addLabel="Nouveau message"
        empty="Aucun message à suivre."
        sort={(a, b) => Number(!!a.done) - Number(!!b.done) || String(a.follow_up ?? "9999").localeCompare(String(b.follow_up ?? "9999"))}
        csv="messages-et-relances"
        extra={(m) => (!m.data.done && m.data.follow_up && String(m.data.follow_up) <= today ? <Chip tone="jaune">À relancer</Chip> : null)}
        actions={(m) => (
          <DropdownMenuItem onSelect={() => remind(`Relancer : ${String(m.data.contact)}`, m.data.tomorrow ? addDays(today, 1) : (m.data.follow_up as string | null), "Activité")}>
            <BellRing /> Créer la tâche de relance
          </DropdownMenuItem>
        )}
      />
    </div>
  )
}
