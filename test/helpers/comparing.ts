import type { Asking } from '../../lib/handbook/asks.ts'
import { askingIn } from '../../lib/handbook/asks.ts'
import { compare, findingInEnglish, type Finding } from '../../lib/handbook/consistent.ts'
import { emptyHandbook, type Handbook, type Month } from '../../lib/handbook/model.ts'
import { booksFrom, settle } from './organizations.ts'

/** What an organization's own documents have that does not go together, beside those of the ones it follows. */
export const findingsIn = async (handbook: Handbook, asking: readonly Asking[] = []): Promise<Finding[]> => (await compare(handbook, asking)).findings

/** Each by its kind, and the line that it is about. */
export const kinds = (findings: readonly Finding[]): string[] => findings.map(({ id, line }) => `${id} ${line}`)

/** The same in words. */
export const saidOf = async (handbook: Handbook, asking: readonly Asking[] = []): Promise<string[]> => (await findingsIn(handbook, asking)).map((finding) => findingInEnglish(handbook, finding))

/** An organization that others follow, and what it asks of them: reports on their money in some months, and a fiscal year that binds them. */
export const sponsor = ({ reports, year }: { reports?: readonly Month[]; year?: Month } = {}): Asking => {
  const handbook = emptyHandbook('Alder Street Trust')
  if (reports) settle(handbook, 'finances.fairgarden.org/policies/report-dates', [{ id: 'months', label: 'The months', type: 'months', value: [...reports] }])
  if (year) {
    booksFrom(handbook, year)
    handbook.policies['fiscal-year'].bindsFollowers = true
  }
  return askingIn({ id: 'trust', name: 'Alder Street Trust', handbook })
}

/** Changes `handbook`: it follows that one, whose documents are kept beside its own. */
export const follows = (handbook: Handbook, { id, name }: Pick<Asking, 'id' | 'name'>): Handbook => {
  handbook.origins[id] = { id, name, kind: 'parent' }
  return handbook
}
