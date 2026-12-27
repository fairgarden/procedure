import { describe, expect, it } from 'vitest'
import { authorityIn, policiesOf, tasksIn, WHO_DOES_EACH_STEP, WHO_DOES_WHAT } from '../../lib/handbook/authority.ts'
import { BLANKS, addBlank } from '../../lib/handbook/blanks.ts'
import { checklistOf } from '../../lib/handbook/checklist.ts'
import { policyText } from '../../lib/handbook/english.ts'
import { settable, setTerms } from '../../lib/handbook/adjust.ts'
import { FIRST_QUESTIONS, writeFirst } from '../../lib/handbook/first.ts'
import { linksIn, needsFor, reach } from '../../lib/handbook/links.ts'
import { policyToRego, regoOptions } from '../../lib/handbook/rego.ts'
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
      expect(`${policyText(policy, { currency: 'USD' })}`, policy.id).not.toMatch(/\{[a-z-]+\}/)
      expect(policyText(policy, { currency: 'USD' }), policy.id).not.toMatch(/\S {2}| [.,;]|\bof of\b/)
    }
  })

  it('changes both at once', () => {
    // Where nothing else says when they are paid, what the dues are says it.
    const alone = emptyHandbook()
    addStarter(alone, 'good-standing')
    const { dues } = alone.policies
    expect(policyText(handbook.policies.dues, { currency: 'USD' })).toMatch(/^Dues are \$20 a year for each member\./)
    expect(policyText(dues, { currency: 'USD' })).toMatch(/^Dues are \$20 a year for each member, paid in January\./)
    const changed = setTerms(dues, new Map([['amount', '35'], ['month', 'september'], ['nothing', '1']]))
    expect(policyText(changed, { currency: 'USD' })).toMatch(/^Dues are \$35 a year for each member, paid in September\./)
    expect(Object.fromEntries(changed.terms!.map((term) => [term.id, termValue(term)]))).toEqual({ amount: 35, month: 'september' })
    // What is no value of its kind is not taken.
    expect(setTerms(dues, new Map([['amount', 'lots'], ['month', 'smarch']]))).toEqual(dues)
    expect(settable(handbook.policies['the-officers']).map(({ id }) => id)).not.toContain('offices')
  })

  it('answers with what it settles', async () => {
    const { answer } = await asking('monthly-meeting-day', {})
    expect(answer).toMatchObject({ kind: 'statement', terms: { often: 'monthly', week: 'first', day: 'tuesday', notice: 7, special: 10, runs: 'the president' } })
    expect((await asking('the-officers', {})).answer).toMatchObject({ terms: { offices: ['president', 'vice-president', 'secretary', 'treasurer'], term: 1 } })
    expect((await asking('ending-the-group', { 'called-for-it': true, 'votes-for': 8, 'votes-cast': 12 })).answer).toMatchObject({ allow: true, terms: { assets: 'nonprofit' } })
  })
})

describe('a policy that goes by others', () => {
  it('asks for what every one of them has to know, and not for what they answer', () => {
    const links = linksIn(handbook.policies)
    expect(needsFor(links, 'electing-an-officer')).toEqual({
      policies: ['member-in-good-standing', 'who-may-serve', 'electing-an-officer'],
      needs: [
        { fact: 'dues-up-to-date', policy: 'member-in-good-standing', required: true },
        { fact: 'dues-waived', policy: 'member-in-good-standing', required: true },
        { fact: 'member-hours', policy: 'member-in-good-standing', required: true },
        { fact: 'served-two-terms', policy: 'who-may-serve', required: true },
        { fact: 'holds-another-office', policy: 'who-may-serve', required: true },
        { fact: 'candidate-votes', policy: 'electing-an-officer', required: true },
        { fact: 'votes-cast', policy: 'electing-an-officer', required: true },
      ],
    })
    const simulation = simulationOf(handbook, 'electing-an-officer')!
    expect(simulation.asking.map(({ title }) => title)).toEqual(['Electing an officer', 'A member in good standing', 'Who may serve as an officer'])
  })

  it('is answered all the way through, with why', async () => {
    const won = { 'candidate-votes': 9, 'votes-cast': 14, 'served-two-terms': false, 'holds-another-office': false, 'member-hours': 20 }
    const yes = await asking('electing-an-officer', { ...won, 'dues-up-to-date': true, 'dues-waived': false })
    expect(yes.answer).toMatchObject({ allow: true, missing: [] })
    const no = await asking('electing-an-officer', { ...won, 'dues-up-to-date': false, 'dues-waived': false })
    expect(no.answer).toMatchObject({ allow: false, reasons: { 'may-serve': expect.any(String) } })
    expect(no.behind.map(({ policy, answer }) => [policy, answer.kind === 'permission' && answer.allow])).toEqual([
      ['member-in-good-standing', false],
      ['who-may-serve', false],
    ])
    // What is missing is what would have to be known, not what it decides.
    expect((await asking('who-may-vote', {})).answer.missing).toContain('dues-up-to-date')
    expect((await asking('who-may-vote', {})).answer.missing).not.toContain('in-good-standing')
    // A service that knows the answer already can give it.
    expect((await asking('who-may-vote', { 'in-good-standing': true, 'time-since-joined': 12 })).answer).toMatchObject({ allow: true })
  })

  it('is told who would say so, where that is for a person to go by', async () => {
    const needs = needsFor(linksIn(handbook.policies), 'paying-back').needs
    expect(needs.filter(({ required }) => !required).map(({ fact }) => fact)).toEqual(['expense-cost', 'in-budget'])
    const told = { 'approved-first': true, 'receipt-given': true, 'receipt-days': 5 }
    expect(await asking('paying-back', told)).toMatchObject({ answer: { allow: true }, behind: [] })
    expect(await asking('paying-back', { ...told, 'expense-cost': 600, 'in-budget': true })).toMatchObject({
      answer: { allow: true },
      behind: [{ policy: 'who-approves-spending', answer: { outcome: 'executive-committee', authority: 'executive' } }],
    })
  })

  it('is answered by the Rego alone, which imports what it goes by, when that is not told', async () => {
    // Electing goes by who may serve, which goes by good standing in turn.
    expect(policyToRego(handbook.policies['electing-an-officer'], regoOptions(handbook))).toContain('import data.handbook["maple-street-garden"].policies["who-may-serve"]')
    expect(policyToRego(handbook.policies['who-may-serve'], regoOptions(handbook))).toContain('import data.handbook["maple-street-garden"].policies["member-in-good-standing"]')
    // One evaluation, no answers passed along: what good standing and who may serve go by is enough.
    const evaluator = await tryWith(handbook, 'electing-an-officer')
    const won = { 'candidate-votes': 9, 'votes-cast': 14, 'served-two-terms': false, 'holds-another-office': false, 'member-hours': 20, 'dues-waived': false }
    expect(evaluator.evaluate('electing-an-officer', { ...won, 'dues-up-to-date': true })).toMatchObject({ allow: true, missing: [] })
    expect(evaluator.evaluate('electing-an-officer', { ...won, 'dues-up-to-date': false })).toMatchObject({ allow: false, missing: [] })
    // Told, it goes by what it was told; and without what the other needs, the fact is missing, as before.
    expect(evaluator.evaluate('electing-an-officer', { ...won, 'dues-up-to-date': false, 'candidate-may-serve': true })).toMatchObject({ allow: true })
    expect(evaluator.evaluate('electing-an-officer', { 'candidate-votes': 9, 'votes-cast': 14 })).toMatchObject({ allow: false, missing: ['candidate-may-serve'] })
    // A choice says who would decide, and is never imported for a yes.
    expect(policyToRego(handbook.policies['paying-back'], regoOptions(handbook))).not.toContain('import data.handbook["maple-street-garden"].policies["who-approves-spending"]')
  })

  it('does not go round in a circle', () => {
    const circle = structuredClone(handbook.policies)
    const [vote, standing] = [circle['who-may-vote'], circle['member-in-good-standing']]
    if (!decides(vote) || !decides(standing)) throw new Error('they decide')
    const fact = standing.facts.find(({ id }) => id === 'dues-up-to-date')!
    if (fact.type === 'yes-no') fact.policy = 'who-may-vote'
    expect(needsFor(linksIn(circle), 'who-may-vote').needs.map((need) => need.fact)).toContain('dues-up-to-date')
    // Nor do its rules, which import neither of the two, so that they can be compiled.
    const options = regoOptions({ organization: handbook.organization, policies: circle })
    expect(policyToRego(vote, options)).not.toContain('import data.handbook["maple-street-garden"].policies["member-in-good-standing"]')
    expect(policyToRego(standing, options)).not.toContain('import data.handbook["maple-street-garden"].policies["who-may-vote"]')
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
    expect(await asked('pays-the-bills')).toMatchObject({ outcome: 'treasurer', label: 'the Treasurer', authority: 'position:treasurer' })
    expect(await asked('changing-the-bylaws')).toMatchObject({ authority: 'membership' })
    // Where that turns on something, the policy that says.
    expect(await asked('who-approves-spending')).toMatchObject({ authority: 'policy:who-approves-spending' })
    expect(await asked('anything-else')).toMatchObject({ authority: 'executive' })
    expect(await asked('no such thing')).toMatchObject({ outcome: null, missing: ['task'] })
    expect((await asking(WHO_DOES_EACH_STEP, { step: 'buying-something-pay' })).answer).toMatchObject({ authority: 'position:treasurer' })
    expect((await asking(WHO_DOES_EACH_STEP, { step: 'buying-something-ask' })).answer).toMatchObject({ label: 'the member who needs it', authority: null })
  })

  it('follows the documents, and is never kept in them', () => {
    const changed = structuredClone(handbook)
    changed.committees['tool-committee'] = { id: 'tool-committee', name: 'Tool Committee', handles: ['Keeps the tool shed'] }
    const policy = policiesOf(changed)[WHO_DOES_WHAT] as ChoicePolicy
    expect(policy.outcomes).toContainEqual({ id: 'tool-committee', label: 'the Tool Committee', authority: 'committee:tool-committee' })
    expect(changed.policies).not.toHaveProperty(WHO_DOES_WHAT)
    expect(policiesOf(emptyHandbook())).toEqual({})
  })
})

describe('a policy that goes by another, compiled to WebAssembly', () => {
  it('leaves Rego that OPA loads again: no two of a package’s rules end in the same word', async () => {
    const { compileHandbook } = await import('../../lib/handbook/compile.ts')
    const { opaPath } = await import('../../lib/handbook/opa.ts')
    const { execFileSync } = await import('node:child_process')
    const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const path = await import('node:path')
    // Who may serve goes by good standing, and reads facts whose ids are requirements' too.
    const compiled = await compileHandbook(written())
    const dir = mkdtempSync(path.join(tmpdir(), 'fg-procedure-wasm-'))
    try {
      const bundle = path.join(dir, 'bundle.tar.gz')
      writeFileSync(bundle, compiled.archive!)
      const out = execFileSync(await opaPath(), ['eval', '--bundle', bundle, '--format', 'raw', 'count(data.handbook["maple-street-garden"].policies) > 0'], { encoding: 'utf8' })
      expect(out.trim()).toBe('true')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
