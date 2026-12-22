import { conditionInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import type { Conflict } from '@fairgarden/procedure/lib/handbook/merge'
import { Condition, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Settling } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/_ui/DraftForms'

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

export const settlingOf = (conflicts: readonly Conflict[], mine: Handbook, theirs: Handbook): Settling[] =>
  conflicts.map((conflict) => ({
    at: conflict.at,
    title: titleOf(conflict.at, [mine, theirs]),
    mine: wordsOf(conflict.mine, conflict.at, mine),
    theirs: wordsOf(conflict.theirs, conflict.at, theirs),
  }))
