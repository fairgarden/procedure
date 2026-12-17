import { createLocaleProxy } from '@fairgarden/indicators/proxy'
// Relative, not `@fairgarden/procedure/…`: building the docs site from this
// workspace compiles this file too, and only this app's tsconfig resolves that
// alias.
import { indicators } from './lib/indicators.ts'

// Negotiates the locale at the site root only, as apps/id's does; every other
// path is a rewrite. Not mounted by a monolith, which runs its own for each app.
export const proxy = createLocaleProxy(indicators)

// Written out rather than taken from `proxy.matcher`: Next reads this from
// the source at build time. Off preview hosts, whose root names no tenant;
// the value is `indicators.config.tenant.previewPattern`, which the plugin
// checks this against when the app builds.
export const config = {
  matcher: [
    {
      source: '/',
      missing: [
        {
          type: 'host',
          value: '(?:(?:localhost|[a-z0-9-]+\\.localhost|127\\.0\\.0\\.1|\\[|[a-z0-9-]+\\.vercel\\.app)\\.?)',
        },
      ],
    },
  ],
}
