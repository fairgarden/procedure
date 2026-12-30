import { Fragment, type ReactNode } from 'react'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { decidingName } from '@fairgarden/procedure/lib/handbook/bodies'
import { findingsIn, keyOf, wordsOf } from '@fairgarden/procedure/lib/handbook/consistent'
import { listInEnglish, monthName } from '@fairgarden/procedure/lib/handbook/english'
import { monthsMetBy } from '@fairgarden/procedure/lib/handbook/meeting-days'
import { MONTHS, type Handbook, type Month, type Policy } from '@fairgarden/procedure/lib/handbook/model'
import { sentIn, whoBrings, yearByMonth, type Business } from '@fairgarden/procedure/lib/handbook/the-year'
import { Link } from '@fairgarden/procedure/lib/link'
import { Note, Section } from './Page'
import { FindingList } from './Inconsistencies'
import styles from './year-by-month.module.css'

/** Before whom something comes, and what is done with it there. A task's month is when it is done, and the last meeting before it is the one that sends it there. */
function Brings({ handbook, of: { as, body, from, to, standing, for: whose, months }, month }: { handbook: Handbook; of: Business; month: Month | undefined }) {
  const who = decidingName(handbook, body)
  const sent = as === 'task' ? sentIn(handbook, { body }, month) : undefined
  // Somebody else has it because those it is for don't meet. In a month in which they do by now, that is no reason any more.
  const instead = whose && !(month && monthsMetBy(handbook, whose)?.includes(month)) ? whose : undefined
  return (
    <>
      {as !== 'task' ? (
        <Locale.YearBrings as={as} who={who} />
      ) : to === undefined ? (
        sent ? (
          <Locale.YearTaskOpenIn who={who} month={monthName(sent)} />
        ) : (
          <Locale.YearTaskOpen who={who} />
        )
      ) : standing ? (
        <Locale.YearTaskStanding to={whoBrings(handbook, to)} />
      ) : sent ? (
        <Locale.YearTaskIn to={whoBrings(handbook, to)} who={who} month={monthName(sent)} />
      ) : (
        <Locale.YearTask to={whoBrings(handbook, to)} who={who} />
      )}
      {from ? (
        <>
          {' '}
          <Locale.YearFrom from={whoBrings(handbook, from)} />
        </>
      ) : null}
      {instead ? (
        <>
          {' '}
          <Locale.YearTold who={decidingName(handbook, instead)} />
        </>
      ) : null}
      {/* Under "All year", what is in some of its months alone says which. */}
      {month === undefined && months && months.length < MONTHS.length ? (
        <>
          {' '}
          <Locale.YearOnlyIn months={listInEnglish(months.map(monthName), 'and')} />
        </>
      ) : null}
    </>
  )
}

/**
 * The year as a policy sets it, month by month: what comes round in each, and
 * what of that comes before whose meeting. Nothing, for a policy that brings
 * nothing to a meeting. What does not go with the rest of the documents is said
 * at the month it is about.
 */
export async function YearByMonth({ handbook, policy, answers }: { handbook: Handbook; policy: Policy; /** Where the questions are that it was written from, for whoever can change it: what does not go together is put right there. */ answers?: string }) {
  const year = yearByMonth(handbook, policy)
  if (year.length === 0) return null
  const findings = (await findingsIn(handbook)).filter((finding) => finding.in === policy.id)
  // About how often something is, or about a month that the year has nothing in, and so about none of those under it.
  const aboutNoMonth = findings.filter(({ id, months }) => !months || id === 'report-not-asked-month')
  const about = (business: Business, month: Month | undefined): ReactNode => {
    const here = month === undefined ? [] : findings.filter((finding) => finding.routine === business.routine && finding.line === business.id && finding.months?.includes(month) && !aboutNoMonth.includes(finding))
    return (
      <p className={styles.about}>
        <Brings handbook={handbook} of={business} month={month} />
        {here.map((finding) => {
          const { what, todo } = wordsOf(handbook, finding, [month!])
          return (
            <Fragment key={keyOf(finding)}>
              {' '}
              {what} {todo}
            </Fragment>
          )
        })}
        {answers && here.length > 0 ? (
          <>
            {' '}
            <Link href={answers}>
              <Locale.UnmetAnswers />
            </Link>
          </>
        ) : null}
      </p>
    )
  }
  return (
    <Section title={<Locale.YearByMonth />}>
      <Note>
        <Locale.YearByMonthLede />
      </Note>
      {aboutNoMonth.length > 0 ? <FindingList findings={aboutNoMonth} handbook={handbook} /> : null}
      <dl className={styles.year}>
        {year.map(({ month, every, items }) => (
          <div key={month ?? every} className={styles.month}>
            <dt>{month ? monthName(month) : every === 'month' ? <Locale.YearEveryMonth /> : <Locale.YearNoMonth />}</dt>
            <dd>
              <ul className={styles.things}>
                {items.map(({ routine, label, business }) => {
                  // What it brings is most often called what it is called itself: that is said once.
                  const [only] = business.length === 1 && business[0].title === label ? business : []
                  return (
                    <li key={routine}>
                      <p>{label}</p>
                      {only ? (
                        about(only, month)
                      ) : business.length > 0 ? (
                        <ul className={styles.brings}>
                          {business.map((one) => (
                            <li key={one.id}>
                              <p>{one.title}</p>
                              {about(one, month)}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className={styles.about}>
                          <Locale.YearNoMeeting />
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}
