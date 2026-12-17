import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import pkg from '@fairgarden/procedure/package.json'
import { LANGUAGES } from '@fairgarden/procedure/lib/languages'

const MESSAGES = path.resolve(import.meta.dirname, '../app/[tenant]/[locale]/[prefs]/[flags]/_locales')

/** What this service's own pages call it in a language. */
const own = (locale: string) => /^procedures = (.+)$/m.exec(readFileSync(path.join(MESSAGES, `${locale}.ftl`), 'utf8'))?.[1]

describe('what the id service calls procedure', () => {
  it('is what it calls itself, in every language it speaks', () => {
    const names = Object.fromEntries(LANGUAGES.map(({ locale }) => [locale, own(locale)]))
    // Beside it in a monolith, and deployed on its own.
    expect(pkg.fairgarden.idClient.name).toEqual(names)
    expect(JSON.parse(pkg.fairgarden.env.FG_ID_SERVICE_PROCEDURE_NAME.value)).toEqual(names)
  })
})
