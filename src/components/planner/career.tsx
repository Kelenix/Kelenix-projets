"use client"

import { Award, BellRing, BriefcaseBusiness, ClipboardCheck, FolderGit2, ListPlus, Wrench } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import type { Field } from "@/lib/planner/fields"
import { APPLICATION_STATUSES, needsFollowUp, SKILL_LEVELS, SUGGESTED_SKILLS } from "@/lib/planner/studies"
import { Collection } from "./collection"
import { useDoc, useItems, usePlanner, useToday } from "./data"
import { useTaskActions } from "./tasks"
import { AutoText, Card, Check, Chip, PageHeader } from "./ui"

const SKILL_FIELDS: Field[] = [
  { key: "exercise", label: "Exercice", required: true },
  { key: "tool", label: "Outil", type: "select", options: ["Python", "R", "SQL", "Excel", "Autre"], required: true },
  { key: "level", label: "Niveau", type: "select", options: SKILL_LEVELS, required: true },
  { key: "proof", label: "Preuve ou lien", type: "url" },
  { key: "project", label: "Réalisation liée" },
]
const PROJECT_FIELDS: Field[] = [
  { key: "title", label: "Projet", required: true },
  { key: "question", label: "Question métier", type: "long", list: true },
  { key: "source", label: "Source des données", type: "long" },
  { key: "cleaning", label: "Nettoyage à effectuer", type: "long" },
  { key: "method", label: "Méthode et justification", type: "long" },
  { key: "result", label: "Résultat et limites", type: "long", list: true },
  { key: "repo", label: "Lien du dépôt", type: "url" },
  { key: "slides", label: "Lien de la présentation", type: "url" },
  { key: "reproducible", label: "Reproductible : le fichier d'instructions relance le code depuis le début", type: "check", list: false },
  { key: "shareable", label: "Confidentialité : je peux partager les données, le dépôt ne contient aucun secret", type: "check", list: false },
  { key: "published", label: "Publié", type: "check" },
]

export function DataSciencePage() {
  const { put } = usePlanner()
  const skills = useItems("skill")
  return (
    <div className="space-y-5">
      <PageHeader title="Data science et portfolio" subtitle="Pour chaque compétence, je garde un exemple de travail que je peux montrer et expliquer en entretien." />
      <Collection
        kind="skill"
        title="Ce que je sais faire seule"
        tone="lilas"
        icon={<Wrench />}
        description="Python, R, SQL et Excel : un exercice, un niveau d'autonomie, une preuve"
        fields={SKILL_FIELDS}
        defaults={{ level: "À évaluer", tool: "Python" }}
        addLabel="Nouvel exercice"
        empty="Aucun exercice pour le moment."
        sort={(a, b) => String(a.tool).localeCompare(String(b.tool))}
        csv="competences"
      >
        {skills.length === 0 && (
          <Button variant="outline" onClick={() => SUGGESTED_SKILLS.forEach((s) => put("skill", { ...s, level: "À évaluer" }))}>
            <ListPlus /> Ajouter les quatre exercices proposés
          </Button>
        )}
      </Collection>
      <Collection
        kind="ds_project"
        title="Mes projets"
        tone="sauge"
        icon={<FolderGit2 />}
        delay={1}
        description="De la question à la conclusion. Avant de publier : reproductibilité et confidentialité."
        fields={PROJECT_FIELDS}
        addLabel="Nouveau projet"
        empty="Aucun projet. Idée : à partir de réservations d'hôtels, comparer les taux d'annulation par canal, en précisant le nombre de réservations de chaque groupe et les limites de la comparaison."
        extra={(p) => (p.data.published ? null : <Chip tone={p.data.reproducible && p.data.shareable ? "sauge" : "jaune"}>{p.data.reproducible && p.data.shareable ? "Prêt à publier" : "À vérifier avant de publier"}</Chip>)}
      />
    </div>
  )
}

const APPLICATION_FIELDS: Field[] = [
  { key: "role", label: "Entreprise et poste", required: true },
  { key: "type", label: "Type", type: "select", options: ["Stage", "Emploi"], required: true },
  { key: "status", label: "Statut", type: "select", options: APPLICATION_STATUSES, required: true },
  { key: "sent", label: "Envoi le", type: "date" },
  { key: "follow_up", label: "Relance le", type: "date" },
  { key: "offer", label: "Lien de l'offre", type: "url" },
  { key: "contact", label: "Contact" },
  { key: "cv", label: "CV envoyé", placeholder: "Ex. CV data analyst, version mars" },
  { key: "interviews", label: "Entretiens", type: "long", list: true },
]
const CERT_FIELDS: Field[] = [
  { key: "name", label: "Formation ou certificat", required: true },
  { key: "skill", label: "Compétence visée" },
  { key: "target", label: "Date cible", type: "date" },
  { key: "result", label: "Lien ou résultat" },
  { key: "done", label: "Obtenu", type: "check" },
]
const FILE_CHECKS = [
  ["cv", "CV", "J'adapte le titre, les compétences et les projets au poste visé."],
  ["letter", "Lettre et profil", "Je relie un besoin de l'entreprise à une expérience précise."],
  ["portfolio", "Portfolio", "Je vérifie les liens et je prépare une explication de mon projet."],
] as const

type Career = { role: string; availability: string; question: string; cv: boolean; letter: boolean; portfolio: boolean }

export function CareerPage() {
  const today = useToday()
  const [doc, setDoc] = useDoc<Career>("career", "career")
  const { actions } = useTaskActions()
  const due = useItems<{ status?: string; follow_up?: string }>("application").filter((a) => needsFollowUp(a.data, today)).length

  return (
    <div className="space-y-5">
      <PageHeader title="Carrière et candidatures" subtitle="Je cible un poste ou un stage et je choisis une réalisation qui montre la compétence demandée.">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Poste recherché
          <AutoText id="career-role" rows={1} label="Poste recherché" placeholder="à préciser" value={doc.role} onSave={(role) => setDoc({ role })} className="w-44 bg-card" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Disponibilité
          <AutoText id="career-availability" rows={1} label="Disponibilité" placeholder="à préciser" value={doc.availability} onSave={(availability) => setDoc({ availability })} className="w-36 bg-card" />
        </label>
      </PageHeader>

      {due > 0 && (
        <p role="status" className="pl-rise flex items-center gap-2 rounded-2xl bg-pl-jaune-soft p-3 text-sm font-medium text-pl-prune">
          <BellRing className="size-4 shrink-0" /> {due} candidature{due > 1 ? "s" : ""} à relancer aujourd&apos;hui.
        </p>
      )}

      <Collection
        kind="application"
        title="Mes candidatures"
        tone="rose"
        icon={<BriefcaseBusiness />}
        description="Stages et emplois : l'offre, le CV envoyé, les contacts, les entretiens et les relances"
        fields={APPLICATION_FIELDS}
        defaults={{ status: "À préparer", type: "Stage" }}
        addLabel="Nouvelle candidature"
        empty="Aucune candidature pour le moment."
        sort={(a, b) => String(a.follow_up ?? a.sent ?? "9999").localeCompare(String(b.follow_up ?? b.sent ?? "9999"))}
        csv="candidatures"
        extra={(a) => (needsFollowUp(a.data, today) ? <Chip tone="jaune">À relancer</Chip> : null)}
        actions={(a) => (
          <DropdownMenuItem
            onSelect={() => {
              actions.add(`Relancer : ${String(a.data.role)}`, { date: (a.data.follow_up as string | null) ?? today, domain: "Carrière" })
              toast.success("Relance ajoutée à mes tâches.")
            }}
          >
            <BellRing /> Créer la tâche de relance
          </DropdownMenuItem>
        )}
      />

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Mon dossier" tone="sauge" icon={<ClipboardCheck />} delay={1} description="À vérifier avant chaque envoi">
          <ul className="space-y-2">
            {FILE_CHECKS.map(([key, label, text]) => (
              <li key={key} className="flex items-start gap-3 rounded-xl border bg-card p-3">
                <Check checked={!!doc[key]} onChange={(checked) => setDoc({ [key]: checked })} label={`${label} vérifié`} />
                <p className="text-sm">
                  <span className="font-semibold text-pl-prune">{label}</span> · {text}
                </p>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" size="sm" disabled={!doc.cv && !doc.letter && !doc.portfolio} onClick={() => setDoc({ cv: false, letter: false, portfolio: false })}>
              Tout décocher pour le prochain envoi
            </Button>
          </div>
          <label className="mt-4 block space-y-1.5 text-sm font-medium">
            La question que je poserai en entretien
            <AutoText id="career-question" rows={2} label="La question que je poserai en entretien" value={doc.question} onSave={(question) => setDoc({ question })} />
          </label>
        </Card>
        <Collection
          kind="certification"
          title="Formations et certifications"
          tone="jaune"
          icon={<Award />}
          delay={2}
          fields={CERT_FIELDS}
          doneKey="done"
          addLabel="Nouvelle formation"
          empty="Aucune formation suivie pour le moment."
          sort={(a, b) => String(a.target ?? "9999").localeCompare(String(b.target ?? "9999"))}
        />
      </div>
    </div>
  )
}
