import { amount, answeredBy, choice, count, duration, yesNo } from './helpers.ts'

/**
 * Facts more than one starter asks about. Each means one thing, so it has one
 * name and one set of words wherever it is asked: a group that adds two
 * starters is asked "is the member in good standing?" the same way in both.
 */

export const VOTING_MEMBERS = count('voting-members', 'the number of members who may vote')
export const MEMBERS_PRESENT = count('members-present', 'the number of members present')
export const VOTES_FOR = count('votes-for', 'the number of votes for the motion')
export const VOTES_AGAINST = count('votes-against', 'the number of votes against the motion')
export const VOTES_CAST = count('votes-cast', 'the number of votes cast', 'Every vote given, for or against. Abstaining is not a vote.')

/** What "A member in good standing" answers, wherever it is asked. */
export const IN_GOOD_STANDING = answeredBy('member-in-good-standing', yesNo('in-good-standing', 'the member is in good standing', 'the member is not in good standing'))
export const TIME_SINCE_JOINED = duration('time-since-joined', 'the time since the member joined', 'months')

export const EXPENSE_COST = amount('expense-cost', 'the cost of the expense')

/** The hour something is done, on a 24-hour clock. */
export const HOUR = count('hour', 'the hour, on a 24-hour clock', '19.5 is half past seven in the evening')
/** Whether it is the group's season, when its space is open and its members busiest. */
export const IN_SEASON = yesNo('in-season', 'it is the season', 'it is the off-season')
export const MEMBERS_VOTED = yesNo('members-voted', 'the members voted for it at a meeting', 'the members have not voted for it')
export const MISSED_IN_A_ROW = count('meetings-missed-in-a-row', 'the number of meetings in a row they have missed')

/** Where a group has members and volunteers, which someone is. */
export const KIND_OF_MEMBER = choice('kind', 'the kind of member they are', { member: 'a member', volunteer: 'a volunteer' })

/** What joining can take, beside volunteering and being welcomed: by a person, or an organization through its representatives. */
export const APPLICATION_REVIEWED = yesNo('application-reviewed', 'their application was reviewed', 'nobody has reviewed it yet')
export const JOINED_A_COMMITTEE = yesNo('joined-a-committee', 'they joined a committee', 'they are on no committee')
export const CAME_TO_A_MEETING = yesNo('came-to-a-meeting', 'they came to a members’ meeting', 'they have not come to one')
export const FEE_PAID = yesNo('fee-paid', 'the fee is paid', 'it is not paid')
export const FORM_COMPLETED = yesNo('form-completed', 'the membership form is filled in', 'it is not filled in')
export const AGREEMENT_SIGNED = yesNo('agreement-signed', 'they agreed to the bylaws and the rules', 'they have not agreed')
