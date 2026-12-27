import { readdirSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type APIRequestContext, type Browser, type BrowserContextOptions, type Page } from '@playwright/test'
import pg from 'pg'
import { letIn, MOCK_ID, signInOn } from './sign-in.ts'

/**
 * What ends a session before its time, and what somebody is called once they
 * are called something else, on the pages people have open; and that nobody is
 * told a word of a draft who is not signed in to read it.
 */

/** What a page threw while anybody was on it. */
const thrown: string[] = []
test.afterEach(() => {
  expect(thrown.splice(0)).toEqual([])
})
const signIn = async (browser: Browser, email: string, heading?: string): Promise<Page> => {
  const page = await (await browser.newContext()).newPage()
  page.on('pageerror', (error) => thrown.push(`${new URL(page.url()).pathname}: ${error.message}`))
  return signInOn(page, email, heading)
}
/** Somebody who took this service's cookies out of that browser, and has them in another. */
const copyOf = async (browser: Browser, page: Page, options: BrowserContextOptions = {}) => {
  const { cookies } = await page.context().storageState()
  return (await browser.newContext({ ...options, storageState: { cookies: cookies.filter(({ name }) => name.startsWith('fg_procedure')), origins: [] } })).newPage()
}
/** The id service, saying what happened to somebody. */
const tell = async (request: APIRequestContext, event: { sub: string; kind: string; claims?: Record<string, string | null> }) => {
  const response = await request.post(`${MOCK_ID}/test/event`, { data: event })
  expect(await response.text()).toBe('said')
}
const reads = async (page: Page) => (await page.request.get('/api/v1alpha1/policies')).status() === 200
const account = (page: Page) => page.getByRole('button', { name: 'Account' })
const SIGNED_OUT = 'You have been signed out, and this is not saved yet. Sign in again in another tab, then come back and press the button again.'
/** To where a draft is started, with what it is about typed in. */
const typeTitle = async (page: Page, title: string) => {
  await page.goto('/drafts')
  await page.getByLabel('What is it about?').fill(title)
  await page.keyboard.press('Tab')
}
const startIt = (page: Page) => page.getByRole('button', { name: 'Start It', exact: true }).click()
/** Start a draft, and say where it is. */
const begin = async (page: Page, title: string): Promise<string> => {
  await typeTitle(page, title)
  await startIt(page)
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  return new URL(page.url()).pathname
}
const isGuest = async (page: Page) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Sign In' })).toBeVisible()
  await expect(account(page)).toHaveCount(0)
}

test('signing out ends every copy of the session, on a page that is open and for a file as well', async ({ browser }) => {
  const kim = await signIn(browser, 'kim-out@example.com')
  const [copy, another] = [await copyOf(browser, kim), await copyOf(browser, kim)]
  await typeTitle(copy, 'A better tool shed')

  await account(kim).click()
  await kim.getByRole('button', { name: 'Sign Out' }).click()
  await expect(kim).toHaveURL(new RegExp(`^${MOCK_ID}/`))

  expect(await reads(another)).toBe(false)
  expect((await another.request.get('/ask/prompt')).status()).toBe(401)
  await another.goto('/drafts')
  await expect(another).toHaveURL(new RegExp(`^${MOCK_ID}/`))
  await isGuest(another)

  // What was typed is still there; and they are told how to save it, which that does.
  await startIt(copy)
  await expect(copy.getByRole('main').getByText(SIGNED_OUT)).toBeVisible()
  await expect(copy.getByLabel('What is it about?')).toHaveValue('A better tool shed')
  const [tab] = await Promise.all([copy.context().waitForEvent('page'), copy.getByRole('main').getByRole('link', { name: 'Open another tab to sign in' }).click()])
  await letIn(tab, 'kim-out@example.com')
  await startIt(copy)
  await expect(copy.getByRole('heading', { name: 'A better tool shed', level: 1 })).toBeVisible()
})

test('the id service ends one sign-in, and then all of them; and they sign in again', async ({ browser, request }) => {
  const sub = 'lou-in@example.com'
  const first = await signIn(browser, sub)
  const second = await signIn(browser, sub)
  await tell(request, { sub, kind: 'sign-in-ended' })
  await isGuest(second)
  await first.reload()
  await expect(first.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible()

  await tell(request, { sub, kind: 'sessions-ended' })
  const ended = Math.ceil(Date.now() / 1000) * 1000
  await isGuest(first)
  // An ID token says no more than the second it is from: one from the same as that is over with the rest.
  await expect.poll(() => Date.now()).toBeGreaterThan(ended)
  const again = await signIn(browser, sub)
  expect(await reads(again)).toBe(true)
  expect(await reads(first)).toBe(false)
})

test('a name that changes is changed everywhere, and stays where they share it no more', async ({ browser, request }) => {
  const sub = 'ada-names@example.com'
  const ada = await signIn(browser, sub)
  await begin(ada, 'Who waters the trees')
  const kim = await signIn(browser, 'kim-names@example.com')
  const advisors = kim.locator('section').filter({ has: kim.getByRole('heading', { name: 'Advisors', exact: true }) })
  await kim.goto('/structure')
  await expect(advisors).toContainText('Ada')

  await tell(request, { sub, kind: 'claims-changed', claims: { name: 'Adeline Birch' } })
  await kim.reload()
  await expect(advisors).toContainText('Adeline Birch')
  await kim.goto(ada.url())
  await expect(kim.getByRole('main')).toContainText('Adeline Birch')
  await ada.reload()
  await account(ada).click()
  await expect(ada.getByText('Adeline Birch').first()).toBeVisible()

  await tell(request, { sub, kind: 'claims-changed', claims: { name: null } })
  await kim.goto('/structure')
  await expect(advisors).toContainText('Adeline Birch')
})

test('somebody is taken for nobody where it cannot be looked up whether their session is over, and told that something is wrong', async ({ browser }) => {
  const kim = await signIn(browser, 'kim-wrong@example.com')
  const plain = await copyOf(browser, kim, { javaScriptEnabled: false })
  const [open, moving] = [await copyOf(browser, kim), await copyOf(browser, kim)]
  const draft = await begin(kim, 'Where the hose goes')
  await typeTitle(open, 'A shed')
  await moving.goto('/')
  const wrong = (page: Page) => page.getByRole('heading', { name: 'Something is wrong here' })
  const database = new pg.Client('postgres://postgres:postgres@127.0.0.1:30430/postgres?sslmode=disable')
  await database.connect()
  try {
    await database.query('alter table procedure_revocations rename to procedure_revocations_away')
    for (const page of [kim, plain]) {
      for (const path of ['/', '/drafts', draft]) {
        await page.goto(path)
        await expect(wrong(page)).toBeVisible()
        // Nor in the tab, over that.
        expect(await page.title()).not.toContain('Where the hose goes')
        await expect(page.getByRole('link', { name: 'Sign In' })).toHaveCount(0)
        await expect(page).toHaveURL(new RegExp(`:3140${path}$`))
      }
    }
    const asked = await kim.request.get('/api/v1alpha1/policies')
    expect([asked.status(), (await asked.json()).kind]).toEqual([503, 'Status'])
    // On the way from one page to another: the same words, once, in the frame that is there.
    for (const [name, path] of [['Policies and procedures', '/procedures'], ['Drafts', '/drafts']]) {
      await moving.getByRole('navigation', { name: 'Procedures' }).getByRole('link', { name, exact: true }).click()
      await expect(moving).toHaveURL(new RegExp(`:3140${path}$`))
      await expect(wrong(moving)).toHaveCount(1)
      await expect(account(moving)).toBeVisible()
    }
    await startIt(open)
    await expect(open.getByText('There was no answer, so it may not have got through.', { exact: false })).toBeVisible()
    await expect(open.getByLabel('What is it about?')).toHaveValue('A shed')
  } finally {
    await database.query('alter table procedure_revocations_away rename to procedure_revocations')
    await database.end()
  }
  for (const [page, heading] of [[moving, 'Drafts'], [plain, 'Where the hose goes']] as const) {
    await page.getByRole('link', { name: 'Load Again' }).click()
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
  }
})

/** What stands for each part of an address that varies: in the draft of the test below, where there is such a thing in one. */
const STANDS_FOR: Record<string, string> = {
  starter: 'tools',
  policy: 'borrowing-a-tool',
  procedure: 'lending-a-tool',
  line: 'procedures/lending-a-tool/2',
  chapter: 'tools',
  program: 'tools',
  item: 'good-standing',
  document: 'all',
  version: '1',
  app: 'members',
  name: 'current',
  parent: 'land-trust',
  party: 'land-trust',
  key: 'a-key',
  signing: '1',
  side: 'front',
  rest: 'nothing-here',
}
/** Every address of this app, by its routes: one that is new is among them, and says so here where nothing stands for a part of it. Each has `?draft=` too, which some print by. */
const addressesWith = (draft: string): string[] => {
  const routes = readdirSync(path.resolve(import.meta.dirname, '../app'), { recursive: true, encoding: 'utf8' }).filter((file) => /^(page\.tsx|route\.ts)$/.test(path.basename(file)))
  const partOf = (route: string) => (part: string) => {
    const name = /^\[+(?:\.{3})?([^\]]+)\]+$/.exec(part)?.[1]
    if (['tenant', 'locale', 'prefs', 'flags'].includes(name!) || /^[@(]/.test(part)) return []
    const stands = name === 'draft' ? draft : name ? STANDS_FOR[name] : part
    expect(stands, `Something has to stand for ${part} of app/${route}`).toBeDefined()
    return [stands]
  }
  return [...new Set(routes.map((route) => `/${path.dirname(route).split('/').flatMap(partOf(route)).join('/')}?draft=${draft}`))]
}

test('nobody is told a word of a draft who is not signed in to read it', async ({ browser, playwright, baseURL }) => {
  test.setTimeout(150_000)
  const kim = await signIn(browser, 'kim-reads@example.com')
  const at = await begin(kim, 'Quinces by moonlight')
  await kim.goto(`${at}/settings`)
  await kim.getByLabel('Why?').fill('Frost took the last of them')
  await kim.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(kim.getByRole('region', { name: 'Notifications' })).toContainText('Saved')
  await kim.goto(`${at}/starters/tools`)
  const holder = kim.getByLabel('Who lends them out?')
  if (await holder.isHidden()) await kim.getByRole('button', { name: /^\d+ more choices?/ }).click()
  await holder.fill('whoever has the brass key')
  await kim.keyboard.press('Tab')
  await kim.getByRole('button', { name: 'Write It From These Answers', exact: true }).click()
  await expect(kim.getByRole('heading', { name: 'Written down' })).toBeVisible()
  await kim.goto(`${at}/changes/${STANDS_FOR.line}`)
  await kim.getByLabel('Your comment').fill('Ask the beekeeper first')
  await kim.getByRole('button', { name: 'Post Comment' }).click()
  await expect(kim.getByText('Ask the beekeeper first').first()).toBeVisible()
  const words = ['Quinces by moonlight', 'Frost took the last of them', 'has the brass key', 'Ask the beekeeper first']

  // Whose session is over is nobody: here since they signed out in another browser.
  const over = await copyOf(browser, kim)
  await over.goto(`${at}/changes/${STANDS_FOR.line}`)
  await over.getByLabel('Your comment').fill('And the bees')
  await (await copyOf(browser, kim)).request.post('/auth/logout', { maxRedirects: 0 })
  const guest = await signIn(browser, 'guest-reads@example.com', 'This is for members')
  const nobody = await playwright.request.newContext({ baseURL })
  const reader = await signIn(browser, 'kim-reads@example.com')

  const said = async (request: APIRequestContext, address: string) => {
    const answer = await request.get(address, { maxRedirects: 0 })
    const whole = `${JSON.stringify(answer.headers())}${await answer.text()}`
    return words.filter((word) => whole.includes(word))
  }
  const viewers = { reader: reader.request, nobody, guest: guest.request, over: over.request }
  const told: string[] = []
  for (const address of addressesWith(at.split('/').at(-1)!)) {
    await Promise.all(Object.entries(viewers).map(async ([who, request]) => told.push(...(await said(request, address)).map((word) => `${who}: “${word}” at ${address}`))))
  }
  expect(told.filter((line) => !line.startsWith('reader'))).toEqual([])
  // They are there to be found: or this says nothing.
  const own = `${at}?draft=${at.split('/').at(-1)}`
  expect(told.filter((line) => line.endsWith(` at ${own}`))).toEqual(words.map((word) => `reader: “${word}” at ${own}`))

  // What was typed there is still theirs, as in any other form.
  await over.getByRole('button', { name: 'Post Comment' }).click()
  await expect(over.getByText(SIGNED_OUT)).toBeVisible()
  await expect(over.getByRole('link', { name: 'Open another tab to sign in' })).toBeVisible()
  await expect(over.getByLabel('Your comment')).toHaveValue('And the bees')
})
