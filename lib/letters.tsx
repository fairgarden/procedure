import { render } from 'react-email'
import { plainTextOptions } from '@fairgarden/design/email/email'
import { Locale } from '@fairgarden/procedure/app/_locales'
import { Letter, type LetterProps } from '@fairgarden/procedure/emails/Letter'
import { href } from './href.ts'
import type { LanguageTag } from './languages.ts'
import { brandOf } from './site-brand.ts'
import type { Site } from './site.ts'

/** What something sent by email says, apart from how: see `emails-written.tsx` and `notice-written.tsx`. */
export interface Written {
  subject: string
  /** What its first line says: an inbox shows that too. */
  paragraphs: string[]
  quote?: LetterProps['quote']
  names?: LetterProps['names']
  /** A page of this app's, and what the button to it says. */
  leads: { to: string; label: string }
}

/** What a site is called, to somebody who reads that language. */
export const nameIn = async (site: Site, locale: LanguageTag): Promise<string> => (await brandOf(site, { tenant: site.segment, locale }))?.name ?? site.tenant

/** A title in the middle of a sentence, or in a subject: on one line, however it was typed. */
export const inLine = (title: string): string => title.replace(/\s+/g, ' ').trim()

/** A name that ends in a full stop, as “Inc.” does, has no other after it at the end of a sentence. */
const oneStop = (sentence: string): string => sentence.replace(/(?<!\.)\.(\u2069?)\.(?=\s|$)/g, '.$1')

/** The whole of an email, as a mail program and as somebody without one reads it. How it looks is in `emails/`, made of the design system's email components. */
export const letterFor = async (site: Site, name: string, locale: LanguageTag, { subject, paragraphs: said, quote, names, leads }: Written): Promise<{ subject: string; html: string; text: string }> => {
  const paragraphs = said.map(oneStop)
  const at = (path: string) => `${new URL(site.url).origin}${href(path, { tenant: site.segment, locale })}`
  const letter = { site: { name, url: at('/') }, locale, heading: subject, paragraphs, quote, names, link: { url: at(leads.to), label: leads.label }, note: oneStop(await Locale.AnswerThis.text({ name }, { locale })) }
  return {
    subject,
    html: await render(<Letter {...letter} preview={paragraphs[0]} />),
    text: await render(<Letter {...letter} />, { plainText: true, htmlToTextOptions: plainTextOptions }),
  }
}
