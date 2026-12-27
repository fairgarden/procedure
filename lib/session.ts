import { randomUUID } from 'node:crypto'
import { EncryptJWT, jwtDecrypt, type JWTPayload } from 'jose'
import { cookies } from 'next/headers'
import { getConfig } from './config.ts'
import { db } from './db.ts'
import { withoutValues } from './log.ts'
import { asOfNow } from './people.ts'
import { revoke, SESSION_HOURS } from './revocations.ts'
import type { Site } from './site.ts'

/**
 * The procedure session, and the state of a sign-in in progress, each kept in
 * an encrypted cookie: nothing about a session is stored server side, but that
 * one is over before its time (`revocations.ts`). Each names the tenant it was
 * made on, and is scoped to that site's path, so a session on one site is never
 * taken for one on another — on a preview, where every tenant shares an origin,
 * least of all.
 */

const COOKIES = { session: 'fg_procedure_session', flow: 'fg_procedure_flow', wanted: 'fg_procedure_wanted' } as const
interface Sealed {
  session: Session
  flow: Flow
  wanted: Wanted
}
type Kind = keyof Sealed

/** What `knownSession` hands on has the name and the address as they are now; the cookie, as they were at the sign-in. */
export interface Session {
  /** The site it was made on: a tenant's hostname. */
  tenant: string
  sub: string
  /** Null when they share none that is verified, and missing when the id service has no such thing to say. */
  email?: string | null
  /** The same. */
  name?: string | null
  /** Sent back to the id service when signing out, to say who. */
  idToken: string
  /** When it began, by this database's clock, in milliseconds: from before the code it came from was exchanged. */
  at: number
  /** What it goes by where it is over. Missing, like the two after it, in one of the release before. */
  jti?: string
  /** The sign-in it is from, as the id service knows it. Missing where that does not say. */
  sid?: string
  /** When the id service said all this, by its own clock, in milliseconds. */
  toldAt?: number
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

/** The page somebody came for who turned out to be no member, or whose sign-in was over before it began: where to take them once they are let in. */
export interface Wanted {
  tenant: string
  /** Whose it is: another account in the same browser came for nothing. */
  sub: string
  page: string
  /** When they last had it looked at again, and were still not one, in milliseconds. */
  checkedAt?: number
}

/** What a cookie is, sealed in with it: whoever has one can send it under the name of another. Of this app, since others may have the same secret. */
const typeOf = (kind: Kind) => `fg-procedure-${kind}`

/**
 * What only that kind has of the cookies of the release before, which say
 * nothing of what they are. For this release alone: the next takes this out,
 * and what goes by it in `open`, since none of those lasts longer than a
 * session does.
 */
const KNOWN_BY = { session: 'idToken', flow: 'verifier', wanted: 'page' } as const satisfies { [Of in Kind]: keyof Sealed[Of] }

const seal = (kind: Kind, payload: JWTPayload, expires: string) =>
  new EncryptJWT(payload)
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM', typ: typeOf(kind) })
    .setIssuedAt()
    .setExpirationTime(expires)
    .encrypt(getConfig().sessionKeys[0])

// Sealed with the newest key; opened with whichever still works, so a cookie
// sealed before a rotation outlives it. One made on another site is none here.
const open = async <Of extends Kind>(site: Site, kind: Of): Promise<Sealed[Of] | undefined> => {
  const value = (await cookies()).get(COOKIES[kind])?.value
  if (!value) return undefined
  for (const key of getConfig().sessionKeys) {
    try {
      const { payload, protectedHeader } = await jwtDecrypt(value, key)
      const isOne = protectedHeader.typ === undefined ? KNOWN_BY[kind] in payload : protectedHeader.typ === typeOf(kind)
      return isOne && payload.tenant === site.tenant ? (payload as unknown as Sealed[Of]) : undefined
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

export interface Known {
  /** The session of somebody who may use this. */
  session?: Session
  /** Somebody who signed in and may not, to be told so. */
  outsider?: Session
}

/**
 * Who signed in, and whether this is for them. It is asked each time, so one
 * who is no longer a member as they sign in again is out everywhere; and one
 * whose session is over is nobody until they do. Where that cannot be looked
 * up it throws, and nobody is taken for either.
 */
export const knownSession = async (site: Site): Promise<Known> => {
  const session = await open(site, 'session')
  if (!session) return {}
  const { over, reads, name, email } = await asOfNow(session).catch((error: unknown) => {
    throw withoutValues(error)
  })
  if (over) return {}
  const now = { ...session, name, email }
  return reads ? { session: now } : { outsider: now }
}

/**
 * The session on this site of somebody who may use it, which is a member, or
 * an advisor. Everything here goes by this one, and so is closed to anybody
 * else: anyone at all can have an account with the id service.
 */
export const currentSession = async (site: Site): Promise<Session | undefined> => (await knownSession(site)).session

export const startSession = async (site: Site, session: Omit<Session, 'tenant' | 'jti'>) => {
  ;(await cookies()).set(
    COOKIES.session,
    await seal('session', { ...session, tenant: site.tenant, jti: randomUUID() }, `${SESSION_HOURS}h`),
    { ...cookieOptions(site), maxAge: SESSION_HOURS * 60 * 60 }
  )
}

/**
 * Sign out of this site: here, and wherever else a copy of the cookie is. Gives
 * back the session that was, which the id service is told of. This browser is
 * signed out whether or not the copies could be.
 */
export const endSession = async (site: Site): Promise<Session | undefined> => {
  const session = await open(site, 'session')
  ;(await cookies()).delete({ name: COOKIES.session, path: cookiePath(site) })
  if (session?.jti) {
    try {
      await revoke(await db(), site.tenant, 'session', session.jti)
    } catch (error) {
      console.error('[procedure] a session could not be ended but in its own browser', withoutValues(error))
    }
  }
  return session
}

export const saveFlow = async (site: Site, flow: Omit<Flow, 'tenant'>) => {
  ;(await cookies()).set(COOKIES.flow, await seal('flow', { ...flow, tenant: site.tenant }, '10m'), {
    ...cookieOptions(site),
    maxAge: 10 * 60,
  })
}

export const takeFlow = async (site: Site): Promise<Flow | undefined> => {
  const flow = await open(site, 'flow')
  ;(await cookies()).delete({ name: COOKIES.flow, path: cookiePath(site) })
  return flow
}

const WANTED_MINUTES = 60
/** How long after somebody had it looked at again they are told that nothing came of it. */
const JUST_NOW = 2 * 60 * 1000

export const saveWanted = async (site: Site, wanted: Omit<Wanted, 'tenant'>) => {
  ;(await cookies()).set(COOKIES.wanted, await seal('wanted', { ...wanted, tenant: site.tenant }, `${WANTED_MINUTES}m`), {
    ...cookieOptions(site),
    maxAge: WANTED_MINUTES * 60,
  })
}

/** What `sub` came for on this site: nobody else's, and only a page of this site. */
export const wantedPage = async (site: Site, sub: string): Promise<Wanted | undefined> => {
  const wanted = await open(site, 'wanted')
  return wanted?.sub === sub && isOwnPath(wanted.page) ? wanted : undefined
}

export const forgetWanted = async (site: Site) => {
  ;(await cookies()).delete({ name: COOKIES.wanted, path: cookiePath(site) })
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
