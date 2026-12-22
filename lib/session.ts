import { EncryptJWT, jwtDecrypt, type JWTPayload } from 'jose'
import { cookies } from 'next/headers'
import { getConfig } from './config.ts'
import { isMember } from './people.ts'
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
}

export interface Flow {
  tenant: string
  verifier: string
  state: string
  nonce: string
  returnTo: string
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
 * Who signed in on this site, whether or not they are a member: for telling
 * them so, and signing them out. A session made on another site is none.
 */
export const signedIn = async (site: Site): Promise<Session | undefined> => {
  const session = await open<Session>((await cookies()).get(SESSION_COOKIE)?.value)
  return session?.tenant === site.tenant ? session : undefined
}

/**
 * The session on this site of somebody who may use it, which is a member.
 * Everything here goes by this one, and so is closed to anybody else: anyone
 * at all can have an account with the id service. It is asked each time, so
 * one who is no longer a member as they sign in again is out everywhere.
 */
export const currentSession = async (site: Site): Promise<Session | undefined> => {
  const session = await signedIn(site)
  return session && (await isMember(site.tenant, session.sub)) ? session : undefined
}

export const startSession = async (site: Site, session: Omit<Session, 'tenant'>) => {
  ;(await cookies()).set(
    SESSION_COOKIE,
    await seal({ ...session, tenant: site.tenant }, `${SESSION_HOURS}h`),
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
