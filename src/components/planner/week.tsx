"use client"

import { CalendarRange, Handshake, LifeBuoy } from "lucide-react"
import { useState } from "react"
import { timeLabel } from "@/lib/planner/calendar"
import { addDays, DAY_NAMES, formatDate, formatWeek, weekDays, weekStart } from "@/lib/planner/dates"
import { cn } from "@/lib/utils"
import { useOccurrences } from "./calendar"
import { useDoc, useToday } from "./data"
import { AutoText, Card, Check, PageHeader, PeriodNav } from "./ui"

const PARTS = ["Matin", "Après-midi", "Soir"] as const
const COMMITMENTS = ["Études", "Projet", "Temps pour moi"] as const

/** Fiche d'une semaine : cases de l'agenda (`a_jour_moment`), engagements (`e_n_…`) et rattrapage. */
type Week = Record<string, string | boolean | number>

/** Semaine choisie, à partir du jour courant. */
export function useWeekNav() {
  const today = useToday()
  const [picked, setPicked] = useState<string | null>(null)
  const week = weekStart(picked ?? today)
  const nav = (
    <PeriodNav
      unit="Semaine"
      label={formatWeek(week)}
      onPrev={() => setPicked(addDays(week, -7))}
      onNext={() => setPicked(addDays(week, 7))}
      onReset={week !== weekStart(today) && (() => setPicked(null))}
    />
  )
  return { week, days: weekDays(week), today, nav }
}

export function WeekPage() {
  const { week, days, today, nav } = useWeekNav()
  const [doc, setDoc] = useDoc<Week>("week", week)
  const { list } = useOccurrences(days[0]!, days[6]!)
  const text = (key: string) => (doc[key] as string | undefined) ?? ""

  return (
    <div className="space-y-5">
      <PageHeader title="Ma semaine" subtitle="Je place d'abord les cours, le travail et les rendez-vous, puis des créneaux réalistes pour réviser et me reposer.">
        {nav}
      </PageHeader>

      <Card title="Mon agenda" tone="lilas" icon={<CalendarRange />} description="Les heures vont dans les cases ; mes rendez-vous du calendrier sont rappelés sous chaque jour">
        <div className="space-y-3 md:space-y-2">
          <div aria-hidden className="hidden gap-2 md:grid md:grid-cols-[9rem_repeat(3,minmax(0,1fr))]">
            <span />
            {PARTS.map((part) => (
              <span key={part} className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                {part}
              </span>
            ))}
          </div>
          {days.map((day, d) => {
            const events = list.filter((o) => o.date === day)
            return (
              <div key={day} className={cn("grid gap-2 rounded-xl p-2 md:grid-cols-[9rem_repeat(3,minmax(0,1fr))] md:p-1", day === today && "bg-pl-rose-soft")}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-pl-prune">{DAY_NAMES[d]}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{formatDate(day)}</p>
                  {events.map((o) => (
                    <p key={`${o.id}-${o.date}`} className="mt-1 truncate rounded-md bg-pl-lilas-soft px-1.5 py-0.5 text-[0.7rem] font-medium text-pl-prune" title={o.event.title}>
                      {o.event.start ? `${timeLabel(o.event)} ` : ""}
                      {o.event.title}
                    </p>
                  ))}
                </div>
                {PARTS.map((part, p) => (
                  <label key={part} className="block min-w-0 space-y-1">
                    <span className="text-xs font-medium text-muted-foreground md:sr-only">{part}</span>
                    <AutoText
                      id={`${week}-a_${d}_${p}`}
                      rows={2}
                      label={`${DAY_NAMES[d]}, ${part.toLowerCase()}`}
                      value={text(`a_${d}_${p}`)}
                      onSave={(value) => setDoc({ [`a_${d}_${p}`]: value })}
                      className="min-h-0 bg-card"
                    />
                  </label>
                ))}
              </div>
            )
          })}
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
        <Card title="Trois engagements à tenir" tone="sauge" icon={<Handshake />} delay={1} description="Un résultat attendu par domaine, avec son jour et son heure">
          <ul className="space-y-3">
            {COMMITMENTS.map((domain, i) => (
              <li key={domain} className="grid items-center gap-2 rounded-xl border bg-card p-3 md:grid-cols-[auto_8rem_minmax(0,2fr)_minmax(0,1fr)]">
                <Check checked={!!doc[`e_${i}_done`]} onChange={(checked) => setDoc({ [`e_${i}_done`]: checked })} label={`Engagement « ${domain} » tenu`} />
                <p className="text-sm font-semibold text-pl-prune">{domain}</p>
                <AutoText id={`${week}-e_${i}_result`} rows={1} label={`Résultat attendu, ${domain}`} placeholder="Résultat attendu" value={text(`e_${i}_result`)} onSave={(value) => setDoc({ [`e_${i}_result`]: value })} />
                <AutoText id={`${week}-e_${i}_when`} rows={1} label={`Jour et heure, ${domain}`} placeholder="Jour et heure" value={text(`e_${i}_when`)} onSave={(value) => setDoc({ [`e_${i}_when`]: value })} />
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Mon créneau de rattrapage" tone="jaune" icon={<LifeBuoy />} delay={2} description="Pour ce qui aura glissé dans la semaine">
          <AutoText id={`${week}-catchup`} rows={4} label="Mon créneau de rattrapage" placeholder="Ex. Samedi 10:00 – 12:00" value={text("catchup")} onSave={(catchup) => setDoc({ catchup })} />
        </Card>
      </div>
    </div>
  )
}
