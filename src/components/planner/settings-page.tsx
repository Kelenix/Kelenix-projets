"use client"

import { KeyRound, Loader2, UserRound } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { Profile } from "@/lib/domain"
import { errorMessage } from "@/lib/queries"
import { passwordSchema } from "@/lib/schemas"
import { getSupabase } from "@/lib/supabase/client"
import { useSettings } from "./settings"
import { Card, PageHeader } from "./ui"

export function SettingsPage({ viewer }: { viewer: Profile }) {
  const [settings, save] = useSettings(viewer)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  function saveIdentity(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = String(form.get("name")).trim()
    const year = Number(form.get("year"))
    const next: Record<string, string> = {}
    if (!name || name.length > 40) next.name = "Saisissez un prénom (40 caractères maximum)."
    if (!Number.isInteger(year) || year < 2020 || year > 2100) next.year = "Saisissez une année entre 2020 et 2100."
    setErrors(next)
    if (Object.keys(next).length) return
    save({ name, year })
    toast.success("Réglages enregistrés.")
  }

  async function savePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const parsed = passwordSchema.safeParse(new FormData(form).get("password"))
    if (!parsed.success) return setErrors({ password: parsed.error.issues[0]!.message })
    setErrors({})
    setSaving(true)
    const { error } = await getSupabase().auth.updateUser({ password: parsed.data })
    setSaving(false)
    if (error) return void toast.error(error.code === "same_password" ? "Choisissez un mot de passe différent de l'actuel." : errorMessage(error))
    form.reset()
    toast.success("Mot de passe modifié.")
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Réglages" subtitle="Dates au format jj/mm/aaaa, heures sur 24 h, montants en euros, semaine du lundi au dimanche (Europe/Rome)." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Mon agenda" tone="rose" icon={<UserRound />} description="Le prénom et l'année affichés dans tout l'agenda">
          <form noValidate onSubmit={saveIdentity} className="space-y-4">
            <Field label="Prénom" error={errors.name}>
              <Input name="name" defaultValue={settings.name} maxLength={40} />
            </Field>
            <Field label="Année suivie" error={errors.year}>
              <Input name="year" defaultValue={settings.year} inputMode="numeric" maxLength={4} />
            </Field>
            <Button type="submit">Enregistrer</Button>
          </form>
        </Card>
        <Card title="Mon compte" tone="lilas" icon={<KeyRound />} delay={1} description={viewer.email}>
          <form noValidate onSubmit={savePassword} className="space-y-4">
            <Field label="Nouveau mot de passe" error={errors.password} hint="8 caractères minimum.">
              <Input name="password" type="password" autoComplete="new-password" />
            </Field>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} Changer le mot de passe
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
