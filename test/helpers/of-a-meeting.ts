/** A meeting, as Meetings names it: by the page that its minutes are on. It starts in the evening of its day, unless a test says when. */
export const meetingAt = (heldOn: string, minutes: string, at = '18:30') => ({ id: minutes.replace(/^.*\/meetings\//, '').replace(/[^A-Za-z0-9]+/g, '.'), startedAt: `${heldOn}T${at}:00.000Z` })

/** The same where a test has all its minutes on one page: by its day too, so that each day has a meeting of its own. */
const byItsDay: typeof meetingAt = (heldOn, minutes) => meetingAt(heldOn, `${heldOn}/${minutes.replace(/^.*\/meetings\//, '')}`)

const isOfOne = (told: object): told is { heldOn: string; minutes: string } => 'heldOn' in told && typeof told.heldOn === 'string' && 'minutes' in told && typeof told.minutes === 'string'
/** What is told, with the meeting that it is of, and that of the one that put it right, wherever it says none. */
export const ofItsMeeting = <Of extends object>(told: Of, meetingOf = byItsDay): Of => {
  const { corrected } = told as { corrected?: unknown }
  return {
    ...(isOfOne(told) && !('meeting' in told) ? { ...told, meeting: meetingOf(told.heldOn, told.minutes) } : told),
    ...(typeof corrected === 'object' && corrected !== null ? { corrected: ofItsMeeting(corrected, meetingOf) } : {}),
  }
}
