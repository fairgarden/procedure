import type { Id } from '@fairgarden/procedure/lib/handbook/model'

/** Where a section is changed on the page of the bylaws: what a link to it goes to. */
export const sectionPlace = (article: Id, section: Id): string => `change-${article}-${section}`
