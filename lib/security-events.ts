import { receiveEvent } from '@fairgarden/policy/signals'
import { failure } from './api.ts'
import { endSessionsOf } from './people.ts'
import { servicesOf } from './services.ts'
import { resolveSite } from './site.ts'

/**
 * `POST /api/v1alpha1/securityevents`: the members service saying that what
 * somebody is to the organization has changed. What they may do here is only
 * known from when they signed in, so they do that again: whoever set the
 * organization up was an officer while they did, and is an advisor or a member
 * from the moment its members are invited. The contract is
 * `@fairgarden/policy`'s: see its `signals.ts`.
 */
export const takeEvent = async (request: Request, segment: unknown): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return failure(404, 'NotFound', 'There is no such site.')
  // Not one of an organization that follows this one, whatever it is called: who is a member there is nothing to this one.
  const among = (await servicesOf(site)).flatMap(({ name, url, follows }) => (name === 'members' && !follows ? [url] : []))
  return receiveEvent(request, { audience: site.url, subjects: site.issuer, among, revoke: (sub) => endSessionsOf(site.tenant, sub) })
}
