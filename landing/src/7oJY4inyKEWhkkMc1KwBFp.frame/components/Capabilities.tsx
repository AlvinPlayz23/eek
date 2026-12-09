import React from 'react'
import { ArrowRight, Bell, Check, FileAudio, Globe, Lock, Pause } from 'lucide-react'

/** Five capabilities, each told in words on one side and shown as the product on the other. */
export function Capabilities() {
  return (
    <div className="mt-16 space-y-20 lg:mt-20 lg:space-y-28">
      {ROWS.map((row, i) => (
        <div key={row.title} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
          <div className={`min-w-0 ${i % 2 === 1 ? 'lg:order-2' : ''}`}>
            <h3 className="font-display text-[28px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink sm:text-[34px]">
              {row.title}
            </h3>
            <p className="mt-4 max-w-[480px] text-[17px] leading-[1.6] text-pencil">{row.body}</p>
          </div>
          <div className={`min-w-0 ${i % 2 === 1 ? 'lg:order-1' : ''}`}>{row.visual}</div>
        </div>
      ))}
    </div>
  )
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-[24px] bg-cloud p-4 sm:p-8">{children}</div>
}

/** How you say it → what eek sets. Each row pairs a casual message with the reminder it became. */
function RemindersVisual() {
  const rows = [
    {
      said: 'bins out every second tuesday at 7',
      tilt: '-rotate-2',
      title: 'Bins out',
      when: 'Every 2nd Tue · 7:00 PM',
      status: 'Next: Tue 14 May',
      paused: false,
    },
    {
      said: 'take the bread out in 40 min',
      tilt: 'rotate-1',
      title: 'Take the bread out',
      when: 'Today · 4:52 PM',
      status: 'In 40 min',
      paused: false,
    },
    {
      said: 'pause stand-up till monday',
      tilt: '-rotate-1',
      title: 'Stand-up notes',
      when: 'Weekdays · 8:00 AM',
      status: 'Paused till Mon',
      paused: true,
    },
  ]
  return (
    <Panel>
      <ul className="space-y-5 sm:space-y-4">
        {rows.map((r) => (
          <li key={r.title} className="grid items-center gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.15fr)] sm:gap-3">
            <p className="flex sm:justify-end">
              <span
                className={`inline-block rounded-[16px] rounded-br-[5px] bg-tg-out px-3.5 py-2 text-[14px] font-medium leading-[1.35] text-white ${r.tilt}`}
              >
                {r.said}
              </span>
            </p>
            <ArrowRight className="hidden h-4 w-4 text-faded sm:block" aria-hidden />
            <div
              className={`flex min-w-0 items-center gap-3 rounded-[14px] bg-paper px-3.5 py-3 ${r.paused ? 'opacity-70' : ''}`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  r.paused ? 'bg-cloud text-pencil' : 'bg-storybook text-ink'
                }`}
              >
                {r.paused ? <Pause className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-ink">{r.title}</p>
                <p className="tabular-nums text-[12px] leading-snug text-pencil">{r.when}</p>
                <p className={`mt-0.5 tabular-nums text-[12px] font-semibold ${r.paused ? 'text-pencil' : 'text-tg-out'}`}>
                  {r.status}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/** The draft is held until a separate "send it" — told as the two messages it takes. */
function EmailVisual() {
  return (
    <Panel>
      <p className="flex justify-end">
        <span className="inline-block rotate-1 rounded-[16px] rounded-br-[5px] bg-tg-out px-3.5 py-2 text-[14px] font-medium leading-[1.35] text-white">
          nudge Sam about invoice #2041
        </span>
      </p>

      {/* The held draft */}
      <div className="mt-4 -rotate-1 rounded-[16px] bg-paper p-4 shadow-[0_12px_32px_-18px_rgba(11,13,46,0.35)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 truncate tabular-nums text-[12px] text-pencil">To: sam@northwind.studio</p>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-cloud px-2.5 py-1 text-[11px] font-semibold text-charcoal">
            <Lock className="h-3 w-3" /> Held as draft
          </span>
        </div>
        <p className="mt-2 text-[16px] font-semibold text-ink">Invoice #2041</p>
        <p className="mt-1.5 text-[14px] leading-[1.55] text-charcoal sm:text-[15px]">
          Hi Sam — quick nudge on invoice #2041 from March. Could you let me know when it’s scheduled? Thanks!
        </p>
        <p className="mt-3 text-[12px] text-pencil">Won’t send until you say so.</p>
      </div>

      {/* Later, a separate message */}
      <p className="mt-5 text-center text-[12px] font-medium text-pencil">20 minutes later</p>
      <div className="mt-3 space-y-2">
        <p className="flex justify-end">
          <span className="inline-block -rotate-1 rounded-[16px] rounded-br-[5px] bg-tg-out px-3.5 py-2 text-[14px] font-medium text-white">
            send it
          </span>
        </p>
        <p className="flex">
          <span className="inline-flex items-center gap-2 rounded-[16px] rounded-bl-[5px] bg-tg-surface px-3.5 py-2 text-[14px] text-white">
            <Check className="h-4 w-4 text-green" strokeWidth={2.5} /> Sent to Sam.
            <span className="tabular-nums text-[11px] text-tg-mute">17:42</span>
          </span>
        </p>
      </div>
    </Panel>
  )
}

/** The pages it read pile up behind; what you get is the answer on top, not the pile. */
function WebVisual() {
  const pages = [
    { url: 'tripadvisor.com/tasca-da-esquina', place: 'left-10 right-0 top-0 rotate-3', tone: 'bg-paper/60' },
    { url: 'google.com/maps/place/tasca…', place: 'left-4 right-6 top-8 -rotate-2', tone: 'bg-paper/80' },
    { url: 'tascadaesquina.pt/horario', place: 'left-0 right-10 top-16 rotate-1', tone: 'bg-paper' },
  ]
  return (
    <Panel>
      <p className="flex justify-end">
        <span className="inline-block rotate-1 rounded-[16px] rounded-br-[5px] bg-tg-out px-3.5 py-2 text-[14px] font-medium text-white">
          is Tasca da Esquina open sunday?
        </span>
      </p>

      <div className="relative mt-5 pt-[104px]">
        {/* The link dump it read so you don't have to */}
        {pages.map((p) => (
          <div
            key={p.url}
            aria-hidden
            className={`absolute h-32 rounded-[14px] px-3.5 py-2.5 shadow-[0_8px_24px_-16px_rgba(11,13,46,0.35)] ${p.place} ${p.tone}`}
          >
            <p className="flex min-w-0 items-center gap-2 text-[12px] text-pencil">
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate tabular-nums">{p.url}</span>
            </p>
          </div>
        ))}

        {/* The answer */}
        <div className="relative z-10 -rotate-1 rounded-[16px] rounded-bl-[5px] bg-tg-surface p-4 text-white shadow-[0_16px_36px_-16px_rgba(11,13,46,0.6)] sm:p-5">
          <p className="text-[16px] font-semibold">Yes — lunch and dinner on Sunday.</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 tabular-nums text-[14px]">
            <dt className="text-tg-mute">Lunch</dt>
            <dd>12:30 – 15:00</dd>
            <dt className="text-tg-mute">Dinner</dt>
            <dd>19:00 – 23:00</dd>
          </dl>
          <p className="mt-4 flex items-center justify-between gap-3 text-[12px] text-tg-mute">
            <span>Read 3 pages so you don’t have to</span>
            <span className="tabular-nums">17:31</span>
          </p>
        </div>
      </div>
    </Panel>
  )
}

function ComputerVisual() {
  return (
    <Panel>
      <div className="relative mx-auto max-w-[520px]">
      {/* What you asked — stuck to the corner of the screen */}
      <p className="mb-3 flex justify-end sm:absolute sm:-right-3 sm:-top-4 sm:z-10 sm:mb-0">
        <span className="inline-block rotate-3 rounded-[16px] rounded-br-[5px] bg-tg-out px-3.5 py-2 text-[14px] font-medium text-white shadow-[0_12px_28px_-14px_rgba(135,116,225,0.8)]">
          turn trip-recap.mov into an mp3
        </span>
      </p>
      <div aria-label="eek's computer running two jobs" role="img">
        {/* Monitor: bezel, screen, chin */}
        <div className="rounded-[20px] bg-night-2 p-2.5 sm:p-3">
          <div className="overflow-hidden rounded-[12px] bg-night tabular-nums text-[12px] leading-[1.8] sm:text-[13px]">
            <div className="flex items-center gap-3 border-b border-night-line px-4 py-2.5 text-night-mute">
              <span className="flex gap-1.5" aria-hidden>
                <span className="h-2.5 w-2.5 rounded-full bg-night-3" />
                <span className="h-2.5 w-2.5 rounded-full bg-night-3" />
                <span className="h-2.5 w-2.5 rounded-full bg-night-3" />
              </span>
              <span className="min-w-0 flex-1 truncate text-center">eek@machine</span>
              <span className="shrink-0">2 jobs</span>
            </div>
            <div className="px-4 py-4 text-ivory sm:px-5 sm:py-5">
              <p className="truncate">
                <span className="text-night-mute">$</span> ffmpeg -i trip-recap.mov trip-recap.mp3
              </p>
              <p className="text-green">✓ done · 4.1 MB</p>
              <p className="mt-3 truncate">
                <span className="text-night-mute">$</span> python totals.py expenses-2024.csv
              </p>
              <div className="mt-2 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-night-3">
                  <div className="h-full w-[62%] rounded-full bg-sky" />
                </div>
                <span className="text-night-mute">62%</span>
              </div>
              <p className="mt-2 text-night-mute">running in the background — I’ll message you</p>
            </div>
          </div>
          <div className="flex justify-center pt-2" aria-hidden>
            <span className="h-1.5 w-1.5 rounded-full bg-green" />
          </div>
        </div>
        {/* Stand */}
        <div className="mx-auto h-8 w-16 bg-night-3 sm:h-10 sm:w-20" aria-hidden />
        <div className="mx-auto h-3 w-40 rounded-t-[6px] rounded-b-[10px] bg-night-2 sm:w-48" aria-hidden />
      </div>
      {/* What came back */}
      <p className="mt-3 flex sm:absolute sm:-left-3 sm:bottom-12 sm:z-10 sm:mt-0">
        <span className="inline-flex -rotate-2 items-center gap-2.5 rounded-[16px] rounded-bl-[5px] bg-tg-surface py-2 pl-2 pr-3.5 text-white shadow-[0_12px_28px_-14px_rgba(11,13,46,0.7)]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tg-out">
            <FileAudio className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold">trip-recap.mp3</span>
            <span className="block tabular-nums text-[12px] text-tg-mute">4.1 MB · 3:12</span>
          </span>
        </span>
      </p>
      </div>
    </Panel>
  )
}

/** Things it picked up along the way, then the moment one of them saves you repeating yourself. */
function MemoryVisual() {
  const notes = [
    { fact: 'Flies from Gatwick', when: 'you said · in March', used: true, tilt: '-rotate-2' },
    { fact: 'Always a window seat', when: 'you said · in March', used: true, tilt: 'rotate-2' },
    { fact: 'Sam is the client at Northwind', when: 'you said · last week', used: false, tilt: '-rotate-1' },
  ]
  return (
    <Panel>
      <p className="text-[13px] font-medium text-pencil">Things eek remembers</p>
      <ul className="mt-3 flex flex-wrap gap-3">
        {notes.map((n) => (
          <li
            key={n.fact}
            className={`rounded-[14px] bg-paper px-3.5 py-2.5 shadow-[0_8px_22px_-14px_rgba(11,13,46,0.35)] ${n.tilt}`}
          >
            <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              {n.used && <span className="h-2 w-2 shrink-0 rounded-full bg-green" aria-hidden />}
              {n.fact}
            </p>
            <p className="mt-0.5 text-[11px] text-pencil">{n.when}</p>
          </li>
        ))}
      </ul>

      <div className="mt-7 space-y-2">
        <p className="flex justify-end">
          <span className="inline-block rotate-1 rounded-[16px] rounded-br-[5px] bg-tg-out px-3.5 py-2 text-[14px] font-medium text-white">
            find me a flight to Lisbon in May
          </span>
        </p>
        <div className="flex">
          <p className="max-w-[92%] rounded-[16px] rounded-bl-[5px] bg-tg-surface px-3.5 py-2.5 text-[14px] leading-[1.6] text-white">
            From <mark className="rounded-[5px] bg-storybook px-1 text-ink">Gatwick</mark> with a{' '}
            <mark className="rounded-[5px] bg-storybook px-1 text-ink">window seat</mark>, like last time —
            easyJet, Tue 14 May, £94. Want it?
            <span className="ml-2 tabular-nums text-[11px] text-tg-mute">17:31</span>
          </p>
        </div>
      </div>
    </Panel>
  )
}

const ROWS = [
  {
    title: 'Reminders that actually stick.',
    body: '“Every second Tuesday at 7”, “in 40 minutes”, “weekdays at 8” — it understands how you talk and remembers the repeats. Pause, resume, change your mind. No settings page anywhere.',
    visual: <RemindersVisual />,
  },
  {
    title: 'Email without the fear.',
    body: 'It can search and read your Gmail and write drafts for you. But nothing sends until you say so, in a separate message. Your inbox stays yours.',
    visual: <EmailVisual />,
  },
  {
    title: 'It reads the web for you.',
    body: 'Flight prices, opening hours, that page that won’t load — ask, and it comes back with the answer instead of a link dump.',
    visual: <WebVisual />,
  },
  {
    title: 'It has its own computer.',
    body: 'A real Linux machine it can run things on — converting files, crunching numbers, long jobs in the background. You ask; it works; you get on with your day.',
    visual: <ComputerVisual />,
  },
  {
    title: 'It remembers you.',
    body: 'Your conversations, your preferences, what you asked for last week. You never have to start from zero.',
    visual: <MemoryVisual />,
  },
]
