import { notFound } from 'next/navigation'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Button } from '@fairgarden/design/actions/button'
import { Badge } from '@fairgarden/design/feedback/badge'
import { RecordHeaderFact } from '@fairgarden/design/page/record-header'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleVersions } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/versions/_locales'
import { findDraft, inForce, versionOf } from '@fairgarden/procedure/lib/drafts'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { minutesBehind } from '@fairgarden/procedure/lib/minutes'
import { namesOf } from '@fairgarden/procedure/lib/people'
import { BY_REPOSITORY } from '@fairgarden/procedure/lib/repository'
import { contentsOf } from '@fairgarden/procedure/lib/ui/contents-of'
import { ContentsOver } from '@fairgarden/procedure/lib/ui/Contents'
import { BylawsDocument, ProceduresDocument } from '@fairgarden/procedure/lib/ui/Documents'
import { Changes } from '@fairgarden/procedure/lib/ui/Changes'
import { Fold, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { OnMinutes } from '@fairgarden/procedure/lib/ui/OnMinutes'
import { Otherwise } from '@fairgarden/procedure/lib/ui/Otherwise'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf, type PageProps } from '@fairgarden/procedure/lib/viewer'

/** One version: what it changed from the one before, and under that the documents as they were while it was in force. */
export default async function VersionPage({ params, searchParams }: PageProps<{ version: string }>) {
  const { version } = await params
  const { site, place } = await readerOf({ params, searchParams }, `/versions/${version}`)
  const number = Number(version)
  const [found, current] = await Promise.all([
    Number.isSafeInteger(number) && number > 0 && number < 2 ** 31 ? versionOf(site.tenant, number) : undefined,
    inForce(site.tenant),
  ])
  if (!found?.adoption) notFound()
  const { adoption, handbook } = found
  // The first has nothing before it to be beside: all of it is new.
  const before = number > 1 ? await versionOf(site.tenant, number - 1) : undefined
  const latest = current.adoption?.number
  // One that an update of the site brought was adopted by nobody here, and there is no draft of it to go to.
  const here = adoption.adoptedBy !== BY_REPOSITORY
  const [names, draft] = here ? await Promise.all([namesOf(site.tenant, [adoption.adoptedBy], await Locale.Unnamed.text()), findDraft(site.tenant, adoption.draft)]) : []
  const rests = here ? (await minutesBehind(site.tenant, [adoption.draft])).get(adoption.draft) : undefined
  const whole = (
    <>
      <Section title={<Locale.Bylaws />}>
        <ContentsOver {...await contentsOf(handbook, 'bylaws')} />
        <BylawsDocument handbook={handbook} />
      </Section>
      <Section title={<Locale.PoliciesAndProcedures />}>
        <ContentsOver {...await contentsOf(handbook, 'procedures')} />
        <ProceduresDocument handbook={handbook} />
      </Section>
    </>
  )
  return (
    <Page
      trail={[{ label: <Locale.NavVersions />, href: '/versions' }]}
      title={<LocaleVersions.Version number={number} />}
      status={
        latest === number ? (
          <Badge status="success">
            <LocaleVersions.InForceNow />
          </Badge>
        ) : undefined
      }
      facts={
        <>
          <RecordHeaderFact label={<LocaleVersions.InForceFrom />}>
            <LocaleVersions.InForceFromDate date={localTo(handbook.organization, adoption.adoptedAt)} />
          </RecordHeaderFact>
          {names ? <RecordHeaderFact label={<LocaleVersions.AdoptedBy />}>{names.get(adoption.adoptedBy) ?? adoption.adoptedBy}</RecordHeaderFact> : null}
          {draft ? (
            <RecordHeaderFact label={<LocaleVersions.WrittenAs />}>
              <TextLink render={<Link href={`/drafts/${draft.id}`} />}>{draft.title}</TextLink>
            </RecordHeaderFact>
          ) : null}
        </>
      }
    >
      {rests ? (
        <Note>
          <OnMinutes rests={rests} />
        </Note>
      ) : null}
      {rests?.otherwise ? (
        <Section id="decided" title={<LocaleVersions.OtherwiseTitle />}>
          {rests.otherwise.is ? (
            <p>
              <Locale.OtherwiseKept />
            </p>
          ) : null}
          <Otherwise held={rests.otherwise} says={handbook} label={<Locale.AsAdopted />} marks={<Locale.OtherwiseMarks />} adopted />
        </Section>
      ) : null}
      {latest === number ? null : (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleVersions.ReadingPast number={number} />}>
          <Stack row>
            <Button icon="arrow_forward" render={<Link href="/procedures" />} nativeButton={false}>
              <Locale.ReadCurrent />
            </Button>
          </Stack>
        </Alert>
      )}
      <Stack row>
        <Button icon="print" render={<Link href={`/print/all?version=${number}`} />} nativeButton={false}>
          <Locale.Print />
        </Button>
        {/* A file rather than a page, so never `Link`, which would fetch it. */}
        <Button icon="download" render={<a href={href(`/api/v1alpha1/handbooks/${number}`, place)} download />} nativeButton={false}>
          <LocaleVersions.DownloadHandbook />
        </Button>
      </Stack>
      <Note>
        <LocaleVersions.DownloadHandbookNote />
      </Note>
      {before ? (
        <>
          <h2 id="changed" className={type.typeItemhead}>
            <LocaleVersions.ChangedFrom number={number - 1} />
          </h2>
          <Changes
            before={before.handbook}
            after={handbook}
            beforeLabel={<LocaleVersions.Version number={number - 1} />}
            afterLabel={<LocaleVersions.Version number={number} />}
            nothing={<LocaleVersions.ChangedNothing />}
          />
          <Folds>
            <Fold value="whole" title={<LocaleVersions.ReadWhole />} note={<LocaleVersions.ReadWholeNote />}>
              {whole}
            </Fold>
          </Folds>
        </>
      ) : (
        whole
      )}
      {/* On to the one before, and the one after: a version is read beside its neighbors. */}
      <Stack row>
        {number > 1 ? (
          <Button icon="chevron_left" render={<Link href={`/versions/${number - 1}`} />} nativeButton={false}>
            <LocaleVersions.Version number={number - 1} />
          </Button>
        ) : null}
        {latest !== undefined && number < latest ? (
          <Button icon="chevron_right" iconPosition="end" render={<Link href={`/versions/${number + 1}`} />} nativeButton={false}>
            <LocaleVersions.Version number={number + 1} />
          </Button>
        ) : null}
      </Stack>
    </Page>
  )
}
