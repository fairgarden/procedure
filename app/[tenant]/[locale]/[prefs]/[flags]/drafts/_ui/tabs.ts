/** The parts of a draft's page, in their order: see `DraftTabs.tsx`. What is done to the draft itself is no part of it, and has a page of its own: a fourth does not fit across a phone. */
export type TabName = 'overview' | 'changes' | 'history'

/** What there is to put in each. */
export interface Holds {
  /** How many things it changes. */
  changes: number
  /** Whoever is looking can say what they think of all of it, which they do at the end of what it changes. */
  reviews: boolean
  /** How many reviews and comments there are. */
  said: number
  /** How many versions of it are saved. */
  versions: number
  /** Something in it is in none of them yet, and whoever is looking can save it. */
  unsaved: boolean
  /** It is proposed where the site is built from, which has something of its own to show for it. */
  proposed: boolean
}

/** A part for each that has something in it. One by itself is no choice, and has no tab. */
export const tabsOf = ({ changes, reviews, said, versions, unsaved, proposed }: Holds): TabName[] => [
  'overview',
  ...(changes > 0 || reviews ? ['changes' as const] : []),
  ...(said > 0 || versions > 0 || unsaved || proposed ? ['history' as const] : []),
]
