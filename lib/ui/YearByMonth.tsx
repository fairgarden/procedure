import { Fragment, type ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { compareOn } from '@fairgarden/procedure/lib/comparing'
import { decidingName } from '@fairgarden/procedure/lib/handbook/bodies'
import { keyOf, wordsOf, type Finding } from '@fairgarden/procedure/lib/handbook/consistent'
import { listInEnglish, monthName } from '@fairgarden/procedure/lib/handbook/english'
import { monthsMetBy } from '@fairgarden/procedure/lib/handbook/meeting-days'
import { MONTHS, type Handbook, type Month, type Policy } from '@fairgarden/procedure/lib/handbook/model'
import { sentIn, whoBrings, yearByMonth, type Business } from '@fairgarden/procedure/lib/handbook/the-year'
import { Link } from '@fairgarden/procedure/lib/link'
import type { Site } from '@fairgarden/procedure/lib/site'
import { Note, Section } from './Page'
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

/** One thing that does not go with the rest of the documents: what is wrong, what to do, and the way to the questions it was answered in. */
function Disagreeing({ handbook, finding, month, answers }: { handbook: Handbook; finding: Finding; month?: Month; answers: string | undefined }) {
  const { what, todo } = wordsOf(handbook, finding, month && [month])
  return (
    <Alert
      status="warning"
      statusLabel={<Locale.StatusWarning />}
      title={what}
      action={
        answers ? (
          <Button variant="outline" size="md" render={<Link href={answers} />} nativeButton={false}>
            <Locale.UnmetAnswers />
          </Button>
        ) : undefined
      }
    >
      {todo}
    </Alert>
  )
}

/** Links to some months of the year on this page, as a sentence lists them: "March, June, and October". */
function Months({ months, idOf }: { months: readonly Month[]; idOf: (month: Month) => string }) {
  return months.map((month, index) => (
    <Fragment key={month}>
      {index === 0 ? '' : index < months.length - 1 ? ', ' : months.length > 2 ? ', and ' : ' and '}
      <TextLink href={`#${idOf(month)}`}>{monthName(month)}</TextLink>
    </Fragment>
  ))
}

/**
 * The year as a policy sets it, month by month: what comes round in each, and
 * what of that comes before whose meeting. Nothing, for a policy that brings
 * nothing to a meeting. What does not go with the rest of the documents is said
 * at the month it is about, and over the year, how much of that there is.
 */
export async function YearByMonth({
  site,
  handbook,
  policy,
  answers,
}: {
  /** Whose documents they are: see `PolicyDetails`. */
  site: Site | undefined
  handbook: Handbook
  policy: Policy
  /** Where the questions are that it was written from, for whoever can change it: what does not go together is put right there. */
  answers?: string
}) {
  const year = yearByMonth(handbook, policy)
  if (year.length === 0) return null
  const findings = site ? (await compareOn(site, handbook)).findings.filter((finding) => finding.in === policy.id) : []
  // About how often something is, or about a month that the year has nothing in, and so about none of those under it.
  const aboutNoMonth = findings.filter(({ id, months }) => !months || id === 'report-not-asked-month')
  const inMonths = MONTHS.filter((month) => findings.some((finding) => !aboutNoMonth.includes(finding) && finding.months!.includes(month)))
  const idOf = (month: Month) => `${policy.id}-${month}`
  const about = (business: Business, month: Month | undefined): ReactNode => {
    const here = month === undefined ? [] : findings.filter((finding) => finding.routine === business.routine && finding.line === business.id && finding.months?.includes(month) && !aboutNoMonth.includes(finding))
    return (
      <>
        <p className={styles.about}>
          <Brings handbook={handbook} of={business} month={month} />
        </p>
        {here.map((finding) => (
          <div key={keyOf(finding)} className={styles.found}>
            <Disagreeing handbook={handbook} finding={finding} month={month} answers={answers} />
          </div>
        ))}
      </>
    )
  }
  return (
    <>
      {findings.length > 0 ? (
        <p>
          <Locale.YearDisagreements count={findings.length} />
          {inMonths.length > 0 ? (
            <>
              {' '}
              <Locale.YearDisagreementsIn /> <Months months={inMonths} idOf={idOf} />.
            </>
          ) : null}
        </p>
      ) : null}
      <Section title={<Locale.YearByMonth />}>
        <Note>
          <Locale.YearByMonthLede />
        </Note>
        {aboutNoMonth.map((finding) => (
          <Disagreeing key={keyOf(finding)} handbook={handbook} finding={finding} answers={answers} />
        ))}
        <dl className={styles.year}>
          {year.map(({ month, every, items }) => (
            <div key={month ?? every} id={month && idOf(month)} className={styles.month}>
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
    </>
  )
}
