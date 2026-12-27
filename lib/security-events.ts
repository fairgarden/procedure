import { decodeJwt } from 'jose'
import { atMost } from '@fairgarden/policy/delivery'
import { receiveEvent } from '@fairgarden/policy/signals'
import { failure } from './api.ts'
import { serverMetadata } from './auth.ts'
import { withoutValues } from './log.ts'
import { changeClaims, endSessionsOf } from './people.ts'
import { holding, revoke } from './revocations.ts'
import { servicesOf } from './services.ts'
import { resolveSite, type Site } from './site.ts'

/**
 * `POST /api/v1alpha1/securityevents`: what is known here of somebody from
 * when they signed in has changed, and they need not sign in again for that to
 * hold. The contract is `@fairgarden/policy`'s: see its `signals.ts`.
 *
 * - The members service says that what somebody is to the organization has
 *   changed, and not what they are now, so they do sign in again: whoever set
 *   the organization up was an officer while they did, and is an advisor or a
 *   member from the moment its members are invited.
 * - The id service says that every session of somebody is over, or those of one
 *   sign-in; or what they let this service know now.
 */
export const takeEvent = async (request: Request, segment: unknown): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return failure(404, 'NotFound', 'There is no such site.')
  const { tenant, issuer, url } = site
  try {
    // Not one of an organization that follows this one, whatever it is called: who is a member there is nothing to this one.
    const among = (await servicesOf(site)).flatMap((service) => (service.name === 'members' && !service.follows ? [service.url] : []))
    return await receiveEvent(request, {
      audience: url,
      subjects: issuer,
      among,
      revoke: (sub) => endSessionsOf(tenant, sub),
      id: (await saysItIsFrom(issuer, request))
        ? {
            jwks: await keysOf(site),
            endSessions: ({ sub, before }) => holding(tenant, sub, (tx) => revoke(tx, tenant, 'told', sub, before)),
            endSignIn: ({ sub, sid }) => holding(tenant, sub, (tx) => revoke(tx, tenant, 'sign-in', sid)),
            changeClaims: (change) => changeClaims(tenant, change),
          }
        : undefined,
    })
  } catch (error) {
    console.error('[procedure] an event could not be taken', withoutValues(error))
    return failure(503, 'ServiceUnavailable', 'It could not be taken just now. Send it again.')
  }
}

/** Whether an event says that it is from somebody, which `receiveEvent` is still to check: the id service is only asked for its keys where one is its own. */
const saysItIsFrom = async (issuer: string, request: Request): Promise<boolean> => {
  try {
    return decodeJwt(await atMost(request.clone(), 16 * 1024).text()).iss === issuer
  } catch {
    return false
  }
}

const keysOf = async (site: Site): Promise<string> => {
  const { jwks_uri: keys } = await serverMetadata(site)
  if (!keys) throw new Error('The id service does not say where its keys are')
  return keys
}
