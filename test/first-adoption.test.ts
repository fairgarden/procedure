import { beforeAll, describe, expect, it, vi } from 'vitest'
import { changesInWords } from '@fairgarden/procedure/lib/handbook/amending'
import { amendingBetween } from '@fairgarden/procedure/lib/handbook/amended'
import { byTheNumbers } from '@fairgarden/procedure/lib/handbook/by-the-numbers'
import { changesTold } from '@fairgarden/procedure/lib/handbook/changes'
import { daysAfter } from '@fairgarden/procedure/lib/handbook/dates'
import { bylawsText } from '@fairgarden/procedure/lib/handbook/document'
import { folderOf, handbookFromFolder, staleIn } from '@fairgarden/procedure/lib/handbook/folder'
import { changingTheBylaws } from '@fairgarden/procedure/lib/handbook/library/bylaws'
import { emptyHandbook, type BylawsChanges, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { bylawsMarkdown } from '@fairgarden/procedure/lib/handbook/pages'
import { wholeOf } from '@fairgarden/procedure/lib/handbook/text'
import { readWhole } from '@fairgarden/procedure/lib/handbook/whole-change'
import { partsBetween } from '@fairgarden/procedure/lib/lines'
import { asker } from './helpers/asking'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'
import { VOTING } from './helpers/voting'

/** Documents before and after the first adoption: what that takes, what they ask of every change after it, and one that was begun when a blank slate said something else. */

// eslint-disable-next-line react-hooks/rules-of-hooks -- no hook of React’s
const database = useDatabase()

let on: typeof import('@fairgarden/procedure/lib/drafts')
let outline: typeof import('@fairgarden/procedure/lib/forms/outline')
let people: typeof import('@fairgarden/procedure/lib/people')

const BEGINNING: BylawsChanges = { noticeDays: 14, votes: { numerator: 2, denominator: 3, atLeast: true } }
const MORE_THAN_HALF: BylawsChanges = { noticeDays: 0, votes: { numerator: 1, denominator: 2, atLeast: false } }
const RULE = 'bylaws/changes.json'
const TODAY = new Date().toISOString().slice(0, 10)

beforeAll(async () => {
  for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'FG_PROCEDURE_S3_BUCKET', 'VERCEL']) vi.stubEnv(name, '')
  vi.stubEnv('FG_PROCEDURE_EMBEDDED_S3_PORT', String(28000 + (process.pid % 1000)))
  on = await import('@fairgarden/procedure/lib/drafts')
  outline = await import('@fairgarden/procedure/lib/forms/outline')
  people = await import('@fairgarden/procedure/lib/people')
})

const begin = (tenant: string) =>
  Promise.all(['ana', 'sam'].map((sub) => people.rememberSignIn(tenant, { sub, email: `${sub}@example.com`, ...justNow(), name: sub, member: true, roles: ['officers'] })))

const members = (text: string) => (handbook: Handbook) => {
  outline.addArticle(handbook, 'Members').sections.push({ id: 'who', title: 'Who we are', text })
}

/** A draft that says this, saved. */
const written = async (tenant: string, title: string, ...changes: ((handbook: Handbook) => void)[]) => {
  const { id } = await on.createDraft(tenant, 'ana', { title })
  await on.editDraft(tenant, id, 'ana', (handbook) => void (handbook.organization.name = 'Maple Street Garden'))
  for (const change of changes) await on.editDraft(tenant, id, 'ana', change)
  await on.saveVersion(tenant, id, 'ana', { message: title })
  return id
}

const progress = async (tenant: string, id: string) => on.progressOf((await on.findDraft(tenant, id))!)

const votedOn = async (tenant: string, id: string, inFavor: number, against: number) =>
  on.recordVote(tenant, id, 'ana', { heldOn: TODAY, inFavor, against, abstained: 0, entitled: 20, minutes: null, seen: (await on.findDraft(tenant, id))!.head! })

const paths = ({ changed }: Awaited<ReturnType<typeof progress>>) => changed.map(({ path }) => path)

describe('the first adoption', () => {
  it('takes more for than against and no notice, whatever the documents ask of a change after it', async () => {
    const tenant = 'first.example'
    await begin(tenant)
    const id = await written(tenant, 'Bylaws', members('Anyone who gardens here.'))
    await on.askForReview(tenant, id, 'ana')
    const { needs, held } = await progress(tenant, id)
    // The name is the leadership's to look at, and not a matter of this.
    expect(needs.filter(({ kind }) => kind !== 'approvals')).toMatchObject([{ kind: 'vote', rule: MORE_THAN_HALF, met: false }])
    expect(held).toEqual({ heldTo: ['bylaws'], noticedOn: held.noticedOn, voteFrom: held.noticedOn })

    await votedOn(tenant, id, 5, 5)
    await expect(on.adopt(tenant, id, 'ana')).rejects.toMatchObject({ code: 'needs_not_met' })
    await votedOn(tenant, id, 6, 5)
    await on.adopt(tenant, id, 'ana')
    // It is no part of what they adopted: the next change is held to what that says.
    expect((await on.inForce(tenant)).handbook.bylaws.changes).toEqual(BEGINNING)
    const next = await written(tenant, 'Who we are', (handbook) => void (handbook.bylaws.articles[0].sections[0].text = 'Anyone who lives here.'))
    await on.askForReview(tenant, next, 'ana')
    await votedOn(tenant, next, 6, 5)
    expect((await progress(tenant, next)).needs).toMatchObject([
      { kind: 'notice', days: 14, met: false },
      { kind: 'vote', rule: BEGINNING, passed: false, met: false },
    ])
  })

  it.each([
    // 7:30 p.m. on the 3rd in New York, which is the 4th by the clock of a server.
    ['in the evening, as the draft has their time', 'evening.example', 'America/New_York', '2026-12-04T00:30:00Z', '2026-12-03', '2026-12-02'],
    // As from a browser that runs no scripts.
    ['in the evening, where nobody has said what time it is there', 'evening-somewhere.example', undefined, '2026-12-04T00:30:00Z', '2026-12-03', '2026-12-02'],
    // By then it is the 3rd everywhere, and the 4th in some places.
    ['in the morning, where nobody has', 'morning-somewhere.example', undefined, '2026-12-03T15:00:00Z', '2026-12-03', '2026-12-02'],
  ])('counts a vote on the day it was sent, and not the day before: %s', async (_, tenant, timeZone, sent, that, before) => {
    await begin(tenant)
    const id = await written(tenant, 'Bylaws', members('Anyone who gardens here.'), (handbook) => void (handbook.organization.timeZone = timeZone))
    await on.askForReview(tenant, id, 'ana')
    await database.pool.query('update procedure_drafts set review_at = $2, announced_at = $2 where tenant = $1', [tenant, sent])
    vi.useFakeTimers({ now: new Date(Date.parse(sent) + 45 * 60_000), toFake: ['Date'] })
    try {
      const { head } = (await on.findDraft(tenant, id))!
      const votes = (heldOn: string) => on.recordVote(tenant, id, 'ana', { heldOn, inFavor: 6, against: 5, abstained: 0, entitled: 20, minutes: null, seen: head! })
      const vote = async () => (await progress(tenant, id)).needs.find(({ kind }) => kind === 'vote')
      // These words were nobody's yet the day before.
      await votes(before)
      expect(await vote()).toMatchObject({ afterNotice: false, met: false })
      await votes(that)
      expect(await vote()).toMatchObject({ afterNotice: true, met: true })
      await on.adopt(tenant, id, 'ana')
      expect((await on.inForce(tenant)).handbook.bylaws.articles).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the first bylaws of a group that had something in force before', () => {
  const chapterFirst = async (tenant: string, ...more: ((handbook: Handbook) => void)[]) => {
    await begin(tenant)
    const id = await written(tenant, 'Tools', (handbook) => void outline.addChapter(handbook, 'Tools'), ...more)
    await on.askForReview(tenant, id, 'ana')
    await on.review(tenant, id, 'sam', { verdict: 'approve', body: null, seen: (await on.findDraft(tenant, id))!.head! })
    await on.adopt(tenant, id, 'ana')
  }
  const bylaws = async (tenant: string) => {
    const id = await written(tenant, 'Bylaws', members('Anyone who gardens here.'))
    await on.askForReview(tenant, id, 'ana')
    await votedOn(tenant, id, 6, 5)
    return id
  }
  const asTold = async (tenant: string, inFavor = 6, against = 5) => {
    const ask = await asker((await on.inForce(tenant)).handbook)
    const facts = { body: 'membership', present: 11, 'entire-body': 20, matters: ['bylaws'], 'votes-for': inFavor, 'votes-against': against, 'members-told': true, 'change-notice': 0, 'voted-as-sent': true }
    return ask('meetings.fairgarden.org/policies/enough-votes', facts)
  }

  it('are adopted as the first of all are, and what changes them after that takes what they say', async () => {
    const tenant = 'chapter-first.example'
    await chapterFirst(tenant)
    // By no rule of theirs, since they have none, and that is said with it.
    expect(await asTold(tenant)).toEqual({ allow: true, reasons: {}, missing: [], also: { unmet: {}, unsaid: {} }, silent: [], 'first-bylaws': true })
    expect(await asTold(tenant, 5, 5)).toMatchObject({ allow: false, reasons: { 'not-more-for': expect.any(String) }, 'first-bylaws': true })
    const id = await bylaws(tenant)
    const { needs, held } = await progress(tenant, id)
    expect(needs).toMatchObject([{ kind: 'vote', rule: MORE_THAN_HALF, passed: true, met: true }])
    expect(held).toEqual({ heldTo: ['bylaws'], noticedOn: held.noticedOn, voteFrom: held.noticedOn })
    await on.adopt(tenant, id, 'ana')

    const then = await asTold(tenant)
    expect(then).toMatchObject({ allow: false, also: { unmet: { 'amending-the-bylaws/notice': expect.stringContaining('14 days') } } })
    expect(then).not.toHaveProperty('first-bylaws')
    const next = await written(tenant, 'Who we are', (handbook) => void (handbook.bylaws.articles[0].sections[0].text = 'Anyone who lives here.'))
    await on.askForReview(tenant, next, 'ana')
    await votedOn(tenant, next, 6, 5)
    expect((await progress(tenant, next)).needs).toMatchObject([{ kind: 'notice', days: 14, met: false }, { kind: 'vote', rule: BEGINNING, passed: false }])
  })

  it('take what a policy says, where the group has one already', async () => {
    const tenant = 'policy-first.example'
    const policy = changingTheBylaws(BEGINNING)
    await chapterFirst(tenant, (handbook) => {
      handbook.policies[policy.id] = policy
      handbook.pnp.chapters[0].policies.push(policy.id)
    })
    expect(await asTold(tenant)).toMatchObject({ allow: false, also: { unmet: { 'amending-the-bylaws/notice': expect.stringContaining('14 days') } } })
    const id = await bylaws(tenant)
    const { needs, held } = await progress(tenant, id)
    expect(needs).toMatchObject([{ kind: 'notice', days: 14, met: false }, { kind: 'vote', rule: BEGINNING, passed: false }])
    expect(held.voteFrom).toBe(daysAfter(held.noticedOn!, 14))
  })
})

describe('how the bylaws change, in a draft', () => {
  const HOW = 'How the bylaws change'
  const garden = (...changes: ((handbook: Handbook) => void)[]) => {
    const handbook = emptyHandbook('Maple Street Garden')
    for (const change of changes) change(handbook)
    return handbook
  }
  const tools = (handbook: Handbook) => void outline.addChapter(handbook, 'Tools')
  const article = members('Anyone who gardens here.')
  const otherNumbers = (handbook: Handbook) => void (handbook.bylaws.changes = { noticeDays: 21, votes: { numerator: 3, denominator: 4, atLeast: true } })
  /** Every place that says what a draft changes, for that one thing: as a list, for Meetings, all of it as it reads, and line by line. */
  const said = async (before: Handbook, after: Handbook) => ({
    listed: changesTold(before, after).flatMap(({ path, change }) => (path === RULE ? [change] : [])),
    texts: amendingBetween(before, after).texts.flatMap(({ title, ...sides }) => (title === HOW ? [sides] : [])),
    whole: (await readWhole({ before, after })).texts.flatMap(({ title, change, before: was, after: is }) => (title === HOW ? [{ change, before: was, after: is }] : [])),
    lines: partsBetween(before, after).flatMap(({ path, whole, lines }) => (path === RULE ? [{ whole, lines: lines.length }] : [])),
  })
  const once = (after: string) => ({ listed: ['added'], texts: [{ before: null, after }], whole: [{ change: 'added', before: null, after }], lines: [{ whole: 'new', lines: 1 }] })
  const THEN = 'This is for every change once these bylaws are adopted.'
  const NOWHERE = { listed: [], texts: [], whole: [], lines: [] }

  it('is decided with the first article, and is there as a sentence, though nobody changed the numbers', async () => {
    const usual = `${THEN} ${changesInWords(BEGINNING)}`
    expect(usual).toContain('14 days before they vote. It is adopted when at least two-thirds of the votes cast are for it.')
    expect(await said(garden(), garden(article))).toEqual(once(usual))
    // What the group had before makes no difference, nor what a blank slate said once.
    expect(await said(garden(tools), garden(tools, article))).toEqual(once(usual))
    const asItWas = (handbook: Handbook) => void (handbook.bylaws.changes = structuredClone(MORE_THAN_HALF))
    expect(await said(garden(asItWas), garden(asItWas, article))).toEqual(once(`${THEN} ${changesInWords(MORE_THAN_HALF)}`))
    expect(wholeOf(garden(), garden(article), RULE, 'added')).toEqual({ text: usual, gone: false })
  })

  it('is there once where the numbers are changed as well, by hand or by the questions', async () => {
    expect(await said(garden(), garden(article, otherNumbers))).toEqual(once(`${THEN} A change is in front of the members for 21 days before they vote. It is adopted when at least 75% of the votes cast are for it. Someone who abstains takes part, and is neither for nor against.`))
    const asked = VOTING.usual()
    expect(await said(garden(), asked)).toEqual(once(`${THEN} ${changesInWords(asked.bylaws.changes)}`))
  })

  it('is in the group’s own word for whoever votes', async () => {
    const { texts } = await said(garden(), garden(article, ({ organization }) => void (organization.member = { one: 'gardener', many: 'gardeners' })))
    expect(texts[0].after).toContain('in front of the gardeners for 14 days')
  })

  it('is not there in one that comes after it, unless that changes it', async () => {
    const more = (handbook: Handbook) => void outline.addArticle(handbook, 'Meetings').sections.push({ id: 'when', title: 'When we meet', text: 'In the spring.' })
    expect(await said(garden(article), garden(article, more))).toEqual(NOWHERE)
    const changed = await said(garden(article), garden(article, more, otherNumbers))
    expect(changed).toMatchObject({ listed: ['changed'], texts: [{ before: expect.stringContaining('Notice: 14 days'), after: expect.stringContaining('Notice: 21 days') }] })
  })

  it('is not there in a chapter alone, which decides nothing of it, and goes with the last article', async () => {
    expect(await said(garden(), garden(tools))).toEqual(NOWHERE)
    expect(await said(garden(), garden(tools, otherNumbers))).toMatchObject({ listed: ['changed'], texts: [{ before: expect.stringContaining('Notice: 14 days') }] })
    const sentence = changesInWords(BEGINNING)
    expect(await said(garden(tools, article), garden(tools))).toMatchObject({ listed: ['removed'], texts: [{ before: sentence, after: null }], lines: [{ whole: 'gone' }] })
  })

  it('makes a version of what is voted on, that is another with other numbers', () => {
    const version = (after: Handbook) => amendingBetween(garden(), after).version
    expect(version(garden(article))).toBe(version(garden(article)))
    expect(version(garden(article, otherNumbers))).not.toBe(version(garden(article)))
  })
})

describe('what other apps are told of documents without bylaws', () => {
  it('is no rule on changing them, until there is an article', async () => {
    const handbook = emptyHandbook('Maple Street Garden')
    outline.addChapter(handbook, 'Tools')
    expect(byTheNumbers(handbook)).toBeUndefined()
    const file = [...folderOf(handbook)].find(([path]) => path.endsWith('changes.rego'))![1]
    expect(file).toContain('# title: "What it takes to change the bylaws, once there are any"')
    expect(file).toContain('no_bylaws_yet := true')
    expect(file).not.toContain('standard:')
    const facts = { 'votes-for': 6, 'votes-cast': 11, 'members-taking-part': 11, 'voting-members': 20, 'change-notice': 0, 'voted-as-sent': true }
    // Nothing is there to ask, as for anything that a group has not said.
    const without = await asker(handbook)
    expect(() => without('procedure.fairgarden.org/policies/amending-the-bylaws', facts)).toThrow('is not valid in this instance')

    members('Anyone who gardens here.')(handbook)
    expect(byTheNumbers(handbook)).toBeDefined()
    expect([...folderOf(handbook)].find(([path]) => path.endsWith('changes.rego'))![1]).not.toContain('no_bylaws_yet')
    expect((await asker(handbook))('procedure.fairgarden.org/policies/amending-the-bylaws', facts)).toMatchObject({ allow: false })
  })
})

describe('new documents', () => {
  it('begin with two weeks’ notice and two-thirds of the votes for a change to the bylaws, and say so', async () => {
    const tenant = 'new.example'
    await begin(tenant)
    expect(emptyHandbook().bylaws.changes).toEqual(BEGINNING)
    expect(changesInWords(emptyHandbook().bylaws.changes)).toMatchInlineSnapshot(`"A change is in front of the members for 14 days before they vote. It is adopted when at least two-thirds of the votes cast are for it. Someone who abstains takes part, and is neither for nor against."`)
    const id = await written(tenant, 'Bylaws', members('Anyone who gardens here.'))
    // They decide that with this vote, so it is among what the draft changes.
    expect((await progress(tenant, id)).changed.filter(({ path }) => path === RULE)).toEqual([{ path: RULE, change: 'added' }])
  })

  it('say it only once there are bylaws to change', () => {
    const handbook = emptyHandbook('Maple Street Garden')
    outline.addChapter(handbook, 'Tools')
    const said = (of: Handbook) => [bylawsMarkdown(of), bylawsText(of), ...[...folderOf(of)].flatMap(([file, text]) => (file.endsWith('.md') ? [text] : []))].join('\n')
    expect(said(handbook)).not.toMatch(/two-thirds|14 days|How these bylaws change/)
    // The numbers are kept all the same, and read back.
    expect(handbookFromFolder(folderOf(handbook)).bylaws).toEqual({ articles: [], changes: BEGINNING })
    // A folder from before still has the page. It is read as it was, and said to be left over.
    const folder = new Map([...folderOf(handbook), ['bylaws/page.md', '# Bylaws\n\n---\n\n1. [Article 1: How these bylaws change](./changes/page.md)\n'], ['bylaws/changes/page.md', '# Article 1: How these bylaws change\n\nAs it was.\n']])
    expect(handbookFromFolder(folder).bylaws).toEqual({ articles: [], changes: BEGINNING })
    expect(staleIn(folder)).toEqual(['bylaws/changes/page.md', 'bylaws/page.md'])
    members('Anyone who gardens here.')(handbook)
    expect(said(handbook)).toContain('How these bylaws change')
  })
})

describe('a first draft from when a blank slate said more than half', () => {
  const asItWas = (handbook: Handbook) => void (handbook.bylaws.changes = structuredClone(MORE_THAN_HALF))

  it('keeps that, and it is no change of its own', async () => {
    const tenant = 'under-way.example'
    await begin(tenant)
    const id = await written(tenant, 'Tools', asItWas, (handbook) => void outline.addChapter(handbook, 'Tools'))
    // Nothing of the bylaws is changed by it, so nothing of them is voted on.
    const before = await progress(tenant, id)
    expect(paths(before)).not.toContain(RULE)
    expect(before.touched.bylaws).toBe(false)

    await on.editDraft(tenant, id, 'ana', members('Anyone who gardens here.'))
    await on.saveVersion(tenant, id, 'ana', { message: 'Members' })
    await on.askForReview(tenant, id, 'ana')
    await votedOn(tenant, id, 6, 5)
    await on.adopt(tenant, id, 'ana')
    expect((await on.inForce(tenant)).handbook.bylaws.changes).toEqual(MORE_THAN_HALF)
    // Nor is it said of the first version, once it is in force.
    const adopted = await on.changeOf((await on.findDraft(tenant, id))!)
    expect(adopted!.before.bylaws.changes).toEqual(MORE_THAN_HALF)
  })

  it('leaves what another that was adopted first says of it', async () => {
    const tenant = 'overtaken.example'
    await begin(tenant)
    const behind = await written(tenant, 'Tools', asItWas, (handbook) => void outline.addChapter(handbook, 'Tools'))
    const first = await written(tenant, 'Bylaws', members('Anyone who gardens here.'))
    await on.askForReview(tenant, first, 'ana')
    await votedOn(tenant, first, 6, 5)
    await on.adopt(tenant, first, 'ana')

    const { merged, conflicts } = await progress(tenant, behind)
    expect(conflicts).toEqual([])
    expect(merged.bylaws.changes).toEqual(BEGINNING)
    await on.catchUp(tenant, behind, 'ana', {})
    const caughtUp = await on.draftHandbook((await on.findDraft(tenant, behind))!)
    expect(caughtUp.bylaws.changes).toEqual(BEGINNING)
    expect(caughtUp.pnp.chapters.map(({ title }) => title)).toEqual(['Tools'])
  })
})
