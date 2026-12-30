import { expect, test, type Browser, type Page } from '@playwright/test'
import { ANA, monthOf, pick, press, questions as questionsOf, rowOf, signIn as signInTo, startDraft, WRITE } from './answering.ts'

/**
 * The documents change around the year that a group has written: its bylaws
 * have the election in another month, the members meet in months in which they
 * didn't, and a board is given up. Each is pointed out where it is put right,
 * and stops nothing. Nothing of it is adopted.
 */
test.describe.configure({ mode: 'serial' })

const thrown: string[] = []
test.afterEach(() => {
  expect(thrown.splice(0)).toEqual([])
})
const signIn = (browser: Browser, scripts = true) => signInTo(browser, ANA, { scripts, thrown })
const questions = (page: Page, at: string) => questionsOf(page, draft, at)

const OTHERS = 'What else comes round every year?'
const FOUND = 'Found by comparing your policies'
const COMPARED = 'What the checks compared'
const NOTHING = 'They found nothing in that which doesn’t go together.'
const ELECTION = 'Your bylaws hold the election in May. “The year” has it in October. Your bylaws come first: move it to May in “The year”, or change what they say.'
const JANUARY = 'The members meet in January now. It still goes to the executive committee then. Give it to the members, or leave it as it is.'
const NOW = 'The members meet in January now. Who has it then?'

/** The draft all of it is in. */
let draft = ''

test('the month that the bylaws have is picked for the election, and another one is pointed out', async ({ browser }) => {
  const ana = await signIn(browser)
  draft = await startDraft(ana, 'What does not go together')
  await questions(ana, 'checklist/meetings')
  await ana.getByRole('radio', { name: /^Only in some months/ }).click()
  await pick(ana, ana, 'From which month?', 'March')
  await pick(ana, ana, 'To which month?', 'October')
  await press(ana, WRITE)
  await questions(ana, 'checklist/electing')
  await pick(ana, ana, 'In which month are officers elected?', 'May')
  await press(ana, WRITE)

  await questions(ana, 'checklist/the-year')
  const main = ana.getByRole('main')
  await expect(ana.getByRole('combobox', { name: 'When are the officers elected?' })).toHaveText(/May/)
  await expect(main).toContainText('Your bylaws hold it in May.')
  const other = ana.getByText('Your bylaws come first: pick the month that they have, or change what they say.')
  await expect(other).toHaveCount(0)
  await pick(ana, ana, 'When are the officers elected?', 'October')
  await expect(other).toBeVisible()
  // Reports from January on, in which nobody meets: that one is for the executive committee.
  await pick(ana, ana, 'From which month does the treasurer report on the money, every three months?', 'January')
  await expect(ana.getByRole('radiogroup', { name: 'The members don’t meet in January. What then?' }).first().getByRole('radio', { name: /takes it, in January$/ })).toBeChecked()
  await press(ana, WRITE)

  // It is written all the same, and said wherever somebody would look.
  await expect(main).toContainText(ELECTION)
  await ana.goto(`/drafts/${draft}/policies/the-year`)
  await expect(monthOf(ana, 'October')).toContainText('Your bylaws hold the election in May.')
  await expect(monthOf(ana, 'October').getByRole('link', { name: 'Change Your Answers' })).toBeVisible()
  // Over the year, that there is something, with the way to the month it is in.
  await expect(main).toContainText('One thing here doesn’t go with the rest of your documents. Look at October.')
  await main.getByRole('link', { name: 'October', exact: true }).click()
  await expect(ana).toHaveURL(/#the-year-october$/)
  await expect(monthOf(ana, 'October')).toBeInViewport()
  await ana.goto(`/drafts/${draft}`)
  await ana.getByRole('link', { name: 'One inconsistency to resolve' }).click()
  await expect(ana.getByRole('heading', { name: FOUND })).toBeVisible()
  await expect(main).toContainText(ELECTION)
  // What was compared is said, so that nobody takes the rest for looked at.
  await expect(ana.getByRole('heading', { name: COMPARED })).toBeVisible()
  await expect(main).toContainText(/The checks compared the month of the election, /)
  await expect(main).not.toContainText('They found nothing')
})

test('what a group can’t settle now is noted, and is not found again until that is taken off', async ({ browser }) => {
  const ana = await signIn(browser)
  const main = ana.getByRole('main')
  await ana.goto(`/drafts/${draft}/inconsistencies`)
  await press(ana, 'Note It for Later')
  await expect(ana.getByRole('heading', { name: FOUND })).toHaveCount(0)
  await expect(ana.getByRole('heading', { name: 'The election of the officers' })).toBeVisible()
  await expect(ana.getByText('In which month is the election?')).toBeVisible()
  await expect(main).toContainText(ELECTION)
  // Nobody is told that nothing was found, with one that was still on the page.
  await expect(main).toContainText('They found nothing in that which doesn’t go together, beside the one that you have noted.')
  await ana.goto(`/drafts/${draft}/policies/the-year`)
  await expect(monthOf(ana, 'October')).toContainText('An election, held by the members.')
  await expect(main).not.toContainText('Your bylaws hold the election in May.')

  // Taken off, with nothing changed, it is found as before.
  await ana.goto(`/drafts/${draft}/inconsistencies`)
  await press(ana, 'Mark It Resolved')
  await expect(ana.getByRole('heading', { name: FOUND })).toBeVisible()
  await ana.getByRole('link', { name: 'The election of the officers' }).click()
  await pick(ana, ana, 'When are the officers elected?', 'May')
  await press(ana, WRITE)
  await expect(main).not.toContainText('Your bylaws hold the election in May.')
  await ana.goto(`/drafts/${draft}/inconsistencies`)
  await expect(ana.getByText('Nothing to resolve.')).toBeVisible()
  await expect(main).toContainText(NOTHING)
})

test('once the members meet all year, whoever had something for them is asked about, and can keep it', async ({ browser }) => {
  const ana = await signIn(browser)
  const main = ana.getByRole('main')
  await questions(ana, 'checklist/meetings')
  await ana.getByRole('radio', { name: 'All year', exact: true }).click()
  await press(ana, WRITE)
  await ana.goto(`/drafts/${draft}/policies/the-year`)
  await expect(monthOf(ana, 'January')).toContainText(JANUARY)
  await expect(main).not.toContainText('This is because the members don’t meet then.')
  await monthOf(ana, 'January').getByRole('link', { name: 'Change Your Answers' }).click()
  await expect(main).toContainText(JANUARY)
  const whose = ana.getByRole('radiogroup', { name: NOW })
  await expect(whose.getByRole('radio')).toHaveCount(2)
  await whose.getByRole('radio', { name: 'It stays with the executive committee, in January' }).click()
  await press(ana, WRITE)
  await expect(main).not.toContainText(JANUARY)
  await ana.goto(`/drafts/${draft}/policies/the-year`)
  await expect(monthOf(ana, 'January')).toContainText('The treasurer’s report')
  await expect(main).not.toContainText('meet in January now')

  // Or they have it again.
  await questions(ana, 'checklist/the-year')
  await whose.getByRole('radio', { name: 'The members have it again, in January' }).click()
  await press(ana, WRITE)
  await expect(main).toContainText('The treasurer’s report: every year in January, April, July, and October, reported on at the members’ meeting')
  await ana.goto(`/drafts/${draft}/inconsistencies`)
  await expect(ana.getByText('Nothing to resolve.')).toBeVisible()
})

test('what came before a board that is given up is asked about, and nothing is lost until then', async ({ browser }) => {
  const ana = await signIn(browser)
  const main = ana.getByRole('main')
  await questions(ana, 'checklist/leading')
  await ana.getByRole('radio', { name: 'A board of directors, with an executive committee' }).click()
  await press(ana, WRITE)
  await questions(ana, 'checklist/the-year')
  const row = rowOf(ana, OTHERS, 0)
  await row.getByLabel('What', { exact: true }).fill('The plan for the building')
  await pick(ana, row, 'In which month?', 'May')
  await pick(ana, row, 'Whose meeting is it for?', 'The board’s')
  await press(ana, WRITE)
  await expect(main).toContainText('The plan for the building: every year in May, reported on at a meeting of the Board of Directors')

  await questions(ana, 'checklist/leading')
  await ana.getByRole('radio', { name: /^An executive committee/ }).click()
  await press(ana, WRITE)
  await questions(ana, 'checklist/the-year')
  const whose = row.getByRole('combobox', { name: 'Whose meeting is it for?' })
  await expect(whose).toHaveText(/A board’s: none any more/)
  await press(ana, WRITE)
  await expect(row).toContainText('There is none any more. Say whose meeting it is for now.')
  await expect(row.getByLabel('What', { exact: true })).toHaveValue('The plan for the building')
  await pick(ana, row, 'Whose meeting is it for?', 'The executive committee’s')
  await press(ana, WRITE)
  await expect(main).toContainText('The plan for the building: every year in May, reported on at a meeting of the executive committee')
})

for (const scripts of [true, false]) {
  test(`a committee’s meeting without which one is said at that field, and what was typed is kept, ${scripts ? 'with' : 'without'} JavaScript`, async ({ browser }) => {
    const ana = await signIn(browser, scripts)
    if (scripts) await questions(ana, 'checklist/the-year')
    else await ana.goto(`/drafts/${draft}/checklist/the-year`)
    const row = rowOf(ana, OTHERS, 0)
    const what = row.getByLabel('What', { exact: true })
    const title = scripts ? 'The state of the roof' : 'The state of the cellar'
    await what.fill(title)
    if (scripts) {
      await pick(ana, row, 'Whose meeting is it for?', 'A committee’s')
      await press(ana, WRITE)
    } else {
      await row.getByRole('combobox', { name: 'Whose meeting is it for?' }).selectOption('A committee’s')
      await ana.getByRole('button', { name: WRITE, exact: true }).click()
    }
    await expect(row).toContainText('Say which committee.')
    await expect(what).toHaveValue(title)
    const which = row.getByRole('combobox', { name: 'Which committee?' })
    await expect(which).toHaveAttribute('aria-invalid', 'true')
    // Without its JavaScript, the design system's box can't be given what describes it.
    if (scripts) await expect(which).toHaveAccessibleDescription(/Say which committee\./)
    // Nothing was written: what there was is there still.
    await ana.goto(`/drafts/${draft}/policies/the-year`)
    await expect(ana.getByRole('main')).toContainText('The plan for the building')
    await expect(ana.getByRole('main')).not.toContainText(title)
  })
}
