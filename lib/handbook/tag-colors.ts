/**
 * The colors that a name tag can have, besides white, which everybody has whom
 * the documents say nothing else of. They are those of the grounds of
 * FairGarden's pages, by plain names, and printed two steps darker: `orange` is
 * what the design system calls `apricot`.
 *
 * In this order: whom people look for first, and last whoever there are most
 * of. Somebody on two committees has the color of the first of the two.
 *
 * Of its own, and with nothing imported, since a form in the browser has it.
 */
export const TAG_COLORS = ['orange', 'purple', 'red', 'yellow', 'blue', 'green'] as const
export type TagColor = (typeof TAG_COLORS)[number]

/** With white, for what everybody else's is. */
export const TAG_GROUNDS = ['white', ...TAG_COLORS] as const
export type TagGround = (typeof TAG_GROUNDS)[number]

export const isTagColor = (value: string): value is TagColor => (TAG_COLORS as readonly string[]).includes(value)
export const isTagGround = (value: string): value is TagGround => (TAG_GROUNDS as readonly string[]).includes(value)
