/** Apart from `lines.ts`, which asks Node for the digests: this is worked out in the browser too. */

/** Where a line is in an address, under its draft's changes: `policies/dues/3`, as somebody would count them. */
export const addressOf = (path: string, index: number): string => `${path.replace(/\.json$/, '')}/${index + 1}`

/** What each of a part's lines is called as what a link on the page goes to, less its number. */
export const linesId = (path: string): string => `line-${path.replace(/\.json$/, '').replaceAll('/', '-')}`

/** And with it, counted as in its address. */
export const lineId = (path: string, index: number): string => `${linesId(path)}-${index + 1}`

/** What a comment on a draft is kept by until it is posted, wherever it is begun: by where its lines have pages of their own. */
export const keptBy = (at: string): string => `comment-${at}`

/** How many lines after the one somebody comments on it can go on through. */
const FURTHER = 3

/** As many as somebody can comment on at once: more than that is no particular lines. */
export const MOST_LINES = 40

/** Each line of a part: its first words, and what tells it from any other. */
export type LineNames = readonly (readonly [name: string, digest: string])[]

/** What a form sends back for the lines from the `first` through the `last`: which they were, as whoever sent it was shown them. */
export const reachOf = (names: LineNames, first: number, last: number): string =>
  `${last}:${names
    .slice(first, last + 1)
    .map(([, digest]) => digest)
    .join('.')}`

/** How far a comment that starts at a line can go: through itself, or through one of those after it, each by its first words. */
export const reachesOf = (names: LineNames, first: number): { value: string; name: string }[] => names.slice(first, first + 1 + FURTHER).map(([name], index) => ({ value: reachOf(names, first, first + index), name }))
