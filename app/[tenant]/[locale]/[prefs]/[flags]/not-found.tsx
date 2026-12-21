import { Button } from '@fairgarden/design/actions/button'
import { Locale } from './_locales'
import { Link } from '@fairgarden/procedure/lib/link'
import { Page, Stack } from '@fairgarden/procedure/lib/ui/Page'

/** Nothing is at this address: a link outlived what it was to, most often, so it says where the rest is. */
export default function NotFound() {
  return (
    <Page title={<Locale.NothingHere />} lede={<Locale.NothingHereNote />}>
      <Stack row>
        <Button variant="solid" render={<Link href="/procedures" />} nativeButton={false}>
          <Locale.PoliciesAndProcedures />
        </Button>
        <Button render={<Link href="/versions" />} nativeButton={false}>
          <Locale.Versions />
        </Button>
        <Button render={<Link href="/" />} nativeButton={false}>
          <Locale.Overview />
        </Button>
      </Stack>
    </Page>
  )
}
