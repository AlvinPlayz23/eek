import React from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Bell, CheckCheck, FileAudio, FileVideo, Lock, Menu, Mic, MoreVertical, Paperclip, Plane, Search, Smile } from 'lucide-react'

import { CONVERSATIONS, type Card, type Message } from './data'

/** eek in Telegram, drawn as real product UI. `example` picks the conversation. */
export function ChatWindow({ example }: { example: string }) {
  const active = example
  const reduce = useReducedMotion()

  const messages = CONVERSATIONS[active] ?? CONVERSATIONS.reminder

  return (
    <div>
      <div
        className="relative overflow-hidden rounded-[24px] bg-tg-bg bg-cover bg-center"
        style={{ backgroundImage: `url(${WALLPAPER})` }}
      >
        {/* Chat header — floats over the wallpaper like Telegram's */}
        <div className="absolute inset-x-2 top-2 z-10 flex items-center gap-3 rounded-[16px] bg-tg-surface py-2 pl-2.5 pr-3 sm:inset-x-3 sm:top-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tg-avatar text-[16px] font-medium text-white">
            E
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-tight text-white">eek</p>
            <p className="text-[13px] leading-tight text-tg-mute">bot</p>
          </div>
          <Search className="h-5 w-5 text-tg-mute" aria-hidden />
          <MoreVertical className="ml-3 h-5 w-5 text-tg-mute" aria-hidden />
        </div>

        {/* Messages */}
        <div className="flex min-h-[440px] flex-col justify-end px-3 pb-3 pt-20 sm:min-h-[480px] sm:px-4">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={active}
              className="flex flex-col gap-2.5"
              initial="hidden"
              animate="shown"
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              variants={{ shown: { transition: { staggerChildren: reduce ? 0 : 0.06 } } }}
            >
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  variants={{
                    hidden: { opacity: 0, y: reduce ? 0 : 8, scale: reduce ? 1 : 0.97 },
                    shown: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] } },
                  }}
                  className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <Bubble message={m} time={timeFor(i, messages.length)} />
                </motion.div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Composer — bot menu, message pill, mic */}
        <div className="flex items-center gap-2 px-2 pb-2 sm:px-3 sm:pb-3" aria-hidden>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tg-out text-white">
            <Menu className="h-5 w-5" />
          </span>
          <div className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-full bg-tg-surface px-4">
            <Paperclip className="h-5 w-5 shrink-0 -rotate-45 text-tg-mute" />
            <p className="min-w-0 flex-1 truncate text-[15px] text-tg-mute">Message</p>
            <Smile className="h-5 w-5 shrink-0 text-tg-mute" />
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tg-out text-white">
            <Mic className="h-5 w-5" />
          </span>
        </div>
      </div>
    </div>
  )
}

function Bubble({ message: m, time }: { message: Message; time: string }) {
  if (m.from === 'user') {
    if (m.attachment) {
      return (
        <div className="flex max-w-[85%] items-center gap-3 rounded-[16px] rounded-br-[4px] bg-tg-out py-2 pl-2 pr-3 text-white">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20">
            <FileVideo className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold">{m.attachment.name}</p>
            <p className="flex items-center gap-3 tabular-nums text-[12px] text-white/70">
              {m.attachment.size}
              <Stamp time={time} out />
            </p>
          </div>
        </div>
      )
    }
    return (
      <p className="max-w-[85%] rounded-[16px] rounded-br-[4px] bg-tg-out px-3 py-1.5 text-[15px] leading-[1.4] text-white">
        {m.text}
        <Stamp time={time} out inline />
      </p>
    )
  }

  return (
    <div className="max-w-[88%] rounded-[16px] rounded-bl-[4px] bg-tg-surface px-3 py-1.5 text-[15px] leading-[1.4] text-white">
      {m.text && (
        <p>
          {m.text}
          {!m.card && <Stamp time={time} inline />}
        </p>
      )}
      {m.card && (
        <>
          <CardView card={m.card} />
          <p className="mt-1 flex justify-end">
            <Stamp time={time} />
          </p>
        </>
      )}
    </div>
  )
}

/** Telegram's time (and read ticks on your own messages), tucked into the bubble's last line. */
function Stamp({ time, out, inline }: { time: string; out?: boolean; inline?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 tabular-nums text-[11px] leading-none ${out ? 'text-white/70' : 'text-tg-mute'} ${
        inline ? 'relative top-[6px] float-right ml-3' : ''
      }`}
    >
      {time}
      {out && <CheckCheck className="h-3.5 w-3.5" />}
    </span>
  )
}

const WALLPAPER = 'https://cdn.magicpatterns.com/patterns/generated-images/dbc9be39-364f-43a4-93c5-af2828e1ccad.jpg'

function timeFor(i: number, total: number) {
  const minute = 31 - (total - 1 - i)
  return `17:${String(minute).padStart(2, '0')}`
}

function CardView({ card }: { card: Card }) {
  switch (card.kind) {
    case 'reminder':
      return (
        <div className="mt-2 flex items-center gap-3 rounded-[10px] border-l-[3px] border-tg-out bg-tg-raised px-3 py-2">
          <Bell className="h-4 w-4 shrink-0 text-green" />
          <div className="min-w-0">
            <p className="text-[14px] font-semibold">{card.title}</p>
            <p className="tabular-nums text-[12px] text-tg-mute">{card.when}</p>
          </div>
        </div>
      )
    case 'draft':
      return (
        <div className="mt-2 rounded-[10px] border-l-[3px] border-tg-out bg-tg-raised px-3 py-2 text-[14px]">
          <p className="tabular-nums text-[12px] text-tg-mute">To: {card.to}</p>
          <p className="mt-0.5 font-semibold">{card.subject}</p>
          <p className="mt-1.5 leading-[1.45] text-tg-mute">{card.body}</p>
          <p className="mt-2 flex items-center gap-1.5 tabular-nums text-[12px] text-tg-mute">
            <Lock className="h-3.5 w-3.5" /> Draft · not sent
          </p>
        </div>
      )
    case 'flights':
      return (
        <div className="mt-2 divide-y divide-white/5 overflow-hidden rounded-[10px] border-l-[3px] border-tg-out bg-tg-raised text-[14px]">
          {card.rows.map((r, i) => (
            <div key={r.airline} className="flex items-center gap-3 px-3 py-2">
              <Plane className={`h-4 w-4 shrink-0 ${i === 0 ? 'text-green' : 'text-tg-mute'}`} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{r.airline}</p>
                <p className="tabular-nums text-[12px] text-tg-mute">{r.dates}</p>
              </div>
              <p className={`font-display text-[16px] font-semibold ${i === 0 ? 'text-green' : 'text-tg-mute'}`}>{r.price}</p>
            </div>
          ))}
        </div>
      )
    case 'file':
      return (
        <div className="mt-2 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tg-out text-white">
            <FileAudio className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold">{card.name}</p>
            <p className="tabular-nums text-[12px] text-tg-mute">{card.size}</p>
          </div>
        </div>
      )
  }
}
