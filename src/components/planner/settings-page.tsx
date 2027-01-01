"use client"

import { ArrowDown, ArrowUp, DatabaseBackup, Download, Home, KeyRound, LayoutList, Loader2, Upload, UserRound } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { Profile } from "@/lib/domain"
import { errorMessage } from "@/lib/queries"
import { passwordSchema } from "@/lib/schemas"
import { getSupabase } from "@/lib/supabase/client"
import { useConfirm } from "@/components/confirm"
import { exportBackup, parseBackup, type ParsedBackup } from "@/lib/planner/backup"
import { formatDate, today } from "@/lib/planner/dates"
import { downloadText } from "@/lib/planner/fields"
import { arrangeNav, moveInNav } from "@/lib/planner/life"
import { usePlanner } from "./data"
import { GROUPS } from "./nav"
import { useSettings } from "./settings"
import { Card, Check, PageHeader } from "./ui"

/** Rubriques qui ne se masquent pas : on doit toujours pouvoir revenir à l'accueil et aux réglages. */
const ALWAYS_SHOWN = ["aujourdhui", "reglages"]

/** Sauvegarde complète (JSON) et restauration, avec aperçu, confirmation et copie de secours. */
function BackupCard() {
  const { items, replaceAll } = usePlanner()
  const confirm = useConfirm()
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<ParsedBackup | null>(null)
  const [busy, setBusy] = useState(false)
  const download = (prefix: string) => downloadText(exportBackup(items, new Date().toISOString()), `${prefix}-${today()}.json`, "application/json")

  async function restore() {
    if (!preview?.ok) return
    const ok = await confirm({
      title: "Remplacer tout mon agenda ?",
      description: `Les ${items.length} éléments actuels seront remplacés par les ${preview.items.length} éléments de la sauvegarde. Une copie de secours de l'agenda actuel est téléchargée juste avant.`,
      confirmLabel: "Remplacer",
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    download("copie-de-secours-agenda")
    try {
      await replaceAll(preview.items)
      toast.success("Agenda restauré.")
      setPreview(null)
    } catch (error) {
      toast.error(`La restauration a échoué : ${errorMessage(error)} La copie de secours téléchargée permet de revenir en arrière.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Sauvegarde et restauration" tone="sauge" icon={<DatabaseBackup />} delay={4} description="L'agenda est enregistré en ligne après chaque modification et se retrouve sur tous mes appareils. Le fichier JSON est une copie que je garde pour moi.">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => download("sauvegarde-agenda")}>
            <Download /> Télécharger ma sauvegarde (JSON)
          </Button>
          <Button variant="outline" onClick={() => input.current?.click()}>
            <Upload /> Restaurer un fichier…
          </Button>
          <input
            ref={input}
            type="file"
            accept="application/json,.json"
            aria-label="Fichier de sauvegarde à restaurer"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ""
              if (file) setPreview(file.size > 30_000_000 ? { ok: false, error: "Ce fichier est trop volumineux." } : parseBackup(await file.text()))
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">Chaque tableau s&apos;exporte aussi en CSV depuis sa rubrique, avec le bouton de téléchargement de la liste.</p>
        {preview && !preview.ok && (
          <p role="alert" className="rounded-xl bg-pl-rose-soft p-3 text-sm font-medium text-pl-prune">
            {preview.error} L&apos;agenda n&apos;a pas été modifié.
          </p>
        )}
        {preview?.ok && (
          <div className="pl-pop space-y-3 rounded-xl bg-pl-sauge-soft p-3 text-sm">
            <p className="font-semibold text-pl-prune">
              Aperçu de la sauvegarde{/^\d{4}-\d{2}-\d{2}/.test(preview.exportedAt) ? ` du ${formatDate(preview.exportedAt.slice(0, 10))}` : ""} : {preview.items.length} élément{preview.items.length > 1 ? "s" : ""}
            </p>
            <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
              {preview.summary.map((line) => (
                <li key={line.label} className="flex justify-between gap-2">
                  <span>{line.label}</span>
                  <span className="font-medium tabular-nums">{line.count}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={restore}>
                {busy && <Loader2 className="animate-spin" />} Remplacer mon agenda par cette sauvegarde
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => setPreview(null)}>
                Annuler
              </Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  )
}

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

        <Card title="Mes rubriques" tone="lilas" icon={<LayoutList />} delay={2} description="Je masque celles dont je ne me sers pas et je range les autres dans l'ordre qui me convient">
          <div className="space-y-4">
            {arrangeNav(GROUPS, [], settings.order).map(({ group, pages }) => (
              <div key={group}>
                <p className="mb-1 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase">{group}</p>
                <ul className="space-y-1">
                  {pages.map(({ id, label }, i) => (
                    <li key={id} className="flex items-center gap-2 rounded-xl border bg-card px-2.5 py-1.5">
                      <Check
                        checked={!settings.hidden.includes(id)}
                        onChange={(shown) => !ALWAYS_SHOWN.includes(id) && save({ hidden: shown ? settings.hidden.filter((h) => h !== id) : [...settings.hidden, id] })}
                        label={`Afficher « ${label} » dans le menu`}
                        className={ALWAYS_SHOWN.includes(id) ? "pointer-events-none opacity-50" : undefined}
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
                      <Button variant="ghost" size="icon" disabled={i === 0} aria-label={`Monter « ${label} »`} onClick={() => save({ order: moveInNav(GROUPS, settings.order, id, -1) })}>
                        <ArrowUp />
                      </Button>
                      <Button variant="ghost" size="icon" disabled={i === pages.length - 1} aria-label={`Descendre « ${label} »`} onClick={() => save({ order: moveInNav(GROUPS, settings.order, id, 1) })}>
                        <ArrowDown />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-5">
          <Card title="Mon accueil" tone="jaune" icon={<Home />} delay={3} description="Les informations personnelles que j'accepte de voir dès l'ouverture">
            <ul className="space-y-2">
              {(
                [
                  ["home_budget", "Le reste de mon budget du mois"],
                  ["home_private", "Mes textes privés : gratitude du jour et « Demain, je commence par… » de mon journal"],
                ] as const
              ).map(([key, label]) => (
                <li key={key} className="flex items-start gap-3 rounded-xl border bg-card p-3">
                  <Check checked={settings[key]} onChange={(checked) => save({ [key]: checked })} label={`Afficher sur l'accueil : ${label}`} />
                  <p className="text-sm">{label}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Les rappels s&apos;affichent dans l&apos;agenda lui-même : il n&apos;envoie ni notification, ni message, ni publication, et ne transmet aucune donnée à un tiers.</p>
          </Card>
          <BackupCard />
        </div>
      </div>
    </div>
  )
}
