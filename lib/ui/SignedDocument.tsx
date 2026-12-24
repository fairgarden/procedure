import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { href, type Place } from '@fairgarden/procedure/lib/href'
import type { SignedOnce } from '@fairgarden/procedure/lib/signed'
import { onDay, Pieces, signedBy, SignatureSides, WhatChanged } from './Binding'
import { ruleTrail } from './crumbs'
import { Note, Page, Section } from './Page'
import { PrintButton } from './PrintButton'
import styles from './signatures.module.css'

/**
 * An agreement as it is signed, once: all of it, the first time; and after
 * that what changed, with all of it attached. Both signatures are at its foot,
 * or the lines to sign it on. It is read here, printed, and sent.
 */
export function SignedDocument({ signed, which, place }: { signed: SignedOnce; /** As its address has it. */ which: string; place: Place }) {
  const { handbook, binding, number, signing, parties, first, about, before, after, isChange, proven } = signed
  const names = { us: parties.us.name, them: parties.them.name }
  const day = signing.us && signing.them ? onDay(signedBy(signing)) : undefined
  // A file, which `Link` would fetch before anybody asked.
  const file = (name: string) => href(`${about}/signed/${which}/${name}`, place)
  const signatures = (
    <Section title={<Locale.Signatures />}>
      <SignatureSides signed={signing} names={names} first={first} proven={proven} blank />
    </Section>
  )
  return (
    <Page
      signed
      here={<Locale.SigningTitle />}
      trail={[...ruleTrail(handbook, binding.id, first === 'them' ? { name: names.us, from: about.slice(0, about.indexOf('/policies/')) } : undefined), { label: binding.title, href: about }]}
      title={binding.title}
      lede={
        <>
          <Locale.SigningBetween us={names.us} them={names.them} />{' '}
          {day ? isChange ? <Locale.SigningLater date={day} /> : <Locale.SigningFirst date={day} /> : isChange ? <Locale.SigningChangeToSign /> : <Locale.SigningToSign />}
        </>
      }
    >
      <div className={styles.controls}>
        <Button variant="solid" icon="download" render={<a href={file('pdf')} />} nativeButton={false}>
          <Locale.DownloadPdf />
        </Button>
        <PrintButton plain>
          <Locale.PrintPage />
        </PrintButton>
        {day && after ? (
          <Button variant="text" icon="download" render={<a href={file('data')} />} nativeButton={false}>
            <Locale.DownloadData />
          </Button>
        ) : null}
      </div>
      <div className={styles.document}>
        {!after ? (
          <Note>
            <Locale.SigningGone />
          </Note>
        ) : isChange && before ? (
          <WhatChanged before={before} after={after} />
        ) : isChange ? (
          <Note>
            <Locale.SigningBeforeGone />
          </Note>
        ) : (
          <Pieces pieces={after} />
        )}
        {signatures}
        {isChange && after ? (
          <section className={styles.attached}>
            <h2 className={type.typeSubhead}>
              <Locale.SigningAttached />
            </h2>
            <Note>
              <Locale.SigningAttachedNote number={number} />
            </Note>
            <Pieces pieces={after} />
          </section>
        ) : null}
      </div>
    </Page>
  )
}
