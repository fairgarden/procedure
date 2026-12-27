let last = 0

/** When a sign-in is from, for a test where nothing else turns on it: later than any before it, as somebody's next always is. */
export const justNow = (): { at: number; toldAt: number } => {
  last = Math.max(Date.now(), last + 1)
  return { at: last, toldAt: last }
}
