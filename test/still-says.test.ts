import { describe, expect, it } from 'vitest'
import type { Changed } from '../lib/handbook/correcting.ts'
import { emptyHandbook, type Handbook, type PermissionPolicy, type StatementPolicy } from '../lib/handbook/model.ts'
import { stillSays } from '../lib/handbook/still-says.ts'

/** Whether documents still say what a change made of them, by each thing that it changed. */

const garden = (): Handbook => ({
  ...emptyHandbook('Maple Street Garden'),
  pnp: { changes: { approvals: 1 }, chapters: [{ id: 'house', title: 'House rules', adoptedBy: 'membership', procedures: [], policies: ['quiet', 'plots'] }] },
  policies: {
    quiet: { id: 'quiet', title: 'Quiet hours', topic: 'spaces', kind: 'statement', text: 'It is quiet for {hours}.\n\nNo music after dark.', terms: [{ id: 'hours', type: 'number', label: 'For how long', value: 8, unit: 'hours' }] },
    plots: {
      id: 'plots',
      title: 'Who may have a plot',
      topic: 'spaces',
      kind: 'permission',
      subject: 'Someone',
      action: 'have a plot',
      facts: [{ id: 'months', type: 'number', label: 'Months as a member', question: 'For how many months have they been a member?', unit: 'months' }],
      requirements: [{ id: 'wait', title: 'A year', condition: { match: 'all', tests: [{ fact: 'months', compare: 'at-least', to: { number: 12 } }] } }],
      examples: [{ id: 'new', title: 'Somebody new', facts: { months: 1 }, expect: { allow: false } }],
    } as unknown as PermissionPolicy,
  },
  committees: { tools: { id: 'tools', name: 'Tool Committee' } },
})
const change = (from: Handbook, how: (handbook: Handbook) => void): Changed => {
  const after = structuredClone(from)
  how(after)
  return { before: from, after }
}
const quiet = (handbook: Handbook) => handbook.policies.quiet as StatementPolicy
/** What is said of a change, once the documents have been changed like this as well. */
const afterwards = (made: Changed, how: (handbook: Handbook) => void) => stillSays([made], change(made.after, how).after)

describe('what a change made of the documents', () => {
  const longer = change(garden(), (handbook) => void Object.assign(quiet(handbook).terms![0], { value: 9 }))

  it('stands, whatever else is written in the same policy', () => {
    expect(afterwards(longer, () => undefined)).toBe('all')
    expect(
      afterwards(longer, (handbook) => {
        const policy = quiet(handbook)
        Object.assign(policy, { title: 'When it is quiet', notes: 'Ask Ana.', text: 'Each night it is quiet for {hours}.\n\nNo music.' })
        policy.terms!.unshift({ id: 'from', type: 'time', label: 'From when', value: '21:00' })
        handbook.pnp.chapters[0].title = 'In the house'
      })
    ).toBe('all')
    expect(afterwards(longer, (handbook) => void Object.assign(quiet(handbook).terms![1] ?? quiet(handbook).terms![0], { value: 10 }))).toBe('none')
    expect(afterwards(longer, (handbook) => void delete handbook.policies.quiet)).toBe('none')
  })

  it('is each paragraph, by its words and not by what is between them', () => {
    const both = change(garden(), (handbook) => void (quiet(handbook).text = 'It is quiet for {hours}, every night.\n\nNo music after nine.'))
    expect(afterwards(both, (handbook) => void (quiet(handbook).text = 'No music after nine\n\nWalk the dog.\n\nIt is quiet for {hours} every night.'))).toBe('all')
    expect(afterwards(both, (handbook) => void (quiet(handbook).text = 'It is quiet for {hours}, every night.\n\nNo music after ten.'))).toBe('part')
    expect(afterwards(both, (handbook) => void (quiet(handbook).text = 'It is quiet for {hours}.\n\nNo music after ten.'))).toBe('none')
    // A number in the words is one of them.
    const figures = change(garden(), (handbook) => void (quiet(handbook).text = 'A fee of $2.50.'))
    expect(afterwards(figures, (handbook) => void (quiet(handbook).text = 'A fee of $2.75.'))).toBe('none')
  })

  it('is a number in a rule, wherever its test is, and never what its examples come to', () => {
    const sooner = change(garden(), (handbook) => {
      const plots = handbook.policies.plots as PermissionPolicy
      Object.assign((plots.requirements[0].condition as any).tests[0], { to: { number: 6 } })
      plots.examples[0].facts = { months: 5 }
    })
    const more = (handbook: Handbook) => {
      const plots = handbook.policies.plots as any
      plots.facts.push({ id: 'paid', type: 'yes-no', label: 'Their dues are paid', question: 'Are their dues paid?' })
      plots.requirements[0].condition.tests.unshift({ fact: 'paid', compare: 'is', to: { value: true } })
      plots.examples = [{ id: 'other', title: 'Another', facts: { months: 3, paid: true }, expect: { allow: false } }]
    }
    expect(afterwards(sooner, more)).toBe('all')
    expect(
      afterwards(sooner, (handbook) => {
        more(handbook)
        ;(handbook.policies.plots as any).requirements[0].condition.tests[1].to = { number: 12 }
      })
    ).toBe('none')
  })

  it('is what it took out as well, where that is all it did', () => {
    const gone = change(garden(), (handbook) => {
      delete handbook.policies.plots
      handbook.pnp.chapters[0].policies = ['quiet']
    })
    expect(afterwards(gone, (handbook) => void (handbook.pnp.chapters[0].title = 'In the house'))).toBe('all')
    expect(
      afterwards(gone, (handbook) => {
        handbook.policies.plots = garden().policies.plots
        handbook.pnp.chapters[0].policies.push('plots')
      })
    ).toBe('none')
  })

  it('is in part what it was called, and is not gone for another name', () => {
    const named = change(garden(), (handbook) => {
      handbook.policies.pond = { id: 'pond', title: 'The pond', topic: 'spaces', kind: 'statement', text: 'No swimming.' }
      handbook.pnp.chapters[0].policies.push('pond')
    })
    expect(afterwards(named, (handbook) => void (handbook.policies.pond.title = 'The large pond'))).toBe('part')
    expect(afterwards(named, (handbook) => void ((handbook.policies.pond as StatementPolicy).text = 'Swim.'))).toBe('none')
    const only = change(garden(), (handbook) => void (handbook.policies.quiet.title = 'When it is quiet'))
    expect(afterwards(only, (handbook) => void (quiet(handbook).text = 'It is quiet.'))).toBe('all')
    expect(afterwards(only, (handbook) => void (handbook.policies.quiet.title = 'Quiet'))).toBe('none')
  })

  it('is what minutes put right of it, on whatever that changed', () => {
    const right = change(longer.after, (handbook) => void Object.assign(quiet(handbook).terms![0], { value: 10 }))
    expect(stillSays([longer, right], right.after)).toBe('all')
    expect(stillSays([longer, right], longer.after)).toBe('none')
    expect(stillSays([longer], right.after)).toBe('none')
  })

  it('is an order, until somebody puts the same in another', () => {
    const moved = change(garden(), (handbook) => void (handbook.pnp.chapters[0].policies = ['plots', 'quiet']))
    expect(afterwards(moved, (handbook) => void (handbook.pnp.chapters[0].title = 'In the house'))).toBe('all')
    expect(afterwards(moved, (handbook) => void (handbook.pnp.chapters[0].policies = ['quiet', 'plots']))).not.toBe('all')
  })
})
