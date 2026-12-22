import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { hasMembers } from '@fairgarden/procedure/lib/auth'
import { idHref, signInHref, type Place } from '@fairgarden/procedure/lib/href'
import { membersUrl } from '@fairgarden/procedure/lib/services'
import type { Site } from '@fairgarden/procedure/lib/site'
import { Page, Stack } from './Page'

/**
 * For somebody who signed in and is no member, as far as the id service said:
 * with which account that was, how to become one, and how to have it looked at
 * again. That asks what they share again too, for an id service that was not
 * told that this one is no use without the membership.
 */
export async function MembersOnly({ site, place, who, children }: { site: Site; place: Place; who: string | null; children?: ReactNode }) {
  const [listed, join] = await Promise.all([hasMembers(site), membersUrl(site)])
  return (
    <Page title={<Locale.MembersOnly />} lede={<Locale.MembersOnlyLede />}>
      {children}
      <p>{who ? <Locale.MembersOnlyWho who={who} /> : <Locale.MembersOnlySomebody />}</p>
      <p>{listed ? <Locale.MembersOnlyAlready /> : <Locale.MembersOnlyNone />}</p>
      {listed ? (
        <Stack row>
          {join ? (
            <Button variant="solid" size="lg" render={<a href={idHref(join, '', place.locale)} />} nativeButton={false}>
              <Locale.BecomeAMember />
            </Button>
          ) : null}
          <Button variant={join ? undefined : 'solid'} size="lg" render={<a href={signInHref(place, '/', true)} />} nativeButton={false}>
            <Locale.CheckAgain />
          </Button>
        </Stack>
      ) : null}
    </Page>
  )
}
