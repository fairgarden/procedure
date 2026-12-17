import { cookies } from 'next/headers'
import { preferenceCookies } from '@fairgarden/indicators/cookies'
import { indicators } from './indicators.ts'
import type { Site } from './site.ts'

/**
 * After signing in: have this browser go by the language the id service has
 * for the person, in the cookie every app on the site reads. Where the two
 * services share a domain id has written it already; where they do not, this
 * is the first this domain hears of it.
 *
 * A language the browser has stays: it may be another for now, to let someone
 * else read a page. And one this service does not speak is left alone, since
 * the other apps that read the cookie may.
 *
 * Returns the language to go on in.
 */
export const rememberPerson = async (site: Site, { locale }: { locale?: string }): Promise<string | undefined> => {
  const store = await cookies()
  const shown = store.get(indicators.config.localeCookie!)?.value
  if (shown !== undefined) return indicators.isLocale(shown) ? shown : undefined
  if (!indicators.isLocale(locale)) return undefined
  for (const { name, value, options } of preferenceCookies(indicators, { locale }, { url: site.url })) store.set(name, value, options)
  return locale
}
