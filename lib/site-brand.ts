import { builtBrand } from '@fairgarden/distribution/brand'
import type { Brand, LogoImage } from './brand.ts'
import { brandFile } from './brand-proxy.ts'
import { env, getConfig } from './config.ts'
import { href, type Place } from './href.ts'
import type { Site } from './site.ts'

/**
 * The site's name, and the logo this service shows there: its own for Procedures
 * if it was given one, or else the site's.
 *
 * A deployment of one site is built with both, from the `brand/` of the
 * repository that deploys it (`withBrand` in `next.config.ts`), so they are in
 * the first HTML and nobody is asked. Serving many, or built with none, it asks
 * the id service, which keeps them for every app on a site.
 */

/** Asked again once it is this old, or sooner when there was no answer. */
const KEPT_MS = 5 * 60_000
const FAILED_MS = 15_000
/** A page never waits long for a picture. */
const PATIENCE_MS = 1_500

interface Kept {
  brand: Brand | undefined
  until: number
}

const kept = new Map<string, Kept>()
const asking = new Map<string, Promise<Kept>>()

const ask = async ({ issuer }: Site, locale: string | undefined, before: Brand | undefined): Promise<Kept> => {
  try {
    const response = await fetch(`${issuer}/api/v1alpha1/brands/${encodeURIComponent(getConfig().clientId)}`, {
      // The site may be called something else in another language.
      headers: { accept: 'application/json', ...(locale ? { 'accept-language': locale } : {}) },
      signal: AbortSignal.timeout(PATIENCE_MS),
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const { spec } = (await response.json()) as { spec: { displayName: string; logo: Brand['logo'] } }
    return { brand: { name: spec.displayName, logo: spec.logo }, until: Date.now() + KEPT_MS }
  } catch (error) {
    console.warn(`[procedure] ${issuer} did not say what the site is called: ${(error as Error).message}`)
    return { brand: before, until: Date.now() + FAILED_MS }
  }
}

/** What the id service says, or undefined where the id service has never said. */
const askedBrand = async (site: Site, locale: string | undefined): Promise<Brand | undefined> => {
  const key = `${site.issuer} ${locale}`
  const known = kept.get(key)
  if (known && Date.now() < known.until) return known.brand
  // However many pages want it at once, it is asked once.
  let answer = asking.get(key)
  if (!answer) {
    answer = ask(site, locale, known?.brand).finally(() => asking.delete(key))
    asking.set(key, answer)
  }
  const found = await answer
  // Kept small: a preview can be asked for any number of hostnames.
  if (kept.size > 1000) kept.clear()
  kept.set(key, found)
  return found.brand
}

/**
 * A logo as a page here asks for it, at the page's own origin: the id
 * service's path, where the two share one, or else through `brand-proxy.ts`.
 */
const sameOrigin = (image: LogoImage, site: Site, place: Place): LogoImage => {
  const { origin, pathname } = new URL(image.url)
  if (origin === new URL(site.url).origin) return { ...image, url: pathname }
  // Proxied only where the build was told where to.
  const file = env('FG_PROCEDURE_ID_URL') ? brandFile(image.url) : undefined
  return file ? { ...image, url: href(`/brand/${file}`, place) } : image
}

/** What to show on a page, or undefined where the id service has never said: it then goes by this service's own name. */
export const brandOf = async (site: Site, place: Place): Promise<Brand | undefined> => {
  const built = site.single ? builtBrand(getConfig().clientId, place.locale) : undefined
  if (built) return built
  const brand = await askedBrand(site, place.locale)
  if (!brand?.logo) return brand
  const { light, dark } = brand.logo
  return { ...brand, logo: { light: sameOrigin(light, site, place), dark: dark && sameOrigin(dark, site, place) } }
}
