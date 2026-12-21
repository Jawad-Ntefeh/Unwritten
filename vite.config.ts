/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves this project site from https://<user>.github.io/<repo>/,
// so every asset URL must be prefixed with the repository path.
// Repository: Jawad-Ntefeh/Unwritten -> base '/Unwritten/' (case-sensitive).
// If the repo is ever renamed to <user>.github.io, change this to '/'.
const REPO_BASE = '/Unwritten/'

// https://vite.dev/config/
export default defineConfig({
  base: REPO_BASE,
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
