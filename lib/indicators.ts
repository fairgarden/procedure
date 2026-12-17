import { createIndicators } from '@fairgarden/indicators'
import { DEFAULT_LANGUAGE, LANGUAGE_TAGS } from './languages.ts'

/**
 * What goes into the path for every page of this app, as for apps/id.
 *
 * First the tenant: one deployment serves many sites, each on a domain of its
 * own, and every page and API route is under `app/[tenant]/` or
 * `app/api/[tenant]/`. On a preview the tenant is the first segment of the
 * path instead: `/acme.org/`. A deployment for one site sets `FG_TENANT` when
 * it builds, and then has no tenant in any path. See `site.ts` for what the
 * tenant decides.
 *
 * Then the locale and the theme: `/` is the English home page, and a `theme`
 * cookie of `light` or `dark` selects a variant rendered with that theme on
 * `<html>`. It is id's cookie too, written with `Path=/`, so a theme chosen in
 * one app holds in the other inside a monolith.
 *
 * Also imported by `next.config.ts` and `proxy.ts`, so keep this free of
 * anything that only runs in a request.
 */
export const indicators = createIndicators({
  tenant: true,
  locales: LANGUAGE_TAGS,
  defaultLocale: DEFAULT_LANGUAGE,
  // Whatever page someone arrives at, they read it in the language they chose.
  followLocaleCookie: true,
  cookieDomain: 'site',
  prefs: {
    theme: { values: ['light', 'dark'] },
  },
  flags: {},
  // Signing in and out, beside `[locale]` under the tenant: the same for every
  // locale and theme, since the redirect URI id knows procedure by must not
  // change with either. And the logo, which is the id service's: see
  // `brand-proxy.ts`.
  exclude: ['auth', 'brand'],
})
