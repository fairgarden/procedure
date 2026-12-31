# A draft's own pages: what it is, its editors, the checks, its review, and
# adopting it. What the list of drafts and starting one say is in drafts/.

## Working on a draft with an AI agent, which is one that somebody uses somewhere else
agent = Use an AI agent
agent-lede = Talk a change through with the AI agent you use, and bring back what it writes. You see what it changes before any of it is in the draft.
agent-step-copy = 1. Copy the prompt
agent-step-talk = 2. Say what you want
agent-step-talk-note = Paste the prompt into your agent, and tell it what you would like to change. It asks you about it first. Once you agree, it gives you some code to copy, which you do not have to read.
agent-step-paste = 3. Paste what it gives you
# Before a link to the page for that.
agent-have = Does your group have bylaws on paper, or in a file?
agent-have-link = Bring them in with an AI agent
agent-disagree = Could your documents disagree with themselves somewhere?
agent-disagree-link = Have an AI agent look for where
agent-import = Bring in what you have on paper
agent-import-lede = An AI agent reads your bylaws with you, and makes rules of them that can be tried out. You see all of it before any is in the draft.
agent-import-note = It tells the agent how to write for this app, with whatever is in this draft already. Whoever runs the agent gets to see that, and the bylaws you give it.
agent-import-copied = Paste it into your AI agent, with your bylaws under it or attached.
agent-import-step = 2. Give it your bylaws
agent-import-step-note = Paste the prompt into your agent, and paste your bylaws under it, or attach them. It asks about whatever could be read two ways, and tells you where each paragraph went. If they are long it may give you them in parts: do step 3 with one, put it in the draft, and come back for the next.
agent-review = Find where your documents disagree
agent-review-lede = An AI agent reads your documents and finds where they disagree with themselves, or say too little to apply alike. It changes none of their words: what it finds goes on your list of inconsistencies, after you have seen it.
agent-review-note = It tells the agent how to write for this app, with everything in this draft. Whoever runs the agent gets to see that.
agent-review-copied = Paste it into your AI agent.
agent-review-step = 2. Let it read them
agent-review-step-note = Paste the prompt into your agent. It reads everything, tells you what it found, and asks which are right before it gives you anything to paste back.
inconsistencies-find = Look for more
inconsistencies-find-note = An AI agent can read your documents and find where they disagree with themselves. It changes none of their words.
inconsistencies-find-start = Look for Them With an AI Agent
agent-reply = What your agent gave you
agent-reply-note = Its whole answer will do.
agent-look = See What It Changes
agent-copied = Paste it into your AI agent, and say what you would like to change.
agent-only-ask = Only want to understand this draft?
agent-ask = Ask an AI agent about this draft
agent-ask-lede = This prompt has the draft in it, and what it would change. Paste it into the AI agent you use, and ask in your own words.
agent-waiting = You have something from your agent to look over
agent-waiting-look = See what it changes
agent-changes = What your agent would change
agent-changes-lede = None of it is in the draft yet. Look it over, as you would anything that somebody wrote for you.
# Before the agent's own words.
agent-says = What it says it did
agent-ready = It all fits together
agent-ready-note = { $count ->
    [one] { $count } example was tried, and it came out as it should.
   *[other] { $count } examples were tried, and each came out as it should.
  }
agent-unfinished = A few things have to be put right
agent-unfinished-note = Copy what to tell your agent, and paste what it answers. Or put it in the draft as it is, and put them right there.
agent-unfinished-what = What they are
# After the title of a section or a rule.
agent-only-text = It is only words, with no rule behind them that an app could go by.
agent-paste-again = Paste its new answer
agent-over = These have changed since you copied the prompt
agent-over-note = What your agent wrote would take the place of what they say now:
agent-unknown-base = It does not say which draft it was written from
agent-unknown-base-note = If somebody has changed this draft since you copied the prompt, it may undo that. Look at what it takes out.
agent-put-in = Put It in the Draft
agent-put-in-anyway = Put It In As It Is
agent-drop = Throw It Away
agent-before = In the draft now
agent-after = From your agent

## One draft
edit-details = About this draft
effective-on = When does it take effect?
effective-on-note = Left empty, as soon as it is adopted. It is a part of what people agree to, so changing it starts the review over.
save-details = Save
# Each over who it was, under the draft's title.
started-by = Started by
worked-on-by = Worked on by
next = What is next
next-nothing = Nothing is written yet. Pick something from the checklist, and answer a few questions about it.
next-more = Everything is kept as you go. Add whatever else your group needs, and send it for review when it says what you mean.
next-done = Everything in this milestone is written. Read it over, and send it for review. What comes after can wait for a draft of its own.
# { $title } is an item of the checklist.
# A draft of a group that has something in force: what it changes comes before what it could add.
next-change = Nothing is changed yet. What is in force stays as it is until this draft is adopted.
next-changed = Everything is kept as you go. Send it for review when it says what you mean.
change-it = Change “{ $title }”
change-also = You have this about it too
changed-so-far = Changed so far
# Under what a draft checks off of the list, where it changes something else as well.
also-changed = What else it changes
# What a draft has written of the checklist, which is not in force until it is adopted.
in-this-draft = In this draft
in-this-draft-note = Written, and not in force until it is adopted. Open one to read it, or to change your answers.
add-to-it = Add to it
start-it = Where to start
other-ways = Other ways to add to it
use-agent-item = Use an AI agent
ask-agent-about = Ask an AI Agent About It
use-agent-note = Talk it through with an AI agent you already use, and bring back what it writes.
for-groups-of-yours = If other groups follow you
# Of what a draft adds or changes, how much is for anyone who comes by. The rest is not.
opens-title = Who can read this
opens-count = { $count ->
    [one] Anyone can read one of the policies in this draft once it is adopted. Only people in your organization can read the rest.
   *[other] Anyone can read { $count } of the policies in this draft once it is adopted. Only people in your organization can read the rest.
}
opens-which = See which
# Before their titles.
closes = Anyone can read these now, and only people in your organization can once this is adopted:
changed-nothing = Nothing yet: it all says what it did.
changed-more = { $count ->
    [one] And one more.
   *[other] And { $count } more.
}
add-more = Add something new
add-more-note = The checklist, and what others have written.
start-with-item = Start With “{ $title }”
go-on-with = Add “{ $title }”
being-written = { $name } is still writing this. You can read it as it is now.
read-draft = Read It All
print-to-sign = Print “{ $title }” to Sign
something-else = Examples from other groups
something-else-note = What others have written down, to start from. Find one by what it is about.
so-far = Everything written so far
so-far-note = { $procedures ->
    [one] { $procedures } procedure
   *[other] { $procedures } procedures
  } and { $policies ->
    [one] { $policies } rule
   *[other] { $policies } rules
  }, to open and change.
# The folders of the draft's documents, and the one for what is in neither of them.
so-far-loose = In no article or chapter yet
so-far-untitled = Without a title yet
by-hand = Write by hand
by-hand-note = A procedure step by step, the bylaws word for word, positions and committees, and chapters.
checklist-all = The whole checklist
checklist-see = See the Checklist
checklist-all-note = Every milestone, and what each thing on it asks.
for-this-draft = For “{ $title }”
asked-before = This was written from a few questions.
asked-again = Change your answers instead
# Beside the text of a section written by hand: what it could say something about.
section-prompts = It could say: { $prompts }
write-procedures = Procedures
write-procedures-note = Say what somebody does, step by step, and each rule shows itself at the step that needs it.
write-policies = Policies
write-bylaws = Bylaws
edit-bylaws = The bylaws
edit-bylaws-note = Articles and sections, in your own words.
edit-outline = Your organization and its chapters
# What a problem is about, where it is the organization itself and that has no name yet.
your-organization = Your organization
edit-outline-note = What your group is called, and how its policies and procedures are laid out.
edit-structure = Positions and committees
edit-structure-note = What there is to do, and the committees that do it.
bring-in = Bring in what you have
bring-in-note = Bylaws on paper, or the documents of the group before you or a larger one you are part of.
edit-affiliates = Affiliated organizations
edit-affiliates-note = Groups that go by your documents, such as the gardens of a land trust.
edit-local = What you ask of local groups
edit-local-note = For an organization with groups of its own.
inherit = Bring in what you have
inherit-lede = Some rules are there before you start here: bylaws you have on paper, those of a group that came before this one, or of a larger one that this is part of.
inherit-file = Documents from another organization
inherit-file-label = Their documents
inherit-file-browse = Choose a File
inherit-file-drop = or drop it here
inherit-file-note = On their site: Past versions, then Download These Documents.
inherit-file-about = For a group that takes over from another, or is part of a larger one, where that one keeps its documents on a site like this.
inherit-agent = With an AI agent
inherit-agent-use = Use an AI Agent
inherit-agent-note = It reads your bylaws with you, asks about whatever could be read two ways, and makes rules of them as well. You see all of it before it is in the draft.
inherit-kind = What are they to you?
inherit-previous = The group before us. Its documents are ours now, to change.
inherit-parent = Our parent organization. We follow its rules, and they stay as it wrote them.
inherit-add = Bring Them In
inherit-again-note = To take in a newer version of a parent's, bring in its new file the same way.
inherited = Where some of this came from
inherited-parent = Followed, as of version { $version }
inherited-parent-unnumbered = Followed
inherited-previous = Taken over
# { $things } is a list such as “2 articles, 1 procedure and 3 policies”.
inherited-came = In this draft from them: { $things }.
count-chapters = { $count ->
    [one] { $count } chapter
   *[other] { $count } chapters
  }
stop-following = Stop Following
stop-following-ask = Stop following { $name }?
stop-following-about = What is theirs goes from this draft. What you made your own stays.
stop-following-leave = Keep Following
paste = Bylaws on paper
paste-note = Paste them here, from a document or a scan. They are put into articles and sections by their headings, in their own words. No rule is made from them until you make one.
paste-text = The bylaws
paste-add = Put Them in the Bylaws
held-title = This is { $name }'s
held-note = Your group follows it, so it cannot be changed here. You can use it in your own procedures, and write rules of your own beside it.
make-own = Make It Ours
make-own-note = How things are done is each group's to say. It is yours to change from then on, and no longer follows theirs.
own-chapter = Our own ways
held-articles = { $name }'s articles come first, and are not yours to change.
# Over the editors of the bylaws, of the P&P's chapters, and of the positions and committees.
repository-articles = The articles kept in the repository come first, and are changed there. Yours go after them.
repository-chapters = The chapters kept in the repository come first, and are changed there. Yours go after them.
repository-structure = These are kept in the repository, and are changed there: { $titles }.
# Over a draft that changes something of the repository's: it is written there as it is written here.
public-draft = This changes something public, so anybody can read this draft too, as you write it.
# The same, where only some people can read what it changes.
protected-draft = This changes something protected. Whoever can see the files this site is built from can read this draft too, as you write it.
# Over a list of what a draft goes by that is kept only here, each by its name.
needs-note = What this changes is kept with the files this site is built from, and has to work there by itself. It goes by what is listed here, which was adopted on this site and is not there. Nothing more of this draft is sent until that is.
needs-public = Anybody can read what is there.
needs-protected = Whoever can see those files could read it from then on.
needs-or-else = Or change this draft, so that it does not go by them.
needs-officer = An officer can have them put there too.
needs-more = { $count ->
    [one] and one more
   *[other] and { $count } more
  }
needs-send = Put Them There Too
for-keepers-note = Where this is in the repository.
repository-local = What you ask of your local groups is kept in the repository, and is changed there.
new-procedure = A procedure, step by step
new-procedure-title = What happens?
new-procedure-example = Someone asks to join
add-procedure = Start the Procedure
in-chapter = In chapter
first-chapter = How we do things
back-to-draft-button = Back to the Draft
# Before something is deleted from a draft. { $title } is what it is called.
delete-ask = Delete “{ $title }”?
delete-about = It is taken out of this draft. What is in force stays as it is until the draft is adopted.
delete-yes = Delete It
delete-keep = Keep It
delete-procedure = Delete This Procedure
delete-policy = Delete This Policy

## The parts of a draft's page, and whether the draft can go forward

# The names of the tabs under a draft's title: what is in it and what it still takes, all that it changes of what is in force, and what was said and saved.
tab-overview = Overview
tab-changes = Changes
tab-history = History
# The button beside its title, and the page it leads to: what is done to the draft itself.
settings = Settings
# What the row of those is called, to somebody who cannot see it.
tabs-label = Parts of this draft
# The button that shows the ones there is no room for.
tabs-more = More
# Over a line for each thing that counts, ticked or not: whether a draft can be sent for review, or adopted.
ready-to-send = Ready to send for review
not-ready-to-send = Not ready to send yet
ready-to-adopt = Ready to adopt
not-ready-to-adopt = Not ready to adopt yet
# Before one of those lines, to somebody who cannot see its box: ticked, and empty beside something that is wrong. Beside one still to come, it is “Not yet:”.
row-in-order = In order:
row-in-the-way = In the way:
# Those lines, on a draft that is being written.
row-things = { $count ->
    [one] One thing is written or changed
   *[other] { $count } things are written or changed
  }
row-errors = { $count ->
    [0] Nothing in it is left unfinished
    [one] One thing has to be put right
   *[other] { $count } things have to be put right
  }
row-up-to-date = It is up to date with what is in force
row-behind = Something has been adopted since this was started
# Under the line before it: changed in the draft, and in what was adopted since.
row-conflicts = { $count ->
    [one] One thing was changed in both.
   *[other] { $count } things were changed in both.
  }
# The same line, where nothing was.
row-behind-about = Catching up takes it in. Nothing you wrote is lost.
row-needed = { $count ->
    [one] It goes by something that is kept only here
   *[other] It goes by { $count } things that are kept only here
  }
# On one in review. How many people have said something of the version there is, and how many of them ask for changes.
row-words = { $people ->
    [one] One person has said what they think
   *[other] { $people } people have said what they think
  }{ $asking ->
    [0] , and nobody asks for changes
    [one] , and one asks for changes
   *[other] , and { $asking } ask for changes
  }
row-checks-stale = The checks have to be run again
row-unsent = It has been changed since it was sent for review
# On one that everybody has agreed to, which is in force once the site it is kept with has been updated.
row-agreed = Everyone it takes has agreed to it
row-in-force = This site has been updated with it
# Before what is not in the way, each a link.
worth-a-look = Worth a look:
also-behind = Something has been adopted since
also-since = Something was decided since about the same thing
also-since-in-force = Something about the same thing is in force from a later day
also-two-votes = Two votes of one day are written down: say which one counts
also-two-votes-officer = Two votes of one day are written down, and an officer has to say which one counts
# Under those lines, over the button that does it.
next-fix-first = { $count ->
    [one] Put It Right
   *[other] Put the First One Right
  }
next-save = Save what you have as a version, and then catch up.
next-save-first = Save a Version First
next-see-checks = See What Does Not Pass
# Where somebody asked for changes, to whoever is writing it.
next-answer = Read what was asked for, change it, and send it again.
next-answer-go = See What Was Said
# Where what a meeting decided goes against something in force, to whoever can change the draft.
next-agree = Change the one or the other, so that they agree. Or it is decided once more, by whoever the policy leaves it to.
next-agree-go = See What It Goes Against
next-review = Read what it changes, and say what you think at the end of that.
next-review-go = Give Your Review
next-vote = Once the meeting has been held, write down how the vote went.
next-vote-go = Write Down the Vote
# Where the vote that was written down did not get enough votes for it.
next-vote-again = The vote that was written down is not enough to adopt it. If something about it was written down wrong, put it right below. If it is voted on again, write down how that went.
next-settle-votes = Say which of them counts. Until then neither does.
next-settle-votes-go = See Both Votes
next-vote-again-go = Write Down the Vote Again
# The same, before the button that takes it out of review: to an officer who also works on it, after the lines above.
next-vote-again-change = Or change it first, and send it for review again.
# Where it was held too soon, or with too few there, and not for being voted down: its line, over this, says which. How many were for it is not said, since that depends on their own rule, which can ask for a number of votes, or for a share of them.
next-vote-over = It was not voted down, but that vote does not count, for the reason above. If something about it was written down wrong, such as how many were there, put it right below. Otherwise it has to be voted on again, and then you write down how that went.
# Where it did not get enough, to somebody who works on it and is no officer.
next-change-again = The vote that was written down is not enough to adopt it. Change it so that more people can agree to it, and send it for review again. If something about the vote is wrong, it can be put right where it was written down.
# Where the members have voted for it, and { $by }, another organization, has to agree in writing.
next-consent = Once { $by } has agreed to it in writing, write down the day.
next-consent-go = Write It Down
# In review, where what it changed is as it was, or is in force already. Before the button that takes it out of review.
next-take-back = Nothing is left in it for anybody to agree to. Take it out of review, and go on with it when there is something to change.
# Where there is nothing for somebody to do: whom it waits for. { $group } is such as “the executive committee”.
waits-approval = There is nothing for you to do now. It waits for { $group }.
# The same, where nobody is on it by the name it has now.
waits-vacant = It waits for somebody to be on { $group }.
waits-meeting = There is nothing for you to do now. It waits for the meeting, and for an officer to write down how the vote went.
# The same.
waits-settle-votes = There is nothing for you to do now. Two votes of one day are written down, and it waits for an officer to say which of them counts.
waits-vote-over = There is nothing for you to do now. It was not voted down, but that vote does not count, for the reason above. It waits to be voted on again. If something about the vote is wrong, it can be put right where it was written down.
# Where too few were for it in the vote that was written down. { $name } is who started it.
waits-vote-again = There is nothing for you to do now. The vote that was held is not enough to adopt it. It waits for another vote, or for { $name }, or whoever is working on it, to change it. If something about the vote is wrong, it can be put right where it was written down.
waits-settled = There is nothing for you to do now. It waits until what was decided agrees with what is in force.
waits-corrected = There is nothing for you to do now. It waits for a meeting to approve the correction, for the reason above.
waits-notice = There is nothing for you to do now. Everyone who votes has it in front of them until { DATETIME($date, dateStyle: "long") }.
waits-notice-on-its-way = There is nothing for you to do now. Everyone who votes is being sent an email about it, and their notice starts once that has gone out.
# Some of them get theirs on paper, and somebody has to mail that.
# Variables:
#   $count (Number) - How many letters.
waits-notice-letters = { $count ->
    [one] Notice hasn’t started yet, for anyone: the letter to { $count } member who gets it on paper has yet to be mailed. Whoever looks after deliveries prints and mails it.
   *[other] Notice hasn’t started yet, for anyone: the letters to { $count } members who get it on paper have yet to be mailed. Whoever looks after deliveries prints and mails them.
  }
# The email that was to tell them can't be sent.
waits-notice-untold = Everyone who votes has to be told of it, and the email about it could not be sent. Their notice starts once they have been told another way, and an officer says so.
waits-consent = There is nothing for you to do now. It waits for { $by } to agree to it in writing.
waits-day = There is nothing for you to do now. An officer can adopt it from { DATETIME($date, dateStyle: "long", timeZone: "UTC") }.
# { $name } is who started it.
waits-writer = There is nothing for you to do now. It waits for { $name }, or whoever is working on it.
waits-checks = There is nothing for you to do now. It waits for the checks to be run again.
waits-nothing = There is nothing for you to do now.
need-vote-count = { $inFavor } for, { $against } against, { $abstained } abstained.
# The same, where the votes were not counted, as with a show of hands. { $present } is how many who could vote were there.
need-vote-announced = The chair announced that it carried, with { $present } there. Nobody counted the votes.
# The same, where the chair asked whether anybody objects. { $entitled } is how many could have voted.
need-vote-consent = Nobody objected, and { $present } of { $entitled } { $present ->
    [one] was there.
   *[other] were there.
  }
# Over how the members voted, further down.
the-vote = The vote
# In review, before the button that takes in what was adopted since.
behind-in-review = Something has been adopted since this was sent. It can be adopted all the same, on top of that. Catching up instead takes it out of review, and everyone says again what they think.
# The same, where it cannot.
settle-in-review = This takes it out of review: send it again once you have chosen.
# One of a draft's facts, under its title: the committee it was left to.
referred-to = Referred to
# Folded away under what was said of the version there is now.
said-earlier = { $count ->
    [one] One thing said of an earlier version
   *[other] { $count } things said of earlier versions
  }
said-none-yet = Nobody has said anything of it as it is now.

## Saving a version
unsaved-title = You have changes that are not in a saved version
unsaved-note = They are kept as you go, and everyone working on this draft sees them. Save a version when they say what you mean: every example is run first.
# Said for somebody who sends a draft without saving a version of it themselves, and over or beside when it was.
version-sent = Sent for review
version-note = What changed?
version-for = On behalf of
version-for-me = Myself
save-version = Save a Version
discard = Discard Changes Since the Last Version
saved-versions = Saved versions
saved-versions-note = How it has changed so far. One is saved whenever you send it.
# After somebody's name, in a list of who saved the draft and when, newest first.
did-save = saved a version
did-save-for = saved a version for { $group }
did-catch-up = caught up with what was adopted meanwhile
with-others = With { $names }
no-versions-yet = No version has been saved yet.

## The checks
checks-passed = Every check passes
checks-failed = Some checks do not pass
checks-none = The checks run when a version is saved.
checks-stale = Something has been adopted since these were run. Run them again.
run-checks = Run the Checks
examples-run = { $passed } of { $total } examples do what they should
to-fix = To put right
to-consider = Worth a thought
example-wrong = { $policy }: “{ $example }” should be { $expected }, and the policy says { $got }.
answer-allow = allowed
answer-deny = refused
answer-nothing = nothing, since it is not told enough
compiler-failed = A policy could not be compiled. This is a fault in this service rather than in what you wrote.
conflicts-found = { $count ->
    [one] { $count } thing was changed here and in what has been adopted since.
   *[other] { $count } things were changed here and in what has been adopted since.
  }

## Catching up with what has been adopted since
behind-title = The documents have moved on
catch-up = Catch Up
settle-title = Both changed the same thing
settle-note = Choose which to keep. Nothing is lost: each version stays in the history.
keep-mine = This draft's
keep-theirs = What is in force
nothing-there = Taken out

## Review and adopting
review-ready = It has everything it takes. Once an officer adopts it, it is in force for everyone.
# The same, where what it changes is kept with the files the site is built from.
review-ready-repository = It has everything it takes. Once an officer agrees to it, it goes to the files this site is built from, and it is in force once the site has been updated with it.
review-ready-officer = It has everything it takes. You can put it in force now.
review-ready-officer-repository = It has everything it takes. You can agree to it now: it is in force once the site has been updated with it.
ask-for-review = Send It for Review
send-changes = Send the Changes
take-back = Take It Out of Review
take-back-fold = Take it out of review
take-back-note = To go on changing it before anybody decides.
take-back-about = Nobody can approve or adopt it until it is sent for review again.
take-back-ask = Take it out of review?
take-back-leave = Leave It in Review
# For one that everybody agreed to, before it is in force: an officer's to do.
take-it-back = Take It Back
give-up = Give Up This Draft
# { $title } is the draft's.
give-up-ask = Give up “{ $title }”?
give-up-about = Nothing in it is adopted, and it cannot be taken up again. What is in force stays as it is.
give-up-keep = Keep the Draft
needs-nothing = It changes nothing yet.
need-approvals = { $needed ->
    [one] An approval from { $group }
   *[other] { $needed } approvals from { $group }
  }
need-approvals-given = { $given } of { $needed }
# Where that approval is still to come. { $voters } is whose agenda it is: “members’”.
need-approvals-before = { $group } approves it before it goes on the { $voters } agenda.
need-alone = There is nobody else to ask yet, so its author's counts.
# Why somebody is asked for something that a meeting has decided already. { $what } is the chapters it is in: “Money”.
need-approvals-why = { $count ->
        [one] { $what } is looked after by { $group },
       *[other] { $what } are looked after by { $group },
    } so { $needed ->
        [one] one of them approves it too.
       *[other] { $needed } of them approve it too.
    }
# Where a committee took another name, and nobody has been put on it by that one. { $group } is "the Records Committee".
need-vacant = Nobody is on { $group } by that name yet. Once somebody is, they can approve this.
need-notice = { $days ->
    [one] { $days } day in front of everyone who votes
   *[other] { $days } days in front of everyone who votes
  }
need-notice-until = Until { DATETIME($date, dateStyle: "long") }
need-notice-waived = Not needed: enough of everyone who votes was for it
need-notice-starts = Starts when it is put in review
need-notice-on-its-way = Starts once everyone has been sent an email about it
# Variables:
#   $count (Number) - How many letters.
need-notice-letters = { $count ->
    [one] Starts once the letter to { $count } member who gets it on paper is mailed
   *[other] Starts once the letters to { $count } members who get it on paper are mailed
  }
need-notice-untold = Starts once everyone has been told another way: the email about it could not be sent
need-effective = The day it takes effect
need-effective-on = An officer can adopt it from { DATETIME($date, dateStyle: "long", timeZone: "UTC") }
need-vote = A vote at a meeting, since it changes the bylaws
need-vote-none = Not written down yet
need-vote-lost = It did not get enough votes.
# Where the app a meeting was held in told of a vote, and somebody wrote down one of the same day by hand.
need-vote-unsettled = Two votes of one day are written down, and an officer has to say which of them counts.
# Where nobody counted, and their rules ask for two thirds of the votes, say.
need-vote-uncounted = Your rules ask for a share of the votes, or for so many of them, and only a count shows that.
need-vote-inquorate = Too few took part.
need-vote-early = It was held before everyone had their notice.
# Where the bylaws ask more of a vote in their own words than the numbers beside them do. { $policy } is the title of the policy, and { $says } its own sentence, or several.
need-vote-words = It does not meet “{ $policy }”: { $says }
# The same, where it has all that the numbers ask. “How the bylaws change” is what those are called.
need-vote-words-only = That is enough for “How the bylaws change”, but not for “{ $policy }”: { $says }
# The same, of what nobody has said is so or not. It holds nothing up.
need-vote-unsaid = Still to be told, for “{ $policy }”: { $says }
# Under a vote on the bylaws, or before it. { $says } is sentences such as “It is adopted when at least two-thirds of the votes cast are for it.”
vote-held-to = This is held to how the bylaws change now. { $says }
# Where there are no bylaws yet.
vote-held-to-first = These are your first bylaws. They are adopted when more votes are for them than against, and no notice is asked. What they say of how the bylaws change is for every change after that.
# Before the title of the policy that says it in words, a link.
vote-held-to-words = It is held to what this policy says as well:
vote-still-to-tell = What is still to be told is for whoever was there to know. Nothing waits for it here.
# What everyone who votes adopted, such as a budget, or is to adopt.
need-members = Everyone who votes adopts this, at a meeting
need-members-ahead = The meeting is still to come.
# Before the titles of the rules, each a link.
need-members-by = It goes by:
# Shown once enough voted for it, where a rule also asks something else.
need-members-also = That also asks something the count does not show, for whoever was there to know.
need-consent = { $by } agrees to it, in writing
need-consent-on = On { DATETIME($date, dateStyle: "long", timeZone: "UTC") }
need-consent-none = Written down with the vote, once it has
# In the way of a draft: what a meeting decided, and it carries out, says something else than a policy in force.
need-settled = What was decided agrees with what is in force
# Each that it does not agree with. { $says } is a sentence that says how.
need-settled-by = It goes against “{ $policy }”. { $says }
need-corrected = The correction was approved with the minutes
need-corrected-on = On { DATETIME($date, dateStyle: "long", timeZone: "UTC") }.
need-corrected-lost = It did not get as many votes as the change itself took.
# The same where nobody objected, after how many were there.
need-corrected-few = That is not as much as the change itself took.
# Where enough were for it, and the rule of that board or committee also asks something else, such as how many officers were there.
need-corrected-also = The rule for that also asks something the count does not show, for whoever was there to know.
need-corrected-otherwise = This draft isn’t what was approved with the minutes.
# { $what } is one name, or several: Dues, and The open hours.
need-corrected-beyond = It changes more than what was decided: { $what }. That takes a decision of its own.
need-objections = { $names } asked for changes
your-review = Your review
review-only-comment = Anyone can say what they think. Whose approval it takes is in the overview.
review-again = You approved it. Add a comment
approve = Approve
ask-for-changes = Ask for Changes
comment = Comment
review-body = What do you think?
review-body-note = You can approve without saying anything. To ask for changes, say which.
said = What people said
# After somebody's name, in a list of who said what about a draft, newest first.
did-approve = approved it
did-changes = asked for changes
did-comment = commented
# { $date } is the day of the meeting, and how many voted each way is under it, with a link to the minutes. Before it is an officer's name, or that of the app the meeting was held in.
did-vote = wrote down the vote at the meeting on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }
# The same, once it told that there was no vote after all. Under it is a link to the minutes.
did-take-back = took back the vote at the meeting on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }
# Of one that an officer had written down by hand, once somebody said that it was the same vote as the one that was told.
did-take-out = took out the vote written down by hand for the meeting on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }, which was told as well
did-approve-earlier = approved an earlier version
did-changes-earlier = asked for changes to an earlier version
did-comment-earlier = commented on an earlier version
# The same, of a comment on some lines of what the draft changes. { $part } is what they are in: “Dues”, or “The articles of the bylaws”.
did-comment-on = commented on { $part }
said-when = { DATETIME($date, dateStyle: "medium", timeStyle: "short") }
record-vote = Write down how the vote went
# The same, where the app the last meeting was held in has told how that went already; and under it.
record-later-vote = Write down a later vote
record-later-vote-note = If there was another vote on this after that one, at a meeting held without the app, write down how that went. If something about the vote above is wrong, put it right in the app.
# The same, over a draft that committees approve, which takes no vote; and under it. { $voters } is what they are called: “members”.
record-other-vote = The { $voters } voted on it
record-other-vote-note = This takes no vote. But what the { $voters } adopt at a meeting takes no committee’s approval, so if they voted on it, write down how that went.
vote-date = The meeting was on
vote-for = For
vote-against = Against
vote-abstained = Abstained
vote-entitled = Entitled to vote
# Under how many voted each way.
vote-turnout = { $voted } of the { $entitled } entitled to vote took part
vote-minutes = Where the minutes are
# How they voted on the draft at a meeting: what was moved, over all the rest of it.
vote-motion = That this draft be adopted
# What came of it. Passed: enough were for it, enough were there, and everybody had notice.
vote-passed = Passed
vote-lost = Did not pass
# It was not voted down, but too few were there, or it was too soon, or it is not for them to adopt. The lines at the top of the page say which.
vote-not-counted = Does not count
# Under how a vote went that nobody had to hold, after why it adopts nothing.
vote-in-vain = So it takes the approvals above, as it would without that vote.
# Over two votes of one day, of which only one can count.
vote-two = Two votes of { DATETIME($date, month: "long", day: "numeric", timeZone: "UTC") } are written down
# Each before how it went. { $app } is the app that the meeting was held in, “Meetings”.
vote-two-told = { $app } told of one:
vote-two-by-hand = { $name } wrote down the other by hand:
vote-two-about = They can be one vote that is written down twice, or a second one after the first.
vote-two-say = If it was one vote, the one that was told counts, and the other is taken out. Neither counts until you have said.
vote-two-officer = Neither counts until an officer has said which it was.
# The day that was written down is still to come.
vote-ahead = Still to come
# The draft is in force.
vote-adopted = Adopted
# Where an app told how a vote went, and later that there was none after all. { $app } is that app, “Meetings”.
vote-taken-back = The vote of { DATETIME($date, month: "long", day: "numeric", timeZone: "UTC") } was taken back in { $app }.
# The same over what there is now, and a link to the minutes of that day.
vote-taken-back-title = The vote of { DATETIME($date, month: "long", day: "numeric", timeZone: "UTC") } was taken back in { $app }
vote-taken-back-none = There is no vote on it now.
vote-taken-back-instead = The vote on it now is the one of { DATETIME($date, month: "long", day: "numeric", timeZone: "UTC") }.
vote-taken-back-minutes = Read the Minutes of { DATETIME($date, month: "long", day: "numeric", timeZone: "UTC") }
# In the form for how a vote went, under the day of the meeting. Before the second one is which vote was taken back.
vote-another = Another vote on the same day?
# Before that, where the app told of a vote that day.
vote-told-that-day = { $app } told of a vote of { DATETIME($date, month: "long", day: "numeric", timeZone: "UTC") }.
vote-another-about = To write down a vote of the same day, say that it is another one.
vote-another-yes = It is another vote
# Before the day of the meeting.
vote-held = Voted on
vote-held-on = { DATETIME($date, dateStyle: "long", timeZone: "UTC") }
# Before an officer’s name, or that of the app the meeting was held in.
vote-written-by = Written down by
vote-minutes-at = Minutes
# On a draft that carries out what a meeting decided, over the motion as it was adopted.
what-was-decided = What was decided
# Where there is more of it than fits over a draft: folded away.
decided-words = The motion, word for word
# Before the body whose meeting it was: “The members”.
decided-by = Decided by
decided-moved-by = Moved by
# Over the day it takes effect, where they decided one.
decided-from = Takes effect
# How it was voted on, before the count, or that nobody counted.
way-consent = By unanimous consent.
way-voice = By voice.
way-hands = By a show of hands.
way-standing = By standing.
way-counted = By a counted vote.
way-roll-call = By roll call.
way-ballot = By ballot.
# What the draft has to do with it. A link to the policy comes after the first.
decided-setting = This draft puts what they decided in:
decided-draft = This draft carries it out. Read whether it says what was decided.
decided-to-write = Nobody has written it yet. This draft is the place for it.
decided-write-about = You can begin with the words of the motion, and make a rule of them that people can go by from now on.
decided-chapter = Which chapter does it belong in?
decided-chapter-note = Whoever looks after that chapter looks after the policy, and approves it.
# In the list of chapters, until one is picked.
decided-chapter-pick = Choose a chapter
decided-new-chapter = A new chapter
decided-write = Write It as a Policy
decided-draft-words = They voted on the words that this draft had at the meeting.
decided-corrects = This draft puts right what is in force, with the minutes of that meeting.
# Under it, where the draft has more in it than that.
decided-besides = This draft has all of what was decided, and changes more besides. That takes what any change takes.
# Where the draft says something else, over both beside each other. The second is of a draft that puts minutes right.
decided-otherwise = This draft says something else than what was decided
decided-otherwise-about = Whoever can change this by themselves can adopt it as it is. It is their own change then, and not what the meeting decided.
decided-otherwise-approved = This draft isn’t what was approved with the minutes
decided-otherwise-approved-about = It has to say all of what was approved, and nothing else, before anybody can adopt it.
# Under any of these, where the two are one text with what differs marked. The second is of a draft that was over since somebody chose what is in force.
decided-marks = What was decided is crossed out, and what this draft says instead is underlined.
decided-marks-kept = What was decided is crossed out, and what is in force is underlined.
# Over what later meetings decided that changes what the draft changes.
since-title = Decided since about the same thing
since-about = { $count ->
    [one] It was decided at a later meeting than what is in this draft. The minutes, or the chair, can say whether it takes the place of this, or each holds in its turn.
   *[other] These were decided at later meetings than what is in this draft. The minutes, or the chair, can say whether one takes the place of this, or each holds in its turn.
}
# The same over what is in force from a later day than this was to be, though it was decided before it.
since-in-force-title = In force about the same thing, from a later day
since-in-force-about = { $count ->
    [one] It was decided at an earlier meeting than what is in this draft, for a later day, and is in force. The chair can say which of the two counts.
   *[other] These were decided at earlier meetings than what is in this draft, for later days, and are in force. The chair can say which count.
}
# Beside the button that adopts it, before a link to the minutes. { $title } is what the later decision goes by.
since-in-force = In force about the same thing, from { DATETIME($from, dateStyle: "long", timeZone: "UTC") }: “{ $title }”, decided on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }.
since-on = Decided since about the same thing, on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }: “{ $title }”.
# Where the meeting voted on words that the draft has had in none of its versions.
decided-otherwise-words = The meeting voted on other words than this draft has had in any version that is kept.
# The same of one that is in force.
decided-adopted-otherwise = Something else was adopted than what was decided
decided-adopted-otherwise-about = Whoever can change this by themselves did. It is in force, and it is their own change, not what the meeting decided.
put-back = Put Back What Was Decided
put-back-ask = Put back what was decided?
put-back-about = What this draft says instead is gone from it then. You can read it over before you send it.
put-back-leave = Leave It
next-put-back = Put that back, and send it again.
# Over the day of the meeting that put the minutes right.
decided-corrected = Corrected
# Who works on a draft that a service of the site began, where no group was given it.
an-officer = an officer
# Before that the chair announced it, where nobody counted.
vote-how = How it went
read-minutes = Read the Minutes
vote-agreed-on = The day { $by } agreed to it, in writing
vote-agreed-on-note = Left empty until it has.
# The button under that day, where nothing else is asked with it.
save-agreed = Save the Day
save-vote = Save the Vote
adopt = Adopt It
# { $title } is the draft's.
adopt-ask = Adopt “{ $title }”?
adopt-about = It is in force for everyone as soon as you do, in place of what it changes.
adopt-about-repository = It goes to where this site is built from. It is in force for everyone once the site has been updated with it, which is usually a few minutes.
adopt-not-yet = Not Yet
# The email to every member that a vote is coming, which the days before it count from.
told = Has everyone been told?
told-note = The email that tells everyone about the vote has not gone out to all of them yet, and their notice starts when it has. It is tried again by itself.
# Some of them get it on paper. Everybody else may have had the email long ago.
# Variables:
#   $count (Number) - How many letters.
told-letters = { $count ->
    [one] { $count } member gets this on paper, and that letter has not been mailed yet. Until it is, notice hasn’t started for anyone. Whoever looks after deliveries prints and mails it.
   *[other] { $count } members get this on paper, and those letters have not been mailed yet. Until they are, notice hasn’t started for anyone. Whoever looks after deliveries prints and mails them.
  }
# After either of the two, to an officer.
told-or = If they were told another way, such as by letter or at a meeting, say when.
told-failed = The email that tells everyone about the vote could not be sent, so their notice has not started. Tell them another way, such as by letter or at a meeting, and it can start.
# Everyone else has been sent it. Whoever is only on the list of members that the organization had before is one of these.
# Variables:
#   $count (Number) - How many members.
told-but = { $count ->
    [one] { $count } member could not be sent the email about the vote, such as somebody who has no account yet. Tell them another way, such as by letter or at a meeting.
   *[other] { $count } members could not be sent the email about the vote, such as those who have no account yet. Tell them another way, such as by letter or at a meeting.
  }
told-officer = An officer can say that everyone was told another way.
told-otherwise = Everyone Was Told Another Way
told-on = The day the last of them was told
told-on-note = Their notice counts from that day.
# { $name } is an officer.
told-ruled = { $name } said that everyone was told another way, so their notice counts from { DATETIME($date, dateStyle: "long") }.
scope = Does it still say what was announced?
scope-note = Everyone was told of this on { DATETIME($date, dateStyle: "long") }, and it has been changed since. If the change goes no further than what they were told, their notice still counts: dues that were to go up by $10 can go up by $5, and not by $20. Otherwise notice starts over with this version.
# Where the bylaws have a change voted on as it was sent, so nobody can say that it stays within that.
scope-as-sent = Everyone was sent this on { DATETIME($date, dateStyle: "long") }, and it has been changed since. Your bylaws have a change voted on in the words that were sent out, so its notice has started over with these.
scope-see = See What Changed Since
scope-within = It Stays Within What Was Announced
scope-ruled = { $name } said that the changes stay within what was announced on { DATETIME($date, dateStyle: "long") }, so the notice still counts from then.
what-changed-since = What changed since it was announced
adopted-title = This was adopted
adopted-note = What it changed is in force, or has been changed again since.
adopted-as = It is in force as version { $number }, since { DATETIME($date, dateStyle: "long") }.
# Once a later version is in force.
adopted-was = It became version { $number }, on { DATETIME($date, dateStyle: "long") }.
adopted-unsigned = { $count ->
        [one] The agreement in it binds nobody until both sides have signed it.
       *[other] The agreements in it bind nobody until both sides have signed them.
    }
adopted-sign = Sign “{ $title }”
adopted-see-agreement = See “{ $title }”
adopted-see = See What It Changed
closed-title = This draft was given up
# Of a draft with nothing left in it, where somebody chose what is in force over all of it.
closed-kept-title = What is in force stays as it is
closed-kept = { $name } chose it over what this draft had in it, on { DATETIME($date, dateStyle: "long") }. Nothing is left for the draft to change.
# The same of either, where that came to say it by another way.
closed-said-title = What it says is in force already
closed-said = Something else that was adopted says it. Nothing was left for this draft to change on { DATETIME($date, dateStyle: "long") }.
# Under either of the two titles over this, of a draft that is still open: whoever can give it up, and whoever can't.
over-said = Something else that was adopted says it. Nothing is left for the draft to change.
over-give-up = There is nothing more to do with it, and you can give it up.
over-others = There is nothing more to do with it. Whoever started it can give it up, or an officer.
# In place of either, where what a meeting decided is for a later day, or something else is to come before it. { $title } is the other draft's.
over-coming-on = What was decided is for { DATETIME($date, dateStyle: "long", timeZone: "UTC") }, so it is looked at again then.
over-coming-after = “{ $title }” is on its way and changes the same thing, so this is looked at again once that is in force, or given up.
changes-nothing = Nothing yet.
# Over everything a draft in review changes, for whoever has gone on changing it since.
changes-unsent = This is what was sent for review. What you have changed since is here once you send that too.
after = In this draft
# The same side of a draft that was over since somebody chose what is in force.
kept-in-force = In force
# The same side, where it is what the members were told of rather than what is in force.
as-announced = As announced

## Comments on particular lines of what a draft changes

# Over everything a draft changes, for whoever may comment on it: what the row with the button that does it is called, to somebody who cannot see it; and beside that button, until some words are selected.
comment-tools = Selected words
comment-hint = Select words to comment on them, or press the button beside a paragraph.
# In place of all that, for somebody whose browser has no JavaScript.
comment-no-script = To comment on a paragraph, press the button beside it.
# What that button is called, to somebody who cannot see it. { $words } are the first words of the paragraph.
comment-on = Comment on “{ $words }”
# The form, under the paragraph or on a page of its own.
comment-body = Your comment
# Over a choice of how many paragraphs it is about: the one it was started from, or on through one of the next few.
comment-reach = It is about
comment-reach-this = This paragraph
# In the panel, where the paragraph is not shown over it: by its first words.
comment-reach-itself = “{ $words }”
comment-reach-through = This one, through “{ $words }”
comment-post = Post Comment
# Under the box, where somebody else changed the draft while it was written: with the paragraph it is about still there, which can be another one of them than it was; with that changed as well, or gone, in the panel over the page; and the same on a page that has the form by itself.
comment-changed-meanwhile = Somebody changed this draft while you were writing, so your comment is not posted yet. Look at what it is about now, and post it again if it still holds.
comment-adrift = This paragraph was changed while you were writing, so your comment is not posted. Press the button beside the paragraph it is about now, or select its words. What you wrote goes with you.
comment-adrift-page = This paragraph was changed while you were writing, so your comment is not posted. Copy what you wrote, go back to the changes, and press the button beside the paragraph it is about now.
# Over why, where it was refused once the box it was written in had been closed, or can be posted no more: a comment, or a reply to one. Under it, where it was a comment on a draft that somebody changed.
comment-not-posted = What you wrote was not posted
comment-not-posted-changed = Somebody changed this draft while you were writing. What you wrote is there when you press the button beside a paragraph.
# After why nothing more can be said of a draft, with a box that has what somebody was writing.
comment-to-copy = Copy what you wrote if you want to keep it: it goes when you close this.
# In a notice, where the page has gone on to something else by the time it is there.
comment-posted = Your comment is posted
comment-reply-posted = Your reply is posted
# On the button, for that and for a reply, while it is on its way.
comment-posting = Posting…
# The title of the page with the form by itself, and under it what the paragraph is in.
comment-page = Comment on a paragraph
comment-page-on = From { $part }
# Beside a paragraph that somebody has commented on: to the first of those, among what people said.
comments-on-it = { $count ->
        [one] One comment
       *[other] { $count } comments
    }
# In place of the hint once some words are selected, and read out; and where they are more paragraphs than { $most }.
comment-offered = You can comment on what you selected.
comment-too-much = That is too much to comment on at once. Select { $most } paragraphs or fewer.
# Read out before words that somebody has commented on, wherever they are marked among what the draft changes.
comment-marked = Commented on:
# Over the form for a comment, and over what was said of some words.
comment-new = New comment
comments-here = { $count ->
        [one] What was said here
       *[other] What was said here, { $count } times
    }
# The button that closes that, which is a cross.
comment-close = Close
# Under a comment: to answer it, which opens a form.
comment-reply = Reply
comment-reply-body = Your reply
comment-reply-post = Post Reply
# Under a comment: to say that it has been dealt with, and to say that it has not after all.
comment-settle = Mark as Settled
comment-open-again = Open It Again
# Under the box for a reply, to somebody who goes to mark the comment as settled with a reply half written.
comment-answer-first = Post your reply first, or clear it. Then you can mark this as settled.
# In the list of what people said: beside a comment that has been settled, and under that, on the button that shows the rest of it.
comment-settled = Settled
comment-settled-by = { $name } marked this as settled.
# There, over and under the paragraphs that a comment is on, with the nearest to them: the buttons that show those further off, and put them away again.
comment-show-before = { $count ->
        [one] Show the paragraph before
       *[other] Show the { $count } paragraphs before
    }
comment-hide-before = { $count ->
        [one] Hide the paragraph before
       *[other] Hide the { $count } paragraphs before
    }
comment-show-after = { $count ->
        [one] Show the paragraph after
       *[other] Show the { $count } paragraphs after
    }
comment-hide-after = { $count ->
        [one] Hide the paragraph after
       *[other] Hide the { $count } paragraphs after
    }
# Over a comment, and over the box for one: which words it is on, as they were selected, or the first of the paragraph.
comment-on-words = On the words “{ $words }”
# Read out before the words that a comment is on, which are marked among the paragraphs around them.
comment-chosen = What the comment is about:
# Under a comment in the list of what people said: to those paragraphs, among everything the draft changes.
comment-see-there = See it in the changes
# The other way: under a comment beside the words it is on, to the same in that list.
comment-see-history = See it in the history
# In its place, where any of them reads another way now, or is there no more.
comment-changed-since = { $count ->
        [one] This paragraph has been changed since.
       *[other] These paragraphs have been changed since.
    }
# One line among what is worth a look, before a draft goes on. It leads to the first of them.
comments-waiting = { $count ->
        [one] One comment is not settled
       *[other] { $count } comments are not settled
    }
# In place of paragraphs that stay as they are, between others that change; and once they are shown.
unchanged-show = { $count ->
        [one] Show one paragraph that stays the same
       *[other] Show { $count } paragraphs that stay the same
    }
unchanged-hide = { $count ->
        [one] Hide one paragraph that stays the same
       *[other] Hide { $count } paragraphs that stay the same
    }

## The procedure editor
edit-procedure = Procedure
title = Title
trigger = What sets it off?
trigger-example = Someone asks to join
outcome = How does it end?
outcome-example = They are a member, and know who to ask for help
purpose = Why is there one?
steps = What happens, step by step
steps-note = Think of the last time it happened. Who did what first?
step = Step { $number }
# Who does a step is a part somebody plays, and never a person.
step-actor = In what role?
step-actor-note = A position, or a part somebody plays. Never a name.
step-actor-example = The applicant
step-action = Does what?
step-action-example = fills in the membership form
step-details = Anything worth knowing
add-step = Add a Step
step-more = Details, and any rule at this step
change-steps = Change the steps
change-steps-note = Who does what, in which order, and any rule on the way.
# { $policies } is a list of titles.
step-turns-on = Rule here: { $policies }
procedure-more = When it starts, how it ends, and why
save = Save
step-policies = Rules at this step
step-asks = Does anything have to be decided here? Who may do it, how much is allowed, how soon, or who says yes? If so, name the decision, and write its policy.
use-policy = Use one you have
choose-policy = Choose a policy
use = Use It
write-policy = Write This Policy
write-policy-title = What does it decide?
write-policy-example = Who may join
write-policy-kind = What kind of rule?
kind-permission = Whether someone may do something
kind-choice = Which of several answers applies
kind-statement = Something to keep to, in words alone
write = Write This Rule
otherwise = What happens when the answer is no?
otherwise-example = Tell them what is missing, and that they can ask again
go-to = Then go to
go-to-next = Nowhere in particular
go-to-end = It ends there
how-it-reads = How it reads, as last saved

## The policy editor
edit-policy-title = Policy
topic = What is it about?
topic-note = What says who belongs, or who governs, is for the bylaws. Anything else is for the policies and procedures.
topic-membership = Membership
topic-voting = Voting and elections
topic-officers = Officers and the board
topic-meetings = Meetings
topic-amendments = Changing the bylaws
topic-grievances = Grievances
topic-money = Money
topic-staff = People who are paid
topic-programs = Programs, and people the group helps
topic-conduct = Conduct
topic-safety = Safety
topic-events = Events
topic-spaces = Spaces and equipment
topic-volunteers = Volunteers
topic-records = Records and privacy
topic-communications = Speaking for the group
topic-other = Something else
the-sentence = What it says
subject = Who, or what?
# Folded under the sentence: its topic, and whether it says what someone may do or what counts as something.
sentence-more = Its topic, and other kinds of sentence
subject-example = An applicant
# What kind of sentence it is: one about what someone may do, or one that says what counts as something.
says = What does the sentence say?
says-may = what someone may do
says-is = what counts as something
says-are = what counts as some things, said in the plural
may = may
is = is
are = are
is-what = Is what?
are-what = Are what?
is-what-example = in good standing
action = Do what?
action-example = become a member
lead = How does the sentence start?
lead-example = A purchase is approved by
outcomes = How can it end?
outcomes-note = Each finishes the sentence.
outcome-label = Answer { $number }
outcome-label-example = the treasurer
add-outcome = Add an Answer
facts = What has to be known?
facts-note = The questions you would ask before deciding. Write each as it would go in a sentence.
fact-type = Kind
fact-yes-no = Yes or no
fact-number = A number
fact-money = An amount of money
fact-choice = One of several
fact-label-yes-no = If yes
fact-label-yes-no-example = the applicant lives in the neighborhood
fact-negative = If no
fact-negative-example = the applicant does not live in the neighborhood
fact-label = What is it?
fact-label-number-example = the applicant's age
fact-label-money-example = the cost of the purchase
fact-label-choice-example = the kind of event
fact-unit = Counted in
fact-unit-example = years
fact-help = How would you find out?
# A yes or no that another policy already answers: "the member is in good standing".
fact-policy = Does another policy say whether it is so?
fact-policy-note = Whoever asks is then asked what that policy needs to know instead.
fact-policy-none = No, it is simply known
fact-choices = What can it be?
fact-choice-label = Choice { $number }
add-choice = Add a Choice
add-fact = Add a Question
rules-permission = When is it allowed?
rules-permission-note = Each of these has to be true. Add one for everything you would check.
rules-choice = Which answer, and when?
rules-choice-note = They are tried from the top, and the first that fits is the answer.
rules-need-facts = Say what has to be known first, and save.
requirement = Requirement { $number }
case = Case { $number }
add-requirement = Add a Requirement
add-case = Add a Case
when-all = all of these
when-any = any one of these
match = True when
test-fact = This
test-compare = is
compare-at-least = at least
compare-more-than = more than
compare-at-most = at most
compare-less-than = less than
compare-equals = exactly
test-against = Compared with
against-number = a number
against-fact = something else you know
against-share = a percentage of something else you know
against-amount = The number
share-picked = How much of it?
share-percent = Percentage
share-percent-other = Another percentage
share-of = Of
is-true = true
is-false = not true
among = It is
among-is = one of these
among-is-not = none of these
add-test = Add Another Condition
add-unless = Add an Exception
unless = Except when
remove-exception = Remove the Exception
reason = What should someone be told when this stands in their way?
reason-note = Leave it empty to have it written from the rule.
case-outcome = Then the answer is
otherwise-outcome = In any other case
statement-text = The policy, in your words
statement-terms = A name in { "{" }braces{ "}" } is filled in with a value, such as a number of days. Taking it out takes the value out too.
notes = Anything else that goes with it

## Changing a policy that is there already
adjust = Change it
take-out = Remove This
# Adding to a rule in a line: one more thing it takes, or one more case.
also-title = Add a requirement
also-title-choice = Another case
also-so = It also has to be true that
also-so-example = they have signed the waiver
also-told = What is somebody told when it is not?
also-told-example = Sign the waiver first. It is by the door.
also-when = When it is true that
also-when-example = it is for a repair that cannot wait
also-then = then it is
also-then-example = any two officers
also-add = Add It
# One of the ways a policy can go, where it then says nothing about it.
says-nothing = It does not say
try-it-draft = Say how things are, and see what it would answer once it is in force.
the-rule = The rule
whole-editor = Change how the rule works
whole-editor-note = Every word and every condition of it. Most groups never need this.
examples-count = { $count ->
    [one] { $count } situation it is tried on
   *[other] { $count } situations it is tried on
  }
came-out = { $count ->
    [one] { $count } example comes out another way now
   *[other] { $count } examples come out another way now
  }
came-out-note = That is what this rule now does. Is it what you mean?
# What an example was said to be, and what it is now: was yes, is now no.
came-out-as = was { $was }, is now { $now }
came-out-reason = still no, for another reason
came-out-right = Yes, That Is What We Mean

## Examples of a policy
examples = Examples
examples-note = Make up a few situations, and say what should happen in each. They are run against the policy every time it changes, so nobody can change what it does without noticing.
examples-after-rules = Finish the policy above first. Then try it on real situations.
example-right = As it should be
example-wrong-title = The policy disagrees
example-says-allow = The policy says yes.
example-says-deny = The policy says no: { $reasons }
example-says-outcome = The policy says: { $outcome }.
example-says-missing = The policy cannot say, without knowing more: { $facts }.
example-should-allow = You said yes.
example-should-deny = You said no.
example-should-outcome = You said: { $outcome }.
example-which = Either the rule or the example is wrong. Which?
edit-example = Change It
suggested = Try these
suggested-note = Situations close to where your rules change their mind. What should happen in each? Say what you think is right, not what you think the policy does.
# What should happen to whoever, or whatever, a policy is about: May borrow a tool.
# Variables:
#   $action (String) - What the policy says they may do, as it goes in its sentence.
they-may = May { $action }
they-may-not = May not { $action }
# The same, for a policy that says what counts as something: Is in good standing.
# Variables:
#   $action (String) - What the policy says they are, as it goes in its sentence.
they-are = Is { $action }
they-are-not = Is not { $action }
# The same, for things in the plural: Are kept well.
# Variables:
#   $action (String) - What the policy says they are, as it goes in its sentence.
they-are-plural = Are { $action }
they-are-not-plural = Are not { $action }
add-example = Make up your own
example-title = In a few words
example-title-example = A neighbor who is 17
example-answer = What should happen?
example-because = Which of these stand in the way?
example-because-note = Optional. The example then also checks that it is refused for the right reason.
save-example = Save the Example

## Who can read a policy once it is adopted

readers-title = Who can read it
readers-label = Once it is adopted, who can read it?
readers-note = People read the terms of membership before they join: how to become a member, and what that gives them and asks of them. The privacy policy says what is kept about somebody, and who gets it.

## Where a policy belongs
placed-in-bylaws = This is in your bylaws. Changing it takes a vote at a meeting.
placed-in-pnp = This is in your policies and procedures.
advice-bylaws-title = This looks like one for the bylaws
advice-bylaws-topic = It is about how the group governs itself: who belongs, who votes, who leads. People should be able to count on that staying put, so it usually goes in the bylaws, where it takes a vote to change.
advice-bylaws-word = It speaks of “{ $word }”, which is about how the group governs itself. People should be able to count on that staying put, so it usually goes in the bylaws, where it takes a vote to change.
advice-pnp-title = This may be better in the policies and procedures
advice-pnp-topic = It is about how something is done rather than who decides. In the bylaws, changing it takes a vote at a meeting.
advice-pnp-amount = It has a sum of money in it, and those change. The bylaws can say who sets it, and the policies and procedures what it is.
move-to-bylaws = Move It to the Bylaws
move-to-pnp = Move It to the Policies and Procedures

## The bylaws editor
edit-bylaws-title = Bylaws
edit-bylaws-lede = Who belongs, who decides, how they are chosen, and how this changes. How things are done day to day goes in the policies and procedures.
article = Article { $number }
article-title = Title
section = Section { $number }
section-text = In your words
section-text-instead = Left empty, the rule’s own words are printed, as “How it reads” shows. What you write here is printed in their place, and is what binds.
section-text-binding = These words are what is printed, and what binds. The rule is how an app reads them.
add-article = Add an Article
add-section = Add a Section
section-has-policy = This section is a policy.
new-section-policy = Write a rule for an article
in-article = In article
changes-title = How the bylaws change
changes-note = Changing this is an amendment too, under the rule now in force.
notice-days = Days in front of everyone before a vote
votes-needed = Votes it takes
votes-more-than = More than
votes-at-least = At least
votes-share = Of the votes cast
quorum = Is there a quorum?
quorum-yes = Yes
quorum-no = No
quorum-share = Of those entitled to vote
unannounced = Can it be done without that notice?
unannounced-yes = Yes, with the votes of more than
unannounced-share = Of everyone entitled to vote
at-meeting = Can the words of a change still be changed at the meeting?
at-meeting-as-sent = No, it is voted on as it was sent
at-meeting-within = Yes, as long as it goes no further than what was sent
at-meeting-note = Dues that were to go up by $10 can then go up by $5 there, and not by $20. With neither picked, what the bylaws say in words counts, and where they say nothing, it is no.
changes-consent = Another organization that has to agree as well
changes-consent-note = Such as the one yours supports, or is a part of. Left empty, nobody else has to.

## What an organization asks of the groups that follow it
local = What you ask of local groups
local-lede = A checklist for the groups that follow you. Each settles these in its own way, and you can give it something to start from.
local-title = What should they settle?
local-title-example = How neighbors hear about meetings
local-asks = The question to answer
local-place = Where does it go?
local-place-bylaws = In their bylaws
local-place-pnp = In their procedures
local-example = Something to start from
local-example-none = Nothing
local-example-library = An example: { $title }
local-example-ours = Ours: { $title }
local-add = Add to the List
# Beside a list of what is on everybody's checklist, to pick one of.
local-instead = Replace a standard item with your own
local-instead-note = Everybody’s checklist has these. The groups that follow you see yours instead, with what you suggest they start from.
local-instead-pick = Choose one
local-instead-add = Replace It
# When a group that follows this one comes to need something it is asked for: the milestone of its checklist it is in.
local-milestone = When do they need it?
local-milestone-note = Their checklist is in milestones, from a small group on. This says which one it is in.
local-milestone-asked = With the rest of what you ask, once they have started
# { $title } is an item of everybody's checklist: "Your committees".
local-instead-of = In place of “{ $title }”, which everybody else has.
local-committees = The committees you suggest
local-committees-note = Each group picks from these, and can add its own. Its members create a member committee by a vote. Its bylaws create an organization committee, whose head has a seat on the executive committee. Clear a name to take one off.
local-committee-name = Committee
local-committee-purpose = What it does
local-committee-seat = What kind is it?
local-committee-unseated = Member committee
local-committee-seated = Organization committee

## The organizations affiliated with this one, and what in the documents makes them so

affiliates = Affiliated organizations
affiliates-lede = The groups that go by your documents as well as their own, and what makes each of them one.
affiliations = What a group can be to you
affiliations-note = Such as a member, or a licensee. Your documents say what makes a group one.
affiliation-name = What is one called?
affiliation-set-in = Where do your documents say what makes one?
affiliation-set-in-unsaid = Not said
new-affiliation = Another one
new-affiliation-example = Licensee
add-affiliation = Add It
who-is-affiliated = Which organizations?
who-is-affiliated-note = Adopted like everything else here, so a group is one from the day a version says it is.
affiliate-name = Its name, in full
affiliate-is = What is it to you?
# In an organization's row while nothing says what one can be. The words in quotation marks are the title of a fold under the list.
affiliate-is-unsaid = To say what it is to you, such as a member or a licensee, open “What a group can be to you” below.
affiliate-url = The address of its own bylaws and procedures
affiliate-url-note = If it has a site like this one. It is told there what you adopt, and may read your documents, as nobody else may who is not a member here.
new-affiliate = Another organization
first-affiliate = The organization's name
new-affiliate-example = Maple Street Garden
add-affiliate = Add an Organization
pnp-affiliates-within = Days they have to go by a change to your documents
pnp-affiliates-within-note = Each of them looks over what changed first, beside its own documents, and is told the date.

## Policies that bind an affiliated organization to something in the documents

bindings = Agreements with them
bindings-note = An agreement stays as it was adopted, whoever signs it. Each organization bound by it has a policy of its own here, with what was settled for them.
binding-who = Who is bound?
binding-who-title = Who
binding-start-who = With whom?
binding-start-to = What do they agree to follow?
binding-signed = Signatures
binding-signed-yes = It takes both sides to sign
binding-signed-note = As an agreement does. Adopting this authorizes it, and it takes effect once both have signed.
start-binding = Write an Agreement
binding-to = What they keep to
binding-more = Bind them to something else too
binding-more-document = A part of the documents
binding-more-policy = One policy by itself
binding-add = Add It
binding-terms = Settled for them
binding-terms-note = What those policies ask that is the same for them every time. It is not asked again, and nobody can answer it another way.
binding-clear = Ask It Each Time
# $title is the policy that asks these things.
binding-settle-more = Settle what “{ $title }” asks
binding-settle = Settle These
binding-words = In words
binding-words-note = The first sentence and the list follow what is above. Add whatever else was agreed.
binding-why-title = Why, and anything else
binding-signed-next = Once this is adopted, it is signed on its own page.
binding-signed-already = This has been signed. What you change takes effect once both sides have signed the change.

## Chapters, and positions and committees
outline = Your organization and its chapters
outline-lede = How your policies and procedures are laid out, and which committee looks after each part.
structure = Positions and committees
structure-lede = The parts there are in running things, whoever has them. Who holds each is said somewhere else, so this stays true when people change.
leads = Between meetings
leads-note = Somebody looks after things from one meeting to the next, and whatever no committee does.
leads-who = Who does?
leads-executive = An executive committee: the officers, and whoever sits with them
leads-board = A board of directors
leads-both = A board of directors, and an executive committee that acts for it
board-name = What do you call your board?
executive-name = What do you call your executive committee?
executive-name-note = If it is something else.
executive-name-example = Steering Committee
positions = Positions
positions-note = A position is a part somebody has, such as secretary. What makes one an officer or a director is what it sits on. The bylaws say which there are, so adding one takes a vote at a meeting.
# Under the name of a position or a committee that has nothing else said about it.
row-unsaid = Nothing said about it yet
# In place of the name of a position or a committee that has none.
row-unnamed = No name yet
# A fold in a position's or a committee's row, for what few need.
row-more = More about it
position-title = Title
position-duties = What does it do?
position-chosen = How does somebody come to hold it?
position-on = Sits on
position-signs = Signing
position-signs-yes = Signs for the group what it has agreed to
position-signs-note = Such as an agreement with another organization. The president does, while nobody is said to.
new-position = New position
new-position-example = Secretary
add-position = Add a Position
chosen-unsaid = Not said
chosen-elected = Elected
chosen-appointed = Appointed
chosen-volunteers = Volunteers
organization-name = What is your organization called?
organization-name-note = As its documents say it.
currency = Currency
time-zone = Time zone
chapters = Chapters
chapter-title = Title
chapter-intro = Introduction
chapter-owner = Changes are approved by
# In a list with the committees: whoever has a vote, at a meeting.
chapter-owner-everyone = Everyone who votes, at a meeting
# In the same list: the board and not its executive committee. { $board } is what the board is called.
chapter-owner-board = Only the { $board }, which adopts it
chapter-kind = What kind is it?
# A box to tick, on a chapter.
chapter-is-program = A program: something you put on for people
chapter-empty = Nothing in it yet.
move-to = Chapter
add-chapter = Add a Chapter
new-chapter = New chapter
committees-note = A committee does a part of the group's work. It can look after chapters of the policies and procedures besides, which are given to it under “Your organization and its chapters”. Each has a head, whom it chooses itself unless the { $voters } elect one.
committee-name = Name
committee-made-by = What kind is it?
# Beside the kinds, for one that nothing says it of yet.
committee-made-by-unsaid = Not said yet
committee-made-by-note = The bylaws create an organization committee, and give it a power that others do not have, such as a seat for its head on the executive committee. Any other is created by a vote, with no change to the bylaws. A task force is for a single job.
committee-reports-by = When does it report by?
committee-reports-by-note = It is done once it has reported.
committee-purpose = What it is for
committee-handles = What does it handle?
committee-handles-note = A line for each: booking the hall, keeping the tool shed, spending up to its budget.
committee-head = Who heads it?
committee-head-note = Chairs its meetings, and keeps its minutes unless it has a secretary of its own. One of the positions that sit on it.
committee-head-none = Nobody yet
# Where a committee has taken another name, and its head's title is from the one before. { $title } is that title: “Garden Committee Head”.
committee-head-as-was = Its head is still called “{ $title }”, after the name it had.
# The button beside that. { $title } is made from the name the committee has now.
committee-head-retitle = Call It “{ $title }”
committee-secretary = Does it have its own secretary?
committee-secretary-note = A large committee can name one to keep its minutes, so its head only chairs.
committee-secretary-none = No: its head keeps the minutes
committee-joining = How does somebody join it?
committee-joining-note = Who may be on a committee at all is a policy of its own.
committee-joining-unsaid = The documents don't say
committee-joining-open = By themselves: it is open
committee-joining-head = They ask its head
committee-joining-vote = The committee votes on it
committee-meets = When does it meet?
committee-meets-note = Whoever joins it comes to its meetings, and sees the day before they join.
committee-meets-none = No regular day
committee-meets-year = Does it meet all year?
committee-meets-all-year = All year
committee-meets-some-months = Only in some months
# { $months } are ones that somebody picked by hand: “May, July, and October”.
committee-meets-these-months = Only in { $months }
committee-meets-first-month = From which month?
committee-meets-last-month = To which month?
committee-meets-week = In which week of the month?
committee-meets-day = On which day of the week?
committee-meets-starts = At what time does it start?
committee-meets-lasts = How long is it planned for?
# In place of a length, where nobody says one.
committee-meets-open = As long as it takes
# A length that is none of those to pick from, as somebody wrote it by hand.
committee-meets-minutes = { $minutes } minutes
# { $title } is what the documents call the policy on that meeting: “When the members meet”.
committee-meets-clash = “{ $title }” says it is on { $when }: whoever is on the committee cannot be at both.
new-committee = New committee
new-committee-example = Membership Committee
add-committee = Add a Committee
pnp-approvals = Approvals a change takes, for each part it touches
# Of a change that one committee hands to another, as an events committee does to a programs committee.
pnp-referred = When a committee refers a change to another one, who approves it?
pnp-referred-note = Either way, the other one writes it, and the first can take it back until it is adopted.
pnp-referred-back = The committee that referred it, once it is written
pnp-referred-decide = The committee it was referred to, in its place

## Examples to start from
starters-title = Examples from other groups
starters-lede = Start from what other groups have written, or fill in a blank one. Nothing here is advice on the law where you are.
blanks = Fill in a blank one
starters-others = From other groups
starters-others-note = Each asks a few questions, and writes it the way you do it.
# { $count } examples that a group comes to need later on.
subject-running = How the group runs itself
subject-money = Money
subject-people = People: volunteers, staff, and getting along
subject-programs = Programs and events
subject-places = Safety, and looking after places and things
subject-records = Records, and speaking for the group
starters-rest = For other kinds of groups
starters-rest-note = { $count } more. They go by what you said your group does.
starters-find = Find one
starters-find-example = refunds, a bank card, somebody new
starters-find-clear = Clear
starters-find-none = Nothing here is about that. There are blank ones to fill in below.
use-starter-instead = Use It Instead
starter-added = In this draft
# { $title } is what was written from an example.
starter-done = “{ $title }” is in the draft
starter-another = Find Another Example

## What is wrong, or worth a thought, in the documents. Each follows the name of what it is about.
problem-organization-unnamed = Say what your group is called, under “Name and purpose”.
problem-organization-without-time-zone = Say which time zone you are in, under “Your organization and its chapters”, so an evening meeting is dated the day it was.
problem-policy-untitled = It needs a title.
problem-policy-unfinished-sentence = Its sentence is not finished.
problem-policy-empty = It does not say anything yet.
problem-policy-unplaced = It is in no chapter, and in no article of the bylaws.
problem-policy-placed-twice = It is in more than one place.
# { $what } is an answer as it says now, and { $before } what it said when it was written.
problem-answer-reworded = The words “{ $what }” were “{ $before }”, which is what the apps go by. Put those words back, or answer the questions it was written from again.
problem-answer-unknown = The apps cannot go by “{ $what }”. Answer the questions it was written from again.
# { $what } is whoever the policy names: “the clerk”.
problem-who-is-nobody = Nobody here is called “{ $what }”, so in the apps only an officer can do this. Name a position or a committee there is.
# The same, for whoever has a name tag of one color.
problem-color-is-nobodys = Nobody here is called “{ $what }”, so by that name nobody’s name tag is { $color ->
    [orange] orange
    [purple] purple
    [red] red
    [yellow] yellow
    [blue] blue
   *[green] green
  }. Name a position or a committee there is.
# After what the words say, and what the apps go by, for a color that was changed by hand.
problem-color-said-otherwise = Change your answers instead.
problem-who-is-several = The apps go by one name here, and “{ $what }” is more than one, so only an officer can do this. Name one position or committee.
problem-value-missing = It says { $what } where a value was meant to go, and has none called that.
problem-policy-unused = No step of a procedure uses it.
problem-fact-unlabelled = One of its questions has no words yet.
problem-fact-without-choices = “{ $what }” needs at least two things to choose from.
problem-fact-unused = It asks for “{ $what }”, and no rule uses it.
problem-requirement-empty = One of its rules has no condition.
problem-condition-stale = One of its rules is about something it no longer asks for.
problem-permission-without-requirements = It asks nothing of anybody. Add a requirement, or say it in words alone.
problem-choice-without-outcomes = It needs at least two answers to choose between.
problem-choice-without-otherwise = Say what the answer is when no case fits.
problem-case-without-outcome = One of its cases has no answer.
problem-example-incomplete = The example “{ $what }” leaves something out.
problem-example-stale = The example “{ $what }” expects an answer it can no longer give.
problem-example-untitled = One of its examples has no name.
problem-examples-need-yes = Give an example of when the answer is yes.
problem-examples-need-no = Give an example of when the answer is no.
problem-examples-need-outcome = No example comes to “{ $what }”. Give one that does, or take that out if nothing ever can.
problem-examples-skip-requirement = No example is refused for requirement { $what } alone, so nothing would show if it went missing.
problem-inherited-changed = “{ $what }” is theirs, and has been changed here. Bring in their documents again to put it back.
problem-repository-changed = “{ $what }” is kept in the repository, and has been changed here. Bring this draft up to date to put it back.
problem-belongs-in-bylaws = It looks like one for the bylaws.
problem-belongs-in-pnp = It may be better in the policies and procedures.
problem-votes-outside-meeting = It has people voting outside of a meeting, where both sides have not been heard. Only the bylaws can allow that. If it is a few people saying yes to something, say that they agree to it or approve it.
draft-updates = What has been improved
draft-updates-lede = Some of what this draft was written from would be written differently now. Use what is better, and keep what is not. Using one changes this draft, like any other change.
draft-inconsistencies = Inconsistencies to resolve
# Under “Found by comparing your policies”, and beside each of those.
found-note = These don’t go together. Nothing is stopped by it. Change one side here, or note it, to resolve later.
found-note-for-later = Note It for Later
draft-inconsistencies-lede = Change the words so that they agree: each policy it is about is linked. Then mark it resolved, and it comes off the list.
# Over each policy that what a meeting decided goes against, where a draft carries that out.
decision-against = What was decided goes against “{ $policy }”
decision-against-note = It can’t be put into force like this. Change the policy in this draft, if it is what should give way. If it is not, whoever it leaves this to has to decide it, or the meeting decides something else.
decision-against-change = Change the Policy
inconsistency-settle = Mark It Resolved
inconsistency-reopen = It Is Not Resolved
inconsistencies-settled-here = { $count ->
    [one] One resolved in this draft
   *[other] { $count } resolved in this draft
}
inconsistencies-settled-note = They are gone from what is in force once this draft is adopted.
inconsistencies-all-resolved = All resolved. They come off the list once this draft is adopted.
inconsistencies-waiting = { $count ->
    [one] One inconsistency to resolve
   *[other] { $count } inconsistencies to resolve
}
updates-waiting = { $count ->
    [one] One update to look over
   *[other] { $count } updates to look over
}
# On a rule of the group's own for good standing, which takes all of the year's dues though they can be paid in parts.
due-so-far-title = It asks for all of this year’s dues
due-so-far-note = You can have it count what is due so far instead. First you see each text in it that speaks of the dues, to change as you like. Nothing changes until you save that.
due-so-far-button = Count What Is Due So Far
# The page that button goes to: a box for each text of the rule that speaks of the dues.
due-so-far-page = Count what is due so far
due-so-far-lede = “{ $title }” asks for all of this year’s dues. This has it ask for what is due so far, and nothing else of the rule changes.
due-so-far-together = These are the texts in it that speak of the dues. The rule and these texts are saved together, and nothing changes until then.
# Where the rule is read from words that the group adopted, as those of its bylaws.
due-so-far-words = The words that this rule is read from are not changed with it. See that they still say what it does.
due-so-far-asked = What it asks, where that is so
due-so-far-asked-not = The same, where it is not so
due-so-far-help = The note beside it
due-so-far-told = What somebody is told when it is not so
due-so-far-purpose = Why the rule is there
due-so-far-notes = What else goes with it
due-so-far-example = The title of an example where what is due so far is paid
due-so-far-example-not = The title of an example where what is due so far is not paid
# Under each box: the text as it is.
due-so-far-now = It says now: “{ $words }”
# Where that text is the group's own, which is in the box as it is.
due-so-far-own = This may say something else than what is due so far. Change it if it does.
due-so-far-others = Other groups say: “{ $words }”
due-so-far-save = Save the Rule and These Texts
# Where somebody else did it while this one was at it, over the same boxes.
due-so-far-meanwhile = “{ $title }” counts what is due so far by now. These are its texts as they are. What you typed is still in its box, and is not saved: save it if the rule is to say that.
due-so-far-save-texts = Save These Texts
# Before what somebody typed in boxes that are gone, since somebody else changed the draft. Each of those texts follows, on a line of its own.
due-so-far-left = What you typed here was not saved, and there is no box for it any more:
due-so-far-left-one = “{ $words }”
# In place of the boxes, where there is nothing to do.
due-so-far-nobody = Nobody can pay the dues in parts as this draft has it, so there is nothing to change here. “{ $title }” can go on asking for all of this year’s dues.
due-so-far-nothing = There is nothing to change here in “{ $title }”.
# The same page once that is done.
due-so-far-done = It counts what is due so far
due-so-far-done-note = “{ $title }” no longer asks for all of this year’s dues. It says now:
due-so-far-back = Back to the Rule
amending-differs-title = This and the bylaws say different things about changing them
amending-differs-note = A change to the bylaws is held to what “How the bylaws change” says. Choose which is right, and the other will say the same.
amending-bylaws-say = How the bylaws change:
amending-rule-says = This rule:
amending-use-bylaws = Use What the Bylaws Say
amending-use-rule = Use What This Rule Says
amending-rule-unfit = The bylaws can only keep whole days of notice, up to a year, and shares of whole numbers. Change the numbers here, or use what the bylaws say.
problem-bylaws-changes-differ = It does not say what “How the bylaws change” does, and a change to the bylaws is held to both. Change the numbers here, or those in the bylaws, so the two say the same.
problem-bylaws-changes-unread = Its numbers cannot be read from how it is written, and a change to the bylaws is held to what “How the bylaws change” says as well. Make sure the two say the same.
problem-standard-unknown = It says it fills { $what }, which is no standard policy the services know.
problem-agreement-unknown = It says it is { $what }, which is no standard agreement the services know.
problem-agreement-twice = Another chapter says it is the standard agreement “{ $what }” too. Only one can be.
problem-set-in-unknown = It says it is set in { $what }, which is no section of the bylaws or part of a document here.
problem-set-by-unknown = It says { $what } sets what it leaves open, which is no policy or procedure here.
problem-routine-twice = Another policy has a routine called { $what } too. Give one of them another name.
problem-routine-without-procedure = Nothing says how “{ $what }” is done yet. Whoever it is left to can adopt a procedure that carries it out.
problem-agenda-about-unknown = “{ $what }” says it is about a standard policy that the services don’t know. Leave that out where it is about none of them.
problem-agenda-body-unknown = “{ $what }” comes before somebody who has no meetings here. Pick whose meeting it is for.
problem-agenda-from-unknown = Whoever brings “{ $what }” to the meeting is nobody here. Pick somebody else, or leave it open.
problem-agenda-to-unknown = “{ $what }” is work for a committee that isn’t here. Pick another, or leave it to whoever keeps the agenda.
problem-agenda-line-twice = “{ $what }” goes by the same name as something else that comes up with it. Give it a name of its own.
problem-agenda-without-month = Nothing says in which month “{ $what }” comes up. Say which, so it is on the agenda when its time comes.
problem-agenda-month-not-its = “{ $what }” is in a month that what it comes round with is not in. Pick one that it is in.
problem-policies-inconsistent = “{ $what }”: { $says }
problem-carries-out-unknown = It says it carries out { $what }, which is no routine a policy here sets.
problem-question-unplaced = Nobody would be asked “{ $what }”: the words of the form have no place for it.
problem-question-without-options = “{ $what }” has nothing to pick from.
problem-question-after-nothing = “{ $what }” is asked only after an answer that nobody can have given by then.
problem-budget-without-year = It has lines of a budget, and no fiscal year that it is for.
problem-budget-off-fiscal-year = Its year starts on { $what }, which is not when the fiscal year starts. A budget covers one whole fiscal year.
problem-budget-without-fiscal-year = Nothing says when the fiscal year starts. Say so, and each budget is held to it.
problem-budget-year-twice = Another budget is for a year, from { $what }, that overlaps this one's. Keep one for each year.
problem-budgets-kept = { $what } is older than the budget before the newest. The newest and the one before it are all that is kept: the history has the rest.
problem-spending-rule-unknown = It says who approves spending for { $what }, which is no committee here.
problem-spending-rule-twice = Another policy says who approves spending for { $what } too. A committee has one rule for it.
problem-spending-rule-kind = A rule on who approves a committee's spending answers with who: make it a choice.
problem-budget-spender-unknown = { $what } is no position, committee or task force here. Name one there is, or take it off once a task force has reported.
problem-standard-twice = Another policy says it fills “{ $what }” too. Only one can: the services would not know which to ask.
problem-standard-kind = “{ $what }” asks a different kind of question than this policy answers, so the services could not read its answer.
problem-standard-untold = It fills a standard policy, and the services that ask it never tell it these: { $what }. Without them its answer is always no.
problem-dues-paid-otherwise = It says when the dues are paid, and “{ $what }” says it another way. Say it there alone, and leave it out here.
# When the dues are collected, as the answers to “Collecting the dues” had it, where { $what } has other ways or months to pay by now.
problem-dues-collected-otherwise = It goes by other ways or months to pay than “{ $what }” has now.
# After it: the way out where the questions wrote the rule, or where it is in the group's own words.
problem-dues-collected-again = Answer “Collecting the dues” again, and it goes by those.
problem-dues-collected-own = Change one of the two, so that both say the same.
problem-dues-whole-to-vote = It asks for all of this year’s dues, though they can be paid in parts: whoever pays that way could not vote until the last one is paid.
# { $what } is what belongs to a federation: “a garden”.
problem-dues-whole-to-vote-sent = It asks for all of this year’s dues, though they can be paid in parts: nobody sent by { $what } that pays that way could vote until the last one is paid.
problem-dues-whole-to-stand = It asks for all of this year’s dues, though they can be paid in parts: whoever pays that way is not in good standing until the last one is paid.
problem-dues-whole-to-stand-sent = It asks for all of this year’s dues, though they can be paid in parts: nobody sent by { $what } that pays that way is in good standing until the last one is paid.
# After any of the four: the way out where the questions wrote the rule, or where it is the group’s own.
problem-dues-whole-again = Answer “Good standing and voting” again, and it goes by what is due so far.
problem-dues-whole-own = On its page, “Count What Is Due So Far” has it go by that instead.
problem-bylaws-long = have { $count } sections, which few will read and nobody can easily change. What is only how things are done can go in the policies and procedures.
problem-procedure-untitled = It needs a title.
problem-procedure-unplaced = It is in no chapter.
problem-procedure-placed-twice = It is in more than one chapter.
problem-procedure-without-steps = It has no steps yet.
problem-step-empty = Step { $what } does not say who does what.
problem-step-unknown-policy = Step { $what } turns on a policy that is gone.
problem-step-unknown-goto = Step { $what } goes to a step that is gone.
problem-step-no-otherwise = Step { $what } does not say what happens when the answer is no.
problem-position-untitled = It needs a title.
problem-position-unknown-body = It sits on a board or a committee that is gone.
problem-position-on-nothing = It sits on nothing, so whoever holds it can do nothing here.
problem-position-titled-alike = Another position has this title too. In the apps, a role of that name counts for both. Give one of them another title.
problem-committee-without-head = Nobody heads it. Its head chairs its meetings and keeps its minutes: name a position on it for that.
problem-more-appointed-than-directors = Another organization appoints as many directors as there can be, or more: there are { $what } at most. Change either number, or say that it appoints all of them.
problem-committee-head-unknown = Its head or its secretary, { $what }, is no position on it. The two are different positions, each sitting on the committee.
problem-binding-unknown-who = It binds somebody your documents no longer have: { $what }.
problem-binding-unknown-policy = It binds them to something your documents no longer have: { $what }.
problem-binding-to-nothing = It binds them to nothing.
problem-binding-signed-by-many = It binds each one of a kind, and takes signatures. Each signs for itself, so bind each by a policy of its own.
problem-binding-term-misfit = What it settles is not an answer to what the policy asks: { $what }.
problem-binding-terms-differ = Another policy settles this for them another way: { $what }.
problem-affiliate-unnamed = It needs a name.
problem-affiliate-unknown-affiliation = It is down as something your documents no longer have: { $what }.
problem-affiliate-same-address = It has the same address as { $what }, which is then told, and signs, for both. Give each its own.
problem-affiliate-is-nothing = Nothing says what it is to you, such as a member or a licensee.
problem-chapter-untitled = It needs a title.
problem-chapter-unknown-owner = The committee that looks after it is gone.
problem-chapter-unowned = No committee looks after it, so whoever acts between meetings does.
problem-chapter-unknown-content = Something in it is gone.
problem-section-empty = The section “{ $what }” is empty.
problem-section-unknown-policy = The section “{ $what }” is a policy that is gone.
problem-section-also-without-words = The section “{ $what }” has more than one policy and no words of its own. Only a section with words can have more, each read from them.
problem-passage-not-in-words = “{ $what }” is about words that are not here any more. Put the words back, or take it out.
problem-passage-unknown-policy = “{ $what }” goes with a policy that is not here.
problem-passage-without-rule = “{ $what }” has a page of its own, and no policy says how it is read.
problem-passage-named-twice = Two pieces of the same words are both kept as “{ $what }”.
problem-inconsistency-twice = “{ $what }” is noted twice as an inconsistency.
problem-inconsistency-unknown-policy = The inconsistency “{ $what }” is about a policy that is gone. If taking it out resolved it, mark it resolved.
problem-policies-disagree = In “{ $what }”, it has { $says } decide, and “{ $other }” has { $otherSays }. Both are your own: change one, or note it as an inconsistency to resolve later.

# On the page of a draft that an app wrote for its author.
written-in = Written in { $app ->
    [members] Members
    [id] Accounts
   *[other] { $name }
}, where its author let it write drafts.

## One program

program-answers = Change Your Answers
program-runs-by = What it runs by
program-about = Its name, and who runs it
program-about-note = What it is called, what it is, and the committee behind it.
program-more = Add to it
program-more-note = Something else that is done for it, step by step.
program-end = End it
program-end-note = When it is over for good.
program-end-about = Its policies and procedures go with it. What it was stays in your past versions.
# { $title } is what the program is called.
program-end-button = End { $title }
program-title = What is it called?
program-what = What is it?
program-keeper = Which committee runs it?
program-keeper-note = It approves every change to it. Handing it to another committee takes both, and whoever leads.
program-no-committee = None of them

## Leaving it to another committee

# Over who left it to whom.
referred-title = Left to another committee
# { $from } and { $to } are committees, by name; { $name } is who wrote it down.
referred = The { $from } referred this to the { $to }, on { DATETIME($date, dateStyle: "medium") } ({ $name }).
referred-decides = They write it, and theirs is the approval it takes.
# { $from } is the committee that referred it.
referred-comes-back = They write it, and it comes back to the { $from } to approve.
refer-take-back = Take It Back
refer = Refer it to another committee
refer-note = They write it for you, as a programs committee does for the others.
refer-about = They can write in this draft from then on. What comes of it is still your committee's to approve, and you can take it back until it is adopted.
refer-about-decides = They can write in this draft from then on, and approve it in your committee's place. You can take it back until it is adopted.
refer-from = Which committee refers it?
refer-to = To which one?
refer-button = Refer It
# After who has approved: { $committee } is the committee, or committees, by name.
need-instead-of = In place of the { $committee }, which referred it.

# What a button on a draft came to, in a word for each, wherever whoever pressed it is looking.
done-check = The checks were run
done-review = It was sent for review
done-reopen = It is out of review
done-close = The draft was given up
done-catch-up = It has caught up
done-put-back = What was decided is back in the draft
done-approve = You approved it
done-changes = You asked for changes
done-comment = Your comment is there for everybody who works on it
done-vote = The vote is written down
done-agreed = The day is written down
done-counts = It is written down which of the two counts
done-within = It is written down that the notice still counts
done-told = It is written down that everyone was told another way
done-also = These go to the repository as well
# The same, where it was not done. Under each is why, and what somebody typed stays where it was.
not-done-check = The checks were not run
not-done-review = It was not sent for review
not-done-reopen = It was not taken out of review
not-done-close = The draft was not given up
not-done-adopt = It was not adopted
not-done-catch-up = It has not caught up
not-done-put-back = Nothing was put back
not-done-approve = Your approval was not counted
not-done-changes = You have not asked for changes
not-done-comment = Your comment was not posted
not-done-vote = The vote was not written down
not-done-agreed = The day was not written down
not-done-counts = Neither vote was chosen
not-done-within = It was not written down that the notice still counts
not-done-told = It was not written down that everyone was told
not-done-also = None of these were sent along
# Instead of that, where somebody else has done the very same: nothing is amiss.
already-close = The draft was given up already
already-adopt = It was adopted already
# Under that: what became of the draft while somebody had an older page of it open.
since-changed = Somebody sent it again after you opened this page, with something changed.
since-open = Somebody took it out of review after you opened this page.
since-review = Somebody sent it for review after you opened this page.
since-approved = Everyone it takes has agreed to it since you opened this page, and it is on its way.
since-adopted = It was adopted after you opened this page.
since-closed = Somebody gave it up after you opened this page.
# After the first, where somebody approved it, or wrote down a vote on it, for what they had in front of them.
since-read-it = Read what changed first, since that is what this is about.
see-since = See What Changed
# Before what somebody typed into a form that is gone from the page by now.
what-you-wrote = This is what you wrote:
vote-you-wrote = You wrote down the meeting on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }: { $inFavor } for, { $against } against and { $abstained } abstained.
# The two buttons under two votes of one day.
counts-told = The One That Was Told Counts
counts-by-hand = The One Written Down by Hand Counts
# Of what changed in a draft since somebody opened a page of it.
as-you-saw-it = As you saw it
changed-since-you-saw = What changed since you opened it
# On the page of a draft's settings, once there is nothing left to do there: before a button to the draft.
settings-none = There is nothing left to do here with this draft.
settings-to-draft = Go to the Draft
