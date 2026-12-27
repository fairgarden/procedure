import { Button } from '@fairgarden/design/actions/button'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Page, Stack } from './Page'

/** In place of a page that could not be made. Its button is a link to where they are, which works without JavaScript, and where the browser has no button for that: an app on a phone. */
export function Trouble() {
  return (
    <Page title={<Locale.Trouble />} lede={<Locale.TroubleLede />}>
      <Stack row>
        <Button variant="solid" render={<a href="" />} nativeButton={false}>
          <Locale.LoadAgain />
        </Button>
      </Stack>
    </Page>
  )
}
