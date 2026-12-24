import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { EXAMPLE } from '../lib/agent/format.ts'

/**
 * A group writing its documents from nothing, in order: each test goes on
 * from what the one before it left in force.
 */
test.describe.configure({ mode: 'serial' })

const MOCK_ID = 'http://localhost:3141'
const ROOT = path.resolve(import.meta.dirname, '..')
/** The first officers: the mock id service gives them the `officers` role. */
const ANA = 'ana-1@example.com'
const SAM = 'sam-1@example.com'

/** What a page threw while anybody was on it: a page that React had to draw again because what the server sent was not what it made, say. */
const thrown: string[] = []
test.afterEach(() => {
  expect(thrown.splice(0)).toEqual([])
})

/** Sign in through the mock id service's development screens, to the overview, or whatever they are shown in its place. */
const signIn = async (browser: Browser, email: string, heading = 'Overview'): Promise<Page> => {
  const page = await (await browser.newContext()).newPage()
  page.on('pageerror', (error) => thrown.push(`${new URL(page.url()).pathname}: ${error.message}`))
  await page.goto('/')
  await page.getByRole('link', { name: 'Sign In' }).click()
  await expect(page).toHaveURL(new RegExp(`^${MOCK_ID}/`))
  await page.getByPlaceholder('Enter any login').fill(email)
  await page.getByPlaceholder('and password').fill('anything')
  await page.getByRole('button', { name: 'Sign-in' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
  return page
}

/** Press a button that changes the page it is on, and wait for what it did. */
const press = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).first().click()
  await settled(page)
}
const settled = async (page: Page) => {
  // The form is inert while its action runs, and has what it did once it is not.
  await page.waitForTimeout(100)
  await expect(page.locator('form[aria-busy=true]')).toHaveCount(0)
}
/** Press a button that asks first, and say yes: with the same words, unless the question has its own. */
const confirm = async (page: Page, name: string, yes = name) => {
  await page.getByRole('button', { name, exact: true }).first().click()
  await page.getByRole('alertdialog').getByRole('button', { name: yes, exact: true }).click()
  await settled(page)
}
const pick = async (page: Page, label: string, option: string, nth = 0) => {
  await page.getByRole('combobox', { name: label, exact: true }).nth(nth).click()
  await page.getByRole('option', { name: option, exact: true }).click()
  await settled(page)
}

/** Open what is folded away, by the start of what it says. */
const unfold = async (page: Page, name: string) => {
  const trigger = page.getByRole('button', { name: new RegExp(`^${name}`) }).first()
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
}
/** Save a version by hand, which sending a draft does by itself. */
const saveVersion = async (page: Page, message: string) => {
  await unfold(page, 'Saved versions')
  await page.getByLabel('What changed?').fill(message)
}

const ask = async (page: Page, policy: string, facts: Record<string, unknown>) => {
  const response = await page.request.post('/api/v1alpha1/policyreviews', {
    headers: { authorization: 'Bearer e2e-api-token' },
    data: { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'PolicyReview', spec: { policy, facts } },
  })
  return { code: response.status(), ...(await response.json()) } as {
    code: number
    reason?: string
    status: { allow?: boolean; reasons?: Record<string, string>; missing?: string[]; version?: number }
  }
}

test('a group has a first draft from one page of questions, and changes a rule without an editor', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await expect(page.getByText('Nothing is written down yet.')).toBeVisible()
  await page.getByRole('link', { name: 'Start Here' }).click()
  await page.getByRole('radio', { name: 'Anyone who asks is a member' }).click()
  await page.getByRole('button', { name: 'Write Our First Draft' }).click()
  // Two things it cannot do without, and nothing that was picked is lost for it.
  await expect(page.getByText('This one is needed.')).toHaveCount(2)
  await expect(page.getByRole('radio', { name: 'Anyone who asks is a member' })).toBeChecked()
  await page.getByLabel('What is your group called?').fill('Maple Street Garden')
  await page.getByLabel('What is it for, in a sentence or two?').fill('To look after a shared garden')
  await page.getByRole('button', { name: 'Write Our First Draft' }).click()
  await expect(page.getByRole('heading', { name: 'Our first bylaws', level: 1, exact: true })).toBeVisible()
  const at = new URL(page.url()).pathname
  // The first milestone, whole: nothing of it is left to write, and what it wrote is listed.
  await expect(page.getByText('Milestone 1 of')).toBeVisible()
  await expect(page.getByText('Everything in this milestone is written.')).toBeVisible()
  const inThisDraft = page.locator('section').filter({ has: page.getByRole('heading', { name: 'In this draft' }) })
  await expect(inThisDraft.getByRole('link', { name: 'Name and purpose' })).toBeVisible()
  // Written, and not adopted yet: being drafted, not checked off.
  await expect(inThisDraft.getByText('Being drafted, not yet adopted:')).toHaveCount(10)
  // Each button is where it can be pressed, whatever is beside it.
  const buttons = await Promise.all([page.getByRole('button', { name: 'Send It for Review' }), page.getByRole('link', { name: 'Read It All' })].map((button) => button.boundingBox()))
  expect(buttons[0]!.x + buttons[0]!.width).toBeLessThanOrEqual(buttons[1]!.x)

  // From the whole list, past its milestone, with the answers that are picked; and then one of them changed.
  await page.getByRole('link', { name: 'The whole checklist' }).click()
  await page.getByRole('link', { name: 'Spending money' }).click()
  await press(page, 'Write It From These Answers')
  await page.getByRole('link', { name: 'Buying something for the group' }).click()
  await page.getByRole('link', { name: /Who approves spending/ }).click()
  await page.getByLabel('The cost of the expense is at most').first().fill('40')
  await press(page, 'Save')
  await expect(page.getByText('2 examples come out another way now')).toBeVisible()
  await page.goto(at)
  await press(page, 'Send It for Review')
  await expect(page.getByText('Something in it has to be put right first.')).toBeVisible()
  await page.getByRole('link', { name: 'Who approves spending' }).first().click()
  await press(page, 'Yes, That Is What We Mean')
  await expect(page.getByText('come out another way now')).toHaveCount(0)

  // Tried out, a policy asks for what every policy behind it has to know, and says what each of them said.
  await page.goto(`${at}/policies/who-may-vote`)
  await unfold(page, 'Try it')
  const dues = page.getByRole('group', { name: 'To know: A member in good standing' })
  await expect(dues.getByText("The member has paid this year's dues")).toBeVisible()
  await dues.getByRole('radio', { name: 'No' }).click()
  await page.getByRole('button', { name: 'See the Answer' }).click()
  await expect(page.getByRole('status').getByText('A member in good standing: No.')).toBeVisible()
  await expect(page.getByRole('status').getByText("This year's dues are not paid yet.")).toBeVisible()
  await dues.getByRole('radio', { name: 'Yes' }).click()
  await page.getByRole('button', { name: 'See the Answer' }).click()
  await expect(page.getByRole('status').getByText('A member in good standing: Yes.')).toBeVisible()
  // It is part of what people read before they join, which is said over it; and somebody can say otherwise.
  const anyone = page.getByText('Anyone can read this once it is adopted.', { exact: true })
  await expect(anyone).toBeVisible()
  await unfold(page, 'Who can read it')
  await page.getByRole('radio', { name: 'Only people in your organization' }).click()
  await press(page, 'Save')
  await expect(anyone).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Who can read it\s*Only people in your organization$/ })).toBeVisible()
  await page.goto(at)
  await expect(page.getByText(/^Anyone can read \d+ of the policies in this draft once it is adopted\./)).toBeVisible()
  await unfold(page, 'See which')
  await expect(page.getByRole('link', { name: 'Becoming a member' }).first()).toBeVisible()
  // One that decides nothing has what it settles to say.
  await page.goto(`${at}/policies/monthly-meeting-day`)
  await unfold(page, 'For other apps')
  await expect(page.getByText('monthly-meeting-day', { exact: true })).toBeVisible()
  await expect(page.getByText('tuesday', { exact: true })).toBeVisible()

  // For something nobody has an example of.
  await page.goto(`${at}/starters`)
  await page.getByRole('link', { name: 'Somebody asks for something' }).click()
  await page.getByLabel('What do they want to do?').fill('use the kitchen')
  await page.getByLabel('It has to be true that').first().fill('They have been shown how to use the oven')
  await page.getByRole('button', { name: 'Write It From These Answers' }).click()
  await expect(page.getByRole('heading', { name: 'Asking to use the kitchen', level: 1 })).toBeVisible()

  // What is next is what they were writing, and it is sent in one step.
  await page.goto('/')
  await page.getByRole('link', { name: 'Go On With It' }).click()
  // What is on nobody's list is in the draft all the same, and listed with the rest of it.
  await expect(page.locator('section').filter({ has: page.getByRole('heading', { name: 'In this draft' }) }).getByRole('link', { name: 'Asking to use the kitchen' })).toBeVisible()
  await press(page, 'Send It for Review')
  await expect(page.getByRole('heading', { name: 'In review' })).toBeVisible()
  await expect(page.getByText('A vote at a meeting, since it changes the bylaws')).toBeVisible()
  await unfold(page, 'Take it out of review')
  await confirm(page, 'Take It Out of Review')
  await unfold(page, 'About this draft')
  await confirm(page, 'Give Up This Draft')
  await expect(page.getByText('This draft was given up')).toBeVisible()
})

test('a charity its board runs has a board’s bylaws, the list a group like it needs, and rules it can add to', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await page.goto('/drafts/start')
  await page.getByLabel('What is your group called?').fill('Harbor Street Food Pantry')
  await page.getByLabel('What is it for, in a sentence or two?').fill('To see that members of our community never go hungry')
  for (const name of ['Volunteers', 'Helps people directly, as with food, advice or care']) await page.getByRole('checkbox', { name }).click()
  await page.getByRole('radio', { name: /^Directed by its board/ }).click()
  // Nothing about members is asked of it.
  await expect(page.getByText('Do members pay dues?')).toHaveCount(0)
  await page.getByRole('button', { name: 'Write Our First Draft' }).click()
  await expect(page.getByRole('heading', { name: 'Our first bylaws', level: 1, exact: true })).toBeVisible()
  const at = new URL(page.url()).pathname
  await page.goto(`${at}/bylaws`)
  await expect(page.getByText('The directors meet on the first Tuesday of every month, from 6:30 pm to 7:30 pm').first()).toBeVisible()
  await expect(page.getByText('members of our community never go hungry').first()).toBeVisible()

  // Its list has who it helps, and nobody's plot; the rest can be found, and what it goes by changed.
  await page.goto(`${at}/checklist`)
  await expect(page.getByRole('link', { name: 'Who gets help' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Hiring somebody' })).toHaveCount(0)
  await unfold(page, 'Change what your group does')
  await page.getByRole('checkbox', { name: 'People who are paid' }).click()
  await press(page, 'Save')
  await expect(page.getByRole('link', { name: 'Hiring somebody' })).toBeVisible()
  // The draft's own page has its milestone, and no further: what comes later is on the list.
  await page.goto(at)
  await expect(page.getByText('Milestone 1 of')).toBeVisible()
  await expect(page.locator('a', { hasText: 'Hiring somebody' })).toHaveCount(0)
  await page.goto(`${at}/checklist`)
  await unfold(page, '\\d+ more that other groups write down')
  await page.getByRole('link', { name: 'Sharing things out' }).click()
  await expect(page.getByRole('heading', { name: 'Sharing things out', level: 1 })).toBeVisible()

  // Whatever it is called, in whatever words come to mind.
  await page.goto(`${at}/starters`)
  await page.getByRole('combobox', { name: 'Find one' }).pressSequentially('password')
  await page.getByRole('option', { name: 'Accounts and passwords' }).click()
  await expect(page.getByRole('heading', { name: 'Accounts and passwords', level: 1 })).toBeVisible()

  // One more thing a rule takes, in a line; and it is still there once the questions are answered again.
  await page.goto(`${at}/checklist/who-gets-help`)
  await press(page, 'Write It From These Answers')
  await page.getByRole('link', { name: 'Who gets help' }).click()
  await unfold(page, 'Add a requirement')
  await page.getByLabel('It also has to be true that').fill('They have a bag with them')
  await press(page, 'Add It')
  await expect(page.getByText('they have a bag with them').first()).toBeVisible()
  // Enter adds it as well: what was typed is never put aside with a word that it was saved.
  await page.getByLabel('It also has to be true that').fill('They live in the county')
  await page.getByLabel('It also has to be true that').press('Enter')
  await expect(page.getByText('they live in the county').first()).toBeVisible()
  await page.goto(`${at}/checklist/who-gets-help`)
  await unfold(page, 'Change your answers')
  await page.getByRole('radio', { name: 'They show something, as a letter or a pay stub' }).click()
  await press(page, 'Write It From These Answers')
  await expect(page.getByText('they showed that they need it').first()).toBeVisible()
  await expect(page.getByText('they have a bag with them').first()).toBeVisible()
  await expect(page.getByText('they live in the county').first()).toBeVisible()

  await page.goto(at)
  await unfold(page, 'About this draft')
  await confirm(page, 'Give Up This Draft')
  await expect(page.getByText('This draft was given up')).toBeVisible()
})

test('a new group names who starts it, and prints that for them to sign', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await page.goto('/drafts/start')
  await page.getByLabel('What is your group called?').fill('Elm Court Garden')
  await page.getByLabel('What is it for, in a sentence or two?').fill('To grow food together')
  // One that has members lists them somewhere else.
  await expect(page.getByLabel('Who is starting it?')).toHaveCount(0)
  await page.getByRole('radio', { name: /^Yes, it is new/ }).click()
  await page.getByRole('button', { name: 'Write Our First Draft' }).click()
  await expect(page.getByText('This one is needed.')).toHaveCount(1)
  await page.getByLabel('Who is starting it?').fill('Ana Ruiz <ana@example.com>, President\nBen Okafor')
  await page.getByRole('button', { name: 'Write Our First Draft' }).click()
  await expect(page.getByRole('heading', { name: 'Our first bylaws', level: 1, exact: true })).toBeVisible()
  const at = new URL(page.url()).pathname

  await page.getByRole('link', { name: 'Print “Founding agreement” to Sign' }).click()
  await expect(page.getByRole('heading', { name: 'Founding agreement of Elm Court Garden', level: 1 })).toBeVisible()
  await expect(page.getByText('They are: Ana Ruiz, President; Ben Okafor.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Signed by' }).getByRole('listitem')).toHaveText([/^Ana Ruiz, President/, /^Ben Okafor/])
  await expect(page.getByText('ana@example.com')).toHaveCount(0)

  // Somebody who was left out, from the list.
  await page.goto(`${at}/checklist/founding-agreement`)
  await expect(page.getByText('They are: Ana Ruiz, President; Ben Okafor.')).toBeVisible()
  await unfold(page, 'Change your answers')
  await page.getByLabel('Who are the first members?').fill('Ana Ruiz, President\nBen Okafor\nCam Li')
  await press(page, 'Write It From These Answers')
  await expect(page.getByText('They are: Ana Ruiz, President; Ben Okafor; Cam Li.')).toBeVisible()

  await page.goto(at)
  await unfold(page, 'About this draft')
  await confirm(page, 'Give Up This Draft')
  await expect(page.getByText('This draft was given up')).toBeVisible()
})

/** Press a button that copies something, and have what it copied. */
const copying = async (page: Page, name: string): Promise<string> => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.evaluate(() => navigator.clipboard.writeText(''))
  await page.getByRole('button', { name, exact: true }).first().click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).not.toBe('')
  return page.evaluate(() => navigator.clipboard.readText())
}

test('what an AI agent made of bylaws on paper is looked over, put right, and then in the draft', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await page.getByRole('link', { name: 'We Have Bylaws Already' }).click()
  await page.getByRole('button', { name: 'Use an AI Agent' }).click()
  await expect(page.getByRole('heading', { name: 'Bring in what you have on paper', level: 1 })).toBeVisible()
  const at = new URL(page.url()).pathname.replace('/agent/import', '')
  const prompt = await copying(page, 'Copy the Prompt')
  expect(prompt).toContain('# Help me bring our bylaws into an app')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download It as a File' }).click()])
  expect(download.suggestedFilename()).toBe('bring-in-our-bylaws.md')
  const base = /"base": "([0-9a-f]+)"/.exec(prompt)![1]

  // Nothing it could be: it stays where it was typed, with what to tell the agent.
  const paste = async (text: string) => {
    await page.getByLabel('What your agent gave you').fill(text)
    await page.getByRole('button', { name: 'See What It Changes' }).click()
  }
  await paste('It is all in there now.')
  await expect(page.getByText('What your agent gave back does not fit in the draft')).toBeVisible()
  await expect(page.getByLabel('What your agent gave you')).toHaveValue('It is all in there now.')
  expect(await copying(page, 'Copy What to Tell It')).toContain('There was no JSON in it that can be read.')

  // It fits, and a rule in it is only words, and the group has no name.
  const reply = (put: object) => `Copy this:\n\n\`\`\`json\n${JSON.stringify({ ...EXAMPLE, base, put: { ...EXAMPLE.put, ...put } }, null, 2)}\n\`\`\`\n`
  const article = { id: 'votes', title: 'Votes', sections: [{ id: 'votes', title: 'Who votes', text: 'Members vote.' }] }
  await paste(reply({ 'bylaws/articles/votes.json': article }))
  await expect(page.getByRole('heading', { name: 'What your agent would change', level: 1 })).toBeVisible()
  await unfold(page, 'What they are')
  await expect(page.getByText('Who votes It is only words, with no rule behind them that an app could go by.')).toBeVisible()
  const told = await copying(page, 'Copy What to Tell It')
  expect(told).toContain('the section "Who votes" is only text')
  expect(told).toContain('The organization has no "name".')

  await unfold(page, 'Paste its new answer')
  // Where what is on paper disagrees with itself, it says so rather than choosing.
  const noted = {
    id: 'how-many-tools',
    title: 'How many tools at once',
    question: 'Is it two tools at once, or three?',
    says: 'Section 2 says two; the sign on the shed says three.',
    reading: 'The policy keeps to two.',
    policies: ['who-may-borrow-a-power-tool'],
  }
  await paste(reply({ 'organization.json': { name: 'Maple Street Garden', currency: 'USD' }, 'inconsistencies.json': [noted] }))
  await expect(page.getByText('It all fits together')).toBeVisible()
  await expect(page.getByText('7 examples were tried, and each came out as it should.')).toBeVisible()
  await expect(page.locator('ins').filter({ hasText: 'A member may borrow a power tool only if all of these are true:' }).first()).toBeVisible()
  await press(page, 'Put It in the Draft')
  await expect(page).toHaveURL(new RegExp(`${at}$`))

  // What disagrees is the group's to settle, in the draft: once the words agree, it comes off the list. Noted in this draft, and in force nowhere, it is simply gone.
  await expect(page.getByRole('heading', { name: 'One inconsistency to resolve' })).toBeVisible()
  await page.getByRole('link', { name: 'See the Inconsistencies' }).click()
  await expect(page.getByRole('heading', { name: 'Inconsistencies to resolve', level: 1 })).toBeVisible()
  await expect(page.getByText('Is it two tools at once, or three?')).toBeVisible()
  await expect(page.getByText('The policy keeps to two.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Who may borrow a power tool' })).toHaveAttribute('href', /\/policies\/who-may-borrow-a-power-tool$/)
  await press(page, 'Mark It Resolved')
  await expect(page.getByText('Nothing to resolve.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'How many tools at once' })).toHaveCount(0)
  await page.goto(at)
  await expect(page.getByRole('heading', { name: 'One inconsistency to resolve' })).toHaveCount(0)

  // What it brought in is what is in this draft: listed once, with no list to check it against.
  await expect(page.getByRole('link', { name: 'Borrowing a power tool' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Use an AI agent' })).toBeVisible()
  await unfold(page, 'About this draft')
  await confirm(page, 'Give Up This Draft')
  await expect(page.getByText('This draft was given up')).toBeVisible()
})

let draft = ''

test('a policy comes out of a procedure, and is not saved until its examples hold', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await expect(page.getByText('Nothing is written down yet.')).toBeVisible()
  await page.getByRole('link', { name: 'Start a Draft About Something Else' }).click()
  await page.getByLabel('What is it about?').fill('Borrowing tools')
  // Past what it suggests.
  await page.keyboard.press('Tab')
  await unfold(page, 'Why, and who is working on it')
  await page.getByRole('checkbox', { name: 'The executive committee' }).click()
  await page.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Borrowing tools', level: 1 })).toBeVisible()
  draft = new URL(page.url()).pathname

  await unfold(page, 'Write by hand')
  await page.getByLabel('What happens?').fill('Someone borrows a tool')
  await page.getByRole('button', { name: 'Start the Procedure' }).click()
  await expect(page).toHaveURL(/\/procedures\/someone-borrows-a-tool/)
  await press(page, 'Add a Step')
  // On to the row that was added.
  await expect(page.getByLabel('In what role?')).toBeFocused()
  await page.getByLabel('In what role?').fill('A neighbor')
  await page.getByLabel('Does what?').fill('asks for a power tool')
  await page.getByLabel('What does it decide?').fill('Who may borrow a power tool')
  await page.getByRole('button', { name: 'Write This Policy' }).click()
  await expect(page).toHaveURL(/\/policies\/who-may-borrow-a-power-tool/)

  await page.getByLabel('Who, or what?').fill('A neighbor')
  await page.getByLabel('Do what?').fill('borrow a power tool')
  await press(page, 'Add a Question')
  await pick(page, 'Kind', 'A number')
  await page.getByLabel('What is it?').fill("the neighbor's age")
  await page.getByLabel('Counted in').fill('years')
  await press(page, 'Add a Question')
  await page.getByLabel('If yes').fill('the neighbor has had the training')
  await page.getByLabel('If no').fill('the neighbor has not had the training')
  await press(page, 'Add a Requirement')
  await page.getByLabel('The number').fill('18')
  await press(page, 'Add a Requirement')
  await pick(page, 'This', 'The neighbor has had the training', 1)

  const reads = page.getByRole('complementary')
  await expect(reads).toContainText('A neighbor may borrow a power tool only if all of these are true:')
  await expect(reads).toContainText("the neighbor's age is at least 18 years")

  // Answered as nobody would mean it: the policy says so, and the version is not saved.
  const situation = (text: string) => page.locator('form').filter({ has: page.getByRole('button', { name: 'May not borrow a power tool' }) }).filter({ hasText: text }).first()
  const answer = async (text: string, what: string) => {
    await situation(text).getByRole('button', { name: what, exact: true }).click()
    await settled(page)
  }
  await answer('17 years', 'May borrow a power tool')
  await expect(page.getByText('The policy disagrees')).toBeVisible()
  await answer('has not had', 'May not borrow a power tool')
  await answer('18 years', 'May borrow a power tool')

  await page.goto(draft)
  await saveVersion(page, 'How tools are borrowed')
  await press(page, 'Save a Version')
  await expect(page.getByText('Something in it has to be put right first.')).toBeVisible()

  await page.goto(`${draft}/policies/who-may-borrow-a-power-tool`)
  await unfold(page, 'Examples')
  await page.getByRole('button', { name: 'Change It', exact: true }).first().click()
  await page.getByRole('radio', { name: 'May not borrow a power tool' }).first().click()
  await press(page, 'Save the Example')
  await expect(page.getByText('The policy disagrees')).toHaveCount(0)

  await page.goto(`${draft}/outline`)
  await page.getByLabel('What is your organization called?').fill('Maple Street Garden')
  await press(page, 'Save')
  await page.goto(draft)
  await saveVersion(page, 'How tools are borrowed')
  await press(page, 'Save a Version')
  await expect(page.getByText('Every check passes')).toBeVisible()
  await expect(page.getByText('3 of 3 examples do what they should')).toBeVisible()
  expect(await ask(page, 'who-may-borrow-a-power-tool', {})).toMatchObject({ code: 404, reason: 'NotFound' })
})

test('it is in force once somebody else approves it, and then it is what the API answers by', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto(draft)
  await press(ana, 'Send It for Review')
  await expect(ana.getByRole('heading', { name: 'In review' })).toBeVisible()
  await expect(ana.getByRole('button', { name: 'Adopt It' })).toHaveCount(0)

  const sam = await signIn(browser, SAM)
  await sam.goto(draft)
  await press(sam, 'Approve')
  await expect(sam.getByText('Sam approved it')).toBeVisible()
  // After it was sent, which nobody is kept as having done.
  await expect(sam.locator('section').filter({ has: sam.getByRole('heading', { name: 'What people said' }) }).getByRole('listitem')).toHaveText([/^Sam approved it/, /^Sent for review/])
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()

  const facts = { 'neighbors-age': 17, 'neighbor-has-had-the-training': true }
  expect(await ask(sam, 'who-may-borrow-a-power-tool', facts)).toMatchObject({
    code: 200,
    status: { allow: false, reasons: { 'requirement-1': "The neighbor's age must be at least 18 years." }, missing: [], version: 1 },
  })
  expect(await ask(sam, 'who-may-borrow-a-power-tool', { ...facts, 'neighbors-age': 18 })).toMatchObject({ status: { allow: true } })
  expect(await ask(sam, 'who-may-borrow-a-power-tool', { ...facts, 'neighbors-age': '18' })).toMatchObject({ status: { allow: false, missing: ['neighbors-age'] } })
  // Sam is signed in, which a wrong token never falls back on.
  const refused = await sam.request.post('/api/v1alpha1/policyreviews', { headers: { authorization: 'Bearer something else' }, data: {} })
  expect(refused.status()).toBe(401)

  // The same policy, asked on its page, with what it is made of.
  await sam.goto('/policies/who-may-borrow-a-power-tool')
  await sam.getByLabel("The neighbor's age").fill('17')
  await sam.getByRole('radio', { name: 'Yes' }).click()
  await sam.getByRole('button', { name: 'See the Answer' }).click()
  await expect(sam.getByRole('status').getByText('No.', { exact: true })).toBeVisible()
  await unfold(sam, 'For auditors')
  await sam.getByRole('button', { name: 'Show the Code' }).click()
  await expect(sam.getByText('package handbook["maple-street-garden"].policies["who-may-borrow-a-power-tool"]')).toBeVisible()
  const [download] = await Promise.all([sam.waitForEvent('download'), sam.getByRole('link', { name: 'Download All the Rules as Code' }).click()])
  expect(download.suggestedFilename()).toMatch(/^policies-[0-9a-f]{12}\.tar\.gz$/)
})

test('a past version shows what it changed', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto('/drafts')
  await ana.getByLabel('What is it about?').fill('Younger borrowers')
  // Past what it suggests.
  await ana.keyboard.press('Tab')
  await ana.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(ana.getByRole('heading', { name: 'Younger borrowers', level: 1 })).toBeVisible()
  const at = new URL(ana.url()).pathname
  await ana.goto(`${at}/policies/who-may-borrow-a-power-tool`)
  await ana.getByRole('textbox', { name: "The neighbor's age is at least" }).fill('16')
  await press(ana, 'Save')
  await press(ana, 'Yes, That Is What We Mean')
  await ana.goto(at)
  await press(ana, 'Send It for Review')
  const sam = await signIn(browser, SAM)
  await sam.goto(at)
  await press(sam, 'Approve')
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()

  await sam.goto('/versions')
  await expect(sam.getByText('1 changed', { exact: true })).toBeVisible()
  await expect(sam.getByText('The first version')).toBeVisible()
  await sam.getByRole('link', { name: /^Version 2/ }).click()
  await expect(sam.getByRole('heading', { name: 'What changed from version 1' })).toBeVisible()
  // And the draft it was written in, with what was said of it.
  await expect(sam.getByRole('link', { name: 'Younger borrowers', exact: true })).toHaveAttribute('href', /\/drafts\//)
  await expect(sam.locator('del')).toContainText(['18'])
  await expect(sam.locator('ins')).toContainText(['16'])
  // And it is what another program is told from then on.
  const facts = { 'neighbors-age': 17, 'neighbor-has-had-the-training': true }
  expect(await ask(sam, 'who-may-borrow-a-power-tool', facts)).toMatchObject({ status: { allow: true, version: 2 } })
})

test('a policy in force says when it changed, and is looked over or changed from its own page', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await page.goto('/policies/who-may-borrow-a-power-tool')
  await expect(page.getByRole('heading', { name: 'Keeping it up to date' })).toBeVisible()
  await expect(page.getByText(/It was last changed on .*, in version \d+: “.*”/)).toBeVisible()
  await press(page, 'Mark as Still Right')
  await expect(page.getByText(/Ana looked it over on .*, and said that it is right as it is\./)).toBeVisible()
  await press(page, 'Suggest a Change')
  await expect(page).toHaveURL(/\/drafts\/[0-9a-f]+\/policies\/who-may-borrow-a-power-tool$/)
  const started = page.url()
  // Somebody who only looked, and presses it again, goes on in the draft they have: there is not a second one to give up.
  await page.goto('/policies/who-may-borrow-a-power-tool')
  await press(page, 'Suggest a Change')
  await expect(page).toHaveURL(started)
  // Once it changes the policy, the policy's own page says where, and asks nobody to start another.
  await page.getByRole('textbox', { name: "The neighbor's age is at least" }).fill('15')
  await press(page, 'Save')
  await page.goto('/policies/who-may-borrow-a-power-tool')
  await expect(page.getByRole('link', { name: 'A draft is changing this: Changing “Who may borrow a power tool”' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Suggest a Change' })).toHaveCount(0)
  // Another can still be started, which is not what most would do.
  await expect(page.getByRole('button', { name: 'Suggest Another Change' })).toBeVisible()
  await page.goto(new URL(started).pathname.replace(/\/policies\/.*/, ''))
  await expect(page.getByRole('heading', { name: 'Changing “Who may borrow a power tool”', level: 1 })).toBeVisible()
  await unfold(page, 'About this draft')
  await confirm(page, 'Give Up This Draft')
})

test('what is in force is taken to an AI agent, by any member', async ({ browser }) => {
  const kim = await signIn(browser, 'kim-1@example.com')
  await kim.goto('/policies/who-may-borrow-a-power-tool')
  await kim.getByRole('link', { name: 'Ask an AI Agent', exact: true }).click()
  await expect(kim.getByRole('heading', { name: 'Ask an AI agent about “Who may borrow a power tool”', level: 1 })).toBeVisible()
  const prompt = await copying(kim, 'Copy the Prompt')
  expect(prompt).toContain('In force: version 2')
  expect(prompt).toContain('package handbook["maple-street-garden"].policies["who-may-borrow-a-power-tool"]')
  expect(prompt).toContain('I am asking about "Who may borrow a power tool"')
  // Who wrote or approved any of it is in no prompt.
  expect(prompt).not.toMatch(/\b(Ana|Sam)\b/)
  const nobody = await (await browser.newContext()).request.get('/ask/prompt')
  expect(nobody.status()).toBe(401)
})

test('it prints, and is written as files', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await page.goto('/print/all')
  await expect(page.getByRole('heading', { name: 'Policies and Procedures of Maple Street Garden', level: 1 })).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button', { name: 'Print This' })).toBeHidden()
  await expect(page.getByRole('navigation', { name: 'Procedures', exact: true })).toBeHidden()
  await expect(page.getByText('(a)').or(page.getByText("the neighbor's age is at least 16 years")).first()).toBeVisible()

  const out = path.join(ROOT, 'e2e/.data/export')
  rmSync(out, { recursive: true, force: true })
  execFileSync('node', ['lib/cli.ts', 'handbook', 'export', '--out', out, '--tenant', 'localhost'], {
    cwd: ROOT,
    env: {
      ...process.env,
      FG_PROCEDURE_DATA_DIR: 'e2e/.data',
      FG_PROCEDURE_EMBEDDED_DATABASE_PORT: '54430',
      FG_PROCEDURE_EMBEDDED_S3_PORT: '54431',
    },
  })
  // Each policy in its chapter's folder: its words, and beside them its Rego and its examples as tests.
  const policy = path.join(out, 'executive/how-we-do-things/who-may-borrow-a-power-tool')
  expect(readFileSync(path.join(policy, 'page.md'), 'utf8')).toMatch(/^# Policy 1\.1: Who may borrow a power tool\n/)
  expect(readFileSync(path.join(policy, 'who-may-borrow-a-power-tool.rego'), 'utf8')).toContain('#     kind: "permission"')
  expect(existsSync(path.join(policy, 'who-may-borrow-a-power-tool_test.rego'))).toBe(true)
})

test('somebody with an account who is not a member reads nothing, and is told how to come in', async ({ browser }) => {
  const guest = await signIn(browser, 'guest-1@example.com', 'This is for members')
  await expect(guest.getByText('guest-1@example.com')).toBeVisible()
  await expect(guest.getByRole('link', { name: 'Check Again' })).toBeVisible()
  await expect(guest.getByRole('navigation').getByRole('link', { name: 'Drafts' })).toHaveCount(0)
  for (const page of ['/procedures', '/bylaws', '/drafts', '/versions', '/policies/who-may-borrow-a-power-tool', '/print/bylaws']) {
    await guest.goto(page)
    await expect(guest).toHaveURL(/:3140\/$/)
    await expect(guest.getByRole('heading', { name: 'This is for members', level: 1 })).toBeVisible()
  }
  // The page they came for is where having it looked at again takes them, once they are a member.
  await expect(guest.getByText('It takes you on to the page you came for.')).toBeVisible()
  await expect(guest.getByRole('link', { name: 'Check Again' })).toHaveAttribute('href', /returnTo=%2Fprint%2Fbylaws/)
  for (const file of ['/ask/prompt', '/api/v1alpha1/policies', '/api/v1alpha1/handbooks/current', '/api/v1alpha1/revisions/current/bundle']) {
    expect((await guest.request.get(file)).status(), file).toBe(401)
  }
  // They came with the wrong account, say: the way out is where it always is.
  await guest.getByRole('button', { name: 'Account' }).click()
  await expect(guest.getByRole('button', { name: 'Sign Out' })).toBeVisible()
})

test('an advisor reads what members read and starts drafts, until what they are changes', async ({ browser, request }) => {
  const ada = await signIn(browser, 'ada-1@example.com')
  await expect(ada.getByText("You're an advisor here", { exact: false })).toBeVisible()
  await ada.goto('/policies/who-may-borrow-a-power-tool')
  await expect(ada.getByRole('heading', { name: 'Who may borrow a power tool', level: 1 })).toBeVisible()
  await ada.goto('/drafts')
  await ada.getByLabel('What is it about?').fill('A better tool shed')
  await ada.keyboard.press('Tab')
  await ada.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(ada.getByRole('heading', { name: 'A better tool shed', level: 1 })).toBeVisible()

  // They start no group of their own, and every member can see that they read all of this.
  await ada.goto('/structure')
  await expect(ada.getByText("You're an advisor here", { exact: false })).toBeVisible()
  await expect(ada.getByRole('button', { name: 'Start It' })).toHaveCount(0)
  const kim = await signIn(browser, 'kim-1@example.com')
  await kim.goto('/structure')
  await expect(kim.locator('section').filter({ has: kim.getByRole('heading', { name: 'Advisors', exact: true }) })).toContainText('Ada')

  expect((await request.post(`${MOCK_ID}/members/test/changed`, { data: 'ada-1@example.com', headers: { 'content-type': 'text/plain' } })).status()).toBe(200)
  await ada.goto('/')
  await expect(ada.getByRole('link', { name: 'Sign In' })).toBeVisible()
  await kim.reload()
  await expect(kim.getByRole('heading', { name: 'Advisors', exact: true })).toHaveCount(0)
})

test('a member works on a draft once it is given to the membership', async ({ browser }) => {
  const lee = await signIn(browser, 'lee-1@example.com')
  await lee.goto('/drafts')
  await lee.getByLabel('What is it about?').fill('Who we are')
  // Past what it suggests.
  await lee.keyboard.press('Tab')
  await unfold(lee, 'Why, and who is working on it')
  await lee.getByRole('checkbox', { name: 'Everyone who votes' }).click()
  await lee.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(lee.getByRole('heading', { name: 'Who we are', level: 1 })).toBeVisible()
  const bylaws = `${new URL(lee.url()).pathname}/bylaws`

  const kim = await signIn(browser, 'kim-1@example.com')
  await kim.goto(bylaws)
  await press(kim, 'Add an Article')
  await kim.getByLabel('Title', { exact: true }).fill('Members')
  await press(kim, 'Add a Section')
  await kim.getByLabel('Section 1.1').fill('Who we are')
  await kim.getByLabel('In your words').fill('Anyone who gardens here.')
  await press(kim, 'Save')
  await expect(kim.getByRole('complementary')).toContainText('Anyone who gardens here.')

  await kim.goto(bylaws.replace('/bylaws', ''))
  await saveVersion(kim, 'Who we are')
  await kim.getByRole('radio', { name: 'Everyone who votes' }).click()
  await press(kim, 'Save a Version')
  await expect(kim.getByText(/^Kim saved a version for everyone who votes/)).toBeVisible()
  await press(kim, 'Send It for Review')
  await expect(kim.getByText('A vote at a meeting, since it changes the bylaws')).toBeVisible()
})

test('a group that comes after starts from what is here, and a local one follows it', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  const sent = await page.request.get('/api/v1alpha1/handbooks/1', { headers: { authorization: 'Bearer e2e-api-token' } })
  const theirs = (await sent.json()) as { spec: { organization: { name: string } } }
  theirs.spec.organization.name = 'Global Garden'

  await page.goto('/drafts')
  await page.getByLabel('What is it about?').fill('Our parent organization')
  // Past what it suggests.
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Our parent organization', level: 1 })).toBeVisible()
  const at = new URL(page.url()).pathname
  await page.goto(`${at}/inherit`)
  const bring = async (name: string, body: string) => {
    await page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) })
    await page.getByRole('radio', { name: /Our parent organization/ }).click()
    await press(page, 'Bring Them In')
  }
  await bring('notes.json', '{"kind":"Notes"}')
  await expect(page.getByText('That is not a file of documents this can read.')).toBeVisible()
  await bring('global.json', JSON.stringify(theirs))
  await expect(page.getByRole('heading', { name: 'Global Garden' })).toBeVisible()

  // Theirs to say, and so read here and not written.
  await page.goto(`${at}/policies/global-garden-who-may-borrow-a-power-tool`)
  await expect(page.getByText('This is Global Garden’s').or(page.getByText("This is Global Garden's"))).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)
  await press(page, 'Make It Ours')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
})

test('positions are there without anybody in them, and an example comes in whole', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await page.goto('/drafts')
  await page.getByLabel('What is it about?').fill('Who does what')
  // Past what it suggests.
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Who does what', level: 1 })).toBeVisible()
  const at = new URL(page.url()).pathname
  await page.goto(`${at}/structure`)
  await page.getByLabel('New committee').fill('Tool Committee')
  await press(page, 'Add a Committee')
  // It opens, with the cursor in it, to be gone on with. Its head came with it, and is a line among the positions.
  await expect(page.locator(':focus')).toHaveValue('Tool Committee')
  await expect(page.getByLabel('Title')).toHaveValue('Tool Committee Head')
  await expect(page.getByRole('button', { name: /^Tool Committee Head/ })).toHaveAttribute('aria-expanded', 'false')
  // One that is kept before the others opens where it is kept, and what was open stays open.
  await page.getByLabel('New position').fill('Chair')
  await press(page, 'Add a Position')
  await expect(page.locator(':focus')).toHaveValue('Chair')
  await expect(page.getByRole('button', { name: /^Chair/ })).toHaveAttribute('aria-expanded', 'true')
  // Nothing to add is nothing added, and says only that the rest was saved.
  await press(page, 'Add a Position')
  await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible()
  await page.getByLabel('What does it handle?').fill('Keeps the tool shed')
  // The chair's, which is the one that is open. What is ticked and saved shows as it was saved.
  const sits = page.getByRole('checkbox', { name: 'Tool Committee', exact: true })
  await sits.click()
  await press(page, 'Save')
  await expect(sits).toBeChecked()
  // A row that is closed opens when something in it cannot be sent: here half a date, in a task force's row.
  await page.getByLabel('New committee').fill('Shed Task Force')
  await press(page, 'Add a Committee')
  const force = page.locator('[data-row="shed-task-force"]')
  await force.getByRole('combobox', { name: 'What kind is it?' }).click()
  await page.getByRole('option', { name: /task force$/ }).first().click()
  await settled(page)
  const reports = force.getByLabel('When does it report by?')
  await reports.pressSequentially('12')
  const row = force.getByRole('button', { name: /^Shed Task Force/ })
  await row.click()
  await expect(row).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Save', exact: true }).first().click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  await expect(reports).toBeFocused()
  await reports.fill('2027-06-30')
  await press(page, 'Save')
  // Without JavaScript nothing opens a fold: what is in each is in view, to be read, filled in and sent.
  const plain = await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() })
  const unscripted = await plain.newPage()
  await unscripted.goto(`${at}/structure`)
  await expect(unscripted.locator('input[value="Tool Committee Head"]')).toBeVisible()
  await expect(unscripted.locator('textarea[name$=".handles"]').first()).toBeVisible()
  await plain.close()

  // Tools are for other groups than the one this said it was, earlier: last, and still there.
  await page.goto(`${at}/starters`)
  await unfold(page, 'For other kinds of groups')
  await page.getByRole('link', { name: 'Borrowing tools' }).click()
  await page.getByLabel('How many tools can someone have at once?').fill('2')
  await press(page, 'Write It From These Answers')
  await expect(page.getByRole('heading', { name: 'Written down' })).toBeVisible()
  // Asked again, it has what they said.
  await page.goto(`${at}/starters/tools`)
  await expect(page.getByLabel('How many tools can someone have at once?')).toHaveValue('2')
  await page.goto(`${at}/starters`)
  await unfold(page, 'For other kinds of groups')
  await expect(page.getByRole('listitem').filter({ hasText: 'Borrowing tools' }).getByText('In this draft')).toBeVisible()
  await page.goto(`${at}/policies/borrowing-a-tool`)
  await expect(page.getByRole('link', { name: 'Change your answers instead' })).toBeVisible()
  await unfold(page, 'Examples')
  await expect(page.getByText('As it should be').first()).toBeVisible()
  await expect(page.getByText('The policy disagrees')).toHaveCount(0)
})

test('a draft starts from what its title is about, and checks it off', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await page.goto('/drafts')
  // Offered before anything is typed, and then by what is.
  await expect(page.getByRole('button', { name: 'Start With This' }).first()).toBeVisible()
  await page.getByLabel('What is it about?').pressSequentially('elected')
  await page.getByRole('listitem').filter({ hasText: 'Electing officers' }).getByRole('button', { name: 'Start With This' }).click()

  // Its questions, answered already the way Robert's Rules has them, and marked so.
  await expect(page).toHaveURL(/\/checklist\/electing$/)
  const at = new URL(page.url()).pathname.replace(/\/checklist\/electing$/, '')
  await expect(page.getByRole('radio', { name: /^On paper, in secret Robert's Rules/ })).toBeChecked()
  await pick(page, 'In which month are officers elected?', 'March')
  await press(page, 'Write It From These Answers')
  await expect(page.getByRole('heading', { name: 'What your bylaws say' })).toBeVisible()
  await expect(page.getByText('The officers are elected at the members’ meeting in March, which is the annual meeting.')).toBeVisible()

  // Back on the draft, what it changes of what is in force is a press away, before anything is saved.
  await page.goto(at)
  await page.getByRole('link', { name: 'See What It Changes' }).click()
  await expect(page.getByRole('heading', { name: 'What it changes', level: 1 })).toBeVisible()
  await expect(page.getByText('The officers are elected at the members’ meeting in March').first()).toBeVisible()

  await page.goto(`${at}/checklist`)
  await expect(page.getByRole('listitem').filter({ hasText: 'Electing officers' }).last().getByText('Being drafted, not yet adopted:')).toBeAttached()
  // By the answers that are picked already, and by saying the group does without it.
  await page.getByRole('link', { name: 'Keeping records' }).click()
  await press(page, 'Write It From These Answers')
  await expect(page.getByRole('heading', { name: 'Written down' })).toBeVisible()
  await page.goto(`${at}/checklist/committees`)
  await unfold(page, 'Our group does without this')
  await page.getByRole('button', { name: 'We Do Not Need This' }).click()
  await expect(page).toHaveURL(new RegExp(`${at}/checklist$`))
  await expect(page.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Committees', exact: true }) }).last().getByText('Not needed:')).toBeAttached()

  // What it asks of the groups that follow it.
  await page.goto(`${at}/local`)
  await page.getByLabel('What should they settle?').fill('Spring cleanup')
  await press(page, 'Add to the List')
  await expect(page.getByLabel('What should they settle?').first()).toHaveValue('Spring cleanup')

  await page.goto(at)
  await saveVersion(page, 'How officers are elected')
  await press(page, 'Save a Version')
  await expect(page.getByText('Every check passes')).toBeVisible()
})

test('the checklist leads the overview, and an answer there starts the draft', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await expect(page.getByRole('heading', { name: 'Checklist' })).toBeVisible()
  // Nothing in the bylaws is in force; what drafts have settled is being drafted.
  const milestone = (title: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
  await expect(milestone('A small group').getByRole('meter')).toHaveAttribute('aria-valuetext', /^0 of \d+, \d+ being drafted$/)
  // What a draft has settled already is there to go on with, and not to write again.
  const item = (title: string) => page.getByRole('listitem').filter({ has: page.getByRole('link', { name: title, exact: true }) }).last()
  // Named for the item it started from, and then for the next it settled.
  await expect(item('Electing officers')).toContainText('On its way in “Electing officers and keeping records”')
  // The milestone the group is on is open, and those to come are a press away, each under what it is called.
  await expect(page.getByRole('link', { name: 'Committees', exact: true })).toHaveCount(0)
  await milestone('Sharing out the work').getByRole('button', { name: /^\d+ things/ }).click()
  await expect(item('Committees')).not.toContainText('On its way')

  await milestone('Looking after each other').getByRole('button', { name: /^\d+ things/ }).click()
  await page.getByRole('link', { name: 'Grievances' }).click()
  await expect(page).toHaveURL(/\/drafts\/new\/grievances$/)
  await expect(page.getByRole('link', { name: 'Checklist' }).first()).toBeVisible()
  await press(page, 'Write It From These Answers')
  await expect(page).toHaveURL(/\/drafts\/[0-9a-f]+\/checklist\/grievances$/)
  await expect(page.getByRole('heading', { name: 'What your bylaws say' })).toBeVisible()
  await page.goto('/checklist')
  // Named for what its answers settled: the procedure for a complaint comes with them.
  await expect(page.getByRole('listitem').filter({ hasText: 'What happens when one member has a complaint' }).last()).toContainText('On its way in “Grievances and handling a complaint”')

  // A member who is in no group that works on it is sent back from its editor, to read it.
  const grievances = await page.getByRole('listitem').filter({ hasText: 'What happens when one member has a complaint' }).last().getByRole('link').first().getAttribute('href')
  const draft = grievances!.replace(/^(\/drafts\/[0-9a-f]+).*$/, '$1')
  const kim = await signIn(browser, 'kim-1@example.com')
  await kim.goto(`${draft}/bylaws`)
  await expect(kim).toHaveURL(new RegExp(`${draft}$`))
  await expect(kim.getByRole('button', { name: /^Write by hand/ })).toHaveCount(0)
})

test('a board is asked about only where there is one, and is a body of its own', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await page.goto('/drafts/new/leading')
  await expect(page.getByLabel('What is the board called?')).toHaveCount(0)
  await page.getByRole('radio', { name: /^A board of directors, with an executive committee/ }).click()
  await page.getByLabel('What is the board called?').fill('Board of Trustees')
  await press(page, 'Write It From These Answers')
  await expect(page.getByText(/acts for the Board of Trustees between the board’s own meetings/)).toBeVisible()
  const at = new URL(page.url()).pathname.replace(/\/checklist.*/, '')
  await page.goto(`${at}/structure`)
  await page.getByLabel('New committee').fill('Audit Committee')
  await press(page, 'Add a Committee')
  const kind = page.getByRole('combobox', { name: 'What kind is it?' }).last()
  await kind.click()
  await page.getByRole('option', { name: 'Board committee', exact: true }).click()
  await expect(kind).toHaveText('Board committee')
  await page.reload()
  // Said, it is a line that says so, with the rest of it folded under.
  await unfold(page, 'Audit Committee(?! Head)')
  await expect(page.getByRole('combobox', { name: 'What kind is it?' }).last()).toHaveText('Board committee')
  // Promoting is for development, and this is a build.
  expect((await page.goto('/drafts/promote'))?.status()).toBe(404)
})

test('a rule in force is found by what somebody types, and a link to it still answers once it is taken out', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto('/drafts')
  await ana.getByLabel('What is it about?').fill('No more lending of power tools')
  await expect(ana.getByRole('heading', { name: 'You have this already' })).toBeVisible()
  await press(ana, 'Change This')
  await expect(ana).toHaveURL(/\/drafts\/[0-9a-f]+\/(policies|procedures)\//)
  const at = new URL(ana.url()).pathname.replace(/\/(policies|procedures)\/.*/, '')

  // What it is about leads, and not the list of what a group could write.
  await ana.goto(at)
  await expect(ana.getByText('Nothing is changed yet.')).toBeVisible()
  await expect(ana.getByRole('heading', { name: 'Checklist', exact: true })).toHaveCount(0)
  await expect(ana.getByRole('link', { name: /^Change “/ })).toBeVisible()

  await ana.goto(`${at}/policies/who-may-borrow-a-power-tool`)
  await confirm(ana, 'Delete This Policy', 'Delete It')
  await ana.goto(at)
  await expect(ana.getByRole('listitem').filter({ hasText: 'Who may borrow a power tool' })).toContainText('Removed')
  await press(ana, 'Send It for Review')
  const sam = await signIn(browser, SAM)
  await sam.goto(at)
  await press(sam, 'Approve')
  await confirm(sam, 'Adopt It')

  // Each procedure is a page of its own too, to work from and to keep up to date.
  await sam.goto('/procedures')
  await sam.getByRole('main').getByRole('link', { name: 'Someone borrows a tool' }).last().click()
  await expect(sam.getByRole('heading', { name: 'Someone borrows a tool', level: 1 })).toBeVisible()
  await expect(sam.getByRole('button', { name: 'Suggest a Change' })).toBeVisible()

  await sam.goto('/policies/who-may-borrow-a-power-tool')
  await expect(sam.getByText('No longer in force')).toBeVisible()
  await expect(sam.getByText(/It was taken out on .*, in version \d+: “No more lending of power tools”\./)).toBeVisible()
  await expect(sam.getByRole('heading', { name: 'What it said' })).toBeVisible()
  // And one there never was says where the rest is.
  expect((await sam.goto('/policies/nothing-like-this'))?.status()).toBe(404)
  await expect(sam.getByRole('heading', { name: 'There is nothing here' })).toBeVisible()
  await expect(sam.getByRole('main').getByRole('link', { name: 'Policies and Procedures' })).toBeVisible()
})

test('an agreement binds another organization once both have signed it, and is kept as a PDF', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto('/drafts')
  await ana.getByLabel('What is it about?').fill('Oak Street Garden joins us')
  // Past what it suggests.
  await ana.keyboard.press('Tab')
  await ana.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(ana).toHaveURL(/\/drafts\/[0-9a-f]+/)
  const at = new URL(ana.url()).pathname.match(/^\/drafts\/[0-9a-f]+/)![0]

  // Who they are to the group, and then what they keep to: neither changes what the bylaws say.
  await ana.goto(`${at}/affiliates`)
  await ana.getByLabel("The organization's name").fill('Oak Street Garden')
  await press(ana, 'Add an Organization')
  // What it is to the group is folded away until there is something it can be: the only thing there is, it is.
  await unfold(ana, 'What a group can be to you')
  await ana.getByLabel('What is one called?').fill('Partner')
  await press(ana, 'Add It')
  await expect(ana.getByRole('checkbox', { name: 'Partner' })).toBeChecked()
  await press(ana, 'Save')
  await pick(ana, 'With whom?', 'Oak Street Garden')
  await pick(ana, 'What do they agree to follow?', 'Bylaws')
  await ana.getByRole('button', { name: 'Write an Agreement' }).click()
  await expect(ana).toHaveURL(/\/policies\/oak-street-garden-bylaws$/)
  await ana.goto(at)
  await press(ana, 'Send It for Review')
  const sam = await signIn(browser, SAM)
  await sam.goto(at)
  await press(sam, 'Approve')
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()

  const binding = '/policies/oak-street-garden-bylaws'
  await sam.goto(binding)
  await expect(sam.getByText('Agreed to, and not in effect yet')).toBeVisible()

  // On paper, both of them: Oak Street has no site, and nobody here has signed in who is the one that signs.
  for (const who of ['Sam Reyes', 'Cleo Marsh']) {
    await sam.getByRole('button', { name: 'Write down a paper signature' }).first().click()
    await sam.getByLabel('Who signed it').first().fill(who)
    await sam.getByLabel('The day it was signed').first().fill('2026-12-01')
    await press(sam, 'Save This Signature')
    await expect(sam.getByText(who, { exact: true })).toBeVisible()
  }
  await expect(sam.getByText('Both sides have signed it, as of December 1, 2026.')).toBeVisible()

  await sam.getByRole('link', { name: 'Read or download what was signed' }).click()
  await expect(sam).toHaveURL(new RegExp(`${binding}/signed/1$`))
  const [pdf] = await Promise.all([sam.waitForEvent('download', { timeout: 60_000 }), sam.getByRole('link', { name: 'Download PDF' }).click()])
  expect(pdf.suggestedFilename()).toBe('oak-street-garden-bylaws-1.pdf')
  expect(readFileSync(await pdf.path()).subarray(0, 5).toString()).toBe('%PDF-')
})

test('an app writes a draft for whoever looks after it, once they let it, and they agree to it here', async ({ browser }) => {
  const send = async (page: Page, user: string, asks: string) =>
    (await (await page.request.post(`${MOCK_ID}/members/test/draft`, { data: { user, form: [{ words: 'Welcome.' }, { question: { asks, answer: 'paragraph', required: true } }] } })).json()) as { draft?: { status: { url: string; state: string } }; refused?: string }

  // Nobody else can let it, whatever it asks.
  const ben = await signIn(browser, 'ben-1@example.com')
  await ben.goto('/apps/members?back=/application-form')
  await expect(ben.getByText('Only whoever looks after it, or an officer, can let it write drafts.')).toBeVisible()
  expect(await send(ben, 'ben-1@example.com', 'Why do you want to join?')).toEqual({ refused: 'NotGranted' })

  const ana = await signIn(browser, ANA)
  await ana.goto('/apps/members?back=/application-form')
  await expect(ana.getByRole('heading', { name: 'Let the Members app write drafts for you?', level: 1 })).toBeVisible()
  await ana.getByRole('button', { name: 'Let It Write Drafts' }).click()
  await expect(ana).toHaveURL(`${MOCK_ID}/members/application-form`)

  const { draft } = await send(ana, ANA, 'Why do you want to join?')
  expect(draft?.status.state).toBe('review')
  await ana.goto(draft!.status.url)
  await expect(ana.getByText('Written in Members, where its author let it write drafts.')).toBeVisible()
  const sam = await signIn(browser, SAM)
  await sam.goto(draft!.status.url)
  await press(sam, 'Approve')
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()
  await sam.goto('/policies/membership-application')
  await expect(sam.getByRole('listitem').filter({ hasText: 'Why do you want to join?' }).first()).toBeVisible()

  // Stopped, it writes nothing more.
  await ana.goto('/apps')
  await press(ana, 'Stop Letting It Write Drafts')
  expect(await send(ana, ANA, 'What brings you here?')).toEqual({ refused: 'NotGranted' })
})

test('a committee starts a program of its own, and refers the writing of it to another', async ({ browser }) => {
  const at = (page: Page) => new URL(page.url()).pathname.match(/^\/drafts\/[0-9a-f]+/)![0]
  const ana = await signIn(browser, ANA)
  const sam = await signIn(browser, SAM)
  await ana.goto('/drafts')
  await ana.getByLabel('What is it about?').fill('Two committees to begin with')
  await ana.keyboard.press('Tab')
  await ana.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(ana).toHaveURL(/\/drafts\/[0-9a-f]+/)
  const committees = at(ana)
  await ana.goto(`${committees}/structure`)
  for (const name of ['Events Committee', 'Programs Committee']) {
    await ana.getByLabel('New committee').fill(name)
    await press(ana, 'Add a Committee')
  }
  await ana.goto(committees)
  await press(ana, 'Send It for Review')
  await sam.goto(committees)
  await press(sam, 'Approve')
  // The members create a committee, so it takes their vote.
  await unfold(sam, 'Write down how the vote went')
  await sam.getByLabel('The meeting was on').fill(new Date().toLocaleDateString('en-CA'))
  for (const [label, votes] of [['For', '8'], ['Against', '1'], ['Entitled to vote', '10']]) await sam.getByLabel(label, { exact: true }).fill(votes)
  await press(sam, 'Save the Vote')
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()

  const eve = await signIn(browser, 'eve-1@example.com')
  await eve.getByRole('link', { name: 'Programs', exact: true }).click()
  await expect(eve.getByText('None are written down yet.')).toBeVisible()
  await eve.getByRole('link', { name: 'Start a Program' }).click()
  await expect(eve.getByRole('heading', { name: 'Your programs', level: 1 })).toBeVisible()
  await eve.getByRole('checkbox', { name: 'Live Music' }).click()
  await press(eve, 'Write It From These Answers')
  await expect(eve).toHaveURL(/\/checklist\/your-programs$/)
  await expect(eve.getByRole('heading', { name: '1 program' })).toBeVisible()
  const draft = at(eve)

  // Nobody on the other committee can write in it until it is referred to them.
  const pru = await signIn(browser, 'pru-1@example.com')
  await pru.goto(`${draft}/programs/live-music`)
  await expect(pru).toHaveURL(new RegExp(`${draft}$`))
  await eve.goto(draft)
  await unfold(eve, 'Refer it to another committee')
  await press(eve, 'Refer It')
  await expect(eve.getByText('The Events Committee referred this to the Programs Committee')).toBeVisible()

  await pru.goto('/drafts')
  await expect(pru.getByText('Referred to the Programs Committee')).toBeVisible()
  await pru.goto(`${draft}/programs/live-music`)
  await expect(pru.getByRole('link', { name: 'Change Your Answers' })).toBeVisible()
  await unfold(pru, 'Its name, and who runs it')
  await pru.getByLabel('What is it called?').fill('Music in the Garden')
  await press(pru, 'Save')
  await expect(pru.getByRole('heading', { name: 'Music in the Garden', level: 1 })).toBeVisible()
  await pru.goto(draft)
  await press(pru, 'Send It for Review')

  // It comes back to the committee that referred it; and nobody else, not even an officer, is asked.
  await eve.goto(draft)
  await expect(eve.getByText(/approval from the Events Committee/)).toBeVisible()
  await expect(eve.getByText(/approval from the executive committee/i)).toHaveCount(0)
  await press(eve, 'Approve')
  await ana.goto(draft)
  await confirm(ana, 'Adopt It')
  await expect(ana.getByText('This was adopted')).toBeVisible()

  // For every member to read, beside the rest and by itself.
  const kim = await signIn(browser, 'kim-1@example.com')
  await kim.goto('/programs')
  await expect(kim.getByText('Run by the Events Committee · Held every month from May to October')).toBeVisible()
  await kim.getByRole('link', { name: 'Music in the Garden' }).click()
  await expect(kim).toHaveURL(/\/programs\/live-music$/)
  await expect(kim.getByRole('link', { name: 'Holding a concert' })).toBeVisible()
  await expect(kim.getByRole('button', { name: 'Suggest a Change' })).toBeVisible()
  await kim.goto('/print/chapters/live-music')
  await expect(kim.getByRole('heading', { level: 1 })).toContainText('Music in the Garden')

  // Over, with everything it ran by.
  await eve.goto('/programs/live-music')
  await eve.getByRole('button', { name: 'Suggest a Change' }).click()
  await expect(eve).toHaveURL(/\/drafts\/[0-9a-f]+\/programs\/live-music$/)
  await unfold(eve, 'End it')
  await eve.getByRole('button', { name: 'End Music in the Garden' }).click()
  await eve.getByRole('alertdialog').getByRole('button', { name: 'End Music in the Garden' }).click()
  await expect(eve).toHaveURL(/\/drafts\/[0-9a-f]+$/)
  await expect(eve.getByRole('listitem').filter({ hasText: 'Holding a concert' })).toBeVisible()
})
