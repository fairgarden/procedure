import { Timeline, TimelineEntry, TimelineList, TimelineText, TimelineTitle } from '@fairgarden/design/content/timeline'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { leftIn, stagesIn, tally, type Listed, type ListedStage } from '@fairgarden/procedure/lib/checklist-page'
import { Folded } from './Folds'
import { Item, Items } from './Items'
import styles from './checklist.module.css'
import { MilestoneAbout, MilestoneTitle } from './Milestones'
import { Progress } from './Progress'
import { Note } from './Page'

/** More than this left to do in one milestone, and the rest are folded away: a long list is what stops people starting on it. */
const IN_VIEW = 10
/** And more than this being drafted: a few are worth seeing where they are, and a first draft has the whole of a milestone in it. */
const DRAFTED_IN_VIEW = 3

const STATES = {
  done: { stage: 'past', said: <Locale.MilestoneDone /> },
  now: { stage: 'current', said: <Locale.MilestoneNow /> },
  open: { stage: 'planned', said: <Locale.MilestoneLater /> },
} as const

/** The things of one milestone, the bylaws' before the procedures: where each goes is said over them. */
function Things({ things, full }: { things: readonly Listed[]; full: boolean }) {
  const parts = [
    { id: 'bylaws', label: <Locale.ChecklistBylaws />, here: things.filter(({ item }) => item.place === 'bylaws') },
    { id: 'pnp', label: <Locale.ChecklistProcedures />, here: things.filter(({ item }) => item.place === 'pnp') },
  ].filter(({ here }) => here.length > 0)
  return (
    <>
      {parts.map(({ id, label, here }) => (
        <div key={id} className={styles.part}>
          <p className={type.typeEyebrow}>{label}</p>
          <Items>
            {here.map(({ item, standing, href, draft, because }) => (
              <Item
                key={item.id}
                href={href}
                title={item.title}
                standing={standing}
                meta={draft ? <Locale.CheckInDraft title={draft} /> : because ? <Locale.CheckBecause because={because} /> : undefined}
              >
                {full ? item.asks : undefined}
              </Item>
            ))}
          </Items>
        </div>
      ))}
    </>
  )
}

/** One milestone: what it is, how much of it is checked off, and what is in it. */
function Milestone({ listed, stage: { stage, things, state }, full }: { listed: readonly Listed[]; stage: ListedStage; full: boolean }) {
  const counted = tally(things)
  const left = leftIn(things)
  const rest = things.filter((thing) => !left.includes(thing))
  // What is written and not adopted yet is still to be seen; what is done, or done without, is not.
  const drafting = rest.filter(({ standing }) => standing === 'drafting')
  const done = rest.filter(({ standing }) => standing !== 'drafting')
  // One more is no longer than the line that would fold it away.
  const most = left.length <= IN_VIEW + 1 ? left.length : IN_VIEW
  const progress = <Progress {...counted} />
  // A few being drafted are worth seeing where they are; a first draft has the whole of a milestone, which is a line to open.
  const inView = drafting.length === 0 || drafting.length <= DRAFTED_IN_VIEW || left.length === 0
  const shown = [...left.slice(0, most), ...(inView ? drafting : [])]
  return (
    <TimelineEntry stage={STATES[state].stage} date={<span>{STATES[state].said}</span>}>
      <TimelineTitle>
        <MilestoneTitle stage={stage} listed={listed} />
      </TimelineTitle>
      {full || state !== 'done' ? (
        <TimelineText>
          <MilestoneAbout stage={stage} />
        </TimelineText>
      ) : null}
      <div className={styles.inside}>
        {full ? (
          <>
            {progress}
            <Things things={things} full />
          </>
        ) : state === 'now' ? (
          <>
            {progress}
            {/* What is left, and the few that are on their way, as one list: where each goes is said once. */}
            {shown.length > 0 ? <Things things={shown} full={false} /> : null}
            {left.length > most ? (
              <Folded title={<Locale.ChecklistMore count={left.length - most} />}>
                <Things things={left.slice(most)} full={false} />
              </Folded>
            ) : null}
            {left.length === 0 && drafting.length > 0 ? (
              <Note>
                <Locale.MilestoneAllDrafted />
              </Note>
            ) : null}
            {inView ? null : (
              <Folded title={<Locale.ChecklistDrafting count={drafting.length} />}>
                <Things things={drafting} full={false} />
              </Folded>
            )}
            {done.length > 0 ? (
              <Folded title={<Locale.ChecklistDone count={done.length} />}>
                <Things things={done} full={false} />
              </Folded>
            ) : null}
          </>
        ) : (
          <Folded title={state === 'done' ? <Locale.MilestoneAllSettled count={things.length} /> : <Locale.MilestoneThings count={counted.total} settled={counted.settled} drafting={counted.drafting} />}>
            <Things things={things} full={false} />
          </Folded>
        )}
      </div>
    </TimelineEntry>
  )
}

/**
 * The milestone a draft is about, by itself: what it is, and what is left of
 * it to write. What the draft has written of it is said over this, and the
 * rest of the list is a page of its own.
 */
export function MilestoneNow({ listed, stage }: { listed: readonly Listed[]; stage: ListedStage }) {
  const left = leftIn(stage.things)
  return (
    <div className={styles.inside}>
      <div className={styles.named}>
        <p className={type.typeEyebrow}>
          <Locale.MilestoneOf number={stage.number} count={stage.count} />
        </p>
        <h3 className={type.typeItemhead}>
          <MilestoneTitle stage={stage.stage} listed={listed} />
        </h3>
        <p>
          <MilestoneAbout stage={stage.stage} />
        </p>
      </div>
      {/* With nothing left of it, a row of empty boxes says the opposite of what is so: they fill once it is adopted. */}
      {left.length > 0 ? (
        <>
          <Progress {...tally(stage.things)} />
          <Things things={left} full={false} />
        </>
      ) : (
        <Note>
          <Locale.MilestoneAllWritten />
        </Note>
      )}
    </div>
  )
}

/**
 * The checklist, by its milestones: how far along a group is, and what it
 * comes to need then. The one it is on is open, with what is left of it first;
 * those it has done, and those to come, are a line each, to open. `full` has
 * all of every one, and what each thing asks.
 */
export async function Checklist({ listed, full = false }: { listed: readonly Listed[]; full?: boolean }) {
  const stages = stagesIn(listed)
  const label = await Locale.MilestonesLabel.text()
  return (
    <Timeline aria-label={label} className={styles.milestones}>
      <TimelineList>
        {stages.map((stage) => (
          <Milestone key={stage.stage} listed={listed} stage={stage} full={full} />
        ))}
      </TimelineList>
    </Timeline>
  )
}
