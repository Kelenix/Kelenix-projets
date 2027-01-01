"use client"

import { Download, ExternalLink, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react"
import { useState, type ReactNode } from "react"
import { useConfirm } from "@/components/confirm"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { displayValue, downloadText, matches, toCsv, type Field } from "@/lib/planner/fields"
import type { Data, Item } from "@/lib/planner/store"
import { cn } from "@/lib/utils"
import { useItems, usePlanner } from "./data"
import { Card, Check, Chip, EmptyState, ItemDialog, type Tone } from "./ui"

const CHIP_TONES: Tone[] = ["lilas", "sauge", "jaune", "rose"]

/**
 * Liste d'éléments d'une rubrique, décrite par ses champs : ajout, modification, suppression
 * confirmée, recherche et export CSV. Chaque élément tient sur une ligne qui se replie sur téléphone.
 */
export function Collection({ kind, title, tone, icon, description, fields, addLabel, empty, doneKey, filter, defaults, sort, extra, actions, csv, delay, children }: {
  kind: string
  title: string
  tone?: Tone
  icon?: ReactNode
  description?: ReactNode
  /** Le premier champ sert de titre à chaque ligne. */
  fields: Field[]
  addLabel: string
  empty: string
  /** Champ « fait » : une case à cocher en tête de ligne. */
  doneKey?: string
  /** Limite la liste à certains éléments (une période, une catégorie). */
  filter?: (data: Data) => boolean
  /** Valeurs d'un nouvel élément. */
  defaults?: Data
  sort?: (a: Data, b: Data) => number
  /** Contenu ajouté à droite de chaque ligne (montant, bouton d'action). */
  extra?: (item: Item<Data>) => ReactNode
  /** Actions ajoutées au menu de chaque ligne. */
  actions?: (item: Item<Data>) => ReactNode
  /** Nom du fichier d'export, sans extension. */
  csv?: string
  delay?: number
  /** Résumé affiché sous la liste. */
  children?: ReactNode
}) {
  const { put, patch, remove } = usePlanner()
  const confirm = useConfirm()
  const all = useItems<Data>(kind)
  const [editing, setEditing] = useState<Item<Data> | "new" | null>(null)
  const [query, setQuery] = useState("")
  const [primary, ...others] = fields

  const scoped = filter ? all.filter((i) => filter(i.data)) : all
  const sorted = sort ? [...scoped].sort((a, b) => sort(a.data, b.data)) : scoped
  const shown = sorted.filter((i) => matches(fields, i.data, query))

  return (
    <Card
      title={title}
      tone={tone}
      icon={icon}
      description={description}
      delay={delay}
      actions={
        <>
          {csv && scoped.length > 0 && (
            <Button variant="ghost" size="icon" aria-label={`Exporter « ${title} » en CSV`} onClick={() => downloadText(toCsv(fields, sorted.map((i) => i.data)), `${csv}.csv`, "text/csv;charset=utf-8")}>
              <Download />
            </Button>
          )}
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> {addLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {scoped.length > 6 && (
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label={`Rechercher dans « ${title} »`} placeholder="Rechercher…" value={query} onChange={(e) => setQuery(e.target.value)} className="bg-card pl-9" />
          </div>
        )}
        {shown.length === 0 ? (
          <EmptyState>{query ? "Aucun élément ne correspond." : empty}</EmptyState>
        ) : (
          <ul className="space-y-2">
            {shown.map((item) => {
              const name = displayValue(primary!, item.data[primary!.key]) || "Sans titre"
              const done = doneKey ? !!item.data[doneKey] : false
              return (
                <li key={item.id} className={cn("flex items-start gap-2 rounded-xl border bg-card p-2.5 transition-colors hover:border-pl-rose sm:gap-3", done && "bg-muted/50")}>
                  {doneKey && <Check checked={done} onChange={(checked) => patch(item.id, { [doneKey]: checked })} label={`« ${name} » fait`} />}
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm font-medium break-words", done && "text-muted-foreground line-through")}>{name}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {others.map((field, i) => {
                        const value = item.data[field.key]
                        const hidden = field.list === false || field.key === doneKey || (field.type === "long" && !field.list) || (field.type === "check" && !value)
                        const text = displayValue(field, value)
                        if (hidden || !text || field.type === "long") return null
                        if (field.type === "url")
                          return (
                            <a key={field.key} href={text} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-pl-lilas-soft px-2 py-0.5 text-xs font-medium text-pl-prune underline-offset-2 hover:underline">
                              <ExternalLink className="size-3" /> {field.label}
                            </a>
                          )
                        return (
                          <Chip key={field.key} tone={CHIP_TONES[i % CHIP_TONES.length]}>
                            {field.type === "check" ? field.label : `${field.label} : ${text}`}
                          </Chip>
                        )
                      })}
                    </div>
                    {others
                      .filter((f) => f.type === "long" && f.list && item.data[f.key])
                      .map((f) => (
                        <p key={f.key} className="mt-1.5 text-xs break-words whitespace-pre-line text-muted-foreground">
                          <span className="font-medium text-foreground/80">{f.label} : </span>
                          {String(item.data[f.key])}
                        </p>
                      ))}
                  </div>
                  {extra?.(item)}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Actions pour « ${name} »`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      {actions?.(item)}
                      <DropdownMenuItem onSelect={() => setEditing(item)}>
                        <Pencil /> Modifier
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={async () => {
                          const ok = await confirm({ title: "Supprimer cet élément ?", description: `« ${name} » sera supprimé définitivement.`, confirmLabel: "Supprimer", destructive: true })
                          if (ok) remove(item.id)
                        }}
                      >
                        <Trash2 /> Supprimer
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              )
            })}
          </ul>
        )}
        {children}
      </div>
      <ItemDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" || !editing ? addLabel : "Modifier"}
        fields={fields}
        initial={editing === "new" || !editing ? defaults : editing.data}
        onSubmit={(values) => (editing === "new" || !editing ? put(kind, { ...defaults, ...values }) : put(kind, { ...editing.data, ...values }, editing.id))}
      />
    </Card>
  )
}
