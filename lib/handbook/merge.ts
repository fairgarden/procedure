import { canonical, filesOf, handbookOf, isBeside, type Files } from './files.ts'
import type { Handbook } from './model.ts'

/**
 * A draft, brought onto a version in force that has moved since it started:
 * what each side changed is kept, and what both did differently is a conflict
 * for a person to settle.
 *
 * Merged by meaning rather than by line: a list of steps, or requirements, or
 * sections by each one's id, so two people adding a step each both get theirs.
 * What only makes sense whole — a condition, a share of the vote — is never
 * put together out of two, which would be a rule nobody wrote. Nor is a rule
 * that they went against each other in: its limits, its answers and the
 * examples that show them hold with each other, and with nobody else's. A
 * number in a policy that decides nothing is one thing by itself, whatever
 * else either changed in that policy; and of a rule written from questions,
 * `answered-together.ts` knows more.
 */

export interface Conflict {
  /** Where, in full: `policies/spending.json/cases/small/condition`. */
  at: string
  mine: unknown
  theirs: unknown
}

export type Side = 'mine' | 'theirs'

/** Kept whole: taken from one side or the other. */
const WHOLE = new Set(['condition', 'unless', 'expect', 'votes', 'quorum', 'kind', 'type', 'value'])

const ABSENT = undefined

const same = (a: unknown, b: unknown) => a === b || (a !== ABSENT && b !== ABSENT && canonical(a) === canonical(b))
const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

/** What an item in a list goes by: its id, or itself when it is one. Undefined for a list of anything else. */
const keysOf = (list: unknown): string[] | undefined => {
  if (!Array.isArray(list)) return undefined
  const keys = list.map((item: unknown) =>
    typeof item === 'string' ? item : isObject(item) && typeof item.id === 'string' ? item.id : undefined
  )
  return keys.every((key) => key !== undefined) && new Set(keys).size === keys.length ? (keys as string[]) : undefined
}

/** `mine` in its order, with what only `theirs` has put after what it follows there. */
const order = (mine: string[], theirs: string[], keep: ReadonlySet<string>): string[] => {
  const result = mine.filter((key) => keep.has(key))
  theirs.forEach((key, index) => {
    if (!keep.has(key) || result.includes(key)) return
    const before = theirs.slice(0, index).reverse().find((other) => result.includes(other))
    result.splice(before === undefined ? 0 : result.indexOf(before) + 1, 0, key)
  })
  return result
}

/** Two of a kind: a permission is never merged with a choice, nor a number with a yes or no. */
const alike = (values: Record<string, unknown>[]) =>
  ['kind', 'type'].every((key) => values.every((value) => value[key] === values[0][key]))

const merge3 = (
  base: unknown,
  mine: unknown,
  theirs: unknown,
  at: string,
  settle: (conflict: Conflict) => Side
): unknown => {
  if (same(mine, theirs) || same(base, theirs)) return mine
  if (same(base, mine)) return theirs

  const name = at.slice(at.lastIndexOf('/') + 1)
  // What a term lists, as the committees there are, is a list as any other: only a value that is one thing is whole.
  const lists = name === 'value' && [mine, theirs].every((list) => Array.isArray(list) && list.every(isObject) && keysOf(list))
  if (!WHOLE.has(name) || lists) {
    if (isObject(mine) && isObject(theirs) && alike([mine, theirs])) {
      const under = isObject(base) ? base : {}
      const keys = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])]
      return Object.fromEntries(
        keys.flatMap((key) => {
          const value = merge3(under[key], mine[key], theirs[key], `${at}/${key}`, settle)
          return value === ABSENT ? [] : [[key, value]]
        })
      )
    }
    const [myKeys, theirKeys, baseKeys] = [keysOf(mine), keysOf(theirs), keysOf(base) ?? []]
    if (myKeys && theirKeys) {
      const item = (list: unknown, keys: string[], key: string) =>
        keys.includes(key) ? (list as unknown[])[keys.indexOf(key)] : ABSENT
      const merged = new Map<string, unknown>()
      for (const key of new Set([...myKeys, ...theirKeys])) {
        const value = merge3(item(base, baseKeys, key), item(mine, myKeys, key), item(theirs, theirKeys, key), `${at}/${key}`, settle)
        if (value !== ABSENT) merged.set(key, value)
      }
      // An order only they changed is theirs; one both did, or only I did, is mine.
      const moved = !same(baseKeys.filter((key) => myKeys.includes(key)), myKeys.filter((key) => baseKeys.includes(key)))
      const [first, second] = moved ? [myKeys, theirKeys] : [theirKeys, myKeys]
      return order(first, second, new Set(merged.keys())).map((key) => merged.get(key))
    }
  }
  return settle({ at, mine, theirs }) === 'mine' ? mine : theirs
}

/** What a policy says about itself, beside its rule: each is chosen by itself. */
export const BESIDE_THE_RULE: ReadonlySet<string> = new Set(['title', 'purpose', 'notes', 'topic'])

/** One choice: what `at` is about, and all that goes with it. */
export interface Together<Of> {
  at: string
  /** It is the rule of a policy, all of it. */
  inRule: boolean
  conflicts: Of[]
}

/**
 * The choices there are to make. A rule is taken from one side: its parts, and
 * the examples that show what it comes to, are no use from both.
 */
export const settledTogether = <Of extends { at: string }>(conflicts: readonly Of[]): Together<Of>[] => {
  const choices = new Map<string, Together<Of>>()
  for (const conflict of conflicts) {
    const [folder, file, part] = conflict.at.split('/')
    const inRule = folder === 'policies' && part !== undefined && !BESIDE_THE_RULE.has(part)
    const at = inRule ? `${folder}/${file}` : conflict.at
    const choice = choices.get(at) ?? { at, inRule, conflicts: [] }
    choice.conflicts.push(conflict)
    choices.set(at, choice)
  }
  return [...choices.values()]
}

/** Whether all that they went against each other in is what some terms come to, of a policy that no rule or example goes by. */
const areValues = (conflicts: readonly Conflict[], ...sides: unknown[]): boolean =>
  sides.every((side) => isObject(side) && side.kind === 'statement') && conflicts.every(({ at }) => /^policies\/[^/]+\/terms\/[^/]+\/value$/.test(at))

/** A policy with its rule as it is on one side, all of it, and what it says about itself as it was merged. */
export const withRuleOf = (side: Record<string, unknown>, merged: Record<string, unknown>): Record<string, unknown> => {
  const from = (policy: Record<string, unknown>, isBesideIt: boolean) => Object.entries(policy).filter(([key]) => BESIDE_THE_RULE.has(key) === isBesideIt)
  return Object.fromEntries([...from(merged, true), ...from(side, false)])
}

/**
 * Merge two versions that started from `base`. `settled` says which side to
 * take where they conflict; those it says nothing of are in `conflicts`, and
 * are mine in the result until somebody does. A rule is settled by an answer
 * about all of it, the same for each part, and is then that side's as a whole:
 * what only one of them changed in it too. `rules` has those, by their files,
 * and the side that each is of.
 */
export const mergeHandbooks = (
  base: Handbook,
  mine: Handbook,
  theirs: Handbook,
  settled: Readonly<Record<string, Side>> = {}
): { handbook: Handbook; conflicts: Conflict[]; rules: Record<string, Side> } => {
  const conflicts: Conflict[] = []
  const rules: Record<string, Side> = {}
  const [under, ours, others] = [base, mine, theirs].map(filesOf) as [Files, Files, Files]
  const files: Files = {}
  const said = ({ at }: Conflict): Side | undefined => (Object.hasOwn(settled, at) ? settled[at] : undefined)
  for (const path of [...new Set([...Object.keys(ours), ...Object.keys(others)])].sort()) {
    const found: Conflict[] = []
    let content = merge3(under[path], ours[path], others[path], path, (conflict) => {
      // What they were answered from, and what wrote them, is settled with the rules themselves.
      if (isBeside(conflict.at)) return 'mine'
      found.push(conflict)
      return said(conflict) ?? 'mine'
    })
    for (const { inRule, conflicts: together } of settledTogether(found)) {
      const side = together.every((conflict) => said(conflict) === said(together[0])) ? said(together[0]) : undefined
      if (!side) conflicts.push(...together)
      if (!inRule || areValues(together, ours[path], others[path])) continue
      rules[path] = side ?? 'mine'
      content = withRuleOf((side === 'theirs' ? others : ours)[path] as Record<string, unknown>, content as Record<string, unknown>)
    }
    if (content !== ABSENT) files[path] = content
  }
  return { handbook: handbookOf(files), conflicts, rules }
}
