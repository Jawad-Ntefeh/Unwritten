import { MotionConfig } from 'framer-motion'
import type { ReactNode } from 'react'
import { useDisplay } from './display'

/** Animations follow the device's reduced-motion setting, or the in-game one. */
export function Motion({ children }: { children: ReactNode }) {
  const reduced = useDisplay((s) => s.reducedMotion)
  return <MotionConfig reducedMotion={reduced ? 'always' : 'user'}>{children}</MotionConfig>
}
