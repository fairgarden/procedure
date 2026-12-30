import { importJWK } from 'jose'
import * as client from 'openid-client'
import { signingKey } from './client-keys.ts'
import { getConfig } from './config.ts'
import { stateFor } from './flow-state.ts'
import { withoutValues } from './log.ts'
import type { Flow } from './session.ts'
import type { Site } from './site.ts'

/**
 * Signing in with the id service, as FAPI 2.0 has every client do it: what is
 * asked for goes ahead of the browser (PAR), signed for with a key only
 * procedure has; and the code that comes back is exchanged with proof of holding
 * another (DPoP), PKCE as ever besides. Nothing the browser carries is of use
 * to anyone else, and procedure shares no secret with the id service.
 *
 * It asks who someone is, so others see who wrote and approved what, and
 * whether they are a member, since nobody else may read anything here. Each
 * site signs in with the id service's issuer for its own tenant, with that
 * site's keys.
 */

/** How long what an id service says of itself is gone by: another release of it has other claims to say. */
const ASK_AGAIN_MS = 10 * 60_000
const discovered = new Map<string, { at: number; metadata: Promise<client.ServerMetadata> }>()

/** An http issuer is only ever local development. */
const locally = (issuer: string) => (issuer.startsWith('http:') ? [client.allowInsecureRequests] : [])

/** What a site's id service says of itself. */
export const serverMetadata = ({ issuer }: Pick<Site, 'issuer'>): Promise<client.ServerMetadata> => {
  const known = discovered.get(issuer)
  if (known && Date.now() - known.at < ASK_AGAIN_MS) return known.metadata
  // A preview can be asked for any number of tenants.
  if (discovered.size > 200) discovered.clear()
  const metadata = client
    .discovery(new URL(issuer), getConfig().clientId, undefined, undefined, { execute: locally(issuer) })
    .then((configuration) => configuration.serverMetadata())
    .catch((error: unknown) => {
      // It does not answer now: what it said last is more than nothing.
      if (known) return known.metadata
      discovered.delete(issuer)
      throw error
    })
  discovered.set(issuer, { at: Date.now(), metadata })
  return metadata
}

/** Procedure as a client of a site's id service; `key` for asking it for anything. */
const configurationFor = async (site: Site, key?: client.ClientAuth): Promise<client.Configuration> => {
  const configuration = new client.Configuration(await serverMetadata(site), getConfig().clientId, undefined, key)
  for (const allow of locally(site.issuer)) allow(configuration)
  return configuration
}

const signed = async (site: Site): Promise<client.Configuration> => {
  // First, so that a key is only ever made for a site its id service answers for.
  await serverMetadata(site)
  const jwk = await signingKey(site.tenant)
  const key = (await importJWK(jwk, jwk.alg)) as CryptoKey
  return configurationFor(site, client.PrivateKeyJwt({ key, kid: jwk.kid }))
}

/**
 * Who they are and what to call them; and where the site has a members
 * service, which the id service asks on their behalf, whether they are one.
 */
const scopesOf = (metadata: client.ServerMetadata) => ['openid', 'email', 'profile', ...(saysWhoIsMember(metadata) ? ['membership'] : [])].join(' ')
const saysWhoIsMember = ({ scopes_supported: supported = [] }: client.ServerMetadata) => supported.includes('membership')

/** Whether there is anything here that says who the members are: until there is, nobody can come in. */
export const hasMembers = async (site: Pick<Site, 'issuer'>): Promise<boolean> => {
  try {
    return saysWhoIsMember(await serverMetadata(site))
  } catch {
    // It cannot be reached now, which says nothing of what there is.
    return true
  }
}

const callbackUrl = (site: Site) => `${site.url}/auth/callback`

/** How long somebody waits to be sent to the id service. */
const LONGEST_WAIT_MS = 10_000

/** What the id service says, or that it took longer than anybody waits. */
const within = async <T>(ms: number, asked: Promise<T>): Promise<T> => {
  let stop = () => {}
  const late = new Promise<never>((_, reject) => {
    const timer = setTimeout(() => reject(new Error(`The id service said nothing for ${ms / 1000} seconds`)), ms)
    stop = () => clearTimeout(timer)
  })
  try {
    return await Promise.race([asked, late])
  } finally {
    stop()
  }
}

/**
 * Where to send the browser to sign in for a page, and what to remember until
 * it is back. `consent` asks the person again what to share, for when they
 * declined something joining needs. It throws where the id service cannot be
 * reached.
 */
export const beginSignIn = (site: Site, page: string, { consent = false } = {}): Promise<{ url: URL; flow: Omit<Flow, 'tenant'> }> =>
  within(
    LONGEST_WAIT_MS,
    (async () => {
      const configuration = await signed(site)
      const verifier = client.randomPKCECodeVerifier()
      const flow: Omit<Flow, 'tenant'> = {
        verifier,
        state: stateFor(page, client.randomState()),
        nonce: client.randomNonce(),
        ...(consent ? { again: true } : {}),
      }
      const url = await client.buildAuthorizationUrlWithPAR(configuration, {
        redirect_uri: callbackUrl(site),
        scope: scopesOf(configuration.serverMetadata()),
        ...(consent ? { prompt: 'consent' } : {}),
        code_challenge: await client.calculatePKCECodeChallenge(verifier),
        code_challenge_method: 'S256',
        state: flow.state,
        nonce: flow.nonce,
      })
      return { url, flow }
    })()
  )

/**
 * How far the clock of the id service can be ahead of this one: as far as for
 * what it tells of (`receiveEvent`). Until the moment of an ID token from
 * later than that is here, ending everything of somebody's would not end the
 * session it begins, and what they share could not change. The library looks
 * at how old a token is, and not at this.
 */
const CLOCKS_APART_S = 60

/**
 * Exchange the code the id service sent back for who signed in, and the
 * language they read, which is for the browser to go by rather than for the
 * session.
 */
export const completeSignIn = async (site: Site, search: string, flow: Flow) => {
  const configuration = await signed(site)
  // Rebuilt from the site's URL, so the redirect URI matches exactly
  // whatever proxy the request came through.
  const current = new URL(`${callbackUrl(site)}${search}`)
  const tokens = await client.authorizationCodeGrant(
    configuration,
    current,
    { pkceCodeVerifier: flow.verifier, expectedState: flow.state, expectedNonce: flow.nonce, idTokenExpected: true },
    undefined,
    // Procedure only wants to know who it is, which the ID token says: the
    // access token is let go, and with it the key it was issued to.
    { DPoP: client.getDPoPHandle(configuration, await client.randomDPoPKeyPair('ES256')) }
  )
  const claims = tokens.claims()!
  // Whoever runs this reads it in the log; whoever was signing in, that it did not work.
  if (claims.iat > Date.now() / 1000 + CLOCKS_APART_S) throw new Error(`The clock of the id service is more than ${CLOCKS_APART_S} seconds ahead of this one, so nobody can sign in: one of the two is wrong`)
  const { claims_supported: supported = [] } = configuration.serverMetadata()
  const textIn = (value: unknown) => (typeof value === 'string' && value ? value : undefined)
  // Null is that they do not share it: said only by an id service that has it to say.
  const told = (claim: 'name' | 'email', value: string | undefined) => value ?? (claim in claims || supported.includes(claim) ? null : undefined)
  const membership = claims.membership as { status?: string; roles?: unknown } | undefined
  // Whoever is setting the organization up is no member of it yet, and writes what it starts from.
  const member = ['active', 'probationary', 'organizer'].includes(membership?.status ?? '')
  return {
    session: {
      sub: claims.sub,
      sid: textIn(claims.sid),
      toldAt: claims.iat * 1000,
      // Only ever one they have proven is theirs, whatever the service sends.
      email: told('email', claims.email_verified === true ? textIn(claims.email) : undefined),
      name: told('name', textIn(claims.name)),
      idToken: tokens.id_token!,
    },
    /** One of the membership: not one who has lapsed, or is suspended. */
    member,
    /** Helps the group from outside it, and has no part in what it decides: whatever roles they had here do not count. */
    advisor: membership?.status === 'advisor',
    /** What they have been assigned, in the words of whichever service does: positions and groups, for `positions.ts` to read. */
    roles: member && Array.isArray(membership?.roles) ? membership.roles.filter((role): role is string => typeof role === 'string').slice(0, 50) : [],
    preferences: { locale: textIn(claims.locale) },
  }
}

/**
 * Where somebody is signed out of the id service as well, which is where they
 * stay: it says so, and nothing sends them from there to sign in again.
 * Undefined where nobody knows where that is just now.
 */
export const signOutUrl = async (site: Site, idToken: string | undefined): Promise<string | undefined> => {
  try {
    const configuration = await within(LONGEST_WAIT_MS, configurationFor(site))
    return client.buildEndSessionUrl(configuration, idToken ? { id_token_hint: idToken } : {}).href
  } catch (error) {
    console.error('[procedure] somebody is signed out here, and not of the id service', withoutValues(error))
    return undefined
  }
}
