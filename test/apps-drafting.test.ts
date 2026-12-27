import { generateKeyPairSync } from 'node:crypto'
import type { JWK } from 'jose'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { DRAFTS_PATH, draftsOf, sendDraft, type FormPart, type PolicyDraft } from '@fairgarden/policy/drafting'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** An app writes a draft for somebody who looks after it and lets it: that, and nothing else. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'oak.example'
const MEMBERS = 'https://members.oak.example/members'
const APPLICATION = 'membership.fairgarden.org/policies/application'

const pair = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  return { key: { ...(privateKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256' }, published: { ...(publicKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256', use: 'sig' } }
}
const keys = pair()

let apps: typeof import('@fairgarden/procedure/lib/apps')
let people: typeof import('@fairgarden/procedure/lib/people')
let drafts: typeof import('@fairgarden/procedure/lib/drafts')
let site: import('@fairgarden/procedure/lib/site').Site

const drafting = (user: string, key = keys.key) => ({ issuer: MEMBERS, key, to: site.url, user })
const asked = (question: string): FormPart => ({ question: { asks: question, answer: 'paragraph', required: true } })
const send = (user: string, form: FormPart[], metadata: PolicyDraft['metadata'] = {}) => sendDraft(drafting(user), { metadata, spec: { standard: APPLICATION, form, message: 'Ask why' } })

/** Put some documents in force, as if whoever has to had agreed: a committee takes a vote of the members. */
const adopt = async (change: (handbook: import('@fairgarden/procedure/lib/handbook/model').Handbook) => void) => {
  const draft = await drafts.createDraft(TENANT, 'ana', { title: 'Our documents' })
  await drafts.editDraft(TENANT, draft.id, 'ana', change)
  await drafts.promote(TENANT, draft.id, 'ana')
}

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(22000 + (process.pid % 1000)))
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://members.{tenant}/members')
  apps = await import('@fairgarden/procedure/lib/apps')
  people = await import('@fairgarden/procedure/lib/people')
  drafts = await import('@fairgarden/procedure/lib/drafts')
  const { resolveSite } = await import('@fairgarden/procedure/lib/site')
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
  for (const [sub, roles] of Object.entries({ ana: ['officers'], ben: ['officers'], greta: ['greeter'], max: [] })) {
    await people.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles })
  }
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.hostname === '127.0.0.1') return real(input, init)
    const request = new Request(url, { ...init, ...(init?.body ? { duplex: 'half' } : {}) } as RequestInit)
    if (request.url === `${MEMBERS}/auth/jwks`) return Response.json({ keys: [keys.published] })
    if (request.url.startsWith(`${site.url}${DRAFTS_PATH}`)) return request.method === 'GET' ? apps.draftsFor(site, request) : apps.takeDraft(site, request)
    throw new Error(`Nobody is at ${request.url}`)
  })
  await adopt((handbook) => {
    handbook.organization.name = 'Oak Street'
    handbook.organization.timeZone = 'America/New_York'
  })
}, 60_000)

afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const whoIs = (sub: string) => people.standingOf(TENANT, sub)

describe('an app that writes drafts for somebody', () => {
  it('writes none for anybody who has not let it, and says where they do', async () => {
    const { suggested, ...status } = (await draftsOf(drafting('ana'), APPLICATION)).status
    expect(status).toEqual({ granted: false, grantUrl: `${site.url}/apps/members` })
    // There is none yet: this is what others ask.
    expect(suggested!.form.filter((part) => 'question' in part).length).toBeGreaterThan(3)
    await expect(send('ana', [asked('Why do you want to join?')])).rejects.toMatchObject({ code: 403, reason: 'NotGranted' })
    await expect(draftsOf(drafting('ana', pair().key), APPLICATION)).rejects.toMatchObject({ code: 401 })
    // Of nothing else, whoever asks.
    await expect(draftsOf(drafting('ana'), 'membership.fairgarden.org/policies/joining')).rejects.toMatchObject({ code: 401 })
  })

  it('is let by whoever looks after it, who is an officer until the documents say', async () => {
    expect(await apps.letWrite(site, await whoIs('greta'), 'members', [APPLICATION])).toBe(false)
    expect(await apps.letWrite(site, await whoIs('ana'), 'id', [APPLICATION])).toBe(false)
    expect(await apps.letWrite(site, await whoIs('ana'), 'members', ['membership.fairgarden.org/policies/joining'])).toBe(false)
    expect(await apps.letWrite(site, await whoIs('ana'), 'members', [APPLICATION])).toBe(true)
    expect((await draftsOf(drafting('ana'), APPLICATION)).status.granted).toBe(true)
  })

  it('writes one in their name, in front of whoever has to agree, and goes on with it', async () => {
    // Sent twice at once, it is one.
    const [one, other] = await Promise.allSettled([1, 2].map(() => send('ana', [{ heading: 'About you' }, asked('Why do you want to join?')])))
    const [sent] = [one, other].flatMap((each) => (each.status === 'fulfilled' ? [each.value] : []))
    expect([one.status, other.status].sort()).toEqual(['fulfilled', 'rejected'])
    expect(sent.status).toMatchObject({ state: 'review', title: 'The membership application', url: `${site.url}/drafts/${sent.metadata.name}` })
    expect(sent.spec.form).toEqual([{ heading: 'About you' }, { question: { id: 'why-do-you-want-to-join', asks: 'Why do you want to join?', answer: 'paragraph', required: true } }])
    const draft = (await drafts.findDraft(TENANT, sent.metadata.name!))!
    expect(draft).toMatchObject({ author: 'ana', summary: 'Ask why', via: { app: 'members', standard: APPLICATION } })

    // A second is not started beside it, nor written over what somebody changed meanwhile.
    await expect(send('ana', [asked('Who are you?')])).rejects.toMatchObject({ code: 409, reason: 'Conflict' })
    await expect(send('ana', [asked('Who are you?')], { name: sent.metadata.name, resourceVersion: 'another' })).rejects.toMatchObject({ code: 409 })
    await expect(send('ana', sent.spec.form, sent.metadata)).rejects.toMatchObject({ code: 422, reason: 'NothingChanged' })
    const { items } = await draftsOf(drafting('ana'), APPLICATION)
    expect(items).toEqual([sent])
    const again = await send('ana', [...sent.spec.form, asked('What do you like to do?')], items[0].metadata)
    expect(again.metadata.name).toBe(sent.metadata.name)
    expect(again.spec.form).toHaveLength(3)
    // Nothing is in force by any of it.
    expect((await draftsOf(drafting('ana'), APPLICATION)).status.inForce).toBeUndefined()
  })

  it('refuses what is no form', async () => {
    const [{ metadata }] = (await draftsOf(drafting('ana'), APPLICATION)).items
    await expect(send('ana', [{ words: 'Just join.' }], metadata)).rejects.toMatchObject({ code: 422, message: 'Ask at least one thing.' })
    await expect(send('ana', [{ question: { asks: 'x'.repeat(700), answer: 'line', required: true } }], metadata)).rejects.toMatchObject({ code: 422, reason: 'Invalid' })
  })

  it('is whose the documents say it is, for as long as they do, and stops when they stop it', async () => {
    const { addStarter } = await import('@fairgarden/procedure/lib/handbook/starters')
    await adopt((handbook) => {
      handbook.committees.membership = { id: 'membership', name: 'Membership Committee' }
      handbook.positions.greeter = { id: 'greeter', title: 'Greeter', on: ['committee:membership'] }
      addStarter(handbook, 'looking-after-our-apps')
      const policy = handbook.policies['who-looks-after-each-app']
      if (policy.kind === 'choice') policy.outcomes[0].label = 'the membership committee'
    })
    expect(await apps.whoLooksAfter(TENANT, 'members')).toEqual({ who: 'the membership committee', authority: 'committee:membership' })
    expect(await apps.letWrite(site, await whoIs('max'), 'members', [APPLICATION])).toBe(false)
    expect(await apps.letWrite(site, await whoIs('greta'), 'members', [APPLICATION])).toBe(true)
    // Ana's is not one she works on: she would not see it here either, and one is enough.
    expect((await draftsOf(drafting('greta'), APPLICATION)).items).toEqual([])
    const hers = await send('greta', [asked('What do you grow?')])
    expect((await drafts.findDraft(TENANT, hers.metadata.name!))!.groups).toEqual(['committee:membership'])

    // Off the committee, what she let it do is of no use to it.
    await people.rememberSignIn(TENANT, { sub: 'greta', email: null, ...justNow(), name: 'greta', member: true, roles: [] })
    await expect(send('greta', [asked('What do you eat?')], hers.metadata)).rejects.toMatchObject({ code: 403, reason: 'NotTheirs', message: 'An officer does this, or the membership committee.' })
    await apps.stopWriting(TENANT, 'ana', 'members')
    await expect(send('ana', [asked('Who are you?')])).rejects.toMatchObject({ code: 403, reason: 'NotGranted' })
  })

  it('is told at once of one that is not changed here, before anybody writes it', async () => {
    const { inForce } = await import('@fairgarden/procedure/lib/documents')
    const { addStarter } = await import('@fairgarden/procedure/lib/handbook/starters')
    const { APPLICATION: standard, standardsIn } = await import('@fairgarden/procedure/lib/handbook/standards')
    const { handbook } = await inForce(TENANT)
    expect(apps.keptElsewhere(handbook, standard)).toBeUndefined()
    if (!standardsIn(handbook).has(standard)) addStarter(handbook, 'what-applicants-are-asked')
    const { id } = standardsIn(handbook).get(standard)!
    expect(apps.keptElsewhere(handbook, standard)).toBeUndefined()
    const holds = { [`policies/${id}`]: 'as-it-came' }
    const repository = { digest: 'x', builtAt: '2026-12-01T00:00:00.000Z', holds }
    expect(apps.keptElsewhere({ ...handbook, repository }, standard)).toBe('repository')
    // Unless a draft here is proposed there.
    expect(apps.keptElsewhere({ ...handbook, repository: { ...repository, changeable: true } }, standard)).toBeUndefined()
    expect(apps.keptElsewhere({ ...handbook, origins: { trust: { id: 'trust', name: 'The Trust', kind: 'parent', holds } } }, standard)).toBe('organization')
  })

  it('goes back to the app it came from, and nowhere else', () => {
    const app = { url: MEMBERS }
    expect(apps.backTo(app, '/application-form')).toBe(`${MEMBERS}/application-form`)
    for (const path of [undefined, 'https://elsewhere.example', '//elsewhere.example', '/../../elsewhere', '/../id', '@elsewhere.example', '.elsewhere.example']) {
      expect(apps.backTo(app, path)).toMatch(/^https:\/\/members\.oak\.example\/members(\/\/elsewhere\.example)?$/)
    }
  })
})
