"use client"

import { CircleCheck, Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { Field } from "@/components/field"
import { FormDialog, SubmitBar } from "@/components/form-dialog"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useClientMoney, useDeleteInstallment, useDeletePayment, useReplaceSchedule, useSavePayment } from "@/lib/client-project-queries"
import {
  amountInput,
  buildSchedule,
  formatAmount,
  PAYMENT_METHOD_LABELS,
  paymentSummary,
  SCHEDULES,
  type Billing,
  type InstallmentState,
  type Payment,
  type PaymentMethod,
  type ScheduleKind,
} from "@/lib/client-projects"
import { formatDate, todayISO } from "@/lib/domain"
import { fieldErrors, paymentSchema } from "@/lib/schemas"
import { cn } from "@/lib/utils"
import type { ProjectRow } from "./section"

/** Fenêtre de paiement : échéance à régler, paiement à corriger, ou paiement hors tranche (vide). */
type PaymentTarget = { installment?: InstallmentState; payment?: Payment }

export function PaymentsTab({ row, installments, billing }: { row: ProjectRow; installments: InstallmentState[]; billing: Billing }) {
  const { project, payments } = row
  const confirm = useConfirm()
  const replace = useReplaceSchedule()
  const deleteInstallment = useDeleteInstallment()
  const deletePayment = useDeletePayment()
  const [target, setTarget] = useState<PaymentTarget | null>(null)
  const money = (cents: number) => formatAmount(cents, billing.currency)
  const labels = new Map(installments.map((i) => [i.id, i.label]))

  async function generate(kind: ScheduleKind) {
    if (
      installments.length > 0 &&
      !(await confirm({
        title: "Remplacer l'échéancier ?",
        description: "Les échéances actuelles seront remplacées. Les paiements déjà reçus sont conservés, sans échéance liée.",
        confirmLabel: "Remplacer",
      }))
    )
      return
    const items = buildSchedule(kind, billing.budget_cents, billing.currency, project.start_date, project.due_date)
    replace.mutate({ projectId: project.id, items }, { onSuccess: () => toast.success("Échéancier créé.") })
  }

  async function removeInstallment(i: InstallmentState) {
    const ok = await confirm({
      title: `Supprimer l'échéance « ${i.label} » ?`,
      description: i.paid ? "Le paiement reçu est conservé, sans échéance liée." : `${money(i.amount_cents)} au ${formatDate(i.due_date)}.`,
      confirmLabel: "Supprimer",
      destructive: true,
    })
    if (ok) deleteInstallment.mutate(i.id, { onSuccess: () => toast.success("Échéance supprimée.") })
  }

  async function removePayment(p: Payment) {
    const ok = await confirm({
      title: "Supprimer ce paiement ?",
      description: `${money(p.amount_cents)} reçu le ${formatDate(p.paid_on)}. Le reste à payer sera recalculé.`,
      confirmLabel: "Supprimer",
      destructive: true,
    })
    if (ok) deletePayment.mutate(p.id, { onSuccess: () => toast.success("Paiement supprimé.") })
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="schedule-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="schedule-title" className="text-sm font-semibold">
            Échéancier
          </h3>
          <div role="group" aria-label="Créer l'échéancier en un clic" className="flex flex-wrap gap-1.5">
            {(Object.keys(SCHEDULES) as ScheduleKind[]).map((kind) => (
              <Button key={kind} size="sm" variant="outline" disabled={!billing.budget_cents || replace.isPending} onClick={() => generate(kind)}>
                {SCHEDULES[kind].label}
              </Button>
            ))}
          </div>
        </div>
        {!billing.budget_cents && <p className="text-xs text-muted-foreground">Indiquez le budget (Modifier) pour créer l&apos;échéancier.</p>}
        {installments.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Aucune échéance.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {installments.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{i.label}</p>
                  <p className={cn("text-xs", i.overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
                    {i.overdue && "En retard · "}
                    {formatDate(i.due_date)}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums">{money(i.amount_cents)}</span>
                {i.paid ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-[oklch(0.42_0.11_155)] dark:text-success">
                    <CircleCheck className="size-3.5" aria-hidden /> Réglé
                  </span>
                ) : (
                  <>
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", i.overdue ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>
                      À régler
                    </span>
                    <Button size="sm" onClick={() => setTarget({ installment: i })}>
                      Marquer payé
                    </Button>
                  </>
                )}
                <Button variant="ghost" size="icon-sm" aria-label={`Supprimer l'échéance « ${i.label} »`} onClick={() => removeInstallment(i)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="history-title" className="text-sm font-semibold">
            Historique des paiements
          </h3>
          <Button size="sm" variant="secondary" onClick={() => setTarget({})}>
            <Plus aria-hidden /> Paiement hors tranche
          </Button>
        </div>
        {payments.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Aucun paiement reçu.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-semibold tabular-nums">{money(p.amount_cents)}</span>
                    <span className="text-muted-foreground"> · {PAYMENT_METHOD_LABELS[p.method]}</span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDate(p.paid_on)} · {(p.installment_id && labels.get(p.installment_id)) ?? "Hors tranche"}
                    {p.note && ` · ${p.note}`}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label={`Modifier le paiement du ${formatDate(p.paid_on)}`} onClick={() => setTarget({ payment: p })}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={`Supprimer le paiement du ${formatDate(p.paid_on)}`} onClick={() => removePayment(p)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <FormDialog
        open={!!target}
        onClose={() => setTarget(null)}
        title={target?.payment ? "Modifier le paiement" : target?.installment ? `Marquer payé : ${target.installment.label}` : "Paiement hors tranche"}
      >
        {target && <PaymentForm target={target} row={row} billing={billing} installments={installments} onDone={() => setTarget(null)} />}
      </FormDialog>
    </div>
  )
}

function PaymentForm({
  target,
  row,
  billing,
  installments,
  onDone,
}: {
  target: PaymentTarget
  row: ProjectRow
  billing: Billing
  installments: InstallmentState[]
  onDone: () => void
}) {
  const save = useSavePayment()
  // Moyen proposé : le dernier utilisé, tous projets confondus.
  const allPayments = useClientMoney(true).data?.payments ?? []
  const lastMethod = allPayments.reduce<Payment | null>((last, p) => (!last || p.created_at > last.created_at ? p : last), null)?.method
  const { payment, installment } = target
  const others = row.payments.filter((p) => p.id !== payment?.id)
  const balance = paymentSummary(billing.budget_cents, others).remaining
  const [amount, setAmount] = useState(() => {
    const cents = payment?.amount_cents ?? installment?.amount_cents
    return cents ? amountInput(cents, billing.currency) : ""
  })
  const [errors, setErrors] = useState<Record<string, string>>({})

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const parsed = paymentSchema(billing.currency).safeParse({ ...Object.fromEntries(new FormData(e.currentTarget)), amount })
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    const { amount: amount_cents, ...values } = parsed.data
    const remaining = paymentSummary(billing.budget_cents, [...others, { amount_cents }]).remaining
    save.mutate(
      { id: payment?.id, values: { ...values, amount_cents, project_id: row.project.id } },
      {
        onSuccess: () => {
          toast.success(`Payé · reste ${formatAmount(remaining, billing.currency)}`)
          onDone()
        },
      }
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Field label={`Montant (${billing.currency})`} error={errors.amount}>
        <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
      </Field>
      {!installment && !payment && balance > 0 && (
        <Button type="button" variant="link" size="sm" className="-mt-2 h-auto px-0" onClick={() => setAmount(amountInput(balance, billing.currency))}>
          Mettre le solde restant ({formatAmount(balance, billing.currency)})
        </Button>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date" error={errors.paid_on}>
          <Input type="date" name="paid_on" defaultValue={payment?.paid_on ?? todayISO()} />
        </Field>
        <Field label="Moyen de paiement">
          <NativeSelect name="method" defaultValue={payment?.method ?? lastMethod ?? "mobile_money"}>
            {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Échéance réglée">
        <NativeSelect name="installment_id" defaultValue={payment ? (payment.installment_id ?? "") : (installment?.id ?? "")}>
          <option value="">Hors tranche</option>
          {installments.map((i) => (
            <option key={i.id} value={i.id}>
              {i.label} · {formatAmount(i.amount_cents, billing.currency)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Note (facultatif)" error={errors.note}>
        <Input name="note" defaultValue={payment?.note ?? ""} maxLength={500} />
      </Field>
      <SubmitBar pending={save.isPending} label={payment ? "Enregistrer" : "Enregistrer le paiement"} onCancel={onDone} />
    </form>
  )
}
