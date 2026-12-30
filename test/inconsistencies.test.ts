import { describe, expect, it } from 'vitest'
import { partsOf } from '@fairgarden/procedure/lib/agent/parts'
import { withReply } from '@fairgarden/procedure/lib/agent/reply'
import { touchedBy } from '@fairgarden/procedure/lib/handbook/changes'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { canonical, filesOf, handbookOf, INCONSISTENCIES } from '@fairgarden/procedure/lib/handbook/files'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { folderOf, handbookFromFolder, ownedIn, staleIn } from '@fairgarden/procedure/lib/handbook/folder'
import { inconsistenciesOf, policiesNamed, reopenInconsistency, settledSince, settleInconsistency } from '@fairgarden/procedure/lib/handbook/inconsistencies'
import { check } from '@fairgarden/procedure/lib/handbook/checks'
import { all, amount, among, choice, yesNo } from '@fairgarden/procedure/lib/handbook/library/helpers'
import { emptyHandbook, type ChoicePolicy, type Handbook, type Inconsistency } from '@fairgarden/procedure/lib/handbook/model'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { moveToPnp, suggestionsIn } from '@fairgarden/procedure/lib/handbook/suggestions'
import { sidesOf, textOf } from '@fairgarden/procedure/lib/handbook/text'
import { answering } from './helpers/answering'

/** Where documents a group had disagree with themselves: noted, shown, and settled in a draft. */

const written = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  for (const { form } of checklistOf(handbook)) form!.build(handbook, answering(form!.questions))
  return handbook
}

const EXPENSES: Inconsistency = {
  id: 'expenses-above-sixty',
  title: 'Who approves an expense above $60',
  question: 'Does an expense above $60 take two officers, or a vote of the members?',
  says: 'Section D.1 says two officers approve it.\n\nSection H.2 says the members vote on it first.',
  reading: 'The policies keep to H.2: the members vote.',
  policies: ['who-may-serve'],
}
const CLEANUP: Inconsistency = { id: 'cleanup-date', title: 'When plots are cleaned up', question: 'By October 31, or November 30?', says: 'C.4 says November 30; J.17 says October 31.', policies: [] }

const noting = (...inconsistencies: Inconsistency[]): Handbook => ({ ...written(), inconsistencies })

describe('inconsistencies', () => {
  it('are settled one at a time, and put back where they were', () => {
    const base = noting(EXPENSES, CLEANUP)
    const draft = structuredClone(base)
    settleInconsistency(draft, EXPENSES.id)
    expect(inconsistenciesOf(draft).map(({ id }) => id)).toEqual([CLEANUP.id])
    expect(settledSince(draft, base).map(({ id }) => id)).toEqual([EXPENSES.id])
    // The last one settled, and there is no list at all.
    settleInconsistency(draft, CLEANUP.id)
    expect(draft.inconsistencies).toBeUndefined()
    reopenInconsistency(draft, CLEANUP.id, base)
    reopenInconsistency(draft, EXPENSES.id, base)
    expect(inconsistenciesOf(draft).map(({ id }) => id)).toEqual([EXPENSES.id, CLEANUP.id])
    // Once is enough; and what the base never had is not made up.
    reopenInconsistency(draft, EXPENSES.id, base)
    reopenInconsistency(draft, 'never-noted', base)
    expect(inconsistenciesOf(draft)).toHaveLength(2)
    // What a draft never had to settle, it has not settled.
    expect(settledSince(written(), written())).toEqual([])
  })

  it('name the policies that are there, and the checks say when one is gone or one is noted twice', () => {
    const handbook = noting(EXPENSES, { ...CLEANUP, policies: ['gone'] }, { ...CLEANUP, title: 'Again' })
    expect(policiesNamed(handbook, EXPENSES)).toEqual(['who-may-serve'])
    expect(policiesNamed(handbook, { policies: ['gone'] })).toEqual([])
    const found = problemsIn(handbook).filter(({ about }) => about.kind === 'inconsistencies')
    expect(found.map(({ code, level, what }) => [code, level, what])).toEqual([
      ['inconsistency-unknown-policy', 'advice', CLEANUP.title],
      ['inconsistency-twice', 'error', 'Again'],
    ])
  })

  it('are kept in inconsistencies.rego, which nothing binds, and read back exactly', () => {
    const handbook = noting(EXPENSES, CLEANUP)
    const folder = folderOf(handbook)
    const rego = folder.get('inconsistencies.rego')!
    expect(rego).toContain('package handbook["maple-street-garden"].inconsistencies')
    expect(rego).toContain('#     list:\n#       - id: "expenses-above-sixty"')
    expect(rego).toContain('list := record.list')
    expect(ownedIn(folder)).toContain('inconsistencies.rego')
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
    expect(staleIn(folder)).toEqual([])
    // Settled, and the file goes with them.
    const settled = written()
    expect(folderOf(settled).has('inconsistencies.rego')).toBe(false)
    expect(staleIn(folder, settled)).toEqual(['inconsistencies.rego'])
  })

  it('are a file of a draft of their own, which says what was settled as a change, and changes none of the words', () => {
    const before = noting(EXPENSES, CLEANUP)
    expect(canonical(handbookOf(filesOf(before)))).toBe(canonical(before))
    const after = structuredClone(before)
    settleInconsistency(after, CLEANUP.id)
    expect(textOf(before, INCONSISTENCIES)).toContain('To settle: Does an expense above $60 take two officers, or a vote of the members?')
    expect(textOf(before, INCONSISTENCIES)).toContain(`Policies: ${before.policies['who-may-serve'].title}`)
    const { before: was, after: is } = sidesOf(before, after, INCONSISTENCIES)
    expect(was).toContain(CLEANUP.title)
    expect(was).not.toContain(EXPENSES.title)
    expect(is).toBe('')
    // Whoever acts between the members' meetings agrees to it, as to the checklist: no word of the bylaws changes.
    expect(touchedBy(before, after)).toMatchObject({ bylaws: false, lead: true })
  })

  it('are a part an agent can be given and give back, all of them at once', () => {
    const handbook = noting(EXPENSES)
    expect(partsOf(handbook)['inconsistencies.json']).toEqual([EXPENSES])
    expect(withReply(handbook, { put: { 'inconsistencies.json': [EXPENSES, CLEANUP] }, remove: [] }).inconsistencies).toEqual([EXPENSES, CLEANUP])
    // Which of the checks' findings one was noted from is kept, though an agent leaves it out: it would be found again.
    const found = { ...EXPENSES, finding: { id: 'budget-late', in: 'the-year', routine: 'budget', line: 'budget' } }
    expect(withReply(noting(found), { put: { 'inconsistencies.json': [{ ...EXPENSES, title: 'Who approves expenses' }, CLEANUP] }, remove: [] }).inconsistencies).toEqual([{ ...found, title: 'Who approves expenses' }, CLEANUP])
    // An empty list is none left.
    expect(withReply(handbook, { put: { 'inconsistencies.json': [] }, remove: [] }).inconsistencies).toBeUndefined()
  })
})

describe('two of a group’s own policies that overlap', () => {
  /** A table of who decides what, and a rule for who approves spending, as a garden might have them both. */
  const overlapping = (membersOverSixty: boolean): Handbook => {
    const handbook = written()
    const table: ChoicePolicy = {
      id: 'our-decision-table',
      title: 'Our decision table',
      topic: 'voting',
      kind: 'choice',
      lead: 'It is decided by',
      standard: 'meetings.fairgarden.org/policies/decision-threshold',
      facts: [choice('decision-kind', 'what is being decided', { purchases: 'approving purchases', other: 'anything else' })],
      outcomes: [
        { id: 'leadership', label: 'the leadership', authority: 'executive' },
        { id: 'members', label: 'the members', authority: 'membership' },
      ],
      cases: [{ id: 'buying', condition: all(among('decision-kind', 'purchases')), outcome: 'leadership' }],
      otherwise: 'members',
      examples: [
        { id: 'bench', title: 'Buying a bench', facts: { 'decision-kind': 'purchases' }, expect: { outcome: 'leadership' } },
        { id: 'rules', title: 'A new rule', facts: { 'decision-kind': 'other' }, expect: { outcome: 'members' } },
      ],
    }
    const spending: ChoicePolicy = {
      id: 'approving-a-purchase',
      title: 'Approving a purchase',
      topic: 'money',
      kind: 'choice',
      lead: 'A purchase is approved by',
      standard: 'finances.fairgarden.org/policies/spending-approval',
      facts: [yesNo('emergency', 'it is an emergency', 'it is not'), amount('expense-cost', 'its cost')],
      outcomes: [
        { id: 'leadership', label: 'the leadership', authority: 'executive' },
        { id: 'members', label: 'a vote of the members', authority: membersOverSixty ? 'membership' : 'executive' },
      ],
      cases: [{ id: 'large', condition: all({ fact: 'expense-cost', compare: 'more-than', to: { number: 60 } }), outcome: 'members' }],
      otherwise: 'leadership',
      examples: [
        { id: 'hose', title: 'A $40 hose', facts: { emergency: false, 'expense-cost': 40 }, expect: { outcome: 'leadership' } },
        { id: 'big-bench', title: 'A $150 bench', facts: { emergency: false, 'expense-cost': 150 }, expect: { outcome: 'members' } },
        { id: 'pipe', title: 'A burst pipe', facts: { emergency: true, 'expense-cost': 300 }, expect: { outcome: 'members' } },
      ],
    }
    handbook.policies[table.id] = table
    handbook.policies[spending.id] = spending
    handbook.pnp.chapters[0].policies.push(table.id, spending.id)
    return handbook
  }

  it('are asked the same thing, and where they have somebody different decide, the checks say so', async () => {
    const { report } = await check(overlapping(true))
    expect(report.examples.filter(({ passed }) => !passed)).toEqual([])
    const found = report.problems.filter(({ code }) => code === 'policies-disagree')
    // The $150 bench, and not the hose, which both give to the leadership, nor the pipe, which is an emergency.
    expect(found).toEqual([
      {
        code: 'policies-disagree',
        level: 'advice',
        about: { kind: 'policy', id: 'approving-a-purchase' },
        what: 'A $150 bench',
        disagrees: { says: 'a vote of the members', other: 'Our decision table', otherSays: 'the leadership' },
      },
    ])
  }, 60_000)

  it('say nothing where they agree, or the group has noted it already', async () => {
    expect((await check(overlapping(false))).report.problems.filter(({ code }) => code === 'policies-disagree')).toEqual([])
    const noted = overlapping(true)
    noted.inconsistencies = [{ ...EXPENSES, policies: ['approving-a-purchase', 'our-decision-table'] }]
    expect((await check(noted)).report.problems.filter(({ code }) => code === 'policies-disagree')).toEqual([])
  }, 60_000)
})

describe('a section of the bylaws that would be easier to keep up to date in the P&P', () => {
  const withRules = (): Handbook => {
    const handbook = written()
    handbook.policies['watering'] = { id: 'watering', title: 'Watering', topic: 'spaces', kind: 'statement', text: 'Water in the morning, and wind the hose.' }
    handbook.bylaws.articles.push({ id: 'garden-rules', title: 'Garden Rules', sections: [{ id: 'garden-rules', title: '', text: 'Water in the morning, and wind the hose after.', policy: 'watering' }] })
    return handbook
  }

  it('is suggested, with its words and policies moved as they are, and can be kept where it is', async () => {
    const handbook = withRules()
    const [suggestion, ...rest] = suggestionsIn(handbook)
    expect(rest.filter(({ section }) => section === 'garden-rules')).toEqual([])
    expect(suggestion).toMatchObject({ key: 'move:garden-rules/garden-rules', title: 'Garden Rules', policies: ['watering'], amount: false })
    // Kept in the bylaws, it is not suggested again.
    expect(suggestionsIn(handbook, new Set([suggestion.key])).some(({ key }) => key === suggestion.key)).toBe(false)

    const moved = structuredClone(handbook)
    const chapter = moveToPnp(moved, 'garden-rules', 'garden-rules')
    expect(moved.bylaws.articles.some(({ id }) => id === 'garden-rules')).toBe(false)
    expect(moved.pnp.chapters.find(({ id }) => id === chapter)).toMatchObject({ title: 'Garden Rules', intro: 'Water in the morning, and wind the hose after.', policy: 'watering' })
    expect(suggestionsIn(moved).some(({ policies }) => policies.includes('watering'))).toBe(false)
    expect((await check(moved)).report.problems.filter(({ level }) => level === 'error')).toEqual([])
    // A change to the bylaws all the same: the members agree to it.
    expect(touchedBy(handbook, moved).bylaws).toBe(true)
  }, 60_000)

  it('is not suggested where any rule in it governs, or something is set by its words', () => {
    const governing = withRules()
    governing.policies['watering'] = { ...governing.policies['watering'], topic: 'voting' }
    expect(suggestionsIn(governing).some(({ section }) => section === 'garden-rules')).toBe(false)
    const setting = withRules()
    const [procedure] = Object.values(setting.procedures)
    procedure.setIn = 'bylaws/garden-rules/garden-rules'
    expect(suggestionsIn(setting).some(({ section }) => section === 'garden-rules')).toBe(false)
  })
})
