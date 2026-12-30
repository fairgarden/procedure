import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { dayOf } from '../lib/handbook/dates.ts'
import { ofItsMeeting } from '../test/helpers/of-a-meeting.ts'
import { MOCK_ID, signInOn } from './sign-in.ts'

/**
 * A day to meet on that people are free, and a vote on it that the meetings
 * service tells. It goes on from whatever is in force by then, and writes a
 * first draft of its own where nothing is, as it does when run alone.
 */
test.describe.configure({ mode: 'serial' })

const [ANA, SAM] = ['ana-1@example.com', 'sam-1@example.com']
const MINUTES = `${MOCK_ID}/meetings/minutes`
const today = () => dayOf({}, new Date())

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
const unfold = async (page: Page, name: string | RegExp) => {
  const trigger = page.getByRole('button', { name }).first()
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
}

/** The button that something opens with, and the one of the same name that it is said again with. */
const confirm = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).first().click()
  await page.getByRole('alertdialog').getByRole('button', { name, exact: true }).click()
}
/** How much of what is in a field it has no room for, in pixels. */
const cutOff = (field: Locator) =>
  field.evaluate((input: HTMLInputElement) => {
    const whole = input.cloneNode() as HTMLInputElement
    whole.style.cssText = 'position: absolute; inline-size: max-content; min-inline-size: 0; max-inline-size: none'
    input.after(whole)
    const missing = whole.getBoundingClientRect().width - input.getBoundingClientRect().width
    whole.remove()
    return Math.max(0, Math.round(missing))
  })
/** Whatever a vote is written down by hand with. */
const byHand = (page: Page) => page.getByRole('link', { name: /^Write Down (?:the|Another) Vote$/ }).or(page.getByRole('button', { name: 'Write down how the vote went' }))

/** What the meetings service is answered, as it asks for it. */
const meetings = async (page: Page, path: string, body?: unknown) =>
  (await (await page.request.post(`${MOCK_ID}/meetings/test/ask`, { data: { path, body } })).json()) as { code: number; body: any }
const vote = (page: Page, draft: string, spec: object) =>
  meetings(page, `amendments/${draft}/votes`, { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'AmendmentVote', spec: ofItsMeeting({ revision: 1, body: 'membership', heldOn: today(), abstained: 0, entitled: 12, minutes: MINUTES, ...spec }) })

/** The draft that changes when the members meet. */
let draft = ''

test('a day to meet is taken from the times that most people are free', async ({ browser }) => {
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
    // A group that has never answered it has the questions there; one that has changes its answers in a draft.
    await ana.goto('/drafts/new/meetings')
    const change = 'Change It in a Draft'
    const write = 'Write It From These Answers'
    await expect(ana.getByRole('button', { name: change, exact: true }).or(ana.getByRole('button', { name: write, exact: true })).first()).toBeVisible()
    await press(ana, (await ana.getByRole('button', { name: change, exact: true }).count()) > 0 ? change : write)
    await expect(ana).toHaveURL(/\/drafts\/(?!new\/)[^/]+/)
  }
  draft = new URL(ana.url()).pathname.split('/')[2]
  await ana.goto(`/drafts/${draft}/checklist/meetings`)
  await unfold(ana, 'Change your answers')

  // Under one line, whatever comes of it: nothing on the page moves as it arrives.
  const day = ana.getByRole('combobox', { name: 'On which day of the week?' })
  const starts = ana.getByLabel('At what time does it start?')
  await expect(ana.getByRole('table', { name: 'How many people are free' })).toBeHidden()
  await unfold(ana, 'See when people are free')
  const table = ana.getByRole('table', { name: 'How many people are free' })
  await expect(table).toBeVisible()
  await expect(ana.getByText(/^9 of 14 have said when they are free/)).toBeVisible()
  // The number is in each cell, and it is as dark as that is high.
  const sixPm = table.getByRole('row').filter({ has: ana.getByRole('rowheader', { name: '6 p.m.', exact: true }) })
  await expect(sixPm.getByRole('cell')).toHaveText(['5', '7', '4', '7', '2', '0', '0'], { useInnerText: true })
  const shade = (nth: number) => sixPm.getByRole('cell').nth(nth).evaluate((cell) => getComputedStyle(cell).backgroundColor)
  expect(await shade(1)).not.toBe(await shade(4))
  // Nobody is named, here or in what the page was sent.
  expect(await ana.content()).not.toMatch(/Somebody \d|somebody-\d/)

  // One touch, and it is in the fields; and anything somebody changes there is theirs.
  const best = ana.getByRole('radio', { name: 'Tuesday, 6:30 p.m. to 7:30 p.m.: 8 of 9 are free' })
  await ana.getByRole('radio', { name: /^Thursday, 6 p\.m\. to 7 p\.m\./ }).click()
  await expect(day).toHaveText(/Thursday/)
  await expect(starts).toHaveValue('18:00')
  await best.click()
  await expect(day).toHaveText(/Tuesday/)
  await expect(starts).toHaveValue('18:30')
  await expect(best).toBeChecked()
  await starts.fill('18:45')
  await expect(best).not.toBeChecked()
  await expect(starts).toHaveValue('18:45')
  await ana.getByRole('radio', { name: /^Thursday, 6 p\.m\. to 7 p\.m\./ }).click()
  await expect(starts).toHaveValue('18:00')

  // Counted again for as long as somebody picks, in its place: and whoever is not one to be told isn't.
  // The rest of the questions are folded away only while each still has the answer it came with.
  const longer = ana.getByRole('radio', { name: 'Two hours', exact: true })
  if (await longer.isHidden()) await unfold(ana, /more choices/)
  await longer.click()
  await expect(ana.getByText(/are free for a meeting of two hours that starts then/)).toBeVisible()
  await expect(sixPm.getByRole('cell')).toHaveText(['5', '7', '4', '6', '1', '0', '0'], { useInnerText: true })
  await expect(ana.getByRole('radio', { name: 'Tuesday, 6 p.m. to 8 p.m.: 7 of 9 are free' })).toBeVisible()
  await ana.getByRole('radio', { name: 'An hour', exact: true }).click()
  await expect(sixPm.getByRole('cell')).toHaveText(['5', '7', '4', '7', '2', '0', '0'], { useInnerText: true })
  await expect(ana.getByRole('radio', { name: /^Thursday, 6 p\.m\. to 7 p\.m\./ })).toBeChecked()
  for (const [asked, status] of [['membership/120', 200], ['membership/61', 404], ['anybody/60', 404]] as const) expect((await ana.request.get(`/when-free/${asked}`)).status(), asked).toBe(status)
  // Two sit on the board: the page is told that they are too few, and not how many there are, or have said.
  expect(await (await ana.request.get('/when-free/board/60')).json()).toEqual({ why: 'too-few' })
  await ana.route('**/when-free/membership/180', (route) => route.fulfill({ json: { why: 'too-few' } }))
  await ana.getByRole('radio', { name: 'Three hours', exact: true }).click()
  await expect(ana.getByText('Fewer than three people have said when they are free. There is something to see here once three have.')).toBeVisible()
  await expect(table).toHaveCount(0)
  await ana.getByRole('radio', { name: 'An hour', exact: true }).click()
  await expect(table).toBeVisible()
  await expect(ana.getByRole('radio', { name: /^Thursday, 6 p\.m\. to 7 p\.m\./ })).toBeChecked()
  const nobody = await browser.newContext()
  expect((await nobody.request.get('/when-free/membership/120')).status()).toBe(401)
  await nobody.close()

  // The whole of a time can be read, on every screen and in text twice as large.
  const text = await ana.context().newCDPSession(ana)
  await text.send('Page.enable')
  for (const standard of [16, 32]) {
    await text.send('Page.setFontSizes', { fontSizes: { standard, fixed: Math.round((standard * 13) / 16) } })
    for (const width of [320, 390, 768, 1280]) {
      await ana.setViewportSize({ width, height: 800 })
      await expect.poll(() => cutOff(starts), `${width} wide, ${standard} px text`).toBe(0)
    }
  }
  await text.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } })
  await press(ana, 'Write It From These Answers')
  await expect(ana.getByText(/first Thursday/i).first()).toBeVisible()
  await expect(ana.getByText('6 p.m.').first()).toBeVisible()
})

test('without JavaScript a day is picked as before, and the page is whole', async ({ browser }) => {
  const ana = await signIn(browser, ANA, false)
  await ana.goto(`/drafts/${draft}/checklist/meetings`)
  await expect(ana.getByText(/^When people are free is only shown with JavaScript on/)).toBeVisible()
  await expect(ana.getByRole('table', { name: 'How many people are free' })).toBeHidden()
  await expect(ana.getByLabel('At what time does it start?')).toHaveValue('18:00')
})

test('a reminder that is asked for sooner than there are minutes says when it goes out instead', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  const item = `/drafts/${draft}/checklist/holding-a-meeting`
  await ana.goto(item)
  const again = ana.getByRole('button', { name: 'Change your answers' })
  await expect(again.or(ana.getByLabel('How soon afterwards do they get the minutes?')).first()).toBeVisible()
  if (await again.count()) await unfold(ana, 'Change your answers')
  if (await ana.getByLabel('How long before that is a reminder sent?').isHidden()) await unfold(ana, /more choices/)
  const [after, remind] = [ana.getByLabel('How soon afterwards do they get the minutes?'), ana.getByLabel('How long before that is a reminder sent?')]
  const beside = ana.getByText(/^That is due in/)
  await after.fill('7')
  await remind.fill('5')
  await expect(beside).toHaveCount(0)
  const place = await remind.boundingBox()
  await after.fill('3')
  await expect(beside).toHaveText('That is due in 3 days, so the reminder goes out 2 days before it.')
  // Nothing moves for it.
  expect(await remind.boundingBox()).toEqual(place)
  await after.fill('1')
  await expect(beside).toHaveText('That is due in 1 day, so nobody is reminded.')
  await after.fill('3')
  await press(ana, 'Write It From These Answers')
  await expect(ana.getByText(/A reminder goes out 2 days before it is due/)).toBeVisible()
  // Without scripts it is there once the answers are kept.
  const plain = await signIn(browser, ANA, false)
  await plain.goto(item)
  await expect(plain.getByText('That is due in 3 days, so the reminder goes out 2 days before it.')).toBeVisible()
})

test('a vote that a meeting took is on the draft, with its minutes, and nobody writes down but a later one', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto(`/drafts/${draft}`)
  // Before anybody has been sent it, nobody can have voted on it.
  const listed = await meetings(ana, 'amendments')
  expect(listed.code).toBe(200)
  await press(ana, 'Send It for Review')
  await expect(byHand(ana).first()).toBeVisible()
  const read = await meetings(ana, `amendments/${draft}`)
  expect(read).toMatchObject({ code: 200, body: { kind: 'Amendment', status: { state: 'review' } } })
  const { version, texts } = read.body.status
  expect(texts.some(({ after }: { after: string | null }) => /Thursday/.test(after ?? ''))).toBe(true)

  // Too few of them were for it.
  expect(await vote(ana, draft, { version, inFavor: 2, against: 9 })).toMatchObject({ code: 201, body: { status: { counts: false, ready: false, missing: expect.arrayContaining(['It did not get enough votes.']) } } })
  await ana.reload()
  const it = ana.getByRole('article').filter({ hasText: 'That this draft be adopted' })
  await expect(it.getByText('Did not pass')).toBeVisible()
  await expect(it.getByText('Meetings', { exact: true })).toBeVisible()
  await expect(it.getByRole('link', { name: 'Read the Minutes' })).toHaveAttribute('href', MINUTES)
  await expect(byHand(ana)).toHaveCount(0)
  // Only one that was held after it, with nobody there to tell of it, is left to write down: that day still, where they say that it is another.
  await unfold(ana, 'Write down a later vote')
  const on = ana.getByLabel('The meeting was on')
  await expect(on).toHaveAttribute('min', today())
  await expect(on).toHaveValue('')
  await expect(ana.getByRole('checkbox', { name: 'It is another vote' })).toBeVisible()

  // Changed since, it is another text, which nobody has voted on.
  await ana.goto(`/drafts/${draft}/settings`)
  await unfold(ana, 'Take it out of review')
  await confirm(ana, 'Take It Out of Review')
  await settled(ana)
  await ana.goto(`/drafts/${draft}/checklist/meetings`)
  await unfold(ana, 'Change your answers')
  await ana.getByLabel('At what time does it start?').fill('19:00')
  await press(ana, 'Write It From These Answers')
  await expect(ana.getByText('7 p.m.').first()).toBeVisible()
  await ana.goto(`/drafts/${draft}`)
  await press(ana, 'Send It for Review')
  await expect(byHand(ana).first()).toBeVisible()
  expect(await vote(ana, draft, { version, inFavor: 12, against: 0 })).toMatchObject({ code: 409, body: { kind: 'Status', reason: 'Conflict' } })

  // Voted on again, all of them were for it. Told twice, it is written down once.
  const carried = { version: (await meetings(ana, `amendments/${draft}`)).body.status.version, inFavor: 12, against: 0 }
  expect(carried.version).not.toBe(version)
  expect(await vote(ana, draft, carried)).toMatchObject({ code: 201, body: { status: { counts: expect.any(Boolean) } } })
  expect(await vote(ana, draft, carried)).toMatchObject({ code: 200 })
  // Of another meeting, that voted on other words, it says nothing.
  expect(await vote(ana, draft, { inFavor: 11, against: 0, version: 'another', minutes: `${MOCK_ID}/another/minutes` })).toMatchObject({ code: 409, body: { kind: 'Status', reason: 'Conflict' } })
  await ana.reload()
  await expect(it.getByText('12 of the 12 entitled to vote took part')).toBeVisible()
  await expect(byHand(ana)).toHaveCount(0)
  await ana.getByRole('tab', { name: 'History' }).click()
  await expect(ana.getByText(/^Meetings wrote down the vote at the meeting on/)).toBeVisible()
  await expect(ana.getByRole('listitem').filter({ hasText: 'Meetings wrote down' }).getByRole('link', { name: 'Read the Minutes' })).toBeVisible()
})

test('a vote that was taken back is said at the draft, and nobody adopts it on that', async ({ browser }) => {
  const [sam, other, plain] = [await signIn(browser, SAM), await signIn(browser, SAM), await signIn(browser, SAM, false)]
  const at = `/drafts/${draft}`
  await sam.goto(at)
  await sam.getByRole('tab', { name: 'Changes' }).click()
  if (await sam.getByRole('button', { name: 'Approve', exact: true }).isVisible()) await press(sam, 'Approve')
  const { version } = (await meetings(sam, `amendments/${draft}`)).body.status
  const told = (revision: number, spec: object) => vote(sam, draft, { version, revision, inFavor: 12, against: 0, ...spec })
  const none = { taken: false, inFavor: 0, entitled: 0 }
  const adopt = (page: Page) => page.getByRole('button', { name: 'Adopt It', exact: true })
  /** Why it was not done, where the button was, with whoever pressed it there. */
  const isTold = async (page: Page, why: RegExp, title = 'It was not adopted') => {
    await expect(page.locator(':focus')).toContainText(title)
    await expect(page.locator(':focus')).toContainText(why)
    await expect(page.locator(':focus')).toBeInViewport()
  }
  const day = new Date(`${today()}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })

  // Three pages from before, and then there was no vote.
  for (const page of [sam, other, plain]) {
    await page.goto(at)
    await expect(adopt(page)).toBeVisible()
  }
  expect(await told(5, none)).toMatchObject({ code: 201, body: { status: { counts: false, ready: false } } })
  await confirm(sam, 'Adopt It')
  await isTold(sam, /The vote on it was taken back/)
  await adopt(plain).click()
  await isTold(plain, /The vote on it was taken back/)
  for (const page of [sam, plain]) await expect(adopt(page)).toHaveCount(0)
  // Where the vote was, that it is gone, and what there is now.
  const itsVote = sam.locator('#vote')
  await expect(itsVote).toContainText(`The vote of ${day} was taken back in Meetings`)
  await expect(itsVote).toContainText('There is no vote on it now.')
  await expect(itsVote.getByRole('link', { name: `Read the Minutes of ${day}` })).toHaveAttribute('href', MINUTES)
  await sam.getByRole('tab', { name: 'History' }).click()
  await expect(sam.getByText(/^Meetings took back the vote at the meeting on/)).toBeVisible()
  await expect(sam.getByText(/^Meetings wrote down the vote/)).toHaveCount(0)

  // Written down by hand of the same day, it is asked whether that is another.
  const write = async (page: Page, inFavor: string) => {
    await page.getByLabel('The meeting was on').fill(today())
    for (const [label, votes] of [['For', inFavor], ['Against', '0'], ['Entitled to vote', '12']]) await page.getByLabel(label, { exact: true }).fill(votes)
    await page.getByRole('button', { name: 'Save the Vote', exact: true }).click()
  }
  for (const page of [plain, other]) {
    await page.goto(at)
    await expect(page.locator('#vote').getByText(`The vote of ${day} was taken back in Meetings.`, { exact: false }).last()).toBeVisible()
    await write(page, '12')
    await expect(page.locator('#vote')).toContainText('The vote of that day was taken back in the app')
    await expect(page.getByLabel('For', { exact: true })).toHaveValue('12')
    await expect(page.getByLabel('The meeting was on')).toHaveValue(today())
  }
  await other.getByRole('checkbox', { name: 'It is another vote' }).click()
  await press(other, 'Save the Vote')
  await expect(adopt(other)).toBeVisible()

  // Somebody else was faster in another way: it is out of review, and then it is in force.
  for (const page of [sam, plain]) {
    await page.goto(at)
    await expect(adopt(page)).toBeVisible()
  }
  await other.goto(`${at}/settings`)
  await unfold(other, 'Take it out of review')
  await confirm(other, 'Take It Out of Review')
  await settled(other)
  await confirm(sam, 'Adopt It')
  await isTold(sam, /Somebody took it out of review after you opened this page/)
  await adopt(plain).click()
  await isTold(plain, /Somebody took it out of review after you opened this page/)
  // It is about nothing any more once the page has got further.
  await other.goto(at)
  await press(other, 'Send It for Review')
  for (const page of [sam, plain, other]) {
    await page.goto(at)
    await expect(adopt(page)).toBeVisible()
    await expect(page.getByText('It was not adopted')).toHaveCount(0)
  }
  await confirm(other, 'Adopt It')
  await expect(other.getByText('This was adopted', { exact: true })).toBeVisible()
  await confirm(sam, 'Adopt It')
  await isTold(sam, /It was adopted after you opened this page/, 'It was adopted already')
  await expect(sam.getByText('This was adopted', { exact: true })).toBeVisible()
  await adopt(plain).click()
  await isTold(plain, /It was adopted after you opened this page/, 'It was adopted already')
})
