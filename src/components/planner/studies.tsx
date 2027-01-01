"use client"

import { BookOpenCheck, Calculator, ClipboardList, Eye, FileStack, GraduationCap, NotebookPen, Pause, Play, RotateCcw, Save, Timer as TimerIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { addDays } from "@/lib/planner/dates"
import { formatNumber, parseNumber, type Field } from "@/lib/planner/fields"
import type { Data } from "@/lib/planner/store"
import { average, DEFAULT_LODE, EXAM_STATUSES, parseGrade, type Exam } from "@/lib/planner/studies"
import { elapsed, formatClock, isRunning, newTimer, pause, remaining, start, type Timer } from "@/lib/planner/timer"
import { Collection } from "./collection"
import { useDoc, useItems, usePlanner, useToday } from "./data"
import { useNow } from "./ritual"
import { AutoText, Card, Chip, EmptyState, ItemDialog, PageHeader, Stat } from "./ui"

export const EXAM_KIND = "exam"
export const SESSION_KIND = "session"

const EXAM_FIELDS: Field[] = [
  { key: "subject", label: "Matière", required: true, placeholder: "Ex. Data Science with Python" },
  { key: "status", label: "Statut", type: "select", options: EXAM_STATUSES, required: true },
  { key: "cfu", label: "CFU", type: "number", hint: "Crédits universitaires italiens." },
  { key: "grade", label: "Note /30", hint: "« 30L » pour 30 e lode.", placeholder: "Ex. 28 ou 30L" },
  { key: "target", label: "Note visée", placeholder: "30 e lode" },
  { key: "semester", label: "Semestre" },
  { key: "enroll_by", label: "Date limite d'inscription", type: "date" },
  { key: "date", label: "Date de l'examen", type: "date" },
  { key: "time", label: "Heure", type: "time" },
  { key: "format", label: "Format de l'épreuve", placeholder: "Écrit, oral, projet…" },
  { key: "materials", label: "Supports", type: "long", list: true },
]
const STEP_FIELDS: Field[] = [
  { key: "step", label: "Document ou démarche", required: true },
  { key: "deadline", label: "Échéance", type: "date" },
  { key: "next", label: "Prochaine action" },
  { key: "done", label: "Fait", type: "check" },
]

type Studies = { semester: string; session: string; lode: string }

export function UniversityPage() {
  const exams = useItems<Exam>(EXAM_KIND).map((e) => e.data)
  const [doc, setDoc] = useDoc<Studies>("studies", "studies")
  const lode = parseNumber(doc.lode ?? "") ?? DEFAULT_LODE
  const stats = average(exams, lode)

  return (
    <div className="space-y-5">
      <PageHeader title="Université et examens" subtitle="Data Science for Economics, Business and Finance · objectif par matière : 30 e lode.">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Semestre
          <AutoText id="studies-semester" rows={1} label="Semestre" placeholder="à préciser" value={doc.semester} onSave={(semester) => setDoc({ semester })} className="w-36 bg-card" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Session
          <AutoText id="studies-session" rows={1} label="Session" placeholder="à préciser" value={doc.session} onSave={(session) => setDoc({ session })} className="w-36 bg-card" />
        </label>
      </PageHeader>

      <div className="pl-rise grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Moyenne sur 30" value={stats.average === null ? "—" : formatNumber(stats.average)} tone="lilas" hint={stats.average === null ? "Aucun examen validé et noté" : "Examens validés et notés"} />
        <Stat label="CFU validés" value={formatNumber(stats.validatedCfu)} tone="sauge" hint="Crédits des examens validés" />
        <Stat label="Mentions 30 e lode" value={stats.lodes} tone="jaune" hint="Notées « 30L »" />
        <Stat label="Mon objectif personnel" value="110/110 e lode" tone="rose" hint="Au diplôme" />
      </div>

      <Collection
        kind={EXAM_KIND}
        title="Mes examens"
        tone="lilas"
        icon={<GraduationCap />}
        description="Les dates d'inscription et d'épreuve apparaissent dans mon calendrier"
        fields={EXAM_FIELDS}
        defaults={{ status: "Prévu" }}
        addLabel="Nouvelle matière"
        empty="Aucune matière pour le moment. Ajoutez vos examens du semestre."
        sort={(a, b) => String(a.date ?? "9999").localeCompare(String(b.date ?? "9999"))}
        csv="examens"
        extra={(exam) => {
          const grade = parseGrade(exam.data.grade as string, lode)
          return exam.data.grade ? (
            <span className="shrink-0 rounded-lg bg-pl-jaune-soft px-2.5 py-1 text-sm font-semibold text-pl-prune tabular-nums" title={grade ? undefined : "Note illisible : elle ne compte pas dans la moyenne"}>
              {grade ? (grade.lode ? "30L" : formatNumber(grade.value)) : "?"}
            </span>
          ) : null
        }}
      />

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Ma moyenne pondérée" tone="sauge" icon={<Calculator />} delay={1} description="Suivi personnel : ce calcul ne prédit pas la note finale du diplôme">
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Chaque note est multipliée par ses CFU ; la somme des produits est divisée par le total des CFU correspondants. Seuls les examens validés et notés comptent.
            </p>
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[
                ["Somme des produits", stats.cfu ? formatNumber(stats.products) : "—"],
                ["CFU pris en compte", stats.cfu ? formatNumber(stats.cfu) : "—"],
                ["Moyenne sur 30", stats.average === null ? "—" : formatNumber(stats.average)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-pl-sauge-soft p-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-display text-2xl font-semibold text-pl-prune tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <label className="flex flex-wrap items-center gap-2 text-sm">
              Un 30 e lode compte pour
              <AutoText id="studies-lode" rows={1} label="Valeur d'un 30 e lode dans la moyenne" placeholder={String(DEFAULT_LODE)} value={doc.lode} onSave={(value) => setDoc({ lode: value })} className="w-20" />
              dans la moyenne.
            </label>
          </div>
        </Card>

        <Collection
          kind="admin_step"
          title="Mes démarches"
          tone="jaune"
          icon={<FileStack />}
          delay={2}
          description="Documents, inscriptions et échéances administratives"
          fields={STEP_FIELDS}
          doneKey="done"
          addLabel="Nouvelle démarche"
          empty="Aucune démarche en cours."
          sort={(a, b) => String(a.deadline ?? "9999").localeCompare(String(b.deadline ?? "9999"))}
        />
      </div>
    </div>
  )
}

const SESSION_FIELDS: Field[] = [
  { key: "course", label: "Cours et chapitre", required: true },
  { key: "date", label: "Date", type: "date", required: true },
  { key: "pages", label: "Pages ou diapositives" },
  { key: "planned", label: "Durée prévue (min)", type: "number" },
  { key: "actual", label: "Durée réelle (min)", type: "number", hint: "Pauses déduites." },
  { key: "question", label: "Question à savoir résoudre sans aide", type: "long", list: true },
  { key: "understand", label: "Comprendre : je définis les termes et j'explique chaque symbole", type: "check", list: false },
  { key: "recall", label: "Restituer : je ferme le cours et je reconstruis le raisonnement", type: "check", list: false },
  { key: "apply", label: "Appliquer : je résous un exercice ou j'exécute le code, puis j'interprète", type: "check", list: false },
  { key: "correct", label: "Me corriger : je compare au corrigé et je repère la première erreur", type: "check", list: false },
  { key: "answer", label: "Ma réponse sans le cours", type: "long" },
  { key: "grade", label: "Note de l'exercice /30", type: "number", hint: "Note d'entraînement, tenue à part de mes examens." },
  { key: "retry", label: "Prochain essai", type: "date" },
]
const CARD_FIELDS: Field[] = [
  { key: "question", label: "Question", required: true },
  { key: "type", label: "Type", type: "select", options: ["Cours", "Python", "R", "Oral"], required: true },
  { key: "course", label: "Cours" },
  { key: "solution", label: "Corrigé", type: "long" },
  { key: "code", label: "Code (Python ou R)", type: "long" },
  { key: "output", label: "Sortie attendue", type: "long" },
  { key: "meaning", label: "Interprétation", type: "long" },
]
const MISTAKE_FIELDS: Field[] = [
  { key: "mistake", label: "Mon erreur", required: true },
  { key: "why", label: "Pourquoi je l'ai faite", type: "long", list: true },
  { key: "fix", label: "Comment la corriger", type: "long", list: true },
  { key: "retry", label: "À refaire le", type: "date" },
  { key: "done", label: "Refaite sans erreur", type: "check" },
]

const TIMER_KEY = "planner-study"
function storedTimer(): Timer {
  try {
    const saved = JSON.parse(localStorage.getItem(TIMER_KEY) ?? "null") as Timer | null
    if (saved && saved.total > 0) return saved
  } catch {
    // Mémoire du navigateur indisponible : le minuteur repart de zéro.
  }
  return newTimer(45)
}

/** Minuteur réglable d'une séance : pause, reprise, et temps étudié (pauses déduites) reporté dans la séance. */
function StudyTimer() {
  const today = useToday()
  const { put } = usePlanner()
  const [timer, setTimer] = useState(storedTimer)
  const [saving, setSaving] = useState(false)
  const update = (next: Timer) => {
    setTimer(next)
    try {
      localStorage.setItem(TIMER_KEY, JSON.stringify(next))
    } catch {
      // Sans mémoire du navigateur, le minuteur reste valable jusqu'au rechargement.
    }
  }
  const running = isRunning(timer)
  const now = useNow(running)
  const spent = elapsed(timer, now)
  const left = remaining(timer, now)
  const minutes = Math.round(spent / 60)

  return (
    <Card title="Ma séance de révision" tone="rose" icon={<TimerIcon />} description="À la fin de cette séance, quelle question dois-je savoir résoudre sans aide ni notes ?">
      <div className="flex flex-wrap items-center gap-4">
        <p role="timer" aria-label="Temps restant" className={`font-display text-5xl font-semibold tabular-nums ${left === 0 ? "text-pl-sauge" : "text-pl-prune"}`}>
          {formatClock(left)}
        </p>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {running ? (
              <Button onClick={() => update(pause(timer, Date.now()))}>
                <Pause /> Pause
              </Button>
            ) : (
              <Button disabled={left === 0} onClick={() => update(start(timer, Date.now()))}>
                <Play /> {spent > 0 ? "Reprendre" : "Démarrer"}
              </Button>
            )}
            <Button variant="outline" disabled={spent === 0} onClick={() => update(newTimer(timer.total / 60))}>
              <RotateCcw /> Remettre à zéro
            </Button>
            <Button variant="outline" disabled={spent < 60} onClick={() => setSaving(true)}>
              <Save /> Enregistrer la séance
            </Button>
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Durée prévue
            <Input
              aria-label="Durée prévue, en minutes"
              inputMode="numeric"
              disabled={running || spent > 0}
              value={timer.total / 60}
              onChange={(e) => {
                const value = Number(e.target.value.replace(/\D/g, ""))
                update(newTimer(Math.min(240, Math.max(1, value || 1))))
              }}
              className="w-20 bg-card"
            />
            min · étudié : <span className="font-medium text-foreground tabular-nums">{formatClock(spent)}</span>
          </label>
        </div>
      </div>
      <ItemDialog
        open={saving}
        onClose={() => setSaving(false)}
        title="Enregistrer la séance"
        fields={SESSION_FIELDS}
        initial={{ date: today, planned: timer.total / 60, actual: minutes }}
        onSubmit={(values) => {
          put(SESSION_KIND, values)
          update(newTimer(timer.total / 60))
          toast.success("Séance enregistrée.")
        }}
      />
    </Card>
  )
}

type Flashcard = { question: string; type: string; course?: string; solution?: string; code?: string; output?: string; meaning?: string }

/** Entraînement : une question à la fois ; le corrigé ne s'affiche qu'après ma réponse. */
function Practice() {
  const cards = useItems<Flashcard>("card")
  const { put } = usePlanner()
  const today = useToday()
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState("")
  const [revealed, setRevealed] = useState(false)
  const card = cards.length ? cards[index % cards.length]! : null
  const next = () => {
    setIndex((i) => i + 1)
    setAnswer("")
    setRevealed(false)
  }

  return (
    <Card title="Mon entraînement" tone="lilas" icon={<BookOpenCheck />} delay={1} description={cards.length ? `Question ${(index % cards.length) + 1} sur ${cards.length}` : "Une question à la fois"}>
      {!card ? (
        <EmptyState>Ajoutez des questions avec leur corrigé ci-dessous pour vous entraîner.</EmptyState>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="lilas">{card.data.type}</Chip>
            {card.data.course && <Chip tone="sauge">{card.data.course}</Chip>}
          </div>
          <p className="font-display text-lg font-semibold text-pl-prune">{card.data.question}</p>
          <Textarea aria-label="Ma réponse sans le cours" placeholder="Ma réponse, sans le cours…" rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} disabled={revealed} className="bg-card" />
          {!revealed ? (
            <Button disabled={!answer.trim()} onClick={() => setRevealed(true)}>
              <Eye /> Dévoiler le corrigé
            </Button>
          ) : (
            <div className="pl-pop space-y-3 rounded-xl bg-pl-sauge-soft p-3 text-sm">
              {(
                [
                  ["Corrigé", card.data.solution, false],
                  ["Code", card.data.code, true],
                  ["Sortie attendue", card.data.output, true],
                  ["Interprétation", card.data.meaning, false],
                ] as const
              ).map(([label, text, mono]) =>
                text ? (
                  <div key={label}>
                    <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{label}</p>
                    <p className={mono ? "overflow-x-auto rounded-lg bg-card p-2 font-mono text-xs whitespace-pre" : "break-words whitespace-pre-line"}>{text}</p>
                  </div>
                ) : null
              )}
              {!card.data.solution && !card.data.code && <p className="text-muted-foreground">Aucun corrigé enregistré pour cette question.</p>}
              <div className="flex flex-wrap gap-2">
                <Button onClick={next}>C&apos;est acquis, question suivante</Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    put("mistake", { mistake: card.data.question, why: answer.trim(), fix: card.data.solution ?? null, retry: addDays(today, 2), done: false })
                    toast.success("Ajoutée à mon carnet d'erreurs, à refaire dans deux jours.")
                    next()
                  }}
                >
                  À revoir : l&apos;ajouter à mon carnet
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

export function RevisionsPage() {
  const today = useToday()
  const due = useItems<{ retry?: string; done?: boolean }>("mistake").filter((m) => !m.data.done && m.data.retry && m.data.retry <= today).length
  return (
    <div className="space-y-5">
      <PageHeader title="Mes révisions" subtitle="Comprendre, restituer, appliquer, me corriger : une question à la fois." />
      <div className="grid gap-5 xl:grid-cols-2">
        <StudyTimer />
        <Practice />
      </div>
      <Collection
        kind={SESSION_KIND}
        title="Mes séances"
        tone="sauge"
        icon={<ClipboardList />}
        delay={2}
        description="Chapitre, pages, temps prévu et temps réel"
        fields={SESSION_FIELDS}
        defaults={{ date: today } as Data}
        addLabel="Nouvelle séance"
        empty="Aucune séance enregistrée. Lancez le minuteur ou ajoutez une séance."
        sort={(a, b) => String(b.date ?? "").localeCompare(String(a.date ?? ""))}
        csv="seances-de-revision"
      />
      <div className="grid gap-5 xl:grid-cols-2">
        <Collection
          kind="mistake"
          title="Mon carnet d'erreurs"
          tone="rose"
          icon={<NotebookPen />}
          delay={3}
          description={due ? `${due} erreur${due > 1 ? "s" : ""} à refaire aujourd'hui` : "Mon erreur, sa cause, sa correction et la date du prochain essai"}
          fields={MISTAKE_FIELDS}
          doneKey="done"
          addLabel="Nouvelle erreur"
          empty="Aucune erreur notée. Tant mieux, ou pas encore !"
          sort={(a, b) => Number(!!a.done) - Number(!!b.done) || String(a.retry ?? "9999").localeCompare(String(b.retry ?? "9999"))}
          csv="carnet-d-erreurs"
        />
        <Collection
          kind="card"
          title="Mes questions d'entraînement"
          tone="jaune"
          icon={<BookOpenCheck />}
          delay={4}
          description="Pour Python et R : le code, la sortie attendue et son interprétation"
          fields={CARD_FIELDS}
          defaults={{ type: "Cours" }}
          addLabel="Nouvelle question"
          empty="Aucune question. Ajoutez-en une avec son corrigé."
        />
      </div>
    </div>
  )
}
