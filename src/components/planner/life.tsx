"use client"

import { BookHeart, BookOpenText, CookingPot, HandHeart, HeartHandshake, Search, ShoppingBasket, Sparkles, Utensils, Wallet } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useConfirm } from "@/components/confirm"
import { NativeSelect } from "@/components/native-select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { addDays, DAY_NAMES, formatDate, formatLong } from "@/lib/planner/dates"
import { formatEuros, formatNumber, parseNumber, type Field } from "@/lib/planner/fields"
import { AISLES, MOODS, searchJournal, shoppingList, shoppingSpent, UNITS, type Ingredient } from "@/lib/planner/life"
import type { Data } from "@/lib/planner/store"
import { cn } from "@/lib/utils"
import { OPERATION_KIND } from "./budget"
import { Collection } from "./collection"
import { useDoc, useItems, usePlanner, useToday } from "./data"
import { AutoText, Card, Check, Chip, EmptyState, PageHeader, PeriodNav } from "./ui"
import { useWeekNav } from "./week"

const MEALS = ["Petit-déjeuner", "Déjeuner", "Dîner"] as const
const INGREDIENT_FIELDS: Field[] = [
  { key: "name", label: "Produit", required: true },
  { key: "qty", label: "Quantité", type: "number" },
  { key: "unit", label: "Unité", type: "select", options: UNITS, required: true },
  { key: "aisle", label: "Rayon", type: "select", options: AISLES, required: true },
  { key: "stock", label: "Déjà en stock", type: "number", hint: "Dans la même unité : il sera déduit de la liste." },
  { key: "cost", label: "Coût (€)", type: "money" },
  { key: "meal", label: "Pour quel repas" },
]

type Weekly = Record<string, string | boolean | null>

export function MealsPage() {
  const { week, days, today, nav } = useWeekNav()
  const { put, patch } = usePlanner()
  const confirm = useConfirm()
  const [doc, setDoc] = useDoc<Weekly>("meals", week)
  const ingredients = useItems<Ingredient>("ingredient").filter((i) => i.data.week === week)
  const rows = shoppingList(ingredients)
  const spent = shoppingSpent(rows)
  const limit = parseNumber(String(doc.budget ?? ""))
  const text = (key: string) => (doc[key] as string | undefined) ?? ""

  return (
    <div className="space-y-5">
      <PageHeader title="Mes repas et mes courses" subtitle="Avant de choisir les menus, je regarde ce que j'ai déjà et je réserve les restes pour un autre repas.">
        {nav}
      </PageHeader>

      <Card title="Menus de la semaine" tone="sauge" icon={<Utensils />} description="Je peux préciser les portions dans chaque case">
        <div className="space-y-3 md:space-y-2">
          <div aria-hidden className="hidden gap-2 md:grid md:grid-cols-[9rem_repeat(3,minmax(0,1fr))]">
            <span />
            {MEALS.map((meal) => (
              <span key={meal} className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                {meal}
              </span>
            ))}
          </div>
          {days.map((day, d) => (
            <div key={day} className={cn("grid gap-2 rounded-xl p-2 md:grid-cols-[9rem_repeat(3,minmax(0,1fr))] md:p-1", day === today && "bg-pl-rose-soft")}>
              <div>
                <p className="text-sm font-semibold text-pl-prune">{DAY_NAMES[d]}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{formatDate(day)}</p>
              </div>
              {MEALS.map((meal, m) => (
                <label key={meal} className="block min-w-0 space-y-1">
                  <span className="text-xs font-medium text-muted-foreground md:sr-only">{meal}</span>
                  <AutoText id={`${week}-m_${d}_${m}`} rows={1} label={`${DAY_NAMES[d]}, ${meal.toLowerCase()}`} value={text(`m_${d}_${m}`)} onSave={(value) => setDoc({ [`m_${d}_${m}`]: value })} className="bg-card" />
                </label>
              ))}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Collection
          kind="ingredient"
          title="Mes ingrédients"
          tone="lilas"
          icon={<CookingPot />}
          delay={1}
          description="Ce qu'il faut pour les menus de la semaine, et ce que j'ai déjà"
          fields={INGREDIENT_FIELDS}
          filter={(data) => data.week === week}
          defaults={{ week, unit: "pièce", aisle: "Épicerie" } as Data}
          addLabel="Nouvel ingrédient"
          empty="Aucun ingrédient pour cette semaine."
        />

        <Card title="Liste de courses" tone="jaune" icon={<ShoppingBasket />} delay={2} description="Seulement ce qui manque, regroupé et trié par rayon">
          <div className="space-y-3">
            {rows.length === 0 ? (
              <EmptyState>Rien à acheter : ajoutez des ingrédients, ou tout est déjà en stock.</EmptyState>
            ) : (
              <ul className="space-y-2">
                {rows.map((row, i) => (
                  <li key={row.key} className="space-y-2">
                    {row.aisle !== rows[i - 1]?.aisle && <p className="pt-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{row.aisle}</p>}
                    <div className={cn("flex items-center gap-3 rounded-xl border bg-card p-2.5", row.bought && "bg-muted/50")}>
                      <Check checked={row.bought} onChange={(checked) => row.ids.forEach((id) => patch(id, { bought: checked }))} label={`« ${row.name} » acheté`} />
                      <p className={cn("min-w-0 flex-1 text-sm font-medium break-words", row.bought && "text-muted-foreground line-through")}>{row.name}</p>
                      <Chip tone="lilas">
                        {formatNumber(row.qty)} {row.unit}
                      </Chip>
                      {row.cost > 0 && <span className="shrink-0 text-sm tabular-nums">{formatEuros(row.cost)}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-3 items-end gap-3 rounded-xl bg-pl-jaune-soft p-3 text-sm text-pl-prune">
              <label className="block space-y-1 font-medium">
                Budget (€)
                <AutoText id={`${week}-budget`} rows={1} label="Budget des courses" placeholder="—" value={text("budget")} onSave={(budget) => setDoc({ budget })} className="bg-card" />
              </label>
              <p>
                <span className="block text-xs">Dépensé</span>
                <span className="font-display text-xl font-semibold tabular-nums">{formatEuros(spent)}</span>
              </p>
              <p>
                <span className="block text-xs">Reste</span>
                <span className={cn("font-display text-xl font-semibold tabular-nums", limit !== null && limit * 100 < spent && "text-destructive")}>{limit === null ? "—" : formatEuros(Math.round(limit * 100) - spent)}</span>
              </p>
            </div>
            <Button
              variant="outline"
              disabled={spent === 0 || !!doc.budget_op}
              onClick={async () => {
                const ok = await confirm({
                  title: "Reporter ces courses dans mon budget ?",
                  description: `${formatEuros(spent)} seront ajoutés à mon budget, en « Courses et repas ». Les courses de cette semaine ne peuvent être reportées qu'une seule fois.`,
                  confirmLabel: "Reporter",
                })
                if (!ok) return
                const id = put(OPERATION_KIND, { label: `Courses de la semaine du ${formatDate(week)}`, amount: spent, category: "Courses et repas", date: today >= week && today <= addDays(week, 6) ? today : addDays(week, 6), status: "Réalisé" })
                setDoc({ budget_op: id })
                toast.success("Dépense reportée dans mon budget.")
              }}
            >
              <Wallet /> {doc.budget_op ? "Dépense déjà reportée dans mon budget" : "Reporter la dépense dans mon budget"}
            </Button>
            <label className="block space-y-1.5 text-sm font-medium">
              À préparer à l&apos;avance
              <AutoText id={`${week}-prep`} rows={2} label="À préparer à l'avance" value={text("prep")} onSave={(prep) => setDoc({ prep })} />
            </label>
          </div>
        </Card>
      </div>
    </div>
  )
}

/** Suite de questions ouvertes d'une fiche : un libellé, une zone de texte enregistrée d'elle-même. */
function Prompts({ prefix, fields, doc, setDoc, columns }: { prefix: string; fields: readonly (readonly [string, string])[]; doc: Partial<Weekly>; setDoc: (partial: Weekly) => void; columns?: boolean }) {
  return (
    <div className={cn("grid gap-4", columns && "md:grid-cols-2")}>
      {fields.map(([key, label]) => (
        <label key={key} className="block space-y-1.5 text-sm font-medium">
          {label}
          <AutoText id={`${prefix}-${key}`} rows={3} label={label} value={doc[key] as string | undefined} onSave={(value) => setDoc({ [key]: value })} />
        </label>
      ))}
    </div>
  )
}

const PRAYER_FIELDS: Field[] = [
  { key: "intention", label: "Personne ou intention", required: true },
  { key: "date", label: "Date", type: "date" },
  { key: "answer", label: "Réponse ou évolution", type: "long", list: true },
  { key: "review", label: "À revoir le", type: "date" },
  { key: "done", label: "Exaucée ou confiée", type: "check" },
]

export function SpiritPage() {
  const { week, today, nav } = useWeekNav()
  const [doc, setDoc] = useDoc<Weekly>("spirit", week)
  return (
    <div className="space-y-5">
      <PageHeader title="Ma vie spirituelle" subtitle="Un passage à méditer, une prière et un geste concret pour cette semaine.">
        {nav}
      </PageHeader>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Ma lecture" tone="lilas" icon={<BookOpenText />}>
          <Prompts prefix={`${week}-spirit`} doc={doc} setDoc={setDoc} fields={[["reference", "Texte ou référence"], ["phrase", "Une phrase à retenir"], ["meaning", "Ce que je comprends de ce passage"]]} />
        </Card>
        <Card title="Mes gratitudes" tone="jaune" icon={<Sparkles />} delay={1}>
          <Prompts prefix={`${week}-spirit`} doc={doc} setDoc={setDoc} fields={[["joy", "Un moment de joie"], ["person", "Une personne"], ["lesson", "Une leçon reçue"], ["live", "Comment vivre ce que j'ai appris ?"]]} />
        </Card>
      </div>
      <Collection
        kind="prayer"
        title="Mes sujets de prière"
        tone="rose"
        icon={<HandHeart />}
        delay={2}
        fields={PRAYER_FIELDS}
        doneKey="done"
        defaults={{ date: today } as Data}
        addLabel="Nouvelle intention"
        empty="Aucune intention notée pour le moment."
        sort={(a, b) => Number(!!a.done) - Number(!!b.done) || String(b.date ?? "").localeCompare(String(a.date ?? ""))}
      />
    </div>
  )
}

const PROTECTED = ["Repos", "Famille et amis", "Vie de couple", "Loisir ou découverte", "Développement personnel"] as const

export function PersonalPage() {
  const { week, nav } = useWeekNav()
  const [doc, setDoc] = useDoc<Weekly>("personal", week)
  const text = (key: string) => (doc[key] as string | undefined) ?? ""
  return (
    <div className="space-y-5">
      <PageHeader title="Ma vie personnelle" subtitle="Quelle place ai-je envie de réserver à mes proches, à mon repos et à ce que j'aime faire ?">
        {nav}
      </PageHeader>
      <Card title="Les moments que je veux protéger" tone="rose" icon={<HeartHandshake />}>
        <ul className="space-y-3">
          {PROTECTED.map((label, i) => (
            <li key={label} className="grid items-center gap-2 rounded-xl border bg-card p-3 md:grid-cols-[auto_11rem_minmax(0,2fr)_minmax(0,1fr)]">
              <Check checked={!!doc[`p_${i}_done`]} onChange={(checked) => setDoc({ [`p_${i}_done`]: checked })} label={`« ${label} » fait`} />
              <p className="text-sm font-semibold text-pl-prune">{label}</p>
              <AutoText id={`${week}-p_${i}_plan`} rows={1} label={`Ce que je prévois, ${label.toLowerCase()}`} placeholder="Ce que je prévois" value={text(`p_${i}_plan`)} onSave={(value) => setDoc({ [`p_${i}_plan`]: value })} />
              <AutoText id={`${week}-p_${i}_when`} rows={1} label={`Jour et heure, ${label.toLowerCase()}`} placeholder="Jour et heure" value={text(`p_${i}_when`)} onSave={(value) => setDoc({ [`p_${i}_when`]: value })} />
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Ce dont j'ai besoin" tone="sauge" icon={<Sparkles />} delay={1}>
          <Prompts prefix={`${week}-personal`} doc={doc} setDoc={setDoc} columns fields={[["energy", "Ce qui me donne de l'énergie"], ["tiring", "Ce qui me fatigue"], ["limit", "Une limite à poser"], ["request", "Une demande à formuler"]]} />
        </Card>
        <Card title="Une conversation qui compte" tone="lilas" icon={<HeartHandshake />} delay={2} description="Que s'est-il passé ? Qu'ai-je ressenti ? Qu'est-ce que j'aimerais demander clairement ?">
          <AutoText id={`${week}-talk`} rows={8} label="Une conversation qui compte" value={text("talk")} onSave={(talk) => setDoc({ talk })} />
        </Card>
      </div>
    </div>
  )
}

const JOURNAL_PROMPTS = [
  ["moment", "Le moment que je veux garder"],
  ["felt", "Ce que j'ai ressenti et ce dont j'avais besoin"],
  ["leave", "Une chose que je peux laisser derrière moi"],
  ["tomorrow", "Demain, je commence par…"],
] as const

export function JournalPage() {
  const today = useToday()
  const [picked, setPicked] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const day = picked ?? today
  const [doc, setDoc] = useDoc<Weekly>("journal", day)
  const found = searchJournal(useItems<Record<string, unknown>>("journal"), query, formatDate)

  return (
    <div className="space-y-5">
      <PageHeader title="Mon journal personnel" subtitle="Je peux commencer par une seule phrase, puis écrire librement. Cette page m'appartient.">
        <PeriodNav unit="Jour" label={formatDate(day)} onPrev={() => setPicked(addDays(day, -1))} onNext={() => setPicked(addDays(day, 1))} onReset={day !== today && (() => setPicked(null))} />
      </PageHeader>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
        <Card
          title={formatLong(day).replace(/^./, (c) => c.toUpperCase())}
          tone="rose"
          icon={<BookHeart />}
          actions={
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Humeur
              <NativeSelect aria-label="Mon humeur" value={(doc.mood as string | undefined) ?? ""} onChange={(e) => setDoc({ mood: e.target.value })} className="w-40">
                <option value="">À choisir</option>
                {MOODS.map((mood) => (
                  <option key={mood}>{mood}</option>
                ))}
              </NativeSelect>
            </label>
          }
        >
          <div className="space-y-4">
            <Prompts prefix={`${day}-journal`} doc={doc} setDoc={setDoc} fields={JOURNAL_PROMPTS.slice(0, 2)} />
            <div className="space-y-2">
              <p className="text-sm font-medium">Trois choses pour lesquelles je suis reconnaissante</p>
              {[0, 1, 2].map((i) => (
                <AutoText key={i} id={`${day}-g_${i}`} rows={1} label={`Gratitude ${i + 1}`} placeholder={`0${i + 1}`} value={doc[`g_${i}`] as string | undefined} onSave={(value) => setDoc({ [`g_${i}`]: value })} />
              ))}
            </div>
            <Prompts prefix={`${day}-journal`} doc={doc} setDoc={setDoc} columns fields={JOURNAL_PROMPTS.slice(2)} />
          </div>
        </Card>

        <Card title="Retrouver une page" tone="lilas" icon={<Search />} delay={1} description="Par mot-clé ou par date (jj/mm/aaaa)">
          <div className="space-y-3">
            <Input aria-label="Rechercher dans mon journal" placeholder="Rechercher…" value={query} onChange={(e) => setQuery(e.target.value)} className="bg-card" />
            {query.trim() &&
              (found.length === 0 ? (
                <EmptyState>Aucune page ne correspond.</EmptyState>
              ) : (
                <ul className="space-y-2">
                  {found.slice(0, 30).map((page) => (
                    <li key={page.id}>
                      <button
                        type="button"
                        onClick={() => setPicked(String(page.data.key))}
                        className="w-full rounded-xl border bg-card p-2.5 text-left outline-none transition-colors hover:border-pl-rose focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <span className="block text-sm font-semibold text-pl-prune tabular-nums">{formatDate(String(page.data.key))}</span>
                        <span className="line-clamp-2 text-xs break-words text-muted-foreground">{String(page.data.moment ?? page.data.felt ?? page.data.g_0 ?? "")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
