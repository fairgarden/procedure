import { expect, test, type Browser, type Page } from '@playwright/test'
import { dayOf } from '../lib/handbook/dates.ts'
import { ofItsMeeting } from '../test/helpers/of-a-meeting.ts'
import { MOCK_ID, signInOn } from './sign-in.ts'

/**
 * What a meeting decided, as the meetings service tells it: the draft that
 * carries it out, the minutes it rests on once it is in force, and what those
 * put right. It goes on from whatever is in force by then, and puts a first
 * draft into force where nothing is, as it does when run alone.
 */
test.describe.configure({ mode: 'serial' })

const [ANA, SAM] = ['ana-1@example.com', 'sam-1@example.com']
const DAY = 86_400_000
const day = (from = 0) => dayOf({}, new Date(Date.now() + from * DAY))
const MINUTES = `${MOCK_ID}/meetings/minutes`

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
const confirm = async (page: Page, name: string, yes = name) => {
  await page.getByRole('button', { name, exact: true }).first().click()
  await page.getByRole('alertdialog').getByRole('button', { name: yes, exact: true }).click()
  await settled(page)
}
/** As the meetings service asks for it, and what that is answered. */
const meetings = async (page: Page, path: string, body?: { apiVersion: string; kind: string; spec: object }) => (await (await page.request.post(`${MOCK_ID}/meetings/test/ask`, { data: { path, body: body && { ...body, spec: ofItsMeeting(body.spec) } } })).json()) as { code: number; body: any }
let nth = 0
const tell = async (page: Page, more: object) => {
  const spec = {
    uid: `e2e-${(nth += 1)}`,
    revision: 1,
    body: 'membership',
    heldOn: day(),
    minutes: MINUTES,
    vote: { method: 'counted', adopted: true, present: 12, entitled: 12, inFavor: 12, against: 0 },
    applies: { kind: 'draft' },
    ...more,
  }
  const { code, body } = await meetings(page, 'decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec })
  expect(body.kind, JSON.stringify(body)).toBe('Decision')
  expect(code).toBe(201)
  return { uid: spec.uid, status: body.status, at: new URL(body.status.draft.editUrl).pathname as string }
}
/** Approve what a draft changes, by somebody on the executive committee: the rule on spending is theirs to look after. */
const agree = async (page: Page, at: string) => {
  await page.goto(at)
  await page.getByRole('tab', { name: 'Changes' }).click()
  await press(page, 'Approve')
}
/** Put a draft into force, by an officer who did not write it. */
const adopt = async (page: Page, at: string) => {
  await page.goto(at)
  await confirm(page, 'Adopt It')
  await expect(page.getByText('This was adopted', { exact: true })).toBeVisible()
}

test('something is in force, with a rule on spending', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto('/drafts/start')
  const first = new URL(ana.url()).pathname === '/drafts/start'
  if (first) {
    await ana.getByLabel('What is your group called?').fill('Maple Street Garden')
    await ana.getByLabel('What is it for, in a sentence or two?').fill('To look after a shared garden')
    await ana.getByRole('radio', { name: 'Anyone who asks is a member' }).click()
    await press(ana, 'Write Our First Draft')
    await expect(ana.getByRole('heading', { name: 'Our first bylaws', level: 1 })).toBeVisible()
    await ana.goto(`${new URL(ana.url()).pathname}/checklist/spending`)
  } else {
    const { body } = await meetings(ana, 'settings')
    if (body.items.some(({ status }: { status: { title: string } }) => status.title === 'Who approves spending')) return
    await ana.goto('/drafts/new/spending')
  }
  await press(ana, 'Write It From These Answers')
  await expect(ana).toHaveURL(/\/drafts\/(?!new\/)[^/]+/)
  const at = new URL(ana.url()).pathname.split('/').slice(0, 3).join('/')
  await ana.goto(at)
  await press(ana, 'Send It for Review')
  const sam = await signIn(browser, SAM)
  await sam.goto(at)
  await sam.getByRole('tab', { name: 'Changes' }).click()
  await press(sam, 'Approve')
  await sam.goto(at)
  if (first) {
    await expect(sam.getByLabel('The meeting was on')).toBeVisible()
    await sam.getByLabel('The meeting was on').fill(day())
    for (const [label, votes] of [['For', '8'], ['Against', '0'], ['Entitled to vote', '10']]) await sam.getByLabel(label, { exact: true }).fill(votes)
    await press(sam, 'Save the Vote')
  }
  await adopt(sam, at)
})

/** What the first test put in force: up to how much the treasurer approves alone. */
const SMALL = 'who-approves-spending/small'
const POLICY = '/policies/who-approves-spending'
const setTo = (value: number) => ({ applies: { kind: 'setting', setting: SMALL, value } })
const long = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })
const NEXT = `${MOCK_ID}/meetings/next/minutes`
/** The minutes put right at a later meeting, where nobody objected unless it says so. */
const corrected = (more: object = {}) => ({ corrected: { heldOn: day(-3), minutes: NEXT, vote: { method: 'consent', adopted: true, present: 12, entitled: 12 }, ...more } })
const statusOf = async (page: Page, uid: string) => (await meetings(page, `decisions/${uid}`)).body.status

test('what a meeting decides once is asked about here, and kept in Meetings', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  const roof = { body: 'executive', motion: { text: 'That we buy a new roof for the shed.' }, applies: { kind: 'purchase', name: 'A new roof for the shed', budget: 90_000 } }
  const send = (spec: object) => meetings(ana, 'decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec })
  // Far more than the rule on spending leaves to anybody but the members.
  expect((await send(roof)).body.status).toMatchObject({ texts: [], against: [{ policy: 'who-approves-spending', says: expect.stringMatching(/^It costs \$90,000/) }] })
  const { code, body } = await send({ ...roof, uid: 'the-roof', revision: 1, heldOn: day(), minutes: MINUTES, vote: { method: 'voice', adopted: true, present: 4, entitled: 5 } })
  expect({ code, reason: body.reason }).toEqual({ code: 422, reason: 'KeptInMeetings' })
  await ana.goto('/procedures')
  await expect(ana.getByRole('heading', { name: /Decisions of/ })).toHaveCount(0)
})

test('what the members decided is over the draft that carries it out, and it rests on minutes that are not approved yet', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  const text = 'That the treasurer approve up to $350 alone, so that nobody waits a month for a hose.'
  const { uid, status, at } = await tell(ana, { heldOn: day(-10), motion: { title: 'What the treasurer approves', text, movedBy: 'Bo L.' }, ...setTo(350) })
  // The executive committee looks after that rule. What the members decide takes nobody else's approval all the same.
  expect(status).toMatchObject({ state: 'ready', missing: [] })

  await ana.goto(at)
  await expect(ana.getByText('Ready to adopt', { exact: true })).toBeVisible()
  await expect(ana.getByRole('main')).not.toContainText(/An approval from|approves it/)
  const motion = ana.getByRole('article').filter({ has: ana.getByRole('heading', { name: 'What the treasurer approves' }) }).first()
  await expect(ana.getByRole('heading', { name: 'What was decided', exact: true })).toBeVisible()
  await expect(motion.getByText(text)).toBeVisible()
  await expect(motion.getByText('Bo L.')).toBeVisible()
  await expect(motion.getByText('The members', { exact: true })).toBeVisible()
  await expect(motion.getByText(/^By a counted vote\. 12 for, 0 against/)).toBeVisible()
  await expect(motion.getByRole('link', { name: 'Read the Minutes' })).toHaveAttribute('href', MINUTES)
  // Beside all that it changes as well, folded away.
  await ana.getByRole('tab', { name: 'Changes' }).click()
  await expect(ana.getByRole('button', { name: 'What was decided' })).toBeVisible()

  const sam = await signIn(browser, SAM)
  await adopt(sam, at)
  expect(await statusOf(ana, uid)).toMatchObject({ state: 'in-force', missing: [] })
  const unapproved = `Decided on ${long(day(-10))}. The minutes that have it are not approved yet.`
  for (const page of [at, POLICY, '/versions']) {
    await ana.goto(page)
    await expect(ana.getByText(unapproved).first(), page).toBeVisible()
  }

  // Put right with the minutes: a version of its own, after an officer puts it into force.
  const right = await tell(ana, { uid, revision: 2, heldOn: day(-10), motion: { title: 'What the treasurer approves', text }, ...setTo(325), ...corrected() })
  expect(right.status).toMatchObject({ state: 'in-force', corrections: [{ revision: 2, state: 'ready', missing: [] }] })
  const [{ draft }] = right.status.corrections
  const again = new URL(draft.editUrl).pathname
  await ana.goto(again)
  await expect(ana.getByText('This draft puts right what is in force, with the minutes of that meeting.', { exact: false }).first()).toBeVisible()
  await expect(ana.getByText('Nobody objected, and 12 of 12 were there.').first()).toBeVisible()
  await adopt(sam, again)

  // The version before it says where that was, and this one what it is.
  const approval = await meetings(ana, `decisions/${uid}/approval`, { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'DecisionApproval', spec: { revision: 1, heldOn: day(-3), minutes: NEXT } })
  expect(approval).toMatchObject({ code: 200, body: { status: { state: 'in-force', approved: { heldOn: day(-3) } } } })
  const put = `Corrected with the minutes of ${long(day(-10))}, approved on ${long(day(-3))}.`
  await ana.goto(POLICY)
  await expect(ana.getByText(put).first()).toBeVisible()
  await ana.goto('/versions')
  await expect(ana.getByText(put).first()).toBeVisible()
  await expect(ana.getByText(unapproved)).toHaveCount(0)
  const before = ana.getByRole('link', { name: /^version \d+$/ }).first()
  await expect(before).toBeVisible()
  await before.click()
  await expect(ana.getByText(put).first()).toBeVisible()
})

test('a correction with fewer votes than the change took waits, and says so', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  const told = { heldOn: day(-10), motion: { title: 'What the treasurer approves by now', text: 'That the treasurer approve up to $400 alone.' } }
  const { uid, at } = await tell(ana, { ...told, ...setTo(400) })
  const sam = await signIn(browser, SAM)
  await agree(sam, at)
  await adopt(sam, at)
  const { status } = await tell(ana, { uid, revision: 2, ...told, ...setTo(430), ...corrected({ vote: { method: 'counted', adopted: true, present: 12, entitled: 12, inFavor: 5, against: 6 } }) })
  expect(status).toMatchObject({ state: 'in-force', corrections: [{ state: 'waiting' }] })
  // After it comes why, where the documents in force say so.
  expect(status.missing[0]).toBe('The correction did not get as many votes as the change itself took.')
  await ana.goto(new URL(status.corrections[0].draft.editUrl).pathname)
  await expect(ana.getByText('It did not get as many votes as the change itself took.').first()).toBeVisible()
  await expect(ana.getByRole('button', { name: 'Adopt It', exact: true })).toHaveCount(0)
  // Not approved after all, its draft is given up, and what is in force stays.
  const lost = await meetings(ana, 'decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec: { uid, revision: 3, body: 'membership', minutes: MINUTES, vote: { method: 'counted', adopted: true, present: 12, entitled: 12, inFavor: 12, against: 0 }, ...told, ...setTo(430), ...corrected({ vote: { method: 'counted', adopted: false, present: 12, entitled: 12, inFavor: 5, against: 6 } }) } })
  expect(lost.body.status).toMatchObject({ state: 'in-force', missing: ['The correction was not approved.'], corrections: [{ state: 'given-up' }] })
})

test('a correction to what was changed again since waits for an officer to see both, and settle it', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const told = { heldOn: day(-10), motion: { title: 'What the treasurer approves this year', text: 'That the treasurer approve up to $500 alone.' } }
  const { uid, at } = await tell(ana, { ...told, ...setTo(500) })
  await agree(sam, at)
  await adopt(sam, at)
  const later = await tell(ana, { heldOn: day(-5), motion: { title: 'Once more', text: 'That the treasurer approve up to $600 alone.' }, ...setTo(600) })
  await agree(sam, later.at)
  await adopt(sam, later.at)
  const { status } = await tell(ana, { uid, revision: 2, ...told, ...setTo(520), ...corrected() })
  // And what that is, which the chair may know more of.
  const since = expect.stringMatching(/^Decided since about the same thing, on .*: “Once more”/)
  expect(status.missing).toEqual(['Something adopted since changes the same thing, and one of the two has to be chosen.', since])
  const [{ draft }] = status.corrections
  await sam.goto(new URL(draft.editUrl).pathname)
  await expect(sam.getByText('Both changed the same thing').first()).toBeVisible()
  await expect(sam.getByText('520').first()).toBeVisible()
  await expect(sam.getByText('600').first()).toBeVisible()
  await sam.getByRole('radio', { name: /^This draft.s: / }).check()
  await press(sam, 'Catch Up')
  await press(sam, 'Send It for Review')
  expect((await statusOf(ana, uid)).corrections).toMatchObject([{ state: 'ready', missing: [since] }])
  await adopt(sam, new URL(draft.editUrl).pathname)
  await sam.goto(POLICY)
  await expect(sam.getByText('$520').first()).toBeVisible()
})

test('a correction is over where somebody keeps what is in force', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const told = { heldOn: day(-10), motion: { title: 'What the treasurer approves for now', text: 'That the treasurer approve up to $700 alone.' } }
  const { uid, at } = await tell(ana, { ...told, ...setTo(700) })
  await agree(sam, at)
  await adopt(sam, at)
  const later = await tell(ana, { heldOn: day(-5), motion: { title: 'And once more', text: 'That the treasurer approve up to $800 alone.' }, ...setTo(800) })
  await agree(sam, later.at)
  await adopt(sam, later.at)
  const { status } = await tell(ana, { uid, revision: 2, ...told, ...setTo(720), ...corrected() })
  await sam.goto(new URL(status.corrections[0].draft.editUrl).pathname)
  await sam.getByRole('radio', { name: /^What is in force: / }).check()
  await press(sam, 'Catch Up')
  await expect(sam.getByText('What is in force stays as it is', { exact: true })).toBeVisible()
  await expect(sam.getByText('chose it over what this draft had in it', { exact: false })).toBeVisible()
  await expect(sam.getByText('What was decided is crossed out, and what is in force is underlined.').first()).toBeVisible()
  await expect(sam.getByText('This draft puts right what is in force', { exact: false })).toHaveCount(0)
  await expect(sam.getByRole('button', { name: 'Send It for Review' })).toHaveCount(0)
  await expect(sam.getByRole('link', { name: 'See the Checklist' })).toHaveCount(0)
  expect(await statusOf(ana, uid)).toMatchObject({ state: 'in-force', missing: ['Somebody chose what is in force over all of it, so that stays as it is.'], corrections: [{ state: 'given-up' }] })
})

/** Answer the question on spending again, in a draft: what the treasurer approves alone. */
const answerAgain = async (page: Page, at: string, value: string) => {
  await page.goto(`${at}/checklist/spending`)
  // Of a draft that was started to change them, they are open already.
  const answers = page.getByRole('button', { name: /^Change your answers/ })
  if ((await answers.getAttribute('aria-expanded')) !== 'true') await answers.click()
  await page.getByLabel('Up to how much can the treasurer approve alone, if it is in the budget?').fill(value)
  await press(page, 'Write It From These Answers')
  await page.goto(at)
}

test('a draft that says something else than was decided says so, and has that put back; or is adopted as what somebody else decided', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const { uid, at } = await tell(ana, { heldOn: day(-4), motion: { title: 'What the treasurer approves from now on', text: 'That the treasurer approve up to $450 alone.' }, ...setTo(450) })
  await answerAgain(ana, at, '460')
  // Over what there is to do, and folded over what it changes.
  const other = ana.getByText('This draft says something else than what was decided', { exact: true })
  await expect(other.first()).toBeVisible()
  await expect(ana.getByText('What was decided is crossed out, and what this draft says instead is underlined.').first()).toBeVisible()
  await expect(ana.locator('del', { hasText: '450' }).first()).toBeVisible()
  await expect(ana.locator('ins', { hasText: '460' }).first()).toBeVisible()
  await confirm(ana, 'Put Back What Was Decided')
  await expect(other).toHaveCount(0)
  // Theirs to look after, it is theirs to change all the same, and no decision of the meeting.
  await answerAgain(ana, at, '460')
  await press(ana, 'Send the Changes')
  expect(await statusOf(ana, uid)).toMatchObject({ state: 'waiting', missing: ['The draft says something else than what was decided.', 'Somebody on the executive committee still has to approve it.'], differs: [{ title: 'Who approves spending' }] })
  await agree(sam, at)
  await adopt(sam, at)
  await expect(sam.getByText('Something else was adopted than what was decided', { exact: true }).first()).toBeVisible()
  expect(await statusOf(ana, uid)).toMatchObject({ state: 'something-else', differs: [{ title: 'Who approves spending' }] })
  await ana.goto(POLICY)
  await expect(ana.getByText('$460').first()).toBeVisible()
  await expect(ana.getByText(`Decided on ${long(day(-4))}.`, { exact: false })).toHaveCount(0)
  await ana.goto('/versions')
  await expect(ana.getByText(`A meeting decided something else on ${long(day(-4))}.`, { exact: false }).first()).toBeVisible()
  await ana.getByRole('link', { name: 'See Both' }).first().click()
  await expect(ana.getByRole('heading', { name: 'What was decided, and what was adopted' })).toBeVisible()
  await expect(ana.locator('#decided').locator('del', { hasText: '450' }).first()).toBeVisible()
  await expect(ana.locator('#decided').locator('ins', { hasText: '460' }).first()).toBeVisible()
})

/** Press a button by the keyboard, and say yes where that is asked first. */
const byKeyboard = async (page: Page, name: string, isAsked = true) => {
  await page.getByRole('button', { name, exact: true }).first().focus()
  await page.keyboard.press('Enter')
  if (isAsked) {
    await page.getByRole('alertdialog').getByRole('button', { name, exact: true }).focus()
    await page.keyboard.press('Enter')
  }
  await settled(page)
}
/** Whoever pressed it is where it says what came of that, and not nowhere on the page. */
const isAt = (page: Page, says: string) => expect.poll(() => page.evaluate(() => (document.activeElement === document.body ? '' : ((document.activeElement as HTMLElement | null)?.innerText ?? '')))).toContain(says)

test('whoever does it by the keyboard is taken to what came of it', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  const { uid, at } = await tell(ana, { heldOn: day(-4), motion: { title: 'What the treasurer approves by hand', text: 'That the treasurer approve up to $465 alone.' }, ...setTo(465) })
  await answerAgain(ana, at, '466')
  await byKeyboard(ana, 'Put Back What Was Decided')
  await isAt(ana, 'That the treasurer approve up to $465 alone.')
  await answerAgain(ana, at, '467')
  await byKeyboard(ana, 'Send the Changes', false)
  await isAt(ana, 'Not ready to adopt yet')
  await confirm(ana, 'Put Back What Was Decided')
  await byKeyboard(ana, 'Send the Changes', false)
  expect((await statusOf(ana, uid)).differs).toBeUndefined()
  await ana.goto(`${at}/settings`)
  await confirm(ana, 'Give Up This Draft')
})

/** Somebody's own draft of the same, in review. */
const ownDraft = async (page: Page, value: string) => {
  await page.goto('/drafts/new/spending')
  await press(page, 'Change It in a Draft')
  await expect(page).toHaveURL(/\/drafts\/(?!new\/)[^/]+/)
  const at = new URL(page.url()).pathname.split('/').slice(0, 3).join('/')
  await answerAgain(page, at, value)
  await byKeyboard(page, 'Send It for Review', false)
  await isAt(page, 'Not ready to adopt yet')
  return at
}
const keepInForce = async (page: Page, at: string) => {
  await page.goto(at)
  await page.getByRole('radio', { name: /^What is in force: / }).check()
  await press(page, 'Catch Up')
}
/** Nothing more is asked of anybody but to give it up. */
const isOver = async (page: Page, title: string) => {
  await expect(page.getByText(title, { exact: true })).toBeVisible()
  await expect(page.getByText('There is nothing more to do with it, and you can give it up.', { exact: false })).toBeVisible()
  await expect(page.getByText('Nothing is written yet', { exact: false })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /^Start With/ })).toHaveCount(0)
  for (const name of ['In this draft', 'Changed so far', 'Not ready to adopt yet', 'Not ready to send yet']) await expect(page.getByRole('heading', { name, exact: true }), name).toHaveCount(0)
  for (const name of ['Send It for Review', 'Send the Changes', 'Catch Up', 'Adopt It', 'Approve']) await expect(page.getByRole('button', { name, exact: true }), name).toHaveCount(0)
}
const KEPT = 'What is in force stays as it is'
const SAID = 'What it says is in force already'
const GIVEN_UP = 'This draft was given up'

test('an ordinary draft that was given up is that, with something left in it or with nothing', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const [some, none, other] = [await ownDraft(ana, '471'), await ownDraft(ana, '472'), await ownDraft(ana, '473')]
  await agree(sam, other)
  await adopt(sam, other)
  await keepInForce(ana, none)
  await isOver(ana, KEPT)
  for (const at of [none, some]) {
    await ana.goto(at === some ? `${at}/settings` : at)
    await (at === some ? confirm(ana, 'Give Up This Draft') : byKeyboard(ana, 'Give Up This Draft'))
    if (at === none) await isAt(ana, GIVEN_UP)
    await ana.goto(at)
    await expect(ana.getByText(GIVEN_UP, { exact: true })).toBeVisible()
    for (const title of [KEPT, SAID]) await expect(ana.getByText(title, { exact: true })).toHaveCount(0)
  }
})

test('somebody’s own draft that carries out a decision says which way nothing is left in it, and is theirs to give up', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const carriedBy = async (at: string, text: string) => {
    const name = at.split('/')[2]
    const { version } = (await meetings(ana, `amendments/${name}`)).body.status
    return tell(ana, { motion: { text }, applies: { kind: 'draft', name, version } })
  }
  const [mine, same] = [await ownDraft(ana, '481'), await ownDraft(ana, '482')]
  const [kept, said] = [await carriedBy(mine, 'That the treasurer approve up to $481 alone.'), await carriedBy(same, 'That the treasurer approve up to $482 alone.')]
  const other = await ownDraft(ana, '482')
  await agree(sam, other)
  await adopt(sam, other)

  await keepInForce(ana, mine)
  await isOver(ana, KEPT)
  expect(await statusOf(ana, kept.uid)).toMatchObject({ state: 'given-up', missing: ['Somebody chose what is in force over all of it, so that stays as it is.'], draft: { state: 'open' } })
  await confirm(ana, 'Give Up This Draft')
  await ana.goto(mine)
  await expect(ana.getByText(KEPT, { exact: true })).toBeVisible()
  await expect(ana.getByText('chose it over what this draft had in it', { exact: false })).toBeVisible()

  await ana.goto(same)
  await isOver(ana, SAID)
  expect(await statusOf(ana, said.uid)).toMatchObject({ state: 'in-force', missing: [] })
  await confirm(ana, 'Give Up This Draft')
  await ana.goto(same)
  await expect(ana.getByText(SAID, { exact: true })).toBeVisible()
  expect(await statusOf(ana, said.uid)).toMatchObject({ state: 'in-force', missing: [], draft: { state: 'closed' } })
})

test('a decision that begins on a later day waits for it, and says so as any other draft does', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const [later, waits] = [day(40), `It takes effect on ${long(day(40))}.`]
  const told = { heldOn: day(-10), motion: { title: 'More for the treasurer, but later', text: 'That the treasurer approve up to $530 alone, from next season.' } }
  const { uid, status, at } = await tell(ana, { ...told, ...setTo(530), effectiveOn: later })
  expect(status).toMatchObject({ state: 'waiting', effectiveOn: later })
  await agree(sam, at)
  // Other meetings have decided on the same amount since, which is said after it.
  expect(await statusOf(ana, uid)).toMatchObject({ state: 'waiting', missing: expect.arrayContaining([waits]), effectiveOn: later })
  await sam.goto(at)
  const facts = sam.getByRole('article').filter({ has: sam.getByRole('heading', { name: told.motion.title }) }).first()
  await expect(facts.getByText('Takes effect', { exact: true })).toBeVisible()
  await expect(facts.getByText(long(later))).toBeVisible()
  await expect(sam.getByText(`An officer can adopt it from ${long(later)}`, { exact: false }).first()).toBeVisible()
  await expect(sam.getByRole('button', { name: 'Adopt It', exact: true })).toHaveCount(0)

  // Another day is something else than they decided, like any other words.
  await ana.goto(`${at}/settings`)
  await ana.getByRole('button', { name: /^Take it out of review/ }).click()
  await confirm(ana, 'Take It Out of Review')
  await ana.goto(`${at}/settings`)
  await ana.getByLabel('When does it take effect?').fill('')
  await press(ana, 'Save')
  await ana.goto(at)
  await expect(ana.getByText('This draft says something else than what was decided', { exact: true }).first()).toBeVisible()
  await expect(ana.getByText(`What was decided takes effect on ${long(later)}.`, { exact: false }).first()).toBeVisible()
  await expect(ana.getByText('This draft takes effect as soon as it is adopted.', { exact: false }).first()).toBeVisible()
  expect(await statusOf(ana, uid)).toMatchObject({ state: 'waiting', differs: [{ title: 'When it takes effect', decided: waits }] })
  await confirm(ana, 'Put Back What Was Decided')
  await expect(ana.getByText('This draft says something else than what was decided', { exact: true })).toHaveCount(0)

  // The minutes had the day wrong: it is at once. And in force, they put right only what is said of it.
  expect((await tell(ana, { uid, revision: 2, ...told, ...setTo(530), ...corrected() })).status).not.toHaveProperty('effectiveOn')
  await ana.goto(at)
  if ((await ana.getByRole('button', { name: 'Send It for Review', exact: true }).count()) > 0) await press(ana, 'Send It for Review')
  await agree(sam, at)
  await sam.goto(at)
  await byKeyboard(sam, 'Adopt It')
  await isAt(sam, 'This was adopted')
  const right = await tell(ana, { uid, revision: 3, ...told, ...setTo(530), effectiveOn: day(30), corrected: { ...corrected().corrected, heldOn: day(-2) } })
  expect(right.status).toMatchObject({ state: 'in-force', missing: [], corrections: [{ state: 'in-force', effectiveOn: day(30) }] })
  await ana.goto(POLICY)
  await expect(ana.getByText(`The minutes were put right on ${long(day(-2))}: it was to take effect on ${long(day(30))}.`, { exact: false }).first()).toBeVisible()
})

test('decisions about one thing each have their turn, and whoever adopts one is told what was decided since', async ({ browser }) => {
  const [ana, sam] = [await signIn(browser, ANA), await signIn(browser, SAM)]
  const { items } = (await meetings(ana, 'settings')).body as { items: { metadata: { name: string }; status: { value: number } }[] }
  const before = items.find(({ metadata }) => metadata.name === SMALL)!.status.value
  /** One that the documents say already has no draft, so there is no page of it to go to. */
  const send = async (spec: object) => (await meetings(ana, 'decisions', { apiVersion: 'procedure.fairgarden.org/v1alpha1', kind: 'Decision', spec })).body.status
  const vote = { method: 'counted', adopted: true, present: 12, entitled: 12, inFavor: 12, against: 0 }
  const [season, winter, stays] = ['More for the treasurer this season', 'As before for the treasurer in winter', 'No more for the treasurer']
  const { uid, at } = await tell(ana, { heldOn: day(-10), effectiveOn: day(-1), motion: { title: season, text: 'That the treasurer approve more alone this season.' }, ...setTo(before + 30) })
  const inWinter = { uid: 'e2e-winter', revision: 1, body: 'membership', heldOn: day(-10), effectiveOn: day(30), minutes: MINUTES, vote, motion: { title: winter, text: 'That the treasurer approve as much as before in winter.' }, ...setTo(before) }
  const waits = await send(inWinter)
  expect(waits).toMatchObject({ state: 'waiting', missing: [`The documents say this already. It is looked at again on ${long(day(30))}.`] })
  expect(waits).not.toHaveProperty('draft')
  const asItIs = { uid: 'e2e-stays', revision: 1, body: 'membership', heldOn: day(-2), minutes: NEXT, vote, motion: { title: stays, text: 'That what the treasurer approves alone stay as it is.' }, ...setTo(before) }
  expect(await send(asItIs)).toMatchObject({ state: 'waiting', missing: [`The documents say this already. “${season}” is on its way and changes the same thing, so this is looked at again once that is in force, or given up.`] })

  // Its day has come: an officer sees it first thing, and that it takes nothing more, as the members decided it.
  const isLate = `It was to take effect on ${long(day(-1))}`
  await sam.goto('/')
  await expect(sam.getByText(isLate).first()).toBeVisible()
  await expect(sam.getByRole('link', { name: `Look Over “${season}” to Adopt It` })).toBeVisible()
  await sam.goto('/drafts')
  await expect(sam.getByRole('main').getByRole('heading', { level: 2 }).first()).toHaveText(season)
  await expect(sam.getByText(isLate).first()).toBeVisible()

  // What was decided since is worth a look to anybody who reads it, and beside the button of whoever adopts it.
  await ana.goto(at)
  await ana.getByRole('link', { name: 'Something was decided since about the same thing' }).click()
  const since = ana.locator('#since')
  await expect(since.getByRole('heading', { name: 'Decided since about the same thing' })).toBeInViewport()
  await expect(since.getByRole('article').filter({ has: ana.getByRole('heading', { name: stays }) }).getByRole('link', { name: 'Read the Minutes' })).toHaveAttribute('href', NEXT)
  // The same meeting decided on the winter: it knew of both.
  await expect(since.getByRole('heading', { name: winter })).toHaveCount(0)
  await agree(sam, at)
  expect(await statusOf(ana, uid)).toMatchObject({ state: 'ready', missing: expect.arrayContaining([`Decided since about the same thing, on ${long(day(-2))}: “${stays}”. The chair can say whether that took its place.`]) })
  await sam.goto('/')
  await expect(sam.getByText(`${isLate} · Ready: it has everything it takes`)).toBeVisible()
  await sam.getByRole('link', { name: `Look Over “${season}” to Adopt It` }).click()
  await expect(sam.getByText(`Decided since about the same thing, on ${long(day(-2))}: “${stays}”.`, { exact: false })).toBeVisible()
  await adopt(sam, at)
  expect(await statusOf(ana, uid)).toMatchObject({ state: 'in-force', missing: [] })

  // Both have their draft from now on. With the one in force, nothing is left for the other until its day.
  const [turned, stayed] = [await statusOf(ana, 'e2e-winter'), await statusOf(ana, 'e2e-stays')]
  expect(turned).toMatchObject({ state: 'waiting', effectiveOn: day(30), draft: { title: winter, state: 'review' } })
  expect(stayed).toMatchObject({ state: 'ready', draft: { title: stays, state: 'review' } })
  const [turnedAt, stayedAt] = [turned, stayed].map(({ draft }) => new URL(draft.editUrl).pathname)
  await agree(sam, stayedAt)
  await adopt(sam, stayedAt)
  await sam.goto(turnedAt)
  await expect(sam.getByText(SAID, { exact: true })).toBeVisible()
  await expect(sam.getByText(`What was decided is for ${long(day(30))}, so it is looked at again then.`, { exact: false })).toBeVisible()
  await expect(sam.getByRole('button', { name: 'Give Up This Draft' })).toHaveCount(0)

  // The chair says that it didn’t hold after all: told again as not adopted, it waits for nothing any more.
  expect(await send({ ...inWinter, revision: 2, vote: { ...vote, adopted: false } })).toMatchObject({ state: 'given-up' })
  await sam.goto(turnedAt)
  await expect(sam.getByText(GIVEN_UP, { exact: true })).toBeVisible()
})

test('a motion that nobody has written a policy for is a draft to write in, with the motion over it', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  const { uid, status, at } = await tell(ana, { motion: { text: 'That somebody write down who may use the shed in winter.' }, applies: { kind: 'draft' } })
  expect(status).toMatchObject({ state: 'to-write', missing: ['Somebody has to write it, and send it for review.'] })
  await ana.goto(at)
  // Its words are its name, and are said once.
  const words = 'That somebody write down who may use the shed in winter'
  await expect(ana.getByRole('heading', { name: words, level: 1, exact: true })).toBeVisible()
  await expect(ana.getByRole('article').getByText(words)).toHaveCount(1)
  await expect(ana.getByText('Nobody has written it yet. This draft is the place for it.')).toBeVisible()
  await expect(ana.getByRole('heading', { name: 'What is next', exact: true })).toBeVisible()
  // Begun from its words, in the chapter somebody chose, it is theirs to write on.
  await expect(ana.getByRole('link', { name: 'See the Checklist' })).toBeVisible()
  await expect(ana.getByText('You can begin with the words of the motion', { exact: false }).first()).toBeVisible()
  // None is picked for anybody: which one it is says who looks after the policy.
  const chapter = ana.getByRole('combobox', { name: 'Which chapter does it belong in?' })
  await expect(chapter).toHaveText(/Choose a chapter/)
  await press(ana, 'Write It as a Policy')
  await expect(ana.getByRole('alert').getByText('Choose a chapter for it first.')).toBeVisible()
  await chapter.click()
  await ana.getByRole('option', { name: 'A new chapter', exact: true }).click()
  await press(ana, 'Write It as a Policy')
  await expect(ana).toHaveURL(new RegExp(`${at}/policies/`))
  await expect(ana.getByRole('textbox', { name: 'The policy, in your words' })).toHaveValue(`${words}.`)
  await ana.goto(at)
  // It is begun before it is saved as a version, and nobody is offered to begin it twice.
  await expect(ana.getByText('This draft carries it out. Read whether it says what was decided.').first()).toBeVisible()
  await expect(ana.getByRole('button', { name: 'Write It as a Policy' })).toHaveCount(0)
  expect((await statusOf(ana, uid)).state).not.toBe('given-up')
  await ana.goto(`${at}/settings`)
  await confirm(ana, 'Give Up This Draft')
  expect(await statusOf(ana, uid)).toMatchObject({ state: 'given-up' })
})

test('with no JavaScript, a motion can be begun as a policy too', async ({ browser }) => {
  const plain = await signIn(browser, ANA, false)
  const { at } = await tell(plain, { motion: { text: 'That the last one out lock the gate.' }, applies: { kind: 'draft' } })
  await plain.goto(at)
  await plain.getByRole('button', { name: 'Write It as a Policy' }).click()
  await expect(plain.getByText('Choose a chapter for it first.').first()).toBeVisible()
  await plain.getByLabel('Which chapter does it belong in?').selectOption({ label: 'A new chapter' })
  await plain.getByRole('button', { name: 'Write It as a Policy' }).click()
  await expect(plain).toHaveURL(new RegExp(`${at}/policies/`))
})

test('whether the words of a change can still be changed at the meeting is asked with the notice and the votes, and a changed one starts its notice over', async ({ browser }) => {
  const ana = await signIn(browser, ANA)
  await ana.goto('/drafts/new/changing-the-bylaws')
  // A group that has answered it changes its answers in a draft; one that never has is asked right there.
  const change = ana.getByRole('button', { name: 'Change It in a Draft', exact: true })
  const write = ana.getByRole('button', { name: 'Write It From These Answers', exact: true })
  await expect(change.or(write).first()).toBeVisible()
  if ((await change.count()) > 0) {
    await press(ana, 'Change It in a Draft')
    await expect(ana).toHaveURL(/\/drafts\/(?!new\/)[^/]+/)
  }
  const asked = ana.getByRole('radiogroup', { name: 'Can the words of a change still be changed at the meeting?' })
  await expect(asked).toBeVisible()
  await expect(asked.getByRole('radio', { name: /^No, it is voted on as it was sent/ })).toBeChecked()
  await expect(asked.getByText('Dues that were to go up by $10 can go up by $5 there, and not by $20.')).toBeVisible()
  const notice = ana.getByLabel('How long before the meeting do members see a change, word for word?')
  await notice.fill('21')
  await press(ana, 'Write It From These Answers')
  await expect(ana).toHaveURL(/\/drafts\/(?!new\/)[^/]+/)
  const at = new URL(ana.url()).pathname.split('/').slice(0, 3).join('/')
  await ana.goto(at)
  await press(ana, 'Send It for Review')
  await ana.goto(`${at}/checklist/changing-the-bylaws`)
  await ana.getByRole('button', { name: /^Change your answers/ }).click()
  await notice.fill('30')
  await press(ana, 'Write It From These Answers')
  await ana.goto(at)
  await press(ana, 'Send the Changes')
  await ana.goto(at)
  await expect(ana.getByText('Your bylaws have a change voted on in the words that were sent out', { exact: false }).first()).toBeVisible()
  await expect(ana.getByRole('button', { name: 'It Stays Within What Was Announced' })).toHaveCount(0)
  await ana.goto(`${at}/settings`)
  await confirm(ana, 'Give Up This Draft')
})
