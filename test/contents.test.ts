import { describe, expect, it } from 'vitest'
import { headingsIn } from '@fairgarden/procedure/lib/handbook/contents'
import { emptyHandbook, type Handbook, type Policy } from '@fairgarden/procedure/lib/handbook/model'

/** What a document's contents list has in it, and what each of them is gone to by. */

const statement = (id: string, title: string): Policy => ({ id, title, topic: 'conduct', kind: 'statement', purpose: 'So everybody knows.', text: `${title}.` })

const garden = (): Handbook => {
  const handbook = emptyHandbook('Maple')
  handbook.policies = { dues: statement('dues', 'Dues'), spending: statement('spending', 'Spending') }
  handbook.procedures = { paying: { id: 'paying', title: 'Paying somebody back', steps: [] } } as unknown as Handbook['procedures']
  handbook.bylaws.articles = [
    { id: 'name', title: 'Name', sections: [] },
    { id: 'membership', title: 'Membership', sections: [{ id: 'who', title: 'Who belongs', text: 'Anybody.' }, { id: 'what', title: '', policy: 'dues' }] },
  ]
  handbook.pnp.chapters = [{ id: 'money', title: 'Money', procedures: ['paying', 'gone'], policies: ['spending', 'gone'] }] as unknown as Handbook['pnp']['chapters']
  return handbook
}

describe('the contents of the bylaws', () => {
  it('are its articles, and under each its sections by their numbers', () => {
    expect(headingsIn(garden(), 'bylaws')).toEqual([
      { id: 'article-name', level: 2, title: 'Name', number: '1' },
      { id: 'article-membership', level: 2, title: 'Membership', number: '2' },
      { id: 'article-membership-who', level: 3, title: 'Who belongs', number: '2.1' },
      // One with no title of its own goes by its rule's, as it does where it is printed.
      { id: 'article-membership-what', level: 3, title: 'Dues', number: '2.2' },
      { id: 'bylaws-change', level: 2, named: 'bylaws-change', number: '3' },
    ])
  })
})

describe('the contents of the policies and procedures', () => {
  it('are its chapters, and what is in each, with who does what first where there is anybody', () => {
    const handbook = garden()
    const chapters = [
      { id: 'chapter-money', level: 2, title: 'Money', number: '1' },
      { id: 'procedure-paying', level: 3, title: 'Paying somebody back' },
      { id: 'policy-spending', level: 3, title: 'Spending' },
      { id: 'pnp-change', level: 2, named: 'pnp-change' },
    ]
    expect(headingsIn(handbook, 'procedures')).toEqual(chapters)
    handbook.positions = { treasurer: { id: 'treasurer', title: 'Treasurer', on: ['officers'] } } as unknown as Handbook['positions']
    expect(headingsIn(handbook, 'procedures')).toEqual([{ id: 'who-does-what', level: 2, named: 'who' }, ...chapters])
  })

  it('has the first parts of a chapter that is a document, by the headings it prints', () => {
    const handbook = garden()
    handbook.pnp.chapters = [{ id: 'license', title: 'License', procedures: [], policies: [], parts: [{ id: 'use', title: '7. Use', text: 'With care.', parts: [{ id: 'water', title: '7.1 Water', text: 'Sparingly.' }] }] }] as unknown as Handbook['pnp']['chapters']
    expect(headingsIn(handbook, 'procedures').map(({ id }) => id)).toEqual(['chapter-license', 'chapter-license-use', 'pnp-change'])
  })
})

describe('a document nobody has written', () => {
  it('has none, not even how it changes', () => {
    const handbook = emptyHandbook('Maple')
    expect([headingsIn(handbook, 'bylaws'), headingsIn(handbook, 'procedures')]).toEqual([[], []])
  })
})
