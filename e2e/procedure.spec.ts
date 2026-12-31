import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type Browser, type Locator, type Page, type Request } from '@playwright/test'
import pg from 'pg'
import { EXAMPLE } from '../lib/agent/format.ts'
import { dayOf } from '../lib/handbook/dates.ts'
import { MOCK_ID, signInOn } from './sign-in.ts'

/**
 * A group writing its documents from nothing, in order: each test goes on
 * from what the one before it left in force.
 */
test.describe.configure({ mode: 'serial' })

const ROOT = path.resolve(import.meta.dirname, '..')
/** The first officers: the mock id service gives them the `officers` role. */
const ANA = 'ana-1@example.com'
const SAM = 'sam-1@example.com'
/** By the group's own calendar, which can be a day from this computer's. */
const today = () => dayOf({}, new Date())

/** What a page threw while anybody was on it: a page that React had to draw again because what the server sent was not what it made, say. */
const thrown: string[] = []
test.afterEach(() => {
  expect(thrown.splice(0)).toEqual([])
})

/** Sign in through the mock id service's development screens, to the overview, or whatever they are shown in its place. */
const signIn = async (browser: Browser, email: string, heading = 'Overview'): Promise<Page> => {
  const page = await (await browser.newContext()).newPage()
  page.on('pageerror', (error) => thrown.push(`${new URL(page.url()).pathname}: ${error.message}`))
  return signInOn(page, email, heading)
}

/** Press a button that changes the page it is on, and wait for what it did. */
const press = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).first().click()
  await settled(page)
}
/** Once the page has drawn what a press did to it: or is another by now, which is that too. */
const drawn = (page: Page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))).catch(() => {})
/** Once it has stopped scrolling. */
const atRest = async (page: Page) => {
  let at = -1
  await expect(async () => {
    const was = at
    at = await page.evaluate(() => window.scrollY)
    expect(at).toBe(was)
  }).toPass({ intervals: [150] })
}
const settled = async (page: Page) => {
  // The form is inert while its action runs, and has what it did once it is not.
  await drawn(page)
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
  // A list that is still closing has the same options as the next one.
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await settled(page)
}

/** Open what is folded away, by the start of what it says. */
const unfold = async (page: Page, name: string) => {
  const trigger = page.getByRole('button', { name: new RegExp(`^${name}`) }).first()
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
  // It grows as it opens: what is in it is pressed for certain once it has stopped, and may be cut off before.
  const height = () => trigger.evaluate((button) => document.getElementById(button.getAttribute('aria-controls') ?? '')?.getBoundingClientRect().height ?? 0)
  let was = 0
  await expect(async () => {
    const before = was
    was = await height()
    expect(was > 0 && was === before).toBe(true)
  }).toPass({ intervals: [50] })
}
/** Go to another part of a draft's page, by what its tab says. */
const part = (page: Page, name: 'Overview' | 'Changes' | 'History') => page.getByRole('tab', { name, exact: true }).click()
/** Go to what is done to a draft itself, which has a page of its own. */
const settings = async (page: Page) => {
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
}
/** Agree to it, at the end of all it changes, and go back to what that leaves to do. */
const approve = async (page: Page) => {
  await part(page, 'Changes')
  await press(page, 'Approve')
  await part(page, 'Overview')
}
/** Say something of all of it, and no more than that: the last button there, after the one for some of its words. */
const say = async (page: Page) => {
  await page.locator('#changes').getByRole('button', { name: 'Comment', exact: true }).last().click()
  await settled(page)
}
/** Save a version by hand, which sending a draft does by itself. */
const saveVersion = async (page: Page, message: string) => {
  await part(page, 'History')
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
  await expect(page.locator('main').getByText('Something in it has to be put right first.')).toBeVisible()
  await page.getByRole('link', { name: 'Who approves spending' }).first().click()
  await press(page, 'Yes, That Is What We Mean')
  await expect(page.getByText('come out another way now')).toHaveCount(0)

  // Tried out, a policy asks for what every policy behind it has to know, and says what each of them said.
  await page.goto(`${at}/policies/who-may-vote`)
  await unfold(page, 'Try it')
  const dues = page.getByRole('group', { name: 'To know: A member in good standing' })
  await expect(dues.getByText("The member has paid what is due so far of this year's dues")).toBeVisible()
  await dues.getByRole('radio', { name: 'No' }).click()
  await page.getByRole('button', { name: 'See the Answer' }).click()
  await expect(page.getByRole('status').getByText('A member in good standing: No.')).toBeVisible()
  await expect(page.getByRole('status').getByText("What is due so far of this year's dues is not paid yet.")).toBeVisible()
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
  await expect(page.getByRole('heading', { name: 'Not ready to adopt yet' })).toBeVisible()
  await expect(page.getByText('A vote at a meeting, since it changes the bylaws')).toBeVisible()
  // How the bylaws change from then on is decided with them, and is there to read before anybody votes.
  await part(page, 'Changes')
  await expect(page.locator('#changes').getByRole('heading', { name: /^How the bylaws change/ })).toHaveCount(1)
  await expect(page.locator('#changes').getByText(/^This is for every change once these bylaws are adopted\. A change is in front of the members for 14 days before they vote\./)).toBeVisible()
  await settings(page)
  await unfold(page, 'Take it out of review')
  await confirm(page, 'Take It Out of Review')
  await settings(page)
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
  await expect(page.getByText('The directors meet on the first Tuesday of every month, from 6:30 p.m. to 7:30 p.m.').first()).toBeVisible()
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
  await settings(page)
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
  await settings(page)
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
  await expect(page.locator('main').getByText('What your agent gave back does not fit in the draft')).toBeVisible()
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
  await page.getByRole('link', { name: 'One inconsistency to resolve' }).click()
  await expect(page.getByRole('heading', { name: 'Inconsistencies to resolve', level: 1 })).toBeVisible()
  await expect(page.getByText('Is it two tools at once, or three?')).toBeVisible()
  await expect(page.getByText('The policy keeps to two.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Who may borrow a power tool' })).toHaveAttribute('href', /\/policies\/who-may-borrow-a-power-tool$/)
  await press(page, 'Mark It Resolved')
  await expect(page.getByText('Nothing to resolve.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'How many tools at once' })).toHaveCount(0)
  await page.goto(at)
  await expect(page.getByRole('link', { name: 'One inconsistency to resolve' })).toHaveCount(0)

  // What it brought in is what is in this draft: listed once, with no list to check it against.
  await expect(page.getByRole('link', { name: 'Borrowing a power tool' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Use an AI agent' })).toBeVisible()
  await settings(page)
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
  await expect(page.locator('main').getByText('Something in it has to be put right first.')).toBeVisible()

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
  await expect(ana.getByRole('heading', { name: 'Not ready to adopt yet' })).toBeVisible()
  await expect(ana.getByRole('button', { name: 'Adopt It' })).toHaveCount(0)

  const sam = await signIn(browser, SAM)
  await sam.goto(draft)
  await approve(sam)
  await expect(sam.getByRole('heading', { name: 'Ready to adopt', exact: true })).toBeVisible()
  await sam.getByRole('link', { name: 'One person has said what they think, and nobody asks for changes' }).click()
  await expect(sam.getByText('Sam approved it')).toBeVisible()
  // After it was sent, which nobody is kept as having done.
  await expect(sam.locator('section').filter({ has: sam.getByRole('heading', { name: 'What people said' }) }).getByRole('listitem')).toHaveText([/^Sam approved it/, /^Sent for review/])
  await part(sam, 'Overview')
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
  await approve(sam)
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
  await settings(page)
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
  // What is in it, at the front of it, since a list to find the way on a screen is on no paper.
  await expect(page.getByRole('navigation', { name: /^Contents/ }).getByRole('link', { name: 'Someone borrows a tool' })).toBeVisible()
  await expect(page.getByText('(a)').or(page.getByText("the neighbor's age is at least 16 years")).first()).toBeVisible()

  const out = path.join(ROOT, 'e2e/.data/export')
  rmSync(out, { recursive: true, force: true })
  execFileSync('node', ['lib/cli.ts', 'handbook', 'export', '--out', out, '--tenant', 'localhost'], {
    cwd: ROOT,
    env: {
      ...process.env,
      FG_PROCEDURE_DATA_DIR: 'e2e/.data',
      FG_PROCEDURE_EMBEDDED_DATABASE_PORT: '30430',
      FG_PROCEDURE_EMBEDDED_S3_PORT: '30431',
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
  await expect(ada.getByRole('heading', { name: "You're not signed in", level: 1 })).toBeVisible()
  await expect(ada.getByText('You were signed out while you were signing in.')).toBeVisible()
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
  await part(kim, 'Overview')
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
  await expect(page.locator('main').getByText('That is not a file of documents this can read.')).toBeVisible()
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
  await part(page, 'Changes')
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
  await approve(sam)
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
  await approve(sam)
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
  await approve(sam)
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
  await approve(sam)
  // The members create a committee, so it takes their vote.
  await unfold(sam, 'Write down how the vote went')
  await sam.getByLabel('The meeting was on').fill(today())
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
  await settings(eve)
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
  await approve(eve)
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

/**
 * What stands in for a page while it is on its way. This holds the next page
 * back, as a slow connection would, and says that what was there meanwhile is
 * where the page itself puts it. Last, where there is something in force to read.
 */
for (const width of [1500, 1280, 1100, 390]) {
  test(`something like the page asked for is there at once, and nothing moves when it comes, at ${width} px`, async ({ browser }) => {
    const page = await signIn(browser, ANA)
    await page.goto('/drafts')
    // Its title is one line, whatever the width: how many it takes is not known before it is there.
    const draft = (await page.locator('main').getByRole('link', { name: 'Who does what' }).getAttribute('href'))!
    const empty = (await page.locator('main').getByRole('link', { name: 'A better tool shed' }).getAttribute('href'))!
    // And one that was only just started, whose page has one part, and so no tabs.
    const started = page.locator('main').getByRole('link', { name: 'A sign at the gate' })
    if ((await started.count()) === 0) {
      await page.getByLabel('What is it about?').first().fill('A sign at the gate')
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Start It', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'A sign at the gate', level: 1 })).toBeVisible()
      await expect(page.getByRole('tab')).toHaveCount(0)
      await page.goto('/drafts')
    }
    const blank = (await started.getAttribute('href'))!
    await page.setViewportSize({ width, height: 900 })
    // Where each part that can be seen is: the page being left is still there, unseen.
    const places = (to: string) =>
      page.evaluate((whole) => {
        const seen = (element: Element) => getComputedStyle(element).visibility !== 'hidden' && element.getClientRects().length > 0
        const found = (part: string) => [...document.querySelectorAll(part)].find(seen)?.getBoundingClientRect()
        // Of all of them, how wide it is; and of a draft, which has the most in its header, where that ends.
        const header = found('main header:has(h1)')
        return [...['main nav[aria-label="Where this page is"]', 'main h1', 'main h1 + p'].map((part) => found(part)?.top), header?.right, ...(whole ? [header?.bottom, found('main section')?.top] : [])].map((place) => (place === undefined ? null : Math.round(place)))
      }, to === draft || to === blank)
    for (const [from, to] of [
      ['/structure', '/programs'],
      ['/versions', '/procedures'],
      ['/versions', '/versions/2'],
      ['/procedures', '/policies/leading-live-music'],
      ['/procedures', '/procedures/holding-live-music'],
      // Under others, and always saying the same: as many lines as it takes.
      ['/', '/inconsistencies'],
      ['/drafts', '/drafts/finished'],
      ['/drafts', draft],
      [draft, '/programs'],
      // One that changes nothing yet, as every draft begins.
      ['/drafts', empty],
      ['/drafts', blank],
      // For paper: its own way back, and the button that prints it, over the title.
      ['/procedures', '/print/procedures'],
      // There are none in force: a document with no contents has no line for them.
      ['/', '/bylaws'],
    ]) {
      await page.goto(from)
      let letGo = () => {}
      const held = new Promise<void>((resolve) => (letGo = resolve))
      await page.route(
        () => true,
        async (route) => {
          const { rsc, 'next-router-prefetch': ahead } = route.request().headers()
          if (rsc && !ahead) await held
          await route.continue()
        }
      )
      let link = page.locator(`main a[href="${to}"]`).first()
      if ((await link.count()) === 0) {
        if (width < 1024) await page.getByRole('button', { name: 'Menu' }).click()
        link = (width < 1024 ? page.getByRole('dialog', { name: 'Menu' }) : page.getByRole('navigation', { name: 'Procedures', exact: true })).locator(`a[href="${to}"]`)
      }
      await link.click()
      await expect(page.locator('main [aria-busy=true]')).toHaveCount(1)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      const before = await places(to)
      letGo()
      await expect(page.locator('main [aria-busy=true]')).toHaveCount(0)
      await expect(page).toHaveURL(to)
      expect(await places(to), `${from} to ${to}`).toEqual(before)
      await page.unrouteAll({ behavior: 'wait' })
    }
  })
}

test('a page has as much margin at its start as at its end, and nothing in it runs over the sides of the window', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto('/drafts')
  const draft = (await ana.locator('main').getByRole('link', { name: 'Who does what' }).getAttribute('href'))!
  for (const [width, margin] of [[390, 24], [768, 32], [1100, 40], [1500, 40]] as const) {
    await ana.setViewportSize({ width, height: 900 })
    for (const to of ['/', '/procedures', '/structure', draft, `${draft}/procedures/lending-a-tool`]) {
      await ana.goto(to)
      const [start, end, over] = await ana.evaluate(() => {
        // From the rule beside the sidebar, where there is one, to whatever of the page is widest; and from there to what the bar over it ends at.
        const main = document.querySelector('main')!
        const sidebar = main.previousElementSibling?.getBoundingClientRect()
        const page = main.querySelector('h1')!.closest('header')!.parentElement!.getBoundingClientRect()
        const across = document.documentElement
        const frame = main.parentElement!.getBoundingClientRect()
        return [page.left - (sidebar && sidebar.width > 0 ? sidebar.right + 1 : 0), frame.right - main.getBoundingClientRect().right, across.scrollWidth - across.clientWidth]
      })
      expect(Math.round(start), `${to} at ${width}`).toBe(margin)
      expect(over, `${to} at ${width}`).toBeLessThanOrEqual(0)
      // The contents have a column of their own between the page and that margin, and so has what people say of a draft.
      const column = (to === '/procedures' && width >= 1440) || (to === draft && width >= 1280) ? 240 + margin : 0
      expect(Math.round(end), `${to} at ${width}`).toBe(column + margin)
    }
  }
})

test('what stands in for a draft has the way to its settings only for somebody who has them', async ({ browser }) => {
  for (const [email, has] of [[ANA, true], ['kim-1@example.com', false]] as const) {
    const page = await signIn(browser, email)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/drafts')
    const link = page.locator('main').getByRole('link', { name: 'Who does what' })
    let letGo = () => {}
    const held = new Promise<void>((resolve) => (letGo = resolve))
    await page.route(
      () => true,
      async (route) => {
        const { rsc, 'next-router-prefetch': ahead } = route.request().headers()
        if (rsc && !ahead) await held
        await route.continue()
      }
    )
    await link.click()
    await expect(page.locator('main [aria-busy=true]')).toHaveCount(1)
    const ends = () => page.locator('main header:has(h1)').filter({ visible: true }).evaluate((header) => Math.round(header.getBoundingClientRect().bottom))
    const before = await ends()
    letGo()
    await expect(page.getByRole('heading', { name: 'Who does what', level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Settings', exact: true })).toHaveCount(has ? 1 : 0)
    expect(await ends(), email).toBe(before)
    await page.unrouteAll({ behavior: 'wait' })
  }
})

test('a link to a place in another page arrives at it, by way of what stands in for the page and without JavaScript', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  const off = await (await browser.newContext({ storageState: await ana.context().storageState(), javaScriptEnabled: false })).newPage()
  for (const page of [ana, off]) {
    await page.goto('/policies/leading-live-music')
    // The way back from a rule: its chapter, in the document it is in.
    await page.setViewportSize({ width: 1500, height: 600 })
    await page.getByRole('navigation', { name: 'Where this page is' }).getByRole('link').last().click()
    await expect(page).toHaveURL('/procedures#chapter-live-music')
    await expect(page.locator('#chapter-live-music')).toBeInViewport()
  }
})

test('back is where a link to a place on a page was followed from, whichever page or part of one that was', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.setViewportSize({ width: 1500, height: 900 })
  const beside = ana.getByRole('navigation', { name: 'Procedures', exact: true })
  const title = (name: string) => ana.getByRole('heading', { name, level: 1 })
  const opened = (name: string) => expect(ana.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true')

  await ana.goto('/drafts')
  await ana.locator('main').getByRole('link', { name: 'Who we are' }).click()
  await expect(title('Who we are')).toBeVisible()
  const draft = new URL(ana.url()).pathname
  // Something was adopted since they were run.
  await press(ana, 'Run the Checks')
  await part(ana, 'Changes')
  await ana.getByLabel('What do you think?').fill('It says who we are.')
  await say(ana)
  await part(ana, 'Overview')

  // From a button on it, by way of another page: once is enough.
  await ana.getByRole('link', { name: 'Write Down the Vote' }).click()
  await expect(ana).toHaveURL(`${draft}#vote`)
  await beside.getByRole('link', { name: 'Overview' }).click()
  // There, and not only on the way: Back from the way there is from where they still are.
  await expect(ana).toHaveURL('/')
  await expect(title('Overview')).toBeVisible()
  await ana.goBack()
  await expect(ana).toHaveURL(`${draft}#vote`)
  await expect(title('Who we are')).toBeVisible()
  await expect(ana.locator('#vote')).toBeInViewport()
  await ana.goBack()
  await expect(ana).toHaveURL(draft)
  await expect(title('Who we are')).toBeVisible()

  // From a line that is about something in another part.
  await opened('Overview')
  await ana.getByRole('link', { name: 'One person has said what they think' }).click()
  await opened('History')
  await expect(ana.locator('#said')).toBeInViewport()
  await ana.goBack()
  await expect(ana).toHaveURL(draft)
  await opened('Overview')
  await ana.goForward()
  await opened('History')
  // A place that nothing on the page was pressed for, in the address.
  await ana.goto(draft)
  // Typed once the page is there, as a person would: as the router starts, it puts back the address the page was asked for by.
  await ana.waitForFunction(() => window.history.state !== null)
  await ana.evaluate(() => (window.location.hash = '#said'))
  await opened('History')
  // The same by way of another page, where it opened on that place.
  await beside.getByRole('link', { name: 'Overview' }).click()
  await expect(ana).toHaveURL('/')
  await expect(title('Overview')).toBeVisible()
  await ana.goBack()
  await opened('History')
  await ana.goBack()
  await expect(ana).toHaveURL(draft)
  await opened('Overview')

  // To the part they left, whatever place the address has: come to at one part, and left from another.
  const settle = async () => {
    await ana.getByRole('link', { name: 'Settings', exact: true }).click()
    await expect(title('Settings')).toBeVisible()
  }
  await ana.goto(`${draft}#changes`)
  await opened('Changes')
  await part(ana, 'Overview')
  await settle()
  await ana.goBack()
  await expect(ana).toHaveURL(`${draft}#changes`)
  await opened('Overview')
  // And each place on the way, one after another: from History, and before that from Changes.
  await ana.goto(draft)
  await opened('Overview')
  await part(ana, 'Changes')
  await ana.getByRole('link', { name: /^Comment on/ }).first().press('Enter')
  await ana.getByLabel('Your comment').fill('Who else are we?')
  await press(ana, 'Post Comment')
  await ana.getByRole('complementary').getByRole('link', { name: 'See it in the history' }).click()
  await opened('History')
  await settle()
  await ana.goBack()
  await opened('History')
  await ana.goBack()
  await expect(ana).toHaveURL(draft)
  await opened('Changes')
  // Another picked since is where they are: that they once left from this one is over, however they leave now.
  await part(ana, 'Overview')
  await ana.goForward()
  await opened('History')
  await ana.goBack()
  await expect(ana).toHaveURL(draft)
  await opened('Overview')
  // Asked for again, it is as it was the first time; and nobody has left by opening something on it.
  await ana.reload()
  await opened('Overview')
  await part(ana, 'Changes')
  await ana.getByRole('link', { name: /^Comment on/ }).first().press('Enter')
  await expect(ana.getByRole('complementary')).toBeVisible()
  await ana.keyboard.press('Escape')
  await part(ana, 'Overview')
  await beside.getByRole('link', { name: 'Overview' }).click({ modifiers: ['ControlOrMeta'] })
  expect(await ana.evaluate(() => JSON.stringify(window.history.state))).not.toContain('fgLeftPart')

  // From a document's contents: the column of them, and the line that opens it.
  for (const width of [1500, 1100]) {
    await ana.setViewportSize({ width, height: 900 })
    await ana.goto('/procedures')
    if (width === 1100) await ana.getByRole('button', { name: /^Contents/ }).click()
    await ana.locator('a[href="#pnp-change"]').filter({ visible: true }).first().click()
    await expect(ana).toHaveURL('/procedures#pnp-change')
    await expect(ana.locator('#pnp-change')).toBeInViewport()
    await ana.locator('main a[href="/policies/leading-live-music"]').first().click()
    await expect(ana).toHaveURL('/policies/leading-live-music')
    await expect(title('Who may lead or help at a concert')).toBeVisible()
    await ana.goBack()
    await expect(ana).toHaveURL('/procedures#pnp-change')
    await expect(title('Policies and Procedures')).toBeVisible()
  }

  // A place that is gone to while something else is on its way calls none of it off: a page, or what a form was sent for.
  const slowly = async (isSlow: (request: Request) => boolean, meanwhile: () => Promise<void>) => {
    let letGo = () => {}
    const held = new Promise<void>((resolve) => (letGo = resolve))
    await ana.route(
      () => true,
      async (route) => {
        if (isSlow(route.request())) await held
        await route.continue()
      }
    )
    await meanwhile()
    letGo()
  }
  await ana.setViewportSize({ width: 1500, height: 900 })
  await ana.goto(draft)
  await slowly(
    (request) => request.headers().rsc !== undefined && request.headers()['next-router-prefetch'] === undefined,
    async () => {
      await ana.getByRole('link', { name: 'Read It All' }).click()
      // The page they are leaving is out of reach by now: this is a press that was already on its way.
      await ana.locator('main a[href="#vote"]').first().dispatchEvent('click')
      await expect(ana).toHaveURL(`${draft}#vote`)
    }
  )
  await expect(ana).toHaveURL(`/print/all?draft=${draft.split('/').at(-1)}`)
  await expect(ana.getByRole('button', { name: 'Print This' })).toBeVisible()
  await ana.unrouteAll({ behavior: 'wait' })
  await ana.goto('/drafts')
  await ana.getByLabel('What is it about?').first().fill('A fence around it all')
  await ana.keyboard.press('Escape')
  await slowly(
    (request) => request.method() === 'POST',
    async () => {
      await ana.getByRole('button', { name: 'Start It', exact: true }).click()
      await expect(ana.locator('form[aria-busy=true]')).toHaveCount(1)
      await ana.locator('a[href="#main"]').first().focus()
      await ana.keyboard.press('Enter')
      await expect(ana).toHaveURL('/drafts#main')
    }
  )
  await expect(title('A fence around it all')).toBeVisible()
  await expect(ana).toHaveURL(/\/drafts\/[0-9a-f]+$/)
  await ana.unrouteAll({ behavior: 'wait' })

  // Where there is room, each page over this one is there to go to; and only the nearest where there is not.
  const over = ana.getByRole('navigation', { name: 'Where this page is' }).getByRole('link').filter({ visible: true })
  await ana.setViewportSize({ width: 1500, height: 900 })
  await ana.goto('/policies/leading-live-music')
  await expect(over).toHaveText(['Policies and procedures', 'Music in the Garden'])
  await ana.setViewportSize({ width: 390, height: 900 })
  await expect(over).toHaveCount(1)
})

test('what is next is true of a vote that was lost, of changes somebody asks of their own draft, and of one that was put back as it was', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto('/drafts')
  await ana.locator('main').getByRole('link', { name: 'Who we are' }).click()
  await expect(ana.getByRole('heading', { name: 'Who we are', level: 1 })).toBeVisible()
  const draft = ana.url()
  // Carried, and too soon: another vote, and nothing to change.
  await ana.getByLabel('The meeting was on').fill('2026-12-20')
  await ana.getByLabel('For', { exact: true }).fill('11')
  await ana.getByLabel('Against').fill('0')
  await ana.getByLabel('Entitled to vote').fill('12')
  await press(ana, 'Save the Vote')
  await expect(ana.getByText('It was held before everyone had their notice.')).toBeVisible()
  await expect(ana.getByText('It was not voted down, but that vote does not count')).toBeVisible()
  await expect(ana.getByRole('link', { name: 'Write Down the Vote Again' })).toBeVisible()
  await expect(ana.getByRole('button', { name: 'Take It Out of Review' })).toHaveCount(0)

  await ana.goto(draft)
  await ana.getByLabel('The meeting was on').fill('2026-12-20')
  await ana.getByLabel('For', { exact: true }).fill('2')
  await ana.getByLabel('Against').fill('9')
  await ana.getByLabel('Entitled to vote').fill('12')
  await press(ana, 'Save the Vote')
  await expect(ana.getByRole('link', { name: 'Write Down the Vote Again' })).toBeVisible()
  await expect(ana.getByText('Once the meeting has been held')).toHaveCount(0)
  // Heard as it is seen: what is wrong is in the way, and not still to come.
  const line = (text: string) => ana.getByRole('listitem').filter({ hasText: text }).first()
  await expect(line('2 for, 9 against')).toContainText('In the way:')
  await expect(line('Every check passes')).toContainText('In order:')

  // Whoever is no officer, and works on it, can change it.
  const kim = await signIn(browser, 'kim-1@example.com')
  await kim.goto(draft)
  await expect(kim.getByText('Change it so that more people can agree to it')).toBeVisible()
  await expect(kim.getByRole('button', { name: 'Take It Out of Review' })).toBeVisible()

  await part(ana, 'Changes')
  await ana.getByLabel('What do you think?').fill('Shorter, please.')
  await press(ana, 'Ask for Changes')
  await part(ana, 'Overview')
  await expect(ana.getByRole('link', { name: 'See What Was Said' })).toBeVisible()
  await expect(line('and one asks for changes')).toContainText('In the way:')

  // A change that was saved and then undone leaves a draft of nothing, and the same ways to begin as one that is new.
  await ana.goto('/drafts')
  await ana.locator('main').getByRole('link', { name: 'A better tool shed' }).click()
  await expect(ana.getByRole('heading', { name: 'A better tool shed', level: 1 })).toBeVisible()
  const shed = new URL(ana.url()).pathname
  const call = async (name: string) => {
    await ana.goto(`${shed}/procedures/someone-borrows-a-tool`)
    await unfold(ana, 'Change the steps')
    await ana.locator('main input[name=title]').fill(name)
    await press(ana, 'Save')
    await ana.goto(shed)
  }
  const was = await (async () => {
    await ana.goto(`${shed}/procedures/someone-borrows-a-tool`)
    await unfold(ana, 'Change the steps')
    return ana.locator('main input[name=title]').inputValue()
  })()
  await call('Someone takes a tool home')
  await saveVersion(ana, 'Another name for it')
  await press(ana, 'Save a Version')
  await call(was)
  await expect(ana.getByText('Nothing is changed yet.')).toBeVisible()
  await expect(ana.getByRole('link', { name: /^Change “/ })).toBeVisible()
  await expect(ana.getByRole('link', { name: 'Something has been adopted since' })).toBeVisible()
})

test('a draft that was behind is sent for review, and opens on what is next', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto('/drafts')
  await ana.locator('main').getByRole('link', { name: 'Who does what' }).click()
  await expect(ana.getByRole('heading', { name: 'Who does what', level: 1 })).toBeVisible()
  await ana.getByRole('link', { name: 'Save a Version First' }).click()
  await ana.getByLabel('What changed?').fill('What there is so far')
  await press(ana, 'Save a Version')
  await part(ana, 'Overview')
  await press(ana, 'Catch Up')
  await press(ana, 'Send It for Review')
  await expect(ana.getByRole('heading', { name: 'Not ready to adopt yet' })).toBeVisible()
  await expect(ana.getByRole('tab', { name: 'Overview', exact: true })).toHaveAttribute('aria-selected', 'true')
})

/** The parts a draft's page has, in their order. */
const parts = (page: Page) => page.getByRole('tablist').getByRole('tab').allInnerTexts().then((names) => names.map((name) => name.toLowerCase()))

test('a draft’s page has a part for all that it changes, and where a reviewer says what they think is at the end of it', async ({ browser }) => {
  const sam = await signIn(browser, SAM)
  await sam.goto('/drafts')
  await sam.locator('main').getByRole('link', { name: 'Who does what' }).click()
  await expect(sam.getByRole('heading', { name: 'Who does what', level: 1 })).toBeVisible()
  const draft = new URL(sam.url()).pathname
  expect(await parts(sam)).toEqual(['overview', 'changes', 'history'])
  const title = (name: string) => expect(sam.getByRole('heading', { name, exact: true, level: 2 })).toBeVisible()
  await title('In this draft')
  await expect(sam.getByRole('link', { name: 'See What It Changes' })).toHaveCount(0)
  await expect(sam.getByRole('heading', { name: 'Your review' })).toHaveCount(0)
  // What is next for them is there, and Back is to where they were told so.
  await sam.getByRole('link', { name: 'Give Your Review' }).click()
  await expect(sam.getByRole('tab', { name: 'Changes', exact: true })).toHaveAttribute('aria-selected', 'true')
  await title('Your review')
  await expect(sam.locator('#changes').getByRole('heading', { level: 2 }).last()).toHaveText('Your review')
  await expect(sam.locator('#line-procedures-lending-a-tool-2')).toContainText('A member wants to borrow a tool')
  await sam.goBack()
  await title('In this draft')
  await part(sam, 'History')
  await title('Saved versions')
  // What is done to the draft itself is a page of its own; Back from it is to the part it was opened from, and only then.
  await settings(sam)
  await expect(sam).toHaveURL(`${draft}/settings`)
  await title('About this draft')
  await sam.goBack()
  await title('Saved versions')
  await sam.reload()
  await title('In this draft')

  // All of them fit across a phone, with nothing put away.
  await sam.setViewportSize({ width: 390, height: 844 })
  for (const name of ['Overview', 'Changes', 'History']) await expect(sam.getByRole('tab', { name, exact: true })).toBeInViewport({ ratio: 1 })
  await sam.setViewportSize({ width: 1280, height: 720 })

  // The page that all of it changes had to itself is that part now, and arrives there.
  await sam.goto(`${draft}/changes`)
  await expect(sam).toHaveURL(`${draft}#changes`)
  await title('Your review')

  // One that was adopted has what its version changed, and nothing left to do in it.
  await sam.goto('/drafts/finished')
  await sam.locator('main').getByRole('link', { name: 'Younger borrowers' }).click()
  await expect(sam.getByText('This was adopted')).toBeVisible()
  expect(await parts(sam)).toEqual(['overview', 'changes', 'history'])
  await part(sam, 'Changes')
  await expect(sam.getByRole('heading', { name: /^Who may borrow a power tool/ })).toBeVisible()
  await expect(sam.getByRole('link', { name: /^Comment on/ })).toHaveCount(0)
  // One that took a rule out calls it what it was called.
  await sam.goto('/drafts/finished')
  await sam.locator('main').getByRole('link', { name: 'No more lending of power tools' }).click()
  await expect(sam.getByText('This was adopted')).toBeVisible()
  await part(sam, 'Changes')
  await expect(sam.getByRole('heading', { name: 'Who may borrow a power tool Removed' })).toBeVisible()
  await expect(sam.getByRole('link', { name: 'Settings', exact: true })).toHaveCount(0)
  // Nothing is left to do to the draft itself either: that page says so, and where the draft is.
  await sam.goto(`${new URL(sam.url()).pathname}/settings`)
  await expect(sam.getByText('There is nothing left to do here with this draft.')).toBeVisible()
  await sam.getByRole('main').getByRole('button', { name: 'Go to the Draft' }).or(sam.getByRole('main').getByRole('link', { name: 'Go to the Draft' })).click()
  await expect(sam.getByText('This was adopted')).toBeVisible()
})

/** A line of the procedure that “Who does what” writes, by its number. */
const lent = (page: Page, number: number) => page.locator(`#line-procedures-lending-a-tool-${number}`)
/** The page of that draft. */
const whoDoesWhat = async (page: Page): Promise<string> => {
  await page.goto('/drafts')
  await page.locator('main').getByRole('link', { name: 'Who does what' }).click()
  await expect(page.getByRole('heading', { name: 'Who does what', level: 1 })).toBeVisible()
  return new URL(page.url()).pathname
}
/** Select some words of a line, as a mouse does. */
const selectWords = async (page: Page, number: number, words: string) => {
  await lent(page, number).evaluate((line) => line.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await drawn(page)
  // They can begin on one row and end on the next.
  const [begins, ends] = await lent(page, number)
    .locator('p')
    .evaluate((line, wanted) => {
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const at = (walker.currentNode as Text).data.indexOf(wanted)
        if (at < 0) continue
        const range = document.createRange()
        range.setStart(walker.currentNode, at)
        range.setEnd(walker.currentNode, at + wanted.length)
        const [first, ...rest] = range.getClientRects()
        const last = rest.at(-1) ?? first
        return [first, last].map((rect, at) => ({ x: at === 0 ? rect.left + 1 : rect.right, y: rect.top + rect.height / 2 }))
      }
      throw new Error(`“${wanted}” is not in one piece of the line`)
    }, words)
  await page.mouse.move(begins.x, begins.y)
  await page.mouse.down()
  await page.mouse.move(ends.x, ends.y, { steps: 4 })
  await page.mouse.up()
}
/** What is marked for having been commented on, of what is in view, without what is only read out before it. */
const marked = (page: Page, within = 'main') =>
  page.locator(`${within} mark`).evaluateAll((marks) =>
    marks.flatMap((mark) => {
      const words = [...mark.childNodes].filter((piece) => piece instanceof Text).map((piece) => (piece as Text).data).join('')
      return mark.checkVisibility({ checkVisibilityCSS: true }) ? [words] : []
    })
  )
/** Press the words that somebody commented on. */
const pressMark = async (page: Page, words: string) => {
  const mark = page.locator('#changes mark').filter({ hasText: words }).first()
  await mark.evaluate((there) => there.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await mark.click()
}
/** The row over what a draft changes, and its button for the words that are selected; and the panel beside the page. */
const commenting = (page: Page) => {
  const tools = page.getByRole('toolbar', { name: 'Selected words', includeHidden: true })
  return { tools, comment: tools.getByRole('button', { name: 'Comment', exact: true, includeHidden: true }), panel: page.getByRole('complementary') }
}
/** Where each paragraph of what it changes is on the page. */
const paragraphs = (page: Page) => page.locator('#changes [id^=line-]').evaluateAll((lines) => lines.map((line) => Math.round(line.getBoundingClientRect().top + window.scrollY)))

test('without JavaScript people comment on a paragraph from a page of its own, and answer and settle it in the history', async ({ browser }) => {
  const sam = await signIn(browser, SAM)
  const draft = await whoDoesWhat(sam)
  const off = await (await browser.newContext({ storageState: await sam.context().storageState(), javaScriptEnabled: false })).newPage()
  await off.goto(draft)
  await expect(off.getByText('To comment on a paragraph, press the button beside it.')).toBeVisible()
  await expect(commenting(off).tools).toBeHidden()
  await lent(off, 2).getByRole('link', { name: /^Comment on “Starts when/ }).click()
  await expect(off).toHaveURL(`${draft}/changes/procedures/lending-a-tool/2`)
  await expect(off.locator('main mark')).toHaveText('What the comment is about: Starts when: A member wants to borrow a tool')
  await expect(off.getByText('1. The member asks a key holder').first()).toBeVisible()
  // Nothing was written, which it says.
  await off.getByRole('button', { name: 'Post Comment' }).click()
  await expect(off.getByText('Fill in everything it asks for.')).toBeVisible()
  await off.getByLabel('Your comment').fill('Or a neighbor?')
  await off.getByRole('button', { name: 'Post Comment' }).click()

  // To where it is among what people said, with its lines, those around them, and the way to where they are.
  await expect(off).toHaveURL(new RegExp(`${draft}#comment-`))
  const place = new URL(off.url()).hash
  const theirs = off.locator(`[id="${place.slice(1)}"]`)
  await expect(theirs).toBeInViewport()
  await expect(theirs).toContainText('Or a neighbor?')
  await expect(theirs).toContainText('2. The key holder checks the member may borrow it')
  await expect(theirs.getByRole('link', { name: 'See it in the changes' })).toHaveAttribute('href', '#line-procedures-lending-a-tool-2')
  // And beside the line, how many there are, which leads there.
  await expect(lent(off, 2).getByRole('link', { name: 'One comment' })).toHaveAttribute('href', place)
  await expect(lent(off, 3).getByRole('link', { name: /comment$/ })).toHaveCount(0)
  // Marked in both, by the server: with nothing else to say which words it is on.
  const its = 'Starts when: A member wants to borrow a tool'
  expect([await marked(off, '#changes'), await marked(off, '#said')]).toEqual([[its], [its]])
  await expect(off.locator('#changes mark')).toHaveText(`Commented on: ${its}`)
  expect(await (await off.request.get(draft)).text()).toContain('<mark ')

  await expect(theirs.getByLabel('Your reply')).toHaveAttribute('maxlength', '4000')
  // A list is one, with all that is on it: a browser sends the end of a line as two letters.
  await theirs.getByLabel('Your reply').fill('Members only, for now:\n- whoever has a plot\n- whoever is waiting for one\n\nThe rest can ask.')
  await theirs.getByRole('button', { name: 'Post Reply' }).click()
  await expect(off).toHaveURL(new RegExp(`${draft}#comment-`))
  await expect(theirs).toContainText('Members only, for now:')
  for (const item of ['whoever has a plot', 'whoever is waiting for one']) await expect(theirs.getByRole('listitem').getByText(item, { exact: true })).toBeVisible()
  await expect(theirs.getByText('The rest can ask.')).toBeVisible()
  // Not over a reply that is begun: it is still in its box, with what to do about it, and that is where they are.
  await theirs.getByLabel('Your reply').fill('One more thing:\nis it on the wall?')
  await theirs.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(theirs.getByText('Post your reply first, or clear it.')).toBeVisible()
  await expect(theirs.getByLabel('Your reply')).toHaveValue('One more thing:\nis it on the wall?')
  await expect(theirs.getByLabel('Your reply')).toBeInViewport()
  await expect(theirs).not.toContainText('marked this as settled')
  await theirs.getByLabel('Your reply').fill('')
  await theirs.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(theirs.getByText('Sam marked this as settled.').filter({ visible: true })).toHaveCount(1)
  await expect(theirs.getByRole('button', { name: 'Open It Again' })).toBeVisible()
  // Nothing of it is folded away, where nothing could show it: what was said, and all of the lines that are kept with it.
  await expect(theirs.getByText('Or a neighbor?')).toBeVisible()
  await expect(theirs.getByText('3. The member brings it back')).toBeVisible()
  await expect(theirs.getByRole('button', { name: /^(Show|Hide)/ })).toHaveCount(0)
  // Beside the line it is how many are not settled, and so are its marks: none.
  await expect(lent(off, 2).getByRole('link', { name: 'One comment' })).toHaveCount(0)
  expect(await marked(off, '#changes')).toEqual([])

  // A line that is not there, and one of nothing it changes, lead to what it does change.
  for (const nowhere of ['procedures/lending-a-tool/99', 'policies/nothing-like-this/1']) {
    await off.goto(`${draft}/changes/${nowhere}`)
    await expect(off).toHaveURL(`${draft}#changes`)
  }
})

for (const { width, height, number, words } of [
  { width: 1500, height: 900, number: 5, words: 'within 7 days' },
  { width: 390, height: 844, number: 6, words: 'checks it back' },
]) {
  test(`people select the words they mean to comment on them, and press the ones that somebody has, at ${width} px`, async ({ browser }) => {
    const sam = await signIn(browser, SAM)
    await sam.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await sam.setViewportSize({ width, height })
    const draft = await whoDoesWhat(sam)
    await part(sam, 'Changes')
    const { tools, comment, panel } = commenting(sam)
    const before = await paragraphs(sam)

    // There for whoever comes by, where there is room for it, and nothing to press until some words are selected.
    await expect(sam.getByText('Select words to comment on them')).toBeVisible()
    if (width < 768) await expect(tools).toBeHidden()
    else await expect(comment).toBeDisabled()
    // Then what can be done with them is, with the page as it was, and what they selected.
    await selectWords(sam, number, words)
    await expect(comment).toBeEnabled()
    await expect(comment).toBeInViewport({ ratio: 1 })
    await expect(sam.getByRole('status').filter({ hasText: 'You can comment on what you selected.' })).toHaveCount(1)
    expect(await paragraphs(sam)).toEqual(before)
    expect(await sam.evaluate(() => String(window.getSelection()))).toBe(words)
    await sam.keyboard.press('ControlOrMeta+c')
    expect(await sam.evaluate(() => navigator.clipboard.readText())).toBe(words)
    // At the foot of a phone.
    if (width < 768) expect((await tools.boundingBox())!.y).toBeGreaterThan(height - 80)
    // It goes with the selection.
    await sam.evaluate(() => window.getSelection()!.removeAllRanges())
    if (width < 768) await expect(tools).toBeHidden()
    else await expect(comment).toBeDisabled()

    await selectWords(sam, number, words)
    await comment.click()
    const box = panel.getByLabel('Your comment')
    await expect(box).toBeFocused()
    // Which words they are is said over it, and they stay marked while it is written.
    await expect(panel.getByText(`On the words “${words}”`)).toBeVisible()
    expect(await sam.evaluate(() => [...(CSS.highlights.get('fgd-held') as unknown as Iterable<Range>)].map(String).join(''))).toContain(words)
    await sam.keyboard.type(`Is “${words}” right?`)
    // The page is still theirs to use: a press beside it closes nothing. What is begun goes with them to another line, and back.
    await sam.locator('main h1').click({ force: true })
    await expect(box).toHaveValue(`Is “${words}” right?`)
    const plus = lent(sam, number).getByRole('link', { name: /^Comment on/ })
    await lent(sam, 3).getByRole('link', { name: /^Comment on/ }).press('Enter')
    await expect(panel.getByRole('combobox', { name: 'It is about' })).toHaveText(/^“1\. The member asks a key holder/)
    await expect(box).toHaveValue(`Is “${words}” right?`)
    await plus.press('Enter')
    await expect(box).toHaveValue(`Is “${words}” right?`)
    // Escape closes it all the same, and so does its button; and what they had written is there when they are back, by either way to any line.
    await sam.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(plus).toBeFocused()
    await plus.press('Enter')
    await expect(box).toHaveValue(`Is “${words}” right?`)
    await panel.getByRole('button', { name: 'Close' }).click()
    await expect(panel).toHaveCount(0)
    await lent(sam, 1).getByRole('link', { name: /^Comment on/ }).press('Enter')
    await expect(box).toHaveValue(`Is “${words}” right?`)
    await sam.keyboard.press('Escape')
    await selectWords(sam, number, words)
    await comment.click()
    await expect(box).toHaveValue(`Is “${words}” right?`)
    await panel.getByRole('button', { name: 'Post Comment' }).click()
    // Once the page has it, the panel is on it, and the words are marked: those, and not the rest of the line.
    await expect(panel.getByRole('listitem').getByText(`Is “${words}” right?`)).toBeVisible()
    expect(await marked(sam, '#changes')).toContain(words)
    const many = lent(sam, number).getByRole('link', { name: 'One comment' })
    await expect(many).toBeVisible()
    // Nor has the page moved for there being one: but how many there are has the second line of a paragraph, and one of a single line gets another for it.
    const down = (await paragraphs(sam)).map((at, index) => at - before[index])
    const [own, line] = await lent(sam, number).evaluate((it) => [[...document.querySelectorAll('#changes [id^=line-]')].indexOf(it), parseFloat(getComputedStyle(it.querySelector('p')!).lineHeight)])
    expect(new Set(down.slice(0, own + 1))).toEqual(new Set([0]))
    expect(Math.max(...down)).toBeLessThanOrEqual(width < 768 ? 0 : Math.ceil(line))

    // Escape closes it, and they are back beside the line; and pressing the words opens it again, as does how many there are.
    await sam.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(many).toBeFocused()
    await pressMark(sam, words)
    await expect(panel.getByRole('listitem').getByText(`Is “${words}” right?`)).toBeVisible()
    await expect(panel).toBeFocused()
    await panel.getByRole('button', { name: 'Close' }).click()
    await expect(panel).toHaveCount(0)
    await expect(many).toBeFocused()
    await many.press('Enter')
    await expect(panel).toBeFocused()
    // To answer it there is a box under what was said, with what posts it in view, however much that was.
    const answer = panel.getByLabel('Your reply')
    const reply = async (said: string) => {
      await answer.fill(said)
      await panel.getByRole('button', { name: 'Post Reply' }).scrollIntoViewIfNeeded()
      await panel.getByRole('button', { name: 'Post Reply' }).click()
    }
    // They are taken to it, however many there are over it.
    const last = (said: string) => panel.getByRole('listitem').filter({ hasText: said }).last()
    for (const said of ['I will ask.', 'Lee says so.', 'And Kim.', 'It is in the tool book too, on the first page.', 'Then it is right.']) {
      await reply(said)
      await expect(last(said)).toBeFocused()
      await expect(last(said)).toBeInViewport({ ratio: 0.9 })
      await expect(answer).toHaveValue('')
    }
    expect(await sam.evaluate(() => window.location.hash)).toBe('')

    // With a reply begun, neither is that lost for going to another line and back.
    await answer.fill('And one more thing')
    await lent(sam, 3).getByRole('link', { name: /^Comment on/ }).press('Enter')
    await expect(box).toHaveValue('')
    await pressMark(sam, words)
    await expect(answer).toHaveValue('And one more thing')
    // Nor for settling what it answers; and what that says to do is in reach.
    await panel.getByRole('button', { name: 'Mark as Settled' }).click()
    await expect(panel.getByText('Post your reply first, or clear it.')).toBeVisible()
    await expect(answer).toHaveAccessibleDescription(/^Post your reply first/)
    await expect(panel.getByRole('button', { name: 'Post Reply' })).toBeInViewport({ ratio: 1 })
    // Nor for closing it, once it is open on the same words again.
    for (const shut of [() => sam.keyboard.press('Escape'), () => panel.getByRole('button', { name: 'Close' }).click()]) {
      await shut()
      await expect(panel).toHaveCount(0)
      await pressMark(sam, words)
      await expect(answer).toHaveValue('And one more thing')
      await expect(answer).toBeVisible()
    }
    await answer.fill('')

    // The same in the history, where the words are said, and marked among their lines.
    await panel.getByRole('link', { name: 'See it in the history' }).click()
    await expect(sam.getByRole('tab', { name: 'History', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(sam.locator('#said').getByText(`Is “${words}” right?`)).toBeInViewport()
    await expect(panel).toHaveCount(0)
    expect(await marked(sam, '#said')).toContain(words)
    await expect(sam.locator('#said').getByText(`On the words “${words}”`)).toBeVisible()
    await sam.goBack()
    await expect(sam.getByRole('tab', { name: 'Changes', exact: true })).toHaveAttribute('aria-selected', 'true')

    // It is about this part of the page, and closes for another.
    await pressMark(sam, words)
    await expect(panel).toBeVisible()
    await part(sam, 'Overview')
    await expect(panel).toHaveCount(0)
    await part(sam, 'Changes')
    await expect(panel).toHaveCount(0)

    // Settled, there is nothing left to press, and nothing over the page. The other is left as it is, for what comes after.
    if (width < 768) {
      await pressMark(sam, words)
      await panel.getByRole('button', { name: 'Mark as Settled' }).click()
      await expect(panel).toHaveCount(0)
      expect(await marked(sam, '#changes')).not.toContain(words)
      // How many there are went with it: the button beside it is what is left to go back to.
      await expect(many).toHaveCount(0)
      await expect(plus).toBeFocused()
      expect(await paragraphs(sam)).toEqual(before)
    }

    // By the keyboard alone, on a paragraph and the next: the button beside it opens the same panel.
    await lent(sam, 1).getByRole('link', { name: /^Comment on “So tools go out/ }).press('Enter')
    await expect(box).toBeFocused()
    await panel.getByRole('combobox', { name: 'It is about' }).click()
    await expect(sam.getByRole('option')).toHaveCount(4)
    // One Escape closes one thing.
    await sam.keyboard.press('Escape')
    await expect(sam.getByRole('option')).toHaveCount(0)
    await expect(panel).toBeVisible()
    await sam.keyboard.press('Escape')
    await expect(lent(sam, 1).getByRole('link', { name: /^Comment on “So tools go out/ })).toBeFocused()
    await expect(sam).toHaveURL(new RegExp(draft))
  })
}

test('the panel is beside the page or at its foot, clear of the words it is about, and nothing moves for it', async ({ browser }) => {
  // At seven sizes of window, one after the other: only that makes it long, and it has taken a minute and a half beside other work.
  test.slow()
  const sam = await signIn(browser, SAM)
  const draft = await whoDoesWhat(sam)
  const { comment, panel } = commenting(sam)
  /** The words it is about, for as long as something is written of them. */
  const under = () =>
    sam.evaluate(() => {
      const ranges = [...((CSS.highlights.get('fgd-held') ?? []) as unknown as Iterable<Range>)]
      const rects = ranges.flatMap((range) => [...range.getClientRects()])
      return { lines: new Set(ranges.map((range) => range.startContainer.parentElement!.closest('p'))).size, top: Math.min(...rects.map(({ top }) => top)), bottom: Math.max(...rects.map(({ bottom }) => bottom)) }
    })
  for (const [width, height] of [[390, 844], [768, 1024], [1100, 650], [1280, 800], [1366, 768], [1440, 900], [1500, 900]] as const) {
    await sam.setViewportSize({ width, height })
    await sam.goto(draft)
    await part(sam, 'Changes')
    const before = await paragraphs(sam)
    // At the very foot of the window, where the panel comes on a small one.
    await lent(sam, 4).evaluate((line) => line.scrollIntoView({ block: 'end', behavior: 'instant' }))
    await lent(sam, 4).getByRole('link', { name: /^Comment on/ }).click()
    await expect(panel.getByLabel('Your comment')).toBeFocused()
    // With what posts it in reach from the start: all of it, but for its edge in a window as low as 650 px.
    await expect(panel.getByRole('button', { name: 'Post Comment' })).toBeInViewport({ ratio: height < 700 ? 0.7 : 1 })
    await expect(async () => {
      const [box, about] = [(await panel.boundingBox())!, await under()]
      expect(about.top, `${width}`).toBeGreaterThanOrEqual(0)
      // Beside the page it lies over nothing of it, what is beside each line included.
      const ends = await sam.locator('#changes [id^=line-]').evaluateAll((lines) => Math.max(...lines.map((line) => line.getBoundingClientRect().right)))
      if (width >= 1280) expect(ends, `${width}`).toBeLessThanOrEqual(box.x)
      else {
        expect(about.bottom, `${width}`).toBeLessThanOrEqual(box.y)
        expect(box.height, `${width}`).toBeLessThanOrEqual(height / 2)
      }
    }).toPass()
    expect(await paragraphs(sam), `${width}`).toEqual(before)
    // What it goes on through is marked with it.
    expect((await under()).lines).toBe(1)
    await panel.getByRole('combobox', { name: 'It is about' }).click()
    await sam.getByRole('option', { name: /^This one, through “4\. / }).click()
    await expect(async () => expect((await under()).lines).toBe(3)).toPass()
    await sam.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  }

  // In larger text too, nothing in it is over its edge.
  const device = await sam.context().newCDPSession(sam)
  for (const [size, width] of [[24, 390], [24, 1280], [32, 1500], [32, 1920]]) {
    await device.send('Page.setFontSizes', { fontSizes: { standard: size, fixed: size - 3 } })
    await sam.setViewportSize({ width, height: 1000 })
    await sam.goto(draft)
    await part(sam, 'Changes')
    await lent(sam, 4).getByRole('link', { name: /^Comment on/ }).click()
    await expect(panel.getByLabel('Your comment')).toBeFocused()
    const [edge, ...ends] = await panel.evaluate((whole) => [whole, ...whole.querySelectorAll('button, textarea')].map((piece) => Math.round(piece.getBoundingClientRect().right)))
    expect(Math.max(...ends), `${width} at ${size}`).toBeLessThanOrEqual(edge)
    await sam.keyboard.press('Escape')
  }
  await device.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } })

  // What says that something was done stands on it, on a phone, and neither covers the other.
  await sam.setViewportSize({ width: 390, height: 844 })
  await sam.goto(draft)
  await part(sam, 'Changes')
  await settings(sam)
  await press(sam, 'Save')
  await sam.goBack()
  await lent(sam, 4).getByRole('link', { name: /^Comment on/ }).click()
  await expect(panel).toBeVisible()
  const said = sam.getByRole('region', { name: 'Notifications' }).getByText('Saved', { exact: true })
  await expect(said).toBeVisible()
  await expect(async () => {
    const [toast, box] = [(await said.boundingBox())!, (await panel.boundingBox())!]
    expect(toast.y + toast.height).toBeLessThanOrEqual(box.y)
  }).toPass()

  // More than anybody can mean at once is not offered to them, only to be refused: as if there were as many lines.
  await sam.setViewportSize({ width: 1500, height: 900 })
  await sam.goto(draft)
  await part(sam, 'Changes')
  await selectWords(sam, 1, 'So tools go out')
  await expect(comment).toBeEnabled()
  await lent(sam, 7).locator('p').evaluate((line) => line.setAttribute('data-fgd-paragraph', '60'))
  await sam.evaluate(() => {
    const [first, last] = ['1', '7'].map((number) => document.querySelector(`#line-procedures-lending-a-tool-${number} p`)!)
    window.getSelection()!.setBaseAndExtent(first, 0, last, last.childNodes.length)
  })
  await expect(sam.getByRole('status').filter({ hasText: 'That is too much to comment on at once.' })).toHaveCount(1)
  await expect(comment).toBeDisabled()

  // By touch: a finger that scrolls the page leaves the panel as it is; and words that are selected are offered at the foot of the window.
  const phone = await (await browser.newContext({ storageState: await sam.context().storageState(), viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage()
  await phone.goto(draft)
  await part(phone, 'Changes')
  await phone.waitForFunction(() => window.history.state !== null)
  const small = commenting(phone)
  await lent(phone, 3).getByRole('link', { name: /^Comment on/ }).tap()
  await expect(small.panel).toBeVisible()
  await atRest(phone)
  const from = await phone.evaluate(() => window.scrollY)
  const finger = await phone.context().newCDPSession(phone)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 120, y }] })
  await touch('touchStart', 300)
  for (const y of [270, 230, 180, 130]) await touch('touchMove', y)
  await touch('touchEnd')
  await expect(async () => expect(await phone.evaluate(() => window.scrollY)).toBeGreaterThan(from + 40)).toPass()
  await expect(small.panel).toBeVisible()
  // Once it has come to rest: a finger that stops a page on its way presses nothing.
  await atRest(phone)
  await small.panel.getByRole('button', { name: 'Close' }).tap()
  await expect(small.panel).toHaveCount(0)
  await lent(phone, 5).evaluate((line) => {
    line.scrollIntoView({ block: 'end', behavior: 'instant' })
    window.getSelection()!.selectAllChildren(line.querySelector('p')!)
  })
  await expect(small.comment).toBeInViewport({ ratio: 1 })
  await expect(async () => {
    const line = (await lent(phone, 5).locator('p').boundingBox())!
    expect(line.y + line.height).toBeLessThanOrEqual((await small.tools.boundingBox())!.y)
  }).toPass()
  await small.comment.tap()
  await expect(small.panel.getByLabel('Your comment')).toBeFocused()
})

test('several comments on the same words are answered and settled one at a time', async ({ browser }) => {
  const sam = await signIn(browser, SAM)
  await sam.setViewportSize({ width: 1500, height: 900 })
  await whoDoesWhat(sam)
  await part(sam, 'Changes')
  const { comment, panel } = commenting(sam)
  for (const words of ['One of them.', 'And another.']) {
    await selectWords(sam, 7, 'anything broken')
    await comment.click()
    await panel.getByLabel('Your comment').fill(words)
    await panel.getByRole('button', { name: 'Post Comment' }).click()
    await expect(panel.getByRole('listitem').getByText(words)).toBeVisible()
    await sam.keyboard.press('Escape')
  }
  await expect(lent(sam, 7).getByRole('link', { name: '2 comments' })).toBeVisible()
  await pressMark(sam, 'anything broken')
  await expect(panel.getByRole('button', { name: 'Mark as Settled' })).toHaveCount(2)
  // Not over an answer that is begun: that would go with it.
  await panel.getByLabel('Your reply').first().fill('Which one?')
  await panel.getByRole('button', { name: 'Mark as Settled' }).first().click()
  await expect(panel.getByLabel('Your reply').first()).toBeFocused()
  await expect(panel.getByLabel('Your reply').first()).toHaveValue('Which one?')
  // They are told why, and it is read out with the box; until there is nothing in the way.
  await expect(panel.getByText('Post your reply first, or clear it.')).toHaveCount(1)
  await expect(panel.getByLabel('Your reply').first()).toHaveAccessibleDescription(/^Post your reply first, or clear it\./)
  await expect(panel.getByRole('button', { name: 'Mark as Settled' })).toHaveCount(2)
  await panel.getByLabel('Your reply').first().fill('')
  await expect(panel.getByText('Post your reply first, or clear it.')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Mark as Settled' }).first().click()
  await expect(panel.getByRole('button', { name: 'Mark as Settled' })).toHaveCount(1)
  await expect(panel.getByText('And another.')).toBeVisible()
  await expect(panel).toBeFocused()
  await expect(lent(sam, 7).getByRole('link', { name: 'One comment' })).toBeVisible()
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)
})

test('what somebody has just posted is not given back to them to post again, and what was refused is', async ({ browser }) => {
  const sam = await signIn(browser, SAM)
  const draft = await whoDoesWhat(sam)
  await part(sam, 'Changes')
  const { panel } = commenting(sam)
  const box = panel.getByLabel('Your comment')
  const plus = lent(sam, 4).getByRole('link', { name: /^Comment on/ })
  /** As if somebody had changed the line since: what is sent is of none that there is. */
  const outdated = () =>
    panel.locator('form').evaluate((form) => form.addEventListener('submit', () => form.querySelectorAll<HTMLInputElement>('input[name=reach]').forEach((each) => (each.value = '3:gone')), { capture: true }))
  for (const refused of [false, true]) {
    let letGo = () => {}
    const held = new Promise<void>((resolve) => (letGo = resolve))
    await sam.route(`**${draft}`, async (route) => {
      if (route.request().method() === 'POST') await held
      await route.continue()
    })
    await plus.click()
    await expect(box).toHaveValue('')
    await box.fill(refused ? 'Too late' : 'On its way')
    if (refused) await outdated()
    const answered = sam.waitForResponse((response) => response.request().method() === 'POST')
    await panel.getByRole('button', { name: 'Post Comment' }).click()
    // Closed before it has been answered.
    await sam.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    letGo()
    await answered
    await sam.unrouteAll({ behavior: 'wait' })
    if (!refused) await expect(lent(sam, 4).getByRole('link', { name: 'One comment' })).toBeVisible()
    // The box is gone that would say why: they are told all the same.
    const notices = sam.getByRole('region', { name: 'Notifications' })
    await expect(notices.getByText('What you wrote was not posted')).toHaveCount(refused ? 1 : 0)
    await expect(notices.getByText('Your comment is posted')).toHaveCount(refused ? 0 : 1)
    // It is read out at once by itself, and what is seen of it is not read a second time.
    if (refused) await notices.getByRole('button', { name: 'Close', includeHidden: true }).first().click()
    await expect(async () => {
      await plus.click()
      await expect(box).toHaveValue(refused ? 'Too late' : '', { timeout: 500 })
    }).toPass()
    if (refused) {
      // Refused with the panel open, it is still in the box, with why under it.
      await outdated()
      await panel.getByRole('button', { name: 'Post Comment' }).click()
      await expect(panel.getByText(/^Somebody changed this draft while you were writing/)).toBeVisible()
      await expect(box).toHaveValue('Too late')
      await box.fill('')
    }
    await sam.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  }
  // Another begun while one is on its way: it stays as it is once that is there; and where that was refused, both are there, the first first.
  const other = lent(sam, 5).getByRole('link', { name: /^Comment on/ })
  for (const refused of [false, true]) {
    let letGo = () => {}
    const held = new Promise<void>((resolve) => (letGo = resolve))
    await sam.route(`**${draft}`, async (route) => {
      if (route.request().method() === 'POST') await held
      await route.continue()
    })
    await plus.click()
    await box.fill('The first')
    if (refused) await outdated()
    const answered = sam.waitForResponse((response) => response.request().method() === 'POST')
    await panel.getByRole('button', { name: 'Post Comment' }).click()
    await other.click()
    await expect(box).toHaveValue('')
    await box.fill('The second')
    letGo()
    await answered
    await sam.unrouteAll({ behavior: 'wait' })
    const notices = sam.getByRole('region', { name: 'Notifications' })
    if (refused) {
      await expect(notices.getByText('What you wrote was not posted')).toHaveCount(1)
      await notices.getByRole('button', { name: 'Close', includeHidden: true }).first().click()
    } else await expect(lent(sam, 4).getByRole('link', { name: '2 comments' })).toBeVisible()
    await expect(box).toHaveValue(refused ? 'The first\n\nThe second' : 'The second')
    await box.fill('')
    await sam.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  }
  // Two sent one after the other, and the first refused: that is said until it is sent again, whatever else is posted meanwhile.
  let letGo = () => {}
  const held = new Promise<void>((resolve) => (letGo = resolve))
  await sam.route(`**${draft}`, async (route) => {
    if (route.request().method() === 'POST') await held
    await route.continue()
  })
  const refusal = sam.getByRole('region', { name: 'Notifications' }).getByText('What you wrote was not posted')
  await plus.click()
  await box.fill('One of two')
  await outdated()
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  await other.click()
  await box.fill('Two of two')
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  letGo()
  await expect(panel.getByRole('listitem').getByText('Two of two')).toBeVisible()
  await expect(refusal).toHaveCount(1)
  await panel.getByLabel('Your reply').fill('And an answer')
  await panel.getByRole('button', { name: 'Post Reply' }).click()
  await expect(panel.getByRole('listitem').getByText('And an answer', { exact: true })).toBeVisible()
  await sam.unrouteAll({ behavior: 'wait' })
  await expect(refusal).toHaveCount(1)
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)
  await expect(refusal).toHaveCount(1)
  await plus.click()
  await expect(box).toHaveValue('One of two')
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  await expect(panel.getByRole('listitem').getByText('One of two')).toBeVisible()
  await expect(refusal).toHaveCount(0)
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)
  // On a line with words put in, it is on all that is seen of it, and not on what is only read out before those.
  const changed = sam.locator('#line-policies-committees-the-members-created-2')
  await changed.getByRole('link', { name: /^Comment on/ }).click()
  await box.fill('Which one is new?')
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  await expect(panel.getByRole('listitem').getByText('Which one is new?')).toBeVisible()
  await sam.keyboard.press('Escape')
  const pieces = await marked(sam, '#line-policies-committees-the-members-created-2')
  expect(pieces.some((words) => words.includes('Tool Committee'))).toBe(true)
  expect(pieces.filter((words) => /Put in|Taken out|Commented/.test(words))).toEqual([])
  await pressMark(sam, 'Tool Committee')
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)
  // Leave it as it was.
  await pressMark(sam, '2. The key holder')
  await panel.getByRole('button', { name: 'Mark as Settled' }).first().click()
  await expect(panel.getByRole('button', { name: 'Mark as Settled' })).toHaveCount(1)
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)
})

test('what was said of a draft stays with the words it is on, and with how they were once they have changed', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  const draft = await whoDoesWhat(ana)
  const opened = (name: string) => expect(ana.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true')
  const said = (words: string) => ana.locator('#said li').filter({ hasText: 'commented on Lending a tool' }).filter({ hasText: words }).first()
  const [neighbor, days] = ['Or a neighbor?', 'Is “within 7 days” right?']

  // It is worth a look, which leads to the first; and stands in nobody's way.
  await expect(ana.getByText('Worth a look')).toContainText('One comment is not settled')
  await ana.getByRole('link', { name: 'One comment is not settled' }).click()
  await opened('History')
  await expect(said(days).getByText(days)).toBeInViewport()
  await said(days).getByRole('link', { name: 'See it in the changes' }).click()
  await opened('Changes')
  await expect(lent(ana, 5)).toBeInViewport()
  await ana.goBack()
  await opened('History')

  // On paper each part is there, under what it is called, with what was commented on still marked; and nothing to press.
  await ana.goto(draft)
  await ana.waitForFunction(() => window.history.state !== null)
  await ana.emulateMedia({ media: 'print' })
  for (const [value, name] of [['overview', 'Overview'], ['changes', 'Changes'], ['history', 'History']]) {
    await expect(ana.locator(`#${value}`)).toBeVisible()
    await expect(ana.locator(`#${value} > p`).first()).toHaveText(name)
    await expect(ana.locator(`#${value} > p`).first()).toBeVisible()
  }
  await expect(ana.locator('#changes').getByText('4. The key holder checks it back in')).toBeVisible()
  expect(await marked(ana, '#changes')).toEqual(['within 7 days'])
  await expect(ana.locator('#said').getByText(days)).toBeVisible()
  await expect(ana.getByRole('navigation', { name: 'Procedures', exact: true })).toBeHidden()
  await expect(ana.getByRole('tab')).toHaveCount(0)
  await expect(ana.getByText('Select words to comment on them')).toBeHidden()
  await expect(ana.locator('#changes').getByRole('link', { name: /omment/ })).toHaveCount(0)
  await ana.emulateMedia({ media: null })

  // A later version changes the line that one is on, and not the words of the other.
  await ana.goto(`${draft}/procedures/lending-a-tool`)
  await unfold(ana, 'Change the steps')
  await unfold(ana, 'When it starts')
  await ana.getByLabel('What sets it off?').fill('A member or a neighbor wants to borrow a tool')
  await press(ana, 'Save')
  await ana.goto(draft)
  // Nobody is shown what has not been sent among what was, and whoever wrote it is told so.
  await part(ana, 'Changes')
  await expect(lent(ana, 2)).not.toContainText('or a neighbor wants')
  await expect(ana.getByText('What you have changed since is here once you send that too.')).toBeVisible()
  await part(ana, 'Overview')
  await press(ana, 'Send the Changes')
  await part(ana, 'Changes')
  await expect(lent(ana, 2)).toContainText('A member or a neighbor wants to borrow a tool')
  expect(await marked(ana, '#changes')).toEqual(['within 7 days'])

  await part(ana, 'History')
  await expect(ana.getByText('Nobody has said anything of it as it is now.')).toBeVisible()
  await expect(said(neighbor)).toBeHidden()
  await ana.locator('#said').getByRole('button', { name: /earlier/ }).click()
  await expect(said(neighbor)).toContainText('Starts when: A member wants to borrow a tool')
  await expect(said(neighbor)).toContainText('This paragraph has been changed since.')
  await expect(said(neighbor).getByRole('link', { name: 'See it in the changes' })).toHaveCount(0)
  await expect(said(days).getByRole('link', { name: 'See it in the changes' })).toBeVisible()

  // Opened again it is still to settle, with only one place left to go to for it: which is folded away.
  await expect(said(neighbor).getByText(neighbor)).toBeHidden()
  await said(neighbor).getByRole('button', { name: 'Sam marked this as settled.' }).click()
  await said(neighbor).getByRole('button', { name: 'Open It Again' }).click()
  await settled(ana)
  // The same here, with the reply folded away over what was written.
  const fold = said(days).getByRole('button', { name: 'Reply', exact: true })
  await fold.click()
  await said(days).getByLabel('Your reply').fill('Seven it is.')
  await said(days).getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(said(days).getByText('Post your reply first, or clear it.')).toBeVisible()
  await expect(said(days).getByRole('button', { name: 'Post Reply' })).toBeVisible()
  await fold.click()
  await expect(said(days).getByLabel('Your reply')).toBeHidden()
  await said(days).getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(said(days).getByLabel('Your reply')).toBeFocused()
  await expect(said(days).getByText('Post your reply first, or clear it.')).toBeVisible()
  await said(days).getByRole('button', { name: 'Post Reply' }).click()
  await expect(said(days).getByRole('listitem').filter({ hasText: 'Seven it is.' }).last()).toBeFocused()
  await expect(said(days).getByText('Post your reply first, or clear it.')).toHaveCount(0)
  await expect(said(days).getByLabel('Your reply')).toHaveValue('')
  await said(days).getByRole('button', { name: 'Mark as Settled' }).click()
  await settled(ana)
  await expect(said(days)).toContainText('Ana marked this as settled.')
  await ana.goto(draft)
  await ana.getByRole('link', { name: 'One comment is not settled' }).click()
  await opened('History')
  await expect(said(neighbor).getByText(neighbor)).toBeInViewport()
})

/** Somebody else changes the draft that another is commenting on, and sends that. */
const meanwhile = async (page: Page, draft: string, label: 'Why is there one?' | 'What sets it off?', words: string) => {
  await page.goto(`${draft}/procedures/lending-a-tool`)
  await unfold(page, 'Change the steps')
  await unfold(page, 'When it starts')
  await page.getByLabel(label).fill(words)
  await press(page, 'Save')
  await page.goto(draft)
  await press(page, 'Send the Changes')
  await expect(page.getByRole('button', { name: 'Send the Changes' })).toHaveCount(0)
}
const [FOR, STARTS] = ['So tools go out to people who can use them safely, and come back.', 'A member or a neighbor wants to borrow a tool']
/** A line of it by what it says, wherever it is by now: with no words of it that somebody chose, which have what is read out before them in between. */
const saying = (page: Page, words: string) => page.locator('#changes [id^=line-procedures-lending-a-tool-]').filter({ hasText: words })

test('what somebody is writing stays on its paragraph, or on none, whatever is done to the draft meanwhile', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  await sam.setViewportSize({ width: 1500, height: 900 })
  const draft = await whoDoesWhat(sam)
  await part(sam, 'Changes')
  const { comment, panel } = commenting(sam)
  const box = panel.getByLabel('Your comment')
  const post = panel.getByRole('button', { name: 'Post Comment' })
  const plus = (words: string) => saying(sam, words).getByRole('link', { name: /^Comment on/ })
  const holds = () => sam.evaluate(() => [...((CSS.highlights.get('fgd-held') ?? []) as unknown as Iterable<Range>)].map(String).join(''))
  const [still, lost] = [panel.getByText(/^Somebody changed this draft while you were writing/), panel.getByText(/^This paragraph was changed while you were writing/)]

  // Another put in over it: refused once, and then it is on the words they chose, and not on those that have their number now.
  await selectWords(sam, 6, 'checks it back')
  await comment.click()
  await box.fill('Who writes that down?')
  await meanwhile(ana, draft, 'Why is there one?', `We lend what we have.\n\n${FOR}`)
  await post.click()
  await expect(still).toBeVisible()
  await expect(box).toHaveValue('Who writes that down?')
  await expect(panel.getByText('On the words “checks it back”')).toBeVisible()
  expect(await holds()).toBe('checks it back')
  await post.click()
  await expect(panel.getByRole('listitem').getByText('Who writes that down?')).toBeVisible()
  await expect(saying(sam, 'puts anything broken aside').getByRole('link', { name: 'One comment' })).toBeVisible()
  expect(await marked(sam, '#changes')).toContain('checks it back')
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)

  // The one they write about taken out: nothing is posted anywhere, and their words stay, with what to do.
  await plus('We lend what we have.').click()
  await box.fill('And what we have not?')
  await meanwhile(ana, draft, 'Why is there one?', FOR)
  await post.click()
  await expect(lost).toBeVisible()
  await expect(box).toHaveValue('And what we have not?')
  await expect(box).toBeFocused()
  await expect(box).toHaveAccessibleDescription(/not posted/)
  await expect(post).toBeHidden()
  expect(await holds()).toBe('')
  await expect(sam.locator('#said').getByText('And what we have not?')).toHaveCount(0)
  // They go with them to another, by the button beside that; and closed in between, too. The last one, whose number is gone by the time it is posted.
  await sam.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await meanwhile(ana, draft, 'Why is there one?', `We lend what we have.\n\n${FOR}`)
  await sam.reload()
  await part(sam, 'Changes')
  await plus('Ends when: The tool is back').click()
  await box.fill('And what we have not?')
  await meanwhile(ana, draft, 'Why is there one?', FOR)
  await post.click()
  await expect(still).toBeVisible()
  await post.click()
  await expect(panel.getByRole('listitem').getByText('And what we have not?')).toBeVisible()
  await expect(saying(sam, 'Ends when: The tool is back').getByRole('link', { name: 'One comment' })).toBeVisible()
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)

  // Written another way: the same. Picked again as it reads now, it is posted there; and how far it goes starts over with it.
  await plus('Starts when:').click()
  await panel.getByRole('combobox', { name: 'It is about' }).click()
  await sam.getByRole('option', { name: /^This one, through “1\. / }).click()
  await box.fill('Today as well?')
  await meanwhile(ana, draft, 'What sets it off?', `${STARTS} today`)
  await post.click()
  await expect(lost).toBeVisible()
  await expect(post).toBeHidden()
  await plus('Starts when:').click()
  await expect(box).toBeFocused()
  await expect(box).toHaveValue('Today as well?')
  await expect(lost).toHaveCount(0)
  await expect(panel.getByRole('combobox', { name: 'It is about' })).toHaveText(/^“Starts when: /)
  await post.click()
  await expect(panel.getByRole('listitem').getByText('Today as well?')).toBeVisible()
  expect(await marked(sam, '#changes')).toContain(`Starts when: ${STARTS} today`)
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)

  // Posted, and the panel closed before it is answered: no more is said than is true, whatever became of the paragraph.
  await plus('Starts when:').click()
  await box.fill('And tomorrow?')
  await meanwhile(ana, draft, 'What sets it off?', `${STARTS} tomorrow`)
  let letGo = () => {}
  const held = new Promise<void>((resolve) => (letGo = resolve))
  await sam.route(`**${draft}`, async (route) => {
    if (route.request().method() === 'POST') await held
    await route.continue()
  })
  await post.click()
  await sam.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  letGo()
  const notices = sam.getByRole('region', { name: 'Notifications' })
  await expect(notices.getByText('What you wrote was not posted')).toBeVisible()
  await expect(notices.getByText(/^Somebody changed this draft while you were writing\. What you wrote is there when you press the button beside a paragraph\.$/)).toBeVisible()
  await sam.unrouteAll({ behavior: 'wait' })
  // The notice comes a moment before the page does: pressed in between, the button is beside the paragraph as it was, which is gone by then.
  await expect(saying(sam, `${STARTS} tomorrow`)).toBeVisible()
  await plus('Starts when:').click()
  await expect(box).toHaveValue('And tomorrow?')
  await post.click()
  await expect(panel.getByRole('listitem').getByText('And tomorrow?')).toBeVisible()
  await expect(notices.getByText('What you wrote was not posted')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)

  // Only what it was to go on through is changed: it is on the paragraph it starts from, and says so before it is posted.
  await plus(FOR).click()
  await panel.getByRole('combobox', { name: 'It is about' }).click()
  await sam.getByRole('option', { name: /^This one, through “1\. / }).click()
  await box.fill('All of this?')
  await expect(async () => expect(await holds()).toContain('1. The member asks')).toPass()
  await meanwhile(ana, draft, 'What sets it off?', STARTS)
  await post.click()
  await expect(still).toBeVisible()
  await expect(box).toHaveValue('All of this?')
  await expect(panel.getByRole('combobox', { name: 'It is about' })).toHaveText(/^“So tools go out/)
  expect(await holds()).toBe(FOR)
  await post.click()
  await expect(panel.getByRole('listitem').getByText('All of this?')).toBeVisible()
  const on = await marked(sam, '#changes')
  expect(on).toContain(FOR)
  expect(on.filter((words) => /^(Starts when|1\. )/.test(words))).toEqual([])
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)
})

test('without JavaScript what was refused is given back, and stays on the paragraph it is about', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const draft = await whoDoesWhat(sam)
  const off = await (await browser.newContext({ storageState: await sam.context().storageState(), javaScriptEnabled: false })).newPage()
  const box = off.getByLabel('Your comment')
  const post = off.getByRole('button', { name: 'Post Comment' })
  const about = off.locator('main mark')

  // The page is at the paragraph's number, which is another's by the time it is posted: it is on theirs again all the same.
  await off.goto(`${draft}/changes/procedures/lending-a-tool/4`)
  await expect(about).toContainText('2. The key holder checks')
  await box.fill('Which of them?\nThere are two.')
  await meanwhile(ana, draft, 'Why is there one?', `We lend what we have.\n\n${FOR}`)
  await post.click()
  await expect(off.getByText(/^Somebody changed this draft while you were writing/)).toBeVisible()
  await expect(box).toHaveValue('Which of them?\nThere are two.')
  await expect(about).toContainText('2. The key holder checks')
  await post.click()
  await expect(off).toHaveURL(new RegExp(`${draft}#comment-`))
  await expect(saying(off, '2. The key holder checks').getByRole('link', { name: 'One comment' })).toBeVisible()

  // Gone, and with it the last number there was: nothing is posted, and the page is still there with what they wrote.
  await off.goto(`${draft}/changes/procedures/lending-a-tool/1`)
  await expect(about).toContainText('We lend what we have.')
  await box.fill('And what we have not?')
  await meanwhile(ana, draft, 'Why is there one?', FOR)
  await post.click()
  await expect(off.getByText(/^This paragraph was changed while you were writing.*Copy what you wrote/)).toBeVisible()
  await expect(box).toHaveValue('And what we have not?')
  await expect(post).toBeHidden()
  await expect(about).toHaveCount(0)

  // An answer that was refused, as one to a comment that is not there: with what they wrote in it, where it was.
  await off.goto(draft)
  const theirs = off.locator('#said [id^=comment-]').filter({ hasText: 'There are two.' }).first()
  await theirs.getByLabel('Your reply').fill('The one by the gate.')
  await theirs.locator('form').evaluate((form) => form.querySelectorAll<HTMLInputElement>('input[type=hidden]').forEach((input) => (input.value = input.value.replace(/[0-9a-f]{8}-[0-9a-f]{4}-4/g, '00000000-0000-4'))))
  await theirs.getByRole('button', { name: 'Post Reply' }).click()
  await expect(theirs.getByText('It is not there any more.')).toBeVisible()
  await expect(theirs.getByLabel('Your reply')).toHaveValue('The one by the gate.')
  await theirs.getByRole('button', { name: 'Post Reply' }).click()
  await expect(theirs.getByRole('listitem').getByText('The one by the gate.')).toBeVisible()
})

test('the page with the form keeps what was refused with JavaScript too', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const draft = await whoDoesWhat(sam)
  const box = sam.getByLabel('Your comment')
  const post = sam.getByRole('button', { name: 'Post Comment' })
  const about = sam.locator('main mark')

  await sam.goto(`${draft}/changes/procedures/lending-a-tool/4`)
  await expect(about).toContainText('2. The key holder checks')
  await sam.waitForFunction(() => window.history.state !== null)
  await box.fill('And on a holiday?')
  await meanwhile(ana, draft, 'Why is there one?', `We lend what we have.\n\n${FOR}`)
  await post.click()
  await expect(sam.getByText(/^Somebody changed this draft while you were writing/)).toBeVisible()
  await expect(box).toBeFocused()
  await expect(box).toHaveAccessibleDescription(/^Somebody changed this draft while you were writing/)
  await expect(box).toHaveValue('And on a holiday?')
  await expect(about).toContainText('2. The key holder checks')
  await post.click()
  await expect(sam).toHaveURL(new RegExp(`${draft}#comment-`))
  await expect(sam.locator('#said').getByText('And on a holiday?')).toBeInViewport()
  await part(sam, 'Changes')
  await expect(saying(sam, '2. The key holder checks').getByRole('link', { name: '2 comments' })).toBeVisible()

  await sam.goto(`${draft}/changes/procedures/lending-a-tool/1`)
  await expect(about).toContainText('We lend what we have.')
  await sam.waitForFunction(() => window.history.state !== null)
  await box.fill('And what we have not?')
  await meanwhile(ana, draft, 'Why is there one?', FOR)
  await post.click()
  await expect(sam.getByText(/^This paragraph was changed while you were writing.*Copy what you wrote/)).toBeVisible()
  await expect(box).toHaveValue('And what we have not?')
  await expect(post).toBeHidden()
  await expect(about).toHaveCount(0)
})

test('a review that never got through is still there, with the page it is on', async ({ browser }) => {
  const sam = await signIn(browser, SAM)
  await whoDoesWhat(sam)
  await part(sam, 'Changes')
  const review = sam.getByLabel('What do you think?')
  await review.fill('Read on a train, all of it.')
  await sam.context().setOffline(true)
  await say(sam)
  await expect(sam.locator('#your-review').getByText(/There was no answer/)).toBeInViewport()
  // Read out where it is, and there alone.
  await expect(sam.locator('#your-review').getByRole('alert')).toContainText('There was no answer')
  await expect(sam.getByRole('alert').filter({ hasText: 'There was no answer' })).toHaveCount(1)
  // Right over what they wrote, with nothing over the button to press again.
  await expect(sam.getByRole('region', { name: 'Notifications' }).getByText('That was not done.')).toHaveCount(0)
  await expect(sam.getByRole('heading', { name: 'Who does what', level: 1 })).toBeVisible()
  await expect(review).toHaveValue('Read on a train, all of it.')
  await sam.context().setOffline(false)
  await say(sam)
  await expect(sam.locator('#said').getByText('Read on a train, all of it.')).toHaveCount(1)
  await expect(review).toHaveValue('')
  await expect(sam.locator('#your-review').getByText(/There was no answer/)).toHaveCount(0)
})

test('a save that is refused is said where its button is, however long the form', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.setViewportSize({ width: 1500, height: 900 })
  const draft = await whoDoesWhat(ana)
  const notices = ana.getByRole('region', { name: 'Notifications' })
  const why = ana.getByLabel('Why is there one?')
  const save = ana.locator('form').filter({ has: why }).getByRole('button', { name: 'Save', exact: true })
  await ana.goto(`${draft}/procedures/lending-a-tool`)
  await unfold(ana, 'Change the steps')
  await unfold(ana, 'When it starts')
  await why.fill('An hour of writing.')
  await save.scrollIntoViewIfNeeded()
  await atRest(ana)
  const at = (await save.boundingBox())!.y

  await ana.context().setOffline(true)
  await save.click()
  await expect(notices.getByText('That was not done.')).toBeInViewport()
  await expect(notices.getByText(/^There was no answer/)).toBeInViewport()
  // Read out by the notice, and not a second time by the same over the form.
  await expect(ana.getByRole('alert').filter({ hasText: 'There was no answer' })).toHaveCount(1)
  await expect(ana.locator('main').getByRole('alert')).toHaveCount(0)
  // They are where they were, and so is what they wrote; the same is over the form, out of sight.
  await expect(save).toBeFocused()
  expect(Math.abs((await save.boundingBox())!.y - at)).toBeLessThanOrEqual(1)
  await expect(why).toHaveValue('An hour of writing.')
  await expect(ana.locator('main').getByText(/There was no answer/)).not.toBeInViewport()
  await ana.context().setOffline(false)

  // The site was updated since: the server knows nothing any more of what the page asks for.
  await ana.route('**/*', (route) => (route.request().method() === 'POST' ? route.continue({ headers: { ...route.request().headers(), 'next-action': `00${'ab'.repeat(20)}` } }) : route.continue()))
  await save.click()
  await expect(notices.getByText(/^This site has been updated since you opened this page.*Copy what you wrote, then load the page again\.$/)).toBeInViewport()
  await expect(why).toHaveValue('An hour of writing.')
  await ana.goto(draft)
  await part(ana, 'Changes')
  const { panel } = commenting(ana)
  await saying(ana, 'Ends when:').getByRole('link', { name: /^Comment on/ }).click()
  await panel.getByLabel('Your comment').fill('Before the update.')
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  await expect(panel.getByText(/^This site has been updated since you opened this page/)).toBeVisible()
  await expect(panel.getByLabel('Your comment')).toHaveValue('Before the update.')
  await panel.getByLabel('Your comment').fill('')
  await ana.unrouteAll({ behavior: 'wait' })

  // Refused by the server, and then taken: what was said of the first goes with it.
  const other = await ana.context().newPage()
  for (const page of [ana, other]) {
    await page.goto(`${draft}/procedures/lending-a-tool`)
    await unfold(page, 'Change the steps')
    await unfold(page, 'When it starts')
  }
  await other.getByLabel('Why is there one?').fill(`${FOR} Always.`)
  await press(other, 'Save')
  await why.fill('Something else.')
  await save.click()
  await expect(notices.getByText(/^Someone else changed this at the same time/)).toBeInViewport()
  await expect(why).toHaveValue('Something else.')
  await why.fill(FOR)
  await save.click()
  await expect(notices.getByText('Saved', { exact: true })).toBeVisible()
  await expect(notices.getByText('That was not done.')).toHaveCount(0)
})

test('a page stays where it is as a button on it is pressed, whatever comes of it', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.setViewportSize({ width: 1500, height: 900 })
  const draft = await whoDoesWhat(ana)
  const notices = ana.getByRole('region', { name: 'Notifications' })
  const editor = async (page: Page) => {
    await page.goto(`${draft}/procedures/lending-a-tool`)
    await unfold(page, 'Change the steps')
    await unfold(page, 'When it starts')
  }
  const at = () => ana.evaluate(() => window.scrollY)
  /** Every place it was scrolled to from here on. */
  const moves = () => ana.evaluate(() => Object.assign(window, { moves: [] as number[] }) && window.addEventListener('scroll', () => (window as unknown as { moves: number[] }).moves.push(window.scrollY)))
  const moved = () => ana.evaluate(() => (window as unknown as { moves: number[] }).moves)

  // Refused with what is wrong in sight; and then sent again from far below that.
  await editor(ana)
  const title = ana.getByLabel('Title', { exact: true })
  await title.evaluate((box) => window.scrollBy({ top: box.getBoundingClientRect().top - 300, behavior: 'instant' }))
  await title.focus()
  await ana.context().setOffline(true)
  await ana.keyboard.press('Enter')
  await expect(ana.locator('main').getByRole('alert')).toBeInViewport()
  const add = ana.getByRole('button', { name: 'Add a Step' })
  await add.evaluate((button) => button.scrollIntoView({ block: 'end', behavior: 'instant' }))
  await atRest(ana)
  await moves()
  await add.click()
  await expect(notices.getByText('That was not done.')).toBeVisible()
  await atRest(ana)
  expect(await moved()).toEqual([])
  await ana.context().setOffline(false)

  // The step it is on is gone by then, taken out somewhere else: the page is shorter for that, and no more than that.
  await editor(ana)
  const other = await ana.context().newPage()
  await editor(other)
  await other.getByRole('button', { name: 'Remove', exact: true }).filter({ visible: true }).last().click()
  await settled(other)
  const up = ana.getByRole('button', { name: 'Move Up' }).filter({ visible: true })
  const steps = await up.count()
  await up.last().evaluate((button) => button.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await atRest(ana)
  const was = await at()
  await up.last().click()
  await expect(notices.getByText(/^Someone else changed this at the same time/)).toBeVisible()
  await expect(up).toHaveCount(steps - 1)
  await atRest(ana)
  // Less what a notice that stays has room for past the page's end: that comes with the notice, and moves nothing.
  const end = await ana.evaluate(() => document.documentElement.scrollHeight - window.innerHeight - Number.parseFloat(getComputedStyle(document.body).paddingBlockEnd))
  expect(await at()).toBe(Math.min(was, end))

  // A form at the foot of a phone's window, and one that is under it by the time there is an answer: what is wrong comes in below what they are looking at.
  await ana.setViewportSize({ width: 390, height: 844 })
  await editor(ana)
  const remove = ana.getByRole('button', { name: 'Delete This Procedure', exact: true })
  const toFoot = () => remove.evaluate((button) => window.scrollBy({ top: button.getBoundingClientRect().top - (window.innerHeight - 50), behavior: 'instant' }))
  await toFoot()
  await atRest(ana)
  await ana.context().setOffline(true)
  await moves()
  await confirm(ana, 'Delete This Procedure', 'Delete It')
  await expect(ana.locator('main').getByText(/There was no answer/)).toHaveCount(1)
  await atRest(ana)
  expect(await moved()).toEqual([])
  await ana.context().setOffline(false)

  await editor(ana)
  await toFoot()
  let refuse = () => {}
  const slow = new Promise<void>((resolve) => (refuse = resolve))
  await ana.route('**/*', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    await slow
    await route.abort()
  })
  await remove.click()
  await ana.getByRole('alertdialog').getByRole('button', { name: 'Delete It', exact: true }).click()
  await expect(ana.locator('form[aria-busy=true]')).toHaveCount(1)
  await ana.mouse.move(195, 280)
  await ana.mouse.wheel(0, -600)
  await atRest(ana)
  await moves()
  refuse()
  await expect(notices.getByText(/^There was no answer/)).toBeVisible()
  await atRest(ana)
  expect(await moved()).toEqual([])
  await ana.unrouteAll({ behavior: 'ignoreErrors' })

  // As it was, for what comes after.
  await ana.goto(draft)
  await part(ana, 'History')
  await press(ana, 'Discard Changes Since the Last Version')
  await ana.goto(`${draft}/procedures/lending-a-tool`)
  await expect(ana.locator('main').getByText('checks it back in').first()).toBeVisible()
})

test('what never got through is still in its box, and an answer is one wherever it was begun', async ({ browser }) => {
  const sam = await signIn(browser, SAM)
  await sam.setViewportSize({ width: 1500, height: 900 })
  const draft = await whoDoesWhat(sam)
  await part(sam, 'Changes')
  const { panel } = commenting(sam)
  const [box, answer] = [panel.getByLabel('Your comment'), panel.getByLabel('Your reply')]
  const unsent = /^There was no answer/

  /** A box whose words were refused: they are in it, and why is read with it. */
  const isTold = async (refused: Locator) => {
    await expect(refused).toBeFocused()
    await expect(refused).toHaveAttribute('aria-invalid', 'true')
    await expect(refused).toHaveAccessibleDescription(unsent)
  }
  await saying(sam, 'Ends when:').getByRole('link', { name: /^Comment on/ }).click()
  await box.fill('Written on a train')
  await atRest(sam)
  const y = await sam.evaluate(() => window.scrollY)
  await sam.context().setOffline(true)
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  await expect(panel.getByText(unsent)).toBeVisible()
  await isTold(box)
  expect(await sam.evaluate(() => window.scrollY)).toBe(y)
  await expect(box).toHaveValue('Written on a train')
  await expect(sam.getByRole('heading', { name: 'Who does what', level: 1 })).toBeVisible()
  await sam.context().setOffline(false)
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  await expect(panel.getByRole('listitem').getByText('Written on a train')).toBeVisible()
  await answer.fill('In a tunnel')
  await sam.context().setOffline(true)
  await panel.getByRole('button', { name: 'Post Reply' }).click()
  await expect(panel.getByText(unsent)).toBeVisible()
  await isTold(answer)
  await expect(answer).toHaveValue('In a tunnel')
  // Nor does it take the button having focus, which a press does not give it in Safari: on the panel, or on nothing, is nowhere else either.
  for (const elsewhere of [() => panel.focus(), () => sam.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())]) {
    await elsewhere()
    await expect(answer).not.toBeFocused()
    await panel.getByRole('button', { name: 'Post Reply' }).evaluate((button: HTMLButtonElement) => button.click())
    await isTold(answer)
  }
  await sam.context().setOffline(false)
  // Not somebody who has gone on to something else by the time there is an answer.
  let refuse = () => {}
  const slow = new Promise<void>((resolve) => (refuse = resolve))
  await sam.route(`**${draft}`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    await slow
    await route.abort()
  })
  await panel.getByRole('button', { name: 'Post Reply' }).click()
  await expect(panel.locator('form[aria-busy=true]')).toHaveCount(1)
  await sam.getByLabel('What do you think?').focus()
  refuse()
  await expect(panel.locator('form[aria-busy=true]')).toHaveCount(0)
  await expect(panel.getByText(unsent)).toBeVisible()
  await drawn(sam)
  await expect(sam.getByLabel('What do you think?')).toBeFocused()
  await sam.unrouteAll({ behavior: 'wait' })
  await answer.fill('')
  await sam.keyboard.press('Escape')

  // Begun in the history, it is what is in the panel too; and the other way round, with the box in view.
  const said = sam.locator('#said [id^=comment-]').filter({ hasText: 'Written on a train' }).first()
  await part(sam, 'History')
  await said.getByRole('button', { name: 'Reply', exact: true }).click()
  await said.getByLabel('Your reply').fill('A long answer')
  await part(sam, 'Changes')
  await saying(sam, 'Ends when:').getByRole('link', { name: 'One comment' }).click()
  await expect(answer).toHaveValue('A long answer')
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel.getByText('Post your reply first, or clear it.')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Mark as Settled' })).toBeVisible()
  await answer.fill('A longer answer')
  await part(sam, 'History')
  await expect(said.getByLabel('Your reply')).toBeVisible()
  await expect(said.getByLabel('Your reply')).toHaveValue('A longer answer')
  await sam.context().setOffline(true)
  await said.getByRole('button', { name: 'Post Reply' }).click()
  await isTold(said.getByLabel('Your reply'))
  await sam.context().setOffline(false)
  await part(sam, 'Changes')
  await saying(sam, 'Ends when:').getByRole('link', { name: 'One comment' }).click()

  // On its way, it is not to be settled over; and once it is there the box is empty.
  let letGo = () => {}
  const held = new Promise<void>((resolve) => (letGo = resolve))
  await sam.route(`**${draft}`, async (route) => {
    if (route.request().method() === 'POST') await held
    await route.continue()
  })
  await panel.getByRole('button', { name: 'Post Reply' }).click()
  await expect(panel.locator('form[aria-busy=true]')).toHaveCount(1)
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel.getByText('Post your reply first, or clear it.')).toHaveCount(0)
  letGo()
  await expect(panel.getByRole('listitem').getByText('A longer answer', { exact: true })).toBeVisible()
  await sam.unrouteAll({ behavior: 'wait' })
  await expect(answer).toHaveValue('')
  await panel.getByRole('button', { name: 'Mark as Settled' }).click()
  await expect(panel).toHaveCount(0)
})

test('in the history a settled comment is folded away, and so are the lines further off from what one is on', async ({ browser }) => {
  const sam = await signIn(browser, SAM)
  await sam.setViewportSize({ width: 1500, height: 900 })
  const draft = await whoDoesWhat(sam)
  await part(sam, 'Changes')
  const { panel } = commenting(sam)
  const leave = async (line: string, words: string) => {
    await saying(sam, line).getByRole('link', { name: /^Comment on/ }).click()
    await panel.getByLabel('Your comment').fill(words)
    await panel.getByRole('button', { name: 'Post Comment' }).click()
    await expect(panel.getByRole('listitem').getByText(words)).toBeVisible()
  }
  await leave('2. The key holder checks', 'Folded once it is settled.')
  await panel.getByLabel('Your reply').first().fill('An answer in it.')
  await panel.getByRole('button', { name: 'Post Reply' }).first().click()
  await expect(panel.getByRole('listitem').getByText('An answer in it.', { exact: true })).toBeVisible()
  await sam.keyboard.press('Escape')
  await leave('Starts when:', 'With one line over it.')
  await sam.keyboard.press('Escape')
  await part(sam, 'History')
  const entry = (words: string) => sam.locator('#said [id^=comment-]').filter({ has: sam.getByRole('button', { name: /^(Mark as Settled|Open It Again)/, includeHidden: true }) }).filter({ hasText: words }).first()
  const [mine, other] = [entry('Folded once it is settled.'), entry('With one line over it.')]
  const place = (await mine.getAttribute('id'))!
  const answer = (await mine.locator('[data-reply]').getAttribute('id'))!
  const line = (words: string) => mine.getByText(words)

  // One on each side of it is in view; and further ones are where they were, once they are asked for.
  for (const near of ['1. The member asks', '3. The member brings it back']) await expect(line(near)).toBeVisible()
  const [over, under] = [['So tools go out', 'Starts when:'], ['4. The key holder checks it back in', 'Ends when:']]
  for (const further of [...over, ...under]) await expect(line(further)).toBeHidden()
  await mine.getByRole('button', { name: 'Show the 2 paragraphs before' }).click()
  for (const further of over) await expect(line(further)).toBeVisible()
  for (const further of under) await expect(line(further)).toBeHidden()
  await mine.getByRole('button', { name: 'Show the 2 paragraphs after' }).click()
  for (const further of under) await expect(line(further)).toBeVisible()
  // All of them read on as one text, each as far from the next as any other.
  await expect(async () => {
    const apart = await mine.locator('p').filter({ hasText: /^(So tools|Starts when|\d\. |What the comment is about: 2\. |Ends when)/ }).evaluateAll((lines) => lines.slice(1).map((line, index) => Math.round(line.getBoundingClientRect().top - lines[index].getBoundingClientRect().bottom)))
    expect(apart).toHaveLength(6)
    expect(new Set(apart).size).toBe(1)
  }).toPass()
  await mine.getByRole('button', { name: 'Hide the 2 paragraphs before' }).click()
  await expect(line(over[0])).toBeHidden()
  // With no more than one there, there is nothing to put away.
  await expect(other.getByRole('button', { name: /before$/ })).toHaveCount(0)
  await expect(other.getByRole('button', { name: 'Show the 2 paragraphs after' })).toBeVisible()

  // Settled, all that is left is who said so, where it was, and they are still at it.
  await mine.evaluate((there) => there.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await atRest(sam)
  const top = async () => Math.round((await mine.boundingBox())!.y)
  const was = await top()
  await mine.getByRole('button', { name: 'Mark as Settled' }).click()
  const fold = mine.getByRole('button', { name: 'Sam marked this as settled.' })
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await expect(line('Folded once it is settled.')).toBeHidden()
  await expect(mine).toBeFocused()
  // Within a pixel: the badge on the line over it is that little taller than its words.
  expect(Math.abs((await top()) - was)).toBeLessThanOrEqual(1)
  await expect(mine.locator('xpath=ancestor::li[1]').getByText('Settled', { exact: true })).toBeVisible()
  await expect(other.getByText('With one line over it.')).toBeVisible()
  await fold.click()
  await expect(line('Folded once it is settled.')).toBeVisible()
  await expect(line('An answer in it.')).toBeVisible()
  await fold.click()
  await expect(line('Folded once it is settled.')).toBeHidden()
  // On paper there is all of it.
  await sam.emulateMedia({ media: 'print' })
  await expect(line('Folded once it is settled.')).toBeVisible()
  await expect(mine.getByText('Sam marked this as settled.').filter({ visible: true })).toHaveCount(1)
  for (const further of [...over, ...under]) await expect(line(further)).toBeVisible()
  await sam.emulateMedia({ media: null })

  // A link to it opens it, and so does one to what was answered.
  for (const [to, words] of [[answer, 'An answer in it.'], [place, 'Folded once it is settled.']]) {
    await sam.goto('/drafts')
    await sam.goto(`${draft}#${to}`)
    await expect(sam.getByRole('tab', { name: 'History', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(line(words)).toBeInViewport()
    await expect(fold).toHaveAttribute('aria-expanded', 'true')
    await expect(sam.locator(`[id="${to}"]`)).toBeFocused()
  }

  // Open again, there is no fold round it, and they are at it still.
  await atRest(sam)
  const stood = await top()
  await mine.getByRole('button', { name: 'Open It Again' }).click()
  await expect(mine.getByRole('button', { name: 'Mark as Settled' })).toBeVisible()
  await expect(fold).toHaveCount(0)
  await expect(line('Folded once it is settled.')).toBeVisible()
  await expect(mine).toBeFocused()
  await atRest(sam)
  expect(Math.abs((await top()) - stood)).toBeLessThanOrEqual(1)
  for (const each of [mine, other]) {
    await each.getByRole('button', { name: 'Mark as Settled' }).click()
    await expect(each.getByRole('button', { name: 'Sam marked this as settled.' })).toBeVisible()
  }
})

test('a review that is half written is there still when somebody else’s arrives', async ({ browser }) => {
  const [kim, sam] = [await signIn(browser, 'kim-1@example.com'), await signIn(browser, SAM)]
  const draft = await whoDoesWhat(kim)
  await part(kim, 'Changes')
  const review = kim.getByLabel('What do you think?')
  await review.fill('I have read half of it, and')
  await sam.goto(draft)
  await part(sam, 'Changes')
  await sam.getByLabel('What do you think?').fill('Nothing from me.')
  await say(sam)
  // Theirs is on the page as soon as something draws it again.
  const { panel } = commenting(kim)
  await saying(kim, 'Ends when:').getByRole('link', { name: /^Comment on/ }).click()
  await panel.getByLabel('Your comment').fill('One small thing.')
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  await expect(panel.getByRole('listitem').getByText('One small thing.')).toBeVisible()
  await expect(kim.locator('#said').getByText('Nothing from me.')).toHaveCount(1)
  await expect(review).toHaveValue('I have read half of it, and')
  await say(kim)
  await expect(review).toHaveValue('')
})

test('what somebody writes of a draft that goes on to something else, or is given up meanwhile, does not go without a word', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const draft = await whoDoesWhat(sam)
  await part(sam, 'Changes')
  const { panel } = commenting(sam)
  const notices = sam.getByRole('region', { name: 'Notifications' })
  const plus = saying(sam, 'Ends when:').getByRole('link', { name: /^Comment on/ })
  await plus.click()
  await panel.getByLabel('Your comment').fill('Before it goes any further.')
  await ana.goto(draft)
  await settings(ana)
  await unfold(ana, 'Take it out of review')
  await confirm(ana, 'Take It Out of Review')
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  // It is taken. All of the page is another by then, which opens on its first part, with no panel to show it in.
  await expect(notices.getByText('Your comment is posted')).toBeVisible()
  await expect(sam.getByRole('tab', { name: 'Overview', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(sam.locator('#said').getByText('Before it goes any further.')).toHaveCount(1)

  await part(sam, 'Changes')
  await plus.click()
  await expect(panel.getByLabel('Your comment')).toHaveValue('')
  await panel.getByLabel('Your comment').fill('One last thing,\nand it is a long one.')
  await settings(ana)
  await confirm(ana, 'Give Up This Draft')
  await panel.getByRole('button', { name: 'Post Comment' }).click()
  // There is nothing to comment on any more, and nothing to post it with: what they wrote is there until they close it.
  await expect(sam.getByText('This draft was given up')).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'What you wrote was not posted' })).toBeVisible()
  await expect(panel.getByText(/^This draft is finished\. Copy what you wrote/)).toBeVisible()
  await expect(panel.getByLabel('Your comment')).toHaveValue('One last thing,\nand it is a long one.')
  await expect(panel.getByLabel('Your comment')).toBeFocused()
  await expect(panel.getByRole('button', { name: 'Post Comment' })).toBeHidden()
  await part(sam, 'History')
  await expect(panel).toBeVisible()
  await expect(sam.locator('#said').getByText('One last thing,')).toHaveCount(0)
  await sam.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(notices.getByText('What you wrote was not posted')).toHaveCount(0)
})

test('nothing under an answer moves while the same thing is asked again', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto('/policies/leading-live-music')
  const button = ana.getByRole('button', { name: 'See the Answer' })
  const under = () => button.evaluate((asks) => Math.round([...document.querySelectorAll('main h2')].find((heading) => asks.closest('form')!.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING)!.getBoundingClientRect().top + window.scrollY))
  await button.click()
  await settled(ana)
  // Around the answer, which is a status of its own.
  const said = ana.locator('main [role=status]:has([role=status])').last()
  await expect(said).not.toBeEmpty()
  const before = await under()
  let letGo = () => {}
  const held = new Promise<void>((resolve) => (letGo = resolve))
  await ana.route(
    () => true,
    async (route) => {
      if (route.request().method() === 'POST') await held
      await route.continue()
    }
  )
  await button.click()
  await expect(ana.locator('form[aria-busy=true]')).toHaveCount(1)
  // Not read meanwhile, being the answer to something else; and it is the answer that is out of sight, so that the next one is news.
  await expect(said).toBeVisible()
  await expect(said.locator('> *')).toBeHidden()
  expect(await under()).toBe(before)
  // Said aloud, that one is on its way, and then what it is: both are where a screen reader is, though the form is out of reach.
  const reader = await ana.context().newCDPSession(ana)
  const heard = async () => (await reader.send('Accessibility.getFullAXTree')).nodes.filter(({ ignored }) => !ignored)
  await expect.poll(async () => (await heard()).some(({ name }) => name?.value === 'Working out the answer…')).toBe(true)
  const { result } = await reader.send('Runtime.evaluate', { expression: `[...document.querySelectorAll('main [role=status]:has([role=status])')].at(-1)` })
  const { nodes } = await reader.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false })
  expect(nodes[0]).toMatchObject({ ignored: false, role: { value: 'status' } })
  letGo()
  await expect(ana.locator('form[aria-busy=true]')).toHaveCount(0)
  await expect(said.locator('> *')).toBeVisible()
  expect(await under()).toBe(before)
})

test('who checks somebody’s details is answered from the checklist, and written as who does what and in what order', async ({ browser }) => {
  const page = await signIn(browser, ANA)
  await page.goto('/checklist')
  const milestone = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'As more people join', exact: true }) })
  const more = milestone.getByRole('button', { name: /^\d+ things/ })
  if (await more.count()) await more.click()
  await page.getByRole('link', { name: 'Checking somebody’s details', exact: true }).click()
  await expect(page).toHaveURL(/\/drafts\/new\/checking-details$/)

  // Every question has an answer already: that they have to ask for a change, and that nothing is locked.
  const who = page.getByRole('combobox', { name: 'Who checks somebody’s details?' })
  await expect(who).toHaveValue(/^the /)
  await expect(page.getByRole('radio', { name: /^When the person asked for it/ })).toBeChecked()
  const locked = page.getByRole('group', { name: 'Which details are locked once they are checked?' }).getByRole('checkbox')
  await expect(locked).toHaveCount(4)
  for (const one of await locked.all()) await expect(one).not.toBeChecked()

  await who.fill('the Events Committee')
  await who.press('Escape')
  await page.getByRole('radio', { name: /^Also when they have not asked/ }).click()
  await locked.first().click()
  await press(page, 'Write It From These Answers')
  await expect(page).toHaveURL(/\/drafts\/[0-9a-f]+\/checklist\/checking-details$/)

  // What it wrote: who does it, what is never kept, that they are told, and what is locked.
  const written = page.getByRole('main')
  await expect(written).toContainText('Somebody’s name or address is checked by the Events Committee')
  await expect(written).toContainText('What is wrong in somebody’s account is put right by the Events Committee')
  await expect(written).toContainText('Whoever it is about is told each time what was changed, and by whom.')
  await expect(written).toContainText('locked, and is changed only once the change is checked')
  // And whom each comes to in the apps.
  await expect(written.getByText('In the apps: everybody on the Events Committee and any officer.', { exact: true })).toHaveCount(2)
  await expect(written.getByText('In the apps, it is locked by everybody on the Events Committee and any officer.', { exact: true })).toBeVisible()
  // And in what order, on a page of its own.
  await page.getByRole('link', { name: 'Somebody has a detail checked', exact: true }).click()
  await expect(written).toContainText('A legal name is checked by a document that they show (such as a driver’s license), a voided check of theirs, or the name on a payment from them.')
  await expect(written).toContainText('no copy, no picture and no number')

  // Its words changed by hand to something the apps cannot go by, the draft says so, with what they were.
  const draft = new URL(page.url()).pathname.split('/').slice(0, 3).join('/')
  await page.goto(`${draft}/policies/locking-a-checked-detail`)
  await unfold(page, 'Change how the rule works')
  await page.locator('main [name="outcomes.0.label"]').first().fill('kept as it is')
  await press(page, 'Save')
  await expect(written).toContainText('The words “kept as it is” were “locked, and is changed only once the change is checked”, which is what the apps go by.')
  await expect(written).toContainText('In the apps, it is locked by nobody.')
  await page.locator('main [name="outcomes.0.label"]').first().fill('locked, and is changed only once the change is checked')
  await press(page, 'Save')
  await expect(written).not.toContainText('which is what the apps go by')

  // With somebody in them who is nobody here, they let in an officer alone. That is no error, and can be adopted.
  await page.goto(`${draft}/policies/who-checks-somebodys-details`)
  await unfold(page, 'Change how the rule works')
  await page.locator('main [name="outcomes.0.label"]').first().fill('the Events Committee or our greeter')
  await press(page, 'Save')
  await expect(written.getByText('In the apps: any officer.', { exact: true }).first()).toBeVisible()
  await expect(written).toContainText('Nobody here is called “our greeter”, so in the apps only an officer can do this.')
  await page.goto(draft)
  await press(page, 'Send It for Review')
  const sam = await signIn(browser, SAM)
  await sam.goto(draft)
  await approve(sam)
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()

  // In force, each policy's own page says the same, and the overview has the one that names nobody.
  await sam.goto('/policies/putting-a-detail-right')
  await expect(sam.getByText('In the apps: everybody on the Events Committee and any officer.', { exact: true })).toBeVisible()
  await sam.goto('/policies/who-checks-somebodys-details')
  await expect(sam.getByText('In the apps: any officer.', { exact: true })).toBeVisible()
  await sam.goto('/')
  const nobody = sam.locator('section').filter({ has: sam.getByRole('heading', { name: 'Who does this is nobody here' }) })
  await expect(nobody.getByRole('listitem')).toHaveText([/^Who checks somebody’s details.*It says “our greeter”\.$/])
})

test('a committee that takes another name is offered one for its head, and is waited for by the name it has now', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const start = async (about: string) => {
    await ana.goto('/drafts')
    await ana.getByLabel('What is it about?').fill(about)
    await ana.keyboard.press('Tab')
    await ana.getByRole('button', { name: 'Start It', exact: true }).click()
    await expect(ana).toHaveURL(/\/drafts\/[0-9a-f]+/)
    return new URL(ana.url()).pathname
  }
  const send = async (draft: string) => {
    await ana.goto(draft)
    await press(ana, 'Send It for Review')
    await sam.goto(draft)
  }
  const alike = ana.locator('section').filter({ has: ana.getByRole('heading', { name: 'Two positions with one title' }) })

  const renaming = await start('The concerts have a committee of their own')
  await ana.goto(`${renaming}/structure`)
  await unfold(ana, 'Events Committee(?! Head)')
  const row = ana.locator('[data-row="events-committee"]')
  await row.getByLabel('Name', { exact: true }).fill('Concerts Committee')
  await press(ana, 'Save')
  await expect(row.getByText('Its head is still called “Events Committee Head”, after the name it had.')).toBeVisible()
  await ana.getByLabel('New committee').fill('Events Committee')
  await press(ana, 'Add a Committee')
  // As it is: that is advice, and in nobody's way. A new committee is the members' to vote for.
  await send(renaming)
  await part(sam, 'History')
  await expect(sam.getByText('Another position has this title too. In the apps, a role of that name counts for both. Give one of them another title.')).toBeVisible()
  await approve(sam)
  await unfold(sam, 'Write down how the vote went')
  await sam.getByLabel('The meeting was on').fill(today())
  for (const [label, votes] of [['For', '8'], ['Against', '1'], ['Entitled to vote', '10']]) await sam.getByLabel(label, { exact: true }).fill(votes)
  await press(sam, 'Save the Vote')
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()
  await ana.goto('/')
  await expect(alike.getByRole('listitem')).toHaveText(['Events Committee Head'])

  // Taken up, its head has a title of their own, and there is nothing left to say of it.
  const titling = await start('A title for the head of the concerts')
  await ana.goto(`${titling}/structure`)
  await unfold(ana, 'Concerts Committee(?! Head)')
  await press(ana, 'Call It “Concerts Committee Head”')
  await expect(ana.getByRole('button', { name: 'Call It “Concerts Committee Head”' })).toHaveCount(0)
  await expect(ana.locator('[data-row="events-committee-head"]').getByRole('button', { name: /^Concerts Committee Head/ })).toBeVisible()
  await send(titling)
  await approve(sam)
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()
  await ana.goto('/')
  await expect(alike).toHaveCount(0)

  // Nobody has been put on it by that name: the page says that it waits for somebody to be, and an officer has the way to the name to do it by.
  const concerts = await start('Another name for the concerts')
  await ana.goto(`${concerts}/programs/live-music`)
  await unfold(ana, 'Its name, and who runs it')
  await ana.getByLabel('What is it called?').fill('Music by the Pond')
  await press(ana, 'Save')
  await send(concerts)
  await expect(sam.getByText('Nobody is on the Concerts Committee by that name yet. Once somebody is, they can approve this.')).toBeVisible()
  await expect(sam.getByText('It waits for somebody to be on the Concerts Committee.')).toBeVisible()
  await expect(sam.getByText(/There is nothing for you to do/)).toHaveCount(0)
  await sam.getByRole('link', { name: 'For whoever sets up accounts: the name each goes by' }).click()
  await expect(sam).toHaveURL(/\/structure#names$/)
  // By its name alone: the id it keeps is what it was called before, and could be another's by now.
  await unfold(sam, 'For whoever sets up accounts')
  await expect(sam.locator('#names').locator('li').filter({ hasText: /^Concerts Committee$/ })).toHaveCount(1)
  await expect(sam.locator('#names code')).toHaveCount(0)
})

/** A new draft, by its address. */
const begin = async (page: Page, about: string): Promise<string> => {
  await page.goto('/drafts')
  await page.getByLabel('What is it about?').fill(about)
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(page).toHaveURL(/\/drafts\/[0-9a-f]+/)
  return new URL(page.url()).pathname
}
/** Put files in a draft as an agent gives them back, from those there are. */
const putFiles = async (page: Page, draft: string, change: (files: Record<string, object>) => Record<string, object>): Promise<void> => {
  await page.goto(`${draft}/agent`)
  const prompt = await (await page.request.get(`${draft}/agent/prompt`)).text()
  const files = JSON.parse(prompt.split('\n<files>\n')[1].split('\n</files>')[0]) as Record<string, object>
  await page.getByLabel('What your agent gave you').fill(JSON.stringify({ base: /"base": "([0-9a-f]+)"/.exec(prompt)![1], put: change(files) }))
  await page.getByRole('button', { name: 'See What It Changes' }).click()
  await press(page, 'Put It in the Draft')
  await expect(page).toHaveURL(new RegExp(`${draft}$`))
}
const STANDING = 'policies/member-in-good-standing.json'
const HOW_PAID = 'policies/how-the-dues-are-paid.json'
const SO_FAR = 'policies/member-in-good-standing/so-far'
/** The boxes on the page that has that rule count what is due so far. */
const soFarBoxes = (page: Page) => ({
  asked: page.getByLabel('What it asks, where that is so'),
  not: page.getByLabel('The same, where it is not so'),
  help: page.getByLabel('The note beside it'),
  told: page.getByLabel('What somebody is told when it is not so'),
  example: page.getByLabel('The title of an example where what is due so far is not paid'),
})

test('members can pay the dues in parts, as the form asks, and a rule that wants all of them first is advised on', async ({ browser }) => {
  test.setTimeout(150_000)
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  await ana.goto('/drafts')
  await ana.getByLabel('What is it about?').fill('Paying the dues in parts')
  await ana.keyboard.press('Tab')
  await ana.getByRole('button', { name: 'Start It', exact: true }).click()
  await expect(ana).toHaveURL(/\/drafts\/[0-9a-f]+/)
  const at = new URL(ana.url()).pathname

  // What the dues are, as other groups have it.
  await ana.goto(`${at}/checklist/good-standing`)
  const example = ana.locator('button[name="intent"][value="example:good-standing"]')
  if (await example.isHidden()) await unfold(ana, 'Do it another way')
  await example.click()
  await settled(ana)
  await ana.goto(`${at}/policies/dues`)
  await expect(ana.locator('main').getByText(/Dues are \$20 a year for each member, paid in January\./).first()).toBeVisible()
  // Good standing by its own questions: with dues, and by what is due so far.
  await ana.goto(`${at}/checklist/good-standing`)
  const pay = ana.getByRole('radiogroup', { name: 'Do members pay dues?' })
  if (await pay.isHidden()) await unfold(ana, 'Change your answers')
  await pay.getByRole('radio', { name: 'Yes', exact: true }).click()
  await press(ana, 'Write It From These Answers')
  await ana.goto(`${at}/policies/member-in-good-standing`)
  await expect(ana.locator('main').getByText("the member has paid what is due so far of this year's dues").first()).toBeVisible()

  // The first bylaws of this group, as their dues come with them. It changes them without a notice from here on, so that a day is enough for all that is voted on after it.
  await ana.goto(`${at}/bylaws`)
  await ana.getByLabel('Days in front of everyone before a vote').fill('0')
  await press(ana, 'Save')
  await expect(ana.getByLabel('Days in front of everyone before a vote')).toHaveValue('0')

  // Once a year, to begin with. What another way brings up comes with it, and goes with it.
  await ana.goto(`${at}/starters/dues-each-year`)
  const ways = ana.getByRole('group', { name: 'How can members pay?' })
  await expect(ways.getByRole('checkbox', { name: 'Once a year' })).toBeChecked()
  const [month, from, to] = [ana.getByLabel('Once a year: in which month?'), ana.getByRole('combobox', { name: 'From which month are the parts of the season paid?' }), ana.getByRole('combobox', { name: 'And until which month?' })]
  await expect(month).toHaveValue('March')
  await expect(from).toHaveCount(0)
  await ways.getByRole('checkbox', { name: 'In equal parts, over the season' }).click()
  await expect(from).toContainText('April')
  await expect(to).toContainText('October')
  await ways.getByRole('checkbox', { name: 'Once a year' }).click()
  await expect(month).toHaveCount(0)
  // There has to be some way to pay: with none, nothing is written, and what was unticked stays so.
  await ways.getByRole('checkbox', { name: 'In equal parts, over the season' }).click()
  await press(ana, 'Write It From These Answers')
  await expect(ana.getByRole('main').getByText('Fill in everything it asks for.')).toBeVisible()
  await expect(ways.getByRole('checkbox', { checked: true })).toHaveCount(0)
  await ways.getByRole('checkbox', { name: 'In equal parts, over the season' }).click()
  await ways.getByRole('checkbox', { name: 'Once a year' }).click()
  await month.fill('May')
  await pick(ana, 'And until which month?', 'September')
  // What a part is, where it is not the year's dues divided, is out of the way.
  await unfold(ana, '\\d+ more choices?')
  await expect(ana.getByLabel('What is one part, every month?')).toHaveCount(0)
  // What the parts come to is said beside it, as it is answered and as somebody types, and nothing under it moves.
  const [one, foot] = [ana.getByLabel('What is one part, over the season?'), ana.getByRole('button', { name: 'Write It From These Answers', exact: true })]
  await expect(ana.getByText('6 parts of about $3.33; the year is $20.')).toBeVisible()
  const standing = () => foot.evaluate((button) => Math.round(button.getBoundingClientRect().top + window.scrollY))
  const stood = await standing()
  await one.fill('12')
  await expect(ana.getByText('6 parts of $12 are $72; the year is $20.')).toBeVisible()
  await one.fill('a dozen')
  await expect(ana.getByText(/^\s*\d+ parts of/)).toHaveCount(0)
  expect(await standing()).toBe(stood)
  await one.fill('12')
  await press(ana, 'Write It From These Answers')
  await expect(ana.getByRole('heading', { name: 'Written down' })).toBeVisible()
  await ana.goto(`${at}/policies/how-the-dues-are-paid`)
  await expect(ana.locator('main').getByText('Dues are paid every year in May, all at once, or every month from April to September, in parts of $12.').first()).toBeVisible()
  // What the dues are says no more when they are paid.
  await ana.goto(`${at}/policies/dues`)
  await expect(ana.locator('main').getByText(/Dues are \$20 a year for each member\./).first()).toBeVisible()
  await expect(ana.locator('main').getByText(/January/)).toHaveCount(0)
  await ana.goto(`${at}/starters/dues-each-year`)
  await expect(ana.getByRole('main').getByRole('link', { name: 'How the dues are paid', exact: true })).toHaveAttribute('href', `${at}/policies/how-the-dues-are-paid`)
  // Asked again, it has what they said; and without JavaScript, what each answer brings up is there to be sent too, and a box that is ticked now is sent as one that was before.
  const off = await (await browser.newContext({ storageState: await ana.context().storageState(), javaScriptEnabled: false })).newPage()
  await off.goto(`${at}/starters/dues-each-year`)
  const way = (value: string) => off.locator(`input[name="answers.ways"][value="${value}"]`)
  await expect(way('yearly')).toBeChecked()
  await expect(way('season')).toBeChecked()
  await expect(way('monthly')).not.toBeChecked()
  await expect(off.getByLabel('Once a year: in which month?')).toHaveValue('May')
  await expect(off.locator('select[name="answers.season-to"]')).toHaveValue('september')
  await expect(off.getByLabel('What is one part, over the season?')).toHaveValue('12')
  await expect(off.getByText('6 parts of $12 are $72; the year is $20.')).toBeVisible()
  // With nothing ticked it is refused as well.
  for (const each of ['Once a year', 'In equal parts, over the season']) await off.getByText(each, { exact: true }).click()
  await off.getByRole('button', { name: 'Write It From These Answers', exact: true }).click()
  await expect(off.getByText('Fill in everything it asks for.')).toBeVisible()
  await off.goto(`${at}/starters/dues-each-year`)
  await off.getByLabel('Once a year: in which month?').fill('June')
  await off.getByText('In equal parts, every month', { exact: true }).click()
  await expect(way('monthly')).toBeChecked()
  await off.getByRole('button', { name: 'Write It From These Answers', exact: true }).click()
  await off.goto(`${at}/policies/how-the-dues-are-paid`)
  // All of it is there without JavaScript, and on a phone none of it is wider than the page: not the code either, which nothing folds away.
  await off.setViewportSize({ width: 390, height: 800 })
  const fits = await off.getByLabel('The policy, in your words').evaluate((field) => field.getBoundingClientRect().right <= document.documentElement.clientWidth)
  expect(fits).toBe(true)
  await expect(off.locator('main').getByText('Dues are paid every year in June, all at once; every month, in equal parts; or every month from April to September, in parts of $12.').first()).toBeVisible()

  // Good standing as documents from before have it, by all of the year's dues, and partly in the group's own words: that is said, and nothing is changed for it. And a way to pay of its own.
  const inFull = { negative: 'the member has not paid their dues in full', help: 'All of the $20 is in, and nothing less.', reason: 'Pay all of this year’s dues to be in good standing.', half: 'Has paid half of the $20 by June, and the rest is to come' }
  await putFiles(ana, at, (files) => {
    const whole = JSON.parse(JSON.stringify(files[STANDING]).replaceAll('dues-up-to-date', 'dues-paid').replaceAll('what is due so far of this year', 'this year')) as Record<'facts' | 'requirements' | 'examples', Record<string, unknown>[]>
    Object.assign(whole.facts.find(({ id }) => id === 'dues-paid')!, { negative: inFull.negative, help: inFull.help })
    Object.assign(whole.requirements.find(({ id }) => id === 'dues')!, { reason: inFull.reason })
    whole.examples.push({ ...whole.examples.find(({ id }) => id === 'forgot-dues')!, id: 'half', title: inFull.half })
    const paid = files[HOW_PAID] as { text: string; terms: object[] }
    const quarterly = { ...paid, text: `${paid.text} Or {quarter}, for {quarter-amount} each time.`, terms: [...paid.terms, { id: 'quarter', label: 'Each quarter', type: 'schedule', value: { every: 3, unit: 'month' } }, { id: 'quarter-amount', label: 'A quarter', type: 'money', value: 5 }] }
    return { [STANDING]: whole, [HOW_PAID]: quarterly }
  })
  await press(ana, 'Send It for Review')
  await sam.goto(at)
  await part(sam, 'History')
  await expect(sam.getByText(/whoever pays that way could not vote until the last one is paid/)).toHaveCount(1)
  await approve(sam)
  await unfold(sam, 'Write down how the vote went')
  await sam.getByLabel('The meeting was on').fill(today())
  for (const [label, votes] of [['For', '8'], ['Against', '1'], ['Entitled to vote', '10']]) await sam.getByLabel(label, { exact: true }).fill(votes)
  await press(sam, 'Save the Vote')
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()
  // In force, whoever can put it right has it on the overview.
  await ana.goto('/')
  const paying = ana.locator('section').filter({ has: ana.getByRole('heading', { name: 'Your documents do not agree on the dues' }) })
  await expect(paying.getByRole('listitem')).toHaveText([/^A member in good standing.*whoever pays in parts could not vote until the last one is paid\. On its page in a draft, “Count What Is Due So Far” has it go by that instead, with your own words for you to look over\./])
  await expect(paying.getByText('You can change them in a draft.')).toBeVisible()

  // It is no longer as the questions wrote it, so they are not to be answered again: in a draft, a page of its own has that one thing changed, with each text that speaks of the dues.
  const [next, again] = [await begin(ana, 'Counting what is due so far'), await begin(ana, 'Counting it by the keyboard')]
  const standingAt = (draft: string) => `${draft}/policies/member-in-good-standing`
  // The form for the ways to pay says which there are besides those it asks about, and that they stay.
  for (const page of [ana, off]) {
    await page.goto(`${next}/starters/dues-each-year`)
    await expect(page.getByText('You also offer: $5 each quarter. That stays as it is.')).toBeVisible()
  }
  const kept = (page: Page) => page.getByText(/whoever pays that way could not vote until the last one is paid/)
  // Without JavaScript first.
  await off.goto(standingAt(next))
  await expect(kept(off)).toHaveCount(1)
  await expect(off.getByText(/Answer “Good standing and voting” again/)).toHaveCount(0)
  await off.getByText('Count What Is Due So Far', { exact: true }).click()
  await expect(off).toHaveURL(new RegExp(`${standingAt(next)}/so-far$`))
  // What the questions wrote says it anew; the group's own words are there as they are, with why.
  const { asked, not, help, told, example: half } = soFarBoxes(off)
  await expect(asked).toHaveValue("the member has paid what is due so far of this year's dues")
  await expect(off.getByText("It says now: “the member has paid this year's dues”")).toBeVisible()
  for (const [box, words] of [[not, inFull.negative], [help, inFull.help], [told, inFull.reason], [half, inFull.half]] as const) await expect(box).toHaveValue(words)
  await expect(off.getByText('This may say something else than what is due so far. Change it if it does.')).toHaveCount(4)
  // One that has to say something is asked for again, with what was typed in the others; and nothing of it is in the draft.
  await not.fill('   ')
  await help.fill('Ask the treasurer.')
  await off.getByRole('button', { name: 'Save the Rule and These Texts', exact: true }).click()
  await expect(off.getByText('Fill in everything it asks for.')).toBeVisible()
  await expect(help).toHaveValue('Ask the treasurer.')
  await ana.goto(standingAt(next))
  await expect(kept(ana)).toHaveCount(1)
  // Then all of it is, at once.
  await not.fill('the member is behind with their dues')
  await told.fill('Pay what is due so far to be in good standing.')
  await half.fill('Has paid nothing by June')
  await off.getByRole('button', { name: 'Save the Rule and These Texts', exact: true }).click()
  await expect(off.getByText('It counts what is due so far', { exact: true })).toBeVisible()
  await off.getByText('Back to the Rule', { exact: true }).click()
  await expect(off).toHaveURL(new RegExp(`${standingAt(next)}$`))
  await expect(off.locator('main').getByText("the member has paid what is due so far of this year's dues").first()).toBeVisible()
  await expect(off.getByText('Count What Is Due So Far', { exact: true })).toHaveCount(0)
  await expect(kept(off)).toHaveCount(0)
  await ana.goto(standingAt(next))
  await expect(ana.locator('main')).not.toContainText(inFull.reason)
  await expect(ana.locator('main')).not.toContainText(inFull.half)
  await expect(ana.locator('main').getByText('Has paid nothing by June').first()).toBeAttached()
  // By the keyboard, whoever saves it is taken to where it says that it is done.
  await ana.goto(standingAt(again))
  await ana.locator('main a', { hasText: 'Count What Is Due So Far' }).focus()
  await ana.keyboard.press('Enter')
  await expect(ana).toHaveURL(new RegExp(`${standingAt(again)}/so-far$`))
  await soFarBoxes(ana).help.fill('')
  await ana.getByRole('button', { name: 'Save the Rule and These Texts', exact: true }).focus()
  await ana.keyboard.press('Enter')
  await expect(ana.getByRole('main').getByText('It counts what is due so far', { exact: true })).toBeVisible()
  await expect(ana.locator('*:focus')).toContainText('It counts what is due so far')
  // Their own words, left as they were, are as they were.
  await ana.keyboard.press('Tab')
  await ana.keyboard.press('Enter')
  await expect(ana).toHaveURL(new RegExp(`${standingAt(again)}$`))
  await expect(kept(ana)).toHaveCount(0)
  // There is nothing more to do there, and nothing of it is anywhere else's.
  await ana.goto(`${again}/policies/dues/so-far`)
  await expect(ana.getByText('There is nothing to change here in “Dues”.')).toBeVisible()
  await expect(ana.getByRole('button', { name: /^Save/ })).toHaveCount(0)
  await ana.getByRole('main').getByText('Back to the Rule', { exact: true }).click()
  await expect(ana).toHaveURL(new RegExp(`${again}/policies/dues$`))
})

test('whoever has a rule count what is due so far after somebody else changed it is told so, and has what they typed', async ({ browser }) => {
  test.setTimeout(150_000)
  // From what was adopted just now: a rule in the group's own words, that wants all of the dues, and dues that are paid in parts.
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const off = await (await browser.newContext({ storageState: await sam.context().storageState(), javaScriptEnabled: false })).newPage()
  const refused = (page: Page) => page.getByRole('main').getByText(/Someone else changed this at the same time/)
  const isDone = (page: Page) => page.getByRole('main').getByText('It counts what is due so far', { exact: true })
  const save = (page: Page, name = 'Save the Rule and These Texts') => page.getByRole('button', { name, exact: true })
  const ruleIn = async (draft: string): Promise<string> => {
    await ana.goto(`${draft}/policies/member-in-good-standing`)
    return (await ana.locator('main').innerHTML()).replaceAll('&amp;', '&')
  }

  // Another changed one of its texts: that is in its box by now, and what this one typed in another still is. Then what they save is both.
  const [changed, first, over] = [await begin(ana, 'A text of the rule'), await begin(ana, 'The first of two'), await begin(ana, 'No parts any more')]
  for (const page of [sam, off]) {
    await page.goto(`${changed}/${SO_FAR}`)
    const { help, told } = soFarBoxes(page)
    await expect(help).toHaveValue(page === sam ? 'All of the $20 is in, and nothing less.' : 'As the books of May have it.')
    const note = `As the books of ${page === sam ? 'May' : 'June'} have it.`
    await putFiles(ana, changed, (files) => ({ [STANDING]: JSON.parse(JSON.stringify(files[STANDING]).replace(/"help":"[^"]*"/, `"help":"${note}"`)) as object }))
    await told.fill('Pay what is due by now.')
    await save(page).click()
    await expect(refused(page)).toBeVisible()
    await expect(help).toHaveValue(note)
    await expect(page.getByText(`It says now: “${note}”`)).toBeVisible()
    await expect(told).toHaveValue('Pay what is due by now.')
    await expect(isDone(page)).toHaveCount(0)
  }
  await save(off).click()
  await expect(isDone(off)).toBeVisible()
  const both = await ruleIn(changed)
  for (const words of ['As the books of June have it.', 'Pay what is due by now.']) expect(both).toContain(words)

  // Another had it done first: it is said, and never that this one did it. The boxes are there, with what it says by now and what they typed.
  for (const page of [ana, sam, off]) await page.goto(`${first}/${SO_FAR}`)
  await soFarBoxes(ana).help.fill('Ask Ana.')
  await soFarBoxes(ana).told.fill('Ana says: pay up.')
  await save(ana).click()
  await expect(isDone(ana)).toBeVisible()
  await soFarBoxes(sam).told.fill('Sam says: pay up.')
  await save(sam).focus()
  await sam.keyboard.press('Enter')
  await soFarBoxes(off).told.fill('Lee says: pay up.')
  await save(off).click()
  for (const [page, words] of [[sam, 'Sam says: pay up.'], [off, 'Lee says: pay up.']] as const) {
    await expect(refused(page)).toBeVisible()
    await expect(page.getByText(/^“A member in good standing” counts what is due so far by now\. These are its texts as they are\./)).toBeVisible()
    await expect(isDone(page)).toHaveCount(0)
    await expect(soFarBoxes(page).told).toHaveValue(words)
    await expect(page.getByText('It says now: “Ana says: pay up.”')).toBeVisible()
    await expect(soFarBoxes(page).help).toHaveValue('Ask Ana.')
  }
  // They are where they were, and nothing of theirs is in the draft until they save it.
  await expect(save(sam, 'Save These Texts')).toBeFocused()
  expect(await ruleIn(first)).not.toMatch(/(?:Sam|Lee) says/)
  await sam.keyboard.press('Enter')
  await expect(isDone(sam)).toBeVisible()
  await expect(sam.locator('*:focus')).toContainText('It counts what is due so far')
  const saved = await ruleIn(first)
  for (const words of ['Ask Ana.', 'Sam says: pay up.']) expect(saved).toContain(words)
  // And so again for the third of them, over what the second saved.
  await save(off, 'Save These Texts').click()
  await expect(refused(off)).toBeVisible()
  await expect(soFarBoxes(off).told).toHaveValue('Lee says: pay up.')
  await expect(off.getByText('It says now: “Sam says: pay up.”')).toBeVisible()
  await save(off, 'Save These Texts').click()
  await expect(isDone(off)).toBeVisible()
  expect(await ruleIn(first)).toContain('Lee says: pay up.')

  // Nobody pays in parts any more: there is nothing to do, and what they typed is there to take with them.
  for (const page of [sam, off]) {
    await page.goto(`${over}/${SO_FAR}`)
    await soFarBoxes(page).told.fill('Pay what is due by now.')
  }
  await putFiles(ana, over, (files) => ({ [HOW_PAID]: { ...files[HOW_PAID], text: 'Dues are paid {yearly}.', terms: [{ id: 'yearly', label: 'Once a year', type: 'schedule', value: { every: 1, unit: 'year' } }] } }))
  for (const page of [sam, off]) {
    await save(page).click()
    await expect(refused(page)).toBeVisible()
    await expect(page.getByText(/^Nobody can pay the dues in parts as this draft has it/)).toBeVisible()
    await expect(page.getByRole('main').getByRole('listitem').getByText('“Pay what is due by now.”')).toBeVisible()
    await expect(isDone(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Save/ })).toHaveCount(0)
    // They come to it anew, and it says no more than that.
    await page.goto(`${over}/${SO_FAR}`)
    await expect(page.getByText(/^Nobody can pay the dues in parts as this draft has it/)).toBeVisible()
    await expect(refused(page)).toHaveCount(0)
    // Those documents name no month, which the form does not take for words that it cannot read.
    await page.goto(`${over}/starters/dues-each-year`)
    await expect(page.getByLabel('Once a year: in which month?')).toHaveValue('')
    await expect(page.getByText('Your documents don’t say this in a way that can be read here, so please say it.')).toBeVisible()
  }
  // Of a rule that asks for no dues it does not say that it can go on asking.
  await sam.goto(`${over}/policies/how-the-dues-are-paid/so-far`)
  await expect(sam.getByText(/^There is nothing to change here in “/)).toBeVisible()
  await expect(sam.getByText('can go on asking', { exact: false })).toHaveCount(0)
})

test('name tags can have the color of a role, and nobody is told that they lack it', async ({ browser }) => {
  test.setTimeout(150_000)
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const off = await (await browser.newContext({ storageState: await ana.context().storageState(), javaScriptEnabled: false })).newPage()
  // Not on the list of what is left; and on the whole one beside who checks somebody's details, with nothing to check off.
  await ana.goto('/')
  await expect(ana.getByRole('link', { name: 'Colors for name tags' })).toHaveCount(0)
  await ana.goto('/checklist')
  const colors = ana.getByRole('main').getByRole('listitem').filter({ has: ana.getByRole('link', { name: 'Colors for name tags', exact: true }) }).last()
  await expect(colors).toContainText('Only if you like')
  expect((await colors.textContent())!.match(/Only if you like/g)).toHaveLength(1)
  await expect(colors.locator('xpath=preceding-sibling::li[1]')).toContainText('Checking somebody’s details')

  // Whoever most often has a color is there to tick, and nobody is ticked. A color that is most likely nobody's here is out of the way.
  await colors.getByRole('link').click()
  await expect(ana).toHaveURL(/\/drafts\/new\/name-tag-colors$/)
  const blue = ana.getByRole('group', { name: 'Whose name tag is blue?' })
  await expect(blue.getByRole('checkbox', { name: 'The Events Committee' })).toBeVisible()
  for (const box of await ana.getByRole('main').getByRole('checkbox').all()) await expect(box).not.toBeChecked()
  await expect(ana.getByRole('radio', { name: 'White', exact: true })).toBeChecked()
  await expect(ana.getByRole('combobox', { name: 'Whose name tag is orange?' })).toBeHidden()
  await unfold(ana, '\\d more colors?')
  await expect(ana.getByRole('combobox', { name: 'Whose name tag is orange?' })).toHaveValue('')
  await blue.getByRole('checkbox', { name: 'The Events Committee' }).click()
  await ana.getByRole('combobox', { name: 'Anybody else in blue' }).fill('the bookkeeper')
  await ana.getByRole('combobox', { name: 'Anybody else in blue' }).press('Escape')
  await press(ana, 'Write It From These Answers')
  await expect(ana).toHaveURL(/\/drafts\/[0-9a-f]+\/checklist\/name-tag-colors$/)

  // In words, and as the apps read them: whoever is there has the color, and somebody who is nobody here is pointed out.
  const [draft] = new URL(ana.url()).pathname.split('/checklist/')
  const main = ana.getByRole('main')
  const row = (page: Page, said: RegExp) => page.getByRole('main').getByRole('listitem').filter({ hasText: said })
  await expect(main).toContainText('Name tags are blue for the Events Committee and the bookkeeper, and white for everybody else.')
  await expect(row(ana, /^Blue: everybody on the Events Committee\. Nobody here is called “the bookkeeper”\.$/)).toBeVisible()
  await expect(row(ana, /^White: everybody else$/)).toBeVisible()
  await ana.goto(`${draft}/policies/what-color-name-tags-are`)
  await expect(main).toContainText('Nobody here is called “the bookkeeper”, so by that name nobody’s name tag is blue.')

  // Changed by hand to another color, the words say one and the apps go by the other: the draft says so, once, until they say the same.
  const otherwise = 'The words say green for the Events Committee and the bookkeeper, and the apps go by blue.'
  await unfold(ana, 'Change how the rule works')
  const words = ana.getByLabel('The policy, in your words')
  await words.fill('Name tags are green for {blue}, and {everybody-else} for everybody else.')
  await press(ana, 'Save')
  await expect(main).toContainText(`${otherwise} Change your answers instead.`)
  await expect(main.getByText(otherwise)).toHaveCount(1)
  await ana.goto(`${draft}/checklist/name-tag-colors`)
  await expect(main.getByText(otherwise)).toHaveCount(1)
  await ana.goto(`${draft}/policies/what-color-name-tags-are`)
  await unfold(ana, 'Change how the rule works')
  await words.fill('Name tags are blue for {blue}, and {everybody-else} for everybody else.')
  await press(ana, 'Save')
  await expect(main).not.toContainText('The words say')

  // Without JavaScript, the same questions, answered as they were: what is ticked and what is typed is the answer.
  await off.goto(`${draft}/checklist/name-tag-colors`)
  await expect(off.locator('input[name="answers.blue"][value="the Events Committee"]')).toBeChecked()
  await expect(off.locator('input[name="answers.blue"][value="the Concerts Committee"]')).not.toBeChecked()
  await expect(off.getByLabel('Anybody else in blue')).toHaveValue('the bookkeeper')
  await off.getByLabel('Anybody else in blue').fill('')
  await off.getByLabel('Whose name tag is orange?').fill('the Concerts Committee')
  await off.getByRole('button', { name: 'Write It From These Answers' }).click()
  await expect(off.getByRole('main')).toContainText('Name tags are orange for the Concerts Committee, blue for the Events Committee, and white for everybody else. Somebody with two of these roles has the color of their position before that of a committee, and otherwise the color that comes first here.')
  await expect(row(off, /^Orange: everybody on the Concerts Committee$/)).toBeVisible()
  // Or the first of two, whatever it is for.
  await off.getByText('The color that comes first counts').click()
  await off.getByRole('button', { name: 'Write It From These Answers' }).click()
  await expect(off.getByRole('main')).toContainText('Somebody with two of these roles has the color that comes first here.')
  await expect(off.locator('input[name="answers.which-counts"][value="first-here"]')).toBeChecked()
  // And where the words don't say which, it is said beside them.
  const which = main.getByText('Somebody with two of these has the color that comes first here.', { exact: true })
  await ana.goto(`${draft}/policies/what-color-name-tags-are`)
  await expect(which).toHaveCount(0)
  await unfold(ana, 'Change how the rule works')
  await words.fill('Name tags are orange for {orange}, blue for {blue}, and {everybody-else} for everybody else. Somebody with two of these roles has that of their committee.')
  await press(ana, 'Save')
  await expect(which).toBeVisible()

  // Taken up, it is on the list like anything else, and says where it is.
  await ana.goto('/checklist')
  await expect(colors).toContainText('On its way in “Colors for name tags”')
  await expect(colors).not.toContainText('Only if you like')

  // In force with a name in it that nobody has here, the overview says which; the policy's own page says whose each color is.
  await off.goto(`${draft}/checklist/name-tag-colors`)
  await off.getByLabel('Anybody else in blue').fill('the bookkeeper')
  await off.getByRole('button', { name: 'Write It From These Answers' }).click()
  await expect(row(off, /^Blue: everybody on the Events Committee\. Nobody here is called/)).toBeVisible()
  // And with a color that the words say and the apps do not go by, that they do.
  await ana.goto(`${draft}/policies/what-color-name-tags-are`)
  await unfold(ana, 'Change how the rule works')
  await words.fill((await words.inputValue()).replace('orange for', 'purple for'))
  await press(ana, 'Save')
  await expect(main).toContainText('The words say purple for the Concerts Committee, and the apps go by orange.')
  await ana.goto(draft)
  await press(ana, 'Send It for Review')
  await sam.goto(draft)
  await approve(sam)
  await confirm(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted')).toBeVisible()
  await sam.goto('/')
  const nobodys = sam.locator('section').filter({ has: sam.getByRole('heading', { name: 'Somebody with a name tag color is nobody here' }) })
  await expect(nobodys.getByRole('listitem')).toHaveText([/^What color name tags are.*It is blue for “the bookkeeper”\.$/])
  const recolored = sam.locator('section').filter({ has: sam.getByRole('heading', { name: 'The words say another name tag color than the apps go by' }) })
  await expect(recolored.getByRole('listitem')).toHaveText([/^What color name tags are.*The words say purple for the Concerts Committee, and the apps go by orange\.$/])
  await nobodys.getByRole('link').click()
  await expect(row(sam, /^Orange: everybody on the Concerts Committee$/)).toBeVisible()
  await expect(sam.getByText('The words say purple for the Concerts Committee, and the apps go by orange.')).toBeVisible()
})

test('notice of a vote starts once everyone has been sent it, or an officer says that they were told another way', async ({ browser, request }) => {
  const [ana, lee] = [await signIn(browser, ANA), await signIn(browser, 'lee-1@example.com')]
  const answers = (code: number, status?: Record<string, unknown>) => request.post(`${MOCK_ID}/members/test/notices`, { data: { code, status } })
  const database = new pg.Client('postgres://postgres:postgres@127.0.0.1:30430/postgres?sslmode=disable')
  await database.connect()
  try {
    const waits = (page: Page) => page.getByText('Starts once everyone has been sent an email about it')
    const cannot = (page: Page) => page.getByText('Starts once everyone has been told another way: the email about it could not be sent')
    const told = (page: Page) => page.getByRole('heading', { name: 'Has everyone been told?' })
    const inWords = ana.getByLabel('In your words').last()
    await answers(503)
    // The bylaws ask for no notice yet: the first change to them does, and its own vote waits for no email.
    const first = await begin(ana, 'Who may speak')
    await ana.goto(`${first}/bylaws`)
    await press(ana, 'Add an Article')
    await ana.getByLabel('Title', { exact: true }).last().fill('Speaking')
    await ana.getByRole('button', { name: 'Add a Section' }).last().click()
    await settled(ana)
    await ana.getByLabel(/^Section \d+\.1$/).last().fill('Who may')
    await inWords.fill('Anyone who is there.')
    await ana.getByLabel('Days in front of everyone before a vote').fill('14')
    await press(ana, 'Save')
    await ana.goto(first)
    await press(ana, 'Send It for Review')
    await expect(ana.getByText('A vote at a meeting, since it changes the bylaws')).toBeVisible()
    await expect(waits(ana)).toHaveCount(0)
    for (const [label, value] of [['The meeting was on', today()], ['For', '9'], ['Against', '1'], ['Entitled to vote', '12']]) await ana.getByLabel(label, { exact: true }).fill(value)
    await press(ana, 'Save the Vote')
    await confirm(ana, 'Adopt It')
    await expect(ana.getByText('This was adopted')).toBeVisible()

    const draft = await begin(ana, 'For how long')
    await ana.goto(`${draft}/bylaws`)
    await inWords.fill('Anyone who is there, for five minutes.')
    await press(ana, 'Save')
    await ana.goto(draft)
    await press(ana, 'Send It for Review')
    await expect(waits(ana)).toBeVisible()
    await expect(told(ana)).toHaveCount(0)

    // Somebody has theirs on paper, and that is still to be mailed: everybody is told what it waits for.
    await database.query("update procedure_notices set letters = 1, next_at = now() + interval '1 day'")
    await ana.goto(draft)
    await expect(told(ana)).toBeVisible()
    await expect(ana.getByText('1 member gets this on paper, and that letter has not been mailed yet.', { exact: false })).toBeVisible()
    await expect(ana.getByRole('button', { name: 'Everyone Was Told Another Way' })).toHaveCount(0)

    // Two hours on it has still not gone to all of them: an officer can say that they know, and nobody else.
    await database.query('update procedure_notices set letters = 0, overdue = true')
    await lee.goto(draft)
    await expect(told(lee)).toBeVisible()
    await expect(lee.getByText('An officer can say that everyone was told another way.')).toBeVisible()
    await expect(lee.getByRole('button', { name: 'Everyone Was Told Another Way' })).toHaveCount(0)
    await ana.goto(draft)
    await expect(ana.getByLabel('The day the last of them was told')).toHaveValue(today())
    await press(ana, 'Everyone Was Told Another Way')
    await expect(ana.getByText('Ana said that everyone was told another way', { exact: false })).toBeVisible()
    await expect(waits(ana)).toHaveCount(0)

    // Changed, it is another: they are told of that one by email, once nobody has changed it again for a while.
    const changed = async (minutes: string, shows: () => Promise<void>) => {
      await ana.goto(`${draft}/bylaws`)
      await inWords.fill(`Anyone who is there, for ${minutes} minutes.`)
      await press(ana, 'Save')
      await ana.goto(draft)
      await saveVersion(ana, minutes)
      await press(ana, 'Save a Version')
      await part(ana, 'Overview')
      await expect(waits(ana)).toBeVisible()
      await database.query('update procedure_notices set next_at = now()')
      expect((await request.get('/api/webhooks/due')).status()).toBe(202)
      await expect(async () => {
        await ana.goto(draft)
        await expect(ana.getByRole('heading', { name: 'For how long', level: 1 })).toBeVisible()
        await expect(waits(ana)).toHaveCount(0, { timeout: 500 })
        await shows()
      }).toPass()
      await expect(ana.getByText('Ana said that everyone was told another way', { exact: false })).toHaveCount(0)
    }
    const soon = { timeout: 1_000 }
    // It reaches nobody: somebody is asked at once, and no notice begins by itself.
    await answers(200, { phase: 'Failed', unreached: 12 })
    await changed('four', () => expect(cannot(ana)).toBeVisible(soon))
    await expect(told(ana)).toBeVisible()
    await expect(ana.getByRole('button', { name: 'Everyone Was Told Another Way' })).toBeVisible()
    // It reaches all but two, whom somebody is to tell.
    await answers(200, { phase: 'Sent', unreached: 2 })
    await changed('three', () => expect(ana.getByText('2 members could not be sent the email about the vote', { exact: false })).toBeVisible(soon))
    await expect(cannot(ana)).toHaveCount(0)
    await expect(told(ana)).toBeVisible()
    await expect(ana.getByRole('button', { name: 'Everyone Was Told Another Way' })).toHaveCount(0)
    // And all of them.
    await answers(200, { phase: 'Sent', unreached: 0 })
    await changed('two', () => expect(ana.getByText(/^Until /)).toBeVisible(soon))
    await expect(told(ana)).toHaveCount(0)
  } finally {
    await answers(501)
    await database.end()
  }
})
