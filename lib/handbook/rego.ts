import { conditionsOf, factsIn } from './conditions.ts'
import { createHash } from 'node:crypto'
import { policiesOf } from './authority.ts'
import { itemText, letterFor, policyText, reasonFor, situationInEnglish, type EnglishOptions } from './english.ts'
import {
  COMPARISONS,
  decides,
  Id,
  termValue,
  type ChoicePolicy,
  type Condition,
  type DecidingPolicy,
  type Fact,
  type Handbook,
  type PermissionPolicy,
  type Policy,
  type StatementPolicy,
  type Term,
  type Test,
} from './model.ts'

/**
 * Policies as Rego, for Open Policy Agent to run and anyone to audit. Each
 * policy is a package, `handbook.policies.<id>`, whose `decision` is the
 * answer in `model.ts` word for word; each rule has the English it enforces
 * over it, and the package and decision carry it in their METADATA, so what
 * a member reads in the handbook is what `disclose` shows of the rules.
 *
 * Asked with `{"facts": {"<id>": value}}`.
 *
 * Every word in here came from someone who is not to be trusted with the
 * rules: a title, a label, a reason. None of it is ever written raw. In a
 * string it is escaped, in METADATA it is quoted YAML or a block scalar with
 * nothing in it that can end a line, and in a comment it is one line per
 * line, with nothing that can end one early. Ids are checked again here, so
 * a name in a rule can only ever be a name.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export interface RegoFile {
  /** Where it goes in a bundle: `handbook/policies/<id>.rego`. */
  path: string
  text: string
}

/** Something about a policy that cannot be written as rules. */
export class PolicyError extends Error {
  readonly policy: string

  constructor(policy: string, message: string) {
    super(message)
    this.name = 'PolicyError'
    this.policy = policy
  }
}

export const packageFor = (id: Id) => `handbook.policies.${id}`
export const policyPath = (id: Id) => `handbook/policies/${id}.rego`
export const testPath = (id: Id) => `handbook/tests/${id}_test.rego`
/** What a policy is asked as, in a bundle compiled to WebAssembly. */
export const entrypointFor = (id: Id) => `handbook/policies/${id}/decision`

/*
 * Words from strangers, made safe for where they go.
 */

// Anything that can end a line, turn text around, hide, or is not text at all.
// Built from code points, so that none of them is ever in this file itself.
const NONCHARACTERS = String.fromCharCode(0xfdd0, 0x2d, 0xfdef, 0xfffe, 0xffff)
const UNSAFE_CLASS = `[\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}\\p{Co}\\p{Cs}${NONCHARACTERS}]`
const UNSAFE = new RegExp(UNSAFE_CLASS, 'gu')
const UNSAFE_ONE = new RegExp(`^${UNSAFE_CLASS}$`, 'u')
const BREAKS = new RegExp(`\\r\\n|[\\n\\r\\v\\f${String.fromCharCode(0x85, 0x2028, 0x2029)}]`)
const REPLACEMENT = String.fromCharCode(0xfffd)

const unit = (code: number) => `\\u${code.toString(16).padStart(4, '0')}`

/**
 * A Rego string literal. JSON's escapes are Rego's; JSON leaves some line and
 * direction marks as they are, so those are escaped too.
 */
export const regoString = (text: string): string =>
  JSON.stringify(text).replace(UNSAFE, (character) =>
    Array.from({ length: character.length }, (_, index) => unit(character.charCodeAt(index))).join('')
  )

/** A YAML double-quoted scalar, escaping anything YAML or a reader could take as more than a letter. */
export const yamlString = (text: string): string => {
  let quoted = '"'
  for (const character of text.toWellFormed()) {
    const code = character.codePointAt(0)!
    if (character === '\\') quoted += '\\\\'
    else if (character === '"') quoted += '\\"'
    else if (UNSAFE_ONE.test(character)) quoted += code > 0xffff ? `\\U${code.toString(16).padStart(8, '0')}` : unit(code)
    else quoted += character
  }
  return `${quoted}"`
}

/** One line of a comment or a block scalar: nothing in it can end it, or hide what follows. */
const safeLine = (line: string) =>
  line
    .toWellFormed()
    .replace(UNSAFE, (character) => (character === '\t' ? ' ' : REPLACEMENT))
    .trimEnd()

const linesOf = (text: string) => text.split(BREAKS).map(safeLine)

const WIDTH = 78

/** A line wrapped at a word, keeping its indent, with any further lines under its text after "(a) ". */
const wrap = (line: string): string[] => {
  const indent = /^ */.exec(line)![0]
  const hang = indent + ' '.repeat(/^\([a-z]+\) /.exec(line.slice(indent.length))?.[0].length ?? 0)
  const words = line.slice(indent.length).split(/ +/).filter(Boolean)
  const lines: string[] = []
  let current = indent
  for (const word of words) {
    const fresh = current.trim() === ''
    // OPA starts reading METADATA at any comment that begins with the word;
    // no line here may, whatever someone typed.
    if (!fresh && current.length + 1 + word.length > WIDTH && !word.startsWith('METADATA')) {
      lines.push(current)
      current = `${hang}${word}`
    } else {
      current = fresh ? `${current}${word}` : `${current} ${word}`
    }
  }
  lines.push(current)
  return lines
}

/** Comment lines, from text that may have come from anyone. */
const comment = (...texts: string[]): string[] =>
  texts
    .flatMap(linesOf)
    .flatMap((line) => (line.trim() ? wrap(line) : ['']))
    .map((line) => (line.trimStart().startsWith('METADATA') ? `> ${line}` : line))
    .map((line) => (line ? `# ${line}` : '#'))

/**
 * A literal block scalar's lines, or null when it cannot be one. Its first
 * line sets the indent, so it starts with no space of its own; and since OPA
 * starts a new METADATA block at any comment that begins with the word, even
 * inside one, no line may.
 */
const block = (text: string): string[] | null => {
  const lines = linesOf(text).map((line) => (line.trim() ? line : ''))
  const first = lines.findIndex(Boolean)
  if (first >= 0) lines[first] = lines[first].trimStart()
  while (lines.length > 0 && !lines.at(-1)) lines.pop()
  while (lines.length > 0 && !lines[0]) lines.shift()
  if (lines.some((line) => line.trimStart().startsWith('METADATA'))) return null
  return lines.map((line) => (line ? `#   ${line}` : '#'))
}

interface Metadata {
  title: string
  description?: string
  entrypoint?: boolean
  custom?: {
    kind: string
    topic: string
    facts?: Id[]
    /** Of those, the ones that another policy answers, and which. */
    answered_by?: Record<Id, Id>
    /** What it settles, for a program to read. */
    terms?: Id[]
  }
}

const metadata = ({ title, description, entrypoint, custom }: Metadata): string[] => {
  const lines = ['# METADATA', `# title: ${yamlString(title)}`]
  const described = description?.trim() ? block(description) : []
  // Laid out as it reads where it can be, and otherwise as one escaped line, exactly.
  if (described === null) lines.push(`# description: ${yamlString(description!.trim())}`)
  else if (described.length > 0) lines.push('# description: |-', ...described)
  if (entrypoint) lines.push('# entrypoint: true')
  if (custom) {
    lines.push('# custom:', `#   kind: ${custom.kind}`, `#   topic: ${yamlString(custom.topic)}`)
    for (const list of ['facts', 'terms'] as const) {
      const ids = custom[list]
      if (!ids) continue
      if (ids.length === 0) lines.push(`#   ${list}: []`)
      else lines.push(`#   ${list}:`, ...ids.map((id) => `#     - ${yamlString(id)}`))
    }
    const answered = Object.entries(custom.answered_by ?? {})
    if (answered.length > 0) lines.push('#   answered_by:', ...answered.map(([fact, policy]) => `#     ${name(fact)}: ${yamlString(policy)}`))
  }
  return lines
}

/** A number as Rego writes it; JavaScript's shortest form is exact, and valid JSON. */
const regoNumber = (value: number) => {
  if (!Number.isFinite(value)) throw new Error(`${value} is not a number Rego can hold`)
  return String(value)
}

/*
 * What cannot be written.
 */

const isId = (value: unknown): value is Id => Id.safeParse(value).success

/** Whatever about a policy stands in the way of writing it as rules, in English. */
export const regoProblems = (policy: Policy): string[] => {
  const problems: string[] = []
  if (!isId(policy.id)) return [`${JSON.stringify(String(policy.id))} is not a name for a policy.`]
  if (policy.kind !== 'permission' && policy.kind !== 'choice' && policy.kind !== 'statement') return ['It is neither a permission, a choice nor a statement.']

  const unique = (ids: unknown[], what: string) => {
    const seen = new Set<unknown>()
    for (const id of ids) {
      if (!isId(id)) problems.push(`${JSON.stringify(String(id))} is not a name for a ${what}.`)
      else if (seen.has(id)) problems.push(`More than one ${what} is called ${id}.`)
      seen.add(id)
    }
  }

  unique((policy.terms ?? []).map(({ id }) => id), 'term')
  for (const term of policy.terms ?? []) {
    if (term.type === 'choice') {
      unique(term.choices.map(({ id }) => id), `choice of ${term.id}`)
      if (!term.choices.some(({ id }) => id === term.value)) problems.push(`The term ${term.id} is ${JSON.stringify(String(term.value))}, which is not one of its choices.`)
    } else if (term.type === 'list') {
      unique(term.value.map(({ id }) => id), `part of ${term.id}`)
    } else if ((term.type === 'number' || term.type === 'money') && !Number.isFinite(term.value)) {
      problems.push(`The term ${term.id} is not a number.`)
    }
  }
  if (policy.kind === 'statement') return problems

  unique(policy.facts.map(({ id }) => id), 'fact')
  const facts = new Map(policy.facts.map((fact) => [fact.id, fact]))
  for (const fact of policy.facts) {
    if (fact.type === 'yes_no' && fact.policy !== undefined && !isId(fact.policy)) problems.push(`${JSON.stringify(String(fact.policy))} is not a name for a policy.`)
    if (fact.type === 'choice') {
      unique(fact.choices.map(({ id }) => id), `choice of ${fact.id}`)
      if (fact.choices.length === 0) problems.push(`The fact ${fact.id} has no choices.`)
    } else if (!['yes_no', 'number', 'money'].includes(fact.type)) {
      problems.push(`The fact ${fact.id} is of no type there is.`)
    }
  }

  const numeric = (id: Id) => {
    const fact = facts.get(id)
    return fact?.type === 'number' || fact?.type === 'money'
  }

  const checkTest = (test: Test, where: string) => {
    const fact = facts.get(test.fact)
    if (!fact) return problems.push(`${where} asks about ${JSON.stringify(String(test.fact))}, which is not one of its facts.`)
    if ('is' in test) {
      if (fact.type !== 'yes_no' || typeof test.is !== 'boolean') problems.push(`${where} asks a yes or no of ${fact.id}, which is not one.`)
    } else if ('among' in test) {
      if (fact.type !== 'choice') return problems.push(`${where} asks for a choice of ${fact.id}, which is not one.`)
      if (test.among.length === 0) problems.push(`${where} lists no choices of ${fact.id}.`)
      for (const id of test.among) {
        if (!fact.choices.some((choice) => choice.id === id)) {
          problems.push(`${where} lists ${JSON.stringify(String(id))}, which is not a choice of ${fact.id}.`)
        }
      }
    } else if ('compare' in test) {
      if (!numeric(fact.id)) problems.push(`${where} compares ${fact.id}, which is not a number or an amount.`)
      if (!COMPARISONS.includes(test.compare)) problems.push(`${where} compares in a way there is not.`)
      const to = test.to
      if ('number' in to) {
        if (typeof to.number !== 'number' || !Number.isFinite(to.number)) problems.push(`${where} compares ${fact.id} with something that is not a number.`)
      } else if ('fact' in to) {
        if (!numeric(to.fact)) problems.push(`${where} compares ${fact.id} with ${JSON.stringify(String(to.fact))}, which is not a number or an amount among its facts.`)
      } else if ('share' in to) {
        const { numerator, denominator, of } = to.share
        if (![numerator, denominator].every((part) => Number.isSafeInteger(part) && part >= 1)) {
          problems.push(`${where} takes a share that is not a fraction of whole numbers.`)
        }
        if (!numeric(of)) problems.push(`${where} takes a share of ${JSON.stringify(String(of))}, which is not a number or an amount among its facts.`)
      } else {
        problems.push(`${where} compares ${fact.id} with nothing.`)
      }
    } else {
      problems.push(`${where} asks nothing of ${fact.id}.`)
    }
  }

  const checkCondition = (condition: Condition, where: string) => {
    if (condition.match !== 'all' && condition.match !== 'any') problems.push(`${where} asks neither all nor any of its tests.`)
    for (const test of condition.tests) checkTest(test, where)
  }

  if (policy.kind === 'permission') {
    unique(policy.requirements.map(({ id }) => id), 'requirement')
    for (const requirement of policy.requirements) {
      checkCondition(requirement.condition, `The requirement ${requirement.id}`)
      if (requirement.unless) checkCondition(requirement.unless, `The exception to ${requirement.id}`)
    }
  } else {
    unique(policy.outcomes.map(({ id }) => id), 'outcome')
    unique(policy.cases.map(({ id }) => id), 'case')
    const outcomes = new Set(policy.outcomes.map(({ id }) => id))
    for (const item of policy.cases) {
      checkCondition(item.condition, `The case ${item.id}`)
      if (!outcomes.has(item.outcome)) problems.push(`The case ${item.id} ends in ${JSON.stringify(String(item.outcome))}, which is not one of its outcomes.`)
    }
    if (policy.otherwise !== undefined && !outcomes.has(policy.otherwise)) {
      problems.push(`Otherwise it ends in ${JSON.stringify(String(policy.otherwise))}, which is not one of its outcomes.`)
    }
  }
  for (const example of policy.examples) {
    if (!isId(example.id)) problems.push(`${JSON.stringify(String(example.id))} is not a name for an example.`)
  }
  return problems
}

const assertWritable = (policy: Policy) => {
  const problems = regoProblems(policy)
  if (problems.length > 0) throw new PolicyError(String(policy.id), problems.join(' '))
}

/** Ids, checked again where they become names in a rule. */
const name = (id: Id) => {
  if (!isId(id)) throw new Error(`${JSON.stringify(String(id))} is not a name`)
  return id
}

/*
 * The rules.
 */

/** The facts a policy's rules read, in the order it lists them. */
export const factsUsed = (policy: DecidingPolicy): Fact[] => {
  const used = new Set(conditionsOf(policy).flatMap(factsIn))
  return policy.facts.filter((fact) => used.has(fact.id))
}

const usesShares = (policy: DecidingPolicy) =>
  conditionsOf(policy).some((condition) => condition.tests.some((test) => 'to' in test && 'share' in test.to))

const OPERATORS = { at_least: '>=', more_than: '>', at_most: '<=', less_than: '<', equals: '==' } as const

/** One test as one Rego expression. Every fact it reads is known by then, so `not` here only ever means no. */
const expression = (test: Test): string => {
  const fact = `facts.${name(test.fact)}`
  if ('is' in test) return `${fact} == ${test.is ? 'true' : 'false'}`
  if ('among' in test) {
    const set = `{${test.among.map((id) => `"${name(id)}"`).join(', ')}}`
    return test.not ? `not ${fact} in ${set}` : `${fact} in ${set}`
  }
  const operator = OPERATORS[test.compare]
  const to = test.to
  if ('number' in to) return `${fact} ${operator} ${regoNumber(to.number)}`
  if ('fact' in to) return `${fact} ${operator} facts.${name(to.fact)}`
  // Cross-multiplied, in hundredths as whole numbers: exact on the boundary,
  // where two-thirds as a decimal never could be.
  const { numerator, denominator, of } = to.share
  return `hundredths(${fact}) * ${regoNumber(denominator)} ${operator} ${regoNumber(numerator)} * hundredths(facts.${name(of)})`
}

/**
 * A partial rule that holds when the condition does: one body for all of its
 * tests, or one body per test for any of them. Null when it never can.
 */
const holds = (head: string, condition: Condition): string[][] | null => {
  if (condition.tests.length === 0) return condition.match === 'all' ? [[`${head} := true`]] : null
  const expressions = condition.tests.map(expression)
  if (condition.match === 'any') return expressions.map((test) => [`${head} if ${test}`])
  if (expressions.length === 1) return [[`${head} if ${expressions[0]}`]]
  return [[`${head} if {`, ...expressions.map((test) => `\t${test}`), '}']]
}

const typeCheck = (fact: Fact): string[] => {
  const value = `input.facts.${name(fact.id)}`
  const head = `facts["${name(fact.id)}"] := ${value}`
  if (fact.type === 'yes_no') return [`${head} if is_boolean(${value})`]
  if (fact.type === 'number' || fact.type === 'money') return [`${head} if is_number(${value})`]
  return [`${head} if {`, `\tis_string(${value})`, `\t${value} in {${fact.choices.map(({ id }) => `"${name(id)}"`).join(', ')}}`, '}']
}

const factNote = (fact: Fact) => {
  if (fact.type === 'yes_no') return `${fact.id}: whether ${fact.label}; true or false`
  if (fact.type === 'choice') return `${fact.id}: ${fact.label}; one of ${fact.choices.map(({ id }) => id).join(', ')}`
  if (fact.type === 'money') return `${fact.id}: ${fact.label}; an amount`
  return `${fact.id}: ${fact.label}; a number${fact.unit ? ` of ${fact.unit}` : ''}`
}

/** What every deciding policy starts with: the facts it was told that it can use, and the ones it is missing. */
const factBlocks = (policy: DecidingPolicy): string[][] => {
  const used = factsUsed(policy)
  if (used.length === 0) return [['# It reads no facts, so none can be missing.', 'missing := []']]
  return [
    [
      ...comment(
        'What it was told, each fact only in a form it can use: true or false for a yes or no, a number for a number or an amount, and one of the choices for a choice. Anything else is as good as not told.'
      ),
      ...comment(...used.map(factNote)),
      ...typeCheck(used[0]),
    ],
    ...used.slice(1).map(typeCheck),
    ['told := {id | some id, _ in facts}'],
    [
      ...comment('Facts it was not told, or not in a form it can use. With any of them, the answer is no.'),
      `missing := [id | some id in [${used.map(({ id }) => `"${name(id)}"`).join(', ')}]; not id in told]`,
    ],
    ...(usesShares(policy)
      ? [[...comment('A number in hundredths, as a whole number, so that a share of it is compared exactly.'), 'hundredths(x) := round(x * 100)']]
      : []),
  ]
}

const termsOf = (policy: Policy) => (policy.terms?.length ? { terms: policy.terms.map(({ id }) => id) } : {})

const custom = (policy: DecidingPolicy) => {
  const facts = factsUsed(policy)
  return {
    kind: policy.kind,
    topic: policy.topic,
    facts: facts.map(({ id }) => id),
    answered_by: Object.fromEntries(facts.flatMap((fact) => (fact.type === 'yes_no' && fact.policy ? [[fact.id, fact.policy]] : []))),
    ...termsOf(policy),
  }
}

/** A term's value as Rego. */
const termLiteral = (term: Term): string => {
  const value = termValue(term)
  if (Array.isArray(value)) return `[${value.map(regoString).join(', ')}]`
  if (typeof value === 'object') return `{"numerator": ${regoNumber(value.numerator)}, "denominator": ${regoNumber(value.denominator)}, "at_least": ${value.at_least}}`
  return typeof value === 'number' ? regoNumber(value) : typeof value === 'string' ? regoString(value) : String(value)
}

/** What a policy settles, each beside what it is. */
const termBlocks = (policy: Policy): string[][] =>
  (policy.terms ?? []).map((term) => [...comment(term.label || term.id), `terms["${name(term.id)}"] := ${termLiteral(term)}`])

/** `, "terms": terms`, for a policy that has any. */
const withTerms = (policy: Policy) => (policy.terms?.length ? ', "terms": terms' : '')

const header = (policy: Policy): string[][] => [
  [...metadata({ title: policy.title || policy.id, description: policy.purpose }), `package ${packageFor(name(policy.id))}`],
  ['import rego.v1'],
]

const permissionRego = (policy: PermissionPolicy, options: EnglishOptions): string[][] => {
  const blocks: string[][] = [
    ...header(policy),
    [
      ...metadata({ title: policy.title || policy.id, description: policyText(policy, options), entrypoint: true, custom: custom(policy) }),
      `decision := {"allow": allow, "reasons": reasons, "missing": missing${withTerms(policy)}}`,
    ],
    ...termBlocks(policy),
    ...factBlocks(policy),
    ['default allow := false'],
    [...comment('Yes only when every fact is known and no requirement stands in the way.'), 'allow if {', '\tcount(missing) == 0', '\tcount(reasons) == 0', '}'],
  ]

  let anyReason = false
  for (const requirement of policy.requirements) {
    const id = name(requirement.id)
    const met = holds(`met["${id}"]`, requirement.condition)
    const waived = requirement.unless ? holds(`waived["${id}"]`, requirement.unless) : null
    const always = (rules: string[][] | null, condition?: Condition) => rules !== null && condition?.tests.length === 0
    const note = comment(...itemText(policy, id, options))
    // Met or waived whatever the facts: nothing can stand in the way.
    if (always(met, requirement.condition) || always(waived, requirement.unless)) {
      blocks.push([...note, ...comment('Nothing can stand in the way here, so it gives no reason.')])
      continue
    }
    if (!met) note.push(...comment('It asks nothing yet, so it is never met.'))
    const reason = [
      `reasons["${id}"] := ${regoString(reasonFor(requirement, policy, options))} if {`,
      '\tcount(missing) == 0',
      ...(met ? [`\tnot met.${id}`] : []),
      ...(waived ? [`\tnot waived.${id}`] : []),
      '}',
    ]
    const [first, ...rest] = [...(met ?? []), ...(waived ?? []), reason]
    blocks.push([...note, ...first], ...rest)
    anyReason = true
  }
  if (!anyReason) blocks.push([...comment('No requirement can stand in the way.'), 'reasons := {}'])
  return blocks
}

const choiceRego = (policy: ChoicePolicy, options: EnglishOptions): string[][] => {
  // Whose each answer is, where an answer is somebody.
  const roles = policy.outcomes.some(({ authority }) => authority)
  const blocks: string[][] = [
    ...header(policy),
    [
      ...metadata({ title: policy.title || policy.id, description: policyText(policy, options), entrypoint: true, custom: custom(policy) }),
      `decision := {"outcome": outcome, "label": label, "missing": missing${roles ? ', "authority": authority' : ''}${withTerms(policy)}}`,
    ],
    ...termBlocks(policy),
    ...factBlocks(policy),
  ]

  // The chain the answer is taken from, in order: a case that may fit, or one
  // that always does, which ends it.
  const chain: Array<{ outcome: Id; when?: Id }> = []
  let ending: 'always' | 'otherwise' | 'none' = 'none'
  for (const item of policy.cases) {
    const id = name(item.id)
    const note = comment(...itemText(policy, id, options))
    if (ending === 'always') {
      blocks.push([...note, ...comment('Never reached: a case before it always fits.')])
      continue
    }
    const fits = holds(`fits["${id}"]`, item.condition)
    if (fits === null) {
      blocks.push([...note, ...comment('It asks nothing yet, so it never fits.')])
      continue
    }
    if (item.condition.tests.length === 0) {
      blocks.push([...note, ...comment('It asks nothing yet, so it always fits.')])
      chain.push({ outcome: item.outcome })
      ending = 'always'
      continue
    }
    blocks.push([...note, ...fits[0]], ...fits.slice(1))
    chain.push({ outcome: item.outcome, when: id })
  }
  if (policy.otherwise && ending === 'none') {
    chain.push({ outcome: policy.otherwise })
    ending = 'otherwise'
  }

  if (chain.length === 0) {
    blocks.push([...comment('Nothing can fit, so there is never an answer.'), 'outcome := null'], ['label := null'], ...(roles ? [['authority := null']] : []))
    return blocks
  }
  const lines = comment(
    ending === 'otherwise'
      ? 'The first case that fits is the answer, and otherwise the last.'
      : ending === 'always'
        ? 'The first case that fits is the answer; the last always does.'
        : 'The first case that fits is the answer; when none does, there is none.'
  )
  chain.forEach(({ outcome, when }, index) => {
    const value = `"${name(outcome)}"`
    const start = index === 0 ? `first_fit := ${value}` : `} else := ${value}`
    lines.push(when ? `${start} if {` : start)
    if (when) lines.push(`\tfits.${when}`)
  })
  if (chain.at(-1)?.when !== undefined) lines.push('}')
  blocks.push(
    lines,
    ['default outcome := null'],
    [...comment('No answer while a fact is missing.'), 'outcome := first_fit if count(missing) == 0'],
    ['default label := null'],
    ['label := labels[outcome]'],
    [
      ...comment('What each outcome is called.'),
      `labels := {${policy.outcomes.map(({ id, label }) => `"${name(id)}": ${regoString(label)}`).join(', ')}}`,
    ]
  )
  if (roles) {
    blocks.push(
      ['default authority := null'],
      ['authority := authorities[outcome]'],
      [
        ...comment('The role that has the authority, for each that is one: the name it is assigned by. Or the policy that says.'),
        `authorities := {${policy.outcomes.flatMap(({ id, authority }) => (authority ? [`"${name(id)}": ${regoString(authority)}`] : [])).join(', ')}}`,
      ]
    )
  }
  return blocks
}

const statementRego = (policy: StatementPolicy, options: EnglishOptions): string[][] => {
  const words = policyText(policy, options)
  return [
    ...header(policy),
    [
      ...metadata({ title: policy.title || policy.id, description: words, entrypoint: true, custom: { kind: 'statement', topic: policy.topic, ...termsOf(policy) } }),
      'decision := {"statement": statement, "terms": terms}',
    ],
    [`statement := ${regoString(words)}`],
    ...(policy.terms?.length ? termBlocks(policy) : [[...comment('It settles nothing a program could read by itself: only its words.'), 'terms := {}']]),
  ]
}

const render = (blocks: string[][]) => `${blocks.map((lines) => lines.join('\n')).join('\n\n')}\n`

/** A policy's package. Throws `PolicyError` when it cannot be written as rules. */
export const policyToRego = (policy: Policy, options: EnglishOptions): string => {
  assertWritable(policy)
  if (policy.kind === 'statement') return render(statementRego(policy, options))
  return render(policy.kind === 'permission' ? permissionRego(policy, options) : choiceRego(policy, options))
}

/*
 * Its examples, as tests an auditor can run with `opa test`.
 */

const factLiteral = (value: unknown) => {
  if (typeof value === 'boolean') return String(value)
  if (typeof value === 'number') return Number.isFinite(value) ? regoNumber(value) : 'null'
  if (typeof value === 'string') return regoString(value)
  return 'null'
}

const expectation = (policy: DecidingPolicy, example: DecidingPolicy['examples'][number]): { note: string; checks: string[] } => {
  if (policy.kind === 'choice') {
    const { outcome } = example.expect as { outcome: Id }
    const label = policy.outcomes.find(({ id }) => id === outcome)?.label ?? outcome
    return { note: `The answer should be ${label}.`, checks: [`answer.outcome == ${regoString(outcome)}`] }
  }
  const { allow, because } = example.expect as { allow: boolean; because?: Id[] }
  if (allow) return { note: 'The answer should be yes.', checks: ['answer.allow == true'] }
  const checks = ['answer.allow == false', 'answer.missing == []']
  if (!because) return { note: 'The answer should be no.', checks }
  const letters = because.map((id) => {
    const index = policy.requirements.findIndex((requirement) => requirement.id === id)
    return index >= 0 ? `(${letterFor(index)})` : String(id)
  })
  const set = because.length === 0 ? 'set()' : `{${[...new Set(because)].sort().map(regoString).join(', ')}}`
  checks.push(`{id | some id, _ in answer.reasons} == ${set}`)
  return { note: `The answer should be no, because of ${letters.join(', ') || 'nothing'}.`, checks }
}

/** A `_test` package with a `test_` rule for each of a policy's examples. */
export const policyTestRego = (policy: DecidingPolicy, options: EnglishOptions): string => {
  assertWritable(policy)
  const id = name(policy.id)
  const blocks: string[][] = [
    [...comment(`The examples of ${policy.title || id}, as tests: opa test shows whether the rules give the answers the organization says they should.`), `package handbook.tests.${id}_test`],
  ]
  if (policy.examples.length === 0) {
    blocks.push(comment('It has no examples yet.'))
    return render(blocks)
  }
  blocks.push(['import rego.v1'], [`import data.${packageFor(id)} as policy`])
  const used = new Set<string>()
  for (const example of policy.examples) {
    let test = `test_${name(example.id)}`
    for (let n = 2; used.has(test); n += 1) test = `test_${example.id}_${n}`
    used.add(test)
    const facts = policy.facts
      .filter((fact) => Object.hasOwn(example.facts, fact.id))
      .map((fact) => `"${name(fact.id)}": ${factLiteral(example.facts[fact.id])}`)
    const { note, checks } = expectation(policy, example)
    blocks.push([
      ...comment(`Example: ${example.title || example.id}`, situationInEnglish(policy, example.facts, options), note),
      `${test} if {`,
      `\tanswer := policy.decision with input as {"facts": {${facts.join(', ')}}}`,
      ...checks.map((check) => `\t${check}`),
      '}',
    ])
  }
  return render(blocks)
}

/*
 * A whole handbook.
 */

/** A digest of the rules: the same Rego is the same revision. */
export const revisionOf = (files: RegoFile[]): string => {
  const hash = createHash('sha256')
  for (const { path, text } of files) hash.update(`${path}\0${text}\0`)
  return hash.digest('hex').slice(0, 12)
}

/**
 * Every policy's package and tests, in order of their ids, then a `.manifest`
 * for a bundle: its revision, and the organization's name. Throws
 * `PolicyError` for the first policy that cannot be written.
 */
export const handbookToRego = (handbook: Handbook): RegoFile[] => {
  const options = { currency: handbook.organization.currency }
  const files: RegoFile[] = []
  // With whose each task is, which nobody writes: see `authority.ts`.
  const policies = policiesOf(handbook)
  for (const key of Object.keys(policies).sort()) {
    const policy = policies[key]
    if (policy.id !== key) throw new PolicyError(key, `It is kept as ${JSON.stringify(key)} but called ${JSON.stringify(String(policy.id))}.`)
    files.push({ path: policyPath(policy.id), text: policyToRego(policy, options) })
    if (decides(policy)) files.push({ path: testPath(policy.id), text: policyTestRego(policy, options) })
  }
  const manifest = { revision: revisionOf(files), roots: ['handbook'], metadata: { organization: handbook.organization.name.toWellFormed() } }
  return [...files, { path: '.manifest', text: `${JSON.stringify(manifest, null, 2)}\n` }]
}
