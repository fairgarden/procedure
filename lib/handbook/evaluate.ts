import { loadPolicy } from '@open-policy-agent/opa-wasm'
import { BUILTINS, disclose, readBundle, type Bundle, type Disclosure, type Manifest } from '@fairgarden/policy'
import type { Link, Links } from './links.ts'
import { Authority, ID_PATTERN, type Answer, type ChoiceAnswer, type Id, type PermissionAnswer, type StatementAnswer, type TermValue } from './model.ts'

/**
 * Asking a compiled handbook. The bundle is our own, compiled from Rego this
 * service wrote, so it is not signed; what it answers is still checked to be
 * an answer, whole and consistent, before anyone sees it. Anything else is
 * an `EvaluationError`, and never a yes.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */

export class EvaluationError extends Error {
  /** The policy asked, when one was. */
  readonly policy: string | undefined

  constructor(message: string, options: { policy?: string; cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'EvaluationError'
    this.policy = options.policy
  }
}

export interface Evaluator {
  /** The bundle's revision: a digest of the Rego. */
  readonly revision: string
  /** Every policy it can be asked, by id. */
  readonly policies: Id[]
  /** What each one goes by: the facts it asks for, and which of those another policy answers. */
  readonly links: Links
  /** The rules, as `@fairgarden/policy` shows them to the people they govern. */
  readonly disclosure: Disclosure
  /** The policy that fills each standard policy, by the standard's name: see `standards.ts`. */
  readonly standards: ReadonlyMap<string, Id>
  /** Each standard agreement, by its name, and the policy of each of its clauses, by what the clause is asked as. */
  readonly agreements: ReadonlyMap<string, ReadonlyMap<string, Id>>
  /**
   * Ask a policy, with facts by their ids. Synchronous, and each call starts
   * from a clean heap, so answers to overlapping requests cannot mix. Throws
   * `EvaluationError` for an unknown policy, or an answer that is not one.
   */
  evaluate(policy: Id, facts: Record<string, unknown>): Answer
}

interface Entry {
  entrypoint: string
  kind: Link['kind'] | undefined
  /** The facts its rules read: nothing else is passed in. */
  facts: Id[] | undefined
  answeredBy: Record<Id, Id>
  /** The standard policy it fills. */
  standard?: string
  /** The standard agreements it is a clause of, and what it is asked as in each. */
  clauseOf?: Record<string, string[]>
}

/**
 * The memory a handbook starts with, and may grow to: far larger than any
 * needs, and no larger, whatever it is asked. Everything its rules have to say
 * is written there before the first answer, which takes at most as many pages,
 * of 64 KB, as their WebAssembly has, beside those it works in.
 */
export const memoryFor = (wasm: Uint8Array) => {
  const initial = 5 + Math.ceil(wasm.byteLength / 65_536)
  return { initial, maximum: Math.max(1024, 2 * initial) }
}
/** No choice is longer than an id; no string longer than this can be a fact anyone can use. */
const MAX_STRING = 200
/** When the bundle does not say which facts a policy reads. */
const MAX_FACTS = 100

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// Under the organization's namespace, an id or a domain; a bundle compiled before there were namespaces has none.
const ENTRYPOINT = /^handbook\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*\/)?policies\/([a-z][a-z0-9]*(?:-[a-z0-9]+)*)\/decision$/
/** A standard policy's name: `procedure.fairgarden.org/policies/membership`. */
export const STANDARD_NAME = /^[a-z0-9.-]+\/policies\/[a-z0-9-]+$/

/**
 * Only facts of a kind a policy could use: true or false, a finite number, a
 * short string of whole characters. Anything else it would count as missing
 * anyway, so leaving it out changes no answer, and keeps what a stranger sends
 * from filling memory or upsetting the WebAssembly's JSON.
 */
const usable = (value: unknown) =>
  typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value)) ||
  (typeof value === 'string' && value.length <= MAX_STRING && value.isWellFormed())

/** `reads`: the facts of the policy and of every one it goes by, which its rules may ask in turn; undefined when the bundle does not say. */
const inputFor = (reads: readonly Id[] | undefined, facts: Record<string, unknown>) => {
  const ids = reads ?? Object.keys(facts).filter((id) => ID_PATTERN.test(id)).slice(0, MAX_FACTS)
  const picked: Record<string, unknown> = {}
  for (const id of ids) {
    if (Object.hasOwn(facts, id) && usable(facts[id])) picked[id] = facts[id]
  }
  return { facts: picked }
}

const isIdList = (value: unknown): value is Id[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string' && ID_PATTERN.test(item))

const isReasons = (value: unknown): value is Record<Id, string> =>
  isRecord(value) && Object.entries(value).every(([key, reason]) => ID_PATTERN.test(key) && typeof reason === 'string')

/** What a policy settles: values of the few shapes there are, by their names. */
const asTerms = (value: unknown): Record<Id, TermValue> | undefined => {
  if (!isRecord(value)) return undefined
  const fits = (term: unknown) =>
    typeof term === 'string' ||
    typeof term === 'boolean' ||
    (typeof term === 'number' && Number.isFinite(term)) ||
    (Array.isArray(term) && term.every((item) => typeof item === 'string')) ||
    (isRecord(term) &&
      ((exactly(term, ['numerator', 'denominator', 'at-least']) && typeof term.numerator === 'number' && typeof term.denominator === 'number' && typeof term['at-least'] === 'boolean') ||
        (exactly(term, ['every', 'unit'], ['months']) && typeof term.every === 'number' && typeof term.unit === 'string') ||
        (exactly(term, ['starts', 'ends']) && typeof term.starts === 'string' && typeof term.ends === 'string') ||
        (exactly(term, ['amount', 'flow'], ['category', 'spent-by', 'reason']) && typeof term.amount === 'number' && typeof term.flow === 'string') ||
        (exactly(term, ['asks', 'answer', 'required'], ['help', 'options', 'when']) && typeof term.asks === 'string' && typeof term.answer === 'string' && typeof term.required === 'boolean')))
  return Object.entries(value).every(([key, term]) => ID_PATTERN.test(key) && fits(term)) ? ({ ...value } as Record<Id, TermValue>) : undefined
}

/** Those keys and no others, but for the ones that only some have. */
const exactly = (value: Record<string, unknown>, keys: string[], perhaps: string[] = []) =>
  keys.every((key) => Object.hasOwn(value, key)) && Object.keys(value).every((key) => keys.includes(key) || perhaps.includes(key))

const termsIn = (value: Record<string, unknown>): { terms?: Record<Id, TermValue> } | undefined => {
  if (!Object.hasOwn(value, 'terms')) return {}
  const terms = asTerms(value.terms)
  return terms && { terms }
}

const isFormParts = (value: unknown): value is NonNullable<StatementAnswer['form']> =>
  Array.isArray(value) && value.every((part) => isRecord(part) && Object.keys(part).length === 1 && ['heading', 'words', 'question'].some((key) => typeof part[key] === 'string'))

const asStatement = (result: unknown): StatementAnswer | undefined => {
  if (!isRecord(result) || !exactly(result, ['statement', 'terms'], ['form', 'unanswered'])) return undefined
  const terms = asTerms(result.terms)
  if (typeof result.statement !== 'string' || !terms) return undefined
  const answer: StatementAnswer = { kind: 'statement', statement: result.statement, terms, missing: [] }
  if (result.form === undefined && result.unanswered === undefined) return answer
  return isFormParts(result.form) && isIdList(result.unanswered) ? { ...answer, form: result.form, unanswered: [...result.unanswered].sort() } : undefined
}

/** A permission's answer, or nothing: a yes has to be a yes with nothing missing and nothing in the way. */
const asPermission = (result: unknown): PermissionAnswer | undefined => {
  if (!isRecord(result) || !exactly(result, ['allow', 'reasons', 'missing'], ['terms'])) return undefined
  const { allow, reasons, missing } = result
  if (typeof allow !== 'boolean' || !isReasons(reasons) || !isIdList(missing)) return undefined
  if (allow && (Object.keys(reasons).length > 0 || missing.length > 0)) return undefined
  const terms = termsIn(result)
  return terms && { kind: 'permission', allow, reasons: { ...reasons }, missing: [...missing], ...terms }
}

const asChoice = (result: unknown): ChoiceAnswer | undefined => {
  if (!isRecord(result) || !exactly(result, ['outcome', 'label', 'missing'], ['authority', 'any_of', 'terms'])) return undefined
  const { outcome, label, missing } = result
  const terms = termsIn(result)
  const role = Authority.nullish().safeParse(result.authority)
  if (!isIdList(missing) || !terms || !role.success) return undefined
  const besides = { ...(role.data === undefined ? {} : { authority: role.data }), ...terms }
  // Nobody has the authority for an answer there is not.
  if (outcome === null) return label === null && !role.data ? { kind: 'choice', outcome: null, label: null, missing: [...missing], ...besides } : undefined
  if (typeof outcome !== 'string' || !ID_PATTERN.test(outcome) || typeof label !== 'string' || missing.length > 0) return undefined
  return { kind: 'choice', outcome, label, missing: [], ...besides }
}

const entriesOf = (wasm: NonNullable<Manifest['wasm']>) => {
  const entries = new Map<Id, Entry>()
  for (const { entrypoint, annotations = [] } of wasm) {
    const id = ENTRYPOINT.exec(entrypoint)?.[1]
    if (!id) continue
    const custom = annotations.map((annotation) => annotation.custom).find(isRecord)
    const kind = custom?.kind === 'permission' || custom?.kind === 'choice' || custom?.kind === 'statement' ? custom.kind : undefined
    const answered = isRecord(custom?.answered_by) ? Object.entries(custom.answered_by).filter((entry): entry is [Id, Id] => ID_PATTERN.test(entry[0]) && typeof entry[1] === 'string' && ID_PATTERN.test(entry[1])) : []
    const standard = typeof custom?.standard === 'string' && STANDARD_NAME.test(custom.standard) ? custom.standard : undefined
    const clauseOf = isRecord(custom?.clause_of)
      ? Object.entries(custom.clause_of).filter((entry): entry is [string, string[]] => STANDARD_NAME.test(entry[0]) && Array.isArray(entry[1]) && entry[1].every((as) => typeof as === 'string'))
      : []
    entries.set(id, {
      entrypoint,
      kind,
      facts: kind === 'statement' ? [] : isIdList(custom?.facts) ? custom.facts : undefined,
      answeredBy: Object.fromEntries(answered),
      ...(standard ? { standard } : {}),
      ...(clauseOf.length > 0 ? { clauseOf: Object.fromEntries(clauseOf) } : {}),
    })
  }
  return entries
}

/** Open a compiled handbook to ask it. Throws `EvaluationError` when it is not one. */
export const openBundle = async (archive: Uint8Array): Promise<Evaluator> => {
  let bundle: Bundle
  let policy: Awaited<ReturnType<typeof loadPolicy>>
  try {
    bundle = await readBundle(archive, { allowUnsigned: true })
    policy = await loadPolicy(bundle.wasm, memoryFor(bundle.wasm), BUILTINS)
    policy.setData(isRecord(bundle.data) ? bundle.data : {})
  } catch (error) {
    throw new EvaluationError(`The compiled handbook would not open: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
  }
  const entries = entriesOf(bundle.manifest.wasm ?? [])
  const loaded = policy.entrypoints as Record<string, number>
  for (const [id, { entrypoint }] of entries) if (!Object.hasOwn(loaded, entrypoint)) entries.delete(id)
  // A policy's rules may import those it goes by, which read facts of their own: those are passed in too.
  const reads = new Map<Id, Id[] | undefined>()
  const readsOf = (id: Id): Id[] | undefined => {
    if (reads.has(id)) return reads.get(id)
    const ids = new Set<Id>()
    const seen = new Set<Id>()
    const next = [id]
    while (next.length > 0) {
      const at = next.pop()!
      if (seen.has(at)) continue
      seen.add(at)
      const entry = entries.get(at)
      // One that does not say what it reads is told everything.
      if (!entry?.facts) {
        if (at === id) break
        continue
      }
      for (const fact of entry.facts) ids.add(fact)
      next.push(...Object.values(entry.answeredBy))
    }
    const found = entries.get(id)?.facts ? [...ids] : undefined
    reads.set(id, found)
    return found
  }

  return {
    revision: bundle.revision,
    policies: [...entries.keys()].sort(),
    links: new Map([...entries].flatMap(([id, { kind, facts, answeredBy }]) => (kind ? [[id, { kind, facts: facts ?? [], answeredBy }] as const] : []))),
    disclosure: disclose(bundle),
    // One policy to each: a bundle that says two fill one names neither.
    standards: new Map(
      [...entries].flatMap(([id, { standard }]) => (standard && [...entries.values()].filter((other) => other.standard === standard).length === 1 ? [[standard, id] as const] : []))
    ),
    agreements: (() => {
      const agreements = new Map<string, Map<string, Id>>()
      for (const [id, { clauseOf }] of entries) {
        for (const [agreement, names] of Object.entries(clauseOf ?? {})) {
          const clauses = agreements.get(agreement) ?? new Map<string, Id>()
          for (const as of names) clauses.set(as, id)
          agreements.set(agreement, clauses)
        }
      }
      return agreements
    })(),
    evaluate(id, facts) {
      const entry = typeof id === 'string' ? entries.get(id) : undefined
      if (!entry) {
        throw new EvaluationError(`There is no ${String(id)} policy to ask.`, { policy: String(id) })
      }
      if (!isRecord(facts)) throw new EvaluationError('The facts have to be an object, by their ids.', { policy: id })
      let results: unknown
      try {
        results = policy.evaluate(inputFor(readsOf(id), facts), entry.entrypoint)
      } catch (error) {
        throw new EvaluationError(`The ${id} policy could not be asked: ${error instanceof Error ? error.message : String(error)}`, {
          policy: id,
          cause: error,
        })
      }
      if (!Array.isArray(results) || results.length !== 1 || !isRecord(results[0])) {
        throw new EvaluationError(`The ${id} policy gave no answer.`, { policy: id })
      }
      const result = results[0].result
      const answer =
        entry.kind === 'permission'
          ? asPermission(result)
          : entry.kind === 'choice'
            ? asChoice(result)
            : entry.kind === 'statement'
              ? asStatement(result)
              : (asPermission(result) ?? asChoice(result) ?? asStatement(result))
      if (!answer) throw new EvaluationError(`The ${id} policy answered something that is not an answer.`, { policy: id })
      return answer
    },
  }
}
