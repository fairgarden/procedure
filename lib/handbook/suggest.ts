/**
 * What somebody seems to be writing about, from as much of a title as they
 * have typed. Whoever types "How the officers are elected" is offered the
 * questions about officers, rather than a blank page.
 *
 * Runs in the browser as they type, so it is given plain words and imports
 * nothing.
 */

export interface Candidate {
  /** What it starts: `item:electing-officers`, `starter:tools`. */
  start: string
  title: string
  /** A sentence on what it is. */
  about: string
  /** Where it is changed, for something there is already: two that are changed in one place are offered once. */
  to?: string
}

/** Words that are in any title, and say nothing of which. */
const COMMON = new Set(
  'a an and are as at be by can do does down for from get group has have how if in is it its make may need new of on or our out rule rules should so some somebody someone something happen happens that the their them they this to up us use we what when where which who why will with write written you your one two often draft change changing update organization people raise lower increase decrease reduce fix correct edit rewrite revise remove longer shorter'
    .split(' ')
)

/** What people call things, beside what they are called here. */
const ALSO: Record<string, string> = {
  grievance: 'complaint', conflict: 'complaint', dispute: 'complaint', argument: 'complaint', fight: 'complaint', upset: 'complaint', bully: 'complaint', harassment: 'complaint',
  reimbursement: 'paying', reimburse: 'paying', expense: 'spending', budget: 'spending', purchase: 'spending', buy: 'spending',
  president: 'officer', chair: 'officer', director: 'board', trustee: 'board', treasurer: 'officer', secretary: 'officer', role: 'officer',
  quorum: 'decide', majority: 'decide', motion: 'decide', vote: 'vote', kid: 'child', children: 'child', youth: 'child',
  join: 'member', newcomer: 'member', onboarding: 'member', dues: 'standing', sign: 'notice', flyer: 'notice', poster: 'notice',
  robert: 'order', parliamentary: 'order', zoom: 'online', video: 'online', remote: 'online', virtual: 'online', proxy: 'absent', absentee: 'absent', email: 'online',
  rescind: 'already', overturn: 'already', undo: 'already', expel: 'ends', expulsion: 'ends', discipline: 'ends',
  amend: 'bylaws', split: 'divide', chapter: 'divide', waitlist: 'full', waiting: 'full', accident: 'hurt', injury: 'hurt',
  refund: 'fee', tuition: 'fee', registration: 'signing', enroll: 'signing', enrollment: 'signing', client: 'help', eligibility: 'help', recipient: 'help',
  employee: 'hiring', salary: 'paid', compensation: 'paid', wage: 'paid', vacation: 'time', leave: 'time', holiday: 'time', background: 'children', screening: 'children', safeguarding: 'harmed', abuse: 'harmed', neglect: 'harmed',
  whistleblower: 'serious', fraud: 'serious', theft: 'serious', privacy: 'know', confidential: 'know', confidentiality: 'know', breach: 'know', password: 'accounts', login: 'accounts', transparency: 'see', disclosure: 'see',
  donor: 'gift', donation: 'gift', restricted: 'given', endowment: 'given', reserve: 'aside', savings: 'aside', procurement: 'buying', bid: 'buying', quote: 'buying', lease: 'contract', agreement: 'contract',
  logo: 'name', brand: 'name', weather: 'calling', snow: 'calling', cancel: 'calling', accessibility: 'part', disability: 'part', accommodation: 'part', interpreter: 'part', ban: 'away', banned: 'away', mileage: 'traveling', travel: 'traveling', car: 'driving', review: 'looking',
  fundraiser: 'raising', fundraising: 'raising', raffle: 'raising', auction: 'raising', credit: 'card', debit: 'card', chatgpt: 'ai', artificial: 'ai', claude: 'ai', chatbot: 'ai',
  assessment: 'late', arrears: 'late', overdue: 'late', delinquent: 'late', renovation: 'changing', remodel: 'changing', alteration: 'changing', sublet: 'leasing', tenant: 'leasing', airbnb: 'leasing', rent: 'leasing', rental: 'leasing', tow: 'parking', towing: 'parking', adoption: 'animal', foster: 'animal', pet: 'animal', dog: 'animal', cat: 'animal', euthanasia: 'suffering',
}

/** Enough of a word to know it by in another form: "elected", "election" and "electing" are all "elect". */
const stem = (word: string): string => {
  const base = word.replace(/ies$/, 'y')
  for (const ending of ['ings', 'ing', 'ions', 'ion', 'ers', 'er', 'ors', 'or', 'ed', 'es', 's', 'e']) {
    if (base.endsWith(ending) && base.length - ending.length >= 3) return base.slice(0, -ending.length)
  }
  return base
}

const wordsIn = (text: string): string[] => text.toLowerCase().replace(/[’']s\b/g, '').match(/[a-z]+/g) ?? []

const ALSO_STEMS = new Map(Object.entries(ALSO).map(([word, also]) => [stem(word), also]))

/** A word somebody typed, the ways it may be meant. */
const meant = (word: string): string[] => {
  const also = ALSO[word] ?? ALSO_STEMS.get(stem(word))
  return [...new Set([stem(word), ...(also ? [stem(also)] : [])])]
}

/** What each word that says something could mean. */
const askedIn = (typed: string): string[][] => {
  const words = wordsIn(typed)
  return words.filter((word, index) => !COMMON.has(word) && (word.length > 2 || index < words.length - 1)).map(meant)
}

/** What a group has already that this is about, each place to change it once. With nothing typed that says anything, none of it. */
export const suggestOurs = (typed: string, ours: readonly Candidate[], most = 3): Candidate[] =>
  askedIn(typed).length === 0
    ? []
    : suggest(typed, ours, ours.length)
        .filter(({ to }, index, all) => all.findIndex((other) => other.to === to) === index)
        .slice(0, most)

/** The likeliest first. With nothing typed that says anything, whatever came first. */
export const suggest = <C extends Candidate>(typed: string, candidates: readonly C[], most = 6): C[] => {
  const asked = askedIn(typed)
  if (asked.length === 0) return candidates.slice(0, most)
  // Half a word counts: they may be in the middle of it.
  const has = (stems: string[], ways: string[]) => ways.some((way) => stems.some((other) => other === way || (way.length >= 3 && other.startsWith(way))))
  const read = candidates.map(({ title, about }) => [title, about].map((text) => wordsIn(text).filter((word) => !COMMON.has(word)).map(stem)))
  // A word nearly everything has, such as "member", says little about which is meant.
  const weights = asked.map((ways) => 1 / (1 + read.filter((parts) => parts.some((stems) => has(stems, ways))).length))
  const scored = candidates.map((candidate, index) => {
    const [title, about] = read[index]
    const score = asked.reduce((sum, ways, at) => sum + weights[at] * (has(title, ways) ? 3 : has(about, ways) ? 1 : 0), 0)
    return { candidate, index, score }
  })
  // One that only shares a word in passing with it is not worth the room beside one that is about it.
  const least = Math.max(...scored.map(({ score }) => score)) / 4
  return scored
    .filter(({ score }) => score > 0 && score >= least)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, most)
    .map(({ candidate }) => candidate)
}
