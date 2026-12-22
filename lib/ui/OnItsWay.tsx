import type { ReactNode } from 'react'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import type { Pull } from '@fairgarden/procedure/lib/schema'
import { Folded } from './Folds'
import { Stack } from './Page'

type Way = Pick<Pull, 'url' | 'problem'>

/** What the repository said, in its own words, and where: for whoever looks after it, and nobody else. */
export function ForKeepers({ pull }: { pull: Way }) {
  return (
    <>
      {pull.problem ? <p>{pull.problem}</p> : null}
      {pull.url ? (
        <p>
          <TextLink href={pull.url} rel="noreferrer">
            <Locale.InRepositorySee />
          </TextLink>
        </p>
      ) : null}
    </>
  )
}

/** Something has been agreed to here that the repository has, and is in force once a site has been built with it: which nobody here has to do anything about. */
export function OnItsWay({ pull, children }: { pull: Way | undefined; children?: ReactNode }) {
  const stopped = Boolean(pull?.problem)
  return (
    <Alert
      status={stopped ? 'warning' : 'info'}
      statusLabel={stopped ? <Locale.StatusWarning /> : <Locale.StatusInformation />}
      title={stopped ? <Locale.OnItsWayStopped /> : <Locale.OnItsWay />}
    >
      <Stack>
        <p>{stopped ? <Locale.OnItsWayStoppedNote /> : <Locale.OnItsWayNote />}</p>
        {stopped ? (
          <Folded title={<Locale.ForKeepers />}>
            <ForKeepers pull={pull!} />
          </Folded>
        ) : null}
        {children}
      </Stack>
    </Alert>
  )
}
