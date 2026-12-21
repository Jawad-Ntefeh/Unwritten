# Unwritten

A browser-based, text-driven isekai roguelite. Pick one of three generated worlds, be reborn,
live a whole life, and fulfill or break your destiny.

Play: https://jawad-ntefeh.github.io/Unwritten/

## Development

```bash
npm ci
npm run dev      # local dev server
npm test         # unit tests (Vitest)
npm run build    # type-check and build to dist/
npm run lint     # ESLint
```

Deployment is automatic: every push to `main` runs the tests, builds, and publishes to
GitHub Pages via `.github/workflows/deploy.yml`.

Developer tools: open the site with `#debug` at the end of the URL.

See `CLAUDE.md` for the design rules and build phases.
