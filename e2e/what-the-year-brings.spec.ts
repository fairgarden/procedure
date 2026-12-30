import { expect, test, type Browser, type Page } from '@playwright/test'
import { ANA, monthOf, pick, press, questions as questionsOf, rowOf, signIn as signInTo, startDraft, unfold, WRITE } from './answering.ts'

/**
 * A group that meets in a season, and what the year puts before its meetings.
 * It writes a draft of its own, on what is in force by then, and a first one
 * where nothing is, as it does when run alone. Nothing of it is adopted.
 */
test.describe.configure({ mode: 'serial' })

const thrown: string[] = []
test.afterEach(() => {
  expect(thrown.splice(0)).toEqual([])
})
const signIn = (browser: Browser, email: string, scripts = true) => signInTo(browser, email, { scripts, thrown })
const questions = (page: Page, at: string) => questionsOf(page, draft, at)

const OTHERS = 'What else comes round every year?'
const WORK = 'What has to be done again and again?'

/** The draft all of it is in. */
let draft = ''

test('a group meets in some months alone, and so does a committee', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  draft = await startDraft(ana, 'What the year brings')

  await questions(ana, 'checklist/meetings')
  await ana.getByRole('radio', { name: 'Every month', exact: true }).click()
  const first = ana.getByRole('combobox', { name: 'From which month?' })
  await expect(first).toHaveCount(0)
  await ana.getByRole('radio', { name: /^Only in some months/ }).click()
  await expect(first).toBeVisible()
  await pick(ana, ana, 'From which month?', 'March')
  await pick(ana, ana, 'To which month?', 'October')
  await press(ana, WRITE)
  await expect(ana.getByRole('main')).toContainText(/ of every month from March to October/)
  // The officers are elected while they still meet: the year goes by the bylaws in that.
  await questions(ana, 'checklist/electing')
  await pick(ana, ana, 'In which month are officers elected?', 'October')
  await press(ana, WRITE)

  await ana.goto(`/drafts/${draft}/structure`)
  await ana.getByLabel('New committee').fill('Gutters Committee')
  await press(ana, 'Add a Committee')
  const row = ana.locator('[data-row="gutters-committee"]')
  await unfold(row, 'More about it')
  // One that meets four times a year has its months already.
  await pick(ana, row, 'When does it meet?', 'Four times a year')
  await expect(row.getByRole('combobox', { name: 'Does it meet all year?' })).toHaveCount(0)
  await pick(ana, row, 'When does it meet?', 'Every two months')
  await pick(ana, row, 'Does it meet all year?', 'Only in some months')
  await pick(ana, row, 'From which month?', 'April')
  await pick(ana, row, 'To which month?', 'August')
  await press(ana, 'Save')
  await ana.reload()
  await unfold(ana, /^Gutters Committee(?! Head)/)
  await expect(row.getByRole('combobox', { name: 'From which month?' })).toHaveText(/April/)
  await expect(row.getByRole('combobox', { name: 'To which month?' })).toHaveText(/August/)
})

test('the year is on the checklist, with each thing in a month that they meet in, to move or to leave out', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await questions(ana, 'checklist/the-year')
  // They don't meet from November to February: the budget is before that, and whatever starts a year after it.
  const months = (await ana.getByRole('combobox', { name: /^(When|From which month)/ }).allInnerTexts()).map((text) => text.trim())
  expect(months).toHaveLength(7)
  await pick(ana, ana, 'When is the budget for the coming year voted on?', 'October')
  // Nominations come before the election, whatever month is picked: that is said, and not asked.
  const earlier = ana.getByText('The members don’t meet in December. It comes up earlier, in October.', { exact: true })
  await expect(earlier).toHaveCount(0)
  await pick(ana, ana, 'When are people nominated as officers?', 'December')
  await expect(earlier).toBeVisible()
  await pick(ana, ana, 'When are people nominated as officers?', 'September')
  await expect(earlier).toHaveCount(0)
  await pick(ana, ana, 'When are the officers elected?', 'October')
  await pick(ana, ana, 'When is the insurance renewed?', 'At no meeting')
  // Four reports a year, and no meeting in January: whoever acts then has that one, or it waits.
  await pick(ana, ana, 'From which month does the treasurer report on the money, every three months?', 'April')
  // The yearly reports can be in January too, and are asked about after it.
  const report = ana.getByRole('radiogroup', { name: 'The members don’t meet in January. What then?' }).first()
  await expect(report.getByRole('radio', { name: /takes it, in January$/ })).toBeChecked()
  await expect(report.getByRole('radio')).toHaveCount(2)

  // Something of their own, and work that nobody has been given.
  const row = rowOf(ana, OTHERS, 0)
  await expect(row.getByRole('combobox', { name: 'Which committee?' })).toBeHidden()
  await row.getByLabel('What', { exact: true }).fill('Clearing the gutters')
  await pick(ana, row, 'In which month?', 'December')
  await pick(ana, row, 'Whose meeting is it for?', 'It is work for a committee')
  await expect(row.getByRole('combobox', { name: 'What is done with it there?' })).toBeHidden()
  await row.getByRole('combobox', { name: 'Which committee?' }).fill('Gutters Committee')
  await ana.keyboard.press('Escape')
  await press(ana, 'Add Another')
  const second = rowOf(ana, OTHERS, 1)
  await second.getByLabel('What', { exact: true }).fill('The winter plans')
  await pick(ana, second, 'In which month?', 'November')
  await pick(ana, second, 'What is done with it there?', 'They talk about it')
  const plans = ana.getByRole('combobox', { name: 'The members don’t meet in November. What then?' })
  await expect(plans).toHaveText(/Say which/)
  await expect(row.getByRole('combobox', { name: /What then\?$/ })).toHaveCount(0)
  await press(ana, WRITE)
  const main = ana.getByRole('main')
  // Nothing was lost for want of an answer: it is said what to do, and asked again in view.
  await expect(main).toContainText('The winter plans: every year in November, talked about at the members’ meeting')
  await expect(main).toContainText(/The members don’t meet in November\. It would wait until March\. Give it to .+, or move it to March\./)
  await expect(plans).toBeVisible()
  await expect(main).toContainText(/The treasurer’s report: every year in April, July, and October, reported on at the members’ meeting, and in January to the /)
  await expect(main).toContainText('Clearing the gutters: every year in December, work for the Gutters Committee')
  await expect(main).not.toContainText('Renewing the insurance')

  // Its own page has the year month by month, and before whom each comes.
  await ana.goto(`/drafts/${draft}/policies/the-year`)
  await expect(ana.getByRole('heading', { name: 'The year, month by month' })).toBeVisible()
  await expect(monthOf(ana, 'October')).toContainText('Voted on by the members.')
  await expect(monthOf(ana, 'October')).toContainText('An election, held by the members.')
  await expect(monthOf(ana, 'September')).toContainText('Nominations, taken by the members.')
  // Sent there while they still meet.
  await expect(monthOf(ana, 'December')).toContainText('Work for the Gutters Committee, sent there by the members in October.')
  await expect(monthOf(ana, 'January')).toContainText('This is because the members don’t meet then. They are told of it at their next meeting.')
  // Nobody meets in November. Work has no such trouble: it is sent there at a meeting before.
  await expect(monthOf(ana, 'November')).toContainText('The members don’t meet in November. It would wait until March.')
  await expect(monthOf(ana, 'December')).not.toContainText('It would wait')

  // The way there, and what they say then.
  await monthOf(ana, 'November').getByRole('link', { name: 'Change Your Answers' }).click()
  await expect(ana).toHaveURL(new RegExp(`/drafts/${draft}/checklist/the-year`))
  await expect(plans).toBeVisible()
  await pick(ana, ana, 'The members don’t meet in November. What then?', 'It waits, and comes up in March')
  await press(ana, WRITE)
  await expect(main).toContainText('The winter plans: every year in March, talked about at the members’ meeting')
  await expect(main).not.toContainText('It would wait until')
  await ana.goto(`/drafts/${draft}/policies/the-year`)
  await expect(monthOf(ana, 'March')).toContainText('The winter plans')
  await expect(monthOf(ana, 'November')).toHaveCount(0)
})

test('what comes round again can come before a meeting, and has to say which committee’s', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await questions(ana, 'starters/what-comes-round')
  const row = rowOf(ana, WORK, 0)
  await row.getByLabel('What', { exact: true }).fill('Filing the yearly report with the state')
  await pick(ana, row, 'How often', 'Every year')
  await expect(row.getByRole('combobox', { name: 'What is done with it there?' })).toBeHidden()
  await pick(ana, row, 'Does it come before a meeting?', 'A committee’s')
  await expect(row.getByRole('combobox', { name: 'What is done with it there?' })).toBeVisible()
  await pick(ana, row, 'In which month?', 'June')
  // Nobody can tell whose agenda that is on, so nothing is written, and what was answered stays.
  await press(ana, WRITE)
  await expect(row.getByRole('combobox', { name: 'Does it come before a meeting?' })).toHaveText(/A committee’s/)
  await expect(row.getByLabel('What', { exact: true })).toHaveValue('Filing the yearly report with the state')
  await row.getByRole('combobox', { name: 'Which committee?' }).fill('Gutters Committee')
  await ana.keyboard.press('Escape')
  await press(ana, WRITE)
  await expect(ana.getByRole('main')).toContainText('What comes round again')
  await ana.goto(`/drafts/${draft}/policies/what-comes-round-again`)
  await expect(monthOf(ana, 'June')).toContainText('A report to the Gutters Committee.')
  // Whatever comes before nobody is in the year all the same.
  await expect(monthOf(ana, 'All year')).toContainText('At no meeting.')
})

test('the regular meeting starts from the day and the season that were answered already', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await questions(ana, 'starters/regular-meetings')
  await expect(ana.getByRole('radio', { name: /^Only in some months/ })).toBeChecked()
  await expect(ana.getByRole('combobox', { name: 'From which month?' })).toHaveText(/March/)
  await expect(ana.getByRole('combobox', { name: 'To which month?' })).toHaveText(/October/)
  await press(ana, WRITE)
  await ana.goto(`/drafts/${draft}/policies/holding-the-regular-meeting`)
  await expect(ana.getByRole('main')).toContainText(/The regular meeting is on the \w+ \w+ of every month from March to October/)
})

test('without JavaScript all of a row is in view and is kept, and what becomes of it is asked once it is known', async ({ browser }) => {
  const ana = await signIn(browser, ANA, false)
  await ana.goto(`/drafts/${draft}/checklist/the-year`)
  const row = rowOf(ana, OTHERS, 1)
  const main = ana.getByRole('main')
  const write = ana.getByRole('button', { name: WRITE, exact: true })
  const list = (name: string) => row.getByRole('combobox', { name, exact: true })
  // The month that was picked is kept, with what they said becomes of it.
  await expect(list('In which month?')).toHaveValue('november')
  await expect(list('The members don’t meet in November. What then?')).toHaveValue('later')
  await expect(list('Which committee?')).toBeVisible()
  await list('In which month?').selectOption('December')
  await list('Whose meeting is it for?').selectOption('The members’')
  await list('What is done with it there?').selectOption('They vote on it')
  await list('The members don’t meet in November. What then?').selectOption('Say which')
  await ana.getByRole('combobox', { name: 'From which month does the treasurer report on the money, every three months?' }).selectOption('February')
  await write.click()
  await expect(main).toContainText('The winter plans: every year in December, voted on at the members’ meeting')
  await expect(main).toContainText('The members don’t meet in December. It would wait until March.')
  // By its name now, with the months there are.
  await list('The members don’t meet in December. What then?').selectOption('It comes up earlier, in October')
  await expect(ana.getByRole('radiogroup', { name: 'The members don’t meet in February or November. What then?' })).toBeVisible()
  await ana.locator('input[name="answers.money-then"][value="later"]').check()
  await write.click()
  await expect(main).toContainText('The winter plans: every year in October, voted on at the members’ meeting')
  await expect(main).toContainText('The treasurer’s report: every year in March, May, and August, reported on at the members’ meeting')
  await expect(main).not.toContainText('It would wait until')
})
