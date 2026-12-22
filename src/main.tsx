import { LazyMotion, MotionConfig } from 'framer-motion'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './ui/global.css'
import { App } from './ui/App'

/** Animation features load after first paint, in their own chunk. */
const loadMotion = () => import('./ui/motionFeatures').then((m) => m.default)

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element #root not found')

createRoot(rootElement).render(
  <StrictMode>
    {/* Animations follow the player's reduced-motion setting. */}
    <MotionConfig reducedMotion="user">
      <LazyMotion features={loadMotion} strict>
        <App />
      </LazyMotion>
    </MotionConfig>
  </StrictMode>,
)
