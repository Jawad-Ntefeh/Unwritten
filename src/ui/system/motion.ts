/**
 * The one motion rule (docs/ART_BIBLE.md, Motion): fade and rise 8px over
 * 180ms, no bounce. framer-motion follows MotionConfig, which turns this off
 * for reduced motion (system or in-game setting).
 */
export const RISE_MS = 180

export const RISE = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: { duration: RISE_MS / 1000 } },
  transition: { duration: RISE_MS / 1000, ease: [0.2, 0.8, 0.2, 1] as const },
}
