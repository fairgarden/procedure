'use client'

import { createContext, useContext, type ComponentProps, type ComponentType, type ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleDrafts } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/_locales'
import type { ActionState, SinceDrawn } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'
import { Link } from '@fairgarden/procedure/lib/link'
import { Refused } from '@fairgarden/procedure/lib/ui/EditorForm'
import { KeepAnswer, verbOf } from '@fairgarden/procedure/lib/ui/KeptAnswer'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'

/** What the buttons on a draft's own page are answered with: see `onDraft`. */

/** That it is done, a word for each. What is adopted says so itself, in the place of all this. */
const DONE: Readonly<Record<string, ReactNode>> = {
  check: <LocaleDrafts.DoneCheck />,
  review: <LocaleDrafts.DoneReview />,
  reopen: <LocaleDrafts.DoneReopen />,
  close: <LocaleDrafts.DoneClose />,
  'catch-up': <LocaleDrafts.DoneCatchUp />,
  'put-back': <LocaleDrafts.DonePutBack />,
  approve: <LocaleDrafts.DoneApprove />,
  changes: <LocaleDrafts.DoneChanges />,
  comment: <LocaleDrafts.DoneComment />,
  vote: <LocaleDrafts.DoneVote />,
  agreed: <LocaleDrafts.DoneAgreed />,
  counts: <LocaleDrafts.DoneCounts />,
  within: <LocaleDrafts.DoneWithin />,
  told: <LocaleDrafts.DoneTold />,
  also: <LocaleDrafts.DoneAlso />,
}

/** That it is not: what somebody could otherwise take for done, such as an approval that does not count. */
const NOT_DONE: Readonly<Record<string, ReactNode>> = {
  check: <LocaleDrafts.NotDoneCheck />,
  review: <LocaleDrafts.NotDoneReview />,
  reopen: <LocaleDrafts.NotDoneReopen />,
  close: <LocaleDrafts.NotDoneClose />,
  adopt: <LocaleDrafts.NotDoneAdopt />,
  'catch-up': <LocaleDrafts.NotDoneCatchUp />,
  'put-back': <LocaleDrafts.NotDonePutBack />,
  approve: <LocaleDrafts.NotDoneApprove />,
  changes: <LocaleDrafts.NotDoneChanges />,
  comment: <LocaleDrafts.NotDoneComment />,
  vote: <LocaleDrafts.NotDoneVote />,
  agreed: <LocaleDrafts.NotDoneAgreed />,
  counts: <LocaleDrafts.NotDoneCounts />,
  within: <LocaleDrafts.NotDoneWithin />,
  told: <LocaleDrafts.NotDoneTold />,
  also: <LocaleDrafts.NotDoneAlso />,
}

/** What has become of it since the page that they pressed it on. */
const SINCE: Readonly<Record<SinceDrawn['now'], ComponentType>> = {
  changed: LocaleDrafts.SinceChanged,
  open: LocaleDrafts.SinceOpen,
  review: LocaleDrafts.SinceReview,
  approved: LocaleDrafts.SinceApproved,
  adopted: LocaleDrafts.SinceAdopted,
  closed: LocaleDrafts.SinceClosed,
}

/** What somebody else has done already, by what they pressed and what the draft has come to with it. */
const ALREADY: Readonly<Partial<Record<string, ReactNode>>> = {
  'close closed': <LocaleDrafts.AlreadyClose />,
  'adopt adopted': <LocaleDrafts.AlreadyAdopt />,
}

/** Refused for what the draft has come to, and for nothing that they left out: that says it all. */
const FOR_THAT = new Set<ActionState['error']>(['changed_meanwhile', 'not_in_review', 'in_review', 'finished', 'on_its_way', 'nothing_changed', 'conflicts'])

/** Whoever approves something approves what they have read. */
const OF_WHAT_THEY_READ = new Set(['approve', 'vote', 'within', 'told'])

/** What they typed, where there is no form any more that still has it. */
function Typed({ typed: { body, heldOn, inFavor = '', against = '', abstained = '' } }: { typed: NonNullable<ActionState['typed']> }) {
  if (body) {
    return (
      <>
        <p>
          <LocaleDrafts.WhatYouWrote />
        </p>
        <Prose>{body}</Prose>
      </>
    )
  }
  return heldOn ? (
    <p>
      <LocaleDrafts.VoteYouWrote date={new Date(`${heldOn}T12:00:00Z`)} inFavor={inFavor} against={against} abstained={abstained} />
    </p>
  ) : null
}

/** The address of the draft. */
const AtContext = createContext('')

function Refusal({ state, isHere }: { state: ActionState; isHere: boolean }) {
  const at = useContext(AtContext)
  const { error, asked, since, typed } = state
  const verb = verbOf(asked)
  const Since = since && SINCE[since.now]
  const seen = since?.now === 'changed' ? since.seen : undefined
  const already = since && FOR_THAT.has(error) ? ALREADY[`${verb} ${since.now}`] : undefined
  if (already && Since) {
    return (
      <Alert status="info" statusLabel={<Locale.StatusInformation />} title={already}>
        <p>
          <Since />
        </p>
      </Alert>
    )
  }
  return (
    <Refused
      state={state}
      title={NOT_DONE[verb]}
      why={
        Since && FOR_THAT.has(error) ? (
          <p>
            <Since /> {seen && OF_WHAT_THEY_READ.has(verb) ? <LocaleDrafts.SinceReadIt /> : null}{' '}
            {seen ? (
              <TextLink render={<Link href={`${at}/changes?since=${seen}`} />}>
                <LocaleDrafts.SeeSince />
              </TextLink>
            ) : null}
          </p>
        ) : undefined
      }
    >
      {typed && !isHere ? <Typed typed={typed} /> : null}
    </Refused>
  )
}

/** Around a page that has buttons of a draft's own. */
export function KeepDraftAnswer({ draft, ...props }: Omit<ComponentProps<typeof KeepAnswer>, 'done' | 'Refusal'> & { draft: string }) {
  return (
    <AtContext value={`/drafts/${draft}`}>
      <KeepAnswer {...props} done={DONE} Refusal={Refusal} />
    </AtContext>
  )
}
