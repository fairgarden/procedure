import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import type { Site } from '@fairgarden/procedure/lib/site'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** The whole way round, against a real Postgres, the real compiler, and storage: what a group does, from a blank slate. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
useDatabase()
const TENANT = 'maple.example'
const SITE = { tenant: TENANT, url: `https://${TENANT}` } as Site

type Modules = {
  drafts: typeof import('@fairgarden/procedure/lib/drafts')
  people: typeof import('@fairgarden/procedure/lib/people')
  groups: typeof import('@fairgarden/procedure/lib/groups')
  outline: typeof import('@fairgarden/procedure/lib/forms/outline')
  decisions: typeof import('@fairgarden/procedure/lib/decisions')
  bundles: typeof import('@fairgarden/procedure/lib/bundles')
}
let on: Modules

/** Sign in, with whatever the id service says has been assigned to them. */
const signIn = (sub: string, member = true, roles: string[] = []) =>
  on.people.rememberSignIn(TENANT, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member, roles })

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(27000 + (process.pid % 1000)))
  on = {
    drafts: await import('@fairgarden/procedure/lib/drafts'),
    people: await import('@fairgarden/procedure/lib/people'),
    groups: await import('@fairgarden/procedure/lib/groups'),
    outline: await import('@fairgarden/procedure/lib/forms/outline'),
    decisions: await import('@fairgarden/procedure/lib/decisions'),
    bundles: await import('@fairgarden/procedure/lib/bundles'),
  }
  // Ana and Sam are the first officers, as the members service says.
  for (const sub of ['ana', 'sam', 'lee', 'kim', 'pat']) await signIn(sub, true, sub === 'ana' || sub === 'sam' ? ['officers'] : [])
  await signIn('guest', false)
})

const refused = (code: string) => expect.objectContaining({ name: 'DraftError', code })

/** Who may borrow a tool: grown up, and a member for a while. */
const borrowing: PermissionPolicy = {
  id: 'borrowing-tools',
  title: 'Borrowing tools',
  topic: 'spaces',
  kind: 'permission',
  subject: 'Someone',
  action: 'borrow a power tool',
  facts: [
    { id: 'age', type: 'number', label: 'their age', unit: 'years' },
    { id: 'trained', type: 'yes-no', label: 'they have had the training', negative: 'they have not had the training' },
  ],
  requirements: [
    { id: 'adult', condition: { match: 'all', tests: [{ fact: 'age', compare: 'at-least', to: { number: 18 } }] } },
    { id: 'training', condition: { match: 'all', tests: [{ fact: 'trained', is: true }] }, reason: 'Come to a tool training first.' },
  ],
  examples: [],
}
const EXAMPLES: PermissionPolicy['examples'] = [
  { id: 'trained-adult', title: 'A trained adult', facts: { age: 18, trained: true }, expect: { allow: true } },
  { id: 'untrained', title: 'Nobody showed them', facts: { age: 40, trained: false }, expect: { allow: false, because: ['training'] } },
  { id: 'young', title: 'A keen 17-year-old', facts: { age: 17, trained: true }, expect: { allow: false } },
]

const adopted: { first?: string } = {}

describe('from a blank slate', () => {
  it('lets somebody in a group start a draft, and nobody else', async () => {
    await expect(on.drafts.createDraft(TENANT, 'guest', { title: 'Mine' })).rejects.toEqual(refused('not_allowed'))
    const draft = await on.drafts.createDraft(TENANT, 'ana', { title: 'Borrowing tools' })
    adopted.first = draft.id
    expect(draft).toMatchObject({ state: 'open', head: null, base: null, author: 'ana' })
    // Another member is in a group, and not one that works on this.
    await expect(on.drafts.editDraft(TENANT, draft.id, 'lee', () => undefined)).rejects.toEqual(refused('not_allowed'))
  })

  it('does not save a policy before its examples show what it does, and hold', async () => {
    const id = adopted.first!
    await on.drafts.editDraft(TENANT, id, 'ana', (handbook) => {
      handbook.organization.name = 'Maple Street Garden'
      const chapter = on.outline.addChapter(handbook, 'Tools')
      const procedure = on.outline.addProcedure(handbook, { title: 'Someone borrows a tool', chapter: chapter.id })
      handbook.policies[borrowing.id] = structuredClone(borrowing)
      chapter.policies.push(borrowing.id)
      procedure.steps.push({ id: 'ask', actor: 'A neighbor', action: 'asks for a tool', policies: [{ policy: borrowing.id, otherwise: 'Tell them what is missing.' }] })
    })
    await expect(on.drafts.saveVersion(TENANT, id, 'ana', { message: 'Tools' })).rejects.toEqual(refused('checks_failed'))

    const write = (examples: PermissionPolicy['examples']) =>
      on.drafts.editDraft(TENANT, id, 'ana', (handbook) => {
        ;(handbook.policies[borrowing.id] as PermissionPolicy).examples = examples
      })
    // What its author says should happen is not what it does.
    await write([EXAMPLES[0], EXAMPLES[1], { ...EXAMPLES[2], expect: { allow: true } }])
    const wrong = await on.drafts.saveVersion(TENANT, id, 'ana', { message: 'Tools' }).catch((error) => error)
    expect(wrong).toEqual(refused('checks_failed'))
    expect(wrong.report.examples.filter(({ passed }: { passed: boolean }) => !passed)).toMatchObject([{ example: 'young' }])
    expect((await on.drafts.findDraft(TENANT, id))?.head).toBeNull()

    // Nor refused, but for another reason than the one its author gave.
    await write([EXAMPLES[0], EXAMPLES[1], { ...EXAMPLES[2], expect: { allow: false, because: ['training'] } }])
    await expect(on.drafts.saveVersion(TENANT, id, 'ana', { message: 'Tools' })).rejects.toEqual(refused('checks_failed'))

    await write(EXAMPLES)
    const commit = await on.drafts.saveVersion(TENANT, id, 'ana', { message: 'Tools' })
    expect(commit).toMatchObject({ parents: [], author: 'ana', contributors: ['ana'], bundle: expect.stringMatching(/^[0-9a-f]{64}$/) })
    await expect(on.drafts.saveVersion(TENANT, id, 'ana', { message: 'Again' })).rejects.toEqual(refused('nothing_changed'))
  })

  it('is adopted once somebody else has approved it, and is then what policies answer by', async () => {
    const id = adopted.first!
    const draft = async () => (await on.drafts.findDraft(TENANT, id))!
    await expect(on.decisions.ask(TENANT, { policy: 'borrowing-tools', facts: {} })).rejects.toMatchObject({ what: 'nothing' })
    await expect(on.drafts.adopt(TENANT, id, 'ana')).rejects.toEqual(refused('not_in_review'))
    await on.drafts.askForReview(TENANT, id, 'ana')
    const { head } = await draft()
    await expect(on.drafts.adopt(TENANT, id, 'ana')).rejects.toEqual(refused('needs_not_met'))
    // Her own is not somebody else's.
    await on.drafts.review(TENANT, id, 'ana', { verdict: 'approve', body: null, seen: head! })
    await expect(on.drafts.adopt(TENANT, id, 'ana')).rejects.toEqual(refused('needs_not_met'))
    // Nor is one of somebody who does not look after it.
    await on.drafts.review(TENANT, id, 'lee', { verdict: 'approve', body: null, seen: head! })
    await expect(on.drafts.adopt(TENANT, id, 'ana')).rejects.toEqual(refused('needs_not_met'))
    await expect(on.drafts.review(TENANT, id, 'sam', { verdict: 'approve', body: null, seen: 'another' })).rejects.toEqual(refused('changed_meanwhile'))
    await on.drafts.review(TENANT, id, 'sam', { verdict: 'approve', body: 'Good.', seen: head! })
    await expect(on.drafts.adopt(TENANT, id, 'lee')).rejects.toEqual(refused('not_allowed'))

    expect(await on.drafts.adopt(TENANT, id, 'ana')).toMatchObject({ number: 1, draft: id })
    expect(await draft()).toMatchObject({ state: 'adopted' })
    await expect(on.drafts.editDraft(TENANT, id, 'ana', () => undefined)).rejects.toEqual(refused('finished'))

    const ask = async (facts: Record<string, unknown>) => (await on.decisions.ask(TENANT, { policy: 'borrowing-tools', facts })).answer
    expect(await ask({ age: 30, trained: true })).toMatchObject({ allow: true, reasons: {}, missing: [] })
    expect(await ask({ age: 30, trained: false })).toMatchObject({ allow: false, reasons: { training: 'Come to a tool training first.' } })
    // A string is greater than any number, to Rego.
    expect(await ask({ age: '17', trained: true })).toMatchObject({ allow: false, missing: ['age'] })
    await expect(on.decisions.ask(TENANT, { policy: 'nothing-here', facts: {} })).rejects.toMatchObject({ what: 'policy' })
    // Another site has none of it.
    await expect(on.decisions.ask('other.example', { policy: 'borrowing-tools', facts: {} })).rejects.toMatchObject({ what: 'nothing' })
  })

  it('refuses a stored policy that is not the one that was adopted', async () => {
    const [bundle] = await on.bundles.adoptedBundles(TENANT)
    const { storage } = await import('@fairgarden/procedure/lib/storage')
    const key = `procedure/${TENANT}/bundles/${bundle.digest}.tar.gz`
    const kept = await on.bundles.fetchBundle(TENANT, bundle.digest)
    await (await storage()).upload(key, Buffer.from('something else'), { contentType: 'application/gzip' })
    await expect(on.bundles.fetchBundle(TENANT, bundle.digest)).rejects.toMatchObject({ name: 'BundleUnavailableError' })
    await (await storage()).upload(key, Buffer.from(kept), { contentType: 'application/gzip' })
    await expect(on.bundles.fetchBundle(TENANT, bundle.digest)).resolves.toBeDefined()
  })
})

describe('groups', () => {
  it('work on a draft together, and each version says whose it was', async () => {
    const { drafts, people, groups } = on
    const force = await people.createAdHocGroup(TENANT, 'lee', { kind: 'task_force', name: 'Compost Task Force', purpose: null })
    const ref = groups.adHocRef(force.id)
    expect(ref).toBe('group:compost-task-force')
    // Assigned somewhere else, under the name it has here.
    await signIn('kim', true, ['Compost Task Force'])
    const draft = await drafts.createDraft(TENANT, 'lee', { title: 'Compost', groups: [ref] })

    const write = (by: string, title: string) =>
      drafts.editDraft(TENANT, draft.id, by, (handbook) => void on.outline.addPolicy(handbook, { title, kind: 'statement', where: { place: 'pnp', chapter: 'tools' } }))
    await write('lee', 'Turning the heap')
    await write('kim', 'No meat')
    await expect(write('pat', 'Let me in')).rejects.toEqual(refused('not_allowed'))
    await drafts.editDraft(TENANT, draft.id, 'kim', (handbook) => {
      for (const policy of Object.values(handbook.policies)) if (policy.kind === 'statement') policy.text = 'As it says.'
    })
    await expect(drafts.saveVersion(TENANT, draft.id, 'kim', { message: 'Compost', group: groups.OFFICERS })).rejects.toEqual(refused('not_allowed'))
    const commit = await drafts.saveVersion(TENANT, draft.id, 'kim', { message: 'Compost', group: ref })
    expect(commit).toMatchObject({ author: 'kim', contributors: ['lee', 'kim'], group: ref })
    expect(commit.parents).toHaveLength(1)

    // Given to the membership, it is every member's.
    await drafts.describeDraft(TENANT, draft.id, 'lee', { title: 'Compost', summary: null, groups: [ref, groups.MEMBERSHIP] })
    await write('pat', 'Let me in')
    await expect(write('guest', 'And me')).rejects.toEqual(refused('not_allowed'))
    await drafts.discardWorking(TENANT, draft.id, 'pat')

    // Once its work is done, it changes nothing more.
    await drafts.describeDraft(TENANT, draft.id, 'lee', { title: 'Compost', summary: null, groups: [ref] })
    await people.endAdHocGroup(TENANT, force.id)
    await expect(write('kim', 'One more')).rejects.toEqual(refused('not_allowed'))
  })

  it('are who another service says, in the positions the documents have', async () => {
    const { drafts, people, outline } = on
    expect(await people.standingOf(TENANT, 'ana')).toMatchObject({ officer: true, leads: true, groups: ['officers', 'executive', 'membership'], positions: [] })
    // A role means nothing until there is a position by that name.
    await signIn('pat', true, ['Secretary', 'tool-committee-head', 'Beekeeper'])
    expect(await people.standingOf(TENANT, 'pat')).toMatchObject({ officer: false, leads: false, groups: ['membership'] })

    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'Who does what' })
    await drafts.editDraft(TENANT, id, 'ana', (handbook) => {
      outline.addPosition(handbook, 'Secretary', ['officers', 'executive'])
      outline.addCommittee(handbook, 'Tool Committee')
    })
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'Positions' })
    await drafts.askForReview(TENANT, id, 'ana')
    const head = (await drafts.findDraft(TENANT, id))!.head!
    // Which officers there are is for the bylaws, and so for the members; the rest is the executive committee's.
    const { needs } = await drafts.progressOf((await drafts.findDraft(TENANT, id))!)
    expect(needs.map(({ kind }) => kind).sort()).toEqual(['approvals', 'vote'])
    await drafts.review(TENANT, id, 'sam', { verdict: 'approve', body: null, seen: head })
    await drafts.recordVote(TENANT, id, 'ana', { heldOn: new Date().toISOString().slice(0, 10), inFavor: 8, against: 1, abstained: 0, entitled: 12, minutes: null, seen: head })
    await drafts.adopt(TENANT, id, 'ana')

    // Now there is, and nobody had to sign in again.
    const pat = await people.standingOf(TENANT, 'pat')
    expect(pat).toMatchObject({ officer: true, leads: true, committees: ['tool-committee'] })
    expect(pat.positions.map(({ title }) => title)).toEqual(['Secretary', 'Tool Committee Head'])
    const roster = await people.rosterOf(TENANT)
    expect([...roster.lead].sort()).toEqual(['ana', 'pat', 'sam'])
    expect([...roster.seats.get('tool-committee')!]).toEqual(['pat'])
    // Gone there, gone here.
    await signIn('pat')
    expect(await people.standingOf(TENANT, 'pat')).toMatchObject({ officer: false, committees: [], positions: [] })
  })

  it('does not write over what somebody else changed', async () => {
    const { drafts } = on
    const { digestOf } = await import('@fairgarden/procedure/lib/handbook/files')
    const draft = await drafts.createDraft(TENANT, 'ana', { title: 'Together' })
    const path = 'policies/borrowing-tools.json'
    const seen = { path, digest: digestOf((await drafts.draftHandbook(draft)).policies['borrowing-tools']) }
    const rename = (title: string) => drafts.editDraft(TENANT, draft.id, 'sam', (handbook) => void (handbook.policies['borrowing-tools'].title = title), seen)
    await rename('Borrowing a tool')
    await expect(rename('Lending')).rejects.toEqual(refused('changed_meanwhile'))

    // Nor where the form is of more than one file.
    const { structureIn } = await import('@fairgarden/procedure/lib/forms/outline')
    const shown = { of: structureIn, digest: digestOf(structureIn(await drafts.draftHandbook((await drafts.findDraft(TENANT, draft.id))!))) }
    const retitle = (title: string) => drafts.editDraft(TENANT, draft.id, 'sam', (handbook) => void (handbook.positions.secretary.title = title), shown)
    // What is on no form of theirs can change meanwhile.
    await drafts.editDraft(TENANT, draft.id, 'ana', (handbook) => void (handbook.policies['borrowing-tools'].title = 'Borrowing'))
    await retitle('Scribe')
    await expect(retitle('Clerk')).rejects.toEqual(refused('changed_meanwhile'))
  })
})

describe('two drafts at once', () => {
  const start = async (title: string, change: Parameters<Modules['drafts']['editDraft']>[3]) => {
    const draft = await on.drafts.createDraft(TENANT, 'ana', { title })
    await on.drafts.editDraft(TENANT, draft.id, 'ana', change)
    await on.drafts.saveVersion(TENANT, draft.id, 'ana', { message: title })
    return draft.id
  }
  const through = async (id: string) => {
    await on.drafts.askForReview(TENANT, id, 'ana')
    const { head } = (await on.drafts.findDraft(TENANT, id))!
    await on.drafts.review(TENANT, id, 'sam', { verdict: 'approve', body: null, seen: head! })
    return on.drafts.adopt(TENANT, id, 'sam')
  }
  const age = (number: number) => (handbook: Parameters<Parameters<Modules['drafts']['editDraft']>[3]>[0]) => {
    const policy = handbook.policies['borrowing-tools'] as PermissionPolicy
    policy.requirements[0].condition.tests = [{ fact: 'age', compare: 'at-least', to: { number } }]
    policy.examples = EXAMPLES.map((example) => ({ ...example, facts: { ...example.facts, age: example.id === 'young' ? number - 1 : Math.max(number, 40) } }))
  }

  it('are each checked on top of the other, and settle what both changed', async () => {
    const { drafts } = on
    const titled = await start('A better name', (handbook) => void (handbook.procedures['someone-borrows-a-tool'].title = 'Borrowing'))
    const older = await start('Twenty-one', age(21))
    const younger = await start('Sixteen', age(16))

    const second = await through(titled)
    expect(second?.number).toBe(3)

    // The checks were of what was in force then.
    const behind = await drafts.progressOf((await drafts.findDraft(TENANT, older))!)
    expect(behind).toMatchObject({ checks: undefined, conflicts: [], ready: false })
    expect(behind.merged.procedures['someone-borrows-a-tool'].title).toBe('Borrowing')
    await expect(drafts.askForReview(TENANT, older, 'ana')).rejects.toEqual(refused('checks_failed'))
    expect(await drafts.runChecks(TENANT, older, 'ana')).toMatchObject({ passed: true })
    expect((await through(older))?.number).toBe(4)

    // Both changed the age: nobody's is taken without asking.
    const at = 'policies/borrowing-tools.json/requirements/adult/condition'
    const clash = await drafts.progressOf((await drafts.findDraft(TENANT, younger))!)
    expect(clash.conflicts.map((conflict) => conflict.at)).toContain(at)
    await expect(drafts.catchUp(TENANT, younger, 'ana', {})).rejects.toEqual(refused('conflicts'))
    await drafts.catchUp(TENANT, younger, 'ana', Object.fromEntries(clash.conflicts.map((conflict) => [conflict.at, 'mine' as const])))
    const caught = (await drafts.findDraft(TENANT, younger))!
    expect(caught.working).toBeNull()
    const history = await drafts.historyOf(caught)
    expect(history.map(({ parents }) => parents.length)).toEqual([2, 1])
    expect((await drafts.draftHandbook(caught)).procedures['someone-borrows-a-tool'].title).toBe('Borrowing')

    expect((await through(younger))?.number).toBe(5)
    expect((await on.decisions.ask(TENANT, { policy: 'borrowing-tools', facts: { age: 16, trained: true } })).answer).toMatchObject({ allow: true })
    // An answer can still be had from the rules of before.
    const before = (await on.bundles.adoptedBundles(TENANT)).find(({ version }) => version === 4)!
    expect(
      (await on.decisions.ask(TENANT, { policy: 'borrowing-tools', facts: { age: 16, trained: true }, revision: before.revision })).answer
    ).toMatchObject({ allow: false })
  })

  it.each([[0, 1], [1, 0]])('that one meeting voted on are adopted one after the other, with the vote that each has', async (first, second) => {
    const { drafts, outline, people } = on
    const tenant = `one-meeting-${first}.example`
    for (const sub of ['ana', 'sam']) await people.rememberSignIn(tenant, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles: ['officers'] })
    const heldOn = new Date().toISOString().slice(0, 10)
    const votedOn = async (title: string, change: Parameters<Modules['drafts']['editDraft']>[3]) => {
      const { id } = await drafts.createDraft(tenant, 'ana', { title })
      await drafts.editDraft(tenant, id, 'ana', change)
      const { id: seen } = await drafts.saveVersion(tenant, id, 'ana', { message: title })
      await drafts.askForReview(tenant, id, 'ana')
      await drafts.recordVote(tenant, id, 'ana', { heldOn, inFavor: 9, against: 1, abstained: 0, entitled: 12, minutes: null, seen })
      return id
    }
    await drafts.adopt(
      tenant,
      await votedOn('Bylaws', (handbook) => {
        handbook.organization.name = 'Maple Street Garden'
        handbook.bylaws.changes.noticeDays = 0
        for (const [id, title] of [['who', 'Who we are'], ['dues', 'Dues']]) outline.addArticle(handbook, title).sections.push({ id, title, text: 'As it was.' })
      }),
      'ana'
    )

    const both = [
      await votedOn('Who we are', (handbook) => void (handbook.bylaws.articles[0].sections[0].text = 'Anyone who lives here.')),
      await votedOn('Dues', (handbook) => void (handbook.bylaws.articles[1].sections[0].text = 'Dues are $30.')),
    ]
    await drafts.adopt(tenant, both[first], 'ana')
    const now = async () => drafts.progressOf((await drafts.findDraft(tenant, both[second]))!)
    // Only the checks are of what was in force before: nobody has to look at it again, or vote.
    expect(await now()).toMatchObject({ draft: { state: 'review' }, checks: undefined, conflicts: [], vote: { inFavor: 9 }, ready: false })
    await drafts.runChecks(tenant, both[second], 'ana')
    expect(await now()).toMatchObject({ draft: { state: 'review' }, vote: { inFavor: 9 }, ready: true })
    await drafts.adopt(tenant, both[second], 'ana')
    const { handbook } = await drafts.inForce(tenant)
    expect(handbook.bylaws.articles.map(({ sections }) => sections[0].text)).toEqual(['Anyone who lives here.', 'Dues are $30.'])
  })

  it('cannot both be the next version', async () => {
    const [one, two] = [
      await start('One', (handbook) => void (handbook.procedures['someone-borrows-a-tool'].purpose = 'So nobody has to buy one.')),
      await start('Two', (handbook) => void (handbook.procedures['someone-borrows-a-tool'].outcome = 'The tool is back.')),
    ]
    for (const id of [one, two]) {
      await on.drafts.askForReview(TENANT, id, 'ana')
      const { head } = (await on.drafts.findDraft(TENANT, id))!
      await on.drafts.review(TENANT, id, 'sam', { verdict: 'approve', body: null, seen: head! })
    }
    const results = await Promise.allSettled([on.drafts.adopt(TENANT, one, 'sam'), on.drafts.adopt(TENANT, two, 'sam')])
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({ reason: { code: 'checks_failed' } })
  })
})

describe('the bylaws', () => {
  it('take a vote, after notice, by the rule in force', async () => {
    const { drafts, outline } = on
    const amend = async (title: string, change: Parameters<Modules['drafts']['editDraft']>[3]) => {
      const { id } = await drafts.createDraft(TENANT, 'ana', { title })
      await drafts.editDraft(TENANT, id, 'ana', change)
      await drafts.saveVersion(TENANT, id, 'ana', { message: title })
      await drafts.askForReview(TENANT, id, 'ana')
      return { id, head: (await drafts.findDraft(TENANT, id))!.head! }
    }
    const vote = { heldOn: new Date().toISOString().slice(0, 10), abstained: 0, entitled: 20, minutes: null }

    const first = await amend('Bylaws', (handbook) => {
      outline.addArticle(handbook, 'Members').sections.push({ id: 'who', title: 'Who we are', text: 'Anyone who gardens here.' })
      handbook.bylaws.changes = { noticeDays: 14, votes: { numerator: 2, denominator: 3, atLeast: true } }
    })
    await expect(drafts.recordVote(TENANT, first.id, 'lee', { ...vote, inFavor: 9, against: 0, seen: first.head })).rejects.toEqual(refused('not_allowed'))
    await drafts.recordVote(TENANT, first.id, 'ana', { ...vote, inFavor: 5, against: 5, seen: first.head })
    await expect(drafts.adopt(TENANT, first.id, 'ana')).rejects.toEqual(refused('needs_not_met'))
    await drafts.recordVote(TENANT, first.id, 'ana', { ...vote, inFavor: 6, against: 5, seen: first.head })
    await drafts.adopt(TENANT, first.id, 'ana')

    // From here it is two thirds, two weeks on; a draft saying otherwise waits for them as well.
    const second = await amend('Easier', (handbook) => {
      handbook.bylaws.changes = { noticeDays: 0, votes: { numerator: 1, denominator: 2, atLeast: false } }
    })
    await drafts.recordVote(TENANT, second.id, 'ana', { ...vote, inFavor: 10, against: 0, seen: second.head })
    await expect(drafts.adopt(TENANT, second.id, 'ana')).rejects.toEqual(refused('needs_not_met'))
    const { needs } = await drafts.progressOf((await drafts.findDraft(TENANT, second.id))!)
    expect(needs).toMatchObject([{ kind: 'notice', days: 14, met: false }, { kind: 'vote', passed: true, afterNotice: false, met: false }])
  })
})

describe('notice of a change to the bylaws', () => {
  const write = (id: string, text: string) =>
    on.drafts.editDraft(TENANT, id, 'ana', (handbook) => {
      const there = handbook.bylaws.articles.find(({ id }) => id === 'dues')
      if (there) there.sections[0].text = text
      else handbook.bylaws.articles.push({ id: 'dues', title: 'Dues', sections: [{ id: 'how-much', title: 'How much', text }] })
    })
  const draftNow = async (id: string) => (await on.drafts.findDraft(TENANT, id))!

  it('still counts once an officer says a change stays within it, and starts over otherwise', async () => {
    const { drafts } = on
    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'Dues' })
    await write(id, 'Dues are $30.')
    const first = await drafts.saveVersion(TENANT, id, 'ana', { message: 'Up by ten' })
    await drafts.askForReview(TENANT, id, 'ana')
    const told = (await draftNow(id)).announcedAt!
    await expect(drafts.ruleWithinNotice(TENANT, id, 'ana', first.id)).rejects.toEqual(refused('nothing_changed'))

    // Changed while it is in review, as it would be at the meeting.
    await write(id, 'Dues are $25.')
    const second = await drafts.saveVersion(TENANT, id, 'ana', { message: 'Up by five' })
    const changed = await draftNow(id)
    expect(changed).toMatchObject({ announcedCommit: second.id, priorCommit: first.id, scopeBy: null })
    expect(changed.announcedAt!.getTime()).toBeGreaterThan(told.getTime())
    expect((await drafts.announcedHandbook(changed))!.bylaws.articles.find(({ id }) => id === 'dues')!.sections[0].text).toBe('Dues are $30.')

    await expect(drafts.ruleWithinNotice(TENANT, id, 'lee', second.id)).rejects.toEqual(refused('not_allowed'))
    await expect(drafts.ruleWithinNotice(TENANT, id, 'sam', first.id)).rejects.toEqual(refused('changed_meanwhile'))
    // Only where the bylaws in force have it so. Where they say nothing of it, or that a change is voted on as it was sent, its notice has started over.
    const say = async (atMeeting: 'as-sent' | 'within') => {
      const { id: other } = await drafts.createDraft(TENANT, 'ana', { title: 'At the meeting' })
      await drafts.editDraft(TENANT, other, 'ana', (handbook) => void (handbook.bylaws.changes.atMeeting = atMeeting))
      await drafts.promote(TENANT, other, 'ana')
    }
    await expect(drafts.ruleWithinNotice(TENANT, id, 'sam', second.id)).rejects.toEqual(refused('as_sent'))
    await say('as-sent')
    await expect(drafts.ruleWithinNotice(TENANT, id, 'sam', second.id)).rejects.toEqual(refused('as_sent'))
    await say('within')
    await drafts.ruleWithinNotice(TENANT, id, 'sam', second.id)
    expect(await draftNow(id)).toMatchObject({ announcedAt: told, scopeBy: 'sam' })

    // Taken back and put in front of them again unchanged, it is what they were told of.
    await drafts.setState(TENANT, id, 'ana', 'open')
    await drafts.runChecks(TENANT, id)
    await drafts.askForReview(TENANT, id, 'ana')
    expect(await draftNow(id)).toMatchObject({ announcedAt: told, scopeBy: 'sam' })
    // Changed again, it is for somebody to say again.
    await write(id, 'Dues are $90.')
    await drafts.saveVersion(TENANT, id, 'ana', { message: 'Up by far more' })
    expect((await draftNow(id)).scopeBy).toBeNull()
  })

  it('a day to take effect is a part of what is agreed to', async () => {
    const { drafts } = on
    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'From next year' })
    const said = { title: 'From next year', summary: null, groups: [] }
    await write(id, 'Dues are $40.')
    const { id: head } = await drafts.saveVersion(TENANT, id, 'ana', { message: 'Dues' })
    await drafts.describeDraft(TENANT, id, 'ana', { ...said, effectiveOn: '2099-01-01' })
    await drafts.askForReview(TENANT, id, 'ana')
    await drafts.review(TENANT, id, 'sam', { verdict: 'approve', body: null, seen: head })
    expect((await drafts.progressOf(await draftNow(id))).needs).toContainEqual({ kind: 'effective', on: '2099-01-01', met: false })
    await expect(drafts.describeDraft(TENANT, id, 'ana', { ...said, effectiveOn: null })).rejects.toEqual(refused('in_review'))
    // Anything else about it can be said at any time, and leaves the day as it was.
    await drafts.describeDraft(TENANT, id, 'ana', { ...said, summary: 'So it starts with the year.' })
    await drafts.setState(TENANT, id, 'ana', 'open')
    expect((await drafts.progressOf(await draftNow(id))).reviews).toHaveLength(1)
    await drafts.describeDraft(TENANT, id, 'ana', { ...said, effectiveOn: null })
    expect((await drafts.progressOf(await draftNow(id))).reviews).toHaveLength(0)
    expect((await draftNow(id)).effectiveOn).toBeNull()
  })

  it('is sent by one button: that saves, checks and asks for review in one step, and sends what is changed after that', async () => {
    const { drafts } = on
    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'In one step' })
    await expect(drafts.sendForReview(TENANT, id, 'ana', 'Sent')).rejects.toEqual(refused('nothing_changed'))
    await write(id, 'Dues are $10.')
    await expect(drafts.sendForReview(TENANT, id, 'lee', 'Sent')).rejects.toEqual(refused('not_allowed'))
    await drafts.sendForReview(TENANT, id, 'ana', 'Sent')
    const sent = await draftNow(id)
    expect(sent).toMatchObject({ state: 'review', working: null })
    expect((await drafts.historyOf(sent)).map(({ message }) => message)).toContain('Sent')

    await write(id, 'Dues are $12.')
    expect((await draftNow(id)).working).not.toBeNull()
    await drafts.sendForReview(TENANT, id, 'ana', 'Sent')
    const again = await draftNow(id)
    expect(again).toMatchObject({ state: 'review', working: null })
    expect(again.head).not.toBe(sent.head)
    // Nothing new to send, and no harm in pressing it.
    await drafts.sendForReview(TENANT, id, 'ana', 'Sent')
    expect((await draftNow(id)).head).toBe(again.head)
  })
})

describe('promoting, while developing', () => {
  it('saves and adopts with nobody asked, and never in production', async () => {
    const { drafts } = on
    const draft = await drafts.createDraft(TENANT, 'ana', { title: 'Promoted' })
    await expect(drafts.promote(TENANT, draft.id, 'ana')).rejects.toEqual(refused('nothing_changed'))
    await drafts.editDraft(TENANT, draft.id, 'ana', (handbook) => {
      // The bylaws, which would take a vote of the members.
      handbook.bylaws.articles.push({ id: 'promoted', title: 'Promoted', sections: [{ id: 'words', title: 'Words', text: 'Said.' }] })
    })
    const before = (await drafts.inForce(TENANT)).adoption?.number ?? 0

    vi.stubEnv('NODE_ENV', 'production')
    expect(drafts.canPromote()).toBe(false)
    await expect(drafts.promote(TENANT, draft.id, 'ana')).rejects.toEqual(refused('not_allowed'))
    vi.unstubAllEnvs()
    await expect(drafts.promote(TENANT, draft.id, 'nobody')).rejects.toEqual(refused('not_allowed'))

    expect((await drafts.promote(TENANT, draft.id, 'ana'))?.number).toBe(before + 1)
    expect((await drafts.inForce(TENANT)).handbook.bylaws.articles.map(({ id }) => id)).toContain('promoted')
    await expect(drafts.promote(TENANT, draft.id, 'ana')).rejects.toEqual(refused('finished'))
  })

  it('does not put into force what the checks refuse', async () => {
    const { drafts } = on
    const draft = await drafts.createDraft(TENANT, 'ana', { title: 'Broken' })
    await drafts.editDraft(TENANT, draft.id, 'ana', (handbook) => {
      const policy = handbook.policies['borrowing-tools'] as PermissionPolicy
      policy.examples = policy.examples.map((example) => ({ ...example, expect: { allow: !example.expect.allow } }))
    })
    await expect(drafts.promote(TENANT, draft.id, 'ana')).rejects.toMatchObject({ code: 'checks_failed' })
  })
})

describe('a draft’s title', () => {
  it('follows what it settles of the checklist, while it is the one the checklist gave it', async () => {
    const { drafts } = on
    const { buildBasic, usualAnswers } = await import('@fairgarden/procedure/lib/handbook/basics')
    const { itemIn } = await import('@fairgarden/procedure/lib/handbook/checklist')
    const now = (await drafts.inForce(TENANT)).handbook
    const settle = (id: string) => (handbook: Parameters<typeof buildBasic>[0]) => {
      const { basic } = itemIn(handbook, id)!
      buildBasic(handbook, basic!, usualAnswers(basic!.questions))
    }
    // Started from an item, as the checklist starts one: named for it.
    const electing = itemIn(now, 'electing')!.title
    const draft = await drafts.createDraft(TENANT, 'ana', { title: electing, kind: 'checklist' })
    await drafts.editDraft(TENANT, draft.id, 'ana', settle('electing'))
    const titleOf = async (id: string) => (await drafts.findDraft(TENANT, id))!.title
    expect(await titleOf(draft.id)).toBe(electing)
    // Another item, and it says both.
    await drafts.editDraft(TENANT, draft.id, 'ana', settle('meetings'))
    expect(await titleOf(draft.id)).toBe(`${electing} and meetings`)
    await drafts.editDraft(TENANT, draft.id, 'ana', settle('committees'))
    expect(await titleOf(draft.id)).toBe(`${electing}, meetings and committees`)
    // A change that settles nothing new leaves it as it is.
    await drafts.editDraft(TENANT, draft.id, 'ana', () => undefined)
    expect(await titleOf(draft.id)).toBe(`${electing}, meetings and committees`)

    // One somebody wrote stays theirs, even where it is the same as the checklist would have it.
    const own = await drafts.createDraft(TENANT, 'ana', { title: electing })
    await drafts.editDraft(TENANT, own.id, 'ana', settle('electing'))
    await drafts.editDraft(TENANT, own.id, 'ana', settle('meetings'))
    expect(await titleOf(own.id)).toBe(electing)
    // And one the checklist named is theirs once they name it.
    await drafts.describeDraft(TENANT, draft.id, 'ana', { title: 'Officers and meetings', summary: null, groups: [] })
    expect((await drafts.findDraft(TENANT, draft.id))!.kind).toBeNull()
    await drafts.editDraft(TENANT, draft.id, 'ana', settle('grievances'))
    expect(await titleOf(draft.id)).toBe('Officers and meetings')
  })
})

describe('where what is in force disagrees with itself', () => {
  it('is being resolved in the draft that took it off the list, and not in one that never had it', async () => {
    const { drafts, people } = on
    const { checklistNow } = await import('@fairgarden/procedure/lib/checklist-page')
    const { reopenInconsistency, settleInconsistency } = await import('@fairgarden/procedure/lib/handbook/inconsistencies')
    const noted = {
      id: 'borrowing-age',
      title: 'How old a borrower has to be',
      question: 'Is it 18, or 21?',
      says: 'One section says 18; another says 21.',
      reading: 'The policy keeps to 18.',
      policies: ['borrowing-tools'],
    }
    // Started before it was noted, and so without it.
    const older = await drafts.createDraft(TENANT, 'ana', { title: 'Something else' })
    await drafts.editDraft(TENANT, older.id, 'ana', (handbook) => {
      handbook.organization.name = 'Maple Street Garden, as it is now'
    })
    const noting = await drafts.createDraft(TENANT, 'ana', { title: 'Noting it' })
    await drafts.editDraft(TENANT, noting.id, 'ana', (handbook) => {
      handbook.inconsistencies = [noted]
    })
    await drafts.promote(TENANT, noting.id, 'ana')

    const ana = await people.standingOf(TENANT, 'ana')
    expect((await checklistNow(SITE, ana)).inconsistencies).toEqual([{ inconsistency: noted, standing: 'open', href: '/inconsistencies#borrowing-age' }])

    const resolving = await drafts.createDraft(TENANT, 'ana', { title: noted.title })
    await drafts.editDraft(TENANT, resolving.id, 'ana', (handbook) => settleInconsistency(handbook, noted.id))
    expect((await checklistNow(SITE, ana)).inconsistencies).toEqual([
      { inconsistency: noted, standing: 'drafting', draft: noted.title, href: `/drafts/${resolving.id}/inconsistencies` },
    ])
    // Someone who does not work on it is shown the draft.
    const lee = await people.standingOf(TENANT, 'lee')
    expect((await checklistNow(SITE, lee)).inconsistencies[0].href).toBe(`/drafts/${resolving.id}`)

    // Not resolved after all: back as what it started from has it.
    const base = await drafts.baseHandbook((await drafts.findDraft(TENANT, resolving.id))!)
    await drafts.editDraft(TENANT, resolving.id, 'ana', (handbook) => reopenInconsistency(handbook, noted.id, base))
    expect((await checklistNow(SITE, ana)).inconsistencies.map(({ standing }) => standing)).toEqual(['open'])
  })
})

describe('a change that is underway', () => {
  it('is found by what it changes, and a draft nothing was done to is the one to go on in', async () => {
    const { drafts } = on
    const path = 'policies/borrowing-tools.json'
    const others = (await drafts.draftsChanging(TENANT, path)).map(({ id }) => id)
    const draft = await drafts.createDraft(TENANT, 'ana', { title: 'Changing “Borrowing tools”' })
    // Pressed again: the one there is, for whoever started it, by what it is called.
    expect((await drafts.untouchedDraft(TENANT, 'ana', draft.title))?.id).toBe(draft.id)
    expect(await drafts.untouchedDraft(TENANT, 'sam', draft.title)).toBeUndefined()
    expect(await drafts.untouchedDraft(TENANT, 'ana', 'Changing something else')).toBeUndefined()
    expect((await drafts.draftsChanging(TENANT, path)).map(({ id }) => id)).toEqual(others)

    // Something else is adopted meanwhile: it is still the one to go on in, from what is in force now.
    const other = await drafts.createDraft(TENANT, 'ana', { title: 'Something adopted meanwhile' })
    await drafts.editDraft(TENANT, other.id, 'ana', (handbook) => {
      handbook.organization.name = 'Maple Street Garden, a little later'
    })
    const latest = await drafts.promote(TENANT, other.id, 'ana')
    expect((await drafts.untouchedDraft(TENANT, 'ana', draft.title))?.id).toBe(draft.id)
    await drafts.catchUp(TENANT, draft.id, 'ana', {})
    expect(await drafts.findDraft(TENANT, draft.id)).toMatchObject({ base: latest?.commit, head: latest?.commit, working: null })
    expect((await drafts.untouchedDraft(TENANT, 'ana', draft.title))?.id).toBe(draft.id)

    await drafts.editDraft(TENANT, draft.id, 'ana', (handbook) => {
      handbook.policies['borrowing-tools'].purpose = 'So that nobody is hurt.'
    })
    expect((await drafts.draftsChanging(TENANT, path)).map(({ id }) => id)).toContain(draft.id)
    expect((await drafts.draftsChanging(TENANT, 'policies/no-such-policy.json')).map(({ id }) => id)).not.toContain(draft.id)
    // Something was done to it: the next press starts another.
    expect(await drafts.untouchedDraft(TENANT, 'ana', draft.title)).toBeUndefined()

    // All of what is underway at once, for a list of them: by the file, and this one only where it changed something.
    const all = await drafts.changesUnderway(TENANT)
    expect(all.get(path)?.map(({ id }) => id)).toContain(draft.id)
    expect([...all].filter(([, changing]) => changing.some(({ id }) => id === draft.id)).map(([file]) => file)).toEqual([path])

    await drafts.setState(TENANT, draft.id, 'ana', 'closed')
    expect((await drafts.draftsChanging(TENANT, path)).map(({ id }) => id)).toEqual(others)
  })
})
