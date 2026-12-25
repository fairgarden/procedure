'use client'

import { unstable_isUnrecognizedActionError, unstable_rethrow } from 'next/navigation'
import type { EditorAction } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/actions'

/**
 * An action whose form never got to the server, or its answer never back, has
 * an answer here instead: thrown, it would take the page with it, and every
 * word on it.
 *
 * Only once the page's JavaScript is there, which `useScripted` says: until
 * then the browser posts the form by itself, and that takes the action as the
 * server sent it.
 */
export const orUnsent =
  <State>(action: (state: State, form: FormData) => Promise<State>, unsent: (state: State, error: unknown) => State) =>
  async (state: State, form: FormData): Promise<State> => {
    try {
      return await action(state, form)
    } catch (error) {
      // It was taken, and they are on their way to another page; or there is no such page.
      unstable_rethrow(error)
      return unsent(state, error)
    }
  }

/** The same of a form that says what is wrong in it: see `EditorForm`. A page that was open as the site was updated asks for what the site does not have any more: trying again never helps, and loading it again does. */
export const orNotSent = (action: EditorAction): EditorAction => orUnsent(action, ({ found }, error) => ({ error: unstable_isUnrecognizedActionError(error) ? 'outdated' : 'not_sent', at: Date.now(), found }))
