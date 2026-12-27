import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { fieldsOf, optional, text } from '@fairgarden/procedure/lib/forms/fields'
import type { Policy } from '@fairgarden/procedure/lib/handbook/model'
import { readAnswers, type Question } from '@fairgarden/procedure/lib/handbook/questions'
import { Prose } from '@fairgarden/procedure/lib/ui/PolicyText'
import { useDatabase } from './helpers/database'
import { justNow } from './helpers/signing-in'

/** What somebody typed in a box, as a browser sends it: with two characters at the end of each line. */
const SENT = 'Two things:\r\n- the first thing\r\n- the second thing\r\n\r\nThat is all.'
const TYPED = 'Two things:\n- the first thing\n- the second thing\n\nThat is all.'

describe('the ends of the lines that somebody types', () => {
  it('are kept as one character each, by every form', () => {
    const form = new FormData()
    form.set('body', SENT)
    expect(text(fieldsOf(form).body)).toBe(TYPED)
    expect(optional(fieldsOf(form).body)).toBe(TYPED)
    const question = { id: 'what', kind: 'text', ask: 'What?', value: '', lines: 4 } as unknown as Question
    expect(readAnswers([question], () => SENT).text('what')).toBe(TYPED)
  })

  it('leave a list as long as it was typed, of what was kept before they were too', () => {
    const drawn = renderToStaticMarkup(createElement(Prose, null, SENT))
    expect(drawn).toBe(renderToStaticMarkup(createElement(Prose, null, TYPED)))
    for (const words of ['Two things:', 'the first thing', 'the second thing', 'That is all.']) expect(drawn).toContain(words)
    expect(drawn.match(/<li>/g)).toHaveLength(2)
  })
})

describe('a rule that was kept with the ends of lines a browser sends', () => {
  useDatabase()
  const TENANT = 'maple.example'
  let drafts: typeof import('@fairgarden/procedure/lib/drafts')
  const rule = (words: string, title = 'Keys'): Policy => ({ id: 'keys', title, topic: 'spaces', kind: 'statement', text: words, examples: [] }) as unknown as Policy
  beforeAll(async () => {
    drafts = await import('@fairgarden/procedure/lib/drafts')
    const people = await import('@fairgarden/procedure/lib/people')
    await people.rememberSignIn(TENANT, { sub: 'ana', email: 'ana@example.com', ...justNow(), name: 'ana', member: true, roles: ['officers'] })
  })

  it('is as it was when it is saved again as it is, and changed when a word of it is', async () => {
    const { id } = await drafts.createDraft(TENANT, 'ana', { title: 'Keys' })
    const write = (words: string, title?: string) => drafts.editDraft(TENANT, id, 'ana', (handbook) => void (handbook.policies.keys = rule(words, title)))
    const now = async () => (await drafts.findDraft(TENANT, id))!.working!['policies/keys.json']
    await write(SENT)
    const before = await now()
    await write(TYPED)
    expect(await now()).toBe(before)
    await write(TYPED, 'The keys')
    expect(await now()).not.toBe(before)
  })
})
