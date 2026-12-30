import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { boardName, executiveName } from '@fairgarden/procedure/lib/handbook/bodies'
import { votersOf } from '@fairgarden/procedure/lib/handbook/calling'
import { letInBy, type LetIn } from '@fairgarden/procedure/lib/handbook/left-to'
import type { Authority, Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { nameTagsIn, saidOtherwise, type NameTags } from '@fairgarden/procedure/lib/handbook/name-tags'
import { ColorOtherwise } from './ColorOtherwise'
import { Note } from './Page'
import { Swatch } from './Swatch'
import styles from './swatch.module.css'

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
  if (who === 'its-head') return new Intl.ListFormat(locale).format(await Promise.all([Locale.InTheAppsItsHead.text(), Locale.InTheAppsOfficer.text()]))
  if (who === 'everybody') return Locale.InTheAppsEverybody.text({ one })
  const named = who === 'in-full' ? [Locale.InTheAppsInFull.text({ one })] : who.filter((role) => role !== 'officers').map((role) => called(handbook, role))
  return new Intl.ListFormat(locale).format(await Promise.all([...named, Locale.InTheAppsOfficer.text()]))
}

/** What color each name tag is, by what the words come to; and where they say another, that they do. */
async function NameTagColors({ handbook, tags: { colors, everybodyElse, saysWhich }, locale, advised }: { handbook: Handbook; tags: NameTags; locale: string | undefined; advised: boolean }) {
  const { one } = votersOf(handbook.organization)
  const said = (role: Authority) => (role === 'membership' ? Locale.InTheAppsEverybody.text({ one }) : role === 'officers' ? Locale.InTheAppsOfficer.text() : called(handbook, role))
  const whose = async ({ roles, unknown }: NameTags['colors'][number]): Promise<string> => {
    const who = new Intl.ListFormat(locale).format(await Promise.all(roles.map(said)))
    if (unknown.length === 0) return who
    const what = new Intl.ListFormat(locale, { type: 'disjunction' }).format(unknown)
    return roles.length > 0 ? Locale.InTheAppsTagSome.text({ who, what }) : Locale.InTheAppsTagNobody.text({ what })
  }
  const rows = [
    ...(await Promise.all(colors.map(async (one) => ({ color: one.color, who: await whose(one) })))),
    ...(colors.some(({ roles }) => roles.includes('membership')) ? [] : [{ color: everybodyElse, who: await Locale.InTheAppsTagRest.text() }]),
  ]
  return (
    <div>
      <Note>
        <Locale.InTheAppsTags />
      </Note>
      <ul className={styles.colors}>
        {rows.map(({ color, who }, index) => (
          <li key={index}>
            <Swatch color={color} />
            <span>
              <Locale.InTheAppsTag color={color} who={who} />
            </span>
          </li>
        ))}
      </ul>
      {!saysWhich && colors.length > 1 ? (
        <Note>
          <Locale.InTheAppsTagFirst />
        </Note>
      ) : null}
      {(advised ? [] : saidOtherwise(handbook)).map(({ said, color, what }) => (
        <div key={`${said} ${color} ${what}`} className={styles.otherwise}>
          <Note>
            <ColorOtherwise said={said} color={color} what={what} />
          </Note>
        </div>
      ))}
    </div>
  )
}

/**
 * Under a policy that says who may do something in an app: whom that comes to,
 * so that whoever wrote its words sees how they are read. And under the one that
 * says what color name tags are, whose each is. Nothing for any other.
 */
export async function InTheApps({ handbook, id, locale, advised = false }: { handbook: Handbook; id: Id; /** Of the page. */ locale?: string; /** What is worth a thought about it is said beside this. */ advised?: boolean }) {
  const tags = nameTagsIn(handbook)
  if (tags?.policy.id === id) return <NameTagColors handbook={handbook} tags={tags} locale={locale} advised={advised} />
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
