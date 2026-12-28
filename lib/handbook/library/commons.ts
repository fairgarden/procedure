import { days, options, permission, phrase } from '../basics/write.ts'
import { idFrom, type ChoicePolicy } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { IN_SEASON, VOTING_MEMBERS } from './facts.ts'
import { all, amount, among, answer, any, atLeast, atMost, choice, count, duration, fails, holds, share, yesNo } from './helpers.ts'

/**
 * What most groups say once and seldom change: that everyone is treated
 * fairly, how an officer leaves, when a special meeting is called, how a
 * dispute is settled, what the group is for and that it takes no side in
 * politics, animals in the space, its open hours, donations and petty cash,
 * and asking in time for an event that needs a permit. Each writes the policy
 * a standard names as its usual one (see `standards.ts`), under the id the
 * gardens that first had it gave it, so that a group that has one already can
 * answer the questions of this one and have it written over in its place.
 */

const yesOrNo = options({ yes: 'Yes', no: 'No' })

// Everyone treated fairly: in the bylaws, since it is who may belong.
const FAIR_TO_EVERYONE: Starter = asked({
  id: 'fair-to-everyone',
  stage: 'bylaws',
  title: 'Treating everyone fairly',
  description: 'That nobody is turned away from joining or taking part for who they are.',
  topic: 'membership',
  questions: [{ id: 'grounds', kind: 'text', label: 'For what may nobody be turned away?', value: 'race, color, religion, sex, gender identity, sexual orientation, national origin, age, disability or income' }],
  fill(answers) {
    const grounds = phrase(answers.text('grounds'))
    return {
      procedures: [],
      policies: [
        permission(
          { id: 'treating-everyone-fairly', title: 'Treating everyone fairly', topic: 'membership', purpose: 'Everyone is welcome to join and take part, on the same terms.', subject: 'A decision about who may join or take part', verb: 'is', action: 'fair' },
          [
            {
              requirement: { id: 'whoever-they-are', condition: all(fails('protected-grounds')), reason: `Nobody is turned away, or treated differently, for their ${grounds}.` },
              facts: [yesNo('protected-grounds', 'it turns on who they are, on one of the grounds the group names', 'it does not')],
              met: { 'protected-grounds': false },
              no: [{ id: 'turned-away', title: 'Turned away for their religion', facts: { 'protected-grounds': true } }],
            },
          ],
          { id: 'welcomed', title: 'A new neighbor, welcomed' }
        ),
      ],
      bylaws: { article: 'Membership', sections: [{ id: 'treating-everyone-fairly', title: 'Treating everyone fairly', policy: 'treating-everyone-fairly' }] },
    }
  },
})

// An officer leaving: in writing, and with notice where they can give it.
const LEAVING_AN_OFFICE: Starter = asked({
  id: 'leaving-an-office',
  stage: 'officers',
  title: 'An officer resigning',
  description: 'How an officer resigns: in writing, and with notice where they can.',
  topic: 'officers',
  questions: [
    { id: 'to', kind: 'text', who: true, label: 'Who does an officer write to, to resign?', value: 'the executive committee' },
    { id: 'notice', kind: 'number', unit: 'days', label: 'How much notice does an officer give, where they can?', min: 2, max: 90, value: 14 },
  ],
  fill(answers) {
    const to = phrase(answers.text('to'))
    const notice = answers.number('notice')
    return {
      procedures: [],
      policies: [
        permission(
          { id: 'an-officer-resigning', title: 'An officer resigning', topic: 'officers', purpose: 'No office is left empty without warning.', subject: 'An officer', action: 'resign' },
          [
            {
              requirement: { id: 'in-writing', condition: all(holds('in-writing')), reason: `They tell ${to} in writing.` },
              facts: [yesNo('in-writing', 'they said so in writing', 'they only said so aloud')],
              met: { 'in-writing': true },
              no: [{ id: 'in-passing', title: 'Said in passing at a meeting', facts: { 'in-writing': false } }],
            },
            {
              requirement: { id: 'notice', condition: all(atLeast('resignation-notice', notice)), unless: all(holds('circumstances-prevent')), reason: `They give ${days(notice)}’ notice, where their circumstances let them.` },
              facts: [duration('resignation-notice', 'the notice they gave before leaving', 'days'), yesNo('circumstances-prevent', 'their circumstances keep them from giving it', 'nothing keeps them from it')],
              met: { 'resignation-notice': notice, 'circumstances-prevent': false },
              no: [{ id: 'overnight', title: 'Leaving the next day', facts: { 'resignation-notice': 1 } }],
              yes: [{ id: 'emergency', title: 'Leaving at once, for a family emergency', facts: { 'resignation-notice': 0, 'circumstances-prevent': true } }],
            },
          ],
          { id: 'two-weeks', title: 'A letter, with time to find someone' }
        ),
      ],
      bylaws: { article: 'Officers', sections: [{ id: 'an-officer-resigning', title: 'An officer resigning', policy: 'an-officer-resigning' }] },
    }
  },
})

// A special meeting: when the officers agree, or enough of the members ask.
const SPECIAL_MEETINGS: Starter = asked({
  id: 'special-meetings',
  stage: 'bylaws',
  title: 'Calling a special meeting',
  description: 'Who can call a meeting between the usual ones, and how much notice everyone has.',
  topic: 'meetings',
  questions: [
    { id: 'share', kind: 'number', unit: '% of the voting members', label: 'How many of the members can ask for a special meeting, without the officers?', note: 'With 0, only the officers can call one.', min: 0, max: 50, value: 10 },
    { id: 'notice', kind: 'number', unit: 'days', label: 'How much notice does everyone have of one?', note: 'With 0, the group sets none.', min: 0, max: 60, value: 7, more: true },
    { id: 'through-an-officer', kind: 'choice', label: 'Does a member ask for one through an officer, who brings it to the officers?', options: yesOrNo, value: 'no', more: true },
  ],
  fill(answers) {
    const throughAnOfficer = answers.choice('through-an-officer') === 'yes'
    const percent = answers.number('share')
    const notice = answers.number('notice')
    const enough = Math.ceil((percent * 30) / 100)
    return {
      procedures: [],
      policies: [
        permission(
          { id: 'calling-a-special-meeting', title: 'Calling a special meeting', topic: 'meetings', purpose: 'What cannot wait for the next meeting is still decided together.', subject: 'A special meeting', action: 'be called' },
          [
            ...(throughAnOfficer
              ? [
                  {
                    requirement: { id: 'asked', condition: all(holds('officer-calling')), reason: 'A member asks an officer, who brings the request to the officers.' },
                    facts: [yesNo('officer-calling', 'an officer brought a member’s request to the officers', 'no officer brought it')],
                    met: { 'officer-calling': true },
                    no: [{ id: 'unasked', title: 'Nobody asked an officer', facts: { 'officer-calling': false } }],
                  },
                ]
              : []),
            percent > 0
              ? {
                  requirement: { id: 'called', condition: any(holds('officers-agree'), share('members-demanding', 'at-least', percent, 100, 'voting-members')), reason: `The officers agree that it is needed, or ${percent}% of the voting members ask for it.` },
                  facts: [yesNo('officers-agree', 'the officers agreed that it is needed', 'the officers did not agree'), count('members-demanding', 'the number of members asking for it'), VOTING_MEMBERS],
                  met: { 'officers-agree': true, 'members-demanding': 0, 'voting-members': 30 },
                  no: [{ id: 'nobody', title: 'Nobody asks, and the officers do not agree', facts: { 'officers-agree': false } }],
                  yes: [{ id: 'members-ask', title: `${enough} of 30 members ask`, facts: { 'officers-agree': false, 'members-demanding': enough } }],
                }
              : {
                  requirement: { id: 'called', condition: all(holds('officers-agree')), reason: 'The officers agree that it is needed.' },
                  facts: [yesNo('officers-agree', 'the officers agreed that it is needed', 'the officers did not agree')],
                  met: { 'officers-agree': true },
                  no: [{ id: 'nobody', title: 'The officers do not agree', facts: { 'officers-agree': false } }],
                },
            ...(notice > 0
              ? [
                  {
                    requirement: { id: 'notice', condition: all(atLeast('notice-days', notice)), reason: `Every member is told of it, and what it is for, ${days(notice)} ahead.` },
                    facts: [duration('notice-days', 'the time between the notice and the meeting', 'days')],
                    met: { 'notice-days': notice },
                    no: [{ id: 'same-day', title: 'Called the same morning', facts: { 'notice-days': 0 } }],
                  },
                ]
              : []),
          ],
          { id: 'a-broken-fence', title: 'A broken fence, the officers agreeing' }
        ),
      ],
      bylaws: { article: 'Meetings', sections: [{ id: 'calling-a-special-meeting', title: 'Calling a special meeting', policy: 'calling-a-special-meeting' }] },
    }
  },
})

// A dispute: talked over first, then mediated, then the members decide.
const SETTLING_DISPUTES: Starter = asked({
  id: 'settling-disputes',
  stage: 'bylaws',
  title: 'Settling a dispute',
  description: 'The steps a disagreement goes through: talking it over, someone mediating, and then the members.',
  topic: 'grievances',
  questions: [{ id: 'mediator', kind: 'text', who: true, label: 'Who tries to settle a dispute that talking has not?', value: 'the executive committee' }],
  fill(answers) {
    const mediator = phrase(answers.text('mediator'))
    const policy: ChoicePolicy = {
      id: 'settling-a-dispute',
      title: 'Settling a dispute',
      topic: 'grievances',
      kind: 'choice',
      purpose: 'Disagreements are settled in steps, in good faith, before anybody else is asked to decide.',
      lead: 'A dispute is settled next by',
      facts: [yesNo('talked-in-good-faith', 'those in it have talked it over, in good faith', 'they have not talked yet'), yesNo('mediated', 'someone has tried to settle it between them', 'nobody has tried yet')],
      outcomes: [
        { id: 'talking', label: 'those in it talking it over, directly and respectfully' },
        { id: 'mediating', label: `${mediator}, mediating` },
        { id: 'members', label: 'the members, at their next meeting', authority: 'membership' },
      ],
      cases: [
        { id: 'first', condition: all(fails('talked-in-good-faith')), outcome: 'talking' },
        { id: 'then', condition: all(fails('mediated')), outcome: 'mediating' },
      ],
      otherwise: 'members',
      examples: [
        answer('path', 'A path both use, not talked about yet', 'talking', { 'talked-in-good-faith': false, mediated: false }),
        answer('still', 'Still at odds after talking', 'mediating', { 'talked-in-good-faith': true, mediated: false }),
        answer('after', 'At odds after mediation', 'members', { 'talked-in-good-faith': true, mediated: true }),
      ],
    }
    return { procedures: [], policies: [policy], bylaws: { article: 'Disputes', sections: [{ id: 'settling-a-dispute', title: 'Settling a dispute', policy: 'settling-a-dispute' }] } }
  },
})

// What the group is for, and taking no side in politics: checked of anything done in its name.
const PURPOSES_AND_POLITICS: Starter = asked({
  id: 'purposes-and-politics',
  stage: 'running',
  title: 'Within our purposes, and no side in politics',
  description: 'Anything done in the group’s name is within what it is for, and takes no side for or against a candidate.',
  topic: 'events',
  chapter: 'Our Purposes',
  questions: [
    { id: 'purposes', kind: 'rows', label: 'What is the group for?', columns: [{ id: 'purpose', label: 'Purpose' }], value: [{ purpose: 'Growing food together' }, { purpose: 'Green space for the neighborhood' }, { purpose: 'Teaching gardening' }], elsewhere: [{ purpose: 'Helping our neighbors' }, { purpose: 'Bringing people together' }, { purpose: 'Teaching what we know' }], most: 10 },
    { id: 'signs', kind: 'choice', label: 'Are political signs and organized political activity kept out of the space as well?', options: yesOrNo, value: 'yes' },
  ],
  fill(answers) {
    const taken = ['something-else']
    const given = answers.rows('purposes').flatMap((row) => {
      const label = row.purpose?.trim()
      if (!label) return []
      const id = idFrom(label, taken, 'purpose')
      taken.push(id)
      return [[id, phrase(label).replace(/^./, (first) => first.toLowerCase())] as const]
    })
    // With none given, what it is for is all there is to say.
    const purposes = given.length > 0 ? given : ([['its-purposes', 'what the group is for']] as const)
    const signs = answers.choice('signs') === 'yes'
    return {
      procedures: [
        {
          id: 'checking-a-new-activity',
          title: 'Checking a new activity',
          purpose: 'Nothing is done in the group’s name that it is not for, or that takes a side.',
          trigger: 'Someone proposes an activity in the group’s name',
          outcome: 'It goes ahead, or they are told why not',
          steps: [
            { id: 'purpose', actor: 'Whoever approves activities', action: 'checks it is within the group’s purposes', policies: [{ policy: 'within-the-mission', otherwise: 'Turn it down, and say why.' }] },
            { id: 'politics', actor: 'Whoever approves activities', action: 'checks it takes no side in politics', policies: [{ policy: 'no-political-activity', otherwise: 'Turn it down, and say why.' }] },
          ],
        },
      ],
      policies: [
        permission(
          { id: 'within-the-mission', title: 'Within our purposes', topic: 'events', purpose: 'What is done in the group’s name is what the group is for.', subject: 'An activity in the group’s name', action: 'go ahead' },
          [
            {
              requirement: { id: 'within', condition: all(among('purpose', ...purposes.map(([id]) => id))), reason: `It is for ${purposes.map(([, label]) => label).join(', ')}.` },
              facts: [choice('purpose', 'what it is for', { ...Object.fromEntries(purposes), 'something-else': 'something else' })],
              met: { purpose: purposes[0][0] },
              no: [{ id: 'one-members-things', title: 'A table where one member sells their own things', facts: { purpose: 'something-else' } }],
            },
          ],
          { id: 'a-workshop', title: 'A workshop, for what the group is for' }
        ),
        permission(
          { id: 'no-political-activity', title: 'No side in politics', topic: 'conduct', purpose: 'The group is for every neighbor, whoever they support.', subject: 'Something done in the space, or in the group’s name', verb: 'is', action: 'allowed' },
          [
            {
              requirement: { id: 'nonpartisan', condition: all(fails('for-or-against-a-candidate')), unless: all(holds('in-own-name')), reason: 'Nobody campaigns for or against a candidate in the group’s name, or in its space.' },
              facts: [
                yesNo('for-or-against-a-candidate', 'it is for or against a candidate', 'it is for or against nobody'),
                yesNo('in-own-name', 'it is a member’s own, away from the space and not in the group’s name', 'it is in the space, or in the group’s name'),
              ],
              met: { 'for-or-against-a-candidate': false, 'in-own-name': false },
              no: [{ id: 'flyers', title: 'Flyers for a candidate on the gate', facts: { 'for-or-against-a-candidate': true } }],
              yes: [{ id: 'own-time', title: 'A member canvassing on their own time', facts: { 'for-or-against-a-candidate': true, 'in-own-name': true } }],
            },
            ...(signs
              ? [
                  {
                    requirement: { id: 'no-signs', condition: all(fails('political-activity')), unless: all(holds('in-own-name')), reason: 'No political signs or materials, and no organized political activity, in the space or at its events.' },
                    facts: [yesNo('political-activity', 'it is a political sign, material or organized political activity', 'it is none of those')],
                    met: { 'political-activity': false },
                    no: [{ id: 'rally', title: 'A rally by the gate', facts: { 'political-activity': true } }],
                  },
                ]
              : []),
          ],
          { id: 'a-potluck', title: 'A potluck for the whole block' }
        ),
      ],
    }
  },
})

// Animals in the space: none but service animals, or dogs on a leash that are cleaned up after.
const ANIMALS: Starter = asked({
  id: 'animals-in-the-space',
  stage: 'running',
  title: 'Animals in the space',
  description: 'Whether dogs may visit, and on what terms; service animals always may.',
  topic: 'safety',
  chapter: 'The Space',
  questions: [{ id: 'dogs', kind: 'choice', label: 'May dogs visit, on a leash, with someone who cleans up after them?', options: yesOrNo, value: 'no' }],
  fill(answers) {
    const dogs = answers.choice('dogs') === 'yes'
    const pet = yesNo('is-a-pet', 'it is a pet', 'it is a service animal')
    return {
      procedures: [
        {
          id: 'an-animal-at-the-gate',
          title: 'An animal at the gate',
          purpose: 'Everyone, and everything growing, is safe from animals that should not be there.',
          trigger: 'Someone comes with an animal',
          outcome: 'It comes in, or waits outside',
          steps: [{ id: 'check', actor: 'Whoever is keeping the space open', action: 'checks the animal may come in', policies: [{ policy: 'pets-in-the-garden', otherwise: 'Ask them, kindly, to come back without it.' }] }],
        },
      ],
      policies: [
        permission(
          { id: 'pets-in-the-garden', title: 'Animals in the space', topic: 'safety', purpose: 'Plants, food and people are safe from animals, and service animals are welcome.', subject: 'An animal', action: 'come into the space' },
          dogs
            ? [
                {
                  requirement: { id: 'leashed', condition: all(holds('on-a-leash')), unless: all(fails('is-a-pet')), reason: 'A dog is on a leash at all times.' },
                  facts: [pet, yesNo('on-a-leash', 'it is on a leash', 'it is loose')],
                  met: { 'is-a-pet': true, 'on-a-leash': true },
                  no: [{ id: 'loose', title: 'A dog off its leash', facts: { 'on-a-leash': false } }],
                  yes: [{ id: 'service', title: 'A guide dog, working', facts: { 'is-a-pet': false, 'on-a-leash': false } }],
                },
                {
                  requirement: { id: 'cleaned-up', condition: all(holds('cleans-up')), unless: all(fails('is-a-pet')), reason: 'Whoever brings it cleans up after it, and answers for any harm it does.' },
                  facts: [yesNo('cleans-up', 'whoever brings it cleans up after it', 'nobody cleans up after it')],
                  met: { 'cleans-up': true },
                  no: [{ id: 'left-behind', title: 'A mess left by the beds', facts: { 'cleans-up': false } }],
                },
              ]
            : [
                {
                  requirement: { id: 'service-only', condition: all(fails('is-a-pet')), reason: 'No pets: only service animals.' },
                  facts: [pet],
                  met: { 'is-a-pet': false },
                  no: [{ id: 'puppy', title: 'A neighbor’s puppy', facts: { 'is-a-pet': true } }],
                },
              ],
          dogs ? { id: 'on-a-walk', title: 'A dog on its leash, its walker with bags' } : { id: 'guide-dog', title: 'A guide dog, working' }
        ),
      ],
    }
  },
})

// Open to the public: so many hours a week in the season, posted where people pass.
const OPEN_TO_THE_PUBLIC: Starter = asked({
  id: 'open-to-the-public',
  stage: 'running',
  title: 'Open to the public',
  description: 'How many hours a week the space is open to everyone in the season, and that its hours are posted.',
  topic: 'spaces',
  chapter: 'The Space',
  questions: [
    { id: 'hours', kind: 'number', unit: 'hours a week', label: 'How many hours a week is the space open to the public in the season?', min: 1, max: 100, value: 10 },
    { id: 'posted', kind: 'number', unit: 'hours a week', label: 'How many of them are posted on the gate?', note: 'With 0, the hours are posted, however many.', min: 0, max: 100, value: 0, more: true },
    { id: 'weekend', kind: 'number', unit: 'hours', label: 'How many of the posted hours fall on a weekend?', note: 'With 0, any day will do.', min: 0, max: 48, value: 0, more: true },
    { id: 'excepted', kind: 'several', more: true, label: 'When are those hours not asked of it?', options: options({ 'off-season': 'Out of season', weather: 'In bad weather' }), value: ['off-season', 'weather'] },
  ],
  fill(answers) {
    const hours = answers.number('hours')
    const posted = answers.number('posted')
    const weekend = answers.number('weekend')
    const excepted = answers.several('excepted')
    const [offSeason, weather] = [excepted.includes('off-season'), excepted.includes('weather')]
    const unless = [...(offSeason ? [fails('in-season')] : []), ...(weather ? [holds('bad-weather')] : [])]
    return {
      procedures: [
        {
          id: 'keeping-the-hours',
          title: 'Keeping the open hours',
          purpose: 'Neighbors find the gate open when the sign says it will be.',
          trigger: 'Each week of the season',
          outcome: 'The space was open its hours, and they are posted',
          steps: [{ id: 'turns', actor: 'The members', action: 'take turns keeping the gate open, and keep the hours posted', policies: [{ policy: 'keeping-the-garden-open', otherwise: 'Ask more members to take a turn.' }] }],
        },
      ],
      policies: [
        permission(
          { id: 'keeping-the-garden-open', title: 'Open to the public', topic: 'spaces', purpose: 'The space is the neighborhood’s, and open to it.', subject: 'The space', verb: 'is', action: 'open enough to the public' },
          [
            {
              requirement: {
                id: 'hours',
                condition: all(atLeast('weekly-open-hours', hours)),
                ...(unless.length > 0 ? { unless: { match: 'any' as const, tests: unless } } : {}),
                reason: `It is open to the public at least ${hours} hours a week${offSeason ? ' in the season' : ''}${weather ? ', but in bad weather' : ''}.`,
              },
              facts: [count('weekly-open-hours', 'the hours it was open to the public this week'), ...(offSeason ? [IN_SEASON] : []), ...(weather ? [yesNo('bad-weather', 'bad weather kept it closed', 'the weather allowed it')] : [])],
              met: { 'weekly-open-hours': hours, ...(offSeason ? { 'in-season': true } : {}), ...(weather ? { 'bad-weather': false } : {}) },
              no: [{ id: 'short', title: 'Open an hour less than it should be', facts: { 'weekly-open-hours': hours - 1 } }],
              ...(weather ? { yes: [{ id: 'storm', title: 'A week of storms', facts: { 'weekly-open-hours': 0, 'bad-weather': true } }] } : {}),
            },
            {
              requirement: { id: 'posted', condition: all(holds('hours-posted')), reason: 'Its open hours are posted where people passing can read them.' },
              facts: [yesNo('hours-posted', 'its hours are posted where people passing can read them', 'they are not posted')],
              met: { 'hours-posted': true },
              no: [{ id: 'no-sign', title: 'No sign on the gate', facts: { 'hours-posted': false } }],
            },
            ...(posted > 0
              ? [
                  {
                    requirement: { id: 'posted-hours', condition: all(atLeast('posted-hours', posted)), ...(offSeason ? { unless: all(fails('in-season')) } : {}), reason: `At least ${posted} of its hours a week are posted.` },
                    facts: [count('posted-hours', 'the hours a week posted on the gate')],
                    met: { 'posted-hours': posted },
                    no: [{ id: 'few-posted', title: 'Open, but only an hour of it posted', facts: { 'posted-hours': posted - 1 } }],
                  },
                ]
              : []),
            ...(weekend > 0
              ? [
                  {
                    requirement: { id: 'weekend-hours', condition: all(atLeast('weekend-posted-hours', weekend)), ...(offSeason ? { unless: all(fails('in-season')) } : {}), reason: `At least ${weekend} of the posted hours fall on a weekend.` },
                    facts: [count('weekend-posted-hours', 'the posted hours that fall on a weekend')],
                    met: { 'weekend-posted-hours': weekend },
                    no: [{ id: 'weekdays-only', title: 'Posted for weekdays only', facts: { 'weekend-posted-hours': 0 } }],
                  },
                ]
              : []),
          ],
          { id: 'a-good-week', title: 'Every hour kept, the sign up' }
        ),
      ],
    }
  },
})

// Donations by check and in a box, and the petty cash fund.
const DONATIONS_AND_PETTY_CASH: Starter = asked({
  id: 'donations-and-petty-cash',
  stage: 'running',
  title: 'Donations and petty cash',
  description: 'Who checks are made out to, how a donation box is kept, and how much petty cash the group may hold.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'payee', kind: 'text', label: 'Who are donation checks made out to?', value: 'the group' },
    { id: 'approver', kind: 'text', who: true, label: 'Who approves keeping a petty cash fund?', value: 'the treasurer' },
    { id: 'most', kind: 'number', money: true, label: 'How much may the petty cash fund hold?', min: 10, max: 10_000, value: 100 },
    { id: 'portable', kind: 'choice', label: 'Is a box taken to events, approved first and watched the whole time?', options: yesOrNo, value: 'no', more: true },
  ],
  fill(answers) {
    const portable = answers.choice('portable') === 'yes'
    const payee = phrase(answers.text('payee'))
    const approver = phrase(answers.text('approver'))
    const most = answers.number('most')
    return {
      procedures: [
        {
          id: 'taking-a-donation',
          title: 'Taking a donation',
          purpose: 'Every gift reaches the group, and can be shown to have.',
          trigger: 'Someone gives the group money',
          outcome: 'It is in the group’s account, and recorded',
          steps: [
            { id: 'check', actor: 'The treasurer', action: 'checks a donation by check is made out as it should be', policies: [{ policy: 'donation-checks', otherwise: 'Ask the giver for a new one.' }] },
            { id: 'box', actor: 'The treasurer', action: 'checks the donation box was kept as it should be, and empties it with another member', policies: [{ policy: 'donation-boxes', otherwise: 'Put it right before the box goes out again.' }] },
          ],
        },
        {
          id: 'refilling-petty-cash',
          title: 'Refilling petty cash',
          purpose: 'Small costs are paid at once, and every one is accounted for.',
          trigger: 'The petty cash runs low',
          outcome: 'The fund is back to what it may hold, every receipt kept',
          steps: [{ id: 'refill', actor: 'The treasurer', action: 'refills the fund, no higher than it may be', policies: [{ policy: 'keeping-petty-cash', otherwise: 'Refill it only as far as it may go.' }] }],
        },
      ],
      policies: [
        permission(
          { id: 'donation-checks', title: 'Donations by check', topic: 'money', purpose: 'Every check reaches the group’s account, and nobody else’s.', subject: 'A donation by check', action: 'be accepted' },
          [
            {
              requirement: { id: 'payable', condition: all(holds('payable-to-sponsor')), reason: `It is made out to ${payee}.` },
              facts: [yesNo('payable-to-sponsor', 'it is made out as the group asks', 'it is made out to someone else')],
              met: { 'payable-to-sponsor': true },
              no: [{ id: 'to-a-member', title: 'Made out to a member', facts: { 'payable-to-sponsor': false } }],
            },
            {
              requirement: { id: 'noted', condition: all(holds('notes-the-member')), reason: 'It says it is for the group, on its memo line.' },
              facts: [yesNo('notes-the-member', 'it says it is for the group', 'it does not say what it is for')],
              met: { 'notes-the-member': true },
              no: [{ id: 'blank-memo', title: 'Nothing on the memo line', facts: { 'notes-the-member': false } }],
            },
          ],
          { id: 'a-neighbors-check', title: 'A neighbor’s check, made out right' }
        ),
        permission(
          { id: 'donation-boxes', title: 'Donation boxes', topic: 'money', purpose: 'What people give is safe until it is counted.', subject: 'A donation box', verb: 'is', action: 'kept as it should be' },
          [
            {
              requirement: { id: 'labeled', condition: all(holds('labeled')), reason: 'It says what the money is for.' },
              facts: [yesNo('labeled', 'it says what the money is for', 'it says nothing')],
              met: { labeled: true },
              no: [{ id: 'unmarked', title: 'An unmarked jar', facts: { labeled: false } }],
            },
            {
              requirement: { id: 'locked', condition: all(holds('lockable')), reason: 'It locks.' },
              facts: [yesNo('lockable', 'it locks', 'anyone can open it')],
              met: { lockable: true },
              no: [{ id: 'open-tin', title: 'An open tin', facts: { lockable: false } }],
            },
            {
              requirement: { id: 'watched', condition: all(holds('monitored')), reason: 'Somebody watches it while it is out.' },
              facts: [yesNo('monitored', 'somebody watches it while it is out', 'it is left alone')],
              met: { monitored: true },
              no: [{ id: 'left-out', title: 'Left out overnight', facts: { monitored: false } }],
            },
            ...(portable
              ? [
                  {
                    requirement: { id: 'portable', condition: all(holds('box-approved'), holds('supervised')), unless: all(fails('portable')), reason: 'A box taken to an event is approved first, and somebody is with it the whole time.' },
                    facts: [yesNo('portable', 'it is taken to an event', 'it stays where it is kept'), yesNo('box-approved', 'taking it was approved first', 'nobody approved taking it'), yesNo('supervised', 'somebody is with it the whole time', 'it is left alone')],
                    met: { portable: true, 'box-approved': true, supervised: true },
                    no: [{ id: 'unapproved-box', title: 'A box taken to the fair, unasked', facts: { 'box-approved': false } }],
                    yes: [{ id: 'by-the-door', title: 'The box by the shed door, where it is kept', facts: { portable: false, 'box-approved': false, supervised: false } }],
                  },
                ]
              : []),
          ],
          { id: 'at-the-fair', title: 'A locked box at the table, watched' }
        ),
        permission(
          { id: 'keeping-petty-cash', title: 'Petty cash', topic: 'money', purpose: 'Small costs are paid at once, and only a little cash is ever kept.', subject: 'The group', action: 'keep a petty cash fund' },
          [
            {
              requirement: { id: 'approved', condition: all(holds('petty-cash-approved')), reason: `${approver.replace(/^./, (first) => first.toUpperCase())} has approved it.` },
              facts: [yesNo('petty-cash-approved', 'keeping one was approved', 'nobody approved keeping one')],
              met: { 'petty-cash-approved': true },
              no: [{ id: 'unapproved', title: 'Cash kept without asking', facts: { 'petty-cash-approved': false } }],
            },
            {
              requirement: { id: 'small', condition: all(atMost('fund-size', most)), reason: 'It holds no more than it may.' },
              facts: [amount('fund-size', 'the cash the fund holds')],
              met: { 'fund-size': most },
              no: [{ id: 'too-much', title: 'More than it may hold', facts: { 'fund-size': most + 1 } }],
            },
          ],
          { id: 'a-full-fund', title: 'Refilled, and no more than it may hold' }
        ),
      ],
    }
  },
})

// An event that needs a permit, or an outside approval: proposed in writing, in time to get it.
const PERMITS_IN_TIME: Starter = asked({
  id: 'permits-in-time',
  stage: 'running',
  title: 'Asking in time for a permit',
  description: 'How far ahead an event that needs a permit, or an outside approval, is proposed, and that it is in writing.',
  topic: 'events',
  chapter: 'Activities',
  questions: [{ id: 'ahead', kind: 'number', unit: 'days', label: 'How long before an event that needs a permit is it proposed?', min: 2, max: 365, value: 42 }],
  fill(answers) {
    const ahead = answers.number('ahead')
    return {
      procedures: [
        {
          id: 'getting-a-permit',
          title: 'Getting a permit',
          purpose: 'An event that needs a permit has it in time, and nothing goes ahead without it.',
          trigger: 'An event needs a permit, or an outside approval',
          outcome: 'It has its permit, or does without what needs one',
          steps: [
            { id: 'propose', actor: 'The organizer', action: 'proposes it in writing, in time', policies: [{ policy: 'proposing-in-time', otherwise: 'Move the date, or do without what needs the permit.' }] },
            { id: 'apply', actor: 'The organizer', action: 'applies for the permit once the event is approved, and shares any insurance it needs', policies: [] },
          ],
        },
      ],
      policies: [
        permission(
          { id: 'proposing-in-time', title: 'Asking in time for a permit', topic: 'events', purpose: 'There is time to get a permit before the day.', subject: 'An event that needs a permit', action: 'go ahead' },
          [
            {
              requirement: { id: 'in-time', condition: all(atLeast('days-ahead', ahead)), unless: all(fails('needs-a-permit')), reason: `It is proposed at least ${days(ahead)} ahead, where it needs a permit or an outside approval.` },
              facts: [yesNo('needs-a-permit', 'it needs a permit, or an outside approval', 'it needs neither'), duration('days-ahead', 'the time between asking and the day itself', 'days')],
              met: { 'needs-a-permit': true, 'days-ahead': ahead },
              no: [{ id: 'late', title: 'Asked too late', facts: { 'days-ahead': Math.floor(ahead / 2) } }],
              yes: [{ id: 'picnic', title: 'A small picnic, no permit needed', facts: { 'needs-a-permit': false, 'days-ahead': 1 } }],
            },
            {
              requirement: { id: 'written', condition: all(holds('asked-in-writing')), reason: 'It is proposed in writing.' },
              facts: [yesNo('asked-in-writing', 'it was proposed in writing', 'it was only asked aloud')],
              met: { 'asked-in-writing': true },
              no: [{ id: 'aloud', title: 'Mentioned at a meeting', facts: { 'asked-in-writing': false } }],
            },
          ],
          { id: 'the-fair', title: 'The fall fair, proposed in spring' }
        ),
      ],
    }
  },
})

/** Each for its stage of the checklist: see `index.ts`. */
export const COMMONS_BYLAWS_STARTERS: readonly Starter[] = [FAIR_TO_EVERYONE, SPECIAL_MEETINGS, SETTLING_DISPUTES]
export const COMMONS_OFFICERS_STARTERS: readonly Starter[] = [LEAVING_AN_OFFICE]
export const COMMONS_RUNNING_STARTERS: readonly Starter[] = [PURPOSES_AND_POLITICS, ANIMALS, OPEN_TO_THE_PUBLIC, DONATIONS_AND_PETTY_CASH, PERMITS_IN_TIME]
