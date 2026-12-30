import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { inForce } from '@fairgarden/procedure/lib/drafts'
import { scheduleInEnglish } from '@fairgarden/procedure/lib/handbook/english'
import { YOUR_PROGRAMS } from '@fairgarden/procedure/lib/handbook/limits'
import type { Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { keeperOf, programsIn } from '@fairgarden/procedure/lib/handbook/programs'
import { routinesOf } from '@fairgarden/procedure/lib/handbook/routines'
import { Link } from '@fairgarden/procedure/lib/link'
import { Note, Page, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { Row, Rows } from '@fairgarden/procedure/lib/ui/Rows'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Programs.text() }
}

/** How often one is held, where its policy sets that. */
const heldIn = (handbook: Handbook, policies: readonly string[]): string | undefined => {
  const routine = routinesOf(handbook).find(({ policy }) => policies.includes(policy))
  return routine && scheduleInEnglish(routine.schedule)
}

/** What the group puts on for people: what others know it by, more often than by its committees. */
export default async function ProgramsPage({ params, searchParams }: PageProps) {
  const { site, standing } = await readerOf({ params, searchParams }, '/programs')
  const { handbook } = await inForce(site.tenant)
  const programs = programsIn(handbook)
  return (
    <Page title={<Locale.Programs />} lede={<Locale.ProgramsLede />}>
      {programs.length > 0 ? (
        <Rows>
          {programs.map((chapter) => {
            const [keeper, held] = [keeperOf(handbook, chapter), heldIn(handbook, chapter.policies)]
            return (
              <Row
                key={chapter.id}
                level={2}
                href={`/programs/${chapter.id}`}
                title={chapter.title}
                meta={
                  <>
                    {keeper ? <Locale.ProgramRunBy committee={keeper} /> : <Locale.ProgramRunByNobody />}
                    {held ? (
                      <>
                        {' · '}
                        <Locale.ProgramHeld often={held} />
                      </>
                    ) : null}
                  </>
                }
              >
                {/* What it is, and the rest on its own page. */}
                {chapter.intro?.split(/\n\s*\n/)[0]}
              </Row>
            )
          })}
        </Rows>
      ) : (
        <Note>
          <Locale.ProgramsNone />
        </Note>
      )}
      {standing.drafts ? (
        <Stack row>
          <Button variant={programs.length > 0 ? undefined : 'solid'} render={<Link href={`/drafts/new/${YOUR_PROGRAMS}`} />} nativeButton={false}>
            <Locale.StartProgram />
          </Button>
        </Stack>
      ) : null}
    </Page>
  )
}
