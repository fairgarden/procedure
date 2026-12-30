import { expect, type Browser, type Locator, type Page } from '@playwright/test'
import { signInOn } from './sign-in.ts'

/** Answering questions as somebody does it in a browser, for the tests that write from them. */

export const ANA = 'ana-1@example.com'
export const WRITE = 'Write It From These Answers'

/** Whoever it is, on a page of a browser of their own. What went wrong on it by itself goes in `thrown`. */
export const signIn = async (browser: Browser, email: string, { scripts = true, thrown }: { scripts?: boolean; thrown: string[] }): Promise<Page> => {
  const page = await (await browser.newContext({ javaScriptEnabled: scripts })).newPage()
  page.on('pageerror', (error) => thrown.push(`${new URL(page.url()).pathname}: ${error.message}`))
  return signInOn(page, email)
}

export const settled = async (page: Page) => {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))).catch(() => {})
  await expect(page.locator('form[aria-busy=true]')).toHaveCount(0)
}
export const press = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).first().click()
  await settled(page)
}
export const unfold = async (within: Page | Locator, name: string | RegExp) => {
  const trigger = within.getByRole('button', { name }).first()
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
}
export const pick = async (page: Page, within: Page | Locator, label: string, option: string) => {
  await within.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
  // A list that is still closing has the same options as the next one.
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await settled(page)
}

/** A draft to write in, by its id: on what is in force by then, or the first one where nothing is, as when a file of tests is run alone. */
export const startDraft = async (page: Page, about: string): Promise<string> => {
  // Once something is in force there is no first draft to start, and that page sends on to all of them.
  await page.goto('/drafts/start')
  if (new URL(page.url()).pathname === '/drafts/start') {
    await page.getByLabel('What is your group called?').fill('Maple Street Garden')
    await page.getByLabel('What is it for, in a sentence or two?').fill('To look after a shared garden')
    await page.getByRole('radio', { name: 'Anyone who asks is a member' }).click()
    await press(page, 'Write Our First Draft')
    await expect(page.getByRole('heading', { name: 'Our first bylaws', level: 1 })).toBeVisible()
  } else {
    await page.goto('/drafts')
    await page.getByLabel('What is it about?').fill(about)
    await page.keyboard.press('Tab')
    await page.getByRole('button', { name: 'Start It', exact: true }).click()
    await expect(page).toHaveURL(/\/drafts\/[0-9a-f]+/)
  }
  return new URL(page.url()).pathname.split('/')[2]
}

/** The questions of an item, or of an example, with the answers it has. */
export const questions = async (page: Page, draft: string, at: string) => {
  await page.goto(`/drafts/${draft}/${at}`)
  const change = page.getByRole('button', { name: 'Change your answers' })
  const write = page.getByRole('button', { name: WRITE, exact: true })
  await expect(change.or(write).first()).toBeVisible()
  if (await change.count()) await unfold(page, 'Change your answers')
}

/** A row of a list of things: all that is asked of one. */
export const rowOf = (page: Page, list: string, nth: number) => page.getByRole('group', { name: list, exact: true }).locator(':scope > div').nth(nth)
/** What a month has, on the page of a policy. */
export const monthOf = (page: Page, month: string) => page.locator('dl > div').filter({ has: page.locator('dt').getByText(month, { exact: true }) })
