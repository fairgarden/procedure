import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { signInOn } from './sign-in.ts'

/**
 * Who books the place for a meeting, and the day a committee meets on. It
 * writes a draft of its own, on what is in force by then, and a first one
 * where nothing is, as it does when run alone.
 */
test.describe.configure({ mode: 'serial' })

const ANA = 'ana-1@example.com'

const thrown: string[] = []
test.afterEach(() => {
  expect(thrown.splice(0)).toEqual([])
})
const signIn = async (browser: Browser, email: string, scripts = true): Promise<Page> => {
  const page = await (await browser.newContext({ javaScriptEnabled: scripts })).newPage()
  page.on('pageerror', (error) => thrown.push(`${new URL(page.url()).pathname}: ${error.message}`))
  return signInOn(page, email)
}
const settled = async (page: Page) => {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))).catch(() => {})
  await expect(page.locator('form[aria-busy=true]')).toHaveCount(0)
}
const press = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).first().click()
  await settled(page)
}
const unfold = async (within: Page | Locator, name: string | RegExp) => {
  const trigger = within.getByRole('button', { name }).first()
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
}
const pick = async (page: Page, within: Locator, label: string, option: string) => {
  await within.getByRole('combobox', { name: label }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
  // A list that is still closing has the same options as the next one.
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await settled(page)
}
const rowOf = (page: Page) => page.locator('[data-row="composting-committee"]')
const answered = async (page: Page, item: string) => {
  await page.goto(`/drafts/${draft}/checklist/${item}`)
  const change = page.getByRole('button', { name: 'Change your answers' })
  const write = page.getByRole('button', { name: 'Write It From These Answers', exact: true })
  await expect(change.or(write).first()).toBeVisible()
  if (await change.count()) await unfold(page, 'Change your answers')
}

/** The draft all of it is in. */
let draft = ''

test('who books the place is asked with how a meeting is held, and is where a meeting begins', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  // Once something is in force there is no first draft to start, and that page sends on to all of them.
  await ana.goto('/drafts/start')
  if (new URL(ana.url()).pathname === '/drafts/start') {
    await ana.getByLabel('What is your group called?').fill('Maple Street Garden')
    await ana.getByLabel('What is it for, in a sentence or two?').fill('To look after a shared garden')
    await ana.getByRole('radio', { name: 'Anyone who asks is a member' }).click()
    await press(ana, 'Write Our First Draft')
    await expect(ana.getByRole('heading', { name: 'Our first bylaws', level: 1 })).toBeVisible()
  } else {
    await ana.goto('/drafts')
    await ana.getByLabel('What is it about?').fill('Where and when we meet')
    await ana.keyboard.press('Tab')
    await ana.getByRole('button', { name: 'Start It', exact: true }).click()
    await expect(ana).toHaveURL(/\/drafts\/[0-9a-f]+/)
  }
  draft = new URL(ana.url()).pathname.split('/')[2]

  await answered(ana, 'holding-a-meeting')
  const booker = ana.getByRole('combobox', { name: 'Who books the place for a meeting?' })
  await expect(booker).not.toHaveValue('')
  await booker.fill('the secretary')
  await ana.keyboard.press('Tab')
  await press(ana, 'Write It From These Answers')
  // Said of a committee's own meetings as well, and shown where it was answered.
  const booked = ana.getByRole('heading', { name: 'Who books the place for a meeting', exact: true })
  await expect(booked).toBeVisible()
  await expect(ana.getByText('the head of the committee, if a committee is meeting')).toBeVisible()
  await expect(ana.getByText('the secretary, in any other case')).toBeVisible()
  await expect(ana.getByText(/^In the apps/).first()).toBeVisible()

  // And one person for every meeting, where they would rather.
  await answered(ana, 'holding-a-meeting')
  await expect(booker).toHaveValue('the secretary')
  await unfold(ana, /more choices/)
  await ana.getByRole('radio', { name: 'The same person' }).click()
  await press(ana, 'Write It From These Answers')
  await expect(ana.getByText('Before the notice of a meeting goes out, the place for it is booked by the secretary.')).toBeVisible()
  await ana.getByRole('link', { name: 'Holding the members’ meeting' }).click()
  await expect(ana.locator('input[value="The secretary"]').first()).toBeAttached()
})

test('a committee has a day that is clear of the members’, and says so where it is not', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto(`/drafts/${draft}/structure`)
  await ana.getByLabel('New committee').fill('Composting Committee')
  await press(ana, 'Add a Committee')
  const row = rowOf(ana)
  await unfold(row, 'More about it')
  // None to begin with, and nothing asked about one.
  const often = row.getByRole('combobox', { name: 'When does it meet?' })
  await expect(often).toHaveText(/No regular day/)
  await expect(row.getByRole('combobox', { name: 'On which day of the week?' })).toHaveCount(0)

  // It starts from a day when nobody has to be somewhere else, and has no week where it meets in each.
  await pick(ana, row, 'When does it meet?', 'Every week')
  await expect(row.getByRole('combobox', { name: 'On which day of the week?' })).toBeVisible()
  await expect(row.getByRole('combobox', { name: 'In which week of the month?' })).toHaveCount(0)
  await pick(ana, row, 'When does it meet?', 'Every month')
  await expect(row.getByRole('combobox', { name: 'In which week of the month?' })).toBeVisible()
  await expect(row.getByText(/whoever is on the committee cannot be at both/)).toHaveCount(0)

  // On the members' own day, whichever that is by now, it is pointed out, here and where theirs is asked.
  await ana.goto(`/drafts/${draft}/checklist/meetings`)
  const theirs = ana.getByText(/ meet on the \w+ \w+ of /).first()
  await expect(theirs).toBeVisible()
  const [, week, day] = / meet on the (\w+) (\w+) of /.exec(await theirs.innerText())!
  await ana.goto(`/drafts/${draft}/structure`)
  await unfold(ana, /^Composting Committee(?! Head)/)
  await pick(ana, row, 'In which week of the month?', `The ${week}`)
  await pick(ana, row, 'On which day of the week?', day)
  await press(ana, 'Save')
  await expect(row.getByText(/whoever is on the committee cannot be at both/)).toBeVisible()
  await ana.goto(`/drafts/${draft}/checklist/meetings`)
  await expect(ana.getByText(/Composting Committee/).first()).toBeVisible()

  await ana.goto(`/drafts/${draft}/structure`)
  await unfold(ana, /^Composting Committee(?! Head)/)
  await pick(ana, row, 'When does it meet?', 'Twice a month')
  await pick(ana, row, 'In which week of the month?', 'The second and the fourth')
  await pick(ana, row, 'On which day of the week?', day === 'Sunday' ? 'Saturday' : 'Sunday')
  await pick(ana, row, 'How long is it planned for?', 'As long as it takes')
  await row.getByLabel('At what time does it start?').fill('10:00')
  await press(ana, 'Save')
  await expect(row.getByText(/whoever is on the committee cannot be at both/)).toHaveCount(0)
  await expect(row.getByRole('combobox', { name: 'How long is it planned for?' })).toHaveText(/As long as it takes/)
})

test('without JavaScript a committee’s day is picked from the browser’s own lists, and is kept', async ({ browser }) => {
  const ana = await signIn(browser, ANA, false)
  await ana.goto(`/drafts/${draft}/structure`)
  const row = rowOf(ana)
  const list = (name: string) => row.getByRole('combobox', { name, exact: true })
  const starts = row.getByLabel('At what time does it start?')
  const save = () => ana.getByRole('button', { name: 'Save', exact: true }).last().click()
  await expect(list('When does it meet?')).toHaveValue('twice-a-month')
  await expect(list('In which week of the month?')).toHaveValue('second-and-fourth')
  await expect(starts).toHaveValue('10:00')
  await list('On which day of the week?').selectOption('Wednesday')
  await list('In which week of the month?').selectOption('The first and the third')
  await list('How long is it planned for?').selectOption('Two hours')
  await starts.fill('11:15')
  await save()
  await expect(starts).toHaveValue('11:15')
  await expect(list('On which day of the week?')).toHaveValue('wednesday')
  await expect(list('In which week of the month?')).toHaveValue('first-and-third')
  await expect(list('How long is it planned for?')).toHaveValue('120')
  // What it decides about the other fields comes with the page that has it.
  await list('When does it meet?').selectOption('Every week')
  await save()
  await expect(list('When does it meet?')).toHaveValue('weekly')
  await expect(list('In which week of the month?')).toHaveCount(0)
  await expect(list('On which day of the week?')).toHaveValue('wednesday')
})
