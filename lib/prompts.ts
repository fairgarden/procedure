import { askingPrompt, draftingPrompt, type DraftingPurpose, type DraftTold, type Inconsistent, type Told } from './agent/prompt.ts'
import type { Adoption } from './documents.ts'
import { draftHandbook, findDraft, inForce, isFinished, progressOf, type Draft } from './drafts.ts'
import { compareOn } from './comparing.ts'
import { findingInEnglish, notedFrom } from './handbook/consistent.ts'
import { dayOf } from './handbook/dates.ts'
import type { Handbook, Id } from './handbook/model.ts'
import { asTheyAre } from './kept.ts'
import { worksOn } from './people.ts'
import { keepSeen } from './replies.ts'
import type { Site } from './site.ts'
import { viewerOf, type Viewer } from './viewer.ts'

/**
 * The prompts for somebody's AI agent, as the page they copy one from fetches
 * it. Each is for whoever is signed in, and has nothing in it that they could
 * not read here.
 */

const NO_STORE = { 'Cache-Control': 'no-store', 'Content-Type': 'text/markdown; charset=utf-8' }

const answer = (text: string, status: number, name?: string): Response =>
  new Response(text, { status, headers: { ...NO_STORE, ...(name ? { 'Content-Disposition': `inline; filename="${name}.md"` } : {}) } })

const told = ({ organization }: Handbook, adoption: Adoption | undefined): Told => ({
  today: dayOf(organization, new Date()),
  ...(adoption ? { inForce: { number: adoption.number, on: dayOf(organization, adoption.adoptedAt) } } : {}),
})

/** What does not go together in them, for an agent to know of. */
const inconsistentIn = async (site: Site, handbook: Handbook): Promise<Inconsistent[]> =>
  (await compareOn(site, handbook)).findings.map((finding) => ({ says: findingInEnglish(handbook, finding), finding: notedFrom(finding) }))

const draftTold = ({ title, summary, state, effectiveOn }: Draft): DraftTold => ({ title, summary, inReview: state === 'review', effectiveOn })

type Reader = Viewer & { standing: NonNullable<Viewer['standing']> }

/** For somebody signed in: to anybody else it is a refusal, and not the page to sign in on, which would be copied for a prompt. */
const forReader = async (tenant: string, name: string, prompt: (reader: Reader) => Promise<string | number>): Promise<Response> => {
  const viewer = await viewerOf(tenant)
  const { standing } = viewer
  if (!standing) return answer('Sign in first.', 401)
  const said = await prompt({ ...viewer, standing })
  return typeof said === 'number' ? answer('There is nothing here.', said) : answer(said, 200, name)
}

/** About what is in force, or the one policy of it that somebody was reading. */
export const promptForAsking = (tenant: string, about?: Id): Promise<Response> =>
  forReader(tenant, 'our-rules', async ({ site }) => {
    const { adoption, handbook } = await inForce(site.tenant)
    return adoption ? askingPrompt(handbook, told(handbook, adoption), { about, inconsistent: await inconsistentIn(site, handbook) }) : 404
  })

/** About a draft, and what it would change. */
export const promptForAskingOfDraft = (tenant: string, id: string): Promise<Response> =>
  forReader(tenant, 'a-draft', async ({ site }) => {
    const draft = await findDraft(site.tenant, id)
    if (!draft) return 404
    const { current, merged, inForce: adoption } = await progressOf(draft)
    const handbook = draft.working ? await draftHandbook(draft) : merged
    return askingPrompt(handbook, told(handbook, adoption), { draft: { ...draftTold(draft), current }, inconsistent: await inconsistentIn(site, handbook) })
  })

/** The file each kind of drafting prompt downloads as. */
const DRAFTING_FILES: Record<DraftingPurpose, string> = { change: 'help-me-draft', import: 'bring-in-our-bylaws', review: 'find-where-our-documents-disagree' }

/** For changing a draft, bringing into it what a group has on paper, or finding where it disagrees with itself. The draft is kept as it is now: what comes back is of this, whatever has been changed meanwhile. */
export const promptForDrafting = (tenant: string, id: string, { purpose = 'change' }: { purpose?: DraftingPurpose } = {}): Promise<Response> =>
  forReader(tenant, DRAFTING_FILES[purpose], async ({ site, standing }) => {
    const draft = await findDraft(site.tenant, id)
    if (!draft) return 404
    if (isFinished(draft) || !worksOn(standing, draft)) return 403
    const [handbook, { adoption, handbook: current }] = await Promise.all([draftHandbook(draft), inForce(site.tenant)])
    return draftingPrompt(handbook, told(handbook, adoption), { draft: draftTold(draft), base: await keepSeen(site.tenant, handbook), current, purpose, asked: await asTheyAre(site, handbook), inconsistent: await inconsistentIn(site, handbook) })
  })
