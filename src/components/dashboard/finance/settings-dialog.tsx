"use client"

import { useState } from "react"
import { Field } from "@/components/field"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ALERT_LABELS, CATEGORIES, CATEGORY_LABELS, TRANSFER_ACTIONS, type AlertKey, type TransferAction } from "@/lib/finance"
import { useSaveSettings } from "@/lib/finance-queries"
import { useFinanceContext } from "./ui"

const CURRENCIES = { EUR: "Euro (€)", XAF: "Franc CFA (FCFA)", USD: "Dollar américain ($)", CHF: "Franc suisse (CHF)", GBP: "Livre sterling (£)", CAD: "Dollar canadien ($ CA)" }

/** Paramètres rarement modifiés : devise, alertes, action proposée pour l'argent non utilisé. */
export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Paramètres des finances</DialogTitle>
          <DialogDescription>Devise, alertes et argent non utilisé en fin de mois.</DialogDescription>
        </DialogHeader>
        {open && <SettingsForm onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function SettingsForm({ onClose }: { onClose: () => void }) {
  const { settings } = useFinanceContext()
  const save = useSaveSettings()
  const [currency, setCurrency] = useState(settings.currency)
  const [threshold, setThreshold] = useState(String(settings.alert_threshold))
  const [disabled, setDisabled] = useState<string[]>(settings.disabled_alerts)
  const [carry, setCarry] = useState<Record<string, TransferAction>>({
    growth: "keep",
    stability: "keep",
    essentials: "next_month",
    reward: "next_month",
    ...(settings.carry_defaults as Record<string, TransferAction>),
  })
  const thresholdValue = Number(threshold)
  const validThreshold = Number.isInteger(thresholdValue) && thresholdValue >= 50 && thresholdValue <= 100

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!validThreshold) return
        save.mutate({ currency, alert_threshold: thresholdValue, disabled_alerts: disabled, carry_defaults: carry }, { onSuccess: onClose })
      }}
    >
      <Field label="Devise" hint="Les montants sont enregistrés au centime ; la devise ne sert qu'à l'affichage.">
        <NativeSelect value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {Object.entries(CURRENCIES).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <fieldset className="space-y-3 border-t pt-4">
        <legend className="text-sm font-semibold">Alertes de la vue d&apos;ensemble</legend>
        <Field label="Seuil « budget presque épuisé » (%)" error={validThreshold ? undefined : "Entre 50 et 100."}>
          <Input value={threshold} onChange={(e) => setThreshold(e.target.value)} inputMode="numeric" className="w-28" />
        </Field>
        <div className="space-y-2">
          {(Object.keys(ALERT_LABELS) as AlertKey[]).map((key) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <Checkbox checked={!disabled.includes(key)} onCheckedChange={(on) => setDisabled(on === true ? disabled.filter((k) => k !== key) : [...disabled, key])} />
              {ALERT_LABELS[key]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3 border-t pt-4">
        <legend className="text-sm font-semibold">Argent non utilisé : action proposée</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {CATEGORIES.map((c) => (
            <Field key={c} label={CATEGORY_LABELS[c]}>
              <NativeSelect value={carry[c]} onChange={(e) => setCarry({ ...carry, [c]: e.target.value as TransferAction })}>
                {(Object.keys(TRANSFER_ACTIONS) as TransferAction[])
                  .filter((a) => a !== c)
                  .map((a) => (
                    <option key={a} value={a}>
                      {TRANSFER_ACTIONS[a]}
                    </option>
                  ))}
              </NativeSelect>
            </Field>
          ))}
        </div>
      </fieldset>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" disabled={save.isPending || !validThreshold}>
          Enregistrer
        </Button>
      </DialogFooter>
    </form>
  )
}
