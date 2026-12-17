import { describe, expect, it } from 'vitest'
import { buildBasic, BASICS, readAnswers, usualAnswers } from '@fairgarden/procedure/lib/handbook/basics'
import { changedFiles, filesOf, handbookOf, pathOf, treeOf, WRITTEN } from '@fairgarden/procedure/lib/handbook/files'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { mergeHandbooks } from '@fairgarden/procedure/lib/handbook/merge'
import { emptyHandbook, type Handbook, type StatementPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { answeredAs } from '@fairgarden/procedure/lib/handbook/questions'
import { addStarter, buildStarter, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { countOf, keyOf, keysToKeep, takeUpdate, updatesIn } from '@fairgarden/procedure/lib/handbook/updates'
import { digestOfThing } from '@fairgarden/procedure/lib/handbook/written'
import { answering } from './helpers/answering'

/** What has been improved in what a group's documents were written from is offered to them, and only that: never what they changed themselves. */

const LEADING = BASICS.find(({ id }) => id === 'leading')!
const ACTING = 'acting_between_meetings'
const PATH = pathOf('policies', ACTING)

/** Documents with who acts between meetings written, as the basic writes it now. */
const led = (): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  buildBasic(handbook, LEADING, usualAnswers(LEADING.questions))
  return handbook
}
const acting = (handbook: Handbook) => handbook.policies[ACTING] as StatementPolicy

/** As an earlier release of the basic wrote it: three of its members could call the committee together. */
const older = (handbook: Handbook): Handbook => {
  const policy = acting(handbook)
  for (const term of policy.terms ?? []) {
    if (term.type === 'choice') for (const choice of term.choices) choice.label = choice.label.replace('two of its members', 'three of its members')
  }
  handbook.written = { ...handbook.written, [PATH]: { by: 'basic:leading', digest: digestOfThing(policy) } }
  return handbook
}

describe('what a basic or an example wrote', () => {
  it('is noted as it writes, and is nothing to look over while it would write the same', () => {
    const handbook = led()
    expect(handbook.written?.[PATH]).toEqual({ by: 'basic:leading', digest: digestOfThing(handbook.policies[ACTING]) })
    expect(updatesIn(handbook)).toEqual([])
  })

  it('is noted for an example, whether it was answered or taken as it is', () => {
    const asked = STARTERS.find(({ id }) => id === 'monthly_meeting')!
    const built = emptyHandbook('Test')
    buildStarter(built, asked, answering(asked.questions!))
    expect(built.written?.[pathOf('procedures', 'holding_the_monthly_meeting')]).toMatchObject({ by: 'starter:monthly_meeting' })
    const added = emptyHandbook('Test')
    addStarter(added, 'records')
    expect(Object.values(added.written ?? {}).map(({ by }) => by)).toContain('starter:records')
    expect(updatesIn(built)).toEqual([])
    expect(updatesIn(added)).toEqual([])
  })

  it('is nothing to look over in a whole first draft, as it is written', () => {
    const handbook = emptyHandbook()
    writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple', purpose: 'To garden' }))
    expect(updatesIn(handbook)).toEqual([])
  })
})

describe('an improvement to a basic', () => {
  it('is offered where nobody changed what it wrote, and taken as it would be written now', () => {
    const handbook = older(led())
    const [update] = updatesIn(handbook)
    expect(update).toMatchObject({ by: 'basic:leading', asked: 'checklist/leading', questions: [] })
    expect(update.things).toEqual([expect.objectContaining({ path: PATH, edited: 'no' })])
    expect(countOf(updatesIn(handbook))).toBe(1)
    expect(takeUpdate(handbook, PATH)).toBe(true)
    expect(JSON.stringify(acting(handbook))).toContain('two of its members')
    expect(updatesIn(handbook)).toEqual([])
  })

  it('says so where the group changed it since, and where that cannot be told', () => {
    const changed = older(led())
    acting(changed).purpose = 'Our own reason.'
    expect(updatesIn(changed)[0].things[0].edited).toBe('yes')
    const unknown = older(led())
    delete unknown.written
    expect(updatesIn(unknown)[0].things[0].edited).toBe('unknown')
  })

  it('is never what the group changed by itself', () => {
    const handbook = led()
    acting(handbook).purpose = 'Our own reason.'
    expect(updatesIn(handbook)).toEqual([])
  })

  it('is not offered again once the group keeps theirs, until there is something newer', () => {
    const handbook = older(led())
    const kept = new Set(keysToKeep(updatesIn(handbook), ['keep', PATH]))
    expect([...kept]).toEqual([keyOf.thing(PATH, updatesIn(handbook)[0].things[0].next)])
    expect(updatesIn(handbook, kept)).toEqual([])
    // Something newer still is offered again.
    acting(handbook).notes = 'Something else again.'
    handbook.written![PATH].digest = digestOfThing(acting(handbook))
    expect(updatesIn(handbook, new Set(['policies/acting_between_meetings.json@not-this-one']))).toHaveLength(1)
  })
})

describe('a question asked since the group answered', () => {
  const MEETINGS = BASICS.find(({ id }) => id === 'meetings')!
  const answered = (): Handbook => {
    const handbook = emptyHandbook('Test')
    buildBasic(handbook, MEETINGS, usualAnswers(MEETINGS.questions))
    // As if `special` had come later: there is no answer of theirs to it.
    const { special: _new, ...said } = handbook.answers!.meetings
    handbook.answers = { ...handbook.answers, meetings: said }
    return handbook
  }

  it('is offered, and marked where the questions are asked again', () => {
    const handbook = answered()
    expect(updatesIn(handbook)).toEqual([expect.objectContaining({ by: 'basic:meetings', things: [], questions: [expect.objectContaining({ id: 'special' })] })])
    const asked = answeredAs(MEETINGS.questions, handbook.answers!.meetings)
    expect(asked.filter(({ fresh }) => fresh).map(({ id }) => id)).toEqual(['special'])
  })

  it('is not offered again once its usual answer is kept, nor once it is answered', () => {
    const handbook = answered()
    const kept = new Set(keysToKeep(updatesIn(handbook), ['usual', 'basic:meetings']))
    expect(updatesIn(handbook, kept)).toEqual([])
    buildBasic(handbook, MEETINGS, readAnswers(MEETINGS.questions, (id) => handbook.answers!.meetings[id]))
    expect(updatesIn(handbook)).toEqual([])
  })
})

describe('what wrote what', () => {
  it('is kept with the documents, and is never a change to them', () => {
    const before = led()
    const after = older(led())
    expect(handbookOf(filesOf(after)).written).toEqual(after.written)
    after.written![PATH].digest = 'something else'
    expect(treeOf(filesOf(before))[WRITTEN]).not.toBe(treeOf(filesOf(after))[WRITTEN])
    expect(changedFiles(treeOf(filesOf(before)), treeOf(filesOf(older(led()))))).toEqual([expect.objectContaining({ path: PATH })])
    expect(changedFiles(treeOf(filesOf(older(led()))), treeOf(filesOf(after)))).toEqual([])
  })

  it('never stands in the way of bringing a draft up to date', () => {
    const base = led()
    const [mine, theirs] = [led(), led()]
    mine.written![PATH].digest = 'mine'
    theirs.written![PATH].digest = 'theirs'
    expect(mergeHandbooks(base, mine, theirs).conflicts).toEqual([])
  })
})
