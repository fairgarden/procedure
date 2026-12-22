import type { Id } from './model.ts'
import type { RegoFile } from './rego.ts'

/**
 * What turns Rego into a bundle `evaluate.ts` can run. Here that is the opa
 * CLI (`opa-cli.ts`). It is all `compile.ts` asks of it, so opa's compiler
 * could do the same as WebAssembly, where there is no process to start, as in
 * a browser.
 *
 * Loaded natively by the CLI as well, so it keeps to syntax Node can strip.
 */
export interface Compiler {
  /**
   * The bundle these files make, as `opa build` writes one, once they and the
   * tests have passed `opa check --strict`. Throws `CompileError` where they
   * do not, or where there is nothing to compile with.
   */
  compile(rego: { bundle: readonly RegoFile[]; tests: readonly RegoFile[] }, options: { timeoutMs: number }): Promise<Uint8Array>
}

/** A policy that would not compile, with opa's words, and the policy where they say which. */
export class CompileError extends Error {
  readonly policy: Id | undefined
  readonly messages: string[]

  constructor(message: string, options: { policy?: Id; messages?: string[]; cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'CompileError'
    this.policy = options.policy
    this.messages = options.messages ?? [message]
  }
}

/** The builtins the rules `rego.ts` writes use, and the tests: nothing else is there to call. */
export const BUILTINS = new Set([
  'assign',
  'eq',
  'neq',
  'equal',
  'gt',
  'gte',
  'lt',
  'lte',
  'count',
  'is_boolean',
  'is_number',
  'is_string',
  'internal.member_2',
  'internal.member_3',
  'object.keys',
  // What a rule keeps in its METADATA, which opa reads as it compiles: see `metadataRule`.
  'rego.metadata.chain',
  'rego.metadata.rule',
  'mul',
  // What is left of an amount: see `Quantity`.
  'minus',
  'round',
])
