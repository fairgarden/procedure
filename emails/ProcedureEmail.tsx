import type { ReactNode } from 'react'
import { Email } from '@fairgarden/design/email/email'
import { Footer } from '@fairgarden/design/email/footer'
import { Lockup } from '@fairgarden/design/email/lockup'
import { Section } from '@fairgarden/design/email/section'
import { GROUND } from '@fairgarden/procedure/lib/ground'

/** What every email about the documents is given, whichever it is. The words are whoever sends it's, in the language of whoever gets it. */
export interface ProcedureEmailProps {
  /** What the site is called, and where it is. */
  site: { name: string; url: string }
  locale: string
  /** What an inbox shows after the subject. Left out of the plain text, which would begin with it. */
  preview?: string
}

/** The frame of every email this service sends: whose it is at its head and its foot. */
export function ProcedureEmail({ site, locale, preview, title, children }: ProcedureEmailProps & { title: string; children: ReactNode }) {
  return (
    <Email lang={locale} ground={GROUND} title={title} preview={preview}>
      <Section density="compact" padding="top">
        <Lockup name={site.name} />
      </Section>
      {children}
      <Footer brand={<Lockup name={site.name} />} contact={[{ value: new URL(site.url).host, href: site.url }]} />
    </Email>
  )
}
