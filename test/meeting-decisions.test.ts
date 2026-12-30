import { createHash, generateKeyPairSync } from 'node:crypto'
import { importJWK, SignJWT, type JWK } from 'jose'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { dayOf } from '@fairgarden/procedure/lib/handbook/dates'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import type { ChoicePolicy, Handbook, StatementPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { buildStarter, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { answering } from './helpers/answering'
import { useDatabase } from './helpers/database'
import { meetingAt, ofItsMeeting } from './helpers/meetings'
import { justNow } from './helpers/signing-in'

/** What a meeting decided, told by the meetings service: which draft carries it out, and what that still takes. */

// What is seen to once an answer is given has its own tests: `seeing-to-pulls.test.ts`.
vi.mock('next/server', () => ({ after: () => {} }))

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'elm.example'
const SEGMENT = `host~${TENANT}`
const SITE = `https://${TENANT}`
const SERVICES = { meetings: `https://meetings.${TENANT}/meetings`, members: `https://members.${TENANT}/members` } as const
const MINUTES = `${SERVICES.meetings}/kwfqzvrt/minutes`
const LATER = `${SERVICES.meetings}/bzpmtdwn/minutes`

const pair = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  return { key: { ...(privateKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256' }, published: { ...(publicKey.export({ format: 'jwk' }) as JWK), kid: 'one', alg: 'ES256', use: 'sig' } }
}
const keys = { meetings: pair(), members: pair() }

let drafts: typeof import('@fairgarden/procedure/lib/drafts')
let people: typeof import('@fairgarden/procedure/lib/people')
let meeting: typeof import('@fairgarden/procedure/lib/meeting-decisions')
let routes: {
  settings: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/settings/route')
  decisions: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/route')
  one: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/[uid]/route')
  change: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/[uid]/change/route')
  approval: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/[uid]/approval/route')
  amendments: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/route')
  amendment: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/route')
  amendmentChange: typeof import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/change/route')
}

interface How {
  from?: keyof typeof SERVICES
  type?: string
}
const ask = async (path: string, body?: unknown, { from = 'meetings', type = path.startsWith('amendments') ? 'fg-amendment+jwt' : 'fg-decision+jwt' }: How = {}): Promise<{ code: number; body: any }> => {
  const sent = body === undefined ? undefined : JSON.stringify(body)
  const token = await new SignJWT({ digest: createHash('sha256').update(sent ?? path).digest('base64url') })
    .setProtectedHeader({ alg: 'ES256', kid: 'one', typ: type })
    .setIssuer(SERVICES[from])
    .setAudience(SITE)
    .setIssuedAt()
    .setExpirationTime('1m')
    .sign(await importJWK(keys[from].key, 'ES256'))
  const request = new Request(`${SITE}/api/v1alpha1/${path}`, { method: sent === undefined ? 'GET' : 'POST', headers: { host: TENANT, authorization: `Bearer ${token}` }, body: sent })
  const [kind, name = '', part] = path.split('/')
  const params = <Of extends object>(rest: Of) => ({ params: Promise.resolve({ tenant: SEGMENT, ...rest }) })
  const response = await (kind === 'settings'
    ? routes.settings.GET(request, params({}))
    : kind === 'amendments'
      ? name === ''
        ? routes.amendments.GET(request, params({}))
        : (part === 'change' ? routes.amendmentChange : routes.amendment).GET(request, params({ name }))
      : sent === undefined
        ? (part === 'change' ? routes.change : routes.one).GET(request, params({ uid: name }))
        : part === 'approval'
          ? routes.approval.POST(request, params({ uid: name }))
          : routes.decisions.POST(request, params({})))
  return { code: response.status, body: await response.json() }
}

const DAY = 86_400_000
const today = () => dayOf({}, new Date())
const ago = (days: number) => dayOf({}, new Date(Date.now() - days * DAY))
/** A policy of the members, with two things in it that can each be changed. */
const thePump = (runs: string, notes: string) => (handbook: Handbook) => {
  handbook.policies['the-pump'] = { id: 'the-pump', title: 'The pump', topic: 'spaces', kind: 'statement', text: runs, notes }
  const house = handbook.pnp.chapters.find(({ id }) => id === 'house')!
  if (!house.policies.includes('the-pump')) house.policies.push('the-pump')
}
const counted = { method: 'counted', adopted: true, present: 12, entitled: 20, inFavor: 9, against: 2, abstained: 1 }
const voiced = { method: 'voice', adopted: true, present: 12, entitled: 20 }
let nth = 0
/** What they decided: that it be quiet for longer, which everybody knew of beforehand. */
const spec = (more: object = {}) => ({
  uid: `decision-${(nth += 1)}`,
  revision: 1,
  body: 'membership',
  heldOn: ago(5),
  noticedOn: ago(20),
  motion: { text: 'That it be quiet for nine hours each night.', movedBy: 'Ana D.' },
  minutes: MINUTES,
  vote: counted,
  applies: { kind: 'setting', setting: 'quiet-hours/hours', value: 9 },
  ...more,
})
const quiet = (value: number) => ({ applies: { kind: 'setting', setting: 'quiet-hours/hours', value } })
const tell = (told: object, how?: How) => ask('decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec: ofItsMeeting(told) }, how)
/** The same without a vote: what it would change. */
const askedOf = async (told: Partial<ReturnType<typeof spec>>) => {
  const { uid: _uid, revision: _revision, vote: _vote, minutes: _minutes, ...asked } = told
  return tell(asked)
}
const approve = (uid: string, heldOn: string, { revision = 1, ...how }: How & { revision?: number } = {}) => ask(`decisions/${uid}/approval`, { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'DecisionApproval', spec: ofItsMeeting({ revision, heldOn, minutes: LATER }) }, how)
/** The minutes put right at a later meeting. */
const corrected = (vote: object = { method: 'consent', adopted: true, present: 12, entitled: 20 }, heldOn = today()) => ({ corrected: { heldOn, minutes: LATER, vote } })
/** Nobody objected, with so many there of the twenty who vote. */
const consented = (present: number) => ({ method: 'consent', adopted: true, present, entitled: 20 })
const stands = async (uid: string) => (await ask(`decisions/${uid}`)).body.status
const draftNamed = async (id: string) => (await drafts.findDraft(TENANT, id))!
const inForce = async (): Promise<Handbook> => (await drafts.inForce(TENANT)).handbook
const hours = async () => ((await inForce()).policies['quiet-hours'] as StatementPolicy).terms?.[0]
const voteOn = async (id: string) => (await drafts.progressOf(await draftNamed(id))).vote
/** Anything that changes the documents besides, as it is once it is in force. */
const promoted = async (title: string, change: (handbook: Handbook) => void) => {
  const { id } = await drafts.createDraft(TENANT, 'ana', { title })
  await drafts.editDraft(TENANT, id, 'ana', change)
  // It can be as it was already, which leaves nothing to put into force.
  if ((await drafts.findDraft(TENANT, id))!.working) await drafts.promote(TENANT, id, 'ana')
  else await drafts.setState(TENANT, id, 'ana', 'closed')
}
/** A draft that somebody wrote and sent for review, and which change it is. */
const written = async (title: string, change: (handbook: Handbook) => void) => {
  const { id } = await drafts.createDraft(TENANT, 'ana', { title })
  await drafts.editDraft(TENANT, id, 'ana', change)
  await drafts.sendForReview(TENANT, id, 'ana', title)
  return { name: id, version: (await ask(`amendments/${id}`)).body.status.version as string }
}
const saved = async (id: string, change: (handbook: Handbook) => void, by = 'ana') => {
  await drafts.editDraft(TENANT, id, by, change)
  await drafts.saveVersion(TENANT, id, by, { message: 'Something else' })
}
const quietFor = (value: number, text = 'It is quiet for {hours} each night.') => (handbook: Handbook) => {
  const policy = handbook.policies['quiet-hours'] as StatementPolicy
  policy.text = text
  policy.terms![0] = { id: 'hours', type: 'number', label: 'For how long', value, unit: 'hours' }
}
const lentFor = (value: number) => (handbook: Handbook) => void ((handbook.policies['tool-hours'] as StatementPolicy).terms![0] = { id: 'days', type: 'number', label: 'For how long', value, unit: 'days' })
/** One that is decided, and in force. */
const adopted = async (more: object = {}) => {
  const told = spec(more)
  const { draft } = (await tell(told)).body.status
  await drafts.adopt(TENANT, draft.name, 'ana')
  return { told, draft: draft.name as string }
}

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(24000 + (process.pid % 1000)))
  vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEETINGS_URL', 'https://meetings.{tenant}/meetings')
  vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://members.{tenant}/members')
  drafts = await import('@fairgarden/procedure/lib/drafts')
  people = await import('@fairgarden/procedure/lib/people')
  meeting = await import('@fairgarden/procedure/lib/meeting-decisions')
  routes = {
    settings: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/settings/route'),
    decisions: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/route'),
    one: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/[uid]/route'),
    change: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/[uid]/change/route'),
    approval: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/decisions/[uid]/approval/route'),
    amendments: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/route'),
    amendment: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/route'),
    amendmentChange: await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/amendments/[name]/change/route'),
  }
  for (const [sub, roles] of Object.entries({ ana: ['officers'], ben: ['officers'], tom: ['tool-committee'], max: [] })) {
    await people.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles })
  }
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.hostname === '127.0.0.1') return real(input, init)
    for (const name of ['meetings', 'members'] as const) if (url.href === `${SERVICES[name]}/auth/jwks`) return Response.json({ keys: [keys[name].published] })
    throw new Error(`Nobody is at ${url.href}`)
  })
}, 60_000)

afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

// What the last one left underway would be on its way still, for a decision about the same thing.
beforeEach(async () => {
  for (const { id } of await drafts.draftsOf(TENANT)) await drafts.setState(TENANT, id, 'ana', 'closed')
})

describe('before anything is in force', () => {
  it('has nothing to change, but there can be a draft to write', async () => {
    expect((await ask('settings')).body).toMatchObject({ kind: 'SettingList', items: [] })
    expect(await tell(spec())).toMatchObject({ code: 422, body: { reason: 'NothingInForce' } })
    const { code, body } = await tell(spec({ uid: 'the-first', applies: { kind: 'draft' } }))
    expect({ code, state: body.status.state }).toEqual({ code: 201, state: 'to-write' })
  })
})

describe('what a meeting decided', () => {
  beforeAll(async () => {
    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'Our first documents' })
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => {
      writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Elm Street Garden', purpose: 'To look after a garden' }))
      const starting = (name: string) => {
        const starter = STARTERS.find((candidate) => candidate.id === name)!
        buildStarter(handbook, starter, answering(starter.questions!))
      }
      starting('spending-money')
      starting('events')
      handbook.committees['tool-committee'] = { id: 'tool-committee', name: 'Tool Committee' }
      handbook.pnp.chapters.push({ id: 'tools', title: 'Tools', owner: 'tool-committee', procedures: [], policies: ['tool-hours'] })
      handbook.pnp.chapters.push({ id: 'house', title: 'House rules', adoptedBy: 'membership', procedures: [], policies: ['quiet-hours'] })
      handbook.policies['quiet-hours'] = { id: 'quiet-hours', title: 'Quiet hours', topic: 'spaces', kind: 'statement', text: 'It is quiet for {hours} each night.', terms: [{ id: 'hours', type: 'number', label: 'For how long', value: 8, unit: 'hours' }] }
      handbook.policies['tool-hours'] = { id: 'tool-hours', title: 'How long a tool is lent', topic: 'spaces', kind: 'statement', text: 'A tool is lent for {days}.', terms: [{ id: 'days', type: 'number', label: 'For how long', value: 7, unit: 'days' }] }
    })
    await drafts.promote(TENANT, id, 'ana')
  }, 60_000)

  it('is told by the meetings service, and by nobody else', async () => {
    const told = spec()
    for (const how of [{ from: 'members' }, { type: 'fg-amendment+jwt' }] as How[]) {
      expect(await tell(told, how)).toMatchObject({ code: 401, body: { reason: 'Unauthorized' } })
      expect(await approve(told.uid, today(), how)).toMatchObject({ code: 401 })
      expect((await ask(`decisions/${told.uid}/change`, undefined, how)).code).toBe(401)
    }
    for (const path of [`decisions/${told.uid}`, `decisions/${told.uid}/change`, 'amendments/nowhere/change']) expect((await ask(path)).code).toBe(404)
    expect((await approve(told.uid, today())).code).toBe(404)
    expect((await ask('settings', undefined, { from: 'members' })).code).toBe(401)
  })

  it('can change each value there is, by its name', async () => {
    const { code, body } = await ask('settings')
    expect(code).toBe(200)
    const found = (name: string) => body.items.find((item: any) => item.metadata.name === name)
    expect(found('who-may-vote/wait')).toEqual({
      apiVersion: 'procedure.fairgarden.org/v1alpha1',
      kind: 'Setting',
      metadata: { name: 'who-may-vote/wait' },
      status: { policy: 'who-may-vote', title: 'Who may vote', label: 'How long is someone a member before they may vote?', type: 'number', value: 0, least: 0, most: 24, whole: true, unit: 'months', bylaws: true, heldTo: ['bylaws'], wordForWord: true, within: false, url: `${SITE}/policies/who-may-vote` },
    })
    expect(found('tool-hours/days').status).toMatchObject({ value: 7, unit: 'days', bylaws: false, heldTo: ['decision'], wordForWord: false })
  })

  it('is asked about before the meeting, and nothing of that is kept', async () => {
    const asked = spec({ motion: { text: 'That a tool be lent for {days} days.' }, applies: { kind: 'setting', setting: 'tool-hours/days', value: 14 } })
    const before = (await drafts.draftsOf(TENANT)).length
    const { code, body } = await askedOf(asked)
    expect(code).toBe(200)
    expect(body).toMatchObject({ kind: 'Decision', metadata: {}, status: { bylaws: false, wordForWord: false, against: [], texts: [{ title: 'How long a tool is lent', before: 'A tool is lent for 7 days.', after: 'A tool is lent for 14 days.' }] } })
    expect((await askedOf({ ...asked, applies: { kind: 'setting', setting: 'who-may-vote/wait', value: 3 } })).body.status).toMatchObject({ bylaws: true, wordForWord: true, within: false, texts: [{ title: 'Who may vote' }] })
    expect((await askedOf({ ...asked, applies: { kind: 'draft' } as any })).body.status).toMatchObject({ texts: [] })
    expect((await askedOf({ ...asked, applies: { kind: 'setting', setting: 'tool-hours/none', value: 14 } })).body).toMatchObject({ code: 422, reason: 'UnknownSetting' })
    expect((await askedOf({ ...asked, applies: { kind: 'setting', setting: 'tool-hours/days', value: 'two' as any } })).body).toMatchObject({ code: 422, reason: 'Unfit' })
    expect((await askedOf({ ...asked, body: 'committee:nobody' })).body).toMatchObject({ code: 422, reason: 'NoSuchBody' })
    expect(await drafts.draftsOf(TENANT)).toHaveLength(before)
  })

  it('stays in Meetings where it is decided once, and can be asked about here', async () => {
    const day = (days: number) => dayOf({}, new Date(Date.now() + days * DAY))
    const once = [{ kind: 'purchase', name: 'A hose', budget: 40 }, { kind: 'project', name: 'A new shed' }, { kind: 'event', name: 'The seed swap', date: day(60) }, { kind: 'words' }]
    const before = (await drafts.draftsOf(TENANT)).length
    for (const applies of once) {
      const told = spec({ applies: applies as any, motion: { text: 'That it be quiet, and that tools come back.' } })
      expect((await tell(told)).body).toMatchObject({ code: 422, reason: 'KeptInMeetings', message: expect.stringContaining('is kept in Meetings') })
      expect((await ask(`decisions/${told.uid}`)).code).toBe(404)
      const { status } = (await askedOf(told)).body
      expect(status).toMatchObject({ texts: [], against: [], bylaws: false, wordForWord: false })
      // No program can tell what a motion’s own words go against, so somebody reads what is about the same.
      if (applies.kind === 'words') expect(status.related).toContainEqual({ policy: 'quiet-hours', title: 'Quiet hours', url: `${SITE}/policies/quiet-hours` })
      else expect(status.related).toBeUndefined()
    }
    expect(await drafts.draftsOf(TENANT)).toHaveLength(before)
    // What it would go against is what counts of these.
    const swap = { ...spec(), applies: { kind: 'event', name: 'The seed swap', date: dayOf({}, new Date(Date.now() - 3 * DAY)) } as any }
    expect((await askedOf(swap)).body.status.against).toMatchObject([{ policy: 'holding-an-event', title: 'Holding an event', says: expect.stringMatching(/^Leave time/) }])
    // The executive committee can’t approve what the rule leaves to the members.
    expect((await askedOf({ ...spec(), body: 'executive', applies: { kind: 'purchase', name: 'A pump', budget: 5000 } as any })).body.status.against).toMatchObject([{ policy: 'who-approves-spending', title: 'Who approves spending' }])
  })

  it('takes a count, where they ask for a share of the votes', async () => {
    // A decision to change what they decided before, of which nobody had notice: their rule asks for more of those who voted.
    const { body } = await tell(spec({ heldOn: today(), noticedOn: undefined, applies: { kind: 'setting', setting: 'who-may-vote/wait', value: 1 }, vote: voiced, motion: { title: 'A month before voting', text: 'That somebody be a member for a month before they vote.' } }))
    expect(body.status).toMatchObject({ state: 'waiting', draft: { title: 'A month before voting' } })
    expect(body.status.missing).toEqual(expect.arrayContaining([expect.stringMatching(/^Everyone who votes is being sent an email about it, and has to have it in front of them for \d+ days from then/), expect.stringMatching(/^Nobody counted the votes/), 'It was voted on before everyone had their notice.']))
  })

  it('is one they knew of, where they were sent it before the day of the meeting', async () => {
    // Going back on what they adopted, of which nobody had notice, takes more of those who voted: only a count shows that.
    const told = spec({ heldOn: today(), noticedOn: undefined, vote: voiced })
    const { status } = (await tell(told)).body
    expect(status).toMatchObject({ state: 'waiting', missing: [expect.stringMatching(/^Nobody counted the votes/)] })
    expect(await voteOn(status.draft.name)).toMatchObject({ present: 12, entitled: 20, inFavor: 0, recordedBy: 'service:meetings', minutes: MINUTES })
    expect((await draftNamed(status.draft.name)).author).toBe('service:meetings')
    expect((await tell({ ...told, revision: 2, noticedOn: today() })).body.status.state).toBe('waiting')
    expect((await tell({ ...told, revision: 3, noticedOn: ago(10) })).body.status).toMatchObject({ state: 'ready', missing: [] })
    // Told again, it is the same one.
    const again = await tell({ ...told, revision: 3, noticedOn: ago(10) })
    expect([again.code, again.body.status.draft.name]).toEqual([200, status.draft.name])
  })

  it('is one decision, with one draft, where it is told twice at once', async () => {
    const told = spec({ motion: { text: 'That we sleep well.' } })
    const codes = (await Promise.all([tell(told), tell(told)])).map(({ code }) => code)
    expect(codes).toContain(201)
    expect(codes.every((code) => [200, 201, 409].includes(code))).toBe(true)
    expect((await tell(told)).code).toBe(200)
    expect((await drafts.draftsOf(TENANT)).filter(({ title }) => title === 'That we sleep well')).toHaveLength(1)
  })

  it('takes no committee’s approval where the members decided it, whoever looks after what it changes', async () => {
    const lent = { applies: { kind: 'setting', setting: 'tool-hours/days', value: 14 }, motion: { text: 'That a tool be lent for two weeks.' } }
    const { body } = await tell(spec(lent))
    expect(body.status).toMatchObject({ state: 'ready', missing: [] })
    const id = body.status.draft.name
    expect((await draftNamed(id)).groups).toEqual(['committee:tool-committee'])
    expect(await voteOn(id)).toMatchObject({ inFavor: 9, recordedBy: 'service:meetings' })
    // Nor does it wait for whoever on the committee is against it.
    await drafts.review(TENANT, id, 'tom', { verdict: 'changes', body: 'Three weeks.', seen: (await draftNamed(id)).head! })
    expect(await stands(body.metadata.name)).toMatchObject({ state: 'ready', missing: [] })
    await drafts.adopt(TENANT, id, 'ben')
    expect((await inForce()).policies['tool-hours']).toMatchObject({ terms: [{ value: 14 }] })
    expect(await stands(body.metadata.name)).toMatchObject({ state: 'in-force', since: expect.any(String), url: `${SITE}/policies/tool-hours` })
    // The same, decided once more: it is what they say already, and there is nothing to put into force.
    const same = await tell(spec(lent))
    expect(same.body.status).toEqual({ state: 'in-force', since: expect.any(String), missing: [], url: `${SITE}/policies/tool-hours` })
  })

  it('takes that approval where the vote is not enough, or for whatever else is in the draft, and for that alone', async () => {
    const ASKED = 'Somebody on the Tool Committee still has to approve it.'
    const lent = (value: number, more: object = {}) => spec({ applies: { kind: 'setting', setting: 'tool-hours/days', value }, motion: { title: `Lent for ${value} days`, text: `That a tool be lent for ${value} days.` }, ...more })
    const few = lent(21, { vote: consented(1) })
    const { status } = (await tell(few)).body
    // What the vote lacked comes first, as it does where a vote is told of an amendment.
    expect(status).toMatchObject({ state: 'waiting', missing: [expect.stringMatching(/^Nobody objected, and 1 of 20 was there\./), expect.stringMatching(/^Half of the members or fewer are here/), ASKED] })
    expect((await tell({ ...few, revision: 2, vote: { ...counted, inFavor: 2, against: 9 } })).body.status).toMatchObject({ state: 'waiting', missing: ['There are not more votes for it than against it.', ASKED] })
    // Put right, it was enough; and lost, it is given up.
    expect((await tell({ ...few, revision: 3, vote: counted })).body.status).toMatchObject({ state: 'ready', missing: [] })
    expect((await tell({ ...few, revision: 4, vote: { ...counted, adopted: false } })).body.status).toMatchObject({ state: 'given-up' })

    const told = lent(28)
    const { draft } = (await tell(told)).body.status
    const others = async (change: (handbook: Handbook) => void) => {
      await drafts.editDraft(TENANT, draft.name, 'ana', change)
      await drafts.sendForReview(TENANT, draft.name, 'ana', 'And more')
      return stands(told.uid)
    }
    const MORE = 'This draft has all of what was decided, and changes more besides.'
    // What nobody decided is in a chapter of the executive committee's: it is theirs, and the tools are nobody's any more.
    const more = await others((handbook) => {
      handbook.pnp.chapters.push({ id: 'hoses', title: 'Hoses', procedures: [], policies: ['hoses'] })
      handbook.policies.hoses = { id: 'hoses', title: 'Hoses', topic: 'spaces', kind: 'statement', text: 'A hose is rolled up.' }
    })
    expect(more).toMatchObject({ state: 'waiting', missing: [MORE, 'Somebody on the executive committee still has to approve it.'] })
    // And in the same policy, it is the committee's.
    const both = await others((handbook) => void (handbook.policies['tool-hours'].title = 'For how long a tool is lent'))
    expect(both.missing).toEqual(['The draft says something else than what was decided.', ASKED, 'Somebody on the executive committee still has to approve it.'])
    await drafts.setState(TENANT, draft.name, 'ana', 'closed')
  })

  it('goes to the committee that looks after it, where another body decided it', async () => {
    const own = spec({ body: 'committee:tool-committee', applies: { kind: 'setting', setting: 'tool-hours/days', value: 10 } })
    const { status } = (await tell(own)).body
    expect(status).toMatchObject({ state: 'waiting', missing: ['Somebody on the Tool Committee still has to approve it.'] })
    // Nothing in it is for a vote of the members, so none is written down on it.
    expect(await voteOn(status.draft.name)).toBeUndefined()
    await drafts.setState(TENANT, status.draft.name, 'ana', 'closed')
  })

  it('is put right by a higher revision until it is in force, in the draft there is, with the vote as it was', async () => {
    const told = spec({ ...quiet(9), motion: { title: 'Nine hours', text: 'That it be quiet for nine hours.' } })
    const { body } = await tell(told)
    const draft = body.status.draft.name
    expect(body.status).toMatchObject({ state: 'ready', draft: { title: 'Nine hours' } })
    const right = await tell({ ...told, revision: 3, ...quiet(9.5), vote: { ...counted, inFavor: 10, against: 1 } })
    expect(right.code).toBe(201)
    expect(right.body.status).toMatchObject({ state: 'ready', draft: { name: draft } })
    expect(await voteOn(draft)).toMatchObject({ inFavor: 10, revision: 3 })
    expect((await drafts.savedHandbook(await draftNamed(draft))).policies['quiet-hours']).toMatchObject({ terms: [{ value: 9.5 }] })
    // One that was held up on the way changes nothing.
    expect(await tell({ ...told, revision: 2 })).toMatchObject({ code: 200, body: { spec: { revision: 3, applies: { value: 9.5 } } } })
    await drafts.adopt(TENANT, draft, 'ana')
    // In force by then, what is said of it can still be put right, and what it did only with the minutes.
    expect((await tell({ ...told, revision: 4, ...quiet(9.5), motion: { ...told.motion, movedBy: 'Ben F.' } })).body).toMatchObject({ spec: { motion: { movedBy: 'Ben F.' } }, status: { state: 'in-force', draft: { name: draft } } })
    expect((await tell({ ...told, revision: 5, ...quiet(10) })).body).toMatchObject({ code: 422, reason: 'Finished' })
    expect((await tell({ ...told, revision: 5, ...quiet(9.5), vote: { ...counted, adopted: false } })).body).toMatchObject({ code: 422, reason: 'Finished' })
    expect(await hours()).toMatchObject({ value: 9.5 })
  })

  it('is put right in the draft there is also where somebody changed the rule there by hand, and what else they wrote stays', async () => {
    const small = (value: number) => ({ applies: { kind: 'setting', setting: 'who-approves-spending/small', value }, motion: { text: 'That the treasurer approve more.' } })
    const told = spec(small(300))
    const { draft } = (await tell(told)).body.status
    const limits = async () => ((await drafts.draftHandbook(await draftNamed(draft.name))).policies['who-approves-spending'] as ChoicePolicy).cases.map(({ condition: { tests } }) => (tests[0] as { to: object }).to)
    const was = await limits()
    await saved(draft.name, (handbook) => {
      const { cases, examples } = handbook.policies['who-approves-spending'] as ChoicePolicy
      Object.assign(cases[0].condition.tests[0], { to: { number: 350 } })
      for (const { facts, expect: comes } of examples) if (facts['in-budget'] && Number(facts['expense-cost']) <= 350) Object.assign(comes, { outcome: cases[0].outcome })
      ;(handbook.policies['quiet-hours'] as StatementPolicy).notes = 'Ask whoever is awake.'
    })
    const { code, body } = await tell({ ...told, revision: 2, ...small(400) })
    expect([code, body.status.draft?.name]).toEqual([201, draft.name])
    expect(await limits()).toEqual([{ number: 400 }, ...was.slice(1)])
    expect((await drafts.draftHandbook(await draftNamed(draft.name))).policies['quiet-hours']).toMatchObject({ notes: 'Ask whoever is awake.' })
    expect(body.status.missing).not.toContain('The draft says something else than what was decided.')
    await drafts.setState(TENANT, draft.name, 'ana', 'closed')
  })

  it('is given up where it was not adopted after all, or does something else', async () => {
    const told = spec(quiet(11))
    const first = (await tell(told)).body.status.draft.name
    const other = await tell({ ...told, revision: 2, applies: { kind: 'draft' } })
    expect(other.body.status).toMatchObject({ state: 'to-write', missing: ['Somebody has to write it, and send it for review.'], draft: { state: 'open' } })
    expect((await draftNamed(first)).state).toBe('closed')
    expect((await ask(`decisions/${told.uid}/change`)).body.status).toEqual({ state: 'to-write', texts: [], rules: [] })
    const lost = await tell({ ...told, revision: 3, vote: { ...counted, adopted: false, inFavor: 2, against: 9 } })
    expect(lost.body.status).toMatchObject({ state: 'given-up', missing: ['The motion was not adopted.'] })
    expect((await draftNamed(other.body.status.draft.name)).state).toBe('closed')
    // Told for the first time as one that was lost, there is nothing to carry out.
    const never = await tell(spec({ ...quiet(12), vote: { ...voiced, adopted: false } }))
    expect(never.body.status).toEqual({ state: 'given-up', missing: ['The motion was not adopted.'], url: `${SITE}/policies/quiet-hours` })
    // Given up by an officer, it stays so until it is put right.
    const another = spec(quiet(12))
    const { name } = (await tell(another)).body.status.draft
    await drafts.setState(TENANT, name, 'ana', 'closed')
    expect((await tell(another)).body.status).toMatchObject({ state: 'given-up', missing: ['The draft was given up.'] })
    expect((await tell({ ...another, revision: 2 })).body.status).toMatchObject({ state: 'ready' })
  })

  it('is a vote on a draft that somebody wrote, once that says what was decided and is in front of everybody', async () => {
    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'Lending the ladder' })
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => {
      handbook.pnp.chapters.push({ id: 'ladders', title: 'Ladders', adoptedBy: 'membership', procedures: [], policies: ['the-ladder'] })
      handbook.policies['the-ladder'] = { id: 'the-ladder', title: 'The ladder', topic: 'spaces', kind: 'statement', text: 'Two people carry it.' }
    })
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'The ladder' })
    const told = spec({ heldOn: today(), noticedOn: undefined, motion: { text: 'That two people carry the ladder.' }, applies: { kind: 'draft', name: id } })
    const only = await tell(told)
    expect(only.body.status).toMatchObject({ state: 'waiting', missing: ['Whoever is working on the draft has to send it for review.'], draft: { name: id } })
    const { version } = (await ask(`amendments/${id}`)).body.status
    await tell({ ...told, revision: 2, applies: { kind: 'draft', name: id, version } })
    expect(await voteOn(id)).toBeUndefined()
    await drafts.sendForReview(TENANT, id, 'ana', 'The ladder')
    await meeting.tellVotesOn(TENANT, id)
    expect(await stands(told.uid)).toMatchObject({ state: 'ready' })
    expect(await voteOn(id)).toMatchObject({ inFavor: 9, against: 2 })
    // Of another draft after all, that vote is no longer on this one, which is still whose it was.
    await tell({ ...told, revision: 3, applies: { kind: 'draft' } })
    expect(await voteOn(id)).toBeUndefined()
    expect((await draftNamed(id)).state).toBe('review')
    // Changed since, they voted on other words.
    await tell({ ...told, revision: 4, applies: { kind: 'draft', name: id, version: 'another' } })
    expect(await stands(told.uid)).toMatchObject({ state: 'waiting', missing: ['The draft says something else than what was decided.', 'It takes a vote of everybody who votes, at a meeting.'] })
    expect((await tell({ ...told, revision: 5, applies: { kind: 'draft', name: 'nowhere' } })).code).toBe(404)
  })

  it('is not in force where whoever can change it by themselves adopts something else, and that is theirs', async () => {
    const { minutesBehind } = await import('@fairgarden/procedure/lib/minutes')
    await promoted('Lent for a week', lentFor(7))
    const told = spec({ applies: { kind: 'setting', setting: 'tool-hours/days', value: 14 }, motion: { text: 'That a tool be lent for two weeks.' } })
    const { draft } = (await tell(told)).body.status
    await saved(draft.name, lentFor(60))
    const seen = (await draftNamed(draft.name)).head!
    await drafts.review(TENANT, draft.name, 'tom', { verdict: 'approve', body: null, seen })
    const both = [{ title: 'How long a tool is lent', decided: 'A tool is lent for 14 days.', says: 'A tool is lent for 60 days.' }]
    // An officer can put it into force, and that is no reason to call it what was decided.
    expect((await drafts.progressOf(await draftNamed(draft.name))).ready).toBe(true)
    expect(await stands(told.uid)).toMatchObject({ state: 'waiting', missing: ['The draft says something else than what was decided.'], differs: both })
    await drafts.adopt(TENANT, draft.name, 'ana')
    const status = await stands(told.uid)
    expect(status).toMatchObject({ state: 'something-else', since: expect.any(String), missing: ['Something else was adopted than what was decided, by whoever can change that by themselves.'], differs: both, draft: { name: draft.name } })
    expect(await minutesBehind(TENANT, [draft.name]).then((found) => found.get(draft.name))).toMatchObject({ heldOn: told.heldOn, as: [], otherwise: { decided: expect.anything() } })
    // It stands: told again as it was, it is as it is, and with something else nothing comes of it here.
    expect((await tell({ ...told, revision: 2, motion: { ...told.motion, movedBy: 'Ben F.' } })).body.status).toMatchObject({ state: 'something-else' })
    const lent = (value: number) => ({ applies: { kind: 'setting', setting: 'tool-hours/days', value } })
    for (const more of [lent(30), { ...lent(30), ...corrected() }]) expect((await tell({ ...told, revision: 3, ...more })).body).toMatchObject({ code: 422, reason: 'Finished' })
    // But for what they say by now.
    expect((await tell({ ...told, revision: 3, ...lent(60), ...corrected() })).body.status).toMatchObject({ state: 'in-force' })
  })

  it('can be put back into its draft, with what was changed beside it as it was', async () => {
    await promoted('Lent for a week', lentFor(7))
    const told = spec({ applies: { kind: 'setting', setting: 'tool-hours/days', value: 14 } })
    const { draft } = (await tell(told)).body.status
    await saved(draft.name, (handbook) => {
      lentFor(60)(handbook)
      quietFor(8, 'It is quiet for {hours} each night, and at noon.')(handbook)
    })
    expect(await stands(told.uid)).toMatchObject({ differs: [{ title: 'How long a tool is lent' }] })
    await expect(drafts.putBackDecided(TENANT, draft.name, 'max', told.uid)).rejects.toMatchObject({ code: 'not_allowed' })
    await drafts.putBackDecided(TENANT, draft.name, 'tom', told.uid)
    await drafts.sendForReview(TENANT, draft.name, 'tom', 'As decided')
    const now = await stands(told.uid)
    expect(now).not.toHaveProperty('differs')
    expect(now.missing).not.toContain('The draft says something else than what was decided.')
    const { policies } = await drafts.savedHandbook(await draftNamed(draft.name))
    expect([policies['tool-hours'], policies['quiet-hours']]).toMatchObject([{ terms: [{ value: 14 }] }, { text: 'It is quiet for {hours} each night, and at noon.' }])
    await drafts.setState(TENANT, draft.name, 'ana', 'closed')
  })

  it('can be put back where its draft had caught up with documents that said the same, and they say something else since', async () => {
    await promoted('Eight hours', quietFor(8))
    const one = await written('Ten hours, and why', quietFor(10, 'It is quiet for {hours} each night, so that everybody sleeps.'))
    const first = spec({ applies: { kind: 'draft', ...one } })
    await tell(first)
    // The same number by another decision: the draft catches up with that, and only its words are a change by then.
    const { told: second } = await adopted(quiet(10))
    await drafts.catchUp(TENANT, one.name, 'ana', {})
    const { draft } = (await tell({ ...second, revision: 2, ...quiet(12), ...corrected() })).body.status.corrections.at(-1)
    await drafts.adopt(TENANT, draft.name, 'ana')
    expect(await stands(first.uid)).toMatchObject({ differs: [{ title: 'Quiet hours' }] })
    // What somebody typed there is theirs to save first.
    await drafts.editDraft(TENANT, one.name, 'ana', lentFor(21))
    await expect(drafts.putBackDecided(TENANT, one.name, 'ana', first.uid)).rejects.toMatchObject({ code: 'unsaved' })
    await drafts.saveVersion(TENANT, one.name, 'ana', { message: 'And tools for three weeks' })
    await drafts.putBackDecided(TENANT, one.name, 'ana', first.uid)
    await drafts.sendForReview(TENANT, one.name, 'ana', 'As decided')
    expect(await stands(first.uid)).not.toHaveProperty('differs')
    const { policies } = (await drafts.progressOf(await draftNamed(one.name))).merged
    expect([policies['quiet-hours'], policies['tool-hours']]).toMatchObject([{ text: 'It is quiet for {hours} each night, so that everybody sleeps.', terms: [{ value: 10 }] }, { terms: [{ value: 21 }] }])
    await drafts.setState(TENANT, one.name, 'ana', 'closed')
    await promoted('Eight hours', quietFor(8))
  })

  it('is told of a draft that was changed since, and says what they voted on', async () => {
    await promoted('The pump', thePump('The pump runs from 8 a.m.', 'Children do not run it.'))
    const one = await written('The pump', thePump('The pump runs from 9 a.m.', 'Children do not run it.'))
    await saved(one.name, thePump('The pump runs at any hour.', 'Children do not run it.'))
    const told = spec({ applies: { kind: 'draft', ...one } })
    expect((await tell(told)).body.status).toMatchObject({
      state: 'waiting',
      missing: ['The draft says something else than what was decided.', 'It takes a vote of everybody who votes, at a meeting.'],
      differs: [{ title: 'The pump', decided: expect.stringContaining('9 a.m.'), says: expect.stringContaining('any hour') }],
    })
    // Which of its versions they saw is known, and not only that it is another.
    await drafts.putBackDecided(TENANT, one.name, 'ana', told.uid)
    await drafts.sendForReview(TENANT, one.name, 'ana', 'As decided')
    await meeting.tellVotesOn(TENANT, one.name)
    expect(await stands(told.uid)).toMatchObject({ state: 'ready', missing: [] })
    await drafts.setState(TENANT, one.name, 'ana', 'closed')
  })

  it('leaves the vote of another on the same words where it is, when one of the two is taken back', async () => {
    await promoted('The pump', thePump('The pump runs from 8 a.m.', 'Children do not run it.'))
    const one = await written('The pump', thePump('The pump runs from 9 a.m.', 'Children do not run it.'))
    const [first, second] = [spec({ applies: { kind: 'draft', ...one } }), spec({ applies: { kind: 'draft', ...one }, vote: { ...counted, inFavor: 11, against: 0 } })]
    await tell(first)
    await tell(second)
    await tell({ ...second, revision: 2, vote: { ...counted, adopted: false, inFavor: 2, against: 9 } })
    expect(await voteOn(one.name)).toMatchObject({ inFavor: 9, against: 2, recordedBy: 'service:meetings' })
    expect(await stands(first.uid)).toMatchObject({ state: 'ready' })
    await tell({ ...first, revision: 2, vote: { ...counted, adopted: false, inFavor: 2, against: 9 } })
    expect(await voteOn(one.name)).toBeUndefined()
    await drafts.setState(TENANT, one.name, 'ana', 'closed')
  })

  it('leaves the vote of an earlier meeting where it is, whoever wrote that down, when it is taken back', async () => {
    await promoted('The pump', thePump('The pump runs from 7 a.m.', 'Children do not run it.'))
    const one = await written('The pump', thePump('The pump runs from 6 a.m.', 'Children do not run it.'))
    const seen = (await draftNamed(one.name)).head!
    await drafts.recordVote(TENANT, one.name, 'ana', { seen, heldOn: ago(9), inFavor: 7, against: 1, abstained: 0, entitled: 20, minutes: null })
    const [first, second] = [spec({ heldOn: ago(5), applies: { kind: 'draft', ...one } }), spec({ heldOn: ago(2), minutes: `${MINUTES}/next`, applies: { kind: 'draft', ...one }, vote: { ...counted, inFavor: 11, against: 0 } })]
    for (const told of [first, second]) await tell(told)
    expect(await voteOn(one.name)).toMatchObject({ inFavor: 11, heldOn: ago(2) })
    await tell({ ...second, revision: 2, vote: { ...counted, adopted: false, inFavor: 2, against: 9 } })
    expect(await voteOn(one.name)).toMatchObject({ inFavor: 9, heldOn: ago(5), recordedBy: 'service:meetings' })
    // Whoever is at the draft is told that there was another, which none of its own says any more.
    expect((await draftNamed(one.name)).takenBack).toMatchObject([{ heldOn: ago(2), minutes: `${MINUTES}/next`, by: 'service:meetings', commit: seen }])
    await tell({ ...first, revision: 2, vote: { ...counted, adopted: false, inFavor: 2, against: 9 } })
    expect(await voteOn(one.name)).toMatchObject({ inFavor: 7, heldOn: ago(9), recordedBy: 'ana' })
    // Adopted after all. What was told of the vote by itself has revisions of its own, and holds none of that up.
    await drafts.takeBackVote(TENANT, one.name, 'service:meetings', { meeting: meetingAt(ago(5), MINUTES), heldOn: ago(5), minutes: MINUTES, revision: 40 })
    await tell({ ...first, revision: 3 })
    expect(await voteOn(one.name)).toMatchObject({ inFavor: 9, heldOn: ago(5), revision: 3 })
    await drafts.setState(TENANT, one.name, 'ana', 'closed')
  })

  it('counts nobody’s objection as the vote of everybody who was there', async () => {
    // Nobody had notice, and it goes back on what they decided before: that takes a share of all of them.
    const told = spec({ ...quiet(9.25), heldOn: today(), noticedOn: undefined, vote: consented(1) })
    const few = (await tell(told)).body.status
    expect(few).toMatchObject({ state: 'waiting' })
    expect(few.missing[0]).toBe('Nobody objected, and 1 of 20 was there.')
    expect(few.missing.length).toBeGreaterThan(1)
    expect(await voteOn(few.draft.name)).toMatchObject({ consent: true, present: 1, entitled: 20 })
    expect((await tell({ ...told, revision: 2, vote: consented(18) })).body.status).toMatchObject({ state: 'ready', missing: [] })
    // A count says more than that.
    expect((await tell({ ...told, revision: 3, vote: { ...consented(18), inFavor: 9, against: 8 } })).body.status).toMatchObject({ state: 'waiting' })
    await drafts.setState(TENANT, few.draft.name, 'ana', 'closed')
  })

  it('can’t be read where something in it is not as it should be', async () => {
    const bad = [
      { vote: { ...counted, inFavor: undefined } },
      { vote: { ...voiced, inFavor: 3 } },
      { vote: { ...voiced, present: 21 } },
      { vote: { ...counted, method: 'shouting' } },
      { revision: 0 },
      { uid: undefined },
      { uid: '../up' },
      { minutes: 'javascript:alert(1)' },
      { minutes: undefined },
      { heldOn: '2027-02-30' },
      { motion: { text: ' ' } },
      { applies: { kind: 'purchase' } },
      { applies: { kind: 'purchase', name: 'A hose', budget: -1 } },
      { applies: { kind: 'payment', name: 'A hose' } },
      { applies: { kind: 'draft', name: '../up' } },
      corrected(undefined, ago(5)),
      { ...corrected(), vote: undefined },
      corrected({ ...counted, inFavor: undefined }),
      { corrected: { heldOn: today(), minutes: LATER } },
    ]
    const before = (await drafts.draftsOf(TENANT)).length
    for (const more of bad) expect([more, (await tell(spec(more))).body.reason]).toEqual([more, 'Invalid'])
    expect((await ask('decisions', { kind: 'Decision' })).body.reason).toBe('Invalid')
    expect(await drafts.draftsOf(TENANT)).toHaveLength(before)
  })

  it('that was told, or kept in the documents, before minutes could put it right is read as it stands', async () => {
    const database = await (await import('@fairgarden/procedure/lib/db')).db()
    const { decisions } = await import('@fairgarden/procedure/lib/schema')
    const { told, draft } = await adopted(quiet(10))
    // Without what is written down since of which version it was, as those have nothing of that.
    await database.update(decisions).set({ commit: null }).where(eq(decisions.uid, told.uid))
    expect(await stands(told.uid)).toMatchObject({ state: 'in-force', draft: { name: draft } })
    const { uid: _uid, revision: _revision, ...kept } = spec({ applies: { kind: 'words' } })
    await database.insert(decisions).values({ tenant: TENANT, uid: 'kept', revision: 1, spec: kept as any, draft, carried: 1 })
    expect(await ask('decisions/kept')).toMatchObject({ code: 200, body: { spec: { applies: { kind: 'words' } }, status: { state: 'in-force', draft: { name: draft } } } })
    expect((await tell({ ...spec({ applies: { kind: 'words' } }), uid: 'kept', revision: 2 })).body).toMatchObject({ reason: 'KeptInMeetings' })
    // And can be put right as any other.
    const right = await tell({ ...told, revision: 2, ...quiet(9), ...corrected() })
    expect(right.body.status).toMatchObject({ state: 'in-force', corrections: [{ state: 'ready' }] })
    await drafts.adopt(TENANT, right.body.status.corrections[0].draft.name, 'ana')
    expect(await hours()).toMatchObject({ value: 9 })
  })
})

const start = (value: number) => promoted(`Quiet for ${value}`, quietFor(value))

describe('minutes that put right what a meeting decided', () => {
  it('change it in a draft of their own, for an officer to put into force, and it is as it was until then', async () => {
    await start(8)
    const { told, draft } = await adopted(quiet(9))
    const right = await tell({ ...told, revision: 2, ...quiet(10), ...corrected() })
    expect(right.code).toBe(201)
    const { corrections, ...now } = right.body.status
    expect(now).toMatchObject({ state: 'in-force', missing: [], draft: { name: draft } })
    expect(corrections).toMatchObject([{ revision: 2, heldOn: today(), minutes: LATER, state: 'ready', missing: [], draft: { state: 'review' } }])
    const [{ draft: putting }] = corrections
    expect(putting.name).not.toBe(draft)
    expect(await hours()).toMatchObject({ value: 9 })
    // Nobody votes on it once more, or approves it: it rests on the vote on the minutes.
    expect((await drafts.progressOf(await draftNamed(putting.name))).needs).toMatchObject([{ kind: 'corrected', vote: { consent: true }, met: true, same: true, beyond: [] }])
    await expect(drafts.adopt(TENANT, putting.name, 'max')).rejects.toMatchObject({ code: 'not_allowed' })
    await drafts.adopt(TENANT, putting.name, 'ana')
    expect(await hours()).toMatchObject({ value: 10 })
    expect(await stands(told.uid)).toMatchObject({ state: 'in-force', draft: { name: putting.name }, corrections: [{ state: 'in-force', since: expect.any(String) }] })
    // Both can be read: what was in force, and what the minutes have it be.
    const { status } = (await ask(`decisions/${told.uid}/change`)).body
    expect(status.texts).toMatchObject([{ kind: 'policy', name: 'quiet-hours', before: 'It is quiet for 8 hours each night.', after: 'It is quiet for 9 hours each night.' }])
    expect(status.corrections).toMatchObject([{ revision: 2, heldOn: today(), state: 'in-force', texts: [{ before: 'It is quiet for 9 hours each night.', after: 'It is quiet for 10 hours each night.' }] }])
    // Until they are approved, a later meeting can put them right again.
    const again = await tell({ ...told, revision: 3, ...quiet(11), ...corrected() })
    expect(again.body.status).toMatchObject({ state: 'in-force', draft: { name: putting.name }, corrections: [{ state: 'in-force' }, { revision: 3, state: 'ready' }] })
  })

  it('can be put right more than once, each on top of the last', async () => {
    await start(8)
    const { told } = await adopted({ ...quiet(9), heldOn: ago(12) })
    const put = async (revision: number, value: number, heldOn: string) => {
      const { corrections } = (await tell({ ...told, revision, ...quiet(value), ...corrected(undefined, heldOn) })).body.status
      await drafts.adopt(TENANT, corrections.at(-1).draft.name, 'ana')
    }
    await put(2, 10, ago(6))
    await put(3, 11, ago(1))
    expect(await hours()).toMatchObject({ value: 11 })
    expect((await stands(told.uid)).corrections).toMatchObject([{ revision: 2, state: 'in-force' }, { revision: 3, state: 'in-force' }])
    // One from before the last came too late.
    expect((await tell({ ...told, revision: 4, ...quiet(9), ...corrected(undefined, ago(4)) })).body).toMatchObject({ reason: 'Finished' })
    // And back to what it was at first, where that was right after all.
    await put(5, 9, today())
    expect(await hours()).toMatchObject({ value: 9 })
  })

  it('take the votes that the change itself took, where somebody objected', async () => {
    await start(8)
    // Nobody was told of it before the meeting, so it took more than half of those who vote.
    const { told } = await adopted({ ...quiet(9), noticedOn: undefined, vote: { ...counted, present: 18, inFavor: 16, against: 2, abstained: 0 } })
    const few = await tell({ ...told, revision: 2, ...quiet(10), ...corrected({ ...counted, inFavor: 6, against: 5 }) })
    expect(few.body.status).toMatchObject({ state: 'in-force', corrections: [{ state: 'waiting' }] })
    const [{ missing, draft }] = few.body.status.corrections
    expect(missing[0]).toBe('The correction did not get as many votes as the change itself took.')
    expect(few.body.status.missing).toEqual(missing)
    await expect(drafts.adopt(TENANT, draft.name, 'ana')).rejects.toMatchObject({ code: 'needs_not_met' })
    expect(await hours()).toMatchObject({ value: 9 })
    // By voice, nobody can tell whether it had them.
    expect((await tell({ ...told, revision: 3, ...quiet(10), ...corrected(voiced) })).body.status.missing).toEqual([expect.stringMatching(/^Nobody counted the votes/)])
    const enough = await tell({ ...told, revision: 4, ...quiet(10), ...corrected({ ...counted, present: 18, inFavor: 16, against: 2, abstained: 0 }) })
    expect(enough.body.status.corrections).toMatchObject([{ revision: 4, state: 'ready', draft: { name: draft.name } }])
    // Not approved after all, what is in force stays as it is.
    const lost = await tell({ ...told, revision: 5, ...quiet(10), ...corrected({ ...counted, adopted: false, inFavor: 2, against: 9 }) })
    expect(lost.body.status).toMatchObject({ state: 'in-force', corrections: [{ state: 'given-up', missing: ['The correction was not approved.'] }] })
    expect((await draftNamed(draft.name)).state).toBe('closed')
    expect(await hours()).toMatchObject({ value: 9 })
  })

  it('ask nobody again who approved it, where it is the same body that put it right', async () => {
    const lent = (value: number) => ({ body: 'committee:tool-committee', applies: { kind: 'setting', setting: 'tool-hours/days', value } })
    const told = spec(lent(21))
    const { draft } = (await tell(told)).body.status
    await drafts.review(TENANT, draft.name, 'tom', { verdict: 'approve', body: null, seen: (await draftNamed(draft.name)).head! })
    await drafts.adopt(TENANT, draft.name, 'ana')
    const right = await tell({ ...told, revision: 2, ...lent(20), ...corrected({ ...counted, entitled: 12, inFavor: 6, against: 5 }) })
    expect(right.body.status).toMatchObject({ corrections: [{ state: 'ready' }] })
    await drafts.adopt(TENANT, right.body.status.corrections[0].draft.name, 'ana')
    expect((await inForce()).policies['tool-hours']).toMatchObject({ terms: [{ value: 20 }] })
  })

  it('wait for an officer to settle it, where something else came to the same words since', async () => {
    await start(8)
    const { told } = await adopted(quiet(9))
    await start(12)
    const right = await tell({ ...told, revision: 2, ...quiet(10), ...corrected() })
    expect(right.body.status).toMatchObject({ state: 'in-force', missing: ['Something adopted since changes the same thing, and one of the two has to be chosen.'], corrections: [{ state: 'waiting' }] })
    const [{ draft }] = right.body.status.corrections
    const { conflicts } = await drafts.progressOf(await draftNamed(draft.name))
    expect(conflicts).toHaveLength(1)
    expect((await draftNamed(draft.name)).groups).toEqual([])
    // It is in front of nobody before that is settled.
    await expect(drafts.adopt(TENANT, draft.name, 'ana')).rejects.toMatchObject({ code: 'not_in_review' })
    expect(await hours()).toMatchObject({ value: 12 })
    await drafts.catchUp(TENANT, draft.name, 'ana', { [conflicts[0].at]: 'mine' })
    await drafts.sendForReview(TENANT, draft.name, 'ana', 'Settled')
    expect((await stands(told.uid)).corrections).toMatchObject([{ state: 'ready', missing: [] }])
    await drafts.adopt(TENANT, draft.name, 'ana')
    expect(await hours()).toMatchObject({ value: 10 })
  })

  it('change nothing besides what was decided, and nothing in the bylaws', async () => {
    await start(8)
    const { told } = await adopted(quiet(9))
    const lent = { applies: { kind: 'setting', setting: 'tool-hours/days', value: 3 } }
    expect((await tell({ ...told, revision: 2, ...lent, ...corrected() })).body).toMatchObject({ code: 422, reason: 'AnotherChange', message: expect.stringContaining('“How long a tool is lent”') })
    const voting = { applies: { kind: 'setting', setting: 'who-may-vote/wait', value: 2 } }
    expect((await tell({ ...told, revision: 2, ...voting, ...corrected() })).body).toMatchObject({ code: 422, reason: 'WordForWord' })
    // Nor before they are in force: what was sent to everybody is what they vote on.
    const bylaws = spec(voting)
    expect((await tell(bylaws)).code).toBe(201)
    expect((await tell({ ...bylaws, revision: 2, applies: { ...voting.applies, value: 3 }, ...corrected() })).body).toMatchObject({ code: 422, reason: 'WordForWord' })
    // Nor by a draft that somebody wrote.
    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'Two months before voting' })
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => void (handbook.bylaws.articles[0].sections[0].text = 'Our name is ours.'))
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'Our name' })
    const { version } = (await ask(`amendments/${id}`)).body.status
    expect((await tell(spec({ applies: { kind: 'draft', name: id, version }, ...corrected() }))).body).toMatchObject({ code: 422, reason: 'WordForWord' })
    await drafts.setState(TENANT, id, 'ana', 'closed')
    expect(await stands(told.uid)).not.toHaveProperty('corrections')
  })

  it('are held to what they said, whoever works on the draft', async () => {
    await start(8)
    const { told } = await adopted(quiet(9))
    const [{ draft }] = (await tell({ ...told, revision: 2, ...quiet(10), ...corrected() })).body.status.corrections
    await drafts.editDraft(TENANT, draft.name, 'ana', (handbook) => {
      ;(handbook.policies['quiet-hours'] as StatementPolicy).text = 'It is quiet for {hours} each night, and at noon.'
      ;(handbook.policies['tool-hours'] as StatementPolicy).text = 'A tool is lent for {days}, once.'
    })
    await drafts.saveVersion(TENANT, draft.name, 'ana', { message: 'More' })
    const { missing } = await stands(told.uid)
    expect(missing).toEqual(expect.arrayContaining(['The draft says something else by now than what was approved with the minutes.']))
    await expect(drafts.adopt(TENANT, draft.name, 'ana')).rejects.toMatchObject({ code: 'needs_not_met' })
  })

  it('put it right where it is, while it is not in force yet', async () => {
    await start(8)
    const told = spec(quiet(9))
    const { draft } = (await tell(told)).body.status
    const right = await tell({ ...told, revision: 2, ...quiet(10), ...corrected() })
    expect(right.body.status).toMatchObject({ state: 'ready', draft: { name: draft.name } })
    expect(right.body.status).not.toHaveProperty('corrections')
    // Not approved after all, it is told again as it was decided.
    expect((await tell({ ...told, revision: 3, ...quiet(10), ...corrected({ ...counted, adopted: false, inFavor: 2, against: 9 }) })).body).toMatchObject({ code: 422, reason: 'NotInForce' })
    expect((await tell({ ...told, revision: 3 })).body.status).toMatchObject({ state: 'ready', draft: { name: draft.name } })
    await tell({ ...told, revision: 4, ...quiet(10), ...corrected() })
    await drafts.adopt(TENANT, draft.name, 'ana')
    expect(await hours()).toMatchObject({ value: 10 })
  })

  it('count nobody’s objection as the vote of everybody who was there, and of nobody else', async () => {
    await start(8)
    const { told } = await adopted(quiet(9))
    for (const [revision, present] of [[2, 1], [3, 0]]) {
      const { corrections } = (await tell({ ...told, revision, ...quiet(10), ...corrected(consented(present)) })).body.status
      expect(corrections).toMatchObject([{ state: 'waiting', vote: { method: 'consent', present, entitled: 20 } }])
      expect(corrections[0].missing[0]).toBe(`Nobody objected, and ${present} of 20 ${present === 1 ? 'was' : 'were'} there. That is not as much as the change itself took.`)
      expect(corrections[0].missing.length).toBeGreaterThan(1)
      await expect(drafts.adopt(TENANT, corrections[0].draft.name, 'ana')).rejects.toMatchObject({ code: 'needs_not_met' })
    }
    expect((await tell({ ...told, revision: 4, ...quiet(10), ...corrected(consented(11)) })).body.status.corrections).toMatchObject([{ state: 'ready', missing: [] }])
    // What nobody else has to approve again rests on it as much.
    const lent = (value: number) => ({ applies: { kind: 'setting', setting: 'tool-hours/days', value } })
    const tools = spec(lent(17))
    const { draft } = (await tell(tools)).body.status
    await drafts.review(TENANT, draft.name, 'tom', { verdict: 'approve', body: null, seen: (await draftNamed(draft.name)).head! })
    await drafts.adopt(TENANT, draft.name, 'ana')
    expect((await tell({ ...tools, revision: 2, ...lent(18), ...corrected(consented(1)) })).body.status.corrections).toMatchObject([{ state: 'waiting' }])
    expect((await tell({ ...tools, revision: 3, ...lent(18), ...corrected(consented(11)) })).body.status.corrections).toMatchObject([{ state: 'ready' }])
  })

  it('are put into force with all of what was approved, and nothing else', async () => {
    await promoted('The pump', thePump('The pump runs from 8 a.m.', 'Children do not run it.'))
    const one = await written('The pump', thePump('The pump runs from 9 a.m.', 'Children run it with a grown-up.'))
    const told = spec({ applies: { kind: 'draft', ...one } })
    expect((await tell(told)).body.status).toMatchObject({ state: 'ready' })
    await drafts.adopt(TENANT, one.name, 'ana')
    const two = await written('The pump, as decided', thePump('The pump runs from 10 a.m.', 'Children run it with two grown-ups.'))
    const right = await tell({ ...told, revision: 2, applies: { kind: 'draft', ...two }, ...corrected() })
    expect(right.body.status.corrections).toMatchObject([{ state: 'ready', missing: [] }])
    // Half of it taken back again.
    await saved(two.name, thePump('The pump runs from 10 a.m.', 'Children run it with a grown-up.'))
    const [half] = (await stands(told.uid)).corrections
    expect(half).toMatchObject({ state: 'waiting', differs: [{ title: 'The pump', decided: expect.stringContaining('two grown-ups'), says: expect.stringContaining('with a grown-up') }] })
    expect(half.missing).toContain('The draft says something else by now than what was approved with the minutes.')
    await expect(drafts.adopt(TENANT, two.name, 'ana')).rejects.toMatchObject({ code: 'needs_not_met' })
    // Whoever works on it can put that back, and nothing else has to be asked again.
    await drafts.putBackDecided(TENANT, two.name, 'ana', told.uid)
    await drafts.sendForReview(TENANT, two.name, 'ana', 'As approved')
    expect((await stands(told.uid)).corrections).toMatchObject([{ state: 'ready', missing: [] }])
    await drafts.adopt(TENANT, two.name, 'ana')
    expect((await inForce()).policies['the-pump']).toMatchObject({ text: 'The pump runs from 10 a.m.', notes: 'Children run it with two grown-ups.' })
  })

  it('leave out what somebody chose, and what the documents say already', async () => {
    await promoted('The pump', thePump('The pump runs from 8 a.m.', 'Children do not run it.'))
    await start(8)
    const both = (runs: string, hours: number) => (handbook: Handbook) => {
      thePump(runs, 'Children do not run it.')(handbook)
      quietFor(hours)(handbook)
    }
    const one = await written('Quiet, and the pump', both('The pump runs from 9 a.m.', 9))
    const told = spec({ applies: { kind: 'draft', ...one } })
    await tell(told)
    await drafts.adopt(TENANT, one.name, 'ana')
    const two = await written('Quiet, and the pump, as decided', both('The pump runs from 10 a.m.', 10))
    await tell({ ...told, revision: 2, applies: { kind: 'draft', ...two }, ...corrected() })
    // Since then the one came to say the same, and the other something else.
    await promoted('Quiet, and the pump', both('The pump runs from 10 a.m.', 12))
    const { conflicts } = await drafts.progressOf(await draftNamed(two.name))
    expect(conflicts).toHaveLength(1)
    await promoted('The pump, once more', (handbook) => void (handbook.policies['the-pump'].notes = 'Children run it with a grown-up.'))
    await drafts.catchUp(TENANT, two.name, 'ana', { [conflicts[0].at]: 'mine' })
    await drafts.sendForReview(TENANT, two.name, 'ana', 'Settled')
    expect((await stands(told.uid)).corrections).toMatchObject([{ state: 'ready', missing: [] }])
    await drafts.adopt(TENANT, two.name, 'ana')
    expect((await inForce()).policies['the-pump'].notes).toBe('Children run it with a grown-up.')
    expect(await hours()).toMatchObject({ value: 10 })
  })

  it('are over where somebody chose all of what is in force', async () => {
    await start(8)
    const { told } = await adopted(quiet(9))
    await start(12)
    const [{ draft }] = (await tell({ ...told, revision: 2, ...quiet(10), ...corrected() })).body.status.corrections
    const { conflicts } = await drafts.progressOf(await draftNamed(draft.name))
    await drafts.catchUp(TENANT, draft.name, 'ben', { [conflicts[0].at]: 'theirs' })
    expect((await draftNamed(draft.name)).state).toBe('closed')
    expect(await drafts.nothingLeft(await draftNamed(draft.name))).toMatchObject({ how: 'kept', settled: { by: 'ben' } })
    expect(await stands(told.uid)).toMatchObject({ state: 'in-force', corrections: [{ state: 'given-up', missing: ['Somebody chose what is in force over all of it, so that stays as it is.'] }] })
    expect(await hours()).toMatchObject({ value: 12 })
    // One that only somebody closed says so, as before.
    await drafts.setState(TENANT, (await tell({ ...told, revision: 3, ...quiet(11), ...corrected() })).body.status.corrections[0].draft.name, 'ana', 'closed')
    expect((await stands(told.uid)).corrections).toMatchObject([{ state: 'given-up', missing: ['The draft was given up.'] }])
  })

  it('are in force where the documents came to say the same by another way', async () => {
    await start(8)
    const { told } = await adopted(quiet(9))
    const [{ draft }] = (await tell({ ...told, revision: 2, ...quiet(10), ...corrected() })).body.status.corrections
    await start(10)
    await drafts.catchUp(TENANT, draft.name, 'ana', {})
    expect((await draftNamed(draft.name)).state).toBe('closed')
    expect((await stands(told.uid)).corrections).toMatchObject([{ state: 'in-force', missing: [] }])
  })

  it('put nothing else right before it is in force, and nothing once they are approved', async () => {
    await start(8)
    await promoted('Lent for a week', lentFor(7))
    const told = spec({ ...quiet(9), heldOn: ago(20), noticedOn: ago(30) })
    expect((await tell(told)).body.status).toMatchObject({ state: 'ready' })
    const other = { applies: { kind: 'setting', setting: 'tool-hours/days', value: 90 } }
    expect((await tell({ ...told, revision: 2, ...other, ...corrected(undefined, ago(12)) })).body).toMatchObject({ code: 422, reason: 'AnotherChange', message: expect.stringContaining('“How long a tool is lent”') })
    // Nor by a draft that says something else as well.
    const more = await written('Quiet, and tools', (handbook) => {
      quietFor(10)(handbook)
      lentFor(90)(handbook)
    })
    expect((await tell({ ...told, revision: 2, applies: { kind: 'draft', ...more }, ...corrected(undefined, ago(12)) })).body).toMatchObject({ reason: 'AnotherChange' })
    await drafts.setState(TENANT, more.name, 'ana', 'closed')
    expect((await tell({ ...told, revision: 2, ...quiet(10), ...corrected(undefined, ago(12)) })).body.status).toMatchObject({ state: 'ready' })
    await approve(told.uid, ago(10))
    // What was decided is what the minutes say from then on, whoever tells what.
    for (const more of [quiet(15), { ...quiet(15), ...corrected(undefined, ago(3)) }, { applies: { kind: 'draft' } }]) {
      expect((await tell({ ...told, revision: 3, ...more })).body).toMatchObject({ code: 422, reason: 'MinutesApproved' })
    }
    // Put right at the very meeting that approved them, it is what they say.
    expect((await tell({ ...told, revision: 3, ...quiet(11), ...corrected(undefined, ago(10)) })).body.status).toMatchObject({ state: 'ready' })
    // What is said of it can still be, and what it was put right by stays.
    const said = await tell({ ...told, revision: 4, ...quiet(11), motion: { ...told.motion, movedBy: 'Ben F.' } })
    expect(said.body).toMatchObject({ kind: 'Decision', spec: { motion: { movedBy: 'Ben F.' }, corrected: { heldOn: ago(10) } }, status: { state: 'ready' } })
  })

  it('leave it to be written after they are approved, where that is what was decided', async () => {
    const told = spec({ applies: { kind: 'draft' }, motion: { text: 'That the ladder have a rule.' } })
    const { draft } = (await tell(told)).body.status
    await approve(told.uid, ago(1))
    const { name, version } = await written('The ladder', (handbook) => {
      handbook.pnp.chapters.push({ id: 'high', title: 'High up', adoptedBy: 'membership', procedures: [], policies: ['ladder-rule'] })
      handbook.policies['ladder-rule'] = { id: 'ladder-rule', title: 'The long ladder', topic: 'spaces', kind: 'statement', text: 'Two people carry it.' }
    })
    expect((await tell({ ...told, revision: 2, applies: { kind: 'draft', name, version } })).body.status).toMatchObject({ state: 'ready', draft: { name } })
    expect((await draftNamed(draft.name)).state).toBe('closed')
  })

  it('are approved once, by the last that was told of it, and on no day to come', async () => {
    await start(8)
    const { told } = await adopted({ ...quiet(9), heldOn: ago(20), noticedOn: ago(30) })
    expect((await approve(told.uid, ago(5), { revision: 2 })).body.status.approved).toEqual({ revision: 2, heldOn: ago(5), meeting: expect.objectContaining({ startedAt: `${ago(5)}T18:30:00.000Z` }), minutes: LATER })
    // Held up on the way, it changes nothing.
    for (const revision of [1, 2]) expect(await approve(told.uid, ago(15), { revision })).toMatchObject({ code: 200, body: { status: { approved: { revision: 2, heldOn: ago(5) } } } })
    expect((await approve(told.uid, ago(6), { revision: 3 })).body.status.approved).toMatchObject({ revision: 3, heldOn: ago(6) })
    // A day of leeway, for the calendar of wherever it was held.
    expect((await approve(told.uid, ago(-3), { revision: 4 })).body).toMatchObject({ code: 422, reason: 'Invalid', message: 'That meeting is still to come.' })
    expect((await approve(told.uid, ago(-1), { revision: 4 })).body.status.approved).toMatchObject({ heldOn: ago(-1) })
    expect((await approve(told.uid, ago(5), { revision: 0 })).body).toMatchObject({ reason: 'Invalid' })
  })

  it('put nothing right once they are approved', async () => {
    await start(8)
    const { told, draft } = await adopted(quiet(9))
    const { minutesBehind } = await import('@fairgarden/procedure/lib/minutes')
    const behind = async (id: string) => (await minutesBehind(TENANT, [id])).get(id)
    const as = ['policies/quiet-hours.json']
    expect(await behind(draft)).toEqual({ heldOn: told.heldOn, minutes: MINUTES, approved: null, as })
    const [{ draft: putting }] = (await tell({ ...told, revision: 2, ...quiet(10), ...corrected(undefined, ago(2)) })).body.status.corrections
    await drafts.adopt(TENANT, putting.name, 'ana')
    const { number } = (await drafts.changeOf({ tenant: TENANT, id: putting.name }))!
    expect(await behind(draft)).toEqual({ heldOn: told.heldOn, minutes: MINUTES, approved: null, since: number, as })
    expect((await approve(told.uid, told.heldOn)).body).toMatchObject({ code: 422, reason: 'Invalid' })
    const done = await approve(told.uid, ago(2))
    expect(done).toMatchObject({ code: 200, body: { status: { approved: { revision: 1, heldOn: ago(2), minutes: LATER }, state: 'in-force' } } })
    expect(await behind(putting.name)).toEqual({ heldOn: told.heldOn, minutes: MINUTES, approved: { revision: 1, heldOn: ago(2), meeting: expect.any(Object), minutes: LATER }, corrected: { heldOn: ago(2), minutes: LATER }, as })
    expect((await tell({ ...told, revision: 3, ...quiet(11), ...corrected() })).body).toMatchObject({ code: 422, reason: 'MinutesApproved' })
    // What nobody told of has no minutes that this knows of.
    expect((await minutesBehind(TENANT, ['nowhere'])).size).toBe(0)
  })
})

/** One line of its own, for as many as there are. */
const pump = (text: string, id = 'pump') => (handbook: Handbook) => {
  handbook.policies[id] = { id, title: `About the ${id}`, topic: 'spaces', kind: 'statement', text }
  const house = handbook.pnp.chapters.find((chapter) => chapter.id === 'house')!
  house.policies = [...new Set([...house.policies, id])]
}
const CHOSEN = 'Somebody chose what is in force over all of it, so that stays as it is.'
/** Every conflict there is, settled to one side. */
const catchUp = async (id: string, side: 'mine' | 'theirs', by = 'ana') => {
  const { conflicts } = await drafts.progressOf(await draftNamed(id))
  await drafts.catchUp(TENANT, id, by, Object.fromEntries(conflicts.map(({ at }) => [at, side])))
  return conflicts
}

describe('a draft with nothing left in it', () => {
  it('has a rule whole from what is in force, or whole as it was, as somebody chose', async () => {
    const planned = (value: number) => ({ applies: { kind: 'setting', setting: 'who-approves-spending/planned', value } })
    // As the policy's own page does it: the number, and that the examples which come out otherwise by it are right.
    const byHand = (from: number, to: number) => (handbook: Handbook) => {
      const policy = handbook.policies['who-approves-spending'] as ChoicePolicy
      policy.cases = JSON.parse(JSON.stringify(policy.cases).replaceAll(`"number":${from}}`, `"number":${to}}`))
      for (const { facts, expect: comes } of policy.examples) if (facts['in-budget'] && Number(facts['expense-cost']) > from && Number(facts['expense-cost']) <= to) comes.outcome = 'executive-committee'
    }
    const rule = async () => (await inForce()).policies['who-approves-spending']
    const told = spec({ ...planned(1100), heldOn: ago(12), noticedOn: ago(20) })
    const { draft } = (await tell(told)).body.status
    await drafts.review(TENANT, draft.name, 'ben', { verdict: 'approve', body: null, seen: (await draftNamed(draft.name)).head! })
    await drafts.adopt(TENANT, draft.name, 'ana')
    const right = (revision: number) => tell({ ...told, revision, ...planned(1200), ...corrected(undefined, ago(5)) })
    const [{ draft: first }] = (await right(2)).body.status.corrections
    await promoted('By hand', byHand(1100, 1800))
    const now = await rule()
    // The limit is what both changed, and the examples that go up to it are only the draft's.
    expect((await catchUp(first.name, 'theirs')).map(({ at }) => at)).toEqual(['policies/who-approves-spending.json/cases/planned/condition'])
    expect((await draftNamed(first.name)).state).toBe('closed')
    expect((await stands(told.uid)).corrections).toMatchObject([{ state: 'given-up', missing: [CHOSEN] }])
    expect(await rule()).toEqual(now)

    const [{ draft: second }] = (await right(3)).body.status.corrections
    const its = (await drafts.draftHandbook(await draftNamed(second.name))).policies['who-approves-spending']
    await catchUp(second.name, 'mine')
    expect((await drafts.draftHandbook(await draftNamed(second.name))).policies['who-approves-spending']).toEqual(its)
    await drafts.sendForReview(TENANT, second.name, 'ana', 'As approved')
    expect((await stands(told.uid)).corrections).toMatchObject([{ state: 'ready', missing: [] }])
    await drafts.adopt(TENANT, second.name, 'ana')
    expect(await rule()).toEqual(its)
  })

  it('is over for what was decided, whoever wrote it, and is theirs to give up', async () => {
    await promoted('Pump', pump('The pump runs from 8.'))
    const one = await written('Pump', pump('The pump runs from 9.'))
    const told = spec({ applies: { kind: 'draft', ...one } })
    await tell(told)
    await promoted('Pump at noon', pump('The pump runs from 12.'))
    await catchUp(one.name, 'theirs', 'ben')
    expect((await draftNamed(one.name)).state).toBe('open')
    const over = { state: 'given-up', missing: [CHOSEN], differs: [{ title: 'About the pump', decided: 'The pump runs from 9.', says: 'The pump runs from 12.' }] }
    expect(await stands(told.uid)).toMatchObject(over)
    expect(await drafts.nothingLeft(await draftNamed(one.name))).toMatchObject({ how: 'kept', settled: { by: 'ben' } })
    await drafts.setState(TENANT, one.name, 'ana', 'closed')
    expect(await stands(told.uid)).toMatchObject(over)
  })

  it('is over for what puts minutes right, whoever wrote it', async () => {
    await promoted('Pump', pump('The pump runs from 8.'))
    const one = await written('Pump', pump('The pump runs from 9.'))
    const told = spec({ applies: { kind: 'draft', ...one } })
    await tell(told)
    await drafts.adopt(TENANT, one.name, 'ana')
    const two = await written('Pump, put right', pump('The pump runs from 10.'))
    await tell({ ...told, revision: 2, applies: { kind: 'draft', ...two }, ...corrected() })
    await promoted('Pump at noon', pump('The pump runs from 12.'))
    await catchUp(two.name, 'theirs')
    expect(await stands(told.uid)).toMatchObject({ state: 'in-force', missing: [CHOSEN], corrections: [{ state: 'given-up', missing: [CHOSEN] }] })
  })

  it('is in force at once where the documents came to say it by another way, and stays that once it is given up', async () => {
    await start(8)
    const one = await written('Nine hours', quietFor(9))
    const told = spec({ applies: { kind: 'draft', ...one } })
    expect((await tell(told)).body.status).toMatchObject({ state: 'ready' })
    await start(9)
    expect(await stands(told.uid)).toMatchObject({ state: 'in-force', missing: [] })
    expect(await drafts.nothingLeft(await draftNamed(one.name))).toEqual({ how: 'said', documents: await inForce() })
    await drafts.setState(TENANT, one.name, 'ana', 'closed')
    // Whatever they come to say after that.
    await start(12)
    expect(await stands(told.uid)).toMatchObject({ state: 'in-force', missing: [] })
    expect(await drafts.nothingLeft(await draftNamed(one.name))).toMatchObject({ how: 'said', settled: { by: 'ana' } })
  })

  it('is not one that somebody changed back, or goes on writing, or gave up with something in it', async () => {
    await start(8)
    const { name } = await written('Nine hours', quietFor(9))
    await saved(name, quietFor(8))
    await promoted('Pump', pump('The pump is blue.'))
    expect(await drafts.nothingLeft(await draftNamed(name))).toBeUndefined()
    const other = await written('Ten hours', quietFor(10))
    await start(12)
    await catchUp(other.name, 'theirs')
    expect(await drafts.nothingLeft(await draftNamed(other.name))).toMatchObject({ how: 'kept' })
    await drafts.editDraft(TENANT, other.name, 'ana', quietFor(11))
    expect(await drafts.nothingLeft(await draftNamed(other.name))).toBeUndefined()
    await drafts.setState(TENANT, other.name, 'ana', 'closed')
    expect(await drafts.nothingLeft(await draftNamed(other.name))).toBeUndefined()
  })

  it('has more besides where it does, and says that as its page does', async () => {
    await start(8)
    await promoted('Lent for a week', lentFor(7))
    const told = spec(quiet(9))
    const { draft } = (await tell(told)).body.status
    await saved(draft.name, lentFor(10))
    // What they decided is theirs, and adopted: nobody votes on it again for what the Tool Committee has to approve.
    const MORE = 'This draft has all of what was decided, and changes more besides.'
    const ASKED = 'Somebody on the Tool Committee still has to approve it.'
    expect(await stands(told.uid)).toMatchObject({ state: 'waiting', missing: [MORE, ASKED] })
    expect((await drafts.progressOf(await draftNamed(draft.name))).needs).toMatchObject([{ kind: 'approvals', from: 'tool-committee', met: false }, { kind: 'members', met: true, vote: { inFavor: 9 } }])
    // Something else that is theirs to adopt, and that they have not decided, takes their vote.
    await saved(draft.name, (handbook) => void (handbook.pnp.chapters.find(({ id }) => id === 'house')!.title = 'In the house'))
    expect(await stands(told.uid)).toMatchObject({ state: 'waiting', missing: [MORE, ASKED, 'It takes a vote of everybody who votes, at a meeting.'] })
    await saved(draft.name, (handbook) => void (handbook.pnp.chapters.find(({ id }) => id === 'house')!.title = 'House rules'))
    await drafts.sendForReview(TENANT, draft.name, 'ana', 'As it was')
    await drafts.review(TENANT, draft.name, 'tom', { verdict: 'approve', body: null, seen: (await draftNamed(draft.name)).head! })
    expect(await stands(told.uid)).toMatchObject({ state: 'ready', missing: [] })
    await drafts.adopt(TENANT, draft.name, 'ana')
    expect(await stands(told.uid)).toMatchObject({ state: 'in-force', missing: [] })
  })

  it('keeps what they decided where the same is told again, whatever it has caught up with since', async () => {
    await promoted('Two', (handbook) => {
      pump('The pump runs from 8.')(handbook)
      pump('The shed is open.', 'shed')(handbook)
    })
    const one = await written('Pump', pump('The pump runs from 9.'))
    const told = spec({ applies: { kind: 'draft', ...one } })
    await tell(told)
    const kept = (await meeting.findDecision(TENANT, told.uid))!.commit
    expect(kept).toEqual(expect.any(String))
    await saved(one.name, pump('The pump runs from 10.'))
    await promoted('Shed', pump('The shed is blue.', 'shed'))
    await catchUp(one.name, 'mine')
    const again = (await tell({ ...told, revision: 2, minutes: LATER })).body.status
    expect(again).toMatchObject({ state: 'waiting', differs: [{ decided: 'The pump runs from 9.', says: 'The pump runs from 10.' }] })
    expect((await meeting.findDecision(TENANT, told.uid))!.commit).toBe(kept)
    await drafts.putBackDecided(TENANT, one.name, 'ana', told.uid)
    expect((await drafts.draftHandbook(await draftNamed(one.name))).policies.pump).toMatchObject({ text: 'The pump runs from 9.' })
    // The same of what puts it right once it is in force.
    await drafts.sendForReview(TENANT, one.name, 'ana', 'As decided')
    await tell({ ...told, revision: 3 })
    await drafts.adopt(TENANT, one.name, 'ana')
    const two = await written('Pump, put right', pump('The pump runs from 11.'))
    const right = { ...told, applies: { kind: 'draft', ...two }, ...corrected() }
    await tell({ ...right, revision: 4 })
    const { commit } = (await meeting.findDecision(TENANT, told.uid))!
    await promoted('Shed', pump('The shed is green.', 'shed'))
    await saved(two.name, pump('The pump runs from 7.'))
    await catchUp(two.name, 'mine')
    await tell({ ...right, revision: 5 })
    expect((await meeting.findDecision(TENANT, told.uid))!.commit).toBe(commit)
  })
})

describe('a decision that begins on a later day', () => {
  const MARCH = '2099-03-01'
  const APRIL = '2099-04-01'
  const from = (effectiveOn: string) => ({ effectiveOn })
  const WAITS = 'It takes effect on March 1, 2099.'

  it('is in its draft, and is waited for before an officer can put it into force', async () => {
    await start(8)
    const told = spec({ ...quiet(9), ...from(MARCH) })
    const { status, spec: kept } = (await tell(told)).body
    expect(kept.effectiveOn).toBe(MARCH)
    expect(status).toMatchObject({ state: 'waiting', missing: [WAITS], effectiveOn: MARCH, draft: { state: 'review' } })
    const { name, version } = status.draft
    expect((await draftNamed(name)).effectiveOn).toBe(MARCH)
    await expect(drafts.adopt(TENANT, name, 'ana')).rejects.toMatchObject({ code: 'needs_not_met' })
    // The vote is written down on it all the same: they decided the day with it.
    expect(await voteOn(name)).toMatchObject({ heldOn: told.heldOn })
    vi.useFakeTimers({ now: new Date('2099-03-01T12:00:00Z'), toFake: ['Date'] })
    try {
      expect((await drafts.progressOf(await draftNamed(name))).ready).toBe(true)
    } finally {
      vi.useRealTimers()
    }
    // It is part of what the change is, for whoever votes on it.
    expect((await ask(`amendments/${name}`)).body.status).toMatchObject({ version, effectiveOn: MARCH })
    expect((await ask(`amendments/${name}/change`)).body.status).toMatchObject({ version, effectiveOn: MARCH })
    const without = spec(quiet(9))
    const other = (await tell(without)).body.status
    expect(other).toMatchObject({ state: 'ready', missing: [] })
    expect(other).not.toHaveProperty('effectiveOn')
    expect(other.draft.version).not.toBe(version)
  })

  it('is at once, where the day is past', async () => {
    await start(8)
    expect((await tell(spec({ ...quiet(9), ...from('2020-03-01') }))).body.status).toMatchObject({ state: 'ready', missing: [], effectiveOn: '2020-03-01' })
  })

  it('is asked about with the day, before the meeting', async () => {
    await start(8)
    expect((await askedOf(spec({ ...quiet(9), ...from(MARCH) }))).body.status).toMatchObject({ effectiveOn: MARCH, texts: [{ title: 'Quiet hours' }] })
    expect((await askedOf(spec(quiet(9)))).body.status).not.toHaveProperty('effectiveOn')
    expect((await askedOf(spec({ applies: { kind: 'words' } as any, ...from(MARCH) }))).body).toMatchObject({ code: 422, reason: 'Invalid', message: expect.stringContaining('Only what changes the documents takes effect on a day.') })
    expect((await askedOf(spec({ ...quiet(9), ...from('in March') }))).body).toMatchObject({ code: 422, reason: 'Invalid' })
  })

  it('has the day of the draft that somebody wrote, and no other', async () => {
    await start(8)
    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'Nine hours', effectiveOn: MARCH })
    await drafts.editDraft(TENANT, id, 'ana', quietFor(9))
    await drafts.sendForReview(TENANT, id, 'ana', 'Nine hours')
    const { version, effectiveOn } = (await ask(`amendments/${id}`)).body.status
    expect(effectiveOn).toBe(MARCH)
    expect((await ask('amendments')).body.items.find((item: any) => item.metadata.name === id).status).toMatchObject({ version, effectiveOn: MARCH })
    const applies = { kind: 'draft', name: id, version }
    for (const sent of [{ applies, ...from(APRIL) }, { applies: { kind: 'draft', name: id }, ...from(APRIL) }]) {
      expect((await tell(spec(sent))).body).toMatchObject({ code: 422, reason: 'Invalid', message: expect.stringContaining(WAITS) })
      expect((await askedOf(spec(sent as any))).body).toMatchObject({ code: 422, reason: 'Invalid' })
    }
    expect((await askedOf(spec({ applies } as any))).body.status).toMatchObject({ version, effectiveOn: MARCH })
    const told = spec({ applies })
    const { body } = await tell(told)
    expect(body).toMatchObject({ spec: { effectiveOn: MARCH }, status: { state: 'waiting', missing: [WAITS], effectiveOn: MARCH } })
    expect((await tell({ ...told, revision: 2, ...from(MARCH) })).body.status).toMatchObject({ state: 'waiting', missing: [WAITS] })
    // It is in front of everybody with that day. Taken back, and given another, it is not what they voted on.
    await drafts.setState(TENANT, id, 'ana', 'open')
    await drafts.describeDraft(TENANT, id, 'ana', { title: 'Nine hours', summary: null, groups: [], effectiveOn: null })
    await drafts.sendForReview(TENANT, id, 'ana', 'At once')
    await meeting.tellVotesOn(TENANT, id)
    expect(await voteOn(id)).toBeUndefined()
    const other = await stands(told.uid)
    expect(other).toMatchObject({ state: 'waiting', differs: [{ title: 'When it takes effect', decided: WAITS, says: 'It takes effect as soon as it is adopted.' }] })
    expect(other.missing[0]).toBe('The draft says something else than what was decided.')
    // Whoever works on it puts it back like anything else that was decided, and sends it again.
    await drafts.putBackDecided(TENANT, id, 'ana', told.uid)
    expect(await draftNamed(id)).toMatchObject({ effectiveOn: MARCH, state: 'open' })
    await drafts.sendForReview(TENANT, id, 'ana', 'As decided')
    await meeting.tellVotesOn(TENANT, id)
    expect(await stands(told.uid)).toMatchObject({ state: 'waiting', missing: [WAITS] })
    expect(await voteOn(id)).toMatchObject({ heldOn: told.heldOn })
    await drafts.setState(TENANT, id, 'ana', 'closed')
  })

  it('has its day put right in the draft there is, and voted on as it is then', async () => {
    await start(8)
    const told = spec({ ...quiet(9), ...from(MARCH) })
    const { draft } = (await tell(told)).body.status
    // Meetings had it wrong; and after that, the minutes.
    expect((await tell({ ...told, revision: 2, ...from(APRIL) })).body.status).toMatchObject({ state: 'waiting', missing: ['It takes effect on April 1, 2099.'], effectiveOn: APRIL, draft: { name: draft.name, state: 'review' } })
    const { effectiveOn: _day, ...atOnce } = { ...from(MARCH), ...told }
    const right = await tell({ ...atOnce, revision: 3, ...corrected() })
    expect(right.body.status).toMatchObject({ state: 'ready', missing: [], draft: { name: draft.name, state: 'review' } })
    expect(right.body.status).not.toHaveProperty('effectiveOn')
    expect((await draftNamed(draft.name)).effectiveOn).toBeNull()
    expect(await voteOn(draft.name)).toMatchObject({ heldOn: told.heldOn })
  })

  it('changes nothing in the documents where only its day is put right after that, and the history says it', async () => {
    await start(8)
    const { told, draft } = await adopted({ ...quiet(9), heldOn: ago(12), noticedOn: ago(20) })
    const { number, at } = (await drafts.changeOf({ tenant: TENANT, id: draft }))!
    // Nothing but the minutes put that right, once it is in force.
    expect((await tell({ ...told, revision: 2, ...from(APRIL) })).body).toMatchObject({ code: 422, reason: 'Finished' })
    const right = await tell({ ...told, revision: 2, ...from(APRIL), ...corrected(undefined, ago(5)) })
    expect(right.body.status).toMatchObject({ state: 'in-force', since: at.toISOString(), missing: [], effectiveOn: APRIL, draft: { name: draft }, corrections: [{ state: 'in-force', missing: [], effectiveOn: APRIL }] })
    expect((await drafts.inForce(TENANT)).adoption!.number).toBe(number)
    const { minutesBehind } = await import('@fairgarden/procedure/lib/minutes')
    expect((await minutesBehind(TENANT, [draft])).get(draft)).toMatchObject({ day: { on: APRIL, heldOn: ago(5) } })
    // With another value it is a change of its own, from the day that it has.
    const more = await tell({ ...told, revision: 3, ...quiet(10), ...from(APRIL), ...corrected(undefined, ago(4)) })
    expect(more.body.status.corrections.at(-1)).toMatchObject({ state: 'waiting', missing: expect.arrayContaining(['It takes effect on April 1, 2099.']), effectiveOn: APRIL })
  })

  it('is something else than what they decided, where it was put into force before that day', async () => {
    await promoted('Lent for a week', lentFor(7))
    const told = spec({ body: 'committee:tool-committee', noticedOn: undefined, vote: { method: 'consent', adopted: true, present: 4, entitled: 5 }, applies: { kind: 'setting', setting: 'tool-hours/days', value: 14 }, ...from(MARCH) })
    const { draft } = (await tell(told)).body.status
    await drafts.setState(TENANT, draft.name, 'ana', 'open')
    await drafts.describeDraft(TENANT, draft.name, 'ana', { title: 'Lent for longer', summary: null, groups: [], effectiveOn: null })
    await drafts.sendForReview(TENANT, draft.name, 'ana', 'At once')
    await drafts.review(TENANT, draft.name, 'tom', { verdict: 'approve', body: null, seen: (await draftNamed(draft.name)).head! })
    await drafts.adopt(TENANT, draft.name, 'ana')
    expect(await stands(told.uid)).toMatchObject({ state: 'something-else', differs: [{ title: 'When it takes effect', decided: WAITS }] })
  })

  it('is said of one that somebody has to write, and is theirs to say where nobody did', async () => {
    const told = spec({ applies: { kind: 'draft' }, motion: { text: 'That the ladder have a rule from March.' }, ...from(MARCH) })
    const { draft } = (await tell(told)).body.status
    expect(await draftNamed(draft.name)).toMatchObject({ effectiveOn: MARCH })
    const open = (await tell(spec({ applies: { kind: 'draft' }, motion: { text: 'That the ladder have a rule.' } }))).body
    await drafts.describeDraft(TENANT, open.status.draft.name, 'ana', { title: 'The ladder', summary: null, groups: [], effectiveOn: APRIL })
    await saved(open.status.draft.name, pump('Two people carry it.', 'ladder'))
    const now = await stands(open.metadata.name)
    expect(now).toMatchObject({ state: 'waiting', effectiveOn: APRIL })
    expect(now).not.toHaveProperty('differs')
  })
})

describe('a change to be read as a whole', () => {
  it('has every text it touches, and each rule in words, in cases it answers itself, and as Rego', async () => {
    const told = spec({ applies: { kind: 'setting', setting: 'who-approves-spending/small', value: 400 }, motion: { text: 'That the treasurer approve up to $400.' } })
    const { status } = (await tell(told)).body
    const { code, body } = await ask(`decisions/${told.uid}/change`)
    expect(code).toBe(200)
    expect(body).toMatchObject({ kind: 'DecisionChange', metadata: { name: told.uid }, status: { state: 'ready', texts: [{ kind: 'policy', name: 'who-approves-spending', reference: expect.stringMatching(/^Policy \d+\.1$/), change: 'changed' }] } })
    const [rule] = body.status.rules
    expect(body.status.rules).toHaveLength(1)
    expect([rule.before.words, rule.after.words]).toEqual([expect.stringContaining('at most $250'), expect.stringContaining('at most $400')])
    expect([rule.before.rego, rule.after.rego]).toEqual([expect.stringContaining('250'), expect.stringContaining('400')])
    expect(rule.examples).toContainEqual({ situation: 'The cost of the expense is $400 and the expense is in this year\'s budget.', from: 'documents', before: 'The executive committee.', after: 'The treasurer.' })
    // The draft that carries it out says the same of itself.
    const amendment = (await ask(`amendments/${status.draft.name}/change`)).body
    expect(amendment).toEqual({ apiVersion: body.apiVersion, kind: 'AmendmentChange', metadata: { name: status.draft.name }, status: { version: status.draft.version, texts: body.status.texts, rules: body.status.rules } })
    expect((await ask(`amendments/${status.draft.name}`)).body.status).toMatchObject({ bylaws: false, wordForWord: false })
  })
})

describe('what is said of the API', () => {
  it('has each of these, with everything that each answers', async () => {
    const { openApiFor } = await import('@fairgarden/procedure/lib/openapi')
    const { paths, components } = openApiFor({ url: SITE, issuer: `${SITE}/id` })
    expect(Object.keys(paths).filter((path) => /settings|decisions/.test(path))).toEqual(['/api/v1alpha1/settings', '/api/v1alpha1/decisions', '/api/v1alpha1/decisions/{uid}', '/api/v1alpha1/decisions/{uid}/change', '/api/v1alpha1/decisions/{uid}/approval'])
    const { schema } = paths['/api/v1alpha1/decisions'].post.requestBody.content['application/json'] as { schema: any }
    // Without a vote it is only asked what it would change.
    expect(schema.properties.spec.required).toEqual(['body', 'motion', 'applies'])
    expect(schema.properties.spec.properties.applies.oneOf.map((one: any) => one.properties.kind.const)).toEqual(['setting', 'purchase', 'project', 'event', 'words', 'draft'])
    const known = Object.keys(schema.properties.status.properties)
    const unknown = (has: object, properties: object) => Object.keys(has).filter((key) => !(key in properties))
    const { told } = await adopted(quiet(6))
    await approve(told.uid, today())
    for (const more of [quiet(3), { vote: undefined }, { vote: undefined, applies: { kind: 'words' } }, { ...told, revision: 2, ...quiet(5), ...corrected() }, { ...quiet(4), effectiveOn: '2099-03-01' }]) {
      const { status } = (await tell(spec(more))).body
      expect(Object.keys(status).filter((key) => !known.includes(key))).toEqual([])
      const { draft, corrections } = schema.properties.status.properties
      expect(unknown(status.draft ?? {}, draft.properties)).toEqual([])
      for (const one of status.corrections ?? []) expect([unknown(one, corrections.items.properties), unknown(one.draft ?? {}, draft.properties)]).toEqual([[], []])
    }
    const answered = (path: string, method: 'get' | 'post') => ((paths as any)[path][method].responses[200].content['application/json'].schema as any).properties.status.properties
    const whole = (await ask(`decisions/${told.uid}/change`)).body.status
    const described = answered('/api/v1alpha1/decisions/{uid}/change', 'get')
    expect([unknown(whole, described), unknown(whole.corrections[0], described.corrections.items.properties)]).toEqual([[], []])
    expect(unknown((await ask(`amendments/${(await stands(told.uid)).draft.name}/change`)).body.status, answered('/api/v1alpha1/amendments/{name}/change', 'get'))).toEqual([])
    // The day it takes effect is said wherever a draft that has one is.
    const later = (await tell(spec({ ...quiet(8), effectiveOn: '2099-03-01' }))).body
    const amendment = (components.schemas.Amendment as any).properties.status.properties
    const listed = (await ask('amendments')).body.items.find(({ metadata }: any) => metadata.name === later.status.draft.name)
    const [one, itsChange, theDecisions] = await Promise.all([`amendments/${later.status.draft.name}`, `amendments/${later.status.draft.name}/change`, `decisions/${later.metadata.name}/change`].map(async (path) => (await ask(path)).body.status))
    for (const [has, properties] of [[later.status, schema.properties.status.properties], [listed.status, amendment], [one, amendment], [itsChange, answered('/api/v1alpha1/amendments/{name}/change', 'get')], [theDecisions, described]]) {
      expect(has.effectiveOn).toBe('2099-03-01')
      expect(unknown(has, properties)).toEqual([])
    }
    const setting = (components.schemas.Setting as any).properties.status.properties
    for (const { status } of (await ask('settings')).body.items) expect(Object.keys(status).filter((key) => !(key in setting))).toEqual([])
    const { GET } = await import('@fairgarden/procedure/app/api/[tenant]/v1alpha1/route')
    const { resources } = await GET().json()
    expect(resources.filter(({ name }: { name: string }) => /settings|decisions/.test(name)).map(({ name, verbs }: { name: string; verbs: string[] }) => [name, verbs])).toEqual([['settings', ['list']], ['decisions', ['get', 'create']], ['decisions/change', ['get']], ['decisions/approval', ['create']]])
  })
})
