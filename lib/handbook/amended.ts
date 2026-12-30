import { createHash } from 'node:crypto'
import { z } from 'zod'
import { changesBetween } from './changes.ts'
import { differencesIn } from './differences.ts'
import { canonical, type ChangeKind } from './files.ts'
import type { Handbook } from './model.ts'
import { sidesOf, titleOfFile, untitled } from './text.ts'

/** What one set of documents changes in another: every file of it, in words, and which change that is. */

/** One text that a draft changes. Nothing `before` is one it writes, and nothing `after` one it takes out. What there are no words for is said to have changed: see `sidesOf`. */
export const AmendedText = z.object({ title: z.string(), before: z.string().nullable(), after: z.string().nullable() })
export type AmendedText = z.infer<typeof AmendedText>

/** One file of it, in words. */
export const amendedText = (before: Handbook, after: Handbook, { path, change }: { path: string; change: ChangeKind }): AmendedText => {
  const title = titleOfFile(path, [after, before])
  const sides = sidesOf(before, after, path)
  const [was, is] = untitled(title, [change === 'added' ? null : sides.before, change === 'removed' ? null : sides.after])
  return { title, before: was, after: is }
}

export interface Amending {
  texts: AmendedText[]
  /**
   * Another for any other change, and the same for as long as it is that one,
   * whatever else is adopted meanwhile. It is made from the data that differs
   * and not only from its words, since something can be decided by what is read
   * the same; and from the day it takes effect, where it says one.
   */
  version: string
}

/** `on` is the day it takes effect, where that is not as soon as it is adopted. */
export const amendingBetween = (before: Handbook, after: Handbook, on?: string | null): Amending => {
  const changes = changesBetween(before, after)
  const texts = changes.map((one) => amendedText(before, after, one))
  const data = changes.map(({ path }) => [path, differencesIn(before, after, path).map(({ at, was, is }) => [at, was ?? null, is ?? null])])
  return { texts, version: createHash('sha256').update(canonical(on ? [texts, data, on] : [texts, data])).digest('base64url') }
}
