/** How many characters each of these takes. Its box takes no more, so that nothing somebody wrote is cut off without a word where it is kept. */
export const MOST = {
  title: 200,
  summary: 2000,
  /** What a saved version says it changed; and where the minutes of a meeting are. */
  note: 500,
  /** What somebody thinks of a draft, or says of some lines of it, or answers. */
  said: 4000,
} as const
