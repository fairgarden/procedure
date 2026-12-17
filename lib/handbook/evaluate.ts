import { loadPolicy } from '@open-policy-agent/opa-wasm'
import { disclose, readBundle, type Bundle, type Disclosure, type Manifest } from '@fairgarden/policy'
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
}

/** A memory far larger than any handbook needs, and no larger, whatever it is asked. */
const MEMORY = { initial: 5, maximum: 1024 }
/** No choice is longer than an id; no string longer than this can be a fact anyone can use. */
const MAX_STRING = 200
/** When the bundle does not say which facts a policy reads. */
const MAX_FACTS = 100

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const ENTRYPOINT = /^handbook\/policies\/([a-z][a-z0-9_]*)\/decision$/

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

const inputFor = (entry: Entry, facts: Record<string, unknown>) => {
  const ids = entry.facts ?? Object.keys(facts).filter((id) => ID_PATTERN.test(id)).slice(0, MAX_FACTS)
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
    (isRecord(term) && exactly(term, ['numerator', 'denominator', 'at_least']) && typeof term.numerator === 'number' && typeof term.denominator === 'number' && typeof term.at_least === 'boolean')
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

const asStatement = (result: unknown): StatementAnswer | undefined => {
  if (!isRecord(result) || !exactly(result, ['statement', 'terms'])) return undefined
  const terms = asTerms(result.terms)
  return typeof result.statement === 'string' && terms ? { kind: 'statement', statement: result.statement, terms, missing: [] } : undefined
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
  if (!isRecord(result) || !exactly(result, ['outcome', 'label', 'missing'], ['authority', 'terms'])) return undefined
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
    entries.set(id, { entrypoint, kind, facts: kind === 'statement' ? [] : isIdList(custom?.facts) ? custom.facts : undefined, answeredBy: Object.fromEntries(answered) })
  }
  return entries
}

/** Open a compiled handbook to ask it. Throws `EvaluationError` when it is not one. */
export const openBundle = async (archive: Uint8Array): Promise<Evaluator> => {
  let bundle: Bundle
  let policy: Awaited<ReturnType<typeof loadPolicy>>
  try {
    bundle = await readBundle(archive, { allowUnsigned: true })
    policy = await loadPolicy(bundle.wasm, MEMORY)
    policy.setData(isRecord(bundle.data) ? bundle.data : {})
  } catch (error) {
    throw new EvaluationError(`The compiled handbook would not open: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
  }
  const entries = entriesOf(bundle.manifest.wasm ?? [])
  const loaded = policy.entrypoints as Record<string, number>
  for (const [id, { entrypoint }] of entries) if (!Object.hasOwn(loaded, entrypoint)) entries.delete(id)

  return {
    revision: bundle.revision,
    policies: [...entries.keys()].sort(),
    links: new Map([...entries].flatMap(([id, { kind, facts, answeredBy }]) => (kind ? [[id, { kind, facts: facts ?? [], answeredBy }] as const] : []))),
    disclosure: disclose(bundle),
    evaluate(id, facts) {
      const entry = typeof id === 'string' ? entries.get(id) : undefined
      if (!entry) {
        throw new EvaluationError(`There is no ${String(id)} policy to ask.`, { policy: String(id) })
      }
      if (!isRecord(facts)) throw new EvaluationError('The facts have to be an object, by their ids.', { policy: id })
      let results: unknown
      try {
        results = policy.evaluate(inputFor(entry, facts), entry.entrypoint)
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
