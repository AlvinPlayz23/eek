import React, { useEffect, useState } from 'react'
import { ArrowDown, Check, CheckCheck, Moon, Sun } from 'lucide-react'

import { HeroStage } from './components/HeroStage'
import { Capabilities } from './components/Capabilities'
import { CtaButton } from './components/CtaButton'
import { Faq } from './components/Faq'
import { REASONS, STEPS } from './components/data'

export const args = {
  example: 'reminder',
  price: 15,
  ctaLabel: 'Start on Telegram',
  theme: 'light',
}

export const argTypes = {
  theme: { control: 'radio', options: ['light', 'dark'] },
  example: { control: 'select', options: ['reminder', 'email', 'flight', 'video'] },
  price: { control: 'number' },
  ctaLabel: { control: 'text' },
}

type Props = Partial<typeof args> & { onStart?: () => void; onThemeChange?: (theme: string) => void }

export default function Home(props: Props) {
  const { example, price, ctaLabel, theme, onStart, onThemeChange } = { ...args, ...props }
  const [mode, setMode] = useState(theme)
  useEffect(() => setMode(theme), [theme])
  const dark = mode === 'dark'

  const toggleTheme = () => {
    const next = dark ? 'light' : 'dark'
    setMode(next)
    onThemeChange?.(next)
  }

  return (
    <div className={`min-h-full bg-paper font-sans text-charcoal ${dark ? 'dark' : ''}`}>
      {/* Nav */}
      <header className="sticky top-0 z-20 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-6 rounded-full bg-paper/60 py-2 pl-5 pr-2 shadow-[0_10px_40px_-12px_rgba(11,13,46,0.22)] backdrop-blur-2xl backdrop-saturate-150 sm:pl-6">
          <a href="#top" className="font-display text-[24px] font-bold leading-none tracking-[-0.05em] text-ink">
            eek
          </a>
          <nav className="hidden items-center gap-1 md:flex">
            {[
              ['What it does', '#what'],
              ['Why eek', '#why'],
              ['Pricing', '#pricing'],
              ['FAQ', '#faq'],
            ].map(([label, href]) => (
              <a
                key={href}
                href={href}
                className="rounded-full px-3.5 py-2 text-[14px] font-medium text-pencil transition-colors duration-150 hover:bg-ink/5 hover:text-ink"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-2 border-line/70 bg-paper/40 text-pencil transition-colors duration-150 hover:border-faded hover:text-ink"
            >
              {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <CtaButton size="sm" onClick={onStart}>
              {ctaLabel}
            </CtaButton>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="top" className="mx-auto max-w-[1200px] px-5 pb-20 pt-16 sm:px-8 lg:pb-28 lg:pt-24">
        <div className="mx-auto flex max-w-[920px] flex-col items-center text-center">
          <h1 className="font-display text-[44px] font-semibold leading-[1.04] tracking-[-0.045em] text-ink sm:text-[64px] lg:text-[84px]">
            Your life, handled{' '}
            <span className="relative inline-block -rotate-2 rounded-[22px] rounded-br-[6px] bg-tg-out px-4 pb-1 text-white sm:rounded-[28px] sm:rounded-br-[8px] sm:px-5">
              one message
              <span className="absolute -bottom-1 right-3 inline-flex translate-y-full items-center gap-0.5 font-sans text-[12px] font-medium tracking-normal text-pencil sm:text-[13px]">
                17:31 <CheckCheck className="h-3.5 w-3.5 text-tg-out" />
              </span>
            </span>{' '}
            at a time.
          </h1>
          <p className="mt-8 max-w-[560px] text-[18px] leading-[1.55] text-pencil sm:text-[19px]">
            eek is a personal assistant that lives in your Telegram. No app to install, no dashboard to learn —
            just a chat, like texting a very capable friend.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
            <CtaButton onClick={onStart}>
              {ctaLabel}
            </CtaButton>
            <a
              href="#what"
              className="inline-flex items-center gap-2 whitespace-nowrap text-[15px] font-semibold text-ink underline decoration-sky decoration-2 underline-offset-[6px] transition-colors duration-150 hover:decoration-night"
            >
              See what it can do
              <ArrowDown className="h-4 w-4" />
            </a>
          </div>
          <p className="mt-5 tabular-nums text-[13px] text-pencil">${price}/month · cancel whenever</p>
        </div>

        <HeroStage initialExample={example} />
      </section>

      {/* Capabilities */}
      <section id="what" className="border-t-2 border-line">
        <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 lg:py-28">
          <div className="max-w-[720px]">
            <h2 className="font-display text-[38px] font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[52px]">
              What it can do for you
            </h2>
            <p className="mt-5 text-[18px] leading-[1.55] text-pencil">
              Tell it what you need in plain English. And it just… does it.
            </p>
          </div>
          <Capabilities />
        </div>
      </section>

      {/* Why */}
      <section id="why" className="bg-cloud">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[380px_1fr] lg:gap-16 lg:py-28">
          <h2 className="font-display text-[38px] font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[52px]">
            Why people like it
          </h2>
          <ul className="divide-y-2 divide-line border-y-2 border-line">
            {REASONS.map((r) => (
              <li key={r.lead} className="py-8 sm:py-9">
                <p className="font-display text-[24px] font-semibold leading-[1.2] tracking-[-0.025em] text-ink sm:text-[30px]">
                  {r.lead}
                </p>
                <p className="mt-2 text-[17px] leading-[1.5] text-pencil">{r.rest}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-b-2 border-line">
        <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-center lg:gap-16 lg:py-28">
          <div>
            <h2 className="text-[15px] font-semibold text-pencil">One plan. Everything on this page.</h2>
            <p className="mt-3 flex items-baseline gap-2 font-display font-semibold tracking-[-0.05em] text-ink">
              <span className="text-[104px] leading-none sm:text-[140px]">${price}</span>
              <span className="text-[24px] tracking-[-0.02em] text-pencil sm:text-[28px]">/month</span>
            </p>
            <ul className="mt-8 space-y-3 text-[16px] text-charcoal">
              {['Reminders, email, web and its own computer', 'Remembers you across every chat', 'Cancel whenever — from a simple dashboard, not a phone tree'].map(
                (item) => (
                  <li key={item} className="flex items-start gap-3">
                    <Check className="mt-0.5 h-5 w-5 shrink-0 text-green-deep" strokeWidth={2.5} />
                    {item}
                  </li>
                ),
              )}
            </ul>
          </div>

          <div className="rounded-[24px] border-2 border-line p-6 sm:p-8">
            <p className="font-display text-[22px] font-semibold tracking-[-0.025em] text-ink">
              Set up in under a minute
            </p>
            <ol className="mt-6">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-4 border-t-2 border-line py-5 last:pb-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-wash tabular-nums text-[13px] font-medium text-ink">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-[17px] font-semibold leading-tight text-ink">{s.title}</p>
                    <p className="mt-1 text-[15px] leading-[1.5] text-pencil">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-8">
              <CtaButton onClick={onStart}>
                {ctaLabel}
              </CtaButton>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[380px_1fr] lg:gap-16 lg:py-28">
          <h2 className="font-display text-[38px] font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[52px]">
            Questions, answered
          </h2>
          <Faq />
        </div>
      </section>

      {/* Closing band */}
      <footer className="bg-green text-night">
        <div className="mx-auto max-w-[1200px] px-5 pb-10 pt-20 sm:px-8 lg:pt-28">
          <div className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="font-display text-[52px] font-semibold leading-[0.98] tracking-[-0.045em] sm:text-[80px] lg:text-[96px]">
                Start on Telegram.
              </h2>
              <p className="mt-5 text-[20px] font-medium leading-tight sm:text-[24px]">
                Your to-do list won’t know what hit it.
              </p>
            </div>
            <CtaButton tone="onBrand" onClick={onStart}>
              {ctaLabel}
            </CtaButton>
          </div>

          <div className="mt-20 flex flex-col gap-4 border-t-2 border-night/15 pt-6 text-[14px] sm:flex-row sm:items-center sm:justify-between">
            <span className="font-display text-[22px] font-bold leading-none tracking-[-0.05em]">eek</span>
            <div className="flex flex-wrap gap-x-6 gap-y-2 font-medium">
              {['Manage subscription', 'Privacy', 'Terms', 'Contact'].map((l) => (
                <a key={l} href="#" className="underline-offset-4 hover:underline">
                  {l}
                </a>
              ))}
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
