import { describe, expect, it } from 'vitest'
import { authorityIn, policiesOf, tasksIn, WHO_DOES_EACH_STEP, WHO_DOES_WHAT } from '../../lib/handbook/authority.ts'
import { BLANKS, addBlank } from '../../lib/handbook/blanks.ts'
import { checklistOf } from '../../lib/handbook/checklist.ts'
import { policyText } from '../../lib/handbook/english.ts'
import { settable, setTerms } from '../../lib/handbook/adjust.ts'
import { FIRST_QUESTIONS, writeFirst } from '../../lib/handbook/first.ts'
import { linksIn, needsFor, reach } from '../../lib/handbook/links.ts'
import { decides, emptyHandbook, termValue, type ChoicePolicy, type Handbook } from '../../lib/handbook/model.ts'
import { simulationOf } from '../../lib/handbook/simulation.ts'
import { addStarter, buildStarter, STARTERS } from '../../lib/handbook/starters.ts'
import { tryWith } from '../../lib/handbook/trial.ts'
import { answering } from '../helpers/answering.ts'
import './fixtures.ts'

/**
 * What another program has from the documents: an answer to every policy a
 * template writes, the questions behind an answer whichever policies they
 * belong to, and the role that has the authority.
 */

const written = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  for (const { form } of checklistOf(handbook)) form!.build(handbook, answering(form!.questions))
  for (const starter of STARTERS) {
    if (starter.replaces) continue
    if (starter.questions) buildStarter(handbook, starter, answering(starter.questions))
    else addStarter(handbook, starter.id)
  }
  addBlank(handbook, BLANKS[0], answering(BLANKS[0].questions, { want: 'use the kitchen', who: 'standing' }))
  addBlank(handbook, BLANKS[2], answering(BLANKS[2].questions, { name: 'Dogs', text: 'Dogs stay on a lead' }))
  return handbook
}
const handbook = written()
const asking = async (id: string, facts: Record<string, unknown>) => {
  const evaluator = await tryWith(handbook, id)
  return reach(evaluator.links, id, facts, (policy, told) => evaluator.evaluate(policy, told))
}

describe('every template', () => {
  it('has something a program can use: an answer to a question, or what it settles', () => {
    const silent = Object.values(handbook.policies).filter((policy) => !decides(policy) && !policy.terms?.length)
    expect(silent.map(({ id }) => id)).toEqual([])
  })

  it('says each thing it settles in its own words, so the two cannot differ', () => {
    for (const policy of Object.values(handbook.policies)) {
      const words = `${policy.kind === 'statement' ? policy.text : ''}\n${policy.notes ?? ''}`
      for (const { id } of policy.terms ?? []) expect(words, `${policy.id}.${id}`).toContain(`{${id}}`)
      // Nothing is left as a name in braces.
      expect(`${policyText(policy, { currency: 'USD' })}`, policy.id).not.toMatch(/\{[a-z_]+\}/)
      expect(policyText(policy, { currency: 'USD' }), policy.id).not.toMatch(/\S {2}| [.,;]|\bof of\b/)
    }
  })

  it('changes both at once', () => {
    const { dues } = handbook.policies
    expect(policyText(dues, { currency: 'USD' })).toMatch(/^Dues are \$20 a year for each member, paid in January\./)
    const changed = setTerms(dues, new Map([['amount', '35'], ['month', 'september'], ['nothing', '1']]))
    expect(policyText(changed, { currency: 'USD' })).toMatch(/^Dues are \$35 a year for each member, paid in September\./)
    expect(Object.fromEntries(changed.terms!.map((term) => [term.id, termValue(term)]))).toEqual({ amount: 35, month: 'september' })
    // What is no value of its kind is not taken.
    expect(setTerms(dues, new Map([['amount', 'lots'], ['month', 'smarch']]))).toEqual(dues)
    expect(settable(handbook.policies.the_officers).map(({ id }) => id)).not.toContain('offices')
  })

  it('answers with what it settles', async () => {
    const { answer } = await asking('monthly_meeting_day', {})
    expect(answer).toMatchObject({ kind: 'statement', terms: { often: 'monthly', week: 'first', day: 'tuesday', notice: 7, special: 10, runs: 'the president' } })
    expect((await asking('the_officers', {})).answer).toMatchObject({ terms: { offices: ['president', 'vice_president', 'secretary', 'treasurer'], term: 1 } })
    expect((await asking('ending_the_group', { called_for_it: true, votes_for: 8, votes_cast: 12 })).answer).toMatchObject({ allow: true, terms: { assets: 'nonprofit' } })
  })
})

describe('a policy that goes by others', () => {
  it('asks for what every one of them has to know, and not for what they answer', () => {
    const links = linksIn(handbook.policies)
    expect(needsFor(links, 'electing_an_officer')).toEqual({
      policies: ['member_in_good_standing', 'who_may_serve', 'electing_an_officer'],
      needs: [
        { fact: 'dues_paid', policy: 'member_in_good_standing', required: true },
        { fact: 'dues_waived', policy: 'member_in_good_standing', required: true },
        { fact: 'member_hours', policy: 'member_in_good_standing', required: true },
        { fact: 'served_two_terms', policy: 'who_may_serve', required: true },
        { fact: 'holds_another_office', policy: 'who_may_serve', required: true },
        { fact: 'candidate_votes', policy: 'electing_an_officer', required: true },
        { fact: 'votes_cast', policy: 'electing_an_officer', required: true },
      ],
    })
    const simulation = simulationOf(handbook, 'electing_an_officer')!
    expect(simulation.asking.map(({ title }) => title)).toEqual(['Electing an officer', 'A member in good standing', 'Who may serve as an officer'])
  })

  it('is answered all the way through, with why', async () => {
    const won = { candidate_votes: 9, votes_cast: 14, served_two_terms: false, holds_another_office: false, member_hours: 20 }
    const yes = await asking('electing_an_officer', { ...won, dues_paid: true, dues_waived: false })
    expect(yes.answer).toMatchObject({ allow: true, missing: [] })
    const no = await asking('electing_an_officer', { ...won, dues_paid: false, dues_waived: false })
    expect(no.answer).toMatchObject({ allow: false, reasons: { may_serve: expect.any(String) } })
    expect(no.behind.map(({ policy, answer }) => [policy, answer.kind === 'permission' && answer.allow])).toEqual([
      ['member_in_good_standing', false],
      ['who_may_serve', false],
    ])
    // What is missing is what would have to be known, not what it decides.
    expect((await asking('who_may_vote', {})).answer.missing).toContain('dues_paid')
    expect((await asking('who_may_vote', {})).answer.missing).not.toContain('in_good_standing')
    // A service that knows the answer already can give it.
    expect((await asking('who_may_vote', { in_good_standing: true, time_since_joined: 12 })).answer).toMatchObject({ allow: true })
  })

  it('is told who would say so, where that is for a person to go by', async () => {
    const needs = needsFor(linksIn(handbook.policies), 'paying_back').needs
    expect(needs.filter(({ required }) => !required).map(({ fact }) => fact)).toEqual(['expense_cost', 'in_budget'])
    const told = { approved_first: true, receipt_given: true, receipt_days: 5 }
    expect(await asking('paying_back', told)).toMatchObject({ answer: { allow: true }, behind: [] })
    expect(await asking('paying_back', { ...told, expense_cost: 600, in_budget: true })).toMatchObject({
      answer: { allow: true },
      behind: [{ policy: 'who_approves_spending', answer: { outcome: 'executive_committee', authority: 'executive' } }],
    })
  })

  it('does not go round in a circle', () => {
    const circle = structuredClone(handbook.policies)
    const [vote, standing] = [circle.who_may_vote, circle.member_in_good_standing]
    if (!decides(vote) || !decides(standing)) throw new Error('they decide')
    const fact = standing.facts.find(({ id }) => id === 'dues_paid')!
    if (fact.type === 'yes_no') fact.policy = 'who_may_vote'
    expect(needsFor(linksIn(circle), 'who_may_vote').needs.map((need) => need.fact)).toContain('dues_paid')
  })
})

describe('whose something is', () => {
  it('is read from what the documents say, whatever it is called', () => {
    expect(['The treasurer', 'the members at a meeting', 'any officer', 'the executive committee', 'The applicant', 'The member who paid', 'the members of the local group'].map((words) => authorityIn(handbook, words))).toEqual([
      'position:treasurer', 'membership', 'officers', 'executive', undefined, undefined, undefined,
    ])
    expect(tasksIn('Looks after the money, keeps the accounts, and pays the bills.')).toEqual(['Looks after the money', 'Keeps the accounts', 'Pays the bills'])
    expect(tasksIn('Books the hall')).toEqual(['Books the hall'])
  })

  it('is asked with a task, and answered with the role', async () => {
    const asked = async (task: string) => (await asking(WHO_DOES_WHAT, { task })).answer
    expect(await asked('pays_the_bills')).toMatchObject({ outcome: 'treasurer', label: 'the Treasurer', authority: 'position:treasurer' })
    expect(await asked('changing_the_bylaws')).toMatchObject({ authority: 'membership' })
    // Where that turns on something, the policy that says.
    expect(await asked('who_approves_spending')).toMatchObject({ authority: 'policy:who_approves_spending' })
    expect(await asked('anything_else')).toMatchObject({ authority: 'executive' })
    expect(await asked('no such thing')).toMatchObject({ outcome: null, missing: ['task'] })
    expect((await asking(WHO_DOES_EACH_STEP, { step: 'buying_something_pay' })).answer).toMatchObject({ authority: 'position:treasurer' })
    expect((await asking(WHO_DOES_EACH_STEP, { step: 'buying_something_ask' })).answer).toMatchObject({ label: 'the member who needs it', authority: null })
  })

  it('follows the documents, and is never kept in them', () => {
    const changed = structuredClone(handbook)
    changed.committees.tool_committee = { id: 'tool_committee', name: 'Tool Committee', handles: ['Keeps the tool shed'] }
    const policy = policiesOf(changed)[WHO_DOES_WHAT] as ChoicePolicy
    expect(policy.outcomes).toContainEqual({ id: 'tool_committee', label: 'the Tool Committee', authority: 'committee:tool_committee' })
    expect(changed.policies).not.toHaveProperty(WHO_DOES_WHAT)
    expect(policiesOf(emptyHandbook())).toEqual({})
  })
})
