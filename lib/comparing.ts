import { DraftError, draftHandbook, editDraft, type Draft } from './drafts.ts'
import { compare, keyOf, noteOf, type Comparison } from './handbook/consistent.ts'
import { inconsistenciesOf } from './handbook/inconsistencies.ts'
import type { Handbook } from './handbook/model.ts'
import { askingOf } from './parents.ts'
import type { Site } from './site.ts'

/**
 * A site's documents held against one another, and against what the
 * organizations it follows ask of it: every page, every action, and every
 * prompt asks here, so what one of them shows the next can find again. What it
 * is worked out from is in `handbook/consistent.ts`.
 */
export const compareOn = async (site: Site, handbook: Handbook): Promise<Comparison> => compare(handbook, await askingOf(site))

/**
 * Something the checks found in a draft that does not go together, noted as an
 * inconsistency to resolve later: it is among those from then on, and is not
 * found again. `key` is the finding's, as `keyOf` makes it.
 */
export const noteFound = async (site: Site, draft: Draft, sub: string, key: string): Promise<void> => {
  const finding = (await compareOn(site, await draftHandbook(draft))).findings.find((one) => keyOf(one) === key)
  if (!finding) throw new DraftError('changed_meanwhile')
  await editDraft(site.tenant, draft.id, sub, (handbook) => {
    handbook.inconsistencies = [...inconsistenciesOf(handbook), noteOf(handbook, finding)]
  })
}
