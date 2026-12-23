import { EncryptJWT, jwtDecrypt, type JWTPayload } from 'jose'
import { cookies } from 'next/headers'
import { getConfig } from './config.ts'
import { readsHere } from './people.ts'
import type { Site } from './site.ts'

/**
 * The procedure session, and the state of a sign-in in progress, each kept in
 * an encrypted cookie: nothing about a session is stored server side. Each
 * names the tenant it was made on, and is scoped to that site's path, so a
 * session on one site is never taken for one on another — on a preview,
 * where every tenant shares an origin, least of all.
 */

const SESSION_COOKIE = 'fg_procedure_session'
const FLOW_COOKIE = 'fg_procedure_flow'
const WANTED_COOKIE = 'fg_procedure_wanted'
const SESSION_HOURS = 12

export interface Session {
  /** The site it was made on: a tenant's hostname. */
  tenant: string
  sub: string
  /** Null when they have not verified it yet, and missing when they did not share it. */
  email?: string | null
  emailVerified: boolean
  name: string | null
  /** Sent back to the id service when signing out, to say who. */
  idToken: string
  /** When it was made, in milliseconds. */
  at?: number
}

export interface Flow {
  tenant: string
  verifier: string
  state: string
  nonce: string
  returnTo: string
  /** Somebody who was told they are no member, having that looked at again. */
  again?: boolean
}

/** The page somebody came for who turned out to be no member: where to take them once they are one. */
export interface Wanted {
  tenant: string
  /** Whose it is: another account in the same browser came for nothing. */
  sub: string
  page: string
  /** When they last had it looked at again, and were still not one, in milliseconds. */
  checkedAt?: number
}

const seal = (payload: JWTPayload, expires: string) =>
  new EncryptJWT(payload)
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuedAt()
    .setExpirationTime(expires)
    .encrypt(getConfig().sessionKeys[0])

// Sealed with the newest key; opened with whichever still works, so a cookie
// sealed before a rotation outlives it.
const open = async <T>(value: string | undefined): Promise<T | undefined> => {
  if (!value) return undefined
  for (const key of getConfig().sessionKeys) {
    try {
      const { payload } = await jwtDecrypt(value, key)
      return payload as T
    } catch {
      // not this key, or not a cookie of ours
    }
  }
  return undefined
}

// Only this site's own paths: inside a monolith the other apps share the
// origin, and on a preview every tenant does.
const cookiePath = (site: Site) => site.basePath || '/'

const cookieOptions = (site: Site) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: site.url.startsWith('https:'),
  path: cookiePath(site),
})

/**
 * Who signed in on this site, whether or not they are a member and it still
 * counts: for signing them out. A session made on another site is none.
 */
export const signedIn = async (site: Site): Promise<Session | undefined> => {
  const session = await open<Session>((await cookies()).get(SESSION_COOKIE)?.value)
  return session?.tenant === site.tenant ? session : undefined
}

export interface Known {
  /** The session of somebody who may use this. */
  session?: Session
  /** Somebody who signed in and may not, to be told so. */
  outsider?: Session
}

/**
 * Who signed in, and whether this is for them. It is asked each time, so one
 * who is no longer a member as they sign in again is out everywhere; and one
 * whose session was ended meanwhile is nobody until they do.
 */
export const knownSession = async (site: Site): Promise<Known> => {
  const session = await signedIn(site)
  if (!session) return {}
  const { reads, since } = await readsHere(site.tenant, session.sub)
  if (since && (session.at ?? 0) < since.getTime()) return {}
  return reads ? { session } : { outsider: session }
}

/**
 * The session on this site of somebody who may use it, which is a member, or
 * an advisor. Everything here goes by this one, and so is closed to anybody
 * else: anyone at all can have an account with the id service.
 */
export const currentSession = async (site: Site): Promise<Session | undefined> => (await knownSession(site)).session

export const startSession = async (site: Site, session: Omit<Session, 'tenant' | 'at'>) => {
  ;(await cookies()).set(
    SESSION_COOKIE,
    await seal({ ...session, tenant: site.tenant, at: Date.now() }, `${SESSION_HOURS}h`),
    { ...cookieOptions(site), maxAge: SESSION_HOURS * 60 * 60 }
  )
}

export const endSession = async (site: Site) => {
  ;(await cookies()).delete({ name: SESSION_COOKIE, path: cookiePath(site) })
}

export const saveFlow = async (site: Site, flow: Omit<Flow, 'tenant'>) => {
  ;(await cookies()).set(FLOW_COOKIE, await seal({ ...flow, tenant: site.tenant }, '10m'), {
    ...cookieOptions(site),
    maxAge: 10 * 60,
  })
}

export const takeFlow = async (site: Site): Promise<Flow | undefined> => {
  const store = await cookies()
  const flow = await open<Flow>(store.get(FLOW_COOKIE)?.value)
  store.delete({ name: FLOW_COOKIE, path: cookiePath(site) })
  return flow?.tenant === site.tenant ? flow : undefined
}

const WANTED_MINUTES = 60
/** How long after somebody had it looked at again they are told that nothing came of it. */
const JUST_NOW = 2 * 60 * 1000

export const saveWanted = async (site: Site, wanted: Omit<Wanted, 'tenant'>) => {
  ;(await cookies()).set(WANTED_COOKIE, await seal({ ...wanted, tenant: site.tenant }, `${WANTED_MINUTES}m`), {
    ...cookieOptions(site),
    maxAge: WANTED_MINUTES * 60,
  })
}

/** What `sub` came for on this site: nobody else's, and only a page of this site. */
export const wantedPage = async (site: Site, sub: string): Promise<Wanted | undefined> => {
  const wanted = await open<Wanted>((await cookies()).get(WANTED_COOKIE)?.value)
  return wanted?.tenant === site.tenant && wanted.sub === sub && isOwnPath(wanted.page) ? wanted : undefined
}

export const forgetWanted = async (site: Site) => {
  ;(await cookies()).delete({ name: WANTED_COOKIE, path: cookiePath(site) })
}

/** Whether they had it looked at again only just now: after that, that they are still no member is nothing new to tell them. */
export const justChecked = (wanted: Wanted | undefined, now = Date.now()): boolean => wanted?.checkedAt !== undefined && now - wanted.checkedAt < JUST_NOW

/**
 * Where somebody goes once they have signed in, by whether this is for them.
 * A member goes where they were going: or, back through the front door, to
 * the page they came for before they were one. Somebody who is no member goes
 * to the front page, which says so, and what they came for is kept for them.
 */
export const afterSignIn = async (site: Site, { sub, reads, returnTo, again = false }: { sub: string; reads: boolean; returnTo: string; /** They asked to have it looked at again. */ again?: boolean }, now = Date.now()): Promise<string> => {
  const wanted = await wantedPage(site, sub)
  if (reads) {
    await forgetWanted(site)
    return returnTo === '/' && wanted ? wanted.page : returnTo
  }
  const page = returnTo === '/' ? (wanted?.page ?? '/') : returnTo
  // Nothing to keep for somebody who came for no page and asked nothing: and what another account left is not theirs.
  if (page === '/' && !again) await forgetWanted(site)
  else await saveWanted(site, { sub, page, ...(again ? { checkedAt: now } : {}) })
  return '/'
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
