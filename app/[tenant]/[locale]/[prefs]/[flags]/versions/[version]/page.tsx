import { notFound } from 'next/navigation'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { LocaleVersions } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/versions/_locales'
import { inForce, versionOf } from '@fairgarden/procedure/lib/drafts'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import { href } from '@fairgarden/procedure/lib/href'
import { Link } from '@fairgarden/procedure/lib/link'
import { BylawsDocument, ProceduresDocument } from '@fairgarden/procedure/lib/ui/Documents'
import { Changes } from '@fairgarden/procedure/lib/ui/Changes'
import { Fold, Folds } from '@fairgarden/procedure/lib/ui/Folds'
import { Note, Page, Section, Stack } from '@fairgarden/procedure/lib/ui/Page'
import { readerOf } from '@fairgarden/procedure/lib/viewer'

/** One version: what it changed from the one before, and under that the documents as they were while it was in force. */
export default async function VersionPage({ params }: { params: Promise<{ tenant: string; locale: string; version: string }> }) {
  const { version } = await params
  const { site, place } = await readerOf(params, `/versions/${version}`)
  const number = Number(version)
  const [found, current] = await Promise.all([
    Number.isSafeInteger(number) && number > 0 && number < 2 ** 31 ? versionOf(site.tenant, number) : undefined,
    inForce(site.tenant),
  ])
  if (!found?.adoption) notFound()
  const { adoption, handbook } = found
  // The first has nothing before it to be beside: all of it is new.
  const before = number > 1 ? await versionOf(site.tenant, number - 1) : undefined
  const whole = (
    <>
      <Section title={<Locale.Bylaws />}>
        <BylawsDocument handbook={handbook} />
      </Section>
      <Section title={<Locale.PoliciesAndProcedures />}>
        <ProceduresDocument handbook={handbook} />
      </Section>
    </>
  )
  return (
    <Page
      title={<LocaleVersions.Version number={number} />}
      lede={<Locale.InForceSince number={number} date={localTo(handbook.organization, adoption.adoptedAt)} />}
    >
      {current.adoption?.number === number ? null : (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleVersions.ReadingPast number={number} />}>
          <Button render={<Link href="/procedures" />} nativeButton={false}>
            <Locale.ReadCurrent />
          </Button>
        </Alert>
      )}
      <Stack row>
        <Button render={<Link href={`/print/all?version=${number}`} />} nativeButton={false}>
          <Locale.Print />
        </Button>
        {/* A file rather than a page, so never `Link`, which would fetch it. */}
        <Button render={<a href={href(`/api/v1alpha1/handbooks/${number}`, place)} download />} nativeButton={false}>
          <LocaleVersions.DownloadHandbook />
        </Button>
      </Stack>
      <Note>
        <LocaleVersions.DownloadHandbookNote />
      </Note>
      {before ? (
        <>
          <h2 className={type.typeItemhead}>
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
    </Page>
  )
}
