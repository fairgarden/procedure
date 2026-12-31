import { createHash } from 'node:crypto'
import { createLocalJWKSet, jwtVerify } from 'jose'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import type { Need } from '@fairgarden/procedure/lib/handbook/approval'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Site } from '@fairgarden/procedure/lib/site'
import { answering } from './helpers/answering'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** Every member is told of a change that they vote on by the members service, and the days it takes count from when they were. */

const TENANT = 'oak.example'
const MEMBERS = `https://${TENANT}/members`
const MINUTE = 60_000
const TWO_WEEKS = 14 * 24 * 60 * MINUTE

const load = async () => ({
  ...(await import('@fairgarden/procedure/lib/afterwards')),
  ...(await import('@fairgarden/procedure/lib/client-keys')),
  ...(await import('@fairgarden/procedure/lib/documents')),
  ...(await import('@fairgarden/procedure/lib/drafts')),
  ...(await import('@fairgarden/procedure/lib/forms/outline')),
  ...(await import('@fairgarden/procedure/lib/notices')),
  ...(await import('@fairgarden/procedure/lib/people')),
  ...(await import('@fairgarden/procedure/lib/site')),
})
let app: Awaited<ReturnType<typeof load>>

describe('a notice to every member', () => {
  const database = useDatabase()
  let site: Site
  /** What the members service was asked, and what it answers. */
  const asked: { url: string; authorization: string; body: string; spec: Record<string, any> }[] = []
  const sentAt = () => new Date(Date.UTC(2026, 11, 1, 12, asked.length)).toISOString()
  let answers: () => Response | Promise<Response>
  const sent = () => Response.json({ status: { phase: 'Sent', recipients: 12, unreached: 0, sentAt: sentAt() } })
  const going = () => Response.json({ status: { phase: 'Sending', recipients: 12, waiting: 5 } }, { status: 202 })
  const failed = () => Response.json({ status: { phase: 'Failed', recipients: 12, unreached: 12 } })

  beforeAll(async () => {
    for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL', 'VERCEL_ENV', 'FG_TENANT', 'FG_PROCEDURE_URL', 'FG_PROCEDURE_DELIVERY_URL']) vi.stubEnv(name, '')
    vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(26000 + (process.pid % 1000)))
    vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
    vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://{tenant}/members')
    const really = fetch
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const { href, hostname, pathname } = new URL(input instanceof Request ? input.url : input)
      if (hostname === '127.0.0.1' || hostname === 'localhost') return really(input, init)
      if (pathname.includes('/brands/')) return Response.json({ spec: { displayName: 'Oak Street Garden', logo: null } })
      if (href !== `${MEMBERS}/api/v1alpha1/notices`) throw new TypeError('fetch failed')
      const body = String(init!.body)
      asked.push({ url: href, authorization: new Headers(init!.headers).get('authorization')!, body, spec: JSON.parse(body).spec })
      return answers()
    })
    app = await load()
    site = app.resolveSite(`host~${TENANT}`, new Headers({ host: TENANT, 'x-forwarded-proto': 'https' }))!
    for (const [sub, roles] of [['ana', ['officers']], ['sam', ['officers']], ['lee', []]] as const) await app.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles: [...roles] })
    const first = await app.createDraft(TENANT, 'ana', { title: 'How we work' })
    await app.editDraft(TENANT, first.id, 'ana', (handbook) => {
      writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Oak Street Garden, Inc.', purpose: 'To look after a garden', 'change-at-meeting': 'within' }))
      handbook.organization.timeZone = 'America/New_York'
      handbook.bylaws.changes = { noticeDays: 14, votes: { numerator: 2, denominator: 3, atLeast: true } }
    })
    await app.promote(TENANT, first.id, 'ana')
  }, 60_000)
  afterAll(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
  beforeEach(async () => {
    asked.length = 0
    answers = sent
    await database.pool.query('delete from procedure_notices')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => void vi.restoreAllMocks())

  const now = async (id: string) => (await app.findDraft(TENANT, id))!
  const writes = (id: string, text: string) =>
    app.editDraft(TENANT, id, 'ana', (handbook: Handbook) => {
      const there = handbook.bylaws.articles.find(({ id: one }) => one === 'dues-each-year')
      if (there) there.sections[0].text = text
      else handbook.bylaws.articles.push({ id: 'dues-each-year', title: 'Dues each year', sections: [{ id: 'how-much', title: 'How much', text }] })
    })
  const saves = async (id: string, text: string) => {
    await writes(id, text)
    return (await app.saveVersion(TENANT, id, 'ana', { message: text })).id
  }
  const amends = async (title: string, text: string) => {
    const { id } = await app.createDraft(TENANT, 'ana', { title, summary: 'So we can buy a shed.' })
    await saves(id, text)
    await app.askForReview(TENANT, id, 'ana')
    return id
  }
  const waiting = async () => (await database.pool.query('select draft, commit, attempts, extract(epoch from next_at - now())::float8 as wait from procedure_notices')).rows as { draft: string; commit: string; attempts: number; wait: number }[]
  const letters = (count: number) => Response.json({ status: { phase: 'Sending', recipients: 9, waiting: count, letters: count } }, { status: 202 })
  const passes = (minutes: number) => database.pool.query("update procedure_notices set next_at = next_at - $1 * interval '1 minute', tried_at = tried_at - $1 * interval '1 minute'", [minutes])
  const need = async (id: string, kind: string) => (await app.progressOf(await now(id))).needs.find((one) => one.kind === kind)

  it('is asked of the members service, which knows who they are, and signed for it alone', async () => {
    const id = await amends('A shed / tools', 'Dues are $30 a year.')
    expect(await need(id, 'notice')).toMatchObject({ days: 14, onItsWay: true, until: null, met: false })
    await app.sendNotices(site)
    expect(asked).toHaveLength(1)
    const [{ authorization, body, spec }] = asked
    const { payload } = await jwtVerify(authorization.replace('Bearer ', ''), createLocalJWKSet({ keys: await app.publishedKeys(TENANT) } as never), { issuer: `https://${TENANT}`, audience: MEMBERS, typ: 'fg-notice+jwt', maxTokenAge: '2m', requiredClaims: ['jti', 'exp', 'digest'] })
    expect(payload.digest).toBe(createHash('sha256').update(body).digest('base64url'))
    // Nothing in a name that things are together by can be a part of an address.
    expect(spec).toMatchObject({ mailbox: 'documents', campaign: 'A shed tools', tags: ['Notice'], idempotencyKey: `${id}-${(await now(id)).head}` })
    expect(spec.idempotencyKey.length).toBeLessThanOrEqual(150)
    const { subject, html, text } = spec.versions.en
    expect(subject).toBe('To be voted on: A shed / tools')
    for (const words of [html, text]) {
      expect(words).toContain('Oak Street Garden, Inc.')
      expect(words).toContain('So we can buy a shed.')
      expect(words).toContain('Dues each year')
      expect(words).toMatch(/14 days/)
    }
    expect(html).toContain(`href="https://${TENANT}/drafts/${id}"`)
    expect(html.length).toBeLessThan(96_000)
    // From when they were told, and not from when it was put in review.
    const { announcedAt, head } = await now(id)
    expect(announcedAt).toEqual(new Date('2026-12-01T12:01:00.000Z'))
    expect((await need(id, 'notice')) as { until: Date }).toMatchObject({ onItsWay: false, until: new Date(announcedAt!.getTime() + TWO_WEEKS) })
    expect(await waiting()).toEqual([])
    // And nobody is told of the same twice.
    await app.setState(TENANT, id, 'ana', 'open')
    await app.askForReview(TENANT, id, 'ana')
    expect([(await now(id)).head, await waiting()]).toEqual([head, []])
  })

  it('is of the last of several changes to what is in review, once nobody has made another for a while', async () => {
    const id = await amends('Dues', 'Dues are $40 a year.')
    // Nobody has been told yet, so there is nothing to wait for between the two.
    const first = await saves(id, 'Dues are $41 a year.')
    expect(await waiting()).toMatchObject([{ commit: first }])
    await app.sendNotices(site)
    expect(asked).toHaveLength(1)
    const { announcedAt: told } = await now(id)
    expect(asked[0].spec.versions.en.text).not.toContain('since you were last told')

    await saves(id, 'Dues are $42 a year.')
    const last = await saves(id, 'Dues are $43 a year.')
    const [{ commit, wait }] = await waiting()
    expect([commit, wait > 25 * 60, wait <= 30 * 60]).toEqual([last, true, true])
    // Until then, what they know of is what they were told.
    expect(await now(id)).toMatchObject({ announcedCommit: last, priorCommit: first, priorAt: told })
    await app.sendNotices(site)
    expect(asked).toHaveLength(1)
    await passes(31)
    await app.sendNotices(site)
    expect(asked).toHaveLength(2)
    expect(await now(id)).toMatchObject({ announcedCommit: last, announcedAt: new Date('2026-12-01T12:02:00.000Z'), priorCommit: first })
  })

  it('is not sent where an officer says that a change stays within what they were told', async () => {
    const id = await amends('Within', 'Dues are $50 a year.')
    await app.sendNotices(site)
    const { announcedAt: told } = await now(id)
    const next = await saves(id, 'Dues are $45 a year.')
    await app.ruleWithinNotice(TENANT, id, 'sam', next)
    expect(await waiting()).toEqual([])
    expect(await now(id)).toMatchObject({ announcedCommit: next, announcedAt: told, scopeBy: 'sam' })
  })

  it('is let go of as the draft is taken back, and what they know of it is what they did', async () => {
    const id = await amends('Taken back', 'Dues are $60 a year.')
    await app.setState(TENANT, id, 'ana', 'open')
    expect(await waiting()).toEqual([])
    expect(await now(id)).toMatchObject({ announcedCommit: null, announcedAt: null })
    await app.askForReview(TENANT, id, 'ana')
    await app.sendNotices(site)
    expect(asked).toHaveLength(1)
  })

  // 404 and 405 are what a service says that is just being replaced, too.
  it.each([404, 405, 401, 503])('is tried until it goes, by the same name, and an officer can say after a while that they were told in another way (%i)', async (status) => {
    const id = await amends(`Down ${status}`, `Dues are $${status} a year.`)
    answers = () => new Response(null, { status })
    // Once more right away, in case it was only a moment.
    await app.sendNotices(site)
    expect([asked.length, new Set(asked.map(({ spec }) => spec.idempotencyKey)).size]).toEqual([2, 1])
    const [{ attempts, wait }] = await waiting()
    expect(attempts).toBe(2)
    expect(wait).toBeGreaterThan(20)
    expect(await need(id, 'notice')).toMatchObject({ onItsWay: true, met: false })
    const { head } = await now(id)
    // Not by anybody, and not before it is late.
    await expect(app.toldOtherwise(TENANT, id, 'lee', head!)).rejects.toMatchObject({ code: 'not_allowed' })
    await expect(app.toldOtherwise(TENANT, id, 'sam', head!)).rejects.toMatchObject({ code: 'not_allowed' })
    // It may have gone since: only once it was asked again is it known to be late.
    await passes(61)
    await expect(app.toldOtherwise(TENANT, id, 'sam', head!)).rejects.toMatchObject({ code: 'not_allowed' })
    await app.sendNotices(site)
    await expect(app.toldOtherwise(TENANT, id, 'sam', 'another')).rejects.toMatchObject({ code: 'changed_meanwhile' })
    await app.toldOtherwise(TENANT, id, 'sam', head!)
    expect(await waiting()).toEqual([])
    const draft = await now(id)
    expect(draft.toldBy).toBe('sam')
    expect(Math.abs(draft.announcedAt!.getTime() - Date.now())).toBeLessThan(10_000)
    expect(await need(id, 'notice')).toMatchObject({ onItsWay: false, met: false })
    // Of another version nobody has said so.
    await saves(id, `Dues are $${status + 1} a year.`)
    expect((await now(id)).toldBy).toBeNull()
  })

  it('counts from the day an officer says that they were told, by the calendar there', async () => {
    const id = await amends('On another day', 'Dues are $504 a year.')
    answers = going
    await database.pool.query('update procedure_notices set attempts = 5')
    await app.sendNotices(site)
    await passes(61)
    await app.sendNotices(site)
    const { head } = await now(id)
    // Saved in the evening of the 3rd in New York, which is the 4th by the clock of a server.
    await database.pool.query("update procedure_commits set created_at = '2026-12-04T02:00:00Z' where id = $1", [head])
    const { dayAfter, dayOf } = await import('@fairgarden/procedure/lib/handbook/dates')
    const today = dayOf({ timeZone: 'America/New_York' }, new Date())
    for (const day of ['2026-12-02', dayAfter(today)]) await expect(app.toldOtherwise(TENANT, id, 'sam', head!, day)).rejects.toMatchObject({ code: 'told_when' })
    expect((await waiting()).length).toBe(1)
    await app.toldOtherwise(TENANT, id, 'sam', head!, '2026-12-05')
    expect(await now(id)).toMatchObject({ toldBy: 'sam', announcedAt: new Date('2026-12-05T05:00:00.000Z') })
    expect((await app.progressOf(await now(id))).held).toMatchObject({ noticedOn: '2026-12-05', voteFrom: '2026-12-19' })
  })

  it('waits for the letters of those who have theirs on paper, says so, and counts from the day the last was mailed', async () => {
    const id = await amends('On paper', 'Dues are $505 a year.')
    answers = () => letters(2)
    await database.pool.query('update procedure_notices set attempts = 5')
    await app.sendNotices(site)
    expect(asked[0].spec).toMatchObject({ about: id })
    const notice = (await need(id, 'notice')) as Extract<Need, { kind: 'notice' }>
    expect(notice).toMatchObject({ onItsWay: true, letters: 2, until: null, met: false })
    const { missingOf } = await import('@fairgarden/procedure/lib/amendments')
    expect(missingOf(notice, await app.progressOf(await now(id)))).toEqual(['The letters to 2 members who get notice on paper have yet to be mailed, by whoever looks after deliveries. Everyone who votes has to have it in front of them for 14 days from then.'])
    // The emails went on the 1st. The 3rd begins in New York as it does there.
    answers = () => Response.json({ status: { phase: 'Sent', recipients: 9, unreached: 1, sentAt: '2026-12-01T12:00:00.000Z', mailedOn: '2026-12-03' } })
    await passes(10)
    await app.sendNotices(site)
    expect(await now(id)).toMatchObject({ announcedAt: new Date('2026-12-03T05:00:00.000Z'), unreached: 1 })
    expect((await app.progressOf(await now(id))).held).toMatchObject({ noticedOn: '2026-12-03', voteFrom: '2026-12-17' })
    // Mailed on the day of the emails or before, it is as of those.
    const same = await amends('On the same day', 'Dues are $506 a year.')
    answers = () => Response.json({ status: { phase: 'Sent', recipients: 9, unreached: 0, sentAt: '2026-12-03T15:00:00.000Z', mailedOn: '2026-12-03' } })
    await app.sendNotices(site)
    expect(await now(same)).toMatchObject({ announcedAt: new Date('2026-12-03T15:00:00.000Z') })
  })

  it('is told by people where nothing can send one, from when it was put in review', async () => {
    const id = await amends('By people', 'Dues are $501 a year.')
    answers = () => new Response(null, { status: 501 })
    await app.sendNotices(site)
    expect(await waiting()).toEqual([])
    const { announcedAt } = await now(id)
    expect(Math.abs(announcedAt!.getTime() - Date.now())).toBeLessThan(10_000)
    expect(await need(id, 'notice')).toMatchObject({ onItsWay: false, until: new Date(announcedAt!.getTime() + TWO_WEEKS) })
  })

  it('begins once everybody has it, and not as it is on its way to them', async () => {
    const id = await amends('A few at a time', 'Dues are $72 a year.')
    let goes = 0
    answers = () => (++goes < 3 ? going() : sent())
    // It is asked again while whoever brought it about is still being seen to.
    await app.sendNotices(site)
    expect(asked).toHaveLength(3)
    expect(new Set(asked.map(({ body }) => body)).size).toBe(1)
    expect(await now(id)).toMatchObject({ announcedAt: new Date('2026-12-01T12:03:00.000Z'), unreached: 0 })

    // Where it takes longer, later on, and there is no notice until then.
    const slow = await amends('Many at a time', 'Dues are $73 a year.')
    answers = going
    await database.pool.query('update procedure_notices set attempts = 5')
    await app.sendNotices(site)
    const [{ wait }] = await waiting()
    expect([wait > 30, wait <= 64]).toEqual([true, true])
    expect(await need(slow, 'notice')).toMatchObject({ onItsWay: true, couldNot: false, until: null, met: false })
  })

  it('is not another email to everybody at each change that is saved while it is on its way', async () => {
    const id = await amends('Many changes', 'Dues are $78 a year.')
    answers = going
    await database.pool.query('update procedure_notices set attempts = 5')
    await app.sendNotices(site)
    expect(asked[0].spec.versions.en.text).not.toContain('You were told of it before.')
    // Some of them may have it. Nor does the one after that go at once, of which nobody has any.
    for (const text of ['Dues are $79 a year.', 'Dues are $80 and a half a year.']) {
      await saves(id, text)
      await app.sendNotices(site)
      expect([asked.length, (await waiting())[0].wait > 25 * 60]).toEqual([1, true])
    }
    answers = sent
    await passes(31)
    await app.sendNotices(site)
    expect([asked.length, await waiting()]).toEqual([2, []])
    expect(asked[1].spec.versions.en.text).toContain('You were told of it before.')
  })

  it('begins for everybody else where some could not be sent it, and says how many', async () => {
    const id = await amends('Some', 'Dues are $74 a year.')
    answers = () => Response.json({ status: { phase: 'Sent', recipients: 9, unreached: 3, sentAt: sentAt() } })
    await app.sendNotices(site)
    expect(await now(id)).toMatchObject({ announcedAt: new Date('2026-12-01T12:01:00.000Z'), unreached: 3 })
    // Of another version, that is still to be seen.
    await saves(id, 'Dues are $75 a year.')
    expect((await now(id)).unreached).toBeNull()
  })

  it.each([
    ['reached nobody', () => failed()],
    ['was turned away', () => new Response(null, { status: 422 })],
    ['can’t be sent after all', () => (asked.length === 1 ? new Response(null, { status: 503 }) : new Response(null, { status: 501 }))],
  ])('that %s has an officer tell them another way, at once, and does not begin by itself', async (why, says) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const id = await amends(`Nobody ${why}`, `Nobody ${why}.`)
    answers = says
    await app.sendNotices(site)
    const times = asked.length
    expect(await need(id, 'notice')).toMatchObject({ onItsWay: true, couldNot: true, from: null, until: null, met: false })
    // It is not tried again.
    await passes(61)
    await app.sendNotices(site)
    expect([asked.length, (await waiting()).length]).toEqual([times, 1])
    const { head } = await now(id)
    await database.pool.query('update procedure_notices set tried_at = now()')
    await app.toldOtherwise(TENANT, id, 'sam', head!)
    const { announcedAt, toldBy } = await now(id)
    expect([toldBy, Math.abs(announcedAt!.getTime() - Date.now()) < 10_000, await waiting()]).toEqual(['sam', true, []])
  })

  it('that reached nobody is another try as the draft is taken back and sent again', async () => {
    const id = await amends('Again', 'Dues are $76 a year.')
    answers = failed
    await app.sendNotices(site)
    await app.setState(TENANT, id, 'ana', 'open')
    await app.askForReview(TENANT, id, 'ana')
    answers = sent
    await app.sendNotices(site)
    expect([asked.length, await waiting()]).toEqual([2, []])
    expect(await need(id, 'notice')).toMatchObject({ onItsWay: false, couldNot: false, from: new Date('2026-12-01T12:02:00.000Z') })
  })

  it('goes by the same name where the draft is taken back as it is being sent, and put in review as it was', async () => {
    const id = await amends('To and fro', 'Dues are $77 a year.')
    answers = async () => {
      await app.setState(TENANT, id, 'ana', 'open')
      answers = sent
      return new Response(null, { status: 503 })
    }
    await app.sendNotices(site)
    await app.askForReview(TENANT, id, 'ana')
    await app.sendNotices(site)
    // So that the members service can say that they have it.
    expect(asked.map(({ spec }) => spec.idempotencyKey)).toEqual([`${id}-${(await now(id)).head}`, `${id}-${(await now(id)).head}`])
    // Taking effect on another day, it is not what they were told of.
    await app.setState(TENANT, id, 'ana', 'open')
    await app.describeDraft(TENANT, id, 'ana', { title: 'To and fro', summary: null, groups: [], effectiveOn: '2027-03-01' })
    await app.askForReview(TENANT, id, 'ana')
    await app.sendNotices(site)
    expect(asked.at(-1)!.spec.idempotencyKey).toBe(`${id}-${(await now(id)).head}-2027-03-01`)
  })

  it('that goes out as the draft is changed again is what they knew of it before', async () => {
    const id = await amends('Just now', 'Dues are $80 a year.')
    const { head: first } = await now(id)
    let next = ''
    answers = async () => {
      next = await saves(id, 'Dues are $81 a year.')
      answers = sent
      return sent()
    }
    await app.sendNotices(site)
    // The next is another, and nobody waits half an hour for one that is of what nobody has been told of.
    expect(new Set(asked.map(({ spec }) => spec.idempotencyKey)).size).toBe(2)
    expect(await now(id)).toMatchObject({ announcedCommit: next, priorCommit: first, priorAt: new Date('2026-12-01T12:01:00.000Z'), announcedAt: new Date('2026-12-01T12:02:00.000Z') })
  })

  it('names what it changes: the articles, chapters, rules and procedures that say something else, and what is gone', async () => {
    const { namesOfChanged } = await import('@fairgarden/procedure/lib/notice-written')
    const { handbook: before } = await app.inForce(TENANT)
    const after = structuredClone(before)
    const [chapter] = after.pnp.chapters
    app.addProcedure(after, { title: 'Someone borrows a tool', chapter: chapter.id })
    after.bylaws.articles.push({ id: 'dues-each-year', title: 'Dues each year', sections: [] })
    // The chapter only has another procedure in it, which is named by itself.
    expect(namesOfChanged(before, after)).toEqual(['Dues each year', 'Someone borrows a tool'])
    chapter.intro = 'Before anything else.'
    expect(namesOfChanged(before, after)).toContain(chapter.title)
    expect(namesOfChanged(after, before)).toContain('Dues each year')
    expect(namesOfChanged(before, before)).toEqual([])
  })

  it('is news alone where the bylaws ask for no notice, and nothing waits for it', async () => {
    const ask = async (noticeDays: number) => {
      const { id } = await app.createDraft(TENANT, 'ana', { title: `Notice of ${noticeDays} days` })
      await app.editDraft(TENANT, id, 'ana', (handbook) => void (handbook.bylaws.changes.noticeDays = noticeDays))
      await app.promote(TENANT, id, 'ana')
    }
    await ask(0)
    const id = await amends('At the meeting', 'Dues are $95 a year.')
    const { head, announcedAt } = await now(id)
    const { dayOf } = await import('@fairgarden/procedure/lib/handbook/dates')
    const { handbook } = await app.inForce(TENANT)
    const voted = async (id: string, head: string | null) => app.recordVote(TENANT, id, 'ana', { heldOn: dayOf(handbook.organization, new Date()), inFavor: 9, against: 1, abstained: 0, entitled: 12, minutes: null, seen: head! })
    // It doesn't begin later once the email is out.
    expect((await app.progressOf(await now(id))).notice).toBeUndefined()
    await app.sendNotices(site)
    expect(asked).toHaveLength(1)
    expect(asked[0].spec.versions.en.text).toContain('The vote is at a meeting.')
    expect([(await now(id)).announcedAt, await waiting()]).toEqual([announcedAt, []])
    await voted(id, head)
    expect([await need(id, 'notice'), await need(id, 'vote')]).toMatchObject([undefined, { afterNotice: true, met: true }])

    // Voted on before that, it isn't to be voted on any more, and nobody is told that it is.
    const soon = await amends('At this meeting', 'Dues are $98 a year.')
    await voted(soon, (await now(soon)).head)
    expect(await need(soon, 'vote')).toMatchObject({ afterNotice: true, met: true })
    await app.sendNotices(site)
    expect([asked.length, await waiting()]).toEqual([1, []])

    // The meeting's own notice has every word of it, where meetings are kept beside this.
    vi.stubEnv('FG_PROCEDURE_SERVICE_MEETINGS_URL', 'https://{tenant}/meetings')
    await amends('With the notice of the meeting', 'Dues are $99 a year.')
    await app.sendNotices(site)
    expect([asked.length, await waiting()]).toEqual([1, []])
    await ask(14)
    const waits = await amends('Two weeks before the meeting', 'Dues are $101 a year.')
    expect((await app.progressOf(await now(waits))).held.noticedOn).toBeUndefined()
    await app.sendNotices(site)
    expect(asked).toHaveLength(2)
    expect((await app.progressOf(await now(waits))).held).toMatchObject({ noticedOn: '2026-12-01', voteFrom: '2026-12-15' })
    vi.stubEnv('FG_PROCEDURE_SERVICE_MEETINGS_URL', '')
  })

  it('waits while everyone it takes has agreed to the draft, which can still come back, and is let go of once it is in force', async () => {
    const id = await amends('On its way', 'Dues are $102 a year.')
    const comesTo = (state: string) => database.pool.query('update procedure_drafts set state = $2 where id = $1', [id, state])
    await comesTo('approved')
    await app.sendNotices(site)
    const [{ wait }] = await waiting()
    expect([asked.length, wait > 50 * 60]).toEqual([0, true])
    await comesTo('review')
    await passes(61)
    // Nobody had asked for it, so it isn't late as it comes back.
    expect((await app.progressOf(await now(id))).notice).toMatchObject({ attempts: 0, triedAt: null, overdue: false })
    await app.sendNotices(site)
    expect([asked.length, await waiting()]).toEqual([1, []])

    const other = await amends('In force', 'Dues are $103 a year.')
    await database.pool.query("update procedure_drafts set state = 'adopted' where id = $1", [other])
    await app.sendNotices(site)
    expect([asked.length, await waiting()]).toEqual([1, []])
  })

  it('is kept while a vote does without it, and is sent where that vote is put right', async () => {
    const changes = async (withoutNotice?: { numerator: number; denominator: number }) => {
      const { id } = await app.createDraft(TENANT, 'ana', { title: 'Enough of them' })
      await app.editDraft(TENANT, id, 'ana', (handbook) => void (handbook.bylaws.changes = { ...handbook.bylaws.changes, withoutNotice }))
      await app.promote(TENANT, id, 'ana')
    }
    await changes({ numerator: 2, denominator: 3 })
    const id = await amends('Enough', 'Dues are $104 a year.')
    const { head } = await now(id)
    const { dayOf } = await import('@fairgarden/procedure/lib/handbook/dates')
    const voted = async (inFavor: number, against: number) => app.recordVote(TENANT, id, 'ana', { heldOn: dayOf({ timeZone: 'America/New_York' }, new Date()), inFavor, against, abstained: 0, entitled: 12, minutes: null, seen: head! })
    await voted(11, 0)
    expect(await need(id, 'notice')).toMatchObject({ waived: true, met: true })
    await app.sendNotices(site)
    expect([asked.length, (await waiting()).length]).toEqual([0, 1])
    await voted(7, 4)
    expect(await need(id, 'notice')).toMatchObject({ onItsWay: true, waived: false, until: null, met: false })
    expect((await app.progressOf(await now(id))).held.noticedOn).toBeUndefined()
    await passes(61)
    await app.sendNotices(site)
    expect([asked.length, await waiting()]).toEqual([1, []])
    expect((await app.progressOf(await now(id))).held.noticedOn).toBe('2026-12-01')
    await changes()
  })

  it('says that it may be sooner where enough of all the members can do without it', async () => {
    const changes = async (withoutNotice?: { numerator: number; denominator: number }) => {
      const { id } = await app.createDraft(TENANT, 'ana', { title: 'Without notice' })
      await app.editDraft(TENANT, id, 'ana', (handbook) => void (handbook.bylaws.changes = { ...handbook.bylaws.changes, withoutNotice }))
      await app.promote(TENANT, id, 'ana')
    }
    await changes({ numerator: 2, denominator: 3 })
    await amends('Sooner', 'Dues are $96 a year.')
    await app.sendNotices(site)
    expect(asked[0].spec.versions.en.text.replace(/\s+/g, ' ')).toContain('Everyone has at least 14 days to read it before the vote, unless enough of all the members are for it sooner.')
    await changes()
    await amends('No sooner', 'Dues are $97 a year.')
    await app.sendNotices(site)
    expect(asked[1].spec.versions.en.text.replace(/\s+/g, ' ')).toContain('Everyone has at least 14 days to read it before the vote.')
  })

  it('is nothing for a change to the procedures alone, nor where there is no members service', async () => {
    const { id } = await app.createDraft(TENANT, 'ana', { title: 'Tools' })
    await app.editDraft(TENANT, id, 'ana', (handbook) => {
      const chapter = app.addChapter(handbook, 'Tools')
      app.addProcedure(handbook, { title: 'Someone borrows a tool', chapter: chapter.id }).steps.push({ id: 'ask', actor: 'A neighbor', action: 'asks for a tool', policies: [] })
    })
    await app.saveVersion(TENANT, id, 'ana', { message: 'Tools' })
    await app.askForReview(TENANT, id, 'ana')
    expect(await waiting()).toEqual([])
    vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', '')
    await amends('By ourselves', 'Dues are $90 a year.')
    vi.stubEnv('FG_PROCEDURE_SERVICE_MEMBERS_URL', 'https://{tenant}/members')
    expect(await waiting()).toEqual([])
  })

  it('goes with the schedule too, and is left where it is by a preview', async () => {
    await amends('By the clock', 'Dues are $100 a year.')
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('VERCEL_URL', 'procedure-git-draft.vercel.app')
    await app.doAllThatIsDue(site)
    vi.stubEnv('VERCEL_ENV', '')
    vi.stubEnv('VERCEL_URL', '')
    expect([asked, (await waiting()).length]).toEqual([[], 1])
    await app.doAllThatIsDue(site)
    expect([asked.length, await waiting()]).toEqual([1, []])
  })
})
