import { describe, expect, it } from 'vitest'
import { check } from '@fairgarden/procedure/lib/handbook/checks'
import { canMakeOwn, changedFrom, follow, holderOf, makeOwn, readPasted, readSent, stopFollowing, takeOver, UnreadableError, type Sent } from '@fairgarden/procedure/lib/handbook/inherit'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { addStarter } from '@fairgarden/procedure/lib/handbook/starters'
import { addChapter } from '@fairgarden/procedure/lib/forms/outline'

/** Another organization, with a rule for deciding in its bylaws, and tools in its P&P. */
const another = (name: string): Handbook => {
  const handbook = emptyHandbook(name)
  for (const id of ['monthly_meeting', 'good_standing', 'tools']) addStarter(handbook, id)
  return handbook
}
const sent = (handbook: Handbook, version = 3): Sent => readSent(JSON.stringify({ kind: 'Handbook', metadata: { version }, spec: handbook }))
const codes = async (handbook: Handbook) => (await check(handbook)).report.problems.filter(({ level }) => level === 'error').map(({ code }) => code)

describe('documents that were sent', () => {
  it('are read whole, or not at all', () => {
    expect(sent(another('Maple'))).toMatchObject({ name: 'Maple', version: 3 })
    for (const text of ['', 'null', '{}', '{"kind":"Handbook"}', '{"kind":"Handbook","spec":{"policies":[]}}', JSON.stringify({ kind: 'Handbook', spec: emptyHandbook('') })]) {
      expect(() => readSent(text), text).toThrow(UnreadableError)
    }
  })
})

describe('a previous group', () => {
  it('is taken over whole, and is then one’s own to change', async () => {
    const ours = emptyHandbook('')
    const theirs = another('Old Maple Garden')
    theirs.bylaws.changes = { noticeDays: 21, votes: { numerator: 3, denominator: 4, atLeast: true } }
    takeOver(ours, sent(theirs))
    expect(ours.organization.name).toBe('Old Maple Garden')
    expect(ours.bylaws.changes.noticeDays).toBe(21)
    expect(Object.keys(ours.policies).sort()).toEqual(Object.keys(theirs.policies).sort())
    expect(ours.policies.borrowing_a_tool.from).toBe('old_maple_garden')
    expect((await check(ours)).report.passed).toBe(true)
    expect(holderOf(ours, { kind: 'policies', id: 'borrowing_a_tool' })).toBeUndefined()
    ours.policies.borrowing_a_tool.title = 'Borrowing'
    expect(await codes(ours)).toEqual([])
  })

  it('leaves what is here already as it is, and comes in once', async () => {
    const ours = emptyHandbook('New Maple Garden')
    addStarter(ours, 'good_standing')
    ours.policies.member_in_good_standing.title = 'Ours'
    takeOver(ours, sent(another('Old Maple Garden')))
    const once = structuredClone(ours)
    takeOver(ours, sent(another('Old Maple Garden')))
    expect(ours).toEqual(once)
    expect(ours.policies.member_in_good_standing.title).toBe('Ours')
    expect(ours.organization.name).toBe('New Maple Garden')
    expect(await codes(ours)).toEqual([])
  })
})

describe('a parent organization', () => {
  const local = () => {
    const handbook = emptyHandbook('NYC Garden')
    addStarter(handbook, 'monthly_meeting')
    follow(handbook, sent(another('Global Garden')))
    return handbook
  }

  it('is followed beside one’s own rules, and under names of its own', async () => {
    const handbook = local()
    expect(Object.keys(handbook.policies)).toEqual(expect.arrayContaining(['deciding_at_a_meeting', 'global_garden_deciding_at_a_meeting']))
    // Theirs first, and nothing of who runs them.
    expect(handbook.bylaws.articles[0].from).toBe('global_garden')
    expect(handbook.positions).toEqual({})
    const { report } = await check(handbook)
    expect(report.problems.filter(({ level }) => level === 'error')).toEqual([])
    expect(report.passed).toBe(true)
    expect(handbook.procedures.global_garden_monthly_meeting ?? handbook.procedures.global_garden_holding_the_monthly_meeting).toBeDefined()
  })

  it('is not one’s own to change', async () => {
    const handbook = local()
    expect(changedFrom(handbook, handbook.origins.global_garden)).toEqual([])
    handbook.policies.global_garden_deciding_at_a_meeting.title = 'Easier'
    expect(changedFrom(handbook, handbook.origins.global_garden)).toEqual([{ kind: 'policies', id: 'global_garden_deciding_at_a_meeting' }])
    expect(await codes(handbook)).toContain('inherited_changed')
    const gone = local()
    gone.bylaws.articles.shift()
    expect(await codes(gone)).toContain('inherited_changed')
  })

  it('gives way to a newer version of its own, which steps here go on turning on', async () => {
    const handbook = local()
    const chapter = addChapter(handbook, 'Ours')
    handbook.procedures.ours = {
      id: 'ours',
      title: 'Ours',
      steps: [{ id: 'a', actor: 'A member', action: 'asks', policies: [{ policy: 'global_garden_borrowing_a_tool', otherwise: 'Ask again.' }, { policy: 'global_garden_who_may_vote', otherwise: 'Wait.' }] }],
    }
    chapter.procedures.push('ours')
    const newer = another('Global Garden')
    newer.policies.borrowing_a_tool.title = 'Borrowing any tool'
    const article = newer.bylaws.articles.find(({ sections }) => sections.some(({ policy }) => policy === 'who_may_vote'))!
    article.sections = article.sections.filter(({ policy }) => policy !== 'who_may_vote')
    delete newer.policies.who_may_vote
    follow(handbook, sent(newer, 4))
    expect(handbook.origins.global_garden.version).toBe(4)
    expect(handbook.policies.global_garden_borrowing_a_tool.title).toBe('Borrowing any tool')
    expect(handbook.policies.global_garden_who_may_vote).toBeUndefined()
    // One that is gone there is found by the checks here, for somebody to settle.
    expect(await codes(handbook)).toEqual(['step_unknown_policy'])
    expect(handbook.bylaws.articles.filter(({ from }) => from).length).toBe(newer.bylaws.articles.length)
  })

  it('lets a rule of its P&P be made one’s own, and none of its bylaws', async () => {
    const handbook = local()
    expect(canMakeOwn(handbook, 'global_garden_deciding_at_a_meeting')).toBe(false)
    expect(canMakeOwn(handbook, 'deciding_at_a_meeting')).toBe(false)
    const tool = 'global_garden_borrowing_a_tool'
    expect(canMakeOwn(handbook, tool)).toBe(true)
    makeOwn(handbook, tool, addChapter(handbook, 'Our tools'))
    handbook.policies[tool].title = 'Borrowing here'
    expect(await codes(handbook)).toEqual([])
    // And it stays so when the parent moves on, or is let go.
    follow(handbook, sent(another('Global Garden'), 5))
    expect(handbook.policies[tool].title).toBe('Borrowing here')
    expect(await codes(handbook)).toEqual([])
    stopFollowing(handbook, 'global_garden')
    expect(Object.keys(handbook.policies).filter((id) => id.startsWith('global_garden'))).toEqual([tool])
    expect(handbook.origins.global_garden.kind).toBe('previous')
    expect(await codes(handbook)).toEqual([])
  })
})

describe('bylaws on paper', () => {
  it('are split by their headings, and nothing is lost', () => {
    const articles = readPasted(
      'BYLAWS OF THE MAPLE STREET GARDEN\nAdopted 1998\n\nARTICLE I. NAME\nThe name is Maple Street Garden.\n\nArticle 2 - Members\nSection 1. Eligibility. Anyone who lives nearby.\nThey ask in writing.\n\nSection 2: Dues\nSet each year.\n\n3.1 Quorum\nA third of the members.\r\n'
    )
    expect(articles.map(({ title, sections }) => [title, sections.map(({ title: name, text }) => [name, text])])).toEqual([
      ['Preamble', [['Preamble', 'BYLAWS OF THE MAPLE STREET GARDEN\nAdopted 1998']]],
      ['Name', [['Name', 'The name is Maple Street Garden.']]],
      ['Members', [['Eligibility', 'Anyone who lives nearby.\nThey ask in writing.'], ['Dues', 'Set each year.'], ['Quorum', 'A third of the members.']]],
    ])
  })
  it('are kept whole without any headings, however long', () => {
    expect(readPasted('We share the garden.')).toMatchObject([{ sections: [{ text: 'We share the garden.' }] }])
    expect(readPasted('')).toEqual([])
    const long = 'word '.repeat(4000)
    expect(readPasted(long).flatMap(({ sections }) => sections.map(({ text }) => text!.length)).every((length) => length <= 8000)).toBe(true)
  })
})
