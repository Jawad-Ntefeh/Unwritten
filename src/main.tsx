import { LazyMotion } from 'framer-motion'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './ui/global.css'
import { App } from './ui/App'
import { Motion } from './ui/theme/Motion'

/** Animation features load after first paint, in their own chunk. */
const loadMotion = () => import('./ui/motionFeatures').then((m) => m.default)

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element #root not found')

createRoot(rootElement).render(
  <StrictMode>
    <Motion>
      <LazyMotion features={loadMotion} strict>
        <App />
      </LazyMotion>
    </Motion>
  </StrictMode>,
)
