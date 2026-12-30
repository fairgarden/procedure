import { describe, expect, it } from 'vitest'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { STARTERS, buildStarter } from '../lib/handbook/starters.ts'
import { SOMETHING_ELSE } from '../lib/handbook/text.ts'
import { readWhole, WholeChange } from '../lib/handbook/whole-change.ts'
import { answering } from './helpers/answering.ts'

/** A change to be read as a whole, by people who are asked whether it is what they decided. */

const garden = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  const { questions } = STARTERS.find(({ id }) => id === 'spending-money')!
  buildStarter(handbook, STARTERS.find(({ id }) => id === 'spending-money')!, answering(questions!))
  return handbook
}
/** With something changed in it, read as a whole. */
const changing = async (change: (handbook: Handbook) => void, before = garden()) => {
  const after = structuredClone(before)
  change(after)
  return WholeChange.parse(await readWhole({ before, after }))
}
const SPENDING = 'who-approves-spending'

describe('the texts of a change', () => {
  it('are each there whole, on either side, and by their number', async () => {
    const { texts } = await changing((handbook) => void (handbook.policies[SPENDING].purpose = 'So that more people see what costs more.'))
    expect(texts).toHaveLength(1)
    const [{ before, after, ...text }] = texts
    expect(text).toEqual({ kind: 'policy', name: SPENDING, title: 'Who approves spending', reference: 'Policy 2.1', change: 'changed' })
    for (const side of [before, after]) expect(side).toContain('(a) the treasurer, if all of these are true:')
    expect(after).toContain('So that more people see what costs more.')
  })

  it('has a section by itself, and none that only came to another number', async () => {
    const { texts, rules } = await changing(({ bylaws: { articles } }) => {
      articles.unshift({ id: 'why', title: 'Why we are here', sections: [{ id: 'food', title: 'Food', text: 'To grow food.' }] })
      const [, , membership] = articles
      membership.sections.push({ id: 'guests', title: 'Guests', text: 'A guest comes with a member.' })
    })
    expect(texts).toEqual([
      { kind: 'section', name: 'why/food', title: 'Food', reference: 'Section 1.1', change: 'added', before: null, after: 'To grow food.' },
      { kind: 'section', name: 'membership/guests', title: 'Guests', reference: 'Section 3.5', change: 'added', before: null, after: 'A guest comes with a member.' },
    ])
    expect(rules).toEqual([])
  })

  it('says so where only the order, or the name of an article, is another', async () => {
    const { texts } = await changing((handbook) => {
      handbook.bylaws.articles[1].title = 'Who belongs'
      handbook.pnp.chapters.reverse()
    })
    expect(texts.map(({ kind, name }) => [kind, name])).toEqual([['other', 'bylaws/articles'], ['other', 'pnp/chapters']])
    expect(texts[0].after).toContain('Article 2: Who belongs\nSection 2.1: ')
    expect(texts[1]).toMatchObject({ before: 'Chapter 1: Dues\nChapter 2: Money', after: 'Chapter 1: Money\nChapter 2: Dues' })
  })

  it('leaves nothing out in silence', async () => {
    const { texts } = await changing(({ bylaws }) => {
      const section = bylaws.articles[1].sections[0]
      section.covers = 'something-else'
    })
    expect(texts).toMatchObject([{ kind: 'section', change: 'changed' }])
    expect(texts[0].after!.endsWith(SOMETHING_ELSE)).toBe(true)
  })
})

describe('the rules of a change', () => {
  it('have an example put together, where none that they have shows what differs', async () => {
    const { rules } = await changing((handbook) => {
      const spending = handbook.policies[SPENDING] as ChoicePolicy
      const [, limit] = spending.cases
      limit.condition.tests = limit.condition.tests.map((test) => ('compare' in test ? { ...test, to: { number: 5000 } } : test))
      spending.examples = spending.examples.slice(0, 1)
    }, only(garden(), 1))
    expect(rules).toMatchObject([{ policy: SPENDING, inWords: true }])
    const [first] = rules[0].examples
    expect(first).toMatchObject({ from: 'worked-out', before: 'The members at a meeting.', after: 'The executive committee.' })
    expect(rules[0].examples.at(-1)).toMatchObject({ from: 'documents', before: 'The treasurer.', after: 'The treasurer.' })
  })

  it('say that their words leave something out, and have it in Rego', async () => {
    const { rules } = await changing((handbook) => {
      const voting = handbook.policies['who-may-vote'] as PermissionPolicy
      voting.requirements[0] = { ...voting.requirements[0], id: 'another-name' }
      voting.examples = voting.examples.map((example) => ({ ...example, expect: { allow: example.expect.allow } }))
    })
    expect(rules[0].inWords).toBe(false)
    expect(rules[0].before!.words).toBe(rules[0].after!.words)
    expect(rules[0].after!.rego).toContain('another-name')
  })

  it('has one side alone of what is new, and no Rego of one with a blank in it', async () => {
    const { rules } = await changing((handbook) => {
      const voting = handbook.policies['who-may-vote'] as PermissionPolicy
      handbook.policies['who-may-help'] = { ...structuredClone(voting), id: 'who-may-help', title: 'Who may help', standard: undefined }
      handbook.policies['who-may-visit'] = { ...structuredClone(voting), id: 'who-may-visit', title: 'Who may visit', standard: undefined, action: '' }
      handbook.pnp.chapters[0].policies.push('who-may-help', 'who-may-visit')
    })
    const [help, visit] = ['who-may-help', 'who-may-visit'].map((id) => rules.find(({ policy }) => policy === id)!)
    expect(help).toMatchObject({ change: 'added', inWords: true, before: null, after: { rego: expect.stringContaining('package') } })
    expect(help.examples.length).toBeGreaterThan(0)
    for (const { before, after } of help.examples) expect([before, typeof after]).toEqual([null, 'string'])
    expect(visit).toMatchObject({ after: { rego: null }, examples: [] })
  })
})

/** With only so many of its examples. */
function only(handbook: Handbook, most: number): Handbook {
  const spending = handbook.policies[SPENDING] as ChoicePolicy
  spending.examples = spending.examples.slice(0, most)
  return handbook
}
