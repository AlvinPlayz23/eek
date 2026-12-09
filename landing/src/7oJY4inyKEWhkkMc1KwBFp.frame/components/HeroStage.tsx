import React, { useEffect, useState } from 'react'

import { ChatWindow } from './ChatWindow'
import { CONVERSATIONS, EXAMPLE_TABS } from './data'

/**
 * The chat sits centre stage, with the things people actually text eek pinned around it, tilted.
 * Each request is a button — tap one and it becomes the conversation.
 * On phones and tablets the requests fold into a row of chips above the chat.
 */
export function HeroStage({ initialExample }: { initialExample: string }) {
  const [active, setActive] = useState(initialExample)
  useEffect(() => setActive(initialExample), [initialExample])

  return (
    <div className="relative mx-auto mt-16 max-w-[1120px] lg:mt-20">
      {/* Phones and tablets: chips */}
      <div role="tablist" aria-label="Example requests" className="mb-4 flex flex-wrap justify-center gap-2 lg:hidden">
        {EXAMPLE_TABS.map((t) => {
          const selected = t.id === active
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={selected}
              onClick={() => setActive(t.id)}
              className={`cursor-pointer whitespace-nowrap rounded-full px-4 py-1.5 text-[14px] font-medium transition-colors duration-150 ${
                selected ? 'bg-tg-out text-white' : 'bg-cloud text-pencil hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Desktop: tilted requests pinned either side of the chat */}
      <div className="pointer-events-none absolute inset-0 hidden lg:block" role="tablist" aria-label="Example requests">
        {EXAMPLE_TABS.map((t, i) => {
          const selected = t.id === active
          const spot = SPOTS[i % SPOTS.length]
          return (
            <div key={t.id} className={`absolute ${spot.position}`}>
              <button
                role="tab"
                aria-selected={selected}
                onClick={() => setActive(t.id)}
                className={`pointer-events-auto block max-w-[200px] cursor-pointer text-left transition-transform duration-200 ease-snap hover:scale-[1.04] active:scale-[0.98] xl:max-w-[250px] ${spot.tilt}`}
              >
                <span
                  className={`block rounded-[20px] px-4 py-3 text-[15px] font-medium leading-[1.35] transition-colors duration-200 ${spot.tail} ${
                    selected
                      ? 'bg-tg-out text-white shadow-[0_14px_30px_-12px_rgba(135,116,225,0.7)]'
                      : 'bg-paper text-ink shadow-[0_12px_32px_-14px_rgba(11,13,46,0.3)]'
                  }`}
                >
                  {requestFor(t.id)}
                </span>
                <span
                  className={`mt-2 block px-2 text-[12px] font-medium transition-colors duration-200 ${spot.align} ${
                    selected ? 'text-tg-out' : 'text-pencil'
                  }`}
                >
                  {selected ? 'Showing' : t.label}
                </span>
              </button>
            </div>
          )
        })}
      </div>

      {/* The chat itself */}
      <div className="relative mx-auto max-w-[460px]">
        <ChatWindow example={active} />
      </div>
    </div>
  )
}

/** The first thing the user typed in that conversation. */
function requestFor(id: string) {
  return CONVERSATIONS[id]?.find((m) => m.from === 'user' && m.text)?.text ?? ''
}

/** Where each request sits: two on the left, two on the right, tails pointing at the chat. */
const SPOTS = [
  { position: 'left-0 top-[8%]', tilt: '-rotate-3', tail: 'rounded-br-[6px]', align: 'text-right' },
  { position: 'right-0 top-[16%]', tilt: 'rotate-3', tail: 'rounded-bl-[6px]', align: 'text-left' },
  { position: 'left-[3%] top-[56%]', tilt: 'rotate-2', tail: 'rounded-br-[6px]', align: 'text-right' },
  { position: 'right-[2%] top-[62%]', tilt: '-rotate-2', tail: 'rounded-bl-[6px]', align: 'text-left' },
]
