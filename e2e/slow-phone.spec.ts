import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { early, signInOn } from './sign-in.ts'

/**
 * What somebody types, picks, and presses before the page's scripts are there,
 * as on a slow phone: none of it is lost once they come. It writes a draft of
 * its own, on what is in force by then, and a first one where nothing is, as it
 * does when run alone.
 */
test.describe.configure({ mode: 'serial' })

const ANA = 'ana-1@example.com'
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true }

const thrown: string[] = []
test.afterEach(() => {
  expect(thrown.splice(0)).toEqual([])
})
const signIn = async (browser: Browser): Promise<Page> => {
  const page = await (await browser.newContext(PHONE)).newPage()
  page.on('pageerror', (error) => thrown.push(`${new URL(page.url()).pathname}: ${error.message}`))
  return signInOn(page, ANA)
}
const button = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true }).last()
/** What is chosen by the words beside it, as a finger does: what draws it may not be there yet. */
const tick = (within: Page | Locator, words: string) => within.getByText(words, { exact: true }).click()
/** The cursor over some of the letters in a box, and what it is over. */
const select = (box: Locator, from: number, to: number) => box.evaluate((node: HTMLTextAreaElement, at) => (node.focus(), node.setSelectionRange(...at)), [from, to] as [number, number])
const selected = (box: Locator) => box.evaluate((node: HTMLTextAreaElement) => [node.selectionStart, node.selectionEnd])

/** The draft all of it is in. */
let draft = ''

test('keeps what a draft is begun with', async ({ browser }) => {
  const ana = await signIn(browser)
  // Once something is in force there is no first draft to start, and that page sends on to all of them.
  await ana.goto('/drafts/start')
  if (new URL(ana.url()).pathname === '/drafts/start') {
    const letGo = await early(ana, '/drafts/start')
    const [name, purpose] = [ana.getByLabel('What is your group called?'), ana.getByLabel('What is it for, in a sentence or two?')]
    await name.fill('Maple Street Garden')
    await purpose.fill('To look after a shared garden.\nAnd to eat what it gives.')
    await tick(ana, 'Anyone who asks is a member')
    await letGo()
    await expect(name).toHaveValue('Maple Street Garden')
    await expect(purpose).toHaveValue('To look after a shared garden.\nAnd to eat what it gives.')
    await expect(ana.getByRole('radio', { name: 'Anyone who asks is a member' })).toBeChecked()
    await button(ana, 'Write Our First Draft').click()
    await expect(ana.getByRole('heading', { name: 'Our first bylaws', level: 1 })).toBeVisible()
  } else {
    const letGo = await early(ana, '/drafts')
    const about = ana.getByLabel('What is it about?')
    await about.fill('What we say of ourselves')
    await letGo()
    await expect(about).toHaveValue('What we say of ourselves')
    await button(ana, 'Start It').click()
    await expect(ana.getByRole('heading', { name: 'What we say of ourselves', level: 1 })).toBeVisible()
  }
  await expect(ana).toHaveURL(/\/drafts\/[0-9a-f]+$/)
  draft = new URL(ana.url()).pathname
})

test('keeps the longest answers of the checklist, with the cursor in the one somebody is in', async ({ browser }) => {
  const ana = await signIn(browser)
  const letGo = await early(ana, `${draft}/starters/what-applicants-are-asked`)
  const [first, help, agree] = ['What do they read first?', 'What can they say they would like to help with?', 'What do they have to agree to?'].map((label) => ana.getByLabel(label))
  const about = ana.getByRole('group', { name: 'What do you want to know about them?' })
  const community = about.getByRole('checkbox', { name: 'What “community” means to them' })
  const was = await about.locator('input[value="community"]').isChecked()
  await first.fill('Welcome to the garden.\n\nSam reads what you write on Sunday, and answers you.')
  await tick(about, 'What “community” means to them')
  await agree.fill('I have read the bylaws\nI water what I plant')
  await help.fill('The seed swap\nThe tool shed\nCompost')
  await select(help, 4, 13)
  await letGo()

  await expect(first).toHaveValue('Welcome to the garden.\n\nSam reads what you write on Sunday, and answers you.')
  await expect(help).toHaveValue('The seed swap\nThe tool shed\nCompost')
  await expect(agree).toHaveValue('I have read the bylaws\nI water what I plant')
  await expect(community).toBeChecked({ checked: !was })
  await expect(help).toBeFocused()
  expect(await selected(help)).toEqual([4, 13])
  // Somebody goes on from there.
  await ana.keyboard.type('potluck')
  await expect(help).toHaveValue('The potluck\nThe tool shed\nCompost')
  await button(ana, 'Write It From These Answers').click()
  await expect(ana.getByRole('heading', { name: 'Written down' })).toBeVisible()
  await ana.goto(`${draft}/policies/membership-application`)
  for (const words of ['Welcome to the garden.', 'I water what I plant', 'The potluck']) await expect(ana.getByRole('main').getByText(words).or(ana.locator('textarea', { hasText: words })).first(), words).toBeAttached()
})

test('brings up what an answer brings that was given before that, and is sent again once it was refused', async ({ browser }) => {
  const ana = await signIn(browser)
  const letGo = await early(ana, `${draft}/checklist/collecting-the-dues`)
  const ways = ana.getByRole('group', { name: 'How can members pay?' })
  const way = (name: string) => ways.getByRole('checkbox', { name, exact: true })
  const [year, month, from] = [ana.getByLabel('What does each member pay for a year?'), ana.getByLabel('Once a year: in which month?'), ana.getByRole('combobox', { name: 'From which month are the parts of the season paid?' })]
  // Whoever has that way already unticks it, and what it brought is gone again.
  const had = await ways.locator('input[value="season"]').isChecked()
  await month.fill('October')
  await tick(ways, 'In equal parts, over the season')
  await year.fill('sixty')
  await letGo()
  await expect(way('Once a year')).toBeChecked()
  await expect(way('In equal parts, over the season')).toBeChecked({ checked: !had })
  await expect(month).toHaveValue('October')
  await expect(year).toHaveValue('sixty')
  await expect(from).toHaveCount(had ? 0 : 1)
  if (had) await tick(ways, 'In equal parts, over the season')
  await expect(from).toContainText('April')

  // What it says of a number is of the one that is there, and it is asked each time, with all of it as it was.
  const refused = ana.getByRole('alert').filter({ hasText: 'What does each member pay for a year?' })
  const send = async () => {
    const [response] = await Promise.all([ana.waitForResponse((response) => response.request().method() === 'POST'), button(ana, 'Write It From These Answers').click()])
    expect(response.ok()).toBe(true)
    await expect(ana.locator('form[aria-busy=true]')).toHaveCount(0)
  }
  for (let time = 0; time < 2; time++) {
    await send()
    await expect(refused.first()).toBeVisible()
    await expect(year).toHaveValue('sixty')
    await expect(way('In equal parts, over the season')).toBeChecked()
  }
  await year.fill('60')
  await send()
  await expect(refused).toHaveCount(0)
  await expect(ana.getByText(/Dues are paid every year in October, all at once.* every month from April to /).first()).toBeAttached()
})

/** What those answers wrote, which this draft has whatever is in force. */
const PAID = 'policies/how-the-dues-are-paid'

test('keeps what is written in a draft', async ({ browser }) => {
  const ana = await signIn(browser)
  // With its words in view, as for somebody who has begun to write it.
  const letGo = await early(ana, `${draft}/${PAID}?from=bylaws`)
  const [words, purpose] = [ana.getByLabel('The policy, in your words'), ana.locator('textarea[name="purpose"]')]
  const said = `${await words.inputValue()}\n\nWhoever cannot pay it says so.\n\nSam is at the gate on Sunday.`
  await purpose.fill('So that a neighbor knows\nwhat is due.')
  await words.fill(said)
  await select(words, said.length - 7, said.length - 1)
  await letGo()
  await expect(words).toHaveValue(said)
  await expect(purpose).toHaveValue('So that a neighbor knows\nwhat is due.')
  await expect(words).toBeFocused()
  expect(await selected(words)).toEqual([said.length - 7, said.length - 1])
  await ana.keyboard.type('Saturday')
  await button(ana, 'Save').click()
  await expect(ana.getByText('Saved', { exact: true }).first()).toBeVisible()
  await ana.reload()
  await expect(words).toHaveValue(said.replace('Sunday.', 'Saturday.'))
  await expect(purpose).toHaveValue('So that a neighbor knows\nwhat is due.')
})

test('keeps what is written in the bylaws themselves', async ({ browser }) => {
  const ana = await signIn(browser)
  const letGo = await early(ana, `${draft}/bylaws`)
  // The first section there is to change: one can be a parent's, and not theirs.
  const [title, text] = [ana.locator('input[name*=".sections."][name$=".title"]').first(), ana.locator('textarea[name*=".sections."][name$=".text"]').first()]
  await title.fill('What we are for')
  await text.fill('We look after a garden.\nIt is for everybody.')
  await letGo()
  await expect(title).toHaveValue('What we are for')
  await expect(text).toHaveValue('We look after a garden.\nIt is for everybody.')
  await button(ana, 'Save').click()
  await expect(ana.getByText('Saved', { exact: true }).first()).toBeVisible()
  await ana.reload()
  await expect(title).toHaveValue('What we are for')
  await expect(text).toHaveValue('We look after a garden.\nIt is for everybody.')
})

test('keeps a comment that is begun before that, and posts it again once it did not get through', async ({ browser }) => {
  const ana = await signIn(browser)
  const at = `${draft}/changes/${PAID}/1`
  const letGo = await early(ana, at)
  const [box, reach] = [ana.getByLabel('Your comment'), ana.getByRole('radiogroup', { name: 'It is about' })]
  const through = reach.getByRole('radio', { name: /^This one, through/ }).first()
  await reach.getByText(/^This one, through/).first().click()
  await box.fill('Is this all of it?\nThe tool shed is ours too.')
  await select(box, 8, 11)
  await letGo()
  await expect(box).toHaveValue('Is this all of it?\nThe tool shed is ours too.')
  await expect(through).toBeChecked()
  await expect(box).toBeFocused()
  expect(await selected(box)).toEqual([8, 11])

  // The first time nothing comes back: it says so, with somebody in the box and all of it as it was.
  let lost = 0
  await ana.route(`**${at}`, async (route) => {
    if (route.request().method() !== 'POST' || lost > 0) return route.continue()
    lost++
    await route.abort()
  })
  await button(ana, 'Post Comment').click()
  await expect(ana.getByText('There was no answer, so it may not have got through.', { exact: false }).first()).toBeVisible()
  expect(lost).toBe(1)
  await expect(box).toHaveValue('Is this all of it?\nThe tool shed is ours too.')
  await expect(box).toBeFocused()
  await expect(through).toBeChecked()
  await button(ana, 'Post Comment').click()
  await expect(ana).toHaveURL(new RegExp(`${draft}#comment-`))
  const theirs = ana.locator(`[id="${new URL(ana.url()).hash.slice(1)}"]`)
  await expect(theirs).toContainText('The tool shed is ours too.')
})
