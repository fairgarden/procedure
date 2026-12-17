/**
 * The languages people can use this service in. English for now: what an
 * organization writes here becomes sentences made in English (`english.ts`),
 * so a page around them in another language would be in two. Each by its own
 * name, since the person looking for it may read no other.
 *
 * Also imported by `next.config.ts`, so keep this free of anything that only
 * runs in a request.
 */

export const LANGUAGES = [{ locale: 'en', name: 'English' }] as const

export type Language = (typeof LANGUAGES)[number]
export type LanguageTag = Language['locale']

export const DEFAULT_LANGUAGE = 'en' satisfies LanguageTag

export const LANGUAGE_TAGS = LANGUAGES.map(({ locale }) => locale) as [LanguageTag, ...LanguageTag[]]

/** For a Select: every language by its own name, so whoever needs one can find it. */
export const LANGUAGE_OPTIONS = LANGUAGES.map(({ locale, name }) => ({ value: locale as LanguageTag, label: name }))
