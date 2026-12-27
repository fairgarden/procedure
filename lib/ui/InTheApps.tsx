import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { boardName, executiveName } from '@fairgarden/procedure/lib/handbook/bodies'
import { votersOf } from '@fairgarden/procedure/lib/handbook/calling'
import { letInBy, type LetIn } from '@fairgarden/procedure/lib/handbook/left-to'
import type { Authority, Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { Note } from './Page'

const bare = (name: string) => name.trim().replace(/^the\s+/i, '')

/** Whoever has a role, by what it is called here. */
const called = ({ organization, positions, committees }: Handbook, role: Authority): Promise<string> => {
  const [kind, id] = role.split(':')
  if (kind === 'position') return Locale.InTheAppsPosition.text({ title: bare(positions[id].title) })
  return Locale.InTheAppsBody.text({ name: bare(kind === 'board' ? boardName(organization) : kind === 'executive' ? executiveName(organization) : committees[id].name) })
}

const whom = async (handbook: Handbook, who: LetIn['who'], locale: string | undefined): Promise<string> => {
  const { one } = votersOf(handbook.organization)
  if (who === 'nobody') return Locale.InTheAppsTheirs.text()
  if (who === 'everybody') return Locale.InTheAppsEverybody.text({ one })
  const named = who === 'in-full' ? [Locale.InTheAppsInFull.text({ one })] : who.filter((role) => role !== 'officers').map((role) => called(handbook, role))
  return new Intl.ListFormat(locale).format(await Promise.all([...named, Locale.InTheAppsOfficer.text()]))
}

/**
 * Under a policy that says who may do something in an app: whom that comes to,
 * so that whoever wrote its words sees how they are read. Nothing for any other.
 */
export async function InTheApps({ handbook, id, locale }: { handbook: Handbook; id: Id; /** Of the page. */ locale?: string }) {
  const letIn = letInBy(handbook, id)
  if (!letIn) return null
  if (letIn.locks && letIn.by.length === 0) {
    return (
      <Note>
        <Locale.InTheAppsLocks who={await Locale.InTheAppsNobody.text()} />
      </Note>
    )
  }
  return Promise.all(
    letIn.by.map(async ({ answer, who }, index) => (
      <Note key={index}>
        {letIn.by.length > 1 ? (
          <Locale.InTheAppsAnswer answer={answer} who={await whom(handbook, who, locale)} />
        ) : letIn.locks ? (
          <Locale.InTheAppsLocks who={await whom(handbook, who, locale)} />
        ) : (
          <Locale.InTheApps who={await whom(handbook, who, locale)} />
        )}
      </Note>
    ))
  )
}
