import { expect, type Page } from '@playwright/test'

export const MOCK_ID = 'http://localhost:3141'

/** Sign in through the mock id service's development screens, to the overview, or whatever they are shown in its place. */
export const signInOn = async (page: Page, email: string, heading = 'Overview'): Promise<Page> => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Sign In' }).click()
  return letIn(page, email, heading)
}

/** The same for a page that is at the id service already. */
export const letIn = async (page: Page, email: string, heading = 'Overview'): Promise<Page> => {
  await expect(page).toHaveURL(new RegExp(`^${MOCK_ID}/`))
  await page.getByPlaceholder('Enter any login').fill(email)
  await page.getByPlaceholder('and password').fill('anything')
  await page.getByRole('button', { name: 'Sign-in' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
  return page
}
