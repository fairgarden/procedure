import { describe, expect, it } from 'vitest'
import { BASICS, buildBasic, usualAnswers } from '../lib/handbook/basics.ts'
import { changesBetween } from '../lib/handbook/changes.ts'
import { emptyHandbook, type Handbook } from '../lib/handbook/model.ts'
import { addStarter, STARTERS } from '../lib/handbook/starters.ts'
import { sidesOf } from '../lib/handbook/text.ts'

/** What one version changed from the one before it, as somebody reads it. */

const write = (handbook: Handbook, ids: readonly string[]) => {
  for (const id of ids) {
    const basic = BASICS.find((candidate) => candidate.id === id)
    if (basic) buildBasic(handbook, basic, usualAnswers(basic.questions))
    else addStarter(handbook, STARTERS.find((candidate) => candidate.id === id)!.id)
  }
  return handbook
}

describe('what changed between two versions', () => {
  const before = write(emptyHandbook('Test'), ['meetings', 'deciding', 'spending-money'])

  it('is the bylaws first, then how things are done, and never what was answered', () => {
    const after = write(structuredClone(before), ['grievances', 'tools'])
    const paths = changesBetween(before, after).map(({ path, change }) => `${change} ${path}`)
    expect(paths).toEqual([
      'changed bylaws/articles.json',
      'added policies/hearing-a-complaint.json',
      'added policies/the-right-to-be-heard.json',
      'added procedures/a-complaint-between-members.json',
      'added procedures/lending-a-tool.json',
      'added policies/borrowing-a-tool.json',
      'changed pnp/chapters.json',
    ])
  })

  it('shows an article or a chapter that is new, and not every one there is', () => {
    const after = write(structuredClone(before), ['grievances', 'tools'])
    const articles = sidesOf(before, after, 'bylaws/articles.json')
    expect(articles.before).toBe('')
    expect(articles.after).toContain('Grievances')
    expect(articles.after).not.toContain('Meetings')
    expect(sidesOf(before, after, 'pnp/chapters.json').after).not.toContain('Money')
  })

  it('shows a rule whole, with the one number that changed in its place', () => {
    const after = structuredClone(before)
    const policy = after.policies['who-approves-spending']
    if (policy.kind === 'choice') policy.cases[0].condition.tests[0] = { fact: 'expense-cost', compare: 'at-most', to: { number: 400 } }
    const sides = sidesOf(before, after, 'policies/who-approves-spending.json')
    expect(sides.before.replace('$250', '$400')).toBe(sides.after)
    expect(changesBetween(before, after)).toEqual([{ path: 'policies/who-approves-spending.json', change: 'changed' }])
  })
})
