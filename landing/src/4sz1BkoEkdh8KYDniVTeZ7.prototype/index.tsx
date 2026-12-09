import React, { useEffect, useState } from 'react'

import Home from '../7oJY4inyKEWhkkMc1KwBFp.frame'

/** The size every frame draws at, unless one exports its own. */
export const viewport = 'web'

export const args = {
  theme: 'light',
}

export const argTypes = {
  theme: { control: 'radio', options: ['light', 'dark'] },
}

type Props = Partial<typeof args> & { start?: string }

export default function LandingPage(props: Props) {
  const { theme } = { ...args, ...props }
  const [mode, setMode] = useState(theme)
  useEffect(() => setMode(theme), [theme])

  return <Home theme={mode} onThemeChange={setMode} />
}
