import { createHash } from 'node:crypto'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from 'jose'
import { afterAll, beforeAll, beforeEach } from 'vitest'

/** What an app has sent, as the service that delivers email is asked. */
export interface Asked {
  path: string
  kind: string
  spec: Record<string, any>
  authorization: string
  body: string
}

/** A service that delivers email, as far as this one sees it: it takes what it is sent, or answers as a test has it. */
export const useDelivery = () => {
  const delivery = {
    url: '',
    asked: [] as Asked[],
    /** What it answers with, by what it is asked. */
    answers: (() => 201) as (asked: Asked) => number,
    /** Each mailing that somebody asked after since, by the key it was sent with. */
    looked: [] as { key: string; authorization: string; path: string }[],
    /** How far one of these is, where that is not at its end: of so many people, by the key it was sent with. */
    became: ((count) => ({ sent: count })) as (count: number, key: string) => Partial<Record<'waiting' | 'sent' | 'delivered' | 'failed' | 'cancelled', number>>,
    /** Whether what came was signed for that service, for this body alone, by one of these keys. */
    isSigned: async ({ authorization, body }: Asked, keys: JSONWebKeySet, issuer: string): Promise<boolean> => {
      const { payload } = await jwtVerify(authorization.replace('Bearer ', ''), createLocalJWKSet(keys), { issuer, audience: delivery.url, typ: 'fg-delivery+jwt', maxTokenAge: '2m', requiredClaims: ['jti', 'exp', 'digest'] })
      return payload.digest === createHash('sha256').update(body).digest('base64url')
    },
  }
  /** What it calls each mailing it has, by the key that came with it, and how many that is for. */
  const mailings = new Map<string, { key: string; count: number }>()
  const server = http.createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const [path, authorization] = [request.url!, request.headers.authorization ?? '']
    const says = (status: number, what: unknown = {}) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(what))
    if (request.method === 'GET') {
      const mailing = mailings.get(path.split('/').at(-1)!)
      if (!mailing) return says(404)
      delivery.looked.push({ key: mailing.key, authorization, path: path.split('/api/v1alpha1/')[1] })
      return says(200, { status: { total: mailing.count, waiting: 0, sent: 0, delivered: 0, failed: 0, cancelled: 0, ...delivery.became(mailing.count, mailing.key) } })
    }
    const { kind, spec } = JSON.parse(body)
    const asked = { path, kind, spec, authorization, body }
    delivery.asked.push(asked)
    const status = delivery.answers(asked)
    if (status >= 300 || kind !== 'Mailing') return says(status)
    const name = createHash('sha256').update(spec.idempotencyKey).digest('hex').slice(0, 20)
    mailings.set(name, { key: spec.idempotencyKey, count: spec.recipients.length })
    says(status, { metadata: { name } })
  })
  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    delivery.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/delivery`
  })
  beforeEach(() => {
    delivery.asked.length = 0
    delivery.looked.length = 0
    mailings.clear()
    delivery.answers = () => 201
    delivery.became = (count) => ({ sent: count })
  })
  afterAll(() => new Promise((resolve) => server.close(resolve)))
  return delivery
}
