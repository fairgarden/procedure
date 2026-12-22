import { replaceKeys } from './client-keys.ts'
import { atMost } from '@fairgarden/policy/delivery'
import { operate, Refused } from './operator.ts'
import { resolveSite } from './site.ts'

/**
 * `POST /api/v1alpha1/keyrotations`: whoever runs the deployment having the
 * keys procedure signs in to the id service with replaced before their time, as
 * after a leak. The id service has the same for its own, with more kinds of
 * key; see `operator.ts` for how they are known, and `client-keys.ts` for what
 * becomes of the keys.
 */

const VERSION = 'procedure.fairgarden.org/v1alpha1'

const answer = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

const failure = (code: number, reason: string, message: string) =>
  answer(code, { apiVersion: 'v1', kind: 'Status', metadata: {}, status: 'Failure', code, reason, message })

/** What is asked for, or what is wrong with it. It is done once, so a field misspelt has to be said. */
const read = (body: unknown): { retire: boolean; allTenants: boolean } | string => {
  const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
  if (!isObject(body) || !isObject(body.spec)) return 'Send a KeyRotation with a spec.'
  if ((body.apiVersion ?? VERSION) !== VERSION || (body.kind ?? 'KeyRotation') !== 'KeyRotation') {
    return `Send a ${VERSION} KeyRotation.`
  }
  const { retire = false, allTenants = false, ...others } = body.spec
  const [unknown] = Object.keys(others)
  if (unknown !== undefined) return `spec.${unknown} means nothing here: there are retire and allTenants.`
  if (typeof retire !== 'boolean' || typeof allTenants !== 'boolean') return 'spec.retire and spec.allTenants are true or false.'
  return { retire, allTenants }
}

export const rotateKeys = async (request: Request, tenant: unknown): Promise<Response> => {
  const site = resolveSite(tenant, request.headers)
  if (!site) return failure(404, 'NotFound', 'There is no such site.')
  const spec = read(await atMost(request, 64 * 1024).json().catch(() => undefined))
  if (typeof spec === 'string') return failure(422, 'Invalid', spec)

  const { retire, allTenants } = spec
  const whose = allTenants ? 'every site' : site.tenant
  try {
    const replaced = await operate(request, `${retire ? 'retire' : 'rotate'} the keys of ${whose}`, async (tx) => {
      const keys = await replaceKeys(tx, { tenant: allTenants ? undefined : site.tenant, retire })
      // Not done, so the token is not used up.
      if (keys.length === 0) throw new Refused(404, 'NotFound', `There are no keys of ${whose} yet.`)
      return keys
    })
    return answer(201, {
      apiVersion: VERSION,
      kind: 'KeyRotation',
      metadata: { creationTimestamp: new Date().toISOString() },
      spec,
      status: { replaced: replaced.map(({ tenant: of, kid }) => ({ tenant: of, name: kid })) },
    })
  } catch (error) {
    if (error instanceof Refused) return failure(error.code, error.reason, error.message)
    console.error('[procedure] replacing keys failed', error)
    return failure(500, 'InternalError', 'Something went wrong.')
  }
}
