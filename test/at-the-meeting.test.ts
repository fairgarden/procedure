import { describe, expect, it } from 'vitest'
import { AMENDING, canChangeAtMeeting, sameChanges, saidAtMeeting, WITHIN } from '@fairgarden/procedure/lib/handbook/amending'
import { buildBasic } from '@fairgarden/procedure/lib/handbook/basics'
import { CHANGING_THE_BYLAWS_BASIC } from '@fairgarden/procedure/lib/handbook/basics/documents'
import { check } from '@fairgarden/procedure/lib/handbook/checks'
import { beyond, heldTo, withDecided } from '@fairgarden/procedure/lib/handbook/correcting'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { keepInStep, stepOf } from '@fairgarden/procedure/lib/handbook/in-step'
import { changingTheBylaws } from '@fairgarden/procedure/lib/handbook/library/bylaws'
import { CHANGING_A_DECISION } from '@fairgarden/procedure/lib/handbook/library/order'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { handbookToRego } from '@fairgarden/procedure/lib/handbook/rego'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { askedOfAValueIn, wordsAskedOf } from '@fairgarden/procedure/lib/handbook/word-for-word'
import { runOpa, withFiles } from './handbook/fixtures'
import { answering, type Given } from './helpers/answering'
import { asker } from './helpers/asking'

/** Whether the words of a change to the bylaws can still be changed at the meeting: asked, kept, said in words and in Rego, and gone by. */

const garden = (answers?: Given): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  if (answers) buildBasic(handbook, CHANGING_THE_BYLAWS_BASIC, answering(CHANGING_THE_BYLAWS_BASIC.questions, answers))
  return handbook
}
const rule = (handbook: Handbook) => handbook.policies[AMENDING] as PermissionPolicy
const asks = (handbook: Handbook) => rule(handbook).requirements.map(({ id }) => id)
const amendingProblems = (handbook: Handbook) => problemsIn(handbook).filter(({ code }) => code.startsWith('bylaws-changes'))

/** One from before anybody was asked: the numbers say nothing of the meeting, and the words are those given. */
const notAsked = (notes?: string): Handbook => {
  const handbook = garden({})
  delete handbook.bylaws.changes.atMeeting
  handbook.policies[AMENDING] = { ...changingTheBylaws(handbook.bylaws.changes), ...(notes ? { notes } : {}) }
  return handbook
}

describe('the question, as it is asked', () => {
  it('is not folded away, and is answered with no until somebody says otherwise', () => {
    const question = CHANGING_THE_BYLAWS_BASIC.questions.find(({ id }) => id === 'at-meeting')!
    expect(question).toMatchObject({ label: 'Can the words of a change still be changed at the meeting?', value: 'as-sent' })
    expect(question.more).toBeUndefined()
  })

  it('is kept with the numbers, and said in the rule the members read, by each answer', () => {
    const [no, yes] = [garden({}), garden({ 'at-meeting': 'within' })]
    expect(no.bylaws.changes.atMeeting).toBe('as-sent')
    expect(asks(no)).toContain('as-sent')
    expect(rule(no).notes).not.toContain(WITHIN)
    expect(yes.bylaws.changes.atMeeting).toBe('within')
    expect(asks(yes)).not.toContain('as-sent')
    expect(rule(yes).notes).toContain(WITHIN)
    expect([no, yes].map(canChangeAtMeeting)).toEqual([false, true])
    for (const handbook of [no, yes]) expect(amendingProblems(handbook)).toEqual([])
  })

  it('is read back from what is there, so the checklist shows what counts now', () => {
    const read = (handbook: Handbook) => CHANGING_THE_BYLAWS_BASIC.reads?.(handbook)
    expect(read(garden({ 'at-meeting': 'within' }))).toEqual({ 'at-meeting': 'within' })
    expect(read(garden({}))).toEqual({ 'at-meeting': 'as-sent' })
    expect(read(notAsked())).toEqual({ 'at-meeting': 'as-sent' })
    expect(read(notAsked(WITHIN))).toEqual({ 'at-meeting': 'within' })
  })
})

describe('documents nobody was asked in', () => {
  it('go by what their bylaws say, and by the words as they were sent where those say nothing', () => {
    expect(saidAtMeeting(notAsked())).toBeUndefined()
    expect(canChangeAtMeeting(notAsked())).toBe(false)
    expect(canChangeAtMeeting(emptyHandbook())).toBe(false)
    expect(canChangeAtMeeting(notAsked('Any member can propose a change. At the meeting it can be changed, as long as that goes no further than what was sent out.'))).toBe(true)
    expect(canChangeAtMeeting(notAsked('An amendment to it is in order within the scope of the notice.'))).toBe(true)
    // One that says it cannot is no yes, for having the same words in it.
    for (const no of [
      'It cannot be changed at the meeting, not even within the scope of the notice.',
      'No amendment within the scope of notice is allowed.',
      'Amendments within the scope of notice are not in order.',
      'Without notice, nothing within the scope of the notice may be amended.',
      'A change may never be amended there, within the scope of the notice or beyond it.',
      'Neither the words nor the numbers may be changed there, within the scope of the notice.',
      // It says nothing of how far.
      'Members may amend it on the floor by a majority.',
      // Whoever wrote it knows, and a program can't tell a limit from a no.
      'Changes at the meeting are in order only if they do not go beyond what was announced.',
      'It may be amended at the meeting, though no further than what was announced, and not at all in the last ten minutes.',
    ]) expect(canChangeAtMeeting(notAsked(no)), no).toBe(false)
    for (const yes of [
      'The motion may be amended at the meeting, but only within the scope of notice.',
      'It may be amended within the scope of the notice given.',
      'It can be changed there, no further than what was sent.',
    ]) expect(canChangeAtMeeting(notAsked(yes)), yes).toBe(true)
  })

  it('say so in the bylaws themselves, whoever wrote those', () => {
    const handbook = notAsked()
    const section = handbook.bylaws.articles.flatMap(({ sections }) => sections).find(({ policy }) => policy === AMENDING)!
    section.text = 'Our members may amend a proposed change, provided the amendment goes no further than what was announced.'
    expect(canChangeAtMeeting(handbook)).toBe(true)
    // An answer comes before the words around it.
    handbook.bylaws.changes.atMeeting = 'as-sent'
    expect(canChangeAtMeeting(handbook)).toBe(false)
  })

  it('are not said to be answered by a number that is changed in them', () => {
    const handbook = notAsked()
    const before = stepOf(handbook)
    handbook.bylaws.changes.noticeDays = 21
    keepInStep(handbook, before)
    expect(handbook.bylaws.changes.atMeeting).toBeUndefined()
    expect(asks(handbook)).not.toContain('as-sent')
    expect(amendingProblems(handbook)).toEqual([])
  })
})

describe('an answer that is changed', () => {
  it('is another in the rule as well, and leaves what the group wrote', () => {
    const handbook = garden({})
    rule(handbook).purpose = 'Our own reason.'
    const answer = (atMeeting: 'as-sent' | 'within') => {
      const before = stepOf(handbook)
      handbook.bylaws.changes.atMeeting = atMeeting
      keepInStep(handbook, before)
    }
    answer('within')
    expect(asks(handbook)).not.toContain('as-sent')
    expect(rule(handbook)).toMatchObject({ purpose: 'Our own reason.', notes: expect.stringContaining(WITHIN) })
    answer('as-sent')
    expect(asks(handbook)).toContain('as-sent')
    expect(rule(handbook).notes).not.toContain(WITHIN)
    expect(amendingProblems(handbook)).toEqual([])
  })

  it('is another answer only where both gave one', () => {
    const { changes } = garden({}).bylaws
    const { atMeeting: _none, ...silent } = changes
    expect(sameChanges(changes, { ...changes, atMeeting: 'within' })).toBe(false)
    expect(sameChanges(changes, silent)).toBe(true)
  })
})

describe('the rule, asked by a program', () => {
  const STANDARD = 'procedure.fairgarden.org/policies/amending-the-bylaws'
  const counted = { 'change-notice': 21, 'votes-for': 12, 'votes-cast': 12 }

  it('holds each of its examples in the Rego alone, by either answer', async () => {
    for (const handbook of [garden({}), garden({ 'at-meeting': 'within' }), garden({ 'without-notice': 'most', of: 'present', quorum: 'half' }), notAsked()]) {
      expect((await check(handbook)).report.passed).toBe(true)
      await withFiles(handbookToRego(handbook), async (dir) => {
        const { stdout } = await runOpa(['test', '--format', 'json', dir])
        const tested = JSON.parse(stdout) as { name: string; fail?: boolean; error?: unknown }[]
        expect(tested.filter(({ fail, error }) => fail || error).map(({ name }) => name)).toEqual([])
        expect(tested.length).toBeGreaterThanOrEqual(rule(handbook).examples.length)
      })
    }
  })

  it('is a no for other words than were sent, however many are for it', async () => {
    const ask = await asker(garden({}))
    expect(ask(STANDARD, { ...counted, 'voted-as-sent': true })).toMatchObject({ allow: true })
    const other = ask(STANDARD, { ...counted, 'voted-as-sent': false })
    expect(other).toMatchObject({ allow: false, missing: [] })
    expect(Object.keys(other.reasons!)).toEqual(['as-sent'])
    // One that does not say which it was is told that it has to.
    expect(ask(STANDARD, counted)).toMatchObject({ allow: false, missing: ['voted-as-sent'] })
  })

  it('asks nothing of it where its words can be changed there, or nobody has said', async () => {
    for (const handbook of [garden({ 'at-meeting': 'within' }), notAsked()]) {
      const ask = await asker(handbook)
      expect(ask(STANDARD, counted)).toMatchObject({ allow: true, missing: [] })
      expect(ask(STANDARD, { ...counted, 'voted-as-sent': false })).toMatchObject({ allow: true })
    }
  })
})

describe('what has to be out word for word before a meeting', () => {
  const changed = (before: Handbook, change: (handbook: Handbook) => void): Handbook => {
    const after = structuredClone(before)
    change(after)
    return after
  }
  const naming = (handbook: Handbook) => void (handbook.bylaws.articles[1].sections[0].text = 'Other words.')
  /** A policy in a chapter of its own, that the members adopt. */
  const bulbs = (handbook: Handbook) => {
    handbook.policies.bulbs = { id: 'bulbs', title: 'Bulbs', topic: 'spaces', kind: 'statement', text: 'Bulbs are dug up in June.' }
    handbook.pnp.chapters.push({ id: 'garden', title: 'The garden', adoptedBy: 'membership', policies: ['bulbs'], procedures: [] })
  }

  it('is the bylaws, always, with whether they can still be changed there', () => {
    for (const [answers, within] of [[{}, false], [{ 'at-meeting': 'within' }, true]] as const) {
      const handbook = garden(answers)
      expect(wordsAskedOf(handbook, changed(handbook, naming))).toEqual({ bylaws: true, wordForWord: true, within })
      expect(askedOfAValueIn(handbook)(AMENDING)).toEqual({ bylaws: true, heldTo: ['bylaws'], wordForWord: true, within })
    }
  })

  it('goes by the bylaws in force, not by those that a change would make', () => {
    const handbook = garden({})
    expect(wordsAskedOf(handbook, changed(handbook, (after) => void (after.bylaws.changes.atMeeting = 'within')))).toMatchObject({ within: false })
  })

  it('is what else the members adopt, where their own rule has nothing pass without notice, and nothing where more of them is enough', () => {
    const handbook = garden({})
    bulbs(handbook)
    handbook.policies[CHANGING_A_DECISION.id] = structuredClone(CHANGING_A_DECISION)
    const later = (from: Handbook) => changed(from, ({ policies }) => void Object.assign(policies.bulbs, { text: 'Bulbs are dug up in July.' }))
    expect(wordsAskedOf(handbook, later(handbook))).toEqual({ bylaws: false, wordForWord: false })
    expect(askedOfAValueIn(handbook)('bulbs')).toMatchObject({ bylaws: false, wordForWord: false })
    // The same rule, with nothing that does without having told them.
    const strict = changed(handbook, ({ policies }) => {
      const { requirements } = policies[CHANGING_A_DECISION.id] as PermissionPolicy
      delete requirements.find(({ id }) => id === 'told')!.unless
    })
    expect(wordsAskedOf(strict, later(strict))).toEqual({ bylaws: false, wordForWord: true, within: false })
    expect(askedOfAValueIn(strict)('bulbs')).toMatchObject({ wordForWord: true, within: false })
    // What they never decided, they go back on nothing with.
    const { bulbs: _none, ...rest } = strict.policies
    const none = { ...strict, policies: rest, pnp: { ...strict.pnp, chapters: strict.pnp.chapters.slice(0, -1) } }
    expect(wordsAskedOf(none, changed(none, bulbs))).toEqual({ bylaws: false, wordForWord: false })
  })
})

describe('what a correction may change', () => {
  const before = garden({})
  const after = structuredClone(before)
  for (const [id, text] of [['bulbs', 'Bulbs are dug up in June.'], ['hoses', 'Hoses are rolled up.']] as const) before.policies[id] = { id, title: id, topic: 'spaces', kind: 'statement', text }
  Object.assign(after.policies, structuredClone({ bulbs: before.policies.bulbs, hoses: before.policies.hoses }))
  Object.assign(after.policies.bulbs, { text: 'Bulbs are dug up in July.' })
  const corrected = (change: (handbook: Handbook) => void) => {
    const handbook = structuredClone(after)
    change(handbook)
    return { before: after, after: handbook }
  }

  it('is what the decision changed, and nothing beside it', () => {
    const only = corrected(({ policies }) => void Object.assign(policies.bulbs, { text: 'Bulbs are dug up in August.' }))
    expect(beyond([{ before, after }], only)).toEqual([])
    const more = corrected(({ policies }) => {
      Object.assign(policies.bulbs, { text: 'Bulbs are dug up in August.', purpose: 'So that they keep.' })
      Object.assign(policies.hoses, { text: 'Hoses stay out.' })
    })
    expect(beyond([{ before, after }], more)).toEqual(['bulbs', 'hoses'])
  })

  it('is all of what the decision wrote', () => {
    const wrote = { before: garden({}), after }
    expect(beyond([wrote], corrected(({ policies }) => void Object.assign(policies.hoses, { title: 'Hoses', text: 'Hoses stay out.' })))).toEqual([])
  })

})

describe('what was decided, and what a draft says of it', () => {
  const before = garden({})
  for (const [id, text] of [['bulbs', 'Bulbs are dug up in June.'], ['hoses', 'Hoses are rolled up.'], ['gate', 'The gate is closed at dusk.']] as const) before.policies[id] = { id, title: id, topic: 'spaces', kind: 'statement', text }
  const saying = (from: Handbook, texts: Record<string, string>) => {
    const handbook = structuredClone(from)
    for (const [id, text] of Object.entries(texts)) Object.assign(handbook.policies[id], { text })
    return handbook
  }
  const decided = { before, after: saying(before, { bulbs: 'Bulbs are dug up in July.', hoses: 'Hoses stay out.' }) }
  const [bulbs, hoses, gate] = ['bulbs', 'hoses', 'gate'].map((id) => `policies/${id}.json`)

  it('is all of it, or it is not that', () => {
    const all = heldTo(decided, { before, after: decided.after }, { alone: true })
    expect(all).toMatchObject({ is: true, besides: false, otherwise: [] })
    expect(all.as.toSorted()).toEqual([bulbs, hoses])
    for (const alone of [true, false]) {
      // Half of it says what they decided nowhere else.
      const half = heldTo(decided, { before, after: saying(before, { bulbs: 'Bulbs are dug up in July.' }) }, { alone })
      expect(half).toMatchObject({ is: false, as: [bulbs], otherwise: [hoses] })
      expect(half.decided!.policies.hoses).toMatchObject({ text: 'Hoses stay out.' })
      expect(heldTo(decided, { before, after: saying(decided.after, { bulbs: 'Bulbs are dug up in May.' }) }, { alone })).toMatchObject({ is: false, as: [hoses], otherwise: [bulbs] })
    }
  })

  it('is nothing else, where the minutes put right what is in force', () => {
    const more = { before, after: saying(decided.after, { gate: 'The gate stays open.' }) }
    expect(heldTo(decided, more, { alone: true })).toMatchObject({ is: false, otherwise: [gate] })
    // A decision can need more with it, which is for whoever approves that.
    expect(heldTo(decided, more, { alone: false })).toMatchObject({ is: true, besides: true, otherwise: [] })
  })

  it('is that on top of whatever was adopted since', () => {
    const since = saying(before, { gate: 'The gate stays open.', bulbs: 'Bulbs are dug up in July.' })
    expect(heldTo(decided, { before: since, after: saying(since, { hoses: 'Hoses stay out.' }) }, { alone: true })).toMatchObject({ is: true, otherwise: [] })
    // What came since and was undone with it is somebody else's.
    expect(heldTo(decided, { before: since, after: decided.after }, { alone: true })).toMatchObject({ is: false, otherwise: [gate] })
  })

  it('is as somebody chose it, where something else came to the same words, and says which that is', () => {
    const since = saying(before, { bulbs: 'Bulbs stay in.' })
    const chose = heldTo(decided, { before: since, after: saying(since, { hoses: 'Hoses stay out.' }) }, { alone: true })
    expect(chose).toMatchObject({ is: true, as: [hoses], otherwise: [bulbs] })
    expect(chose.decided!.policies.bulbs).toMatchObject({ text: 'Bulbs are dug up in July.' })
    // The one or the other, and nothing that is neither.
    expect(heldTo(decided, { before: since, after: saying(since, { hoses: 'Hoses stay out.', bulbs: 'Bulbs are dug up in May.' }) }, { alone: true })).toMatchObject({ is: false, otherwise: [bulbs] })
  })

  it('is put back into a draft, with whatever else is in it left, or with nothing else', () => {
    const other = { before, after: saying(before, { bulbs: 'Bulbs are dug up in May.', gate: 'The gate stays open.' }) }
    expect(withDecided(decided, other, { alone: false }).policies).toEqual(saying(decided.after, { gate: 'The gate stays open.' }).policies)
    expect(withDecided(decided, other, { alone: true }).policies).toEqual(decided.after.policies)
  })
})
