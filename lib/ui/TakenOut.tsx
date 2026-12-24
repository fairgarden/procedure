import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { versionOf } from '@fairgarden/procedure/lib/drafts'
import { localTo } from '@fairgarden/procedure/lib/handbook/dates'
import type { Handbook, Id } from '@fairgarden/procedure/lib/handbook/model'
import { homesOf } from '@fairgarden/procedure/lib/handbook/placement'
import type { KeptKind } from '@fairgarden/procedure/lib/handbook/upkeep'
import { Link } from '@fairgarden/procedure/lib/link'
import { goneFrom } from '@fairgarden/procedure/lib/upkeep'
import { ProcedureSteps } from './Documents'
import { Page, Section, Stack } from './Page'
import { PolicyText } from './PolicyText'

const said = (handbook: Handbook, kind: KeptKind, id: Id) =>
  kind === 'policies' ? <PolicyText policy={handbook.policies[id]} currency={handbook.organization.currency} /> : <ProcedureSteps handbook={handbook} id={id} homes={homesOf(handbook)} />

/**
 * A policy, or a procedure, there was once: a link to one outlives it. What it
 * said, and the version it was taken out in. Not found, for one there never was.
 */
export async function TakenOut({ tenant, kind, id }: { tenant: string; kind: KeptKind; id: Id }) {
  const gone = (await goneFrom(tenant, kind, id)) ?? notFound()
  const { handbook } = (await versionOf(tenant, gone.last.number)) ?? notFound()
  const thing = Object.hasOwn(handbook[kind], id) ? handbook[kind][id] : notFound()
  return (
    <Page
      eyebrow={<Locale.NoLongerInForce />}
      title={thing.title}
      lede={<Locale.TakenOutIn number={gone.out.number} title={gone.out.title ?? (await Locale.VersionFromRepositoryTitle.text())} date={localTo(handbook.organization, gone.out.adoptedAt)} />}
    >
      <Section title={<Locale.WhatItSaid />}>{said(handbook, kind, id)}</Section>
      <Stack row>
        <Button icon="history" render={<Link href={`/versions/${gone.out.number}`} />} nativeButton={false}>
          <Locale.WhatChangedIn number={gone.out.number} />
        </Button>
        <Button render={<Link href="/procedures" />} nativeButton={false}>
          <Locale.ReadCurrent />
        </Button>
      </Stack>
    </Page>
  )
}
