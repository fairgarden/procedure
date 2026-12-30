import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILTINS, readBundle } from '@fairgarden/policy'
import { linkedRego } from '@fairgarden/policy/build'
import { loadPolicy } from '@open-policy-agent/opa-wasm'
import { addCommittee } from '@fairgarden/procedure/lib/forms/outline'
import { balanceOf, budgetLinesOf, budgetsOf, SPENDING_FROM_THE_BUDGET, type BudgetLineTerm } from '@fairgarden/procedure/lib/handbook/budget'
import { touchedBy } from '@fairgarden/procedure/lib/handbook/changes'
import { check } from '@fairgarden/procedure/lib/handbook/checks'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { fillIn } from '@fairgarden/procedure/lib/handbook/english'
import { memoryFor } from '@fairgarden/procedure/lib/handbook/evaluate'
import { canonical, digestOf, filesOf } from '@fairgarden/procedure/lib/handbook/files'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { folderOf, handbookFromFolder } from '@fairgarden/procedure/lib/handbook/folder'
import { follow } from '@fairgarden/procedure/lib/handbook/inherit'
import { emptyHandbook, type Handbook, type StatementPolicy } from '@fairgarden/procedure/lib/handbook/model'
import { regoProblems } from '@fairgarden/procedure/lib/handbook/rego'
import { problemsIn } from '@fairgarden/procedure/lib/handbook/structure'
import { tryWith } from '@fairgarden/procedure/lib/handbook/trial'
import { answering } from './helpers/answering'

/** The budget: a policy the members adopt, whose lines can be given to somebody to spend. */

const LINES = {
  income: [{ label: 'Dues', amount: '600', reason: 'What the members pay each year.' }],
  expenses: [
    { label: 'The spring fair', amount: '400', category: 'Events', 'spent-by': 'the Events Committee', reason: 'Stalls and posters.' },
    { label: 'Tools', amount: '$250', category: 'Upkeep', 'spent-by': 'the Treasurer', reason: 'Replacing what breaks.' },
    { label: 'The seed swap', amount: '100', category: 'Events', 'spent-by': 'the Seed Swap Task Force', reason: 'Pots.' },
  ],
}

/** Adopting a budget, as the checklist's item writes it, for a fiscal year that starts in May. */
const adopt = (handbook: Handbook, given: Record<string, unknown> = {}) => {
  const item = checklistOf(handbook).find(({ id }) => id === 'adopting-a-budget')!
  item.form!.build(handbook, answering(item.form!.questions, { year: '2025', 'starts-in': 'may', ...LINES, ...given }))
}

const garden = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  addCommittee(handbook, 'Events Committee')
  adopt(handbook)
  return handbook
}

describe('the budget', () => {
  it('is the members’ to adopt, a line for each thing, in its words', () => {
    const handbook = garden()
    const budget = handbook.policies['the-budget'] as StatementPolicy
    expect(budget.title).toBe('The budget for 2025–26')
    expect(fillIn(budget.text, budget.terms, { currency: 'USD' })).toContain(
      'The members adopt this budget for the fiscal year from May 1, 2025 to April 30, 2026.\n\nIt expects to take in:\n- Dues: $600. What the members pay each year.'
    )
    expect(fillIn(budget.text, budget.terms, { currency: 'USD' })).toContain(
      'It expects to spend:\n- The spring fair, for events: $400, which the Events Committee may spend. Stalls and posters.\n- Tools, for upkeep: $250, which the Treasurer may spend.'
    )
    // When the fiscal year starts, where nothing said so before.
    const fiscal = handbook.policies['the-fiscal-year'] as StatementPolicy
    expect(fillIn(fiscal.text, fiscal.terms, { currency: 'USD' })).toBe('The fiscal year starts on May 1, and ends the day before, a year later.')
    expect(budgetLinesOf(handbook).map(({ id, flow, amount }) => [id, flow, amount])).toEqual([
      ['dues', 'income', 600],
      ['the-spring-fair', 'expense', 400],
      ['tools', 'expense', 250],
      ['the-seed-swap', 'expense', 100],
    ])
    expect(balanceOf(budgetLinesOf(handbook))).toBe(-150)
    expect(handbook.pnp.chapters[0]).toMatchObject({ title: 'The budget', adoptedBy: 'membership', policies: ['the-budget', 'the-fiscal-year'], procedures: ['drafting-the-budget'] })
    // Kept with what the members adopted, and read back as it was.
    const folder = folderOf(handbook)
    expect([...folder.keys()]).toContain('membership/the-budget/the-budget/the-budget.rego')
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
  })

  it('keeps the one before while it is in effect, and no older one', () => {
    const handbook = garden()
    adopt(handbook, { year: '2026', expenses: [{ label: 'The spring fair', amount: '450', category: 'Events', 'spent-by': '', reason: 'A bigger fair.' }] })
    expect([handbook.policies['the-budget'].title, handbook.policies['the-previous-budget'].title]).toEqual(['The budget for 2026–27', 'The budget for 2025–26'])
    // Answered again for the same year, the one before stays as it is.
    adopt(handbook, { year: '2026' })
    expect(handbook.policies['the-previous-budget'].title).toBe('The budget for 2025–26')
    adopt(handbook, { year: '2027' })
    expect([handbook.policies['the-budget'].title, handbook.policies['the-previous-budget'].title]).toEqual(['The budget for 2027–28', 'The budget for 2026–27'])
    expect(budgetsOf(handbook).map(({ policy }) => policy)).toEqual(['the-budget', 'the-previous-budget'])
  })

  it('is checked: a whole fiscal year, one budget for each, and lines given to a role there is or a task force', () => {
    const handbook = garden()
    const codes = (of: Handbook) => problemsIn(of).filter(({ code }) => code.startsWith('budget')).map(({ code, what }) => (what ? `${code}: ${what}` : code))
    expect(codes(handbook)).toEqual(['budget-spender-unknown: The seed swap: the Seed Swap Task Force'])
    // Held to when the fiscal year starts.
    const fiscal = handbook.policies['the-fiscal-year'] as StatementPolicy
    handbook.policies['the-fiscal-year'] = { ...fiscal, terms: fiscal.terms!.map((term) => (term.id === 'starts-in' && term.type === 'choice' ? { ...term, value: 'july' } : term)) }
    expect(codes(handbook)).toContain('budget-off-fiscal-year: 2025-05-01')
    handbook.policies['the-fiscal-year'] = fiscal
    // One for each year, and two kept at most.
    const budget = handbook.policies['the-budget'] as StatementPolicy
    handbook.policies.again = { ...budget, id: 'again' }
    expect(codes(handbook)).toContain('budget-year-twice: 2025-05-01')
    const year = (starts: string) => budget.terms!.map((term) => (term.type === 'fiscal-year' ? { ...term, value: starts } : term))
    // Nor one whose year overlaps another's, which would be two budgets for one day.
    handbook.policies.again = { ...budget, id: 'again', terms: year('2025-11-01') }
    expect(codes(handbook)).toContain('budget-year-twice: 2025-11-01')
    handbook.policies.again = { ...budget, id: 'again', title: 'The budget for 2024–25', terms: year('2024-05-01') }
    expect(codes(handbook).filter((code) => code.startsWith('budget-year-twice'))).toEqual([])
    handbook.policies.older = { ...budget, id: 'older', title: 'The budget for 2023–24', terms: year('2023-05-01') }
    expect(codes(handbook)).toContain('budgets-kept: The budget for 2023–24')
    delete handbook.policies['the-fiscal-year']
    expect(codes(handbook)).toContain('budget-without-fiscal-year')
  })

  it('goes back to the members when it changes, but for what a committee does with the lines it was given', () => {
    const [before, after] = [garden(), garden()]
    const touched = () => touchedBy(before, after)
    const budget = () => after.policies['the-budget'] as StatementPolicy
    const line = (id: string, change: Record<string, unknown>) => {
      after.policies['the-budget'] = { ...budget(), terms: budget().terms!.map((term) => (term.id === id ? ({ ...term, ...change } as typeof term) : term)) }
    }
    const add = (id: string, value: number, spentBy: string) => {
      after.policies['the-budget'] = {
        ...budget(),
        text: budget().text.replace('- {the-spring-fair}', `- {the-spring-fair}\n- {${id}}`),
        terms: [...budget().terms!, { id, label: id, type: 'budget-line', value, flow: 'expense', spentBy }],
      }
    }
    // Less for the fair, and the rest of it for a second one: the committee's to say.
    line('the-spring-fair', { value: 300 })
    expect(touched()).toEqual({ bylaws: false, committees: ['events-committee'], lead: false, chapters: ['the-budget'] })
    add('an-autumn-fair', 100, 'the Events Committee')
    expect(touched()).toMatchObject({ committees: ['events-committee'], lead: false })
    expect(touched().members).toBeUndefined()
    // A cent more than it was given is not.
    line('an-autumn-fair', { value: 100.01 })
    expect(touched()).toMatchObject({ committees: [], members: 'change' })
    line('an-autumn-fair', { value: 100 })
    // Nor is a line of anybody else's, or giving one away.
    line('an-autumn-fair', { spentBy: 'the Treasurer' })
    expect(touched().members).toBe('change')
    line('an-autumn-fair', { spentBy: 'the Events Committee' })
    line('tools', { value: 200 })
    expect(touched()).toMatchObject({ committees: [], members: 'change' })
    line('tools', { value: 250 })
    expect(touched().members).toBeUndefined()
    // Nor anything else that it says.
    after.policies['the-budget'] = { ...budget(), text: budget().text.replace('up to its amount', 'up to twice its amount') }
    expect(touched().members).toBe('change')
  })

  it('goes back to the members where a line is called what a committee’s is', () => {
    const [before, after] = [garden(), garden()]
    const budget = after.policies['the-budget'] as StatementPolicy
    const fair = budget.terms!.find(({ id }) => id === 'the-spring-fair')! as BudgetLineTerm
    after.policies['the-budget'] = { ...budget, terms: [...budget.terms!, { ...fair, label: 'A new roof', value: 9000, spentBy: 'the Treasurer' }] }
    expect(touchedBy(before, after)).toMatchObject({ committees: [], members: 'change' })
    // Nor could it be written as a rule.
    expect(regoProblems(after.policies['the-budget'])).toContain('More than one term is called the-spring-fair.')
  })

  it('goes back to the members where nobody touched it, and it says something else', () => {
    const before = garden()
    addCommittee(before, 'Tools Committee')
    const having = (change: (after: Handbook) => void) => {
      const after = structuredClone(before)
      change(after)
      return touchedBy(before, after)
    }
    const swapped = having(({ committees }) => {
      committees['events-committee'].name = 'Tools Committee'
      committees['tools-committee'].name = 'Events Committee'
    })
    expect(swapped).toMatchObject({ members: 'change', lead: true, chapters: ['the-budget'] })
    // Whoever takes a name that a line has.
    expect(having((after) => void addCommittee(after, 'Seed Swap Task Force')).members).toBe('change')
    // And what all of it is worth.
    expect(having(({ organization }) => void (organization.currency = 'KWD')).members).toBe('change')
    // One that only has another name now spends nothing until the budget says so, and that is all.
    expect(having(({ committees }) => void (committees['events-committee'].name = 'Gatherings Committee'))).toMatchObject({ lead: true })
    expect(having(({ committees }) => void (committees['events-committee'].name = 'Gatherings Committee')).members).toBeUndefined()
    // Another committee is the members' to create, and goes back on none of it.
    expect(having((after) => void addCommittee(after, 'Gatherings Committee')).members).toBe('adopt')
  })

  it('is its parent’s members’ who adopted it there, and not for those who follow them to vote on', () => {
    const [handbook, parent] = [garden(), garden()]
    follow(handbook, { name: 'The Trust', version: 1, handbook: parent })
    const later = structuredClone(handbook)
    adopt(parent, { income: [] })
    follow(later, { name: 'The Trust', version: 2, handbook: parent })
    expect(handbook.pnp.chapters.filter(({ adoptedBy }) => adoptedBy === 'membership')).toHaveLength(2)
    expect(touchedBy(handbook, later)).toMatchObject({ lead: true, bylaws: false })
    expect(touchedBy(handbook, later).members).toBeUndefined()
    // Their own is still theirs, and so is one that is said to be a parent's from now on.
    const mine = handbook.pnp.chapters.find(({ id }) => id === 'the-budget')!
    const said = structuredClone(handbook)
    said.origins['the-trust'].holds!['chapters/the-budget'] = digestOf(mine)
    const budget = said.policies['the-budget'] as StatementPolicy
    said.policies['the-budget'] = { ...budget, text: `${budget.text} Or twice that.` }
    expect(touchedBy(handbook, said).members).toBe('change')
  })

  it('is adopted anew each year, which goes back on nothing the members decided', () => {
    const before = garden()
    const after = garden()
    adopt(after, { year: '2026', expenses: [{ label: 'The spring fair', amount: '9000', category: 'Events', 'spent-by': 'the Events Committee', reason: 'A bigger fair.' }] })
    expect(touchedBy(before, after)).toMatchObject({ members: 'adopt', committees: [], lead: false })
    // But for this year's, changed while it is kept.
    const kept = after.policies['the-previous-budget'] as StatementPolicy
    after.policies['the-previous-budget'] = { ...kept, terms: kept.terms!.map((term) => (term.id === 'tools' ? ({ ...term, value: 900 } as typeof term) : term)) }
    expect(touchedBy(before, after).members).toBe('change')
  })

  it('is the board’s or the executive committee’s to adopt instead, where the group says so', () => {
    const handbook = garden()
    const theirs = structuredClone(handbook)
    adopt(theirs, { 'adopted-by': 'executive' })
    const chapter = (of: Handbook) => of.pnp.chapters.find(({ id }) => id === 'the-budget')!
    expect(chapter(theirs).adoptedBy).toBeUndefined()
    expect((theirs.policies['the-budget'] as StatementPolicy).text).toMatch(/^The executive committee adopts this budget/)
    // To take it from the members is theirs to agree to; after that it is not.
    expect(touchedBy(handbook, theirs).members).toBe('change')
    const later = structuredClone(theirs)
    adopt(later, { 'adopted-by': 'executive', income: [] })
    expect(touchedBy(theirs, later)).toMatchObject({ lead: true })
    expect(touchedBy(theirs, later).members).toBeUndefined()
    // Settled on the chapter itself since, it stays so until it is answered another way.
    delete chapter(handbook).adoptedBy
    adopt(handbook, { income: [] })
    expect(chapter(handbook).adoptedBy).toBeUndefined()
    adopt(theirs)
    expect(chapter(theirs).adoptedBy).toBe('membership')
    expect(problemsIn(theirs).filter(({ level }) => level === 'error')).toEqual([])
  })

  it('is adopted by whoever it says, in whichever chapter the group keeps it', () => {
    const handbook = garden()
    adopt(handbook, { 'adopted-by': 'executive' })
    const holding = () => handbook.pnp.chapters.filter(({ policies }) => policies.includes('the-budget'))
    holding()[0].title = 'Our money'
    adopt(handbook)
    expect(holding()).toMatchObject([{ id: 'the-budget', title: 'Our money', adoptedBy: 'membership' }])
    expect((handbook.policies['the-budget'] as StatementPolicy).text).toMatch(/^The members adopt this budget/)
    adopt(handbook, { 'adopted-by': 'executive' })
    expect(holding()[0]).not.toHaveProperty('adoptedBy')
    // With other things in it, those stay whose they were, and it has a chapter of its own.
    const kept: StatementPolicy = { id: 'the-safe', title: 'The safe', topic: 'money', kind: 'statement', text: 'Two people open the safe.' }
    handbook.policies[kept.id] = kept
    holding()[0].policies.push(kept.id)
    adopt(handbook)
    expect(holding()).toMatchObject([{ adoptedBy: 'membership' }])
    expect(holding()[0].policies).not.toContain('the-safe')
    expect(handbook.pnp.chapters.find(({ policies }) => policies.includes('the-safe'))).not.toHaveProperty('adoptedBy')
    expect(problemsIn(handbook).filter(({ level }) => level === 'error')).toEqual([])
  })

  it('gives each line to whoever spends it, and a committee’s to its head to approve, or its own rule', async () => {
    const handbook = garden()
    const ask = async (task: string) => (await tryWith(handbook, 'who-does-what')).evaluate('who-does-what', { task })
    expect(await ask('spending-the-spring-fair-2025')).toMatchObject({ authority: 'committee:events-committee' })
    expect(await ask('approving-the-spring-fair-2025')).toMatchObject({ authority: 'position:events-committee-head' })
    expect(await ask('spending-tools-2025')).toMatchObject({ authority: 'position:treasurer' })
    // A rule of the committee's own, in place of its head.
    handbook.policies['events-spending'] = {
      id: 'events-spending',
      title: 'Who approves the Events Committee’s spending',
      topic: 'money',
      kind: 'choice',
      spendingOf: 'events-committee',
      lead: 'What the committee spends is approved by',
      outcomes: [{ id: 'head', label: 'the Events Committee Head' }, { id: 'committee', label: 'the Events Committee' }],
      facts: [{ id: 'expense-cost', type: 'money', label: 'what it costs' }],
      cases: [{ id: 'small', condition: { match: 'all', tests: [{ fact: 'expense-cost', compare: 'at-most', to: { number: 50 } }] }, outcome: 'head' }],
      otherwise: 'committee',
      examples: [],
    }
    expect(await ask('approving-the-spring-fair-2025')).toMatchObject({ authority: 'policy:events-spending' })
    expect(problemsIn(handbook).filter(({ code }) => code.startsWith('spending-rule'))).toEqual([])
    handbook.policies['events-spending'].spendingOf = 'tools-committee'
    expect(problemsIn(handbook).map(({ code }) => code)).toContain('spending-rule-unknown')
  })

  it('can be tried with what has been spent already, in hundredths, for either year it keeps', async () => {
    const handbook = garden()
    adopt(handbook, { year: '2026', expenses: [{ label: 'The spring fair', amount: '450', category: 'Events', 'spent-by': '', reason: 'A bigger fair.' }] })
    const evaluator = await tryWith(handbook, SPENDING_FROM_THE_BUDGET)
    const ask = (facts: Record<string, unknown>) => evaluator.evaluate(SPENDING_FROM_THE_BUDGET, facts)
    expect(ask({ 'budget-line': 'the-spring-fair', 'expense-cost': 100.01, 'spent-on-line': 299.99, 'fiscal-year': 2025 })).toMatchObject({ outcome: 'within' })
    expect(ask({ 'budget-line': 'the-spring-fair', 'expense-cost': 100.02, 'spent-on-line': 299.99, 'fiscal-year': 2025 })).toMatchObject({ outcome: 'over' })
    expect(ask({ 'budget-line': 'the-spring-fair', 'expense-cost': 100.02, 'spent-on-line': 299.99, 'fiscal-year': 2026 })).toMatchObject({ outcome: 'within' })
    expect(ask({ 'budget-line': 'tools', 'expense-cost': 10, 'spent-on-line': 0, 'fiscal-year': 2026 })).toMatchObject({ outcome: 'not-in-budget' })
    expect(ask({ 'budget-line': 'none', 'expense-cost': 10, 'spent-on-line': 0, 'fiscal-year': 2026 })).toMatchObject({ outcome: 'not-in-budget' })
    // Its examples hold.
    expect((await check(handbook)).report.examples.filter(({ policy, passed }) => policy === SPENDING_FROM_THE_BUDGET && !passed)).toEqual([])
  })
})

const hasOpa = spawnSync(process.env.OPA ?? 'opa', ['version']).status === 0

describe.skipIf(!hasOpa)('the budget, in the policy every service runs', () => {
  it('says what can be spent from each line, who approves it, and what the budget has', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'procedure-budget-'))
    try {
      // With the members' own rule on spending, and the standards the build writes from the policies that answer them.
      const handbook = garden()
      const spending = checklistOf(handbook).find(({ id }) => id === 'spending')!
      spending.form!.build(handbook, answering(spending.form!.questions))
      const files = [...folderOf(handbook)].filter(([file]) => file.endsWith('.rego'))
      const linked = linkedRego(files.filter(([file]) => !file.endsWith('_test.rego')).map(([file, text]) => ({ layer: 0, file, text })))
      for (const [file, text] of [...files, ...linked.map(({ pkg, text }): [string, string] => [`standards/${pkg.replaceAll('.', '/')}.rego`, text])]) {
        mkdirSync(path.dirname(path.join(root, 'policies', file)), { recursive: true })
        writeFileSync(path.join(root, 'policies', file), text)
      }
      cpSync(path.resolve(import.meta.dirname, '../policies'), path.join(root, 'procedure'), { recursive: true })
      const ask = (query: string, facts: Record<string, unknown> = {}) => {
        writeFileSync(path.join(root, 'input.json'), JSON.stringify({ facts }))
        return JSON.parse(execFileSync(process.env.OPA ?? 'opa', ['eval', '-d', 'policies', '-d', 'procedure', '-i', 'input.json', '-f', 'raw', query], { cwd: root, encoding: 'utf8' })) as unknown
      }
      const fromBudget = 'data.org.fairgarden.finances.policies["budget-spending"].decision'
      expect(ask(fromBudget, { 'budget-line': 'the-spring-fair', 'expense-cost': 120, 'spent-on-line': 200 })).toMatchObject({
        outcome: 'within',
        approves: { authority: 'position:events-committee-head', label: 'the Events Committee Head' },
      })
      // Past what is left of a line, or off the budget, as the members' own rule says.
      expect(ask(fromBudget, { 'budget-line': 'tools', 'expense-cost': 300, 'spent-on-line': 0 })).toMatchObject({ outcome: 'over', approves: { outcome: 'members' } })
      expect(ask(fromBudget, { 'budget-line': 'none', 'expense-cost': 20 })).toMatchObject({ outcome: 'not-in-budget', approves: { outcome: 'members' } })
      expect(ask(fromBudget, { 'budget-line': 'the-seed-swap', 'expense-cost': 10, 'spent-on-line': 0 })).toMatchObject({ approves: { label: 'the Seed Swap Task Force' } })
      expect(ask(fromBudget, { 'budget-line': 'the-seed-swap', 'expense-cost': 10, 'spent-on-line': 0, 'spender-done': true })).toMatchObject({ approves: { outcome: 'treasurer' } })
      expect(ask('data.org.fairgarden.finances.budgets.totals[\"the-budget\"].balance')).toBe(-150)
      expect(ask('data.org.fairgarden.finances.facts.budget.known')).toEqual({ 'has-every-part': true, 'covers-the-fiscal-year': true })

      // Compiled to WebAssembly, as each service runs it, it knows what day it is too: without the fiscal year, the budget in effect today.
      execFileSync(process.env.OPA ?? 'opa', ['build', '-t', 'wasm', '-e', 'org/fairgarden/finances/policies/budget-spending/decision', '-o', 'bundle.tar.gz', 'policies', 'procedure'], { cwd: root, stdio: 'ignore' })
      const { wasm } = await readBundle(readFileSync(path.join(root, 'bundle.tar.gz')), { allowUnsigned: true })
      const policy = await loadPolicy(wasm, memoryFor(wasm), BUILTINS)
      for (const facts of [
        { 'budget-line': 'the-spring-fair', 'expense-cost': 120, 'spent-on-line': 200 },
        { 'budget-line': 'tools', 'expense-cost': 300, 'spent-on-line': 0 },
        { 'budget-line': 'none', 'expense-cost': 20 },
      ]) {
        const [{ result }] = policy.evaluate({ facts }, 'org/fairgarden/finances/policies/budget-spending/decision') as Array<{ result: unknown }>
        expect(result).toEqual(ask(fromBudget, facts))
      }
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
