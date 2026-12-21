import { HomeScreen } from './HomeScreen'

/**
 * Screens are switched by app state, never by URL paths (GitHub Pages would
 * return 404 on refresh). If a router is ever needed, use hash routing.
 */
export function App() {
  return <HomeScreen />
}
