import { amount, answeredBy, count, duration, yesNo } from './helpers.ts'

/**
 * Facts more than one starter asks about. Each means one thing, so it has one
 * name and one set of words wherever it is asked: a group that adds two
 * starters is asked "is the member in good standing?" the same way in both.
 */

export const VOTING_MEMBERS = count('voting_members', 'the number of members who may vote')
export const MEMBERS_PRESENT = count('members_present', 'the number of members present')
export const VOTES_FOR = count('votes_for', 'the number of votes for the motion')
export const VOTES_AGAINST = count('votes_against', 'the number of votes against the motion')
export const VOTES_CAST = count('votes_cast', 'the number of votes cast', 'Every vote given, for or against. Abstaining is not a vote.')

/** What "A member in good standing" answers, wherever it is asked. */
export const IN_GOOD_STANDING = answeredBy('member_in_good_standing', yesNo('in_good_standing', 'the member is in good standing', 'the member is not in good standing'))
export const TIME_SINCE_JOINED = duration('time_since_joined', 'the time since the member joined', 'months')

export const EXPENSE_COST = amount('expense_cost', 'the cost of the expense')
