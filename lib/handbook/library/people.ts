import { days, options, orAlways, permission, phrase } from '../basics/write.ts'
import type { ChoicePolicy } from '../model.ts'
import type { Starter } from '../starters.ts'
import { asked } from './asked.ts'
import { all, among, answer, choice, count, duration, holds, yesNo } from './helpers.ts'
import { enoughOf, must, mustNot, noMoreThan, procedure, step } from './rule.ts'

/**
 * People who are paid, and people who are trusted: hiring somebody, what
 * whoever runs things is paid, time off, traveling and driving for the group,
 * and who may work with children or with anybody at risk.
 */

const yesOrNo = options({ yes: 'Yes', no: 'No' })
const LAW = 'The law where you are has rules of its own about people who are paid. Ask somebody who knows them before this is adopted.'

const HIRING: Starter = asked({
  id: 'hiring',
  stage: 'running',
  title: 'Hiring somebody',
  description: 'From agreeing that a job is needed, and what it pays, to somebody’s first day: open to anyone, and never handed to a relative.',
  topic: 'staff',
  chapter: 'People we pay',
  questions: [
    { id: 'approves', kind: 'text', who: true, label: 'Who agrees to a new job, and to what it pays?', value: 'the executive committee' },
    { id: 'takes', kind: 'several', label: 'What does hiring somebody take?', options: options({ posted: 'The job is posted where anyone can see it', references: 'Somebody who worked with them is asked about them', written: 'They have in writing what they will do, and what they are paid' }), value: ['posted', 'references', 'written'] },
    { id: 'relatives', kind: 'choice', more: true, label: 'May somebody be hired by a relative, or by whoever shares their home?', options: options({ no: 'No', aside: 'Yes, where the relative has no part in deciding' }), value: 'no' },
  ],
  fill(answers) {
    const approves = phrase(answers.text('approves'))
    const takes = answers.several('takes')
    return {
      procedures: [
        procedure('hiring-somebody', 'Hiring somebody', 'So a job goes to whoever is best at it, and everyone can see how.', 'Some of the work needs somebody who is paid for it', 'They have started, and know what is expected of them', [
          step('need', 'Whoever needs the help', `writes down what the job is, its hours and what it pays, and asks ${approves}`),
          ...(takes.includes('posted') ? [step('post', 'Whoever needs the help', 'posts it where anyone can see it, with how to apply and by when')] : []),
          step('meet', 'Two people who will not be paid less or more for it', 'talk with everyone who fits, asking each the same questions'),
          step('offer', 'Whoever needs the help', 'offers the job', ['filling-a-job', 'Finish what is missing first.']),
          step('first-day', 'Whoever they answer to', 'shows them around on the first day, and goes over these policies with them'),
        ]),
      ],
      policies: [
        permission(
          { id: 'filling-a-job', title: 'Filling a job', topic: 'staff', purpose: 'A paid job is the group’s money and its name: it goes to whoever is best at it, by a way everyone can see.', notes: LAW, subject: 'A job', action: 'be offered to somebody' },
          [
            must('agreed', ['job-agreed', `${approves} agreed to the job, and to what it pays`, 'nobody has agreed to it yet'], `The job and its pay are agreed to by ${approves} first.`, ['not-agreed', 'A job nobody agreed to']),
            ...(takes.includes('posted') ? [must('posted', ['job-posted', 'it was posted where anyone can see it', 'it was never posted'], 'It is posted first, so that anyone can apply.', ['never-posted', 'Offered to a friend, never posted'])] : []),
            ...(takes.includes('references') ? [must('references', ['references-asked', 'somebody who worked with them was asked about them', 'nobody was asked about them'], 'Somebody who worked with them is asked first.', ['nobody-asked', 'Nobody called their last job'])] : []),
            ...(takes.includes('written') ? [must('written', ['terms-in-writing', 'what they will do, and are paid, is in writing', 'nothing is in writing'], 'What they will do, and what they are paid, is written down for them.', ['a-handshake', 'Agreed on a handshake'])] : []),
            answers.choice('relatives') === 'no'
              ? mustNot('no-relatives', ['relative-of-a-decider', 'they are a relative of somebody who decides, or share a home with them', 'they are no relative of anybody who decides'], 'Nobody is hired by a relative, or by whoever they live with.', ['a-cousin', 'The treasurer’s cousin'])
              : must('stepped-aside', ['relative-stepped-aside', 'any relative of theirs had no part in deciding', 'a relative of theirs helped decide'], 'A relative of theirs has no part in deciding.', ['helped-decide', 'Hired by a panel with their aunt on it']),
          ],
          { id: 'a-good-fit', title: 'Somebody everyone who met them agrees on' }
        ),
      ],
    }
  },
})

const PAY: Starter = asked({
  id: 'paying-whoever-runs-it',
  stage: 'running',
  title: 'Paying whoever is in charge',
  description: 'The pay of a director or a manager, set by people who gain nothing from it, against what others are paid for the same, and written down.',
  topic: 'staff',
  chapter: 'People we pay',
  questions: [
    { id: 'compared', kind: 'number', label: 'With how many jobs like it is the pay compared?', note: 'At other groups about the same size. With 0, it is compared with none.', min: 0, max: 10, value: 3 },
    { id: 'review', kind: 'choice', label: 'Is their work talked over before the pay is set?', options: yesOrNo, value: 'yes' },
    { id: 'sets', kind: 'text', who: true, more: true, label: 'Who sets it?', value: 'the executive committee' },
  ],
  fill(answers) {
    const compared = answers.number('compared')
    const sets = phrase(answers.text('sets'))
    return {
      procedures: [
        procedure('setting-the-pay', 'Setting the pay of whoever is in charge', 'So the pay is fair, and anyone who asks can be shown why it is what it is.', 'Each year, and whenever somebody new is to run things', 'The pay is set, with why written in the minutes', [
          ...(compared > 0 ? [step('compare', 'Two people with nothing to gain', `find what ${compared === 1 ? 'one other group' : `${compared} other groups`} about the same size ${compared === 1 ? 'pays' : 'pay'} for the same work`)] : []),
          ...(answers.choice('review') === 'yes' ? [step('review', `One of ${sets}`, 'goes over the year with whoever runs it: what went well, and what to work on')] : []),
          step('decide', sets.replace(/^./, (first) => first.toUpperCase()), 'sets the pay, without anybody who gains from it in the room', ['setting-pay', 'Wait until what is missing is done.']),
          step('write', 'Whoever takes the minutes', 'writes down what was decided, what it was compared with, and who decided'),
        ]),
      ],
      policies: [
        permission(
          {
            id: 'setting-pay',
            title: 'Setting the pay of whoever is in charge',
            topic: 'staff',
            purpose: 'Whoever runs the group works for its purpose, not for themselves, and what they are paid is easy to explain.',
            notes: `In the United States, a charity that sets pay this way (decided by people with nothing to gain, against comparable jobs, and written down at the time) is presumed by the tax office to be paying what is reasonable, unless it can show otherwise. ${LAW}`,
            subject: 'The pay of whoever runs the group',
            action: 'be set',
          },
          [
            must('nothing-to-gain', ['deciders-gain-nothing', 'nobody deciding is paid by the group, or related to whoever is', 'somebody deciding gains from it'], 'Only people who gain nothing from it decide.', ['their-own-pay', 'Voting on their own pay']),
            ...(compared > 0 ? [enoughOf('compared', count('jobs-compared', 'the number of jobs like it that it was compared with'), compared, `It is compared with ${compared === 1 ? 'one job' : `${compared} jobs`} like it first.`, ['too-few', 'Compared with one fewer'])] : []),
            ...(answers.choice('review') === 'yes' ? [must('reviewed', ['work-reviewed', 'their work was talked over with them this year', 'nobody has talked their work over with them'], 'Their work is talked over with them first.', ['never-reviewed', 'A raise, with no word about the work'])] : []),
            must('written', ['pay-written-down', 'why it is what it is is written in the minutes', 'nothing is written down'], 'What was decided, and why, is written down when it is decided.', ['not-written', 'Agreed on the phone']),
          ],
          { id: 'compared-and-written', title: 'Compared, talked over, and in the minutes' }
        ),
      ],
    }
  },
})

const TIME_OFF: Starter = asked({
  id: 'time-off',
  stage: 'running',
  title: 'Taking time off',
  description: 'How long somebody who is paid has off, how far ahead they ask, and that nobody has to ask ahead to be ill.',
  topic: 'staff',
  chapter: 'People we pay',
  questions: [
    { id: 'days', kind: 'number', label: 'How many days off does somebody have in a year?', unit: 'days', min: 0, max: 60, value: 15 },
    { id: 'ahead', kind: 'number', label: 'How long beforehand do they ask?', unit: 'days', note: 'With 0, there is no need to ask ahead.', min: 0, max: 90, value: 14 },
    { id: 'asks', kind: 'text', who: true, more: true, label: 'Who do they ask?', value: 'whoever they answer to' },
  ],
  fill(answers) {
    const [ahead, asks] = [answers.number('ahead'), phrase(answers.text('asks'))]
    const unwell = yesNo('unwell-or-urgent', 'they are ill, or something urgent came up at home', 'it is a holiday, or something planned')
    return {
      procedures: [
        procedure('asking-for-time-off', 'Asking for time off', 'So everyone rests, and the work is covered while they do.', 'Somebody would like time off', 'They are off, and somebody is covering for them', [
          step('ask', 'Whoever wants it', `asks ${asks}, with the days they have in mind`),
          step('answer', asks.replace(/^./, (first) => first.toUpperCase()), 'answers within three working days, and writes it on the calendar', ['taking-time-off', 'Say why, and find other days together.']),
          step('cover', 'Whoever is off', 'says what needs doing meanwhile, and who will do it'),
        ]),
      ],
      policies: [
        permission(
          { id: 'taking-time-off', title: 'Taking time off', topic: 'staff', purpose: 'People who rest do better work, and stay.', notes: `Each has {days-off} days off in a year. ${LAW}`, terms: [{ id: 'days-off', label: 'The days off somebody has in a year', type: 'number', value: answers.number('days'), unit: 'days' }], subject: 'Somebody who is paid', action: 'take the days off they ask for' },
          [
            {
              requirement: { id: 'days-left', condition: all({ fact: 'days-asked-for', compare: 'at-most', to: { fact: 'days-off-left' } }), reason: 'They do not have that many days left this year.' },
              facts: [duration('days-asked-for', 'the time they ask for', 'days'), duration('days-off-left', 'the days off they have left this year', 'days')],
              met: { 'days-asked-for': 3, 'days-off-left': 10 },
              yes: [{ id: 'all-of-them', title: 'Every day they have left', facts: { 'days-asked-for': 10 } }],
              no: [{ id: 'too-many', title: 'One day more than they have', facts: { 'days-asked-for': 11 } }],
            },
            ...(ahead > 0
              ? [
                  enoughOf('ahead', duration('days-ahead-asked', 'the notice they give', 'days'), ahead, `They ask at least ${days(ahead)} ahead.`, ['short-notice', 'A day too late to ask'], {
                    unless: all(holds('unwell-or-urgent')),
                    also: [unwell],
                    met: { 'unwell-or-urgent': false },
                    yes: [{ id: 'the-flu', title: 'Woke up with the flu', facts: { 'days-ahead-asked': 0, 'unwell-or-urgent': true } }],
                  }),
                ]
              : []),
          ],
          { id: 'a-long-weekend', title: 'A long weekend, asked for in good time' }
        ),
      ],
    }
  },
})

const CLEARED: Starter = asked({
  id: 'working-with-children',
  stage: 'running',
  title: 'Who may work with children, or people at risk',
  description: 'What the group checks before it trusts somebody, paid or not, with children or anybody else who could be harmed, and how often it checks again.',
  topic: 'safety',
  chapter: 'Safety',
  questions: [
    { id: 'checks', kind: 'several', label: 'What is checked first?', options: options({ background: 'A background check comes back clear', references: 'Two people who know them were asked', training: 'They were trained to notice harm, and who to tell', agreed: 'They agreed in writing to how the group keeps people safe' }), value: ['background', 'references', 'training', 'agreed'] },
    { id: 'years', kind: 'number', label: 'How long is it good for?', unit: 'years', note: 'With 0, it is checked once.', min: 0, max: 10, value: 2 },
    { id: 'before', kind: 'choice', more: true, label: 'May somebody help before it is all done?', note: 'Never somebody a check has ruled out.', options: options({ watched: 'Yes, with somebody who has been checked always beside them', no: 'No' }), value: 'watched' },
    { id: 'keeps', kind: 'text', who: true, more: true, label: 'Who keeps track of it?', value: 'the secretary' },
  ],
  fill(answers) {
    const checks = answers.several('checks')
    const years = answers.number('years')
    const watched = answers.choice('before') === 'watched'
    const keeps = phrase(answers.text('keeps'))
    const beside = yesNo('checked-person-beside-them', 'somebody who has been checked is always beside them', 'they would be on their own')
    // Not something still to come back: whatever is beside them, somebody a check rules out does not.
    const against = mustNot('nothing-against-them', ['check-rules-them-out', 'a check, or somebody who was asked, brought up something that rules them out', 'nothing that rules them out has come up'], 'Nothing has come up that rules them out. Whoever keeps track of it says so to them, and to nobody else.', ['something-came-up', 'A check that came back with something serious'])
    const ruledOut = watched ? { ...against, no: against.no.map((shown) => ({ ...shown, title: `${shown.title}, whoever is beside them`, facts: { ...shown.facts, 'checked-person-beside-them': true } })) } : against
    const more = watched ? { unless: all(holds('checked-person-beside-them')), also: [beside], met: { 'checked-person-beside-them': false } } : {}
    return {
      procedures: [
        procedure('checking-somebody', 'Checking somebody who will work with children', 'So families can trust whoever their children, or anybody they care for, are with.', 'Somebody offers to work with children, or with people at risk', 'They are cleared, or helping in another way', [
          step('ask', keeps.replace(/^./, (first) => first.toUpperCase()), 'explains what is checked, and why everybody is asked the same'),
          step('check', keeps.replace(/^./, (first) => first.toUpperCase()), 'sees to each check, keeps only whether it came back clear, and when, and tells them in private if something rules them out', ['working-with-children-or-people-at-risk', 'Find them something else to do meanwhile.']),
          ...(years > 0 ? [step('again', keeps.replace(/^./, (first) => first.toUpperCase()), `has it done again every ${years === 1 ? 'year' : `${years} years`}`)] : []),
        ]),
      ],
      policies: [
        orAlways(
          permission(
            {
              id: 'working-with-children-or-people-at-risk',
              title: 'Working with children, or people at risk',
              topic: 'safety',
              purpose: 'Most people who offer to help mean well. The few who do not go where nobody checks.',
              notes: 'The law often says what has to be checked, by whom, and what may rule somebody out. Check what applies where you are.',
              subject: 'Somebody',
              action: 'work with children, or with anybody at risk',
            },
            [
              ...(checks.length > 0 ? [ruledOut] : []),
              ...(checks.includes('background') ? [must('background', ['background-clear', 'a background check came back clear', 'no background check has come back clear'], 'A background check comes back clear first.', ['no-check', 'Known for years, never checked'], { ...more, ...(watched ? { yes: [{ id: 'beside-a-teacher', title: 'New this week, beside somebody who has been checked', facts: { 'background-clear': false, 'checked-person-beside-them': true } }] } : {}) })] : []),
              ...(checks.includes('references') ? [must('references', ['two-people-asked', 'two people who know them were asked about them', 'two people have not been asked'], 'Two people who know them are asked first.', ['no-references', 'Nobody asked about them'], more)] : []),
              ...(checks.includes('training') ? [must('training', ['trained-to-notice-harm', 'they were trained to notice harm, and who to tell', 'they have not been trained'], 'They are trained first.', ['untrained', 'Missed the training'], more)] : []),
              ...(checks.includes('agreed') ? [must('agreed', ['agreed-to-safeguards', 'they agreed in writing to how the group keeps people safe', 'they have not agreed to it'], 'They read how the group keeps people safe, and agree to it in writing.', ['not-agreed', 'Never signed it'], more)] : []),
              ...(years > 0 ? [noMoreThan('recent', duration('years-since-checked', 'the time since they were checked', 'years'), years, `It is checked again every ${years === 1 ? 'year' : `${years} years`}.`, ['long-ago', 'Checked a year longer ago than that'], more)] : []),
            ],
            { id: 'all-clear', title: 'Checked, trained, and agreed to it all' }
          )
        ),
      ],
    }
  },
})

const HARM: Starter = asked({
  id: 'when-somebody-may-be-harmed',
  stage: 'running',
  title: 'When somebody may be being harmed',
  description: 'Who is told, and how soon, when anybody worries that a child, or somebody who cannot protect themselves, is being hurt or neglected.',
  topic: 'safety',
  chapter: 'Safety',
  questions: [
    { id: 'told', kind: 'text', who: true, label: 'Who in the group is told?', value: 'the president' },
    { id: 'hours', kind: 'number', label: 'Within how long are the authorities told?', unit: 'hours', note: 'The law often says how soon, and who has to.', min: 1, max: 72, value: 24 },
  ],
  fill(answers) {
    const [told, hours] = [phrase(answers.text('told')), answers.number('hours')]
    const within = hours === 1 ? 'an hour' : `${hours} hours`
    // Never only the one it may be about.
    const toldOr = `${told}, or another officer if it is about them`
    const policy: ChoicePolicy = {
      id: 'who-is-told-of-harm',
      title: 'Who is told that somebody may be being harmed',
      topic: 'safety',
      kind: 'choice',
      purpose: 'Nobody waits, looks into it by themselves, or hopes that they are wrong.',
      notes: 'Whoever tells the authorities does not have to be sure, and does not ask leave first. In many places some people have to by law. Check what applies where you are.',
      lead: 'Somebody who worries about it tells',
      facts: [choice('how-sure', 'what they know', { 'danger-now': 'somebody is in danger now', 'reason-to-believe': 'there is reason to believe that somebody is being hurt or neglected', uneasy: 'something is not right, and they cannot say what' })],
      outcomes: [
        { id: 'emergency', label: `the emergency services at once, and then ${toldOr}` },
        { id: 'authorities', label: `the authorities within ${within}, and then ${toldOr}` },
        { id: 'group', label: `the same day, ${toldOr}` },
      ],
      cases: [
        { id: 'danger', condition: all(among('how-sure', 'danger-now')), outcome: 'emergency' },
        { id: 'believed', condition: all(among('how-sure', 'reason-to-believe')), outcome: 'authorities' },
      ],
      otherwise: 'group',
      examples: [
        answer('being-hit', 'A child being hit in the parking lot', 'emergency', { 'how-sure': 'danger-now' }),
        answer('said-so', 'A child who says that somebody hurts them', 'authorities', { 'how-sure': 'reason-to-believe' }),
        answer('withdrawn', 'Somebody who has gone very quiet', 'group', { 'how-sure': 'uneasy' }),
      ],
    }
    return {
      procedures: [
        procedure('telling-somebody-of-harm', 'Telling somebody of harm', 'So whoever is being hurt is safe, soon.', 'Anybody worries that somebody is being hurt or neglected', 'The right people know, and nobody has made it harder for them to help', [
          step('listen', 'Whoever is told of it, or sees it', 'listens, promises no secrets, and asks nothing that puts words in anybody’s mouth'),
          step('tell', 'Whoever is told of it, or sees it', 'tells whoever has to know', ['who-is-told-of-harm']),
          step('write', 'Whoever is told of it, or sees it', 'writes down what was said or seen, in the words used, the same day'),
          step('apart', `${told.replace(/^./, (first) => first.toUpperCase())}, or whoever was told instead`, 'keeps anybody it is about away from the people we serve until it has been looked into'),
        ]),
      ],
      policies: [policy],
    }
  },
})

const DRIVING: Starter = asked({
  id: 'driving-for-the-group',
  stage: 'running',
  title: 'Driving for the group',
  description: 'Who may drive people, food or anything else for the group, in its car or their own.',
  topic: 'safety',
  chapter: 'Safety',
  questions: [
    { id: 'age', kind: 'number', label: 'How old does somebody have to be?', unit: 'years', min: 16, max: 30, value: 21 },
    { id: 'record', kind: 'number', more: true, label: 'How many years without causing an accident, or a serious ticket?', unit: 'years', note: 'With 0, it is not asked.', min: 0, max: 10, value: 3 },
    { id: 'keeps', kind: 'text', who: true, more: true, label: 'Who keeps the list of drivers?', value: 'the secretary' },
  ],
  fill(answers) {
    const [age, record, keeps] = [answers.number('age'), answers.number('record'), phrase(answers.text('keeps'))]
    return {
      procedures: [
        procedure('becoming-a-driver', 'Becoming a driver', 'So whoever is in the car, and on the road, is safe.', 'Somebody offers to drive for the group', 'They are on the list of drivers, or helping in another way', [
          step('show', 'Whoever offers', `shows ${keeps} their license and their insurance`),
          step('list', keeps.replace(/^./, (first) => first.toUpperCase()), 'puts them on the list of drivers, and looks at it again each year', ['driving-for-us', 'Thank them, and find another way for them to help.']),
        ]),
      ],
      policies: [
        permission(
          { id: 'driving-for-us', title: 'Driving for the group', topic: 'safety', purpose: 'One accident can cost more than the group has, and worse.', notes: 'Ask whoever insures the group whether people who drive their own car for it are covered.', subject: 'Somebody', action: 'drive for the group' },
          [
            must('license', ['has-a-license', 'they have a license that is good now', 'they have no license that is good now'], 'They have a license that is good now.', ['expired', 'A license that ran out last month']),
            must('insured', ['car-insured', 'the car is insured, whoever owns it', 'the car is not insured'], 'The car is insured.', ['no-insurance', 'A car with no insurance']),
            enoughOf('old-enough', duration('drivers-age', 'their age', 'years'), age, `They are at least ${age}.`, ['too-young', 'A year too young']),
            ...(record > 0 ? [enoughOf('safe-record', duration('years-without-accident', 'the years since they caused an accident, or had a serious ticket', 'years'), record, `They have gone ${record === 1 ? 'a year' : `${record} years`} without causing an accident, or a serious ticket.`, ['last-winter', 'An accident not long enough ago'])] : []),
          ],
          { id: 'careful', title: 'A careful driver, insured' }
        ),
      ],
    }
  },
})

const TRAVEL: Starter = asked({
  id: 'traveling-for-the-group',
  stage: 'running',
  title: 'Traveling for the group',
  description: 'What a trip takes to be agreed to, and what the group pays for on one.',
  topic: 'money',
  chapter: 'Money',
  questions: [
    { id: 'approves', kind: 'text', who: true, label: 'Who agrees to a trip?', value: 'the treasurer' },
    { id: 'pays', kind: 'text', lines: 3, label: 'What does the group pay for?', value: 'Getting there the cheapest way that makes sense, a plain room, and meals; mileage at the rate the tax office allows. Not drinks, or anybody who comes along' },
    { id: 'days', kind: 'number', more: true, label: 'How soon afterwards are the receipts handed in?', unit: 'days', min: 1, max: 90, value: 30 },
  ],
  fill(answers) {
    const approves = phrase(answers.text('approves'))
    const within = answers.number('days')
    return {
      procedures: [
        procedure('going-on-a-trip', 'Going on a trip', 'So nobody is out of pocket, and nobody is surprised by the bill.', 'Somebody would travel for the group', 'They are back, and paid back', [
          step('ask', 'Whoever would go', `asks ${approves}, saying what for, and what it will cost`, ['paying-for-a-trip', 'Find a cheaper way, or do it from here.']),
          step('receipts', 'Whoever went', `hands in their receipts within ${days(within)}, with a few lines on what came of it`),
        ]),
      ],
      policies: [
        permission(
          { id: 'paying-for-a-trip', title: 'Paying for a trip', topic: 'money', purpose: 'Money people gave for the group’s purpose is spent on it, and on nobody’s holiday.', notes: 'What the group pays for: {trip-pays}.', terms: [{ id: 'trip-pays', label: 'What the group pays for on a trip', type: 'text', value: answers.text('pays').replace(/\.$/, '') }], subject: 'The group', action: 'pay for a trip' },
          [
            must('for-the-group', ['trip-for-the-group', 'it is for the group’s work', 'it is for something else'], 'It is for the group’s work.', ['a-holiday', 'A holiday, with one meeting in it']),
            must('agreed', ['trip-agreed', `${approves} agreed to it first, and to what it costs`, 'nobody agreed to it first'], `It is agreed to first, by ${approves}.`, ['already-went', 'Asked about after they were back']),
          ],
          { id: 'a-conference', title: 'A conference, agreed to in the spring' }
        ),
      ],
    }
  },
})

export const PEOPLE_STARTERS: readonly Starter[] = [HIRING, PAY, TIME_OFF, CLEARED, HARM, DRIVING, TRAVEL]
