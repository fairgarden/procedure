import { Badge } from '@fairgarden/design/feedback/badge'
import { LocaleVersions } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/versions/_locales'
import type { Delivered } from '@fairgarden/procedure/lib/deliveries'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { Folded } from '@fairgarden/procedure/lib/ui/Folds'
import { Note, Section } from '@fairgarden/procedure/lib/ui/Page'
import { Row, Rows } from '@fairgarden/procedure/lib/ui/Rows'

/** What a deployment knows something by, `eleventh-street`, as a name. For an organization nobody has on record by name, too, until it says its own. */
const titleOf = (name: string) => name.replaceAll('-', ' ').replace(/\b\p{L}/gu, (letter) => letter.toUpperCase())

/** The two that everybody has have a name here; another, as Meetings, has the one its deployment gives it. */
const nameOf = (name: string) => {
  if (name === 'id') return <LocaleVersions.ServiceId />
  if (name === 'members') return <LocaleVersions.ServiceMembers />
  return titleOf(name)
}

function Standing({ state, version, problem }: Delivered, next: number) {
  if (state === 'has') return <LocaleVersions.HasVersion number={next} />
  if (state === 'none') return <LocaleVersions.TakesNoneNote />
  if (problem) return <LocaleVersions.BehindTrouble next={next} />
  return version ? <LocaleVersions.BehindVersion number={version} next={next} /> : <LocaleVersions.BehindNone next={next} />
}

/** In a service's own words, for whoever can do something about it. */
function WhatItSaid({ problem }: { problem: string }) {
  return (
    <Folded title={<LocaleVersions.WhatItSaid />}>
      <p>{problem}</p>
    </Folded>
  )
}

/** Which services go by what is in force, and which have yet to be given it. */
export function InUse({ services, version }: { services: Delivered[]; version: number }) {
  if (services.length === 0) return null
  return (
    <Section title={<LocaleVersions.InUse />}>
      <Note>
        <LocaleVersions.InUseLede />
      </Note>
      <Rows>
        {services.map((service) => (
          <Row
            key={service.name}
            level={3}
            block
            title={nameOf(service.name)}
            meta={
              <Badge status={service.state === 'has' ? 'success' : service.state === 'behind' && service.problem ? 'warning' : 'info'}>
                {service.state === 'has' ? <LocaleVersions.HasIt /> : service.state === 'none' ? <LocaleVersions.TakesNone /> : <LocaleVersions.IsBehind />}
              </Badge>
            }
          >
            {Standing(service, version)}
            {service.problem ? <WhatItSaid problem={service.problem} /> : null}
          </Row>
        ))}
      </Rows>
    </Section>
  )
}

const DAY = 24 * 60 * 60 * 1000

/** Which organizations follow this one, and which have yet to go by what is in force. `within` is the days they have. */
export function AffiliatesOf({ services, version, within, organization, now }: { services: Delivered[]; version: number; within?: number; organization: Handbook['organization']; now: Date }) {
  if (services.length === 0) return null
  return (
    <Section title={<LocaleVersions.Affiliates />}>
      <Note>
        <LocaleVersions.AffiliatesLede />
      </Note>
      <Rows>
        {services.map((service) => {
          const { name, title, state, problem, goesBy, waitingSince } = service
          const due = waitingSince && within ? new Date(waitingSince.getTime() + within * DAY) : undefined
          const late = due !== undefined && due < now
          const current = state === 'has' && !waitingSince
          return (
            <Row
              key={name}
              level={3}
              block
              title={title ?? titleOf(name)}
              meta={
                <Badge status={current ? 'success' : late || problem ? 'warning' : 'info'}>
                  {current ? <LocaleVersions.HasIt /> : late ? <LocaleVersions.IsLate /> : waitingSince ? <LocaleVersions.LookingOver /> : <LocaleVersions.IsBehind />}
                </Badge>
              }
            >
              {current ? (
                <LocaleVersions.GoesByLatest />
              ) : (
                <>
                  {goesBy ? (
                    <>
                      <LocaleVersions.GoesBy number={goesBy} />.{' '}
                    </>
                  ) : null}
                  {due ? late ? <LocaleVersions.LookingOverLate date={localTo(organization, due)} /> : <LocaleVersions.LookingOverBy date={localTo(organization, due)} /> : waitingSince ? null : Standing(service, version)}
                </>
              )}
              {problem ? <WhatItSaid problem={problem} /> : null}
            </Row>
          )
        })}
      </Rows>
    </Section>
  )
}
