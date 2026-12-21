import { describe, expect, it } from 'vitest'
import { MEMBERS_ONLY, sayAbout, starterIsFor, STARTERS_FOR, subjectOf, SUBJECTS } from '../lib/handbook/about.ts'
import { checklistOf, everyItemOf, formFor, itemIn, othersOf, questionsIn, standingOfItem } from '../lib/handbook/checklist.ts'
import { ABOUT, emptyHandbook, TOPICS, type About, type Handbook } from '../lib/handbook/model.ts'
import { buildStarter, STARTERS } from '../lib/handbook/starters.ts'
import { suggest } from '../lib/handbook/suggest.ts'
import { adoptable, ALLOWED_ADVICE, answering } from './helpers/answering.ts'

/** What a group does, and what its checklist has for it. */

const doing = (...about: About[]): Handbook => {
  const handbook = emptyHandbook('Test')
  sayAbout(handbook, about)
  return handbook
}
const idsOf = (handbook: Handbook) => checklistOf(handbook).map(({ id }) => id)

describe('what a group does', () => {
  it('leaves the list as it was for one that never said', () => {
    const list = checklistOf(emptyHandbook('Test'))
    expect([list.filter(({ place }) => place === 'bylaws').length, list.filter(({ place }) => place === 'pnp').length]).toEqual([16, 16])
    expect(doing().checklist).toBeUndefined()
  })

  it('gives a pantry who it helps, and nobody’s plot; and a garden its plots, and nobody’s pay', () => {
    const pantry = idsOf(doing('help', 'volunteers', 'staff', 'gifts'))
    expect(pantry).toEqual(expect.arrayContaining(['who-gets-help', 'hiring', 'money-for-something', 'speaking-up']))
    for (const id of ['sharing-things-out', 'opening-and-closing', 'taking-on-projects', 'giving-out-money']) expect(pantry).not.toContain(id)
    // What is most particular to it is first of its procedures.
    expect(pantry.filter((id) => itemIn(doing(), id)?.place === 'pnp')[0]).toBe('who-gets-help')
    const garden = idsOf(doing('space', 'shares', 'grows'))
    expect(garden).toEqual(expect.arrayContaining(['sharing-things-out', 'opening-and-closing']))
    for (const id of ['hiring', 'who-gets-help']) expect(garden).not.toContain(id)
  })

  it('never puts anything out of reach, or takes off what is written', () => {
    const handbook = doing('help')
    const both = [...idsOf(handbook), ...othersOf(handbook).map(({ id }) => id)]
    expect(new Set(both)).toEqual(new Set(everyItemOf(handbook).map(({ id }) => id)))
    const closing = STARTERS.find(({ id }) => id === 'closing-time')!
    buildStarter(handbook, closing, answering(closing.questions!, {}))
    expect(idsOf(handbook)).toContain('opening-and-closing')
    expect(standingOfItem(handbook, itemIn(handbook, 'opening-and-closing')!)).toBe('settled')
  })

  it('asks a board nothing about members', () => {
    const handbook = doing('help')
    handbook.organization.boardRun = true
    const list = checklistOf(handbook)
    expect(list.map(({ id }) => id)).not.toContain('each-members-share')
    expect(list.filter(({ title, asks }) => /\bmembers?\b/i.test(`${title} ${asks}`)).map(({ id }) => id)).toEqual([])
    const leads = itemIn(handbook, 'leading')!.form!.questions.find(({ id }) => id === 'leads')
    expect(leads?.kind === 'choice' && leads.options.map(({ value }) => value)).toEqual(['executive'])
  })

  it('names only examples there are, for things a group can say, and has a subject for every topic', () => {
    const known = new Set(STARTERS.map(({ id }) => id))
    expect([...Object.keys(STARTERS_FOR), ...MEMBERS_ONLY].filter((id) => !known.has(id))).toEqual([])
    expect(new Set(Object.values(STARTERS_FOR).flat())).toEqual(new Set(ABOUT))
    expect(Object.values(SUBJECTS).flat().sort()).toEqual([...TOPICS].sort())
    expect(TOPICS.map(subjectOf)).not.toContain(undefined)
    expect(starterIsFor(doing('help'), 'growing-on-a-plot')).toBe(false)
    expect(starterIsFor(emptyHandbook('Test'), 'growing-on-a-plot')).toBe(true)
  })

  it.each([
    ['refund', 'refunds'], ['salary', 'paying-whoever-runs-it'], ['vacation', 'time-off'], ['whistleblower', 'something-serious'], ['privacy', 'what-we-know-about-people'], ['password', 'accounts-and-passwords'],
    ['snow', 'calling-something-off'], ['scholarship', 'giving-out-money'], ['background check', 'working-with-children'], ['abuse', 'when-somebody-may-be-harmed'], ['lease', 'signing-a-contract'], ['employee', 'hiring'], ['mileage', 'traveling-for-the-group'],
  ])('finds what somebody calls %s', (typed, id) => {
    expect(suggest(typed, STARTERS.map((starter) => ({ start: starter.id, title: starter.title, about: starter.description })), 3).map(({ start }) => start)).toContain(id)
  })

  it('starts a group that grows nothing from usual answers of its own, which hold as well as a garden’s', async () => {
    const other = emptyHandbook('Harbor Street Food Pantry')
    sayAbout(other, ABOUT.filter((each) => each !== 'grows'))
    const garden = emptyHandbook('Maple Street Community Garden')
    sayAbout(garden, ['grows'])
    const about = (handbook: Handbook, id: string, question: string) => questionsIn(handbook, formFor(STARTERS.find((each) => each.id === id)!)!).find((each) => each.id === question)!.value
    expect([about(garden, 'sharing-a-resource', 'what'), about(other, 'sharing-a-resource', 'what')]).toEqual(['a plot', 'a locker'])
    // The name asked for is the group's, whatever it does.
    expect([garden, other].map((handbook) => about(handbook, 'publicity', 'name'))).toEqual(['Maple Street Community Garden', 'Harbor Street Food Pantry'])
    // One nobody asked what it does has what everybody had.
    expect(about(emptyHandbook(), 'sharing-a-resource', 'what')).toBe('a plot')

    const GROWING = /\b(garden(s|ing|ers?)?|plots?|(shared|raised|every|the) beds?|compost|weeding|harvest|plant sale|seeds?)\b/i
    const said = (value: unknown): string[] => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, inside]) => (key === 'examples' || key === 'id' ? [] : said(inside))) : [])
    const left: Record<string, string[]> = {}
    for (const starter of STARTERS.filter(({ id, questions, replaces }) => questions && !replaces && starterIsFor(other, id))) {
      const questions = questionsIn(other, formFor(starter)!)
      const handbook = structuredClone(other)
      buildStarter(handbook, starter, answering(questions))
      // Compiled only where its answers are others than those every other test goes by.
      if (starter.questions!.some((question) => 'elsewhere' in question || 'named' in question)) await adoptable(handbook, starter.id, new Set([...ALLOWED_ADVICE, 'policy-unused']))
      const growing = said([starter.title, handbook.policies, handbook.procedures]).filter((words) => /\s/.test(words) && GROWING.test(words))
      if (growing.length > 0) left[starter.id] = growing
    }
    expect(left).toEqual({})
  })
})
