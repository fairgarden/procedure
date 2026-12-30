import { expect, type Page } from '@playwright/test'

export const MOCK_ID = 'http://localhost:3141'

/** Sign in through the mock id service's development screens, on a page that is there already, to a page with this heading. */
export const letIn = async (page: Page, email: string, heading = 'Overview'): Promise<Page> => {
  await expect(page).toHaveURL(new RegExp(`^${MOCK_ID}/`))
  await page.getByPlaceholder('Enter any login').fill(email)
  await page.getByPlaceholder('and password').fill('anything')
  await page.getByRole('button', { name: 'Sign-in' }).click()
  // It asks once what this service may know.
  const [consent, there] = [page.getByRole('button', { name: 'Continue' }), page.getByRole('heading', { name: heading, level: 1 })]
  await expect(consent.or(there)).toBeVisible()
  if (await consent.isVisible()) await consent.click()
  await expect(there).toBeVisible()
  return page
}

/** The same from this service's own front page, which sends them there by itself: to the overview, or whatever they are shown in its place. */
export const signInOn = async (page: Page, email: string, heading?: string): Promise<Page> => {
  await page.goto('/')
  return letIn(page, email, heading)
}

/**
 * A page as it is before any script of it has come, as on a slow phone. What it
 * gives back lets them come, and is done once they have run.
 */
export const early = async (page: Page, path: string): Promise<() => Promise<void>> => {
  let letGo = () => {}
  const held = new Promise<void>((done) => (letGo = done))
  await page.route('**/_next/static/**', async (route) => {
    if (route.request().resourceType() === 'script') await held
    await route.continue().catch(() => undefined)
  })
  await page.goto(path, { waitUntil: 'commit' })
  await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
  const taken = () => page.locator('main form').evaluateAll((forms) => forms.map((form) => Object.keys(form).some((key) => key.startsWith('__react'))))
  expect(await taken()).not.toContain(true)
  return async () => {
    letGo()
    await expect.poll(taken).not.toContain(false)
    await page.waitForLoadState('networkidle')
    await page.unrouteAll({ behavior: 'wait' })
  }
}
