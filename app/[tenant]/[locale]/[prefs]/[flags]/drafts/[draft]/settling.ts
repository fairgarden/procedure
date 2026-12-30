import { conditionInEnglish, policyText } from '@fairgarden/procedure/lib/handbook/english'
import { settledTogether, type Conflict } from '@fairgarden/procedure/lib/handbook/merge'
import { Condition, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { SaidLine, Settling } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftForms'

/** What a conflict is about, by where it is: the title of the policy or procedure, and the names on the way to it. */
const titleOf = (at: string, sides: readonly Handbook[]): string => {
  const [folder, file = '', ...inside] = at.split('/')
  const id = file.replace(/\.json$/, '')
  const things = sides.flatMap((handbook): (string | undefined)[] => [
    folder === 'policies' ? handbook.policies[id]?.title : undefined,
    folder === 'procedures' ? handbook.procedures[id]?.title : undefined,
    folder === 'committees' ? handbook.committees[id]?.name : undefined,
    folder === 'affiliations' || folder === 'affiliates' ? handbook[folder][id]?.name : undefined,
    folder === 'positions' ? handbook.positions[id]?.title : undefined,
  ])
  const where = inside.map((part) => part.replaceAll('-', ' '))
  return [things.find(Boolean) ?? id.replaceAll('-', ' '), ...where].filter(Boolean).join(' · ')
}

/** One side's, in words where it has any: a sentence as it is, a condition as it reads. */
const wordsOf = (value: unknown, at: string, handbook: Handbook): string | null => {
  if (value === undefined || value === null) return null
  if (typeof value === 'string') return value
  const policy = at.startsWith('policies/') ? handbook.policies[at.split('/')[1].replace(/\.json$/, '')] : undefined
  const condition = Condition.safeParse(value)
  if (policy && condition.success) return conditionInEnglish(condition.data, policy, { currency: handbook.organization.currency })
  if (typeof value === 'object' && 'title' in value && typeof value.title === 'string') return value.title
  return JSON.stringify(value)
}

const oneLine = (words: string | null): SaidLine[] | null => (words === null ? null : [{ text: words, differs: false }])

/** All that a policy says, on both sides, line by line, with those that are other lines on the other side marked. Undefined where they read the same. */
const wholeOf = (at: string, mine: Handbook, theirs: Handbook): [SaidLine[], SaidLine[]] | undefined => {
  const id = at.split('/')[1]?.replace(/\.json$/, '')
  const [one, other] = [mine, theirs].map(({ policies, organization }) => (Object.hasOwn(policies, id) ? policyText(policies[id], organization).split('\n') : undefined))
  if (!at.startsWith('policies/') || !one || !other || one.join('\n') === other.join('\n')) return undefined
  const marked = (lines: string[], beside: string[]) => lines.map((text) => ({ text, differs: !beside.includes(text) }))
  const both: [SaidLine[], SaidLine[]] = [marked(one, other), marked(other, one)]
  // Where all of it differs, there is nothing to find in it.
  return both.every((lines) => lines.every(({ differs }) => differs)) ? [one, other].map((lines) => lines.map((text) => ({ text, differs: false }))) as [SaidLine[], SaidLine[]] : both
}

/**
 * What somebody has to choose between, by each choice there is to make. Of a
 * rule that is the whole of it as it would be with the one or the other, so
 * that nobody puts it together from its parts. `mine` is the draft's in all of
 * them, and `theirs` what is in force in all of them.
 */
export const settlingOf = (conflicts: readonly Conflict[], mine: Handbook, theirs: Handbook): Settling[] =>
  settledTogether(conflicts).flatMap((together): Settling[] => {
    const whole = together.inRule ? wholeOf(together.at, mine, theirs) : undefined
    const name = together.conflicts.map(({ at }) => at)
    if (whole) return [{ at: name, title: titleOf(together.at, [mine, theirs]), mine: whole[0], theirs: whole[1] }]
    return together.conflicts.map((conflict) => ({
      at: [conflict.at],
      title: titleOf(conflict.at, [mine, theirs]),
      mine: oneLine(wordsOf(conflict.mine, conflict.at, mine)),
      theirs: oneLine(wordsOf(conflict.theirs, conflict.at, theirs)),
    }))
  })
