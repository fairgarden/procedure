import { addChapter, addPolicy } from '../forms/outline.ts'
import type { Deciding } from './bodies.ts'
import type { Chapter, Handbook, Id } from './model.ts'
import { isFixed } from './repository.ts'

/**
 * A motion that says what is to be gone by from now on, written as a policy:
 * its words as they were adopted, to begin with, in the chapter it belongs in.
 * Whoever writes it makes a rule of them from there.
 */

/** A chapter of its own, where none there is will do. */
export const NEW_CHAPTER = 'new'

/** Whether whoever decided it looks after the chapter, or adopts it. */
const isTheirs = ({ adoptedBy, owner }: Chapter, body: Deciding): boolean => (body === 'membership' || body === 'board' ? adoptedBy === body : body === `committee:${owner}`)

/** Where it can go, those of whoever decided it first. A document is as it was adopted, and has nothing put in it. */
export const chaptersFor = (handbook: Handbook, body: Deciding): Chapter[] => {
  const open = handbook.pnp.chapters.filter((chapter) => !chapter.standard && !chapter.parts && !isFixed(handbook, { kind: 'chapters', id: chapter.id }))
  return [...open.filter((chapter) => isTheirs(chapter, body)), ...open.filter((chapter) => !isTheirs(chapter, body))]
}

/** The policy's id; undefined where there is no such chapter to put it in. */
export const writeMotion = (handbook: Handbook, { title, text, body, chapter }: { title: string; text: string; body: Deciding; chapter: string }): Id | undefined => {
  const there = chapter === NEW_CHAPTER ? undefined : chaptersFor(handbook, body).find(({ id }) => id === chapter)
  if (chapter !== NEW_CHAPTER && !there) return undefined
  const into = there ?? addChapter(handbook, title)
  if (!there) {
    // Whose it is: the members adopt what they decided, the board what it did, and a committee looks after its own.
    if (body === 'membership' || body === 'board') into.adoptedBy = body
    else if (body.startsWith('committee:')) into.owner = body.slice('committee:'.length)
  }
  const policy = addPolicy(handbook, { title, kind: 'statement', where: { place: 'pnp', chapter: into.id } })
  handbook.policies[policy.id] = { ...policy, kind: 'statement', text } as typeof policy
  return policy.id
}
