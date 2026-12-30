/**
 * The `state` of a sign-in: what the id service gives back with the code, so
 * that this service knows which one that is for. Free of anything of Next's,
 * since the command line loads what signs in as well.
 */

/** How long somebody has to sign in. */
export const FLOW_MINUTES = 10
/** In a `state`: when it was made, in as many letters each time, so that of two names the earlier is the older. */
export const WHEN = 8
/** The longest page that is come back to, in bytes. It is sealed in a cookie for each tab, and a server takes no more than 16 KB of them all. */
const LONGEST_PAGE = 500

/**
 * What the id service gives back with the code, so that this service knows
 * which sign-in it is for: when it began, what nobody can guess, and the page
 * it is for, which is known by it even where the cookie is gone.
 */
export const stateFor = (page: string, random: string, now = Date.now()): string =>
  `${now.toString(36).padStart(WHEN, '0')}${random}.${Buffer.byteLength(page) > LONGEST_PAGE ? '' : Buffer.from(page).toString('base64url')}`

/** The page a sign-in is for: one of this site's, or the front page where it does not say. */
export const pageIn = (state: string): string => {
  const page = Buffer.from(state.split('.')[1] ?? '', 'base64url').toString()
  return isOwnPath(page) ? page : '/'
}

/** Whether a sign-in began so lately that its cookie would be here still, if the browser kept any. */
export const beganJustNow = (state: string, now = Date.now()): boolean => {
  const began = Number.parseInt(state.slice(0, WHEN), 36)
  return began <= now && now - began < FLOW_MINUTES * 60 * 1000
}

/**
 * A path on this site, as a browser would read it: nothing that it would take
 * for another site, once it has dropped what it drops from an address.
 */
export const isOwnPath = (path: string | null | undefined): path is string => {
  if (typeof path !== 'string' || !path.startsWith('/')) return false
  if ([...path].some((letter) => letter === '\\' || letter.charCodeAt(0) <= 0x20 || letter.charCodeAt(0) === 0x7f)) return false
  try {
    return new URL(path, 'https://own.invalid').origin === 'https://own.invalid'
  } catch {
    return false
  }
}
