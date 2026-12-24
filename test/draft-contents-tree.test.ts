import { describe, expect, it } from 'vitest'
import { contentsOf, type Held } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/contents'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'

const rule = (id: string, title: string, text = 'Yes.') => ({ id, title, topic: 'membership' as const, kind: 'statement' as const, text })

const handbook = (): Handbook => ({
  ...emptyHandbook('Maple Street Garden'),
  bylaws: {
    ...emptyHandbook().bylaws,
    articles: [
      {
        id: 'members',
        title: 'Members',
        sections: [
          { id: 'who', title: 'Who may join', policy: 'joining' },
          { id: 'purpose', title: 'Purpose', text: 'To garden.' },
          { id: 'dues', title: 'Dues', text: 'Dues are $20 and due in May.', policy: 'dues', also: ['due-by'] },
        ],
      },
      { id: 'later', title: 'Still to write', sections: [] },
    ],
  },
  pnp: {
    ...emptyHandbook().pnp,
    chapters: [
      { id: 'tools', title: 'Tools', procedures: ['lending'], policies: ['borrowing'] },
      { id: 'empty', title: '', procedures: [], policies: [] },
    ],
  },
  procedures: { lending: { id: 'lending', title: 'Somebody borrows a tool', steps: [] } as unknown as Handbook['procedures'][string] },
  policies: Object.fromEntries([rule('joining', 'Joining'), rule('dues', 'How much'), rule('due-by', 'When'), rule('borrowing', 'Borrowing'), rule('alone', '')].map((one) => [one.id, one])),
})

const said = (held: readonly Held[], depth = 0): string[] => held.flatMap(({ title, at, change, holds }) => [`${'  '.repeat(depth)}${title}${at ? ` -> ${at}` : ''}${change ? ` (${change})` : ''}`, ...said(holds ?? [], depth + 1)])

describe('what a draft holds', () => {
  it('is its articles and chapters with what is in each, every one a way to where it is changed', () => {
    const { bylaws, procedures, loose } = contentsOf(handbook())
    expect(said(bylaws)).toEqual([
      'Members',
      // It is what its rule says, and changed there.
      '  Who may join -> policies/joining',
      '  Purpose -> bylaws#change-members-purpose',
      // It has words of its own, and rules read from them.
      '  Dues -> bylaws#change-members-dues',
      '    How much -> policies/dues',
      '    When -> policies/due-by',
      'Still to write -> bylaws',
    ])
    expect(said(procedures)).toEqual(['Tools', '  Somebody borrows a tool -> procedures/lending', '  Borrowing -> policies/borrowing', ' -> outline'])
    expect(said(loose)).toEqual(['alone -> policies/alone'])
  })

  it('says what is new or changed beside what was in force, and nothing where nothing was', () => {
    const after = handbook()
    after.policies.joining = rule('joining', 'Joining', 'Anyone who asks.')
    after.policies.quiet = rule('quiet', 'Quiet hours')
    after.pnp.chapters[0].policies.push('quiet')
    after.bylaws.articles[0].sections[1].text = 'To garden, and to teach it.'
    const { bylaws, procedures } = contentsOf(after, handbook())
    expect([...said(bylaws), ...said(procedures)].filter((line) => line.includes('('))).toEqual([
      '  Who may join -> policies/joining (changed)',
      '  Purpose -> bylaws#change-members-purpose (changed)',
      '  Quiet hours -> policies/quiet (added)',
    ])
    expect(said(contentsOf(after).bylaws).some((line) => line.includes('('))).toBe(false)
  })
})
