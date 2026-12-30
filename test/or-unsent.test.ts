import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === 'on to another page') throw error
  },
  unstable_isUnrecognizedActionError: (error: unknown) => error instanceof Error && error.message === 'no such action',
}))

const { orNotSent } = await import('../lib/ui/or-unsent.ts')

const pressed = (intent?: string): FormData => {
  const form = new FormData()
  form.set('body', 'Read on a train, all of it.')
  if (intent) form.set('intent', intent)
  return form
}

const failing = (message: string) => () => Promise.reject(new Error(message))

/** One answer is for every form on a draft's page: one that doesn't say which button it is about is said where nobody who pressed it looks. */
describe('a form that never got through', () => {
  it('is answered as the button that it was sent by', async () => {
    const answer = await orNotSent(failing('Failed to fetch'))({}, pressed('comment'))
    expect(answer).toMatchObject({ error: 'not_sent', asked: 'comment' })
    expect(answer.at).toBeGreaterThan(0)
    expect(await orNotSent(failing('Failed to fetch'))({}, pressed('counts:by-hand'))).toMatchObject({ error: 'not_sent', asked: 'counts:by-hand' })
  })

  it('and not as the one before it', async () => {
    expect(await orNotSent(failing('Failed to fetch'))({ error: 'incomplete', asked: 'vote', typed: { inFavor: '4' } }, pressed('comment'))).toEqual({ error: 'not_sent', asked: 'comment', at: expect.any(Number), found: undefined })
  })

  it('says of a page from before an update that it is one', async () => {
    expect(await orNotSent(failing('no such action'))({}, pressed('comment'))).toMatchObject({ error: 'outdated', asked: 'comment' })
  })

  it('leaves alone what was taken, and what the server answered', async () => {
    await expect(orNotSent(failing('on to another page'))({}, pressed('comment'))).rejects.toThrow('on to another page')
    expect(await orNotSent(async () => ({ error: 'incomplete', asked: 'vote', at: 3 }))({}, pressed('vote'))).toEqual({ error: 'incomplete', asked: 'vote', at: 3 })
  })
})
