import { describe, expect, it } from 'vitest'
import { changesBetween } from '../lib/handbook/changes.ts'
import { checklistOf } from '../lib/handbook/checklist.ts'
import { FIRST_QUESTIONS, writeFirst } from '../lib/handbook/first.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type PermissionPolicy, type StatementPolicy } from '../lib/handbook/model.ts'
import { settingsIn, withSetting, type SettingValue } from '../lib/handbook/settings.ts'
import { STARTERS, addStarter, buildStarter } from '../lib/handbook/starters.ts'
import { tryOut } from '../lib/handbook/trial.ts'
import { adoptable, answering } from './helpers/answering.ts'

/** What in the documents can be changed by a value alone. */

const first = (given: Record<string, unknown> = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden', ...given }))
  return handbook
}
const starting = (handbook: Handbook, id: string, given: Record<string, unknown> = {}): Handbook => {
  const starter = STARTERS.find((candidate) => candidate.id === id)!
  buildStarter(handbook, starter, answering(starter.questions!, given))
  return handbook
}
const budgeted = (handbook: Handbook): Handbook => {
  const { form } = checklistOf(handbook).find(({ id }) => id === 'adopting-a-budget')!
  form!.build(
    handbook,
    answering(form!.questions, {
      year: '2025',
      'starts-in': 'may',
      income: [{ label: 'Dues', amount: '600', reason: 'What the members pay each year.' }],
      expenses: [
        { label: 'The spring fair', amount: '400', category: 'Events', 'spent-by': 'the Treasurer', reason: 'Stalls and posters.' },
        { label: 'Tools', amount: '$250', category: 'Upkeep', 'spent-by': '', reason: 'Replacing what breaks.' },
      ],
    })
  )
  return handbook
}

const found = (handbook: Handbook, id: string) => settingsIn(handbook).find((setting) => setting.id === id)
const change = (handbook: Handbook, id: string, value: SettingValue) =>
  withSetting(handbook, id, value, async (policy, { organization }) => {
    const { evaluator } = await tryOut(policy, organization)
    return (facts) => evaluator.evaluate(policy.id, facts)
  })
/** The documents with it changed, and what that changed of them. */
const changed = async (handbook: Handbook, id: string, value: SettingValue) => {
  const after = await change(handbook, id, value)
  if (typeof after === 'string') throw new Error(`${id}: ${after}`)
  return { after: after.handbook, setting: after.setting, paths: changesBetween(handbook, after.handbook).map(({ path }) => path) }
}

describe('what can be changed by a value alone', () => {
  it('is each value that a question settles, by its own name, with what it can be', () => {
    const handbook = first()
    expect(found(handbook, 'who-may-vote/wait')).toMatchObject({ policy: 'who-may-vote', title: 'Who may vote', kind: 'number', value: 0, unit: 'months', least: 0, most: 24 })
    expect(found(handbook, 'monthly-meeting-day/starts')).toMatchObject({ kind: 'time', value: '18:30' })
    expect(found(handbook, 'monthly-meeting-day/day')?.choices?.map(({ id }) => id)).toContain('thursday')
    const ids = settingsIn(handbook).map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    // Its own policy is where it is, and no two of one policy read alike.
    for (const { id, policy, title, label } of settingsIn(handbook)) {
      expect(id.startsWith(`${policy}/`)).toBe(true)
      expect(title && label).toBeTruthy()
    }
  })

  it('changes that and nothing else, as answering the question again would', async () => {
    const handbook = first()
    const before = structuredClone(handbook)
    const { after, setting, paths } = await changed(handbook, 'who-may-vote/wait', 3)
    expect(paths).toEqual(['policies/who-may-vote.json'])
    expect(setting.value).toBe(0)
    expect(found(after, 'who-may-vote/wait')?.value).toBe(3)
    expect(handbook).toEqual(before)
    // It is written from the questions still: every other is offered as it was.
    expect(settingsIn(after).map(({ id }) => id)).toEqual(settingsIn(handbook).map(({ id }) => id))
    await adoptable(after, 'with a wait before voting')
    // The same again changes nothing, and is no mistake.
    expect((await changed(handbook, 'who-may-vote/wait', 0)).paths).toEqual([])
  })

  it('is no value of another kind, nor one it cannot have, nor of what is not there', async () => {
    const handbook = first()
    for (const value of [25, -1, 1.5, '3', true, Number.NaN]) expect(await change(handbook, 'who-may-vote/wait', value)).toBe('unfit')
    for (const value of ['25:00', 18, 'noon']) expect(await change(handbook, 'monthly-meeting-day/starts', value)).toBe('unfit')
    for (const value of ['someday', 'constructor', 2]) expect(await change(handbook, 'monthly-meeting-day/day', value)).toBe('unfit')
    for (const id of ['who-may-vote', 'who-may-vote/', 'who-may-vote/nothing', 'nothing/wait', '__proto__/wait', '']) expect(await change(handbook, id, 3)).toBe('unknown')
  })

  it('is what a line of the budget comes to', async () => {
    const handbook = budgeted(first())
    expect(settingsIn(handbook).filter(({ policy }) => policy === 'the-budget').map(({ id, label, value, line }) => [id, label, value, line])).toEqual([
      ['the-budget/dues', 'Dues', 600, 'income'],
      ['the-budget/the-spring-fair', 'The spring fair', 400, 'expense'],
      ['the-budget/tools', 'Tools', 250, 'expense'],
    ])
    const { after, paths } = await changed(handbook, 'the-budget/tools', 300.5)
    expect(paths).toEqual(['policies/the-budget.json'])
    expect(found(after, 'the-budget/tools')?.value).toBe(300.5)
    expect(found(after, 'the-budget/the-spring-fair')?.value).toBe(400)
    // Rewritten by the group, it is changed where it is.
    ;(handbook.policies['the-budget'] as StatementPolicy).text += '\n\nThe treasurer reports on it each month.'
    const rewritten = await changed(handbook, 'the-budget/tools', 300)
    expect(rewritten.paths).toEqual(['policies/the-budget.json'])
    expect((rewritten.after.policies['the-budget'] as StatementPolicy).text).toContain('The treasurer reports on it each month.')
    await adoptable(rewritten.after, 'with more for tools')
  })

  it('is a limit in a rule, whose examples say what it does by then', async () => {
    const handbook = starting(first(), 'spending-money')
    // The group has rewritten it: it is no longer what its questions write.
    handbook.policies['who-approves-spending'].purpose = 'So that small things do not wait.'
    const limits = settingsIn(handbook).filter(({ policy }) => policy === 'who-approves-spending')
    expect(limits.map(({ kind, value }) => [kind, value])).toEqual([['money', 250], ['money', 1000]])
    expect(new Set(limits.map(({ label }) => label)).size).toBe(2)
    const { after, paths } = await changed(handbook, limits[0].id, 400)
    expect(paths).toEqual(['policies/who-approves-spending.json'])
    const policy = after.policies['who-approves-spending'] as ChoicePolicy
    expect(policy.purpose).toBe('So that small things do not wait.')
    await adoptable(after, 'with more for the treasurer')
    const { evaluator } = await tryOut(policy, after.organization)
    expect(evaluator.evaluate(policy.id, { 'expense-cost': 350, 'in-budget': true })).toMatchObject({ outcome: 'treasurer' })
  })

  it('keeps how long a meeting is when it is moved, where the group has rewritten its policy', async () => {
    const handbook = first()
    const day = handbook.policies['monthly-meeting-day'] as StatementPolicy
    day.notes = 'Bring a cup.'
    const [starts, ends] = ['starts', 'ends'].map((id) => day.terms?.find((term) => term.id === id)?.value)
    expect([starts, ends]).toEqual(['18:30', '19:30'])
    const { after } = await changed(handbook, 'monthly-meeting-day/starts', '19:00')
    expect((after.policies['monthly-meeting-day'] as StatementPolicy).terms).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'starts', value: '19:00' }), expect.objectContaining({ id: 'ends', value: '20:00' })]))
  })

  it('is nothing of what this organization does not keep itself', () => {
    const handbook = first()
    const theirs = structuredClone(handbook)
    const voting = theirs.policies['who-may-vote'] as PermissionPolicy
    theirs.policies['who-may-vote'] = { ...voting, from: 'trust' }
    expect(settingsIn(theirs).filter(({ policy }) => policy === 'who-may-vote')).toEqual([])
  })

  it('changes the one policy it is in, whichever of them it is', async () => {
    const handbook = first({ dues: 'yes' })
    for (const id of ['spending-money', 'a-room-or-a-space', 'membership-ends', 'dues-each-year']) addStarter(handbook, id)
    let some = 0
    for (const { id, kind, value, choices, least = 0, most = 1e6 } of settingsIn(handbook)) {
      const other = kind === 'yes-no' ? !value : kind === 'choice' ? choices!.find((choice) => choice.id !== value)!.id : kind === 'time' ? '10:15' : Number(value) + 1 <= most ? Number(value) + 1 : Math.max(least, Number(value) - 1)
      const { after, paths, setting } = await changed(handbook, id, other)
      expect([id, paths]).toEqual([id, [`policies/${setting.policy}.json`]])
      expect(found(after, id)?.value ?? other, id).toBe(other)
      some += 1
    }
    expect(some).toBeGreaterThan(30)
  }, 60_000)
})
