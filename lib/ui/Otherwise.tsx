import type { ReactNode } from 'react'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { changesBetween } from '@fairgarden/procedure/lib/handbook/changes'
import type { Held } from '@fairgarden/procedure/lib/handbook/correcting'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { wholeOf } from '@fairgarden/procedure/lib/handbook/text'
import type from '@fairgarden/design/utils/type.module.css'
import { changedTitle, Sides } from './Changes'
import { Stack } from './Page'

const dayOf = (day: string) => new Date(`${day}T12:00:00Z`)

/** The day that was decided, where it is another: beside the one a draft has, or that it was adopted before that. */
function DayOtherwise({ day: { decided, says }, adopted }: { day: NonNullable<Held['day']>; adopted: boolean }) {
  return (
    <p>
      {decided ? <Locale.OtherwiseDay date={dayOf(decided)} /> : <Locale.OtherwiseAtOnce />} {adopted ? <Locale.OtherwiseDayEarly /> : says ? <Locale.OtherwiseDaySays date={dayOf(says)} /> : <Locale.OtherwiseAtOnceSays />}
    </p>
  )
}

/** Each text that says something else than was decided: as it was decided, and as it is said instead; and the day, where that is another. Nothing, where nobody kept what was decided. */
export function Otherwise({ held, ...sides }: { held: Held; says: Handbook; /** What the side is called that isn't what was decided. */ label: ReactNode; /** Which of the two is crossed out, and which is underlined. */ marks: ReactNode; /** It is in force. */ adopted?: boolean }) {
  return (
    <>
      {held.day ? <DayOtherwise day={held.day} adopted={sides.adopted ?? false} /> : null}
      <BothSides held={held} {...sides} />
    </>
  )
}

function BothSides({ held: { decided, otherwise }, says, label, marks }: { held: Held; says: Handbook; label: ReactNode; marks: ReactNode }) {
  if (!decided || otherwise.length === 0) return null
  const changes = changesBetween(decided, says)
  return (
    <>
      {changes.some(({ path, change }) => !wholeOf(decided, says, path, change)) ? <p>{marks}</p> : null}
      {changes.map(({ path, change }) => {
        const title = changedTitle(path, [decided, says])
        return (
          <Stack key={path} tight>
            <h3 className={type.typeSubhead}>{title}</h3>
            <Sides before={decided} after={says} path={path} change={change} title={title} beforeLabel={<Locale.AsDecided />} afterLabel={label} named />
          </Stack>
        )
      })}
    </>
  )
}
