import type { ReactNode } from 'react'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Listed } from '@fairgarden/procedure/lib/checklist-page'
import { parentOf, type MilestoneId, type Stage } from '@fairgarden/procedure/lib/handbook/milestones'

/** What each milestone is called, and when a group comes to it. */
const NAMED = {
  starting: [Locale.MilestoneStarting, Locale.MilestoneStartingAbout],
  sharing: [Locale.MilestoneSharing, Locale.MilestoneSharingAbout],
  doing: [Locale.MilestoneDoing, Locale.MilestoneDoingAbout],
  growing: [Locale.MilestoneGrowing, Locale.MilestoneGrowingAbout],
  caring: [Locale.MilestoneCaring, Locale.MilestoneCaringAbout],
  outside: [Locale.MilestoneOutside, Locale.MilestoneOutsideAbout],
  lasting: [Locale.MilestoneLasting, Locale.MilestoneLastingAbout],
} as const satisfies Record<MilestoneId, readonly [unknown, unknown]>

/** The parent a stage of its asks is named for, as the items in it say. */
const askedBy = (stage: Stage, listed: readonly Pick<Listed, 'item'>[]): string => {
  const parent = parentOf(stage)
  return listed.find(({ item }) => item.from?.id === parent)?.item.from?.name ?? parent ?? ''
}

/** What a milestone is called. */
export function MilestoneTitle({ stage, listed }: { stage: Stage; /** Anything on the list, for the name of a parent that asks. */ listed: readonly Pick<Listed, 'item'>[] }): ReactNode {
  if (parentOf(stage) !== undefined) return <Locale.MilestoneAsked name={askedBy(stage, listed)} />
  const [Title] = NAMED[stage as MilestoneId]
  return <Title />
}

/** When a group comes to it, and what is in it. */
export function MilestoneAbout({ stage }: { stage: Stage }): ReactNode {
  if (parentOf(stage) !== undefined) return <Locale.MilestoneAskedAbout />
  const [, About] = NAMED[stage as MilestoneId]
  return <About />
}

/** The same title as text, for what only reads it out. */
export const milestoneTitle = (stage: Stage, listed: readonly Pick<Listed, 'item'>[]): Promise<string> =>
  parentOf(stage) !== undefined ? Locale.MilestoneAsked.text({ name: askedBy(stage, listed) }) : NAMED[stage as MilestoneId][0].text()
