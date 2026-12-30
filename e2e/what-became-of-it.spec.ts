import { expect, test, type Browser, type Page } from '@playwright/test'
import { dayOf } from '../lib/handbook/dates.ts'
import { ofItsMeeting } from '../test/helpers/of-a-meeting.ts'
import { MOCK_ID, signInOn } from './sign-in.ts'

/**
 * What every button on a draft came to is said, in a word of its own: also on
 * a page from before, which somebody else has left behind meanwhile. Each is
 * pressed with JavaScript and without. It goes on from whatever is in force by
 * then, and puts a first draft into force where nothing is.
 */
test.describe.configure({ mode: 'serial' })

const [ANA, SAM] = ['ana-1@example.com', 'sam-1@example.com']
const today = () => dayOf({}, new Date())
const MINUTES = `${MOCK_ID}/meetings/became/minutes`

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
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first()
/** Press it, and say yes where that is asked first. */
const press = async (page: Page, name: string, isScripted = true) => {
  await button(page, name).click()
  const asks = page.getByRole('alertdialog')
  if (isScripted && (await asks.count()) > 0) await asks.getByRole('button', { name, exact: true }).click()
  if (isScripted) await settled(page)
}

const meetings = async (page: Page, path: string, body?: { apiVersion: string; kind: string; spec: object }) =>
  (await (await page.request.post(`${MOCK_ID}/meetings/test/ask`, { data: { path, body: body && { ...body, spec: ofItsMeeting(body.spec) } } })).json()) as { code: number; body: any }
const SMALL = 'who-approves-spending/small'
let nth = 0
/** Something that too few of the members were for, so that whoever looks after it is asked: what the treasurer approves alone. */
const tell = async (page: Page, value: number, more: object = {}) => {
  const spec = { uid: `became-${(nth += 1)}`, revision: 1, body: 'membership', heldOn: today(), minutes: MINUTES, motion: { title: `Up to $${value} for the treasurer`, text: `That the treasurer approve up to $${value} alone.` }, vote: { method: 'counted', adopted: true, present: 12, entitled: 12, inFavor: 3, against: 8 }, applies: { kind: 'setting', setting: SMALL, value }, ...more }
  const { code, body } = await meetings(page, 'decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec })
  expect(code, JSON.stringify(body)).toBe(201)
  return { spec, at: new URL(body.status.draft.editUrl).pathname as string }
}

test('something is in force, with a rule on spending', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const { body } = await meetings(ana, 'settings')
  if (body.items.some(({ metadata }: { metadata: { name: string } }) => metadata.name === SMALL)) return
  await ana.goto('/drafts/start')
  if (new URL(ana.url()).pathname === '/drafts/start') {
    await ana.getByLabel('What is your group called?').fill('Maple Street Garden')
    await ana.getByLabel('What is it for, in a sentence or two?').fill('To look after a shared garden')
    await ana.getByRole('radio', { name: 'Anyone who asks is a member' }).click()
    await press(ana, 'Write Our First Draft')
    await expect(ana.getByRole('heading', { name: 'Our first bylaws', level: 1 })).toBeVisible()
    await ana.goto(`${new URL(ana.url()).pathname}/checklist/spending`)
  } else await ana.goto('/drafts/new/spending')
  await press(ana, 'Write It From These Answers')
  await expect(ana).toHaveURL(/\/drafts\/(?!new\/)[^/]+/)
  const at = new URL(ana.url()).pathname.split('/').slice(0, 3).join('/')
  await ana.goto(at)
  await press(ana, 'Send It for Review')
  await sam.goto(at)
  await sam.getByRole('tab', { name: 'Changes' }).click()
  await press(sam, 'Approve')
  await sam.goto(at)
  if ((await sam.getByLabel('The meeting was on').count()) > 0) {
    await sam.getByLabel('The meeting was on').fill(today())
    for (const [label, votes] of [['For', '8'], ['Against', '0'], ['Entitled to vote', '10']]) await sam.getByLabel(label, { exact: true }).fill(votes)
    await press(sam, 'Save the Vote')
  }
  await sam.goto(at)
  await press(sam, 'Adopt It')
  await expect(sam.getByText('This was adopted', { exact: true })).toBeVisible()
})

/** That it was not done, and why: once on the page, and wherever that is, somebody who pressed the button is there. */
const isTold = async (page: Page, title: string, why: RegExp) => {
  const its = page.getByText(title, { exact: true })
  await expect(its).toHaveCount(1)
  const said = page.locator('[tabindex="-1"]').filter({ has: its }).last()
  await expect(said).toContainText(why)
  await expect(said).toBeInViewport()
  return said
}

test('nobody believes that they approved what they have not read: what was sent again since says so, and what they wrote stays', async ({ browser }) => {
  const [ana, sam, plain] = [await signIn(browser, ANA), await signIn(browser, SAM), await signIn(browser, SAM, false)]
  const { spec, at } = await tell(ana, 140)
  for (const page of [sam, plain]) {
    await page.goto(at)
    if (page === sam) await page.getByRole('tab', { name: 'Changes' }).click()
    await page.getByLabel('What do you think?').fill('It looks right to me.')
  }
  await tell(ana, 160, { uid: spec.uid, revision: 2 })
  for (const page of [sam, plain]) {
    await press(page, 'Approve', page === sam)
    const said = await isTold(page, 'Your approval was not counted', /Somebody sent it again after you opened this page, with something changed\. Read what changed first/)
    await expect(page.getByLabel('What do you think?')).toHaveValue('It looks right to me.')
    await expect(said.getByRole('link', { name: 'See What Changed' })).toHaveAttribute('href', new RegExp(`${at}/changes\\?since=`))
  }
  await sam.getByRole('link', { name: 'See What Changed' }).click()
  await expect(sam.getByRole('heading', { name: 'What changed since you opened it', level: 1 })).toBeVisible()
  await expect(sam.locator('del', { hasText: '140' }).first()).toBeVisible()
  await expect(sam.locator('ins', { hasText: '160' }).first()).toBeVisible()

  // On the page as it is now it counts, and that is said as well.
  await sam.goto(at)
  await sam.getByRole('tab', { name: 'Changes' }).click()
  await press(sam, 'Approve')
  await expect(sam.getByText('You approved it', { exact: true }).first()).toBeVisible()
  await plain.goto(at)
  await plain.getByLabel('What do you think?').first().fill('One more thing: who reads the receipts?')
  await press(plain, 'Comment', false)
  await expect(plain.getByText('Your comment is there for everybody who works on it', { exact: true })).toBeVisible()
  await expect(plain.getByLabel('What do you think?').first()).toHaveValue('')
  await ana.goto(`${at}/settings`)
  await press(ana, 'Give Up This Draft')
})

test('a vote on what the draft no longer says is not written down, and nobody has to type it twice', async ({ browser }) => {
  const [ana, sam, plain] = [await signIn(browser, ANA), await signIn(browser, SAM), await signIn(browser, SAM, false)]
  await ana.goto('/drafts/new/spending')
  await press(ana, 'Change It in a Draft')
  await expect(ana).toHaveURL(/\/drafts\/(?!new\/)[^/]+/)
  const at = new URL(ana.url()).pathname.split('/').slice(0, 3).join('/')
  const answer = async (value: string) => {
    await ana.goto(`${at}/checklist/spending`)
    const answers = ana.getByRole('button', { name: /^Change your answers/ })
    if ((await answers.getAttribute('aria-expanded')) !== 'true') await answers.click()
    await ana.getByLabel('Up to how much can the treasurer approve alone, if it is in the budget?').fill(value)
    await press(ana, 'Write It From These Answers')
    await ana.goto(at)
  }
  await answer('170')
  await press(ana, 'Send It for Review')
  // It takes no vote. The members can have adopted it all the same, and then it takes nobody's approval.
  const folded = /^The members voted on it/
  for (const page of [sam, plain]) {
    await page.goto(at)
    await expect(page.getByText('The executive committee approves it before it goes on the members’ agenda.', { exact: false }).first()).toBeVisible()
    if (page === sam) await page.getByRole('button', { name: folded }).click()
    await expect(page.getByText('what the members adopt at a meeting takes no committee’s approval', { exact: false })).toBeVisible()
    await page.getByLabel('The meeting was on').fill(today())
    for (const [label, votes] of [['For', '11'], ['Against', '1'], ['Entitled to vote', '12']]) await page.getByLabel(label, { exact: true }).fill(votes)
  }
  await answer('180')
  await press(ana, 'Send the Changes')
  for (const page of [sam, plain]) {
    await press(page, 'Save the Vote', page === sam)
    await isTold(page, 'The vote was not written down', /Somebody sent it again after you opened this page/)
    for (const [label, votes] of [['For', '11'], ['Against', '1'], ['Entitled to vote', '12']]) await expect(page.getByLabel(label, { exact: true })).toHaveValue(votes)
    await expect(page.getByLabel('The meeting was on')).toHaveValue(today())
  }
  await sam.goto(at)
  await sam.getByRole('button', { name: folded }).click()
  await sam.getByLabel('The meeting was on').fill(today())
  for (const [label, votes] of [['For', '11'], ['Against', '1'], ['Entitled to vote', '12']]) await sam.getByLabel(label, { exact: true }).fill(votes)
  await press(sam, 'Save the Vote')
  await expect(sam.getByText('The vote is written down', { exact: true }).first()).toBeVisible()
  await expect(sam.getByText('Ready to adopt', { exact: true })).toBeVisible()
  await expect(sam.getByRole('main')).not.toContainText('An approval from')

  // The app that the meeting was held in tells of one that day too: nobody but a person knows whether that is the same.
  const { version } = (await meetings(ana, `amendments/${at.split('/')[2]}`)).body.status
  const told = (revision: number, inFavor: number) => meetings(ana, `amendments/${at.split('/')[2]}/votes`, { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'AmendmentVote', spec: { version, revision, body: 'membership', heldOn: today(), minutes: MINUTES, inFavor, against: 12 - inFavor, abstained: 0, entitled: 12 } })
  expect((await told(1, 4)).body.status).toMatchObject({ counts: false, ready: false })
  await plain.goto(at)
  await sam.goto(at)
  // It takes an approval again until then, and the top of the page leads to where that is said.
  await expect(sam.getByRole('link', { name: 'Two votes of one day are written down: say which one counts' })).toBeVisible()
  const vote = sam.locator('#vote')
  await expect(vote.getByText(/^Two votes of .* are written down$/)).toBeVisible()
  await expect(vote.getByText(/^Meetings told of one: 4 for, 8 against/)).toBeVisible()
  await expect(vote.getByText(/wrote down the other by hand: 11 for, 1 against/)).toBeVisible()
  await expect(button(sam, 'Adopt It')).toHaveCount(0)
  // Told again meanwhile, it is not the vote that they had in front of them.
  await told(2, 5)
  for (const page of [sam, plain]) {
    await press(page, 'The One Written Down by Hand Counts', page === sam)
    await isTold(page, 'Neither vote was chosen', /./)
    await expect(page.locator('#vote').getByText(/^Meetings told of one: 5 for, 7 against/)).toBeVisible()
  }
  await press(plain, 'The One Written Down by Hand Counts', false)
  await expect(plain.getByText('It is written down which of the two counts', { exact: true })).toBeVisible()
  await expect(button(plain, 'Adopt It')).toBeVisible()
  await sam.goto(`${at}/settings`)
  await press(sam, 'Give Up This Draft')
  // On their way to the draft, they are told that it is done.
  await expect(sam).toHaveURL(new RegExp(`${at}$`))
  await expect(sam.getByText('The draft was given up', { exact: true }).first()).toBeVisible()
})

test('on the page of a draft’s settings, a button that came too late says so, and where the draft is', async ({ browser }) => {
  const [ana, sam, plain] = [await signIn(browser, ANA), await signIn(browser, SAM), await signIn(browser, SAM, false)]
  const { at } = await tell(ana, 190)
  for (const page of [ana, sam, plain]) {
    await page.goto(`${at}/settings`)
    if (page !== plain) await page.getByRole('button', { name: /^Take it out of review/ }).click()
  }
  await press(ana, 'Take It Out of Review')
  await expect(ana).toHaveURL(new RegExp(`${at}$`))
  await expect(ana.getByText('It is out of review', { exact: true }).first()).toBeVisible()
  // Whoever wants the same a moment later has what they wanted, and is told so.
  await press(sam, 'Take It Out of Review')
  await expect(sam).toHaveURL(new RegExp(`${at}$`))
  await expect(sam.getByText('It is out of review', { exact: true }).first()).toBeVisible()

  await sam.goto(`${at}/settings`)
  await ana.goto(`${at}/settings`)
  await press(ana, 'Give Up This Draft')
  await press(sam, 'Give Up This Draft')
  await isTold(sam, 'The draft was given up already', /Somebody gave it up after you opened this page/)
  await press(plain, 'Take It Out of Review', false)
  await isTold(plain, 'It was not taken out of review', /Somebody gave it up after you opened this page/)
  for (const page of [sam, plain]) {
    await expect(page.getByText('There is nothing left to do here with this draft.')).toBeVisible()
    await page.getByRole('button', { name: 'Go to the Draft' }).or(page.getByRole('link', { name: 'Go to the Draft' })).click()
    await expect(page.getByText('This draft was given up', { exact: true })).toBeVisible()
  }
})
