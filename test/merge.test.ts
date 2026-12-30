import { describe, expect, it } from 'vitest'
import { createCommittee } from '@fairgarden/procedure/lib/handbook/committee-list'
import { filesOf, handbookOf, treeOf, changedFiles, digestOf } from '@fairgarden/procedure/lib/handbook/files'
import { mergeHandbooks } from '@fairgarden/procedure/lib/handbook/merge'
import { emptyHandbook, type Handbook, type PermissionPolicy } from '@fairgarden/procedure/lib/handbook/model'

const joining = (): PermissionPolicy => ({
  id: 'joining',
  title: 'Who may join',
  topic: 'membership',
  kind: 'permission',
  subject: 'An applicant',
  action: 'become a member',
  facts: [
    { id: 'age', type: 'number', label: "the applicant's age", unit: 'years' },
    { id: 'referred', type: 'yes-no', label: 'a member referred them', negative: 'no member referred them' },
  ],
  requirements: [
    { id: 'old-enough', condition: { match: 'all', tests: [{ fact: 'age', compare: 'at-least', to: { number: 18 } }] } },
    { id: 'vouched', condition: { match: 'all', tests: [{ fact: 'referred', is: true }] } },
  ],
  examples: [],
})

const start = (): Handbook => ({
  ...emptyHandbook('Maple Street Garden'),
  policies: { joining: joining() },
  procedures: {
    apply: {
      id: 'apply',
      title: 'Joining',
      steps: [
        { id: 'ask', actor: 'The applicant', action: 'asks to join', policies: [] },
        { id: 'decide', actor: 'The committee', action: 'decides', policies: [{ policy: 'joining' }] },
      ],
    },
  },
  pnp: { changes: { approvals: 1 }, chapters: [{ id: 'members', title: 'Members', procedures: ['apply'], policies: ['joining'] }] },
})
const changed = (change: (handbook: Handbook) => void) => {
  const handbook = start()
  change(handbook)
  return handbook
}
const policy = (handbook: Handbook) => handbook.policies.joining as PermissionPolicy

describe('the documents as files', () => {
  it('come back as they were, and say which changed', () => {
    const before = start()
    expect(handbookOf(filesOf(before))).toEqual(before)
    const after = changed((handbook) => {
      handbook.procedures.apply.title = 'Becoming a member'
      delete handbook.policies.joining
      handbook.committees.welcome = { id: 'welcome', name: 'Welcome Committee' }
    })
    expect(changedFiles(treeOf(filesOf(before)), treeOf(filesOf(after)))).toEqual([
      { path: 'committees/welcome.json', change: 'added' },
      { path: 'policies/joining.json', change: 'removed' },
      { path: 'procedures/apply.json', change: 'changed' },
    ])
  })

  it('have the same digest whatever order their keys were written in', () => {
    expect(digestOf({ a: 1, b: { c: 2, d: 3 } })).toBe(digestOf({ b: { d: 3, c: 2 }, a: 1 }))
    expect(digestOf(['a', 'b'])).not.toBe(digestOf(['b', 'a']))
  })
})

describe('merging', () => {
  it('keeps what each side changed', () => {
    const mine = changed((handbook) => {
      handbook.procedures.apply.steps.push({ id: 'welcome', actor: 'The committee', action: 'says hello', policies: [] })
      policy(handbook).title = 'Joining us'
    })
    const theirs = changed((handbook) => {
      handbook.procedures.apply.steps.splice(1, 0, { id: 'meet', actor: 'The applicant', action: 'meets the group', policies: [] })
      policy(handbook).requirements.push({ id: 'paid', condition: { match: 'all', tests: [{ fact: 'referred', is: false }] } })
    })
    const { handbook, conflicts } = mergeHandbooks(start(), mine, theirs)
    expect(conflicts).toEqual([])
    expect(handbook.procedures.apply.steps.map(({ id }) => id)).toEqual(['ask', 'meet', 'decide', 'welcome'])
    expect(policy(handbook).title).toBe('Joining us')
    expect(policy(handbook).requirements.map(({ id }) => id)).toEqual(['old-enough', 'vouched', 'paid'])
  })

  it('never puts a condition together out of two', () => {
    const mine = changed((handbook) => {
      policy(handbook).requirements[0].condition = { match: 'any', tests: [{ fact: 'age', compare: 'at-least', to: { number: 18 } }, { fact: 'referred', is: true }] }
    })
    const theirs = changed((handbook) => {
      policy(handbook).requirements[0].condition = { match: 'all', tests: [{ fact: 'age', compare: 'at-least', to: { number: 21 } }] }
    })
    const at = 'policies/joining.json/requirements/old-enough/condition'
    const { handbook, conflicts } = mergeHandbooks(start(), mine, theirs)
    expect(conflicts.map((conflict) => conflict.at)).toEqual([at])
    // Mine until somebody says, and a conflict until then.
    expect(policy(handbook).requirements[0].condition).toEqual(policy(mine).requirements[0].condition)

    const settled = mergeHandbooks(start(), mine, theirs, { [at]: 'theirs' })
    expect(settled.conflicts).toEqual([])
    expect(policy(settled.handbook).requirements[0].condition).toEqual(policy(theirs).requirements[0].condition)
  })

  it('has each number of a policy that decides nothing by itself, whatever else either changed in it', () => {
    const quiet = (hours: number, from: string, text = 'It is quiet for {hours}, from {from}.') => {
      const handbook = start()
      const terms = [{ id: 'hours', type: 'number' as const, label: 'For how long', value: hours, unit: 'hours' }, { id: 'from', type: 'time' as const, label: 'From when', value: from }]
      handbook.policies.quiet = { id: 'quiet', title: 'Quiet hours', topic: 'spaces', kind: 'statement', text, terms }
      return handbook
    }
    const [base, mine, theirs] = [quiet(8, '22:00'), quiet(10, '22:00'), quiet(9, '21:00')]
    const { conflicts } = mergeHandbooks(base, mine, theirs)
    expect(conflicts.map(({ at }) => at)).toEqual(['policies/quiet.json/terms/hours/value'])
    const by = (side: 'mine' | 'theirs') => mergeHandbooks(base, mine, theirs, { [conflicts[0].at]: side })
    // Nobody went back on when it begins.
    expect(by('mine')).toEqual({ conflicts: [], rules: {}, handbook: quiet(10, '21:00') })
    expect(by('theirs').handbook).toEqual(theirs)
    // Where they went against each other in its words as well, it is one side's as a whole.
    const others = quiet(9, '21:00', 'Quiet, for {hours}, from {from}, please.')
    const words = quiet(10, '22:00', 'For {hours} it is quiet, from {from}.')
    expect(mergeHandbooks(base, words, others).handbook).toEqual(words)
  })

  it('asks about a thing one side took away and the other changed, and not about one both took away', () => {
    const gone = changed((handbook) => {
      delete handbook.policies.joining
      handbook.pnp.chapters[0].policies = []
      handbook.procedures.apply.steps[1].policies = []
    })
    const edited = changed((handbook) => void (policy(handbook).title = 'Joining us'))
    expect(mergeHandbooks(start(), gone, edited).conflicts.map(({ at }) => at)).toEqual(['policies/joining.json'])
    expect(mergeHandbooks(start(), gone, gone).conflicts).toEqual([])
    expect(mergeHandbooks(start(), start(), gone).handbook).toEqual(gone)
  })

  it('takes an order only one side changed, with what the other added still in it', () => {
    const mine = changed((handbook) => void handbook.procedures.apply.steps.reverse())
    const theirs = changed((handbook) => {
      handbook.procedures.apply.steps.push({ id: 'last', actor: 'The committee', action: 'files it', policies: [] })
    })
    expect(mergeHandbooks(start(), mine, theirs).handbook.procedures.apply.steps.map(({ id }) => id)).toEqual(['decide', 'last', 'ask'])
    expect(mergeHandbooks(start(), theirs, mine).handbook.procedures.apply.steps.map(({ id }) => id)).toEqual(['decide', 'last', 'ask'])
  })

  it('has the committees that each side created, on the list of them as well', () => {
    const with_ = (...names: string[]) => (handbook: Handbook) => void names.forEach((name) => createCommittee(handbook, name))
    const base = start()
    with_('Compost Committee')(base)
    const [mine, theirs] = ['Events Committee', 'Tools Committee'].map((name) => {
      const handbook = structuredClone(base)
      with_(name)(handbook)
      return handbook
    })
    const { handbook, conflicts } = mergeHandbooks(base, mine, theirs)
    expect(conflicts).toEqual([])
    const list = handbook.policies['committees-the-members-created']
    const listed = list.kind === 'statement' ? list.terms?.flatMap((term) => (term.type === 'list' ? term.value.map(({ label }) => label) : [])) : []
    expect(listed).toEqual(expect.arrayContaining(['Compost Committee', 'Events Committee', 'Tools Committee']))
    expect(listed).toHaveLength(3)
    expect(Object.keys(handbook.committees)).toHaveLength(3 + Object.keys(start().committees).length)
  })

  it('does not merge a policy that became another kind', () => {
    const mine = changed((handbook) => {
      handbook.policies.joining = { id: 'joining', title: 'Who may join', topic: 'membership', kind: 'statement', text: 'Anyone.' }
    })
    const theirs = changed((handbook) => void (policy(handbook).action = 'join'))
    expect(mergeHandbooks(start(), mine, theirs).conflicts.map(({ at }) => at)).toEqual(['policies/joining.json'])
  })
})
