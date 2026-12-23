import { Button } from '@fairgarden/design/actions/button'
import { titlesOf, type App, type Grant } from '@fairgarden/procedure/lib/apps'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import type { Place } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { Note, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { LocaleApps } from '../_locales'
import { stopApp } from '../actions'

/** What an app can write drafts of, as the documents call each. */
export function Written({ handbook, standards }: { handbook: Handbook; standards: readonly string[] }) {
  return (
    <ul>
      {titlesOf(handbook, standards).map((title) => (
        <li key={title}>{title}</li>
      ))}
    </ul>
  )
}

/** Whether somebody lets an app write drafts for them, and the way to change it. Nothing, of one that has none to write. */
export function Letting({ app, place, handbook, grant }: { app: App; place: Place; handbook: Handbook; grant: Grant | undefined }) {
  if (!grant) {
    if (app.writes.length === 0) return null
    return (
      <Stack row>
        <Button icon="edit" render={<Link href={`/apps/${app.name}`} />} nativeButton={false}>
          <LocaleApps.LetIt />
        </Button>
      </Stack>
    )
  }
  const more = app.writes.some((standard) => !grant.standards.includes(standard))
  return (
    <Stack tight>
      <Note>
        <LocaleApps.LetSince granted={grant.grantedAt} />
      </Note>
      <Written handbook={handbook} standards={grant.standards} />
      {more ? (
        <p>
          <Link href={`/apps/${app.name}`}>
            <LocaleApps.LetMore />
          </Link>
        </p>
      ) : null}
      <form action={stopApp.bind(null, place, app.name)}>
        <Button type="submit" variant="text" destructive icon="close">
          <LocaleApps.StopIt />
        </Button>
      </form>
    </Stack>
  )
}
