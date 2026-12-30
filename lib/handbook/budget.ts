import { idFrom, MONTHS, type ChoicePolicy, type FactValue, type Handbook, type Id, type Month, type Origin, type Policy, type Term, type Test, type YearStart } from './model.ts'
import { ownPolicies, ownStandards, standardsIn } from './standards.ts'

/**
 * The budget: what the members expect to come in and to go out over a fiscal
 * year, line by line, as a policy they adopt. Each line is a term of it (see
 * `Term`), so its words and what a program is told are one thing. An expense
 * can be given to somebody to spend, up to its amount: a position, a
 * committee, or a task force, whose line goes back to the members' own rule
 * on spending once it has reported. A committee's head approves what is spent
 * from a line given to the committee.
 *
 * Each budget is for one fiscal year, which starts where the organization's
 * does (`fiscalYearOf`). The documents keep two at most: `the-budget`, the
 * newest, and `the-previous-budget`, which is still in effect until the
 * newest's year begins.
 *
 * A service asks whether something can be spent from it, and who approves it,
 * by the standard `finances.fairgarden.org/policies/budget-spending`: with the
 * line, the cost, what has been spent from the line already, and the fiscal
 * year, where it is not this one. The app answers it with a policy it works
 * out from the budgets (`budgetPolicy`); the policy every service runs, with
 * procedure's own (`policies/budget.rego`), which also says who approves it.
 * Past what is left, or off the budget, the members' rule on spending says
 * who does. A committee can say who approves what it spends from a line
 * given to it, in place of its head, by a policy of its own (`spendingOf`).
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export type BudgetLineTerm = Extract<Term, { type: 'budget-line' }>

/** The standard that says when an organization's fiscal year starts. */
export const FISCAL_YEAR = 'finances.fairgarden.org/policies/fiscal-year'

type Following = Pick<Handbook, 'policies'> & Partial<Pick<Handbook, 'origins'>>

/** When an organization's fiscal year starts, and who says so. */
export interface FiscalYear extends YearStart {
  /** Its own policy, or its own budget that starts then. */
  by?: Id
  /** Or an organization that it follows, whose fiscal year it is bound to. */
  of?: Pick<Origin, 'id' | 'name'>
}

/** As a policy that fills `FISCAL_YEAR` says it: May 1. */
const startIn = (policy: Policy | undefined): YearStart | undefined => {
  const month = policy?.terms?.find(({ id }) => id === 'starts-in')
  const day = policy?.terms?.find(({ id }) => id === 'starts-on')
  if (month?.type !== 'choice' || !MONTHS.includes(month.value as Month)) return undefined
  return { month: month.value as Month, day: day?.type === 'number' && Number.isInteger(day.value) && day.value >= 1 && day.value <= 31 ? day.value : 1 }
}

const ownFiscalYear = (handbook: Following): FiscalYear | undefined => {
  const policy = ownStandards(handbook).get(FISCAL_YEAR)
  const starts = startIn(policy)
  return starts && { ...starts, by: policy!.id }
}

/** As a policy among these documents says: its own, or one that came with a parent's. */
export const fiscalYearIn = (handbook: Following): YearStart | undefined => ownFiscalYear(handbook) ?? startIn(standardsIn(handbook).get(FISCAL_YEAR))

/** The one that those who follow these documents are bound to, where they say so: as an agreement to sponsor them does. */
export const fiscalYearBelow = (handbook: Following): YearStart | undefined => {
  const policy = ownStandards(handbook).get(FISCAL_YEAR)
  return policy?.bindsFollowers ? startIn(policy) : undefined
}

/** And the one that these documents are bound to by an organization they follow, whose documents are beside them or among them. */
export const fiscalYearAbove = ({ policies, origins = {} }: Following): FiscalYear | undefined => {
  for (const { kind, id, name, fiscalYear, holds = {} } of Object.values(origins)) {
    if (kind !== 'parent') continue
    const theirs = Object.fromEntries(Object.entries(policies).filter(([policy, { bindsFollowers }]) => bindsFollowers && Object.hasOwn(holds, `policies/${policy}`)))
    const starts = fiscalYear ?? startIn(standardsIn({ policies: theirs }).get(FISCAL_YEAR))
    if (starts) return { ...starts, of: { id, name } }
  }
  return undefined
}

/**
 * When the organization's fiscal year starts: as its own policy says; or else
 * as its own newest budget does; or else as an organization that it follows
 * has it, where that binds it. Whatever goes by the fiscal year asks here: the
 * questions that offer a month for the budget, and the checks.
 */
export const fiscalYearOf = (handbook: Following): FiscalYear | undefined => {
  const own = ownFiscalYear(handbook)
  if (own) return own
  const budget = budgetsOf({ policies: ownPolicies(handbook) }).find(({ starts }) => starts)
  if (!budget) return fiscalYearAbove(handbook)
  const [, month, day] = budget.starts!.split('-').map(Number)
  return { month: MONTHS[month - 1], day, by: budget.policy }
}

/** Whether a day is the first of a fiscal year that starts as `starts` says. */
export const startsFiscalYear = (day: string, starts: YearStart): boolean => {
  const [, month, date] = day.split('-').map(Number)
  return MONTHS[month - 1] === starts.month && date === starts.day
}

/** A budget: a policy with lines, and the fiscal year it is for, by its first day. */
export interface Budget {
  policy: Id
  title: string
  /** Its first day, where it says: `2024-05-01`. */
  starts?: string
  lines: BudgetLine[]
}

/** Every budget the documents keep, the newest first: the one adopted for the coming year, and the one before it. */
export const budgetsOf = (handbook: Pick<Handbook, 'policies'>): Budget[] =>
  Object.values(handbook.policies)
    .flatMap((policy): Budget[] => {
      const lines = budgetLinesOf({ policies: { [policy.id]: policy } })
      if (lines.length === 0) return []
      const year = policy.terms?.find((term) => term.type === 'fiscal-year')
      return [{ policy: policy.id, title: policy.title, ...(year ? { starts: year.value as string } : {}), lines }]
    })
    .sort((a, b) => (b.starts ?? '').localeCompare(a.starts ?? ''))

/** The year a budget's fiscal year starts in: 2024 for one from May 1, 2024. */
export const yearOf = (budget: Pick<Budget, 'starts'>): number | undefined => (budget.starts ? Number(budget.starts.slice(0, 4)) : undefined)

/** A line, with the policy that has it. */
export interface BudgetLine {
  /** The term's id, which is the line's: one only, in the whole of the documents. */
  id: Id
  label: string
  policy: Id
  flow: BudgetLineTerm['flow']
  amount: number
  category?: string
  /** Who may spend it, in the policy's words. */
  spentBy?: string
}

/** Every line the documents' budgets have, in the order of their policies and terms. */
export const budgetLinesOf = (handbook: Pick<Handbook, 'policies'>): BudgetLine[] =>
  Object.values(handbook.policies).flatMap((policy) =>
    (policy.terms ?? []).flatMap((term): BudgetLine[] =>
      term.type === 'budget-line'
        ? [
            {
              id: term.id,
              label: term.label,
              policy: policy.id,
              flow: term.flow,
              amount: term.value,
              ...(term.category ? { category: term.category } : {}),
              ...(term.spentBy ? { spentBy: term.spentBy } : {}),
            },
          ]
        : []
    )
  )

/** What comes in, less what goes out: a surplus where it is more than nothing, a deficit where it is less. */
export const balanceOf = (lines: readonly Pick<BudgetLine, 'flow' | 'amount'>[]): number =>
  Math.round(lines.reduce((sum, { flow, amount }) => sum + (flow === 'income' ? amount : -amount), 0) * 100) / 100

/** The policy, worked out from the budgets, that says whether something can be spent from a line: see above. */
export const SPENDING_FROM_THE_BUDGET = 'spending-from-the-budget'

const STATUS = [
  { id: 'within', label: 'within the budget' },
  { id: 'over', label: 'more than is left of the line' },
  { id: 'not-in-budget', label: 'not in the budget' },
]

const NONE = 'none'

/**
 * Whether a cost is within what is left of a line of the budget, more than
 * that, or not in the budget at all: asked with the line, the cost and what
 * has been spent from the line already; and with the fiscal year, where there
 * are two budgets. Who approves it is the policy every service runs' to add:
 * see `policies/budget.rego`. Undefined where no budget spends anything.
 */
export const budgetPolicy = (handbook: Pick<Handbook, 'policies'>): ChoicePolicy | undefined => {
  const budgets = budgetsOf(handbook)
    .map((budget) => ({ ...budget, lines: budget.lines.filter(({ flow }) => flow === 'expense') }))
    .filter(({ lines }) => lines.length > 0)
  if (budgets.length === 0) return undefined
  const several = budgets.length > 1 && budgets.every((budget) => yearOf(budget) !== undefined)
  const inYear = (budget: Budget): Test[] => (several ? [{ fact: 'fiscal-year', compare: 'equals', to: { number: yearOf(budget)! } }] : [])
  const taken: Id[] = []
  const caseId = (text: string) => {
    const id = idFrom(text, taken, 'case')
    taken.push(id)
    return id
  }
  // Each line once, as the newest budget names it.
  const choices = new Map<Id, string>()
  for (const budget of budgets) for (const { id, label } of budget.lines) if (!choices.has(id)) choices.set(id, label)
  const [newest] = budgets
  const [first] = newest.lines
  const told = (facts: Record<string, FactValue>) => ({ ...facts, ...(several ? { 'fiscal-year': yearOf(newest)! } : {}) })
  return {
    id: SPENDING_FROM_THE_BUDGET,
    title: 'Spending from the budget',
    topic: 'money',
    kind: 'choice',
    purpose: 'So that whoever is asked to approve something can see at once whether the budget has room for it.',
    notes: 'This is put together from the lines of the budget as it was adopted, and the one before it until the new one’s year begins.',
    lead: 'An expense is',
    outcomes: STATUS,
    facts: [
      { id: 'budget-line', type: 'choice', label: 'the line of the budget it is for', choices: [...[...choices].map(([id, label]) => ({ id, label })), { id: NONE, label: 'something not in the budget' }] },
      { id: 'expense-cost', type: 'money', label: 'what it costs' },
      { id: 'spent-on-line', type: 'money', label: 'what has been spent from the line already' },
      ...(several ? [{ id: 'fiscal-year', type: 'number' as const, label: 'the fiscal year it is spent in, by the year it starts in' }] : []),
    ],
    cases: budgets.flatMap((budget) => [
      ...budget.lines.map((line) => ({
        id: caseId(`within ${line.id}${several ? ` ${yearOf(budget)}` : ''}`),
        condition: {
          match: 'all' as const,
          tests: [
            { fact: 'budget-line', among: [line.id] },
            ...inYear(budget),
            { fact: 'expense-cost', compare: 'at-most' as const, to: { less: { number: line.amount, fact: 'spent-on-line' } } },
          ],
        },
        outcome: 'within',
      })),
      { id: caseId(`over${several ? ` ${yearOf(budget)}` : ''}`), condition: { match: 'all' as const, tests: [{ fact: 'budget-line', among: budget.lines.map(({ id }) => id) }, ...inYear(budget)] }, outcome: 'over' },
    ]),
    otherwise: 'not-in-budget',
    examples: [
      { id: 'room-left', title: `${first.label}, with room left`, facts: told({ 'budget-line': first.id, 'expense-cost': first.amount / 2, 'spent-on-line': 0 }), expect: { outcome: 'within' } },
      { id: 'the-last-of-it', title: `${first.label}, to the last cent`, facts: told({ 'budget-line': first.id, 'expense-cost': 1, 'spent-on-line': first.amount - 1 }), expect: { outcome: 'within' } },
      { id: 'a-cent-over', title: `${first.label}, a cent more than is left`, facts: told({ 'budget-line': first.id, 'expense-cost': 1.01, 'spent-on-line': first.amount - 1 }), expect: { outcome: 'over' } },
      { id: 'unplanned', title: 'Something nobody budgeted for', facts: told({ 'budget-line': NONE, 'expense-cost': 20, 'spent-on-line': 0 }), expect: { outcome: 'not-in-budget' } },
    ],
  }
}
