import { readNumber } from '../forms/fields.ts'
import { agree, knobsIn, settable, setTerms, turn, type Ask } from './adjust.ts'
import { askedFor, formFor, itemIn, questionsIn, type Form } from './checklist.ts'
import { unheldIn } from './coming-up.ts'
import { capitalize, conditionInEnglish, limitInEnglish, lowerFirst } from './english.ts'
import { canonical, differingIn, filesOf, type Files } from './files.ts'
import { minutesFrom, minutesOn } from './regular-days.ts'
import { isFixed } from './repository.ts'
import { decides, TimeOfDay, type DecidingPolicy, type Handbook, type Id, type Policy, type Term } from './model.ts'
import { isAsked, readAnswers, wholeOnly, type Option, type Question } from './questions.ts'
import { inOrder } from './placement.ts'
import { stillHas } from './still-says.ts'
import { STARTERS } from './starters.ts'

/**
 * What in the documents can be changed by a value alone: what *Adjust* has a
 * box for, and what a line of the budget comes to. So a motion can be about
 * one of them, "that the dues be {amount} a year", and the change it makes is
 * known before anybody votes on it.
 *
 * What was written from questions is changed by answering the one question
 * again, as its form would: only those where that changes a value in one
 * policy and nothing else. What a group has written, or rewritten, is changed
 * where it is. Nothing here takes any writing, and nothing of another
 * organization's, or of the repository's, is here.
 */

export const SETTING_KINDS = ['number', 'money', 'choice', 'yes-no', 'time'] as const
export type SettingKind = (typeof SETTING_KINDS)[number]
export type SettingValue = number | string | boolean

export interface Setting {
  /** The same for as long as the policy has it: `dues/amount`. */
  id: string
  policy: Id
  /** The policy's title: "Dues". */
  title: string
  /** Which of its values it is, in words: "What a member pays for a year". */
  label: string
  kind: SettingKind
  /** What it is now. */
  value: SettingValue
  /** What the number is of, in the plural: "days". */
  unit?: string
  /** Of a choice. */
  choices?: { id: string; label: string }[]
  /** Of a number: the least and the most it can be, and whether only a whole one will do. */
  least?: number
  most?: number
  whole?: true
  /** It is a line of a budget, and which way its money goes. */
  line?: 'income' | 'expense'
}

/** How it is changed. The policy it is in, as it would be: undefined where that is no value for it. */
type Change = (value: SettingValue) => Handbook | undefined
type Known = Setting & {
  change: Change
  /** A rule whose examples say what it did, and are to say what it does. */
  rule?: true
  /** An answer that comes to something else as other things change: the month of something, by when they meet. What it came to is what was decided; and whether the documents still have it as it was picked. */
  comes?: (value: SettingValue) => boolean
}

const numeric = (value: SettingValue): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e12

/** A value as the box for it would have been filled in: undefined where it is no value of its kind, or not one it can have. */
const typed = ({ kind, choices, least = 0, most, whole }: Pick<Setting, 'kind' | 'choices' | 'least' | 'most' | 'whole'>, value: SettingValue): string | undefined => {
  switch (kind) {
    case 'number':
    case 'money':
      return numeric(value) && value >= least && (most === undefined || value <= most) && (!whole || Number.isInteger(value)) ? String(value) : undefined
    case 'yes-no':
      return typeof value === 'boolean' ? (value ? 'yes' : 'no') : undefined
    case 'choice':
      return typeof value === 'string' && choices?.some(({ id }) => id === value) ? value : undefined
    case 'time':
      return TimeOfDay.safeParse(value).success ? String(value) : undefined
  }
}

const withPolicy = (handbook: Handbook, policy: Policy): Handbook => ({ ...handbook, policies: { ...handbook.policies, [policy.id]: policy } })

/*
 * Written, or rewritten, by the group: changed where it is.
 */

/** Something with a start and an end is as long as it was, whenever it starts. */
const asLong = (policy: Policy, values: ReadonlyMap<Id, string>): ReadonlyMap<Id, string> => {
  const [starts, ends] = ['starts', 'ends'].map((id) => policy.terms?.find((term) => term.id === id))
  const moved = values.get('starts')
  return moved !== undefined && !values.has('ends') && starts?.type === 'time' && ends?.type === 'time' ? new Map([...values, ['ends', minutesOn(moved, minutesFrom(starts.value, ends.value))]]) : values
}

const ofTerm = (handbook: Handbook, policy: Policy, term: Term): Known[] => {
  const said = { id: `${policy.id}/${term.id}`, policy: policy.id, title: policy.title, label: term.label.trim() }
  const known = (setting: Pick<Setting, 'kind' | 'value'> & Partial<Setting>): Known[] => {
    const whole = { ...said, ...setting }
    return [
      {
        ...whole,
        change: (value) => {
          const answer = typed(whole, value)
          return answer === undefined ? undefined : withPolicy(handbook, setTerms(policy, asLong(policy, new Map([[term.id, answer]]))))
        },
      },
    ]
  }
  // One with no name could not be asked for.
  if (!said.label) return []
  switch (term.type) {
    case 'number':
      return known({ kind: 'number', value: term.value, ...(term.unit ? { unit: term.unit } : {}) })
    case 'money':
      return known({ kind: 'money', value: term.value })
    case 'budget-line':
      return known({ kind: 'money', value: term.value, line: term.flow })
    case 'yes-no':
      return known({ kind: 'yes-no', value: term.value })
    case 'choice':
      return known({ kind: 'choice', value: term.value, choices: term.choices })
    case 'time':
      return known({ kind: 'time', value: term.value })
    case 'share':
    case 'text':
    case 'list':
    case 'schedule':
    case 'fiscal-year':
    case 'months':
    case 'question':
      return []
  }
}

const rulesOf = (policy: DecidingPolicy) => (policy.kind === 'permission' ? policy.requirements : policy.cases)

const ofRules = (handbook: Handbook, policy: DecidingPolicy): Known[] => {
  const { currency } = handbook.organization
  const knobs = rulesOf(policy).flatMap((rule, index) => knobsIn(policy, index).map((knob) => ({ ...knob, rule })))
  return (
    knobs.map(({ at, fact, compare, value, rule }): Known => {
      const [, half, test] = at.split('.')
      const limit = limitInEnglish(fact, compare)
      // An answer is known by its name, and one of two limits on the same thing by all that is asked with it.
      const outcome = policy.kind === 'choice' && 'outcome' in rule ? policy.outcomes.find(({ id }) => id === rule.outcome)?.label : undefined
      const alike = knobs.filter((other) => other.fact.id === fact.id && other.compare === compare).length > 1
      const says = outcome ? `${capitalize(outcome)}: ${lowerFirst(limit)}` : alike ? `${limit}: ${conditionInEnglish(rule[half as 'condition']!, policy, { currency })}` : limit
      const setting = {
        id: `${policy.id}/${rule.id}/${half}/${test}`,
        policy: policy.id,
        title: policy.title,
        label: says,
        kind: fact.type,
        value,
        ...(fact.type === 'number' && fact.unit ? { unit: fact.unit } : {}),
      }
      return { ...setting, rule: true, change: (next) => (typed(setting, next) === undefined ? undefined : withPolicy(handbook, turn(policy, new Map([[at, Number(next)]])))) }
    })
  )
}

/*
 * Written from questions: changed by answering one of them again.
 */

/** How its questions are answered now, each by its id, as a form would send it: a number as text. */
export const answersOf = (questions: readonly Question[]): Map<Id, unknown> =>
  new Map(questions.flatMap((each): [Id, unknown][] => [[each.id, each.kind === 'number' ? String(each.value) : each.value], ...(each.kind === 'number' && each.units ? [[`${each.id}-unit`, each.units.value] as [Id, unknown]] : [])]))

/** Some documents with a form answered again. Undefined where that leaves too little to write from. With `changed`, the only question that is answered otherwise, what was written from the others stays as it is where the starter can tell. */
export const answeredWith = (handbook: Handbook, form: Form, questions: readonly Question[], answers: ReadonlyMap<Id, unknown>, changed?: { only: Id | undefined }): Handbook | undefined => {
  const next = structuredClone(handbook)
  try {
    form.build(next, readAnswers(questions, (id) => answers.get(id), changed))
  } catch {
    return undefined
  }
  return next
}

/** The same with one of its questions answered otherwise, and the others as they are. */
const answered = (handbook: Handbook, form: Form, questions: readonly Question[], question?: Id, answer?: unknown): Handbook | undefined =>
  answeredWith(handbook, form, questions, question === undefined ? answersOf(questions) : answersOf(questions).set(question, answer), { only: question })

/** The one policy that differs, where nothing else does. */
const onlyPolicy = (before: Files, after: Handbook | undefined): Id | undefined => {
  const now = after && filesOf(after)
  const [only, ...rest] = now ? differingIn(before, now) : []
  return only?.startsWith('policies/') && rest.length === 0 && before[only] !== undefined && now![only] !== undefined ? only.slice('policies/'.length, -'.json'.length) : undefined
}

/** The form at one of the places where questions are: `checklist/meetings`, `starters/spending-money`. */
export const formAt = (handbook: Handbook, at: string): Form | undefined => {
  const [kind, id] = at.split('/')
  const starter = STARTERS.find((candidate) => candidate.id === id)
  return kind === 'checklist' ? itemIn(handbook, id)?.form : starter && formFor(starter)
}

/** What each question of a form settles, where it is a value of one policy. Undefined where the group has rewritten any of what the form writes: it would be written over. */
const ofForm = (handbook: Handbook, form: Form): Known[] | undefined => {
  const questions = questionsIn(handbook, form)
  const [files, again] = [filesOf(handbook), answered(handbook, form, questions)]
  if (!again || differingIn(files, filesOf(again)).length > 0) return undefined
  const value = (question: Question) => question.value
  return questions.flatMap((question): Known[] => {
    if (!isAsked(questions, question, value)) return []
    // Another's, or the repository's, is not this group's to change.
    const ours = (id: Id | undefined) => (id !== undefined && !isFixed(handbook, { kind: 'policies', id }) ? id : undefined)
    const which = (answer: string) => ours(onlyPolicy(files, answered(handbook, form, questions, question.id, answer)))
    const known = (id: Id | undefined, { at = question.id, ...setting }: Pick<Setting, 'kind' | 'value'> & Partial<Known> & { at?: Id }, asAnswer: (typed: string) => unknown = (answer) => answer): Known[] => {
      if (id === undefined) return []
      const policy = handbook.policies[id]
      const said = policy.terms?.find((term) => term.id === at)?.label.trim() || question.label
      const whole = { id: `${id}/${at}`, policy: id, title: policy.title, label: said, ...setting }
      return [
        {
          ...whole,
          change: (next) => {
            const answer = typed(whole, next)
            const after = answer === undefined ? undefined : answered(handbook, form, questions, question.id, asAnswer(answer))
            // The same again changes nothing, and is a value for it all the same.
            return after && (onlyPolicy(files, after) === id || differingIn(files, filesOf(after)).length === 0) ? after : undefined
          },
        },
      ]
    }
    if (question.kind === 'number') {
      const next = question.value + 1 <= question.max ? question.value + 1 : question.value - 1
      if (next < question.min || question.comesTo) return []
      const unit = question.units ? question.units.options.find((option) => option.value === question.units!.value)?.label : question.unit
      return known(which(String(next)), { kind: question.money ? 'money' : 'number', value: question.value, least: question.min, most: question.max, ...(wholeOnly(question) ? { whole: true as const } : {}), ...(unit && !question.money ? { unit } : {}) })
    }
    if (question.kind === 'choice') {
      const comes = question.comesUp !== undefined || question.unheld !== undefined
      // What it was answered is not always what the documents say by now, as where the bylaws have since set another month.
      const says = ({ value }: Pick<Option, 'value'>) => {
        const after = answered(handbook, form, questions, question.id, value)
        return after !== undefined && differingIn(files, filesOf(after)).length === 0
      }
      const now = (comes && !says(question) && question.options.find(says)?.value) || question.value
      // Those that are a value of the same policy too: what another writes, or does away with, is more than that.
      const others = question.options.flatMap((option) => (option.value === now ? [] : [{ option, id: which(option.value) }]))
      const id = others.find((other) => other.id !== undefined)?.id
      const choices = question.options.filter((option) => option.value === now || others.some((other) => other.option === option && other.id === id))
      return known(id, { kind: 'choice', value: now, choices: choices.map((option) => ({ id: option.value, label: option.label })), ...(comes ? { comes: (value: SettingValue) => question.comesUp !== undefined && isInMonth(handbook, id, question.id, value) } : {}) })
    }
    if (question.kind === 'rows') {
      // Of a budget, what a line comes to: which line it is, is found by what another amount in its row changes.
      return question.value.flatMap((row, index) =>
        question.columns.flatMap(({ id: column }): Known[] => {
          const amount = readNumber(row[column] ?? '')
          if (amount === undefined) return []
          const having = (answer: string) => question.value.map((each, at) => (at === index ? { ...each, [column]: answer } : each))
          const after = answered(handbook, form, questions, question.id, having(String(amount + 1)))
          const id = ours(onlyPolicy(files, after))
          const line = id === undefined ? undefined : handbook.policies[id].terms?.find((term, at) => term.type === 'budget-line' && canonical(term) !== canonical(after!.policies[id].terms?.[at] ?? null))
          return line?.type === 'budget-line' ? known(id, { at: line.id, kind: 'money', value: line.value, line: line.flow }, having) : []
        })
      )
    }
    return question.kind === 'time' ? known(which(question.value === '09:00' ? '10:00' : '09:00'), { kind: 'time', value: question.value }) : []
  })
}

/** Whether the documents have something in the month that was picked for it: every three months from March is still so where June is another body's by now. */
const isInMonth = ({ policies }: Handbook, policy: Id | undefined, routine: Id, month: SettingValue): boolean => {
  const term = policy === undefined ? undefined : policies[policy].terms?.find(({ id }) => id === routine)
  return term?.type === 'schedule' && (term.value.months ?? []).some((each) => each === month)
}

/** `of` one policy alone, where only that is asked for. */
const knownIn = (handbook: Handbook, of?: Id): Known[] => {
  const forms = new Map<string, Known[] | undefined>()
  const found = inOrder(handbook, 'policies').flatMap((policy): Known[] => {
    if (of !== undefined && policy.id !== of) return []
    // The terms of who is bound by what are theirs too.
    if (isFixed(handbook, { kind: 'policies', id: policy.id }) || (policy.kind === 'statement' && (policy.binds || policy.agrees))) return []
    const at = askedFor(handbook, 'policies', policy.id)
    if (at !== undefined && !forms.has(at)) {
      const form = formAt(handbook, at)
      forms.set(at, form && ofForm(handbook, form))
    }
    const asked = at === undefined ? undefined : forms.get(at)
    if (asked) return asked.filter((setting) => setting.policy === policy.id)
    return [...settable(policy).flatMap((term) => ofTerm(handbook, policy, term)), ...(decides(policy) ? ofRules(handbook, policy) : [])]
  })
  // A question and a term can have one name: the first is the one there is.
  return [...new Map(found.toReversed().map((setting) => [setting.id, setting])).values()].toReversed()
}

/** Everything there is to change by a value alone, in the order the documents have it. */
export const settingsIn = (handbook: Handbook): Setting[] => settingsOf(knownIn(handbook))
const settingsOf = (known: readonly Known[]): Setting[] => known.map(({ change: _change, rule: _rule, comes: _comes, ...setting }) => setting)

/** One of them, by its name. */
export const settingIn = (handbook: Handbook, id: string): Setting | undefined => settingsOf(knownIn(handbook, id.split('/')[0]).filter((setting) => setting.id === id))[0]

/** Another value that it can have, to see by it where the documents say what it is. */
const another = ({ kind, value, choices, least = 0, most = Infinity }: Setting): SettingValue[] => {
  if (typeof value === 'number') return [value + 1, value - 1].filter((next) => next >= least && next <= most)
  if (typeof value === 'boolean') return [!value]
  return kind === 'time' ? [value === '09:00' ? '10:00' : '09:00'] : (choices ?? []).flatMap(({ id }) => (id === value ? [] : [id]))
}

/**
 * Whether it is this. By its name; or where nothing goes by that any more, as
 * once a policy that was written from questions is changed by hand, at the
 * place where the documents said it `then`. So is one that comes to something
 * else as other things change, where it is not in the month that was picked:
 * "the dues in April" are in May once nobody meets in April. Not where neither
 * is there.
 */
export const isSet = (handbook: Handbook, id: string, value: SettingValue, then?: Handbook): boolean => {
  const policy = id.split('/')[0]
  const now = knownIn(handbook, policy).find((setting) => setting.id === id)
  if (now && !(now.comes && then)) return now.value === value
  if (now?.value === value && now.comes?.(value)) return true
  const known = then && knownIn(then, policy).find((setting) => setting.id === id)
  if (!known || known.value !== value) return now?.value === value
  for (const next of another(known)) {
    const otherwise = known.change(next)
    if (otherwise) return stillHas(policy, { before: otherwise, after: then }, handbook)
  }
  return false
}

/**
 * Why a value can't be changed by a name that the questions of its policy have,
 * for whoever told a decision about it: it has no value of its own there now.
 * Undefined, where nothing there goes by that name at all.
 */
export const whyNotAlone = (handbook: Handbook, id: string): string | undefined => {
  const [policy, at] = id.split('/')
  const asked = Object.hasOwn(handbook.policies, policy) ? askedFor(handbook, 'policies', policy) : undefined
  const form = asked === undefined ? undefined : formAt(handbook, asked)
  const questions = form ? questionsIn(handbook, form) : []
  const question = questions.find((each) => each.id === at)
  if (!form || !question) return undefined
  const title = `“${handbook.policies[policy].title}”`
  if (!ofForm(handbook, form)) return `${title} has been changed by hand since it was written from its questions, and “${question.label}” is not a value of it any more. What it says now can be changed in a draft.`
  const of = question.kind === 'choice' && question.unheld ? questions.find((each) => each.id === question.unheld!.of) : undefined
  if (of?.kind === 'choice' && of.comesUp && !unheldIn({ ...of.comesUp, month: of.value })) return `“${question.label}” is not asked now: there is a meeting in each of its months.`
  return `Changing “${question.label}” would change more than ${title}, so it takes a draft.`
}

/**
 * The documents with one of them changed: `unknown` where there is no such
 * setting, and `unfit` where it cannot be that. A rule's examples say what it
 * does by then, asked of it as `trial.ts` has it: everybody who voted for the
 * number meant what follows from it.
 */
export const withSetting = async (handbook: Handbook, id: string, value: SettingValue, askOf: (policy: DecidingPolicy, handbook: Handbook) => Promise<Ask>): Promise<{ handbook: Handbook; setting: Setting } | 'unknown' | 'unfit'> => {
  const found = knownIn(handbook, id.split('/')[0]).find((setting) => setting.id === id)
  if (!found) return 'unknown'
  const { change, rule, comes: _comes, ...setting } = found
  const after = change(value)
  if (!after) return 'unfit'
  const policy = after.policies[setting.policy]
  if (!rule || !decides(policy) || canonical(policy) === canonical(handbook.policies[setting.policy])) return { handbook: after, setting }
  return { handbook: withPolicy(after, agree(policy, await askOf(policy, after), after.organization.currency)), setting }
}
