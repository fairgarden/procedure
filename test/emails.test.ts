import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { About } from '@fairgarden/procedure/lib/emails'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Site } from '@fairgarden/procedure/lib/site'
import { answering } from './helpers/answering'
import { useDatabase } from './helpers/database'
import { useDelivery } from './helpers/delivery'
import { justNow } from './helpers/signing-in'

/** What people are sent an email about, as it waits for them: that it comes about with the thing itself, goes to whoever it waits for and nobody else, and gets there. */

const TENANT = 'elm.example'

const load = async () => ({
  ...(await import('@fairgarden/procedure/lib/afterwards')),
  ...(await import('@fairgarden/procedure/lib/client-keys')),
  ...(await import('@fairgarden/procedure/lib/db')),
  ...(await import('@fairgarden/procedure/lib/drafts')),
  ...(await import('@fairgarden/procedure/lib/emails')),
  ...(await import('@fairgarden/procedure/lib/emails-written')),
  ...(await import('@fairgarden/procedure/lib/forms/outline')),
  ...(await import('@fairgarden/procedure/lib/people')),
  ...(await import('@fairgarden/procedure/lib/site')),
})
let app: Awaited<ReturnType<typeof load>>

describe('the emails about a draft', () => {
  const database = useDatabase()
  const delivery = useDelivery()
  let site: Site

  const signIn = (sub: string, { member = true, advisor = false, roles = [] as string[], name = sub as string | undefined } = {}) =>
    app.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name, member, advisor, roles })

  beforeAll(async () => {
    for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL', 'VERCEL_ENV', 'FG_PROCEDURE_SERVICE_MEMBERS_URL', 'FG_TENANT', 'FG_PROCEDURE_URL']) vi.stubEnv(name, '')
    vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(28000 + (process.pid % 1000)))
    vi.stubEnv('FG_PROCEDURE_ID_URL', 'https://{tenant}/id')
    vi.stubEnv('FG_PROCEDURE_DELIVERY_URL', delivery.url)
    const really = fetch
    // The id service, which is asked what the site is called.
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const { hostname, pathname } = new URL(input instanceof Request ? input.url : input)
      // The delivery service, and where compiled policies are kept.
      if (hostname === '127.0.0.1' || hostname === 'localhost') return really(input, init)
      if (pathname.includes('/brands/')) return Response.json({ spec: { displayName: 'Elm Street Garden', logo: null } })
      throw new TypeError('fetch failed')
    })
    app = await load()
    site = app.resolveSite(`host~${TENANT}`, new Headers({ host: TENANT, 'x-forwarded-proto': 'https' }))!
    for (const [sub, roles] of [['ana', ['officers']], ['sam', ['officers', 'president']], ['pat', ['tool-committee']], ['kim', ['tool-committee']], ['lee', []]] as const) await signIn(sub, { roles: [...roles] })
    await start('How we work', (handbook) => {
      writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Elm Street Garden, Inc.', purpose: 'To look after a garden' }))
      app.addCommittee(handbook, 'Tool Committee')
      const tools = app.addChapter(handbook, 'Tools')
      tools.owner = 'tool-committee'
      app.addProcedure(handbook, { title: 'Someone borrows a tool', chapter: tools.id }).steps.push({ id: 'ask', actor: 'A neighbor', action: 'asks for a tool', policies: [] })
    }).then((id) => app.promote(TENANT, id, 'ana'))
  }, 60_000)
  afterAll(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
  beforeEach(() => database.pool.query('delete from procedure_emails'))
  afterEach(() => void vi.restoreAllMocks())

  const edit = (id: string, by: string, change: (handbook: Handbook) => void) => app.editDraft(TENANT, id, by, change)
  const start = async (title: string, change: (handbook: Handbook) => void, { by = 'ana', summary = null as string | null, effectiveOn = null as string | null } = {}) => {
    const { id } = await app.createDraft(TENANT, by, { title })
    await edit(id, by, change)
    await app.saveVersion(TENANT, id, by, { message: title })
    await app.describeDraft(TENANT, id, by, { title, summary, groups: [], effectiveOn })
    return id
  }
  /** Something of the tool committee's, said another way. */
  const purpose = (text: string) => (handbook: Handbook) => void (handbook.procedures['someone-borrows-a-tool'].purpose = text)
  const now = async (id: string) => (await app.findDraft(TENANT, id))!
  const says = async (id: string, by: string, verdict: 'approve' | 'changes' | 'comment', body: string | null = null) => app.review(TENANT, id, by, { verdict, body, seen: (await now(id)).head! })
  const waiting = async () => (await database.pool.query('select sub, about from procedure_emails order by about ->> \'what\', sub')).rows as { sub: string; about: About }[]
  const whom = async () => (await waiting()).map(({ sub, about }) => [about.what, sub, ...('again' in about ? ['again'] : [])].join(' '))
  const cleared = () => database.pool.query('delete from procedure_emails')

  it('go to whoever has to approve it, and to nobody who wrote it', async () => {
    const id = await start('Why we lend tools', purpose('So nobody has to buy one.'), { by: 'pat', summary: 'People keep asking.' })
    expect(await whom()).toEqual([])
    await app.askForReview(TENANT, id, 'pat')
    // Pat is on the committee as well.
    expect(await whom()).toEqual(['approval kim'])
    await app.sendEmails(site)
    expect(delivery.asked).toHaveLength(1)
    const [{ path, kind, spec }] = delivery.asked
    expect([path, kind]).toEqual(['/delivery/api/v1alpha1/deliveries', 'Delivery'])
    expect(spec).toMatchObject({ recipient: { account: 'kim' }, method: 'Email', from: { mailbox: 'documents' }, subject: 'Waiting for your approval: Why we lend tools', tags: ['Draft'] })
    expect(spec.html).toContain(`href="https://${TENANT}/drafts/${id}"`)
    for (const text of [spec.html, spec.text]) {
      expect(text).toContain('People keep asking.')
      expect(text).toContain('Elm Street Garden')
    }
    expect(JSON.stringify(spec)).not.toContain('@example.com')
    // As long as it would be tried for from here: after that it is old news there, too.
    const days = (Date.parse(spec.expiresAt) - Date.now()) / 86_400_000
    expect([days > 2.9, days <= 3]).toEqual([true, true])
    expect(await delivery.isSigned(delivery.asked[0], { keys: await app.publishedKeys(TENANT) } as never, `https://${TENANT}`)).toBe(true)
    expect(await waiting()).toEqual([])
  })

  it('are one, where the same comes about again before it has gone', async () => {
    const id = await start('Lent twice', purpose('Lent once more.'), { by: 'lee' })
    await app.askForReview(TENANT, id, 'lee')
    expect(await whom()).toEqual(['approval kim', 'approval pat'])
    await app.setState(TENANT, id, 'lee', 'open')
    await app.askForReview(TENANT, id, 'lee')
    expect(await whom()).toEqual(['approval kim', 'approval pat'])
    // One that is just being sent may have been read without it.
    await database.pool.query("update procedure_emails set attempts = 1 where sub = 'kim'")
    await app.setState(TENANT, id, 'lee', 'open')
    await app.askForReview(TENANT, id, 'lee')
    expect(await whom()).toEqual(['approval kim', 'approval kim', 'approval pat'])
    await app.setState(TENANT, id, 'lee', 'closed')
  })

  it('go again to whoever said something of a version that has been changed since, and to nobody twice for the same', async () => {
    const id = await start('Where tools are', purpose('So they are found.'), { by: 'lee' })
    await app.askForReview(TENANT, id, 'lee')
    expect(await whom()).toEqual(['approval kim', 'approval pat'])
    await says(id, 'pat', 'comment', 'Looking.')
    await says(id, 'pat', 'approve')
    await cleared()
    await edit(id, 'lee', purpose('So they are found again.'))
    await app.saveVersion(TENANT, id, 'lee', { message: 'Again' })
    // Kim has said nothing yet, and has the email about it.
    expect(await whom()).toEqual(['approval pat again'])
    await edit(id, 'lee', purpose('So that they are found again.'))
    await app.saveVersion(TENANT, id, 'lee', { message: 'And again' })
    expect(await whom()).toEqual(['approval pat again'])
    await app.sendEmails(site)
    expect(delivery.asked[0].spec.text).toContain('has been changed since you looked it over')
    // Taken back and sent again, it waits for all of them once more.
    await app.setState(TENANT, id, 'lee', 'open')
    await app.askForReview(TENANT, id, 'lee')
    expect(await whom()).toEqual(['approval kim', 'approval pat again'])
    // One of them approves it before that goes out, which is all it takes: it waits for the officers now.
    await says(id, 'kim', 'approve')
    delivery.asked.length = 0
    await app.sendEmails(site)
    expect(delivery.asked.map(({ spec }) => [spec.recipient.account, spec.subject]).sort()).toEqual([
      ['ana', 'Ready to adopt: Where tools are'],
      ['sam', 'Ready to adopt: Where tools are'],
    ])
    await app.setState(TENANT, id, 'lee', 'closed')
  })

  it('go to whoever’s approval it comes to need as it is changed', async () => {
    const id = await start('More than tools', purpose('For a while.'), { by: 'lee' })
    await app.askForReview(TENANT, id, 'lee')
    await cleared()
    await edit(id, 'lee', (handbook) => {
      const chapter = app.addChapter(handbook, 'Seeds')
      app.addProcedure(handbook, { title: 'Someone swaps seeds', chapter: chapter.id }).steps.push({ id: 'bring', actor: 'A neighbor', action: 'brings seeds', policies: [] })
    })
    await app.saveVersion(TENANT, id, 'lee', { message: 'Seeds too' })
    expect(await whom()).toEqual(['approval ana', 'approval sam'])
    await app.setState(TENANT, id, 'lee', 'closed')
  })

  it('go to whoever wrote it as somebody asks for changes, with what they said', async () => {
    const id = await start('How long', purpose('A week.'), { by: 'lee' })
    await app.askForReview(TENANT, id, 'lee')
    await cleared()
    await says(id, 'pat', 'comment', 'Hm.')
    expect(await whom()).toEqual([])
    await says(id, 'pat', 'changes', 'A week is too short for a ladder.')
    expect(await whom()).toEqual(['changes lee'])
    await app.sendEmails(site)
    expect(delivery.asked[0].spec).toMatchObject({ recipient: { account: 'lee' }, subject: 'Changes asked for: How long' })
    expect(delivery.asked[0].spec.text).toContain('pat asked for changes to “How long”.')
    expect(delivery.asked[0].spec.text).toContain('A week is too short for a ladder.')
    // Another asks, and is content before that has gone out.
    await says(id, 'kim', 'changes', 'So it is.')
    await says(id, 'kim', 'approve')
    delivery.asked.length = 0
    await app.sendEmails(site)
    expect(delivery.asked).toEqual([])
    await app.setState(TENANT, id, 'lee', 'closed')
  })

  it('go to the officers once it has all it needs, once, and not to the one who gave it the last of that', async () => {
    const id = await start('What we lend', purpose('Tools and ladders.'), { by: 'lee' })
    await app.askForReview(TENANT, id, 'lee')
    await cleared()
    await says(id, 'pat', 'approve')
    expect(await whom()).toEqual(['ready ana', 'ready sam'])
    await says(id, 'kim', 'approve')
    expect(await whom()).toEqual(['ready ana', 'ready sam'])
    await app.sendEmails(site)
    expect(delivery.asked.map(({ spec }) => spec.subject)).toEqual(['Ready to adopt: What we lend', 'Ready to adopt: What we lend'])
    // It isn't any more, and then it is.
    await says(id, 'kim', 'changes', 'Wait.')
    await cleared()
    await says(id, 'kim', 'approve')
    expect(await whom()).toEqual(['ready ana', 'ready sam'])
    // One of them adopts it before the other hears of it.
    await app.adopt(TENANT, id, 'ana')
    delivery.asked.length = 0
    await app.sendEmails(site)
    expect(delivery.asked).toEqual([])
  })

  it('go to them on the day it takes effect too, with nobody doing anything', async () => {
    const id = await start('From next year', purpose('From the new year.'), { by: 'lee', effectiveOn: '2099-01-01' })
    await app.askForReview(TENANT, id, 'lee')
    await says(id, 'pat', 'approve')
    await cleared()
    await app.tellOfDays()
    expect(await whom()).toEqual([])
    const from = (days: number) => database.pool.query('update procedure_drafts set effective_on = current_date - $1::int where id = $2', [days, id])
    // Long ago, somebody has done whatever else it lacked since, and that told them.
    await from(30)
    await app.tellOfDays()
    expect(await whom()).toEqual([])
    // Nor by a preview, which would send it where they don't look, and keep the site from it.
    await from(1)
    vi.stubEnv('VERCEL_ENV', 'preview')
    await app.tellOfDays()
    vi.stubEnv('VERCEL_ENV', '')
    expect([await whom(), (await app.findDraft(TENANT, id))!.readyTold]).toEqual([[], null])
    await app.doAllThatIsDue(site)
    expect(delivery.asked.map(({ spec }) => [spec.recipient.account, spec.subject])).toEqual(expect.arrayContaining([['ana', 'Ready to adopt: From next year'], ['sam', 'Ready to adopt: From next year']]))
    await app.doAllThatIsDue(site)
    expect(delivery.asked).toHaveLength(2)
    await app.setState(TENANT, id, 'lee', 'closed')
  })

  it('go to whoever signs for the organization once there is something to sign, but not to the one who put it in force', async () => {
    const id = await start('An agreement with Oak Street', (handbook) => {
      app.addChapter(handbook, 'Sharing tools').policies.push('oak-street')
      handbook.affiliates.oak = { id: 'oak', name: 'Oak Street Garden', affiliations: [] }
      handbook.policies['oak-street'] = { id: 'oak-street', title: 'Sharing tools with Oak Street', topic: 'other', kind: 'statement', text: 'Oak Street Garden is bound by “Sharing tools”.', binds: { who: 'affiliate:oak', to: ['pnp/sharing-tools'], signings: [] } } as never
    })
    await app.promote(TENANT, id, 'ana')
    expect(await whom()).toEqual(['sign sam'])
    await app.sendEmails(site)
    expect(delivery.asked[0].spec).toMatchObject({ recipient: { account: 'sam' }, subject: 'Waiting for your signature: Sharing tools with Oak Street', tags: ['Agreement'] })
    expect(delivery.asked[0].spec.html).toContain(`href="https://${TENANT}/policies/oak-street"`)
    expect(delivery.asked[0].spec.text).toContain('You sign for Elm Street Garden, Inc., which has decided on an agreement.')
  })

  it('are not for somebody who has left, nor for what no person did', async () => {
    await signIn('gone', { member: false })
    await (await app.db()).transaction((tx) => app.writeTo(tx, TENANT, ['gone', 'repository', 'affiliate:oak'], { what: 'ready', draft: 'none', commit: 'none' }))
    await app.sendEmails(site)
    expect([delivery.asked, await waiting()]).toEqual([[], []])
  })

  it('wait for a service that is down, by the same name, and are let go of where they are turned away', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const id = await start('Up and down', purpose('It depends.'), { by: 'pat' })
    await app.askForReview(TENANT, id, 'pat')
    delivery.answers = () => 503
    await app.sendEmails(site)
    const [{ attempts, wait }] = (await database.pool.query('select attempts, extract(epoch from next_at - now())::float8 as wait from procedure_emails')).rows
    expect([attempts, wait > 20]).toEqual([2, true])
    await app.sendEmails(site)
    expect(new Set(delivery.asked.map(({ spec }) => spec.idempotencyKey)).size).toBe(1)
    expect(delivery.asked).toHaveLength(2)
    await database.pool.query('update procedure_emails set next_at = now()')
    delivery.answers = () => 403
    await app.sendEmails(site)
    expect(await waiting()).toEqual([])
    expect(errors).toHaveBeenCalledWith('[procedure] an email about approval was turned away, and is not sent', expect.any(Error))
    await app.setState(TENANT, id, 'pat', 'closed')
  })

  it('are on nobody’s list where nothing delivers email, and none is left from a preview', async () => {
    const id = await start('Quiet', purpose('Shh.'), { by: 'pat' })
    await app.askForReview(TENANT, id, 'pat')
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('VERCEL_URL', 'procedure-git-draft.vercel.app')
    await app.sendEmails(site)
    vi.stubEnv('VERCEL_ENV', '')
    expect([delivery.asked, await whom()]).toEqual([[], ['approval kim']])
    vi.stubEnv('FG_PROCEDURE_DELIVERY_URL', '')
    await app.sendEmails(site)
    vi.stubEnv('FG_PROCEDURE_DELIVERY_URL', delivery.url)
    expect([delivery.asked, await waiting()]).toEqual([[], []])
    await app.setState(TENANT, id, 'pat', 'closed')
  })
})
