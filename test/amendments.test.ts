import { createHash, generateKeyPairSync } from 'node:crypto'
import { importJWK, SignJWT, type JWK } from 'jose'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Handbook, PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { useDatabase } from './helpers/database'
import { meetingAt, ofItsMeeting } from './helpers/meetings'
import { justNow } from './helpers/signing-in'

/** What the meetings service reads of a draft, and tells of how the members voted on it: it alone, and held to all that an officer's word is. */

// What is seen to once an answer is given has its own tests: `seeing-to-pulls.test.ts`.
vi.mock('next/server', () => ({ after: () => {} }))

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
const database = useDatabase()
const TENANT = 'elm.example'
const SEGMENT = `host~${TENANT}`
const SITE = `https://${TENANT}`
const SERVICES = { meetings: `https://meetings.${TENANT}/meetings`, members: `https://members.${TENANT}/members` } as const
const MINUTES = `${SERVICES.meetings}/2027-03-09/minutes`

const pair = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  return { key: { ...(privateKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256' }, published: { ...(publicKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256', use: 'sig' } }
}
const keys = { meetings: pair(), members: pair() }

let drafts: typeof import('@fairgarden/procedure/lib/drafts')
let people: typeof import('@fairgarden/procedure/lib/people')
let outline: typeof import('@fairgarden/procedure/lib/forms/outline')
let routes: { list: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/route'); one: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/route'); change: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/change/route'); votes: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/votes/route') }

interface How {
  from?: keyof typeof SERVICES
  type?: string
  to?: string
  /** What is signed, where that is not what is sent. */
  signs?: string
  key?: JWK
  at?: number
}
const digestOf = (text: string) => createHash('sha256').update(text).digest('base64url')
const ask = async (path: string, body?: unknown, { from = 'meetings', type = 'fg-amendment+jwt', to = SITE, signs, key, at = Date.now() }: How = {}): Promise<{ code: number; body: any }> => {
  const sent = body === undefined ? undefined : JSON.stringify(body)
  const jwk = key ?? keys[from].key
  const token = await new SignJWT({ digest: digestOf(signs ?? sent ?? path) })
    .setProtectedHeader({ alg: 'ES256', kid: 'one', typ: type })
    .setIssuer(SERVICES[from])
    .setAudience(to)
    .setJti('one')
    .setIssuedAt(Math.floor(at / 1000))
    .setExpirationTime(Math.floor(at / 1000) + 60)
    .sign(await importJWK(jwk, 'ES256'))
  const request = new Request(`${SITE}/api/v1alpha1/${path}`, { method: sent === undefined ? 'GET' : 'POST', headers: { host: TENANT, authorization: `Bearer ${token}` }, body: sent })
  const [, name, part] = path.split('?')[0].split('/')
  const params = <Of extends object>(rest: Of) => ({ params: Promise.resolve({ tenant: SEGMENT, ...rest }) })
  const one = () => params({ name: decodeURIComponent(name) })
  const response = await (name === undefined ? routes.list.GET(request, params({})) : part === 'votes' ? routes.votes.POST(request, one()) : part === 'change' ? routes.change.GET(request, one()) : routes.one.GET(request, one()))
  return { code: response.status, body: await response.json() }
}

const today = () => new Date().toISOString().slice(0, 10)
const read = async (draft: string) => (await ask(`amendments/${draft}`)).body
const vote = async (draft: string, spec: object = {}, how?: How) =>
  ask(
    `amendments/${draft}/votes`,
    { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'AmendmentVote', spec: ofItsMeeting({ version: (await read(draft)).status?.version, revision: 1, body: 'membership', heldOn: today(), inFavor: 9, against: 2, abstained: 1, entitled: 20, minutes: MINUTES, ...spec }, meetingAt) },
    how
  )

/** The email to every member that it is to be voted on has gone out to them. */
const haveTheEmail = (id: string) => database.pool.query('delete from procedure_notices where draft = $1', [id])

/** A draft of a change, saved, and in front of everybody unless it says not. */
const draftOf = async (title: string, change: (handbook: Handbook) => void, { sent = true } = {}): Promise<string> => {
  const { id } = await drafts.createDraft(TENANT, 'ana', { title })
  await drafts.editDraft(TENANT, id, 'ana', change)
  await drafts.saveVersion(TENANT, id, 'ana', { message: title })
  if (sent) await drafts.askForReview(TENANT, id, 'ana')
  return id
}
const asked = async (id: string) => drafts.progressOf((await drafts.findDraft(TENANT, id))!)
const readDay = (day: string) => new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
const voteOn = async (id: string) => (await drafts.progressOf((await drafts.findDraft(TENANT, id))!)).vote
const section = (handbook: Handbook, id: string, text: string) => {
  const article = handbook.bylaws.articles.find((one) => one.id === 'garden') ?? (outline.addArticle(handbook, 'Garden'), handbook.bylaws.articles.at(-1)!)
  article.id = 'garden'
  const there = article.sections.find((one) => one.id === id)
  if (there) there.text = text
  else article.sections.push({ id, title: 'Plots', text })
}

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(23000 + (process.pid % 1000)))
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEETINGS_URL', 'https://meetings.{tenant}/meetings')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://members.{tenant}/members')
  drafts = await import('@fairgarden/procedure/lib/drafts')
  people = await import('@fairgarden/procedure/lib/people')
  outline = await import('@fairgarden/procedure/lib/forms/outline')
  routes = {
    list: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/route'),
    one: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/route'),
    change: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/change/route'),
    votes: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/votes/route'),
  }
  for (const [sub, roles] of Object.entries({ ana: ['officers'], ben: ['officers'], max: [] })) {
    await people.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles })
  }
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.hostname === '127.0.0.1') return real(input, init)
    for (const name of ['meetings', 'members'] as const) if (url.href === `${SERVICES[name]}/auth/jwks`) return Response.json({ keys: [keys[name].published] })
    throw new Error(`Nobody is at ${url.href}`)
  })
  const first = await drafts.createDraft(TENANT, 'ana', { title: 'Our bylaws' })
  await drafts.editDraft(TENANT, first.id, 'ana', (handbook) => {
    handbook.organization.name = 'Elm Street Garden'
    handbook.bylaws.changes = { noticeDays: 0, votes: { numerator: 2, denominator: 3, atLeast: true }, quorum: { numerator: 1, denominator: 2 } }
    section(handbook, 'plots', 'A plot is ten feet by four.')
  })
  await drafts.promote(TENANT, first.id, 'ana')
}, 60_000)

afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('a draft, as a meeting reads it', () => {
  it('is what it changes, in words, by a version that is the same for as long as that is', async () => {
    const id = await draftOf('Larger plots', (handbook) => section(handbook, 'plots', 'A plot is ten feet by eight.'))
    const { code, body } = await ask(`amendments/${id}`)
    expect(code).toBe(200)
    expect(body).toEqual({
      apiVersion: 'procedure.fairgarden.org/v1alpha1',
      kind: 'Amendment',
      metadata: { name: id },
      status: {
        title: 'Larger plots',
        state: 'review',
        version: expect.stringMatching(/^[\w-]{43}$/),
        // The bylaws are voted on as they were sent, where nobody has said otherwise.
        bylaws: true,
        wordForWord: true,
        within: false,
        // What a vote on it is held to, when everybody had it, and from when one counts: the bylaws ask no notice here.
        heldTo: ['bylaws'],
        noticedOn: today(),
        voteFrom: today(),
        // The bylaws have a notice of their own, and nobody's approval before it.
        approvals: [],
        editUrl: `${SITE}/drafts/${id}`,
        texts: [{ title: 'The articles of the bylaws', before: expect.stringContaining('ten feet by four'), after: expect.stringContaining('ten feet by eight') }],
      },
    })
    const { version } = body.status

    // What somebody is still typing is nobody's to vote on.
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => section(handbook, 'plots', 'A plot is ten feet by twelve.'))
    expect((await read(id)).status.version).toBe(version)
    // Saved, it is; and as it was again, it is the version it was.
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'Larger still' })
    expect((await read(id)).status.version).not.toBe(version)
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => section(handbook, 'plots', 'A plot is ten feet by eight.'))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'As it was' })
    expect((await read(id)).status.version).toBe(version)
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('says what no words of the documents say, by a version of its own, and is on the list for that alone', async () => {
    const { board, boardRun } = (await drafts.inForce(TENANT)).handbook.organization
    expect([board, boardRun]).toEqual([undefined, undefined])
    const id = await draftOf('Who votes', (handbook) => void (handbook.organization.boardRun = true))
    const { texts, version } = (await read(id)).status
    expect(texts).toEqual([{ title: 'The organization’s name, and who decides in it', before: expect.stringContaining('Who votes: the members.'), after: expect.stringContaining('Who votes: the board alone.') }])
    expect((await ask('amendments')).body.items.map(({ metadata }: { metadata: { name: string } }) => metadata.name)).toContain(id)
    // Saved with something else that only programs read: that is another change, whatever the words are.
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => void (handbook.origins.trust = { id: 'trust', name: 'The Land Trust', kind: 'parent', holds: { 'policies/insurance': 'a' } }))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'A parent' })
    const after = (await read(id)).status
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => void (handbook.origins.trust.holds = { 'policies/insurance': 'b' }))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'Another version of theirs' })
    const last = (await read(id)).status
    expect(last.texts).toEqual(after.texts)
    expect(new Set([version, after.version, last.version]).size).toBe(3)
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('is not voted on with something that was added since, and no words say', async () => {
    const id = await draftOf('Larger plots again', (handbook) => section(handbook, 'plots', 'A plot is ten feet by nine.'))
    const { version } = (await read(id)).status
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => void (handbook.organization.boardRun = true))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'Tidied' })
    expect(await vote(id, { version })).toMatchObject({ code: 409, body: { reason: 'Conflict' } })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('says what is new, and what goes, with its title once', async () => {
    const id = await draftOf('Who opens the shed', (handbook) => {
      handbook.policies['opening-the-shed'] = { id: 'opening-the-shed', title: 'Opening the shed', topic: 'spaces', kind: 'statement', text: 'The shed is open on work days.' }
    }, { sent: false })
    const { texts } = (await read(id)).status
    expect(texts).toContainEqual({ title: 'Opening the shed', before: null, after: 'The shed is open on work days.' })
    expect(texts.every(({ before }: { before: unknown }) => before === null)).toBe(true)
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('is on the list while it is being written or in review, once there is anything in it, without its words', async () => {
    const open = await draftOf('Compost days', (handbook) => section(handbook, 'compost', 'Compost is turned on Saturdays.'), { sent: false })
    const review = await draftOf('Path width', (handbook) => section(handbook, 'paths', 'A path is three feet wide.'))
    await drafts.createDraft(TENANT, 'ana', { title: 'Nothing yet' })
    const { code, body } = await ask('amendments')
    expect(code).toBe(200)
    expect(body).toMatchObject({ apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'AmendmentList' })
    expect(body.items.map(({ status: { title, state } }: { status: { title: string; state: string } }) => [title, state])).toEqual([['Path width', 'review'], ['Compost days', 'open']])
    expect(Object.keys(body.items[0].status)).toEqual(['title', 'state', 'version', 'bylaws', 'wordForWord', 'within', 'heldTo', 'noticedOn', 'voteFrom', 'approvals', 'editUrl'])
    // Nobody has it in front of them while it is being written.
    expect(body.items[1].status).toMatchObject({ heldTo: ['bylaws'] })
    expect(body.items[1].status).not.toHaveProperty('noticedOn')
    expect(body.items[1].status).not.toHaveProperty('voteFrom')
    expect(body.items[0].status.version).toBe((await read(review)).status.version)
    for (const id of [open, review]) await drafts.setState(TENANT, id, 'ana', 'closed')
    expect((await ask('amendments')).body.items).toEqual([])
    // Given up, it can still be read: a meeting that had it on its agenda says what came of it.
    const { status } = await read(open)
    expect(status.state).toBe('closed')
    expect(status).not.toHaveProperty('heldTo')
  })

  it('can be read as a whole, by the same version, with a rule in words and in Rego', async () => {
    const id = await draftOf('Ladders', (handbook) => {
      section(handbook, 'ladders', 'A ladder is used by two.')
      handbook.policies['using-a-ladder'] = {
        id: 'using-a-ladder',
        title: 'Using a ladder',
        topic: 'spaces',
        kind: 'permission',
        subject: 'A member',
        action: 'use the ladder',
        facts: [{ id: 'two-people', type: 'yes-no', label: 'there are two of them', negative: 'there is only one of them' }],
        requirements: [{ id: 'two', condition: { match: 'all', tests: [{ fact: 'two-people', is: true }] }, reason: 'There have to be two of them.' }],
        examples: [
          { id: 'two', title: 'Two of them', facts: { 'two-people': true }, expect: { allow: true } },
          { id: 'alone', title: 'Somebody alone', facts: { 'two-people': false }, expect: { allow: false, because: ['two'] } },
        ],
      }
    }, { sent: false })
    const { code, body } = await ask(`amendments/${id}/change`)
    expect(code).toBe(200)
    expect(body).toMatchObject({ apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'AmendmentChange', metadata: { name: id } })
    expect(body.status.version).toBe((await read(id)).status.version)
    expect(body.status.texts).toContainEqual(expect.objectContaining({ kind: 'section', name: 'garden/ladders', before: null, after: 'A ladder is used by two.' }))
    expect(body.status.rules).toMatchObject([{ policy: 'using-a-ladder', inWords: true }])
    expect(body.status.rules[0]).toMatchObject({ before: null, after: { rego: expect.stringContaining('package ') } })
    await drafts.setState(TENANT, id, 'ana', 'closed')
    expect(await ask('amendments/none/change')).toMatchObject({ code: 404, body: { reason: 'NotFound' } })
    expect(await ask(`amendments/${id}/change`, undefined, { from: 'members' })).toMatchObject({ code: 401 })
  })

  it('is not there where it is none, or nobody’s', async () => {
    for (const name of ['none', 'no%2Fsuch', '%00']) expect(await ask(`amendments/${name}`), name).toMatchObject({ code: 404, body: { kind: 'Status', reason: 'NotFound' } })
  })
})

describe('whoever is not the meetings service', () => {
  it('is told nothing', async () => {
    const refused = { code: 401, body: { kind: 'Status', reason: 'Unauthorized' } }
    expect(await ask('amendments', undefined, { from: 'members' })).toMatchObject(refused)
    expect(await ask('amendments', undefined, { type: 'fg-roster+jwt' })).toMatchObject(refused)
    expect(await ask('amendments', undefined, { to: 'https://oak.example' })).toMatchObject(refused)
    expect(await ask('amendments', undefined, { key: pair().key })).toMatchObject(refused)
    expect(await ask('amendments', undefined, { at: Date.now() - 5 * 60_000 })).toMatchObject(refused)
    // Signed for one, and used for another; or for the same, asked another way.
    expect(await ask('amendments', undefined, { signs: 'amendments/abc' })).toMatchObject(refused)
    expect(await ask('amendments?limit=1', undefined, { signs: 'amendments' })).toMatchObject(refused)
    expect((await ask('amendments?limit=1')).code).toBe(200)
    expect(await ask('amendments/abc/votes', {}, { signs: '{"spec":{}}' })).toMatchObject(refused)
    const response = await routes.list.GET(new Request(`${SITE}/api/v1alpha1/amendments`, { headers: { host: TENANT } }), { params: Promise.resolve({ tenant: SEGMENT }) })
    expect(response.status).toBe(401)
  })
})

describe('a vote that was none after all', () => {
  /** Told so, with the counts that nobody looks at then. */
  const takeBack = (id: string, revision: number, spec: object = {}) => vote(id, { revision, taken: false, inFavor: 0, against: 0, abstained: 0, entitled: 0, ...spec })
  const byHand = { inFavor: 8, against: 3, abstained: 1, entitled: 20, minutes: null }
  const [LAST_WEEK, YESTERDAY] = [7, 1].map((days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10))
  const seenOf = async (id: string) => (await drafts.findDraft(TENANT, id))!.head!

  it('leaves the draft where it was before that, whatever is still on its way', async () => {
    const id = await draftOf('Lanterns', (handbook) => section(handbook, 'lanterns', 'Lanterns are out by ten.'))
    expect((await vote(id)).body.status.ready).toBe(true)
    // By no revision that was there already.
    expect(await takeBack(id, 1)).toMatchObject({ code: 200, body: { spec: { revision: 1, inFavor: 9 }, status: { counts: true } } })
    const back = await takeBack(id, 2)
    expect(back).toMatchObject({ code: 201, body: { kind: 'AmendmentVote', metadata: { name: id }, spec: { revision: 2, taken: false, heldOn: today(), inFavor: 0, entitled: 0, minutes: MINUTES }, status: { counts: false, ready: false, missing: ['It takes a vote of everybody who votes, at a meeting.'] } } })
    expect(await voteOn(id)).toBeUndefined()
    expect((await drafts.findDraft(TENANT, id))!.state).toBe('review')
    await expect(drafts.adopt(TENANT, id, 'ana')).rejects.toMatchObject({ code: 'vote_taken_back' })
    // Asked again; the vote itself, held up on the way; and one by where its minutes are, under a day that was wrong.
    for (const late of [takeBack(id, 2), vote(id), vote(id, { revision: 2 }), vote(id, { heldOn: YESTERDAY })]) expect(await late).toEqual({ ...back, code: 200 })
    expect(await voteOn(id)).toBeUndefined()

    // They voted on it after all: that is the last that is told, and what is held up is no news then either.
    const again = await vote(id, { revision: 3, inFavor: 10 })
    expect(again).toMatchObject({ code: 201, body: { spec: { revision: 3, inFavor: 10 }, status: { counts: true, ready: true } } })
    expect(again.body.spec).not.toHaveProperty('taken')
    expect(await takeBack(id, 2)).toEqual({ ...again, code: 200 })
    expect(await voteOn(id)).toMatchObject({ inFavor: 10, revision: 3 })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('is known to be none, where that comes before the vote itself does', async () => {
    const id = await draftOf('Candles', (handbook) => section(handbook, 'candles', 'Candles are kept in the shed.'))
    const earlier = { heldOn: YESTERDAY, minutes: `${MINUTES}/yesterday` }
    expect((await takeBack(id, 2, earlier)).code).toBe(201)
    expect(await vote(id, earlier)).toMatchObject({ code: 200, body: { spec: { revision: 2, taken: false }, status: { counts: false } } })
    expect(await voteOn(id)).toBeUndefined()
    // Of another meeting it says nothing.
    expect(await vote(id)).toMatchObject({ code: 201, body: { status: { ready: true } } })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('leaves the vote there was before it, told or by hand', async () => {
    const id = await draftOf('Benches', (handbook) => section(handbook, 'benches', 'A bench is for everybody.'))
    const seen = await seenOf(id)
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, heldOn: LAST_WEEK, seen })
    const written = (await voteOn(id))!
    const earlier = { heldOn: YESTERDAY, minutes: `${MINUTES}/yesterday` }
    await vote(id, { ...earlier, inFavor: 7, against: 0 })
    await vote(id)
    // Put right, it still took the place of the same.
    await vote(id, { revision: 2, inFavor: 12 })
    expect((await takeBack(id, 3)).code).toBe(201)
    expect(await voteOn(id)).toMatchObject({ ...earlier, inFavor: 7, revision: 1, recordedBy: 'service:meetings', meeting: { startedAt: `${YESTERDAY}T18:30:00.000Z` } })
    await expect(drafts.recordVote(TENANT, id, 'ben', { ...byHand, heldOn: LAST_WEEK, seen })).rejects.toMatchObject({ code: 'vote_told' })
    // That one was none either.
    expect((await takeBack(id, 2, earlier)).code).toBe(201)
    expect(await voteOn(id)).toEqual(written)
    // Nothing is told of those words by now, so it is an officer's again.
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, inFavor: 9, heldOn: LAST_WEEK, seen })
    expect(await voteOn(id)).toMatchObject({ inFavor: 9, meeting: null })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('leaves the one that they voted after it, which no longer waits for a later day', async () => {
    const id = await draftOf('Barrels', (handbook) => section(handbook, 'barrels', 'A rain barrel has a lid.'))
    const seen = await seenOf(id)
    await vote(id, { heldOn: LAST_WEEK })
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, heldOn: today(), seen })
    await expect(drafts.recordVote(TENANT, id, 'ben', { ...byHand, heldOn: LAST_WEEK, seen })).rejects.toMatchObject({ code: 'vote_that_day' })
    // What there is still to do goes by the vote that stands. This one counts for nothing.
    expect(await takeBack(id, 2, { heldOn: LAST_WEEK })).toMatchObject({ code: 201, body: { spec: { taken: false }, status: { counts: false, ready: true } } })
    expect(await voteOn(id)).toMatchObject({ inFavor: 8, heldOn: today(), recordedBy: 'ben', meeting: null })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('takes a draft off its way to the repository, that everybody had agreed to with it', async () => {
    const { db } = await import('@fairgarden/procedure/lib/db')
    const { drafts: table } = await import('@fairgarden/procedure/lib/schema')
    const { eq } = await import('drizzle-orm')
    const id = await draftOf('Trellises', (handbook) => section(handbook, 'trellises', 'A trellis is six feet at most.'))
    const approve = async () => (await db()).update(table).set({ state: 'approved', approvedBy: 'ana' }).where(eq(table.id, id))
    const stateOf = async () => (await drafts.findDraft(TENANT, id))!.state
    const earlier = { minutes: `${SERVICES.meetings}/2027-03-08/minutes` }
    await vote(id, earlier)
    await vote(id)
    await approve()
    // Without it there is still the vote of the other meeting, which is enough.
    expect(await takeBack(id, 2)).toMatchObject({ code: 201, body: { spec: { taken: false }, status: { counts: false, instead: { heldOn: today(), ...earlier } } } })
    expect(await stateOf()).toBe('approved')
    expect(await takeBack(id, 2, earlier)).toMatchObject({ code: 201, body: { status: { counts: false, ready: false, missing: ['It takes a vote of everybody who votes, at a meeting.'] } } })
    expect(await stateOf()).toBe('review')
    await expect(drafts.adopt(TENANT, id, 'ana')).rejects.toMatchObject({ code: 'vote_taken_back' })
    // Put right as one that they lost, it is off its way as well; and as one that they won by more, it is not.
    await vote(id, { revision: 3 })
    await approve()
    expect(await vote(id, { revision: 4, inFavor: 11 })).toMatchObject({ code: 201, body: { spec: { inFavor: 11 }, status: { counts: true, ready: true } } })
    expect(await stateOf()).toBe('approved')
    expect(await vote(id, { revision: 5, inFavor: 3, against: 8 })).toMatchObject({ code: 201, body: { spec: { inFavor: 3 }, status: { ready: false } } })
    expect(await stateOf()).toBe('review')
    // And once another meeting has voted it down since.
    await vote(id, { revision: 6 })
    await approve()
    expect(await vote(id, { minutes: `${SERVICES.meetings}/2027-03-10/minutes`, inFavor: 3, against: 8 })).toMatchObject({ code: 201, body: { status: { counts: false, ready: false } } })
    expect(await stateOf()).toBe('review')
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('takes nothing back of one that is in force, or that the repository has, and says so', async () => {
    const id = await draftOf('Kites', (handbook) => section(handbook, 'kites', 'Kites are flown on the lawn.'))
    await vote(id)
    const { db } = await import('@fairgarden/procedure/lib/db')
    const { drafts: table, pulls } = await import('@fairgarden/procedure/lib/schema')
    const { eq } = await import('drizzle-orm')
    const be = async (state: 'approved' | 'review') => (await db()).update(table).set({ state }).where(eq(table.id, id))
    await be('approved')
    await (await db()).insert(pulls).values({ tenant: TENANT, draft: id, repository: 'elm/documents', branch: `drafts/${id}`, base: 'one', digest: 'one', mergedAt: new Date() })
    expect(await takeBack(id, 2)).toMatchObject({ code: 422, body: { reason: 'Finished', message: expect.stringContaining('The repository has the draft already') } })
    expect(await vote(id, { revision: 2, inFavor: 2, against: 9 })).toMatchObject({ code: 422, body: { reason: 'Finished' } })
    expect(await voteOn(id)).toMatchObject({ inFavor: 9, revision: 1 })
    await (await db()).delete(pulls).where(eq(pulls.draft, id))
    await be('review')
    await drafts.adopt(TENANT, id, 'ana')
    expect(await takeBack(id, 2)).toMatchObject({ code: 422, body: { kind: 'Status', reason: 'Finished', message: expect.stringContaining('in force already') } })
    // It is still the vote that it is in force by.
    expect(await vote(id)).toMatchObject({ code: 200, body: { spec: { inFavor: 9 }, status: { counts: true, ready: true } } })
    expect((await read(id)).status.state).toBe('adopted')

    // Taken back before that, and in force by another vote, it is still none.
    const other = await draftOf('Swings', (handbook) => section(handbook, 'swings', 'A swing hangs from the oak.'))
    await vote(other, { heldOn: YESTERDAY, minutes: `${MINUTES}/yesterday` })
    await takeBack(other, 2, { heldOn: YESTERDAY, minutes: `${MINUTES}/yesterday` })
    await vote(other)
    await drafts.adopt(TENANT, other, 'ana')
    for (const asked of [vote(other, { heldOn: YESTERDAY, minutes: `${MINUTES}/yesterday` }), takeBack(other, 2, { heldOn: YESTERDAY, minutes: `${MINUTES}/yesterday` })]) {
      expect(await asked).toMatchObject({ code: 200, body: { spec: { revision: 2, taken: false }, status: { counts: false, ready: true } } })
    }
  })

  it('is asked about where somebody writes that vote down by hand', async () => {
    const id = await draftOf('Compost bins', (handbook) => section(handbook, 'bins', 'A bin is turned each month.'))
    const seen = await seenOf(id)
    await vote(id)
    await takeBack(id, 2)
    await expect(drafts.recordVote(TENANT, id, 'ben', { ...byHand, heldOn: today(), seen })).rejects.toMatchObject({ code: 'another_vote' })
    expect(await voteOn(id)).toBeUndefined()
    // Of another day it is another one anyway.
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, heldOn: YESTERDAY, seen })
    // They know better. Once that is said, it is put right like any other.
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, heldOn: today(), seen, another: true })
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, inFavor: 9, heldOn: today(), seen })
    expect(await voteOn(id)).toMatchObject({ inFavor: 9, heldOn: today(), recordedBy: 'ben' })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('is so whatever has become of the draft since: changed, taken back to work on, or given up', async () => {
    const id = await draftOf('Hedges', (handbook) => section(handbook, 'hedges', 'A hedge is cut in March.'))
    const { version } = (await read(id)).status
    await vote(id)
    const change = async (text: string) => {
      await drafts.editDraft(TENANT, id, 'ana', (handbook) => section(handbook, 'hedges', text))
      await drafts.saveVersion(TENANT, id, 'ana', { message: text })
    }
    await change('A hedge is cut in April.')
    expect(await takeBack(id, 2, { version })).toMatchObject({ code: 201, body: { spec: { version, taken: false } } })
    // It says again what they were said to have voted on.
    await change('A hedge is cut in March.')
    expect((await vote(id, { version })).code).toBe(200)
    expect(await voteOn(id)).toBeUndefined()

    await drafts.setState(TENANT, id, 'ana', 'open')
    expect(await takeBack(id, 3)).toMatchObject({ code: 201, body: { spec: { revision: 3 } } })
    await drafts.setState(TENANT, id, 'ana', 'closed')
    expect(await takeBack(id, 4)).toMatchObject({ code: 201, body: { status: { counts: false, ready: false, missing: ['The draft was given up.'] } } })
    expect(await vote(id)).toMatchObject({ code: 200, body: { spec: { revision: 4, taken: false } } })
  })

  it('keeps when another organization agreed to those words', async () => {
    const id = await draftOf('Hives', (handbook) => section(handbook, 'hives', 'A hive stands by the east wall.'))
    const seen = await seenOf(id)
    await vote(id)
    await drafts.recordAgreement(TENANT, id, 'ben', { agreedOn: YESTERDAY, seen })
    await takeBack(id, 2)
    expect(await voteOn(id)).toBeUndefined()
    await takeBack(id, 3)
    // The meetings service has moved since, so it is the same page of minutes at another address, and is told by a higher one.
    await vote(id, { revision: 1, minutes: 'https://elm.example/meetings/2027-03-09/minutes' })
    expect(await voteOn(id)).toBeUndefined()
    await vote(id, { revision: 4 })
    expect(await voteOn(id)).toMatchObject({ revision: 4, agreedOn: YESTERDAY })
    // Taken out by an officer, it is not there again.
    await drafts.recordAgreement(TENANT, id, 'ben', { agreedOn: null, seen })
    await vote(id, { revision: 5 })
    expect(await voteOn(id)).toMatchObject({ revision: 5, agreedOn: null })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('is one of the two where both come at once, by the higher revision', async () => {
    const id = await draftOf('Ponds', (handbook) => section(handbook, 'ponds', 'The pond has a fence.'))
    for (const [told, back] of [[1, 2], [4, 3]]) {
      const { version } = (await read(id)).status
      const codes = (await Promise.all([vote(id, { revision: told, version }), takeBack(id, back, { version }), vote(id, { revision: told, version }), takeBack(id, back, { version })])).map(({ code }) => code)
      expect(codes.every((code) => code === 200 || code === 201), String(codes)).toBe(true)
      expect((await voteOn(id))?.revision).toBe(told > back ? told : undefined)
    }
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('is told as a vote is, of a draft that there is, by a word and no more', async () => {
    const id = await draftOf('Arches', (handbook) => section(handbook, 'arches', 'An arch is of willow.'))
    for (const taken of ['false', 0, null]) expect(await vote(id, { revision: 2, taken })).toMatchObject({ code: 422, body: { reason: 'Invalid' } })
    expect(await takeBack(id, 2, { body: 'board' })).toMatchObject({ code: 422, body: { reason: 'AnotherBody' } })
    expect(await takeBack(id, 2, { minutes: undefined })).toMatchObject({ code: 422, body: { reason: 'Invalid' } })
    expect(await vote('none', { version: 'any', revision: 2, taken: false })).toMatchObject({ code: 404, body: { reason: 'NotFound' } })
    // Said as it is anyway, it is a vote.
    expect((await vote(id, { taken: true })).body.spec).toMatchObject({ inFavor: 9 })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })
})

describe('how a meeting voted', () => {
  it('is written down once, and counts as an officer’s word of it does', async () => {
    const id = await draftOf('Paths', (handbook) => section(handbook, 'paths', 'A path is four feet wide.'))
    const told = await vote(id)
    expect(told).toMatchObject({ code: 201, body: { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'AmendmentVote', status: { counts: true, ready: true, missing: [] } } })
    // Nobody here gave it the last of what it takes, so each of those who could adopt it is told, and once.
    const telling = async () => (await database.pool.query("select sub from procedure_emails where about ->> 'what' = 'ready' and about ->> 'draft' = $1 order by sub", [id])).rows.map(({ sub }) => sub)
    expect(await telling()).toEqual(['ana', 'ben'])
    const written = (await voteOn(id))!
    expect(written).toMatchObject({ heldOn: today(), inFavor: 9, against: 2, abstained: 1, entitled: 20, minutes: MINUTES, recordedBy: 'service:meetings' })
    expect([...(await people.namesOf(TENANT, [written.recordedBy], '?')).values()]).toEqual(['Meetings'])

    expect((await vote(id)).code).toBe(200)
    expect((await voteOn(id))!.createdAt).toEqual(written.createdAt)
    expect(await telling()).toEqual(['ana', 'ben'])
    // Nothing is in force for that: an officer sees to it. Told again after that, it is still the vote it was.
    expect((await drafts.findDraft(TENANT, id))!.state).toBe('review')
    await drafts.adopt(TENANT, id, 'ana')
    expect((await read(id)).status).toMatchObject({ state: 'adopted', texts: [{ after: expect.stringContaining('four feet wide') }] })
    expect((await vote(id)).code).toBe(200)
    expect(await vote(id, { revision: 2, inFavor: 10 })).toMatchObject({ code: 422, body: { reason: 'Finished' } })
  })

  it('is put right by a higher revision, and by no other, whichever comes last', async () => {
    const id = await draftOf('Order', (handbook) => section(handbook, 'order', 'Tools are hung up by size.'))
    expect((await vote(id)).body.status).toEqual({ counts: true, ready: true, missing: [] })
    const corrected = await vote(id, { revision: 3, inFavor: 6, against: 5 })
    expect(corrected).toMatchObject({ code: 201, body: { spec: { revision: 3, inFavor: 6 }, status: { counts: false, missing: ['It did not get enough votes.'] } } })
    // The first, sent again since nothing was heard of it, and one between the two that was held up.
    for (const late of [{ revision: 1 }, { revision: 2, inFavor: 11, against: 0 }, { revision: 3, inFavor: 9, against: 2 }]) {
      expect(await vote(id, late), JSON.stringify(late)).toEqual({ ...corrected, code: 200 })
    }
    expect(await voteOn(id)).toMatchObject({ inFavor: 6, against: 5, revision: 3 })
    // The day of it was wrong: it is the same vote, by where its minutes are.
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
    expect((await vote(id, { revision: 4, heldOn: yesterday, inFavor: 9 })).code).toBe(201)
    expect(await vote(id, { revision: 3, inFavor: 6, against: 5 })).toMatchObject({ code: 200, body: { spec: { revision: 4, heldOn: yesterday, inFavor: 9 } } })
    // At the next meeting it is another vote, which starts from its first again; and the one before is no news then.
    expect(await vote(id, { revision: 1, inFavor: 8, minutes: `${MINUTES}/next` })).toMatchObject({ code: 201, body: { spec: { revision: 1, inFavor: 8 } } })
    expect(await vote(id, { revision: 5, heldOn: yesterday })).toMatchObject({ code: 201, body: { spec: { revision: 5, inFavor: 9 }, status: { counts: false, ready: true, instead: { heldOn: today(), minutes: `${MINUTES}/next` } } } })
    expect(await voteOn(id)).toMatchObject({ revision: 1, inFavor: 8 })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('stands beside one of the same day that was written down by hand, and neither counts until an officer has said which', async () => {
    const id = await draftOf('Seed swap', (handbook) => section(handbook, 'swap', 'There is a seed swap each spring.'))
    const first = (await drafts.findDraft(TENANT, id))!.head!
    const byHand = { heldOn: today(), inFavor: 8, against: 3, abstained: 1, entitled: 20, minutes: null }
    // An officer was faster, and remembered it as something else.
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, seen: first })
    const BOTH = `Somebody wrote down a vote of ${readDay(today())} by hand as well, and an officer has to say which of the two counts.`
    const both = await vote(id)
    expect(both).toMatchObject({ code: 201, body: { spec: { inFavor: 9 }, status: { counts: false, ready: false, missing: [BOTH] } } })
    expect(both.body.status).not.toHaveProperty('instead')
    expect(await asked(id)).toMatchObject({ ready: false, needs: [{ kind: 'vote', met: false, unsettled: true }], vote: { inFavor: 9, was: { inFavor: 8, recordedBy: 'ben', meeting: null } } })
    await expect(drafts.adopt(TENANT, id, 'ana')).rejects.toMatchObject({ code: 'needs_not_met' })
    // An officer says so, of what they had in front of them, and nobody else.
    const one = { meeting: meetingAt(today(), MINUTES).id, revision: 1 }
    for (const [who, more, code] of [['max', {}, 'not_allowed'], ['ben', { seen: 'none' }, 'changed_meanwhile'], ['ben', { beside: { ...one, revision: 2 } }, 'changed_meanwhile'], ['ben', { beside: { ...one, meeting: 'another' } }, 'changed_meanwhile']] as const) {
      await expect(drafts.settleVotes(TENANT, id, who, { seen: first, beside: one, counts: 'told', ...more }), code).rejects.toMatchObject({ code })
    }
    // They are of one vote, and it went as it was told.
    await drafts.settleVotes(TENANT, id, 'ben', { seen: first, beside: one, counts: 'told' })
    expect(await voteOn(id)).toMatchObject({ inFavor: 9, against: 2, recordedBy: 'service:meetings', minutes: MINUTES, was: null })
    expect((await vote(id)).body.status).toEqual({ counts: true, ready: true, missing: [] })
    expect((await drafts.findDraft(TENANT, id))!.takenBack).toMatchObject([{ heldOn: today(), by: 'ben', commit: first }])
    await expect(drafts.settleVotes(TENANT, id, 'ben', { seen: first, beside: one, counts: 'told' })).rejects.toMatchObject({ code: 'changed_meanwhile' })
    // From then on it is put right where it was told.
    await expect(drafts.recordVote(TENANT, id, 'ben', { ...byHand, seen: first })).rejects.toMatchObject({ code: 'vote_that_day' })
    await expect(drafts.recordVote(TENANT, id, 'ben', { ...byHand, heldOn: '2026-01-05', seen: first })).rejects.toMatchObject({ code: 'vote_told' })
    expect((await vote(id, { revision: 2, inFavor: 10 })).code).toBe(201)
    expect(await voteOn(id)).toMatchObject({ inFavor: 10, recordedBy: 'service:meetings' })
    // One of another meeting, from before that, is kept under it.
    const january = await vote(id, { heldOn: '2026-01-05', minutes: `${MINUTES}/january` })
    expect(january.code).toBe(201)
    expect(january.body.status).toMatchObject({ counts: false, missing: expect.arrayContaining([expect.stringMatching(/^They voted on it again on \w+ \d+, \d{4}, and that is the vote on it now\.$/)]), instead: { heldOn: today(), minutes: MINUTES } })
    expect(await voteOn(id)).toMatchObject({ inFavor: 10, heldOn: today() })
    // When another organization agreed is no part of what the meeting says: an officer writes that beside it, and it stays there.
    await expect(drafts.recordAgreement(TENANT, id, 'max', { agreedOn: today(), seen: first })).rejects.toMatchObject({ code: 'not_allowed' })
    await drafts.recordAgreement(TENANT, id, 'ben', { agreedOn: today(), seen: first })
    expect((await vote(id, { revision: 3 })).code).toBe(201)
    expect(await voteOn(id)).toMatchObject({ inFavor: 9, agreedOn: today(), recordedBy: 'service:meetings' })
    // They voted on those words: once it says something else, that vote is over, and anybody can write down the next.
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => section(handbook, 'swap-day', 'It is on the first Saturday of May.'))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'The day' })
    const next = (await drafts.findDraft(TENANT, id))!.head!
    expect(next).not.toBe(first)
    expect(await voteOn(id)).toBeUndefined()
    await expect(drafts.recordAgreement(TENANT, id, 'ben', { agreedOn: today(), seen: next })).rejects.toMatchObject({ code: 'changed_meanwhile' })
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, seen: next })
    expect(await voteOn(id)).toMatchObject({ inFavor: 8, recordedBy: 'ben' })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('comes before one of the same day that was written down by hand, once an officer has said so, and until it is put right', async () => {
    const id = await draftOf('Twice that day', (handbook) => section(handbook, 'twice', 'The hose is rolled up at night.'))
    const seen = (await drafts.findDraft(TENANT, id))!.head!
    const byHand = { heldOn: today(), inFavor: 8, against: 3, abstained: 1, entitled: 20, minutes: null, seen }
    const beside = { meeting: meetingAt(today(), MINUTES).id, revision: 1 }
    const lost = { inFavor: 2, against: 9 }
    await vote(id, lost)
    // Whoever writes it down is asked first, and can say so with it.
    await expect(drafts.recordVote(TENANT, id, 'ben', byHand)).rejects.toMatchObject({ code: 'vote_that_day' })
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, another: true })
    expect(await asked(id)).toMatchObject({ ready: true, vote: { inFavor: 8, recordedBy: 'ben', after: [beside], was: { inFavor: 2 } } })
    expect((await vote(id, lost)).body.status).toMatchObject({ counts: false, ready: true, instead: { heldOn: today() } })
    // Put right by hand, it stays after that.
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, inFavor: 9 })
    expect(await asked(id)).toMatchObject({ ready: true, vote: { inFavor: 9, after: [beside] } })
    // Told otherwise since, it is asked once more: what they compared it with is another by now.
    expect((await vote(id, { ...lost, revision: 2, inFavor: 3 })).body.status).toMatchObject({ counts: false, ready: false, missing: [expect.stringContaining('which of the two counts')] })
    await drafts.settleVotes(TENANT, id, 'ben', { seen, beside: { ...beside, revision: 2 }, counts: 'by-hand' })
    expect(await asked(id)).toMatchObject({ ready: true, vote: { inFavor: 9, after: [{ ...beside, revision: 2 }], was: { inFavor: 3, revision: 2 } } })
    // The one that was told was none: the other stands by itself.
    expect((await vote(id, { revision: 3, taken: false, inFavor: 0, against: 0, abstained: 0, entitled: 0 })).body.status).toMatchObject({ counts: false, ready: true })
    expect(await voteOn(id)).toMatchObject({ inFavor: 9, recordedBy: 'ben', was: null })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('is of the words it was on, however often those are saved', async () => {
    const id = await draftOf('Saved again', (handbook) => section(handbook, 'again', 'Bulbs are dug up in June.'))
    const { version } = (await read(id)).status
    await vote(id, { revision: 2, inFavor: 6, against: 5 })
    for (const text of ['Bulbs are dug up in July.', 'Bulbs are dug up in June.']) {
      await drafts.editDraft(TENANT, id, 'ana', (handbook) => section(handbook, 'again', text))
      await drafts.saveVersion(TENANT, id, 'ana', { message: text })
    }
    // One from before the correction is no truer for a version that says the same.
    expect(await vote(id, { version, revision: 1 })).toMatchObject({ code: 200, body: { spec: { revision: 2, inFavor: 6 }, status: { counts: false } } })
    expect(await voteOn(id)).toBeUndefined()
    expect(await vote(id, { version, revision: 2, inFavor: 6, against: 5 })).toMatchObject({ code: 201 })
    expect(await voteOn(id)).toMatchObject({ inFavor: 6, revision: 2 })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('says that somebody is still changing it, where that is what it waits for', async () => {
    const id = await draftOf('Typing', (handbook) => section(handbook, 'typing', 'One.'))
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => section(handbook, 'typing', 'Two.'))
    expect((await vote(id)).body.status).toEqual({ counts: true, ready: false, missing: ['Somebody has changes in the draft that are not saved yet. They have to be saved, or taken back, before it is put into force.'] })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('says of a draft that was given up that it was', async () => {
    const id = await draftOf('Given up', (handbook) => section(handbook, 'given-up', 'No more ladders.'))
    await vote(id)
    await drafts.setState(TENANT, id, 'ana', 'closed')
    expect(await vote(id)).toMatchObject({ code: 200, body: { status: { counts: false, ready: false, missing: ['The draft was given up.'] } } })
  })

  it('is refused for other words than the draft has now', async () => {
    const id = await draftOf('Gate', (handbook) => section(handbook, 'gate', 'The gate is shut at dusk.'))
    const { version } = (await read(id)).status
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => section(handbook, 'gate', 'The gate is shut at nine.'))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'By the clock' })
    expect(await vote(id, { version })).toMatchObject({ code: 409, body: { kind: 'Status', reason: 'Conflict' } })
    expect(await voteOn(id)).toBeUndefined()
    // Taken back to work on, it is in front of nobody.
    await drafts.setState(TENANT, id, 'ana', 'open')
    expect(await vote(id)).toMatchObject({ code: 422, body: { reason: 'NotInReview' } })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('says plainly why it does not count', async () => {
    const id = await draftOf('Hoses', (handbook) => section(handbook, 'hoses', 'A hose is rolled up after use.'))
    expect((await vote(id, { inFavor: 6, against: 5, abstained: 0 })).body.status).toEqual({ counts: false, ready: false, missing: ['It did not get enough votes.'] })
    // Another count of the same meeting, put right there.
    expect((await vote(id, { revision: 2, inFavor: 5, against: 0, abstained: 0 })).body.status).toEqual({ counts: false, ready: false, missing: ['Too few took part in the vote.'] })
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
    expect((await vote(id, { revision: 3, heldOn: tomorrow })).body.status).toMatchObject({ counts: false, missing: ['The day it was voted on is still to come.'] })
    await drafts.setState(TENANT, id, 'ana', 'closed')

    // By the bylaws in force: what this one asks is only for the next.
    const notice = await draftOf('Longer notice', (handbook) => void (handbook.bylaws.changes.noticeDays = 14))
    expect((await vote(notice)).body.status.counts).toBe(true)
    await drafts.adopt(TENANT, notice, 'ana')
    const early = await draftOf('Shed', (handbook) => section(handbook, 'shed', 'The shed has one key for each committee.'))
    // Their notice starts once they have the email about it, and not before.
    expect((await read(early)).status).not.toHaveProperty('noticedOn')
    expect((await vote(early)).body.status.missing[0]).toBe('Everyone who votes is being sent an email about it, and has to have it in front of them for 14 days from then.')
    await haveTheEmail(early)
    expect((await read(early)).status).toMatchObject({ noticedOn: today() })
    const { status } = (await vote(early)).body
    expect(status).toMatchObject({ counts: false, ready: false })
    expect(status.missing).toEqual([expect.stringMatching(/^Everyone who votes has to have it in front of them until \w+ \d+, \d{4}\.$/), 'It was voted on before everyone had their notice.'])
    await drafts.setState(TENANT, early, 'ana', 'closed')
  })

  it('adopts what is a committee’s to look after without its approval, and changes nothing where it is not enough', async () => {
    const id = await draftOf('Watering', (handbook) => {
      handbook.pnp.chapters.push({ id: 'plots', title: 'Plots', procedures: [], policies: ['watering'] })
      handbook.policies.watering = { id: 'watering', title: 'Watering', topic: 'spaces', kind: 'statement', text: 'Water in the evening.' }
    })
    const ASKED = 'Somebody on the executive committee still has to approve it.'
    const seen = (await drafts.findDraft(TENANT, id))!.head!
    // Who has to have approved it before the members have it in front of them, and whether they have.
    const approvals = async () => [(await read(id)).status.approvals, (await ask('amendments')).body.items.find(({ metadata }: { metadata: { name: string } }) => metadata.name === id).status.approvals]
    const from = { from: 'executive', name: 'the executive committee' }
    expect(await approvals()).toEqual([[{ ...from, met: false }], [{ ...from, met: false }]])
    const lost = await vote(id, { inFavor: 2, against: 9 })
    expect(lost).toMatchObject({ code: 201, body: { status: { counts: false, ready: false, missing: ['It did not get enough votes.', ASKED] } } })
    expect((await vote(id, { revision: 2 })).body.status).toEqual({ counts: true, ready: true, missing: [] })
    // Somebody who asked for changes said so before the members did.
    await drafts.review(TENANT, id, 'ben', { verdict: 'changes', body: 'In the morning.', seen })
    expect(await asked(id)).toMatchObject({ ready: true, needs: [{ kind: 'members', met: true }] })
    // It is what it takes for the agenda, whatever they have voted since.
    expect(await approvals()).toEqual([[{ ...from, met: false }], [{ ...from, met: false }]])
    // Taken back, it takes what it did.
    const back = await vote(id, { revision: 3, taken: false, inFavor: 0, against: 0, abstained: 0, entitled: 0 })
    expect(back.body.status).toMatchObject({ counts: false, ready: false, missing: [ASKED, 'Somebody whose approval counts has asked for changes to it.'] })
    await drafts.review(TENANT, id, 'ben', { verdict: 'approve', body: null, seen })
    expect(await approvals()).toEqual([[{ ...from, met: true }], [{ ...from, met: true }]])
    // Of other words, nobody has approved anything.
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => void ((handbook.policies.watering as { text: string }).text = 'Water in the morning.'))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'In the morning' })
    expect((await approvals())[0]).toEqual([{ ...from, met: false }])
    // Written down by hand, a vote counts as much.
    const now = (await drafts.findDraft(TENANT, id))!.head!
    const byHand = { heldOn: today(), inFavor: 8, against: 3, abstained: 1, entitled: 20, minutes: null, seen: now }
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, inFavor: 3, against: 8, another: true })
    expect(await asked(id)).toMatchObject({ ready: false, needs: [{ kind: 'approvals', met: false }], voted: { lost: true } })
    await drafts.recordVote(TENANT, id, 'ben', { ...byHand, another: true })
    expect(await asked(id)).toMatchObject({ ready: true, needs: [{ kind: 'members', met: true }], voted: undefined })
    await drafts.adopt(TENANT, id, 'ana')
    expect((await read(id)).status.approvals).toEqual([])
  })

  it('is taken of a meeting of everybody who votes, and of no other', async () => {
    const id = await draftOf('Who voted', (handbook) => section(handbook, 'plots', 'A plot is as large as a committee likes.'))
    for (const body of ['committee:tools', 'board', 'executive', 'officers']) {
      const { code, body: said } = await vote(id, { body })
      expect([code, said.reason]).toEqual([422, 'AnotherBody'])
      expect(said.message).toContain(body)
    }
    for (const body of [undefined, '', 'everybody', 'committee:', 'committee:Tools']) expect((await vote(id, { body })).body.reason).toBe('Invalid')
    expect(await voteOn(id)).toBeUndefined()
    expect((await vote(id)).code).toBe(201)
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('goes by when each meeting started, of two on one day, whatever its address or the order that they are told in', async () => {
    const lost = { inFavor: 2, against: 9 }
    for (const [title, first, second] of [['One way', 'afternoon', 'evening'], ['The other way', 'evening', 'afternoon']]) {
      for (const isTurned of [false, true]) {
        const id = await draftOf(`${title}${isTurned ? ', turned' : ''}`, (handbook) => section(handbook, 'way', `The way in is ${title.toLowerCase()}${isTurned ? ' at night' : ''}.`))
        const [early, late] = [[first, '14:00', {}], [second, '19:00', lost]].map(([name, at, how]) => ({ ...(how as object), minutes: `${SERVICES.meetings}/${name as string}/minutes`, meeting: meetingAt(today(), `${name as string}`, at as string) }))
        for (const one of isTurned ? [late, early, late] : [early, late, early]) await vote(id, one)
        expect(await asked(id), title).toMatchObject({ ready: false, vote: { inFavor: 2, meeting: late.meeting, was: { inFavor: 9, meeting: early.meeting } } })
        expect((await vote(id, early)).body.status, title).toMatchObject({ counts: false, instead: { heldOn: today(), meeting: late.meeting, minutes: late.minutes } })
        // It began before the other after all.
        await vote(id, { ...late, revision: 2, meeting: { ...late.meeting, startedAt: `${today()}T09:00:00-05:00` } })
        expect(await asked(id), title).toMatchObject(late.meeting.startedAt < early.meeting.startedAt ? {} : { vote: { meeting: { startedAt: expect.stringMatching(/T14:00:00\.000Z$/) } } })
        await drafts.setState(TENANT, id, 'ana', 'closed')
      }
    }
  })

  it('is followed by a later one that an officer writes down, where that was held on paper', async () => {
    const id = await draftOf('On paper', (handbook) => section(handbook, 'paper', 'The map is drawn again each fall.'))
    const seen = (await drafts.findDraft(TENANT, id))!.head!
    const [monday, tuesday, wednesday] = [5, 4, 3].map((days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10))
    await vote(id, { heldOn: tuesday, inFavor: 6, against: 5 })
    const later = { heldOn: wednesday, inFavor: 9, against: 1, abstained: 0, entitled: 20, minutes: null, seen }
    await expect(drafts.recordVote(TENANT, id, 'ben', { ...later, heldOn: monday })).rejects.toMatchObject({ code: 'vote_told' })
    await expect(drafts.recordVote(TENANT, id, 'ben', { ...later, heldOn: tuesday })).rejects.toMatchObject({ code: 'vote_that_day' })
    await drafts.recordVote(TENANT, id, 'ben', later)
    expect(await voteOn(id)).toMatchObject({ heldOn: wednesday, inFavor: 9, recordedBy: 'ben', revision: null })
    // Put right by hand, it stays after the one that was told; and what is told of that one since is put right under it.
    await expect(drafts.recordVote(TENANT, id, 'ben', { ...later, heldOn: tuesday })).rejects.toMatchObject({ code: 'vote_that_day' })
    await drafts.recordVote(TENANT, id, 'ben', { ...later, inFavor: 10 })
    expect(await vote(id, { heldOn: tuesday, revision: 2 })).toMatchObject({ code: 201, body: { spec: { revision: 2, inFavor: 9 }, status: { counts: false, instead: { heldOn: wednesday } } } })
    expect(await voteOn(id)).toMatchObject({ inFavor: 10, recordedBy: 'ben' })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('is read before anything is made of it', async () => {
    const id = await draftOf('Potluck', (handbook) => section(handbook, 'potluck', 'There is a potluck each month.'))
    for (const spec of [{ inFavor: 19 }, { inFavor: -1 }, { against: 1.5 }, { heldOn: 'March 9' }, { minutes: 'javascript:alert(1)' }, { minutes: 'in the folder' }, { version: '' }, { revision: undefined }, { revision: 0 }, { revision: 1.5 }, { revision: 2 ** 31 }, { heldOn: '0000-01-01' }]) expect(await vote(id, spec), JSON.stringify(spec)).toMatchObject({ code: 422, body: { reason: 'Invalid' } })
    expect(await voteOn(id)).toBeUndefined()
    expect((await vote('none', { version: 'x' })).code).toBe(404)
    // Nobody abstained, where that is not said.
    await vote(id, { abstained: undefined })
    expect(await voteOn(id)).toMatchObject({ abstained: 0 })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })
})

describe('the votes of more than one meeting', () => {
  const [JANUARY, FEBRUARY] = [20, 5].map((days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10))
  const january = { heldOn: JANUARY, minutes: `${SERVICES.meetings}/january/minutes` }
  const february = { heldOn: FEBRUARY, minutes: `${SERVICES.meetings}/february/minutes` }
  const lost = { inFavor: 2, against: 9 }
  const none = { taken: false, inFavor: 0, against: 0, abstained: 0, entitled: 0 }
  const votesOn = async (id: string) => {
    const { votesIn } = await import('@fairgarden/procedure/lib/votes')
    const last = await voteOn(id)
    return last ? votesIn(last).map(({ minutes, revision, inFavor }) => [minutes, revision, inFavor]) : []
  }

  it('are each put right where they are, and the latest counts', async () => {
    const id = await draftOf('Gates', (handbook) => section(handbook, 'gates', 'The gate is shut at nine.'))
    await vote(id, january)
    await vote(id, { ...february, inFavor: 8 })
    const put = await vote(id, { ...january, ...lost, revision: 2 })
    expect(put).toMatchObject({ code: 201, body: { spec: { ...lost, revision: 2, heldOn: JANUARY }, status: { counts: false, instead: { heldOn: FEBRUARY, minutes: february.minutes } } } })
    expect(put.body.status.missing[0]).toMatch(/^They voted on it again on .+, and that is the vote on it now\.$/)
    expect(await votesOn(id)).toEqual([[february.minutes, 1, 8], [january.minutes, 2, 2]])
    // With February’s gone, what counts is January’s as it was put right.
    expect(await vote(id, { ...february, ...none, revision: 2 })).toMatchObject({ code: 201, body: { status: { counts: false, ready: false, instead: { heldOn: JANUARY } } } })
    expect(await voteOn(id)).toMatchObject({ ...lost, revision: 2 })
    await expect(drafts.adopt(TENANT, id, 'ana')).rejects.toMatchObject({ code: 'vote_taken_back' })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('are put right while nobody votes on the draft too, and on the words that they were of', async () => {
    const id = await draftOf('Fences', (handbook) => section(handbook, 'fences', 'A fence is four feet high.'))
    const { version } = (await read(id)).status
    await vote(id, january)
    await drafts.setState(TENANT, id, 'ana', 'open')
    // It is of what it says, and says itself that nobody votes on that for now.
    expect(await vote(id, { ...january, ...lost, revision: 2, version })).toMatchObject({ code: 201, body: { spec: lost, status: { counts: false, ready: false, missing: ['Whoever is working on the draft has to send it for review.'] } } })
    // So is a later one, or they could adopt it by the one before that.
    expect(await vote(id, { ...february, version, inFavor: 5 })).toMatchObject({ code: 201, body: { status: { counts: false } } })
    // Sent again as it was, it has those votes still.
    await drafts.askForReview(TENANT, id, 'ana')
    expect(await votesOn(id)).toEqual([[february.minutes, 1, 5], [january.minutes, 2, 2]])
    await vote(id, { ...february, ...none, revision: 2 })
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => section(handbook, 'fences', 'A fence is five feet high.'))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'Higher' })
    expect((await vote(id, { ...january, inFavor: 12, revision: 3, version })).code).toBe(409)
    expect(await voteOn(id)).toBeUndefined()
    const { db } = await import('@fairgarden/procedure/lib/db')
    const { votes } = await import('@fairgarden/procedure/lib/schema')
    const { eq } = await import('drizzle-orm')
    expect(await (await db()).select().from(votes).where(eq(votes.draft, id))).toMatchObject([{ inFavor: 12, revision: 3 }])
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('are on the words that were told last, and on no others that the draft has had', async () => {
    const id = await draftOf('Sheds', (handbook) => section(handbook, 'sheds', 'A shed is painted green.'))
    const { version: green } = (await read(id)).status
    // At one meeting they had it changed, and voted on it again.
    await vote(id, { ...february, inFavor: 12, against: 0 })
    await drafts.setState(TENANT, id, 'ana', 'open')
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => section(handbook, 'sheds', 'A shed is painted red.'))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'Red' })
    await drafts.askForReview(TENANT, id, 'ana')
    const { version: red } = (await read(id)).status
    expect(await vote(id, { ...february, revision: 2, inFavor: 7, against: 0 })).toMatchObject({ code: 201 })
    expect(await voteOn(id)).toMatchObject({ inFavor: 7, version: red })
    // The second of the two was none after all: what is left is the vote on the words before, which nobody can adopt these by.
    expect(await vote(id, { ...february, revision: 3, version: green, inFavor: 12, against: 0 })).toMatchObject({ code: 409, body: { reason: 'Conflict' } })
    expect(await voteOn(id)).toBeUndefined()
    await expect(drafts.adopt(TENANT, id, 'ana')).rejects.toMatchObject({ code: 'vote_taken_back' })
    // Told again, or late, it is the same.
    expect((await vote(id, { ...february, revision: 3, version: green, inFavor: 12, against: 0 })).code).toBe(409)
    expect((await vote(id, { ...february, revision: 2, inFavor: 7, against: 0 })).body).toMatchObject({ spec: { revision: 3, version: green }, status: { counts: false } })
    expect(await voteOn(id)).toBeUndefined()
    expect(await vote(id, { ...february, revision: 4, inFavor: 8, against: 0 })).toMatchObject({ code: 201, body: { spec: { version: red } } })
    expect(await voteOn(id)).toMatchObject({ inFavor: 8, revision: 4 })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('are the last that was told of each, less those taken back, whatever order it comes in', async () => {
    // Two on one day, and one that was first told of under another’s day.
    const again = { heldOn: FEBRUARY, minutes: `${SERVICES.meetings}/february-again/minutes` }
    const now = { heldOn: today(), minutes: MINUTES }
    const told: object[] = [
      { ...january, revision: 1 },
      { ...january, revision: 2, ...lost },
      { ...january, revision: 3, inFavor: 7 },
      { ...february, revision: 1 },
      { ...february, revision: 2, ...none },
      { ...again, revision: 1, inFavor: 5 },
      { ...again, revision: 2, inFavor: 6 },
      { ...now, revision: 1, heldOn: JANUARY },
      { ...now, revision: 2, ...none },
      { ...now, revision: 3, inFavor: 10 },
    ]
    // The same orders each time.
    let seed = 7
    const next = (below: number) => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) % below
    for (let nth = 0; nth < 25; nth += 1) {
      const id = await draftOf(`Paths, ${nth}`, (handbook) => section(handbook, 'paths', `A path is ${nth + 20} inches wide.`))
      const order = nth === 0 ? told : nth === 1 ? told.toReversed() : told.map((one) => [next(1000), one] as const).toSorted(([one], [other]) => one - other).map(([, one]) => one)
      // Each can be asked again, too.
      for (const one of [...order, order[next(order.length)]]) expect((await vote(id, one)).code, JSON.stringify(order)).toBeLessThan(202)
      expect(await votesOn(id), JSON.stringify(order)).toEqual([[MINUTES, 3, 10], [again.minutes, 2, 6], [january.minutes, 3, 7]])
      await drafts.setState(TENANT, id, 'ana', 'closed')
    }
  }, 60_000)

  it('leave what another organization agreed to as an officer wrote it down last', async () => {
    const id = await draftOf('Water', (handbook) => section(handbook, 'water', 'The water is off in winter.'))
    const seen = (await drafts.findDraft(TENANT, id))!.head!
    const agreedOn = async () => (await voteOn(id))?.agreedOn
    await vote(id, january)
    await drafts.recordAgreement(TENANT, id, 'ben', { agreedOn: FEBRUARY, seen })
    await vote(id, february)
    expect(await agreedOn()).toBe(FEBRUARY)
    await drafts.recordAgreement(TENANT, id, 'ben', { agreedOn: null, seen })
    // It was no agreement, whichever vote there was at the time.
    await vote(id, { ...february, ...none, revision: 2 })
    expect([(await voteOn(id))!.heldOn, await agreedOn()]).toEqual([JANUARY, null])
    await vote(id, { ...january, ...none, revision: 2 })
    await vote(id, { ...february, revision: 3 })
    expect(await agreedOn()).toBeNull()
    // Taken away with the last vote there was, it comes back with the next, as it was then.
    await drafts.recordAgreement(TENANT, id, 'ben', { agreedOn: today(), seen })
    await vote(id, { ...february, ...none, revision: 4 })
    expect(await voteOn(id)).toBeUndefined()
    await vote(id, { ...january, revision: 3 })
    expect(await agreedOn()).toBe(today())
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })
})

describe('a vote on the bylaws of an organization whose own words ask more of it than its numbers', () => {
  const REVIEWED = 'It is reviewed by the officers first.'
  const MOST = 'More than half of those there have to be for it.'
  /** Two to one of the votes, and no more than half of those who were there. */
  const half = { inFavor: 6, against: 3, abstained: 3 }
  const words: PermissionPolicy = {
    ...{ id: 'amending-the-bylaws', title: 'Amending the bylaws', topic: 'amendments', kind: 'permission', purpose: 'So everybody knows.', subject: 'An amendment', action: 'pass' },
    examples: [
      { id: 'most-of-them', title: 'Most of them', facts: { 'leadership-reviewed': true, 'votes-for': 7, 'members-taking-part': 12 }, expect: { allow: true } },
      { id: 'half-of-them', title: 'Half of them', facts: { 'leadership-reviewed': true, 'votes-for': 6, 'members-taking-part': 12 }, expect: { allow: false, because: ['most'] } },
    ],
    standard: 'procedure.fairgarden.org/policies/amending-the-bylaws',
    facts: [
      { id: 'leadership-reviewed', type: 'yes-no', label: 'the officers reviewed it', negative: 'they did not' },
      { id: 'votes-for', type: 'number', label: 'the number of votes for it' },
      { id: 'members-taking-part', type: 'number', label: 'the number of members taking part' },
    ],
    requirements: [
      { id: 'reviewed', condition: { match: 'all', tests: [{ fact: 'leadership-reviewed', is: true }] }, reason: REVIEWED },
      { id: 'most', condition: { match: 'all', tests: [{ fact: 'votes-for', compare: 'more-than', to: { share: { numerator: 1, denominator: 2, of: 'members-taking-part' } } }] }, reason: MOST },
    ],
  }
  const needOf = async (id: string) => (await asked(id)).needs.find((need) => need.kind === 'vote')
  const stateOf = async (id: string) => (await drafts.findDraft(TENANT, id))!.state
  const put = async (id: string, state: { state: 'approved'; approvedBy: string } | { reviewAt: Date; announcedAt: Date }) => {
    const { db } = await import('@fairgarden/procedure/lib/db')
    const { drafts: table } = await import('@fairgarden/procedure/lib/schema')
    const { eq } = await import('drizzle-orm')
    await (await db()).update(table).set(state).where(eq(table.id, id))
  }
  /** Everybody agreed to it, and it waits for the site to be updated. */
  const agreeTo = (id: string) => put(id, { state: 'approved', approvedBy: 'ana' })
  /** Everybody had it long enough: how long that is was changed above. */
  const sentLastMonth = async (id: string) => {
    const at = new Date(Date.now() - 31 * 86_400_000)
    await put(id, { reviewAt: at, announcedAt: at })
    await haveTheEmail(id)
  }
  let id: string

  beforeAll(async () => {
    const rule = await draftOf('How they change', (handbook) => {
      handbook.policies[words.id] = words
      handbook.bylaws.articles.find((one) => one.id === 'garden')!.sections.push({ id: words.id, title: words.title, policy: words.id })
    })
    await sentLastMonth(rule)
    // Before it is in force, it holds nothing: not even itself.
    expect(await vote(rule, half)).toMatchObject({ code: 201, body: { status: { counts: true, ready: true } } })
    await drafts.adopt(TENANT, rule, 'ana')
    id = await draftOf('Sheds', (handbook) => section(handbook, 'sheds', 'A shed is green.'))
    await sentLastMonth(id)
  }, 60_000)

  it('is held to both: it says what is in the way, and what is still to be told, and loses nothing that was written down', async () => {
    // Whoever holds the meeting knows of it before anybody votes.
    expect(await needOf(id)).toMatchObject({ vote: null, met: false, by: { id: words.id, title: words.title }, because: [], unsaid: [] })
    expect(await vote(id, half)).toMatchObject({ code: 201, body: { spec: half, status: { counts: false, ready: false, missing: ['It did not get enough votes.', MOST] } } })
    expect(await needOf(id)).toMatchObject({ met: false, passed: false, byTheNumbers: true, by: { id: words.id }, because: [MOST], unsaid: [REVIEWED] })
    expect(await voteOn(id)).toMatchObject({ ...half, entitled: 20, revision: 1 })
    await expect(drafts.adopt(TENANT, id, 'ana')).rejects.toMatchObject({ code: 'needs_not_met' })
    // Put right, it counts. What nobody has told is in nobody's way.
    expect(await vote(id, { ...half, revision: 2, inFavor: 7, against: 2 })).toMatchObject({ code: 201, body: { status: { counts: true, ready: true, missing: [] } } })
    expect(await needOf(id)).toMatchObject({ met: true, because: [], unsaid: [REVIEWED] })
  })

  it('leaves what everybody has agreed to already on its way, though the very same vote is told again', async () => {
    await vote(id, { ...half, revision: 3 })
    await agreeTo(id)
    expect(await needOf(id)).toMatchObject({ passed: true, because: [], unsaid: [] })
    // The minutes are elsewhere by now, and it went as it did.
    const moved = `${SERVICES.meetings}/2027-03-09-general/minutes`
    expect(await vote(id, { ...half, revision: 4, minutes: moved, meeting: meetingAt(today(), MINUTES) })).toMatchObject({ code: 201 })
    expect(await stateOf(id)).toBe('approved')
    expect(await voteOn(id)).toMatchObject({ ...half, revision: 4, minutes: moved })
    // Of one more who was there, it is another vote, and is looked at as any is.
    expect(await vote(id, { ...half, revision: 5, abstained: 4 })).toMatchObject({ code: 201, body: { status: { counts: false, ready: false } } })
    expect(await stateOf(id)).toBe('review')
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })
})

describe('what is said of the API', () => {
  it('has each of these, with what a vote may leave out', async () => {
    const { openApiFor } = await import('@fairgarden/procedure/lib/openapi')
    const { paths } = openApiFor({ url: SITE, issuer: `${SITE}/id` })
    expect(Object.keys(paths).filter((path) => path.includes('amendments'))).toEqual(['/api/v1alpha1/amendments', '/api/v1alpha1/amendments/{name}', '/api/v1alpha1/amendments/{name}/change', '/api/v1alpha1/amendments/{name}/votes'])
    const { schema } = paths['/api/v1alpha1/amendments/{name}/votes'].post.requestBody.content['application/json'] as { schema: any }
    expect(schema.properties.spec.required).toEqual(['version', 'revision', 'body', 'heldOn', 'meeting', 'inFavor', 'against', 'entitled', 'minutes'])
    expect(schema.properties.spec.properties.taken).toMatchObject({ type: 'boolean', default: true })
    expect(Object.keys(schema.properties.status.properties)).toEqual(['counts', 'ready', 'missing', 'instead'])
    const { GET } = await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/route')
    const { resources } = await GET().json()
    expect(resources.filter(({ name }: { name: string }) => name.startsWith('amendments')).map(({ name, verbs }: { name: string; verbs: string[] }) => [name, verbs])).toEqual([['amendments', ['get', 'list']], ['amendments/change', ['get']], ['amendments/votes', ['create']]])
  })
})
