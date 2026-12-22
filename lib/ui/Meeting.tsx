import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { codeFor, type Party } from '@fairgarden/procedure/lib/meeting'
import type { Site } from '@fairgarden/procedure/lib/site'
import { Folded } from './Folds'
import { Note, Stack } from './Page'
import { QrCode } from './QrCode'

/** This site's own code, to hold up to another organization's phone. */
export async function MeetingCode({ site, party }: { site: Site; party: Party }) {
  const address = await codeFor(site, party)
  return (
    <Stack>
      <QrCode value={address} label={await Locale.MeetCode.text({ organization: party.name })} />
      <Note>
        <Locale.MeetNote organization={party.name} />
      </Note>
      <Folded title={<Locale.MeetNoCamera />}>
        <p>
          <Locale.MeetAddress />
        </p>
        <p style={{ overflowWrap: 'anywhere' }}>{address}</p>
      </Folded>
    </Stack>
  )
}
