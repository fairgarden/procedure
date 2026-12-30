import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Link } from '@fairgarden/procedure/lib/link'
import type { OnMinutes as Rests } from '@fairgarden/procedure/lib/minutes'

const dayOf = (day: string) => new Date(`${day}T12:00:00Z`)

/** How something stands that a meeting decided: when that was, whether the minutes that have it are approved, and whether they put it right. Or that something else was adopted than what they decided. */
export function OnMinutes({ rests: { heldOn, minutes, approved, corrected, since, day, otherwise }, both }: { rests: Rests; /** Where what was decided is beside what was adopted, when that is not right under this. */ both?: string }) {
  const isOther = otherwise?.is === false
  return (
    <>
      {isOther ? (
        <Locale.StandsOtherwise date={dayOf(corrected?.heldOn ?? heldOn)} />
      ) : corrected ? (
        approved ? (
          <Locale.StandsCorrected date={dayOf(heldOn)} on={dayOf(corrected.heldOn)} />
        ) : (
          <Locale.StandsCorrecting date={dayOf(heldOn)} on={dayOf(corrected.heldOn)} />
        )
      ) : (
        <>
          <Locale.StandsDecided date={dayOf(heldOn)} /> {approved ? <Locale.StandsApproved date={dayOf(approved.heldOn)} /> : <Locale.StandsUnapproved />}
        </>
      )}{' '}
      {day === undefined ? null : <>{day.on ? <Locale.StandsDay date={dayOf(day.on)} on={dayOf(day.heldOn)} /> : <Locale.StandsAtOnce on={dayOf(day.heldOn)} />} </>}
      {since === undefined ? null : (
        <>
          <Locale.StandsSince />{' '}
          <TextLink render={<Link href={`/versions/${since}`} />}>
            <Locale.StandsSinceVersion number={since} />
          </TextLink>
          .{' '}
        </>
      )}
      {isOther && both ? (
        <>
          <TextLink render={<Link href={both} />}>
            <Locale.StandsBoth />
          </TextLink>{' '}
          ·{' '}
        </>
      ) : null}
      <TextLink href={corrected?.minutes ?? minutes} rel="noreferrer">
        <Locale.StandsMinutes />
      </TextLink>
    </>
  )
}
