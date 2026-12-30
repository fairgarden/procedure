# Changing the documents: drafts, the editors, the checks, and adopting them.
#
# Nobody has to know it, but a draft is a git branch, a saved version a
# commit, the checks a CI run, and adopting a merge. These never say so.

## The list, and starting one

drafts = Drafts
new-draft = Start a draft
draft-title = What is it about?
draft-title-note = As you type, what you have about it comes up, and what others have written. Pick one to start from it.
draft-suggested = What groups often start with
# Over what the group has already that a title is about, and then what it could add.
draft-had = You have this already
draft-change-this = Change This
draft-to-add = Something new
draft-shapes = Fill in one of these
draft-more = Why, and who is working on it
draft-start-with = Start With This
draft-title-example = How we welcome new members
draft-summary = Why?
draft-summary-note = Whoever reviews it reads this first.
draft-groups = Who is working on it?
draft-groups-note = Everyone in these groups can edit it, as well as you.
create-draft = Start It
create-draft-with-agent = Start It With an AI Agent
drafts-finished = Finished
drafts-finished-all = See All { $count }
drafts-finished-none = No draft is finished yet.
no-drafts = No drafts yet.
cannot-draft = You can read drafts, and not change them. That takes a position, or being in a group.
by-author = Started by { $name }
# Who a draft is by, where it is what an update of the site left out: "Started by an update of the site".
an-update = an update of the site
updated = Changed { DATETIME($date, dateStyle: "medium") }
group-membership = Everyone who votes
group-officers = The officers
group-executive = The executive committee
# The same, inside a sentence: an approval from the executive committee.
group-membership-in-sentence = everyone who votes
group-officers-in-sentence = the officers
group-executive-in-sentence = the executive committee
# One with a name of its own, the same way: the Tool Committee.
group-in-sentence = the { $name }

## A first draft, from one page of questions

first = Your first bylaws
first-lede = A few questions, and you have something to read together. You can change every answer later, and add the rest as you need it.
first-write = Write Our First Draft
# What that draft is called, until somebody calls it something else.
first-draft-title = Our first bylaws

first-agent = Another way to start
first-agent-note = An AI agent, if you use one, can talk it through with you instead. And if your group has bylaws somewhere else, bring those in.
existing = Bring in the bylaws you have
existing-lede = Either way starts a draft, which counts for nothing until your group agrees to it.
existing-agent = With an AI agent
existing-agent-note = It reads them with you, asks about whatever could be read two ways, and makes rules of them: ones that can be tried out, and that other apps can go by. You see all of it before it is in the draft.
existing-paste = As the words they are
existing-paste-note = Paste them, and they are put into articles and sections. No rule is made of them until you make one.
existing-paste-button = Paste Them

## Working on a draft with an AI agent, which is one that somebody uses somewhere else

use-agent = Use an AI Agent

## Promoting drafts, while developing: nobody using the service ever sees this

promote = Promote Drafts (Development)
promote-lede = Puts a draft into force without anybody's approval, notice or vote. Only here, in development. The checks still have to pass.
promote-button = Promote
promote-unsaved = Has changes that are not in a saved version. They are saved first.
promoted = In force so far
promoted-version = Version { $number }: { $title }

## One draft

rows-no-committee = Say which committee.
rows-no-body = There is none any more. Say whose meeting it is for now.
roberts-rules = Robert's Rules
roberts-rules-note = An answer marked “Robert's Rules” is the one in Robert's Rules of Order, the usual book on running meetings. Any other is yours to pick.
# A button that opens the questions most groups can leave as they are.
more-choices = { $count ->
    [one] { $count } more choice, already made for you
   *[other] { $count } more choices, already made for you
  }
more-choices-note = Each has an answer already. Change any that does not fit your group.
# The same, for colors of name tags that nobody has yet, and that nobody here most likely would.
more-colors = { $count ->
    [one] { $count } more color
   *[other] { $count } more colors
  }
more-colors-note = Nobody has these unless you say so.
# Under a few to tick, whose name tags are one color: a box for whoever else has it.
whose-others = { $color ->
    [orange] Anybody else in orange
    [purple] Anybody else in purple
    [red] Anybody else in red
    [yellow] Anybody else in yellow
    [blue] Anybody else in blue
    [green] Anybody else in green
   *[other] Anybody else
  }
# Adds an empty line to a short list.
add-row = Add Another
item-build = Write It From These Answers
# { $title } is an example's.
item-example = Example: { $title }
item-other-ways = Do it another way
item-by-hand = Change it by hand
item-by-hand-note = For anything the questions do not cover.
item-back = Back to the Draft
item-theirs = { $name } has one to start from
item-copy-theirs = Start From Theirs
item-write = Write it yourself
item-write-button = Write It Myself
item-have = You have it already
item-have-label = What settles it?
item-have-button = Check It Off With This
item-skip = We Do Not Need This
item-skip-fold = Our group does without this
item-skip-note = It is marked as not needed, and you can take it up again whenever you like.
item-skip-why = Why does your group do without it?
item-skip-why-note = Optional. Whoever asked for it reads this too.
question-unit = Counted in
# Over the ways to pay the dues that can be ticked: those the group has besides, in its own words: “$5 each quarter”.
ways-besides = You also offer: { $ways }. { $count ->
    [one] That stays as it is.
   *[other] Those stay as they are.
}
# Under an empty box, where the group's documents have the answer in words that no program can read, or don't have it.
question-unread = Your documents don’t say this in a way that can be read here, so please say it.
# Beside the amount of one part of the dues: what the parts come to, and what the documents say a year is.
parts-come-to = { $parts ->
    [one] One part of { $each } is { $all }.
   *[other] { $parts } parts of { $each } are { $all }.
}
parts-come-to-of = { $parts ->
    [one] One part of { $each } is { $all }; the year is { $whole }.
   *[other] { $parts } parts of { $each } are { $all }; the year is { $whole }.
}
# The same, where nothing is said of what one part is: the year’s, divided.
parts-divided = { $parts ->
    [one] One part of { $each }; the year is { $whole }.
   *[other] { $parts } parts of { $each }; the year is { $whole }.
}
parts-divided-about = { $parts ->
    [one] One part of about { $each }; the year is { $whole }.
   *[other] { $parts } parts of about { $each }; the year is { $whole }.
}
# Beside how long before something is due a reminder goes out, where that is longer than there is: “that” is what is due, as in the question over it.
reminder-shortened = That is due in { $due } days, so the reminder goes out { $days ->
    [one] 1 day
   *[other] { $days } days
} before it.
reminder-none = { $due ->
    [one] That is due in 1 day, so nobody is reminded.
   *[other] That is due in { $due } days, so nobody is reminded.
}
left-out-status = Something of yours would be left out
left-out-title = Your rule “{ $title }” goes by more than these questions ask
left-out-note = Answered as they are, these questions write it again without what it also goes by. Change an answer that brings it back, put it back by hand afterwards, or keep yours as it is:
# The same, of a policy that decides nothing: a list of its sentences, and of the values in it.
left-out-title-says = “{ $title }” says more than these questions ask
left-out-note-says = Answered as they are, these questions write it again without this. Put it back by hand afterwards, or keep yours as it is:
# { $because } is what the group said, in its own words.
item-because = Why: { $because }
item-take-up = Take It Up After All
item-reads = What your bylaws say
item-written = Written down
# Of one beside what the bylaws say. { $chapter } is the title of the chapter it is in.
item-in-chapter = This is in your policies and procedures, under “{ $chapter }”.
item-again = Change your answers
item-again-note = It is written again from these, over what it says now.
# { $name } is the parent organization whose rule it is.
item-from = From { $name }, and binding here too.
# Beside what settles something on the checklist: it is one of the files that the site is built from.
item-in-repository = Kept in the repository, and changed there.
## When the people who meet are free, beside the question of which day they do

# Opens it. The same whatever is in it.
free-title = See when people are free
# Over the best few times there are. Touching one puts its day and time in the answers under it.
free-best = Take one of the best times
# { $free } is how many of the { $answered } people who have said when they are free could come.
free-suggestion = { DATETIME($date, weekday: "long", timeZone: "UTC") }, { $starts } to { $ends }: { $free } of { $answered } are free
free-caption = How many people are free
# The first column: the time a meeting would start at.
free-starts = Starts
# The name of a day, over a narrow column.
free-day = { DATETIME($date, weekday: "short", timeZone: "UTC") }
# Under the table. { $length } is how long the meeting is planned for: an hour.
free-note = { $answered } of { $of } have said when they are free. Each number is how many of those { $answered } are free for a meeting of { $length } that starts then. Nobody is told who.
free-scroll = Scroll for the other days
# After why there are no counts, or under them: to the page where each person says so.
free-say = Say when you are free
free-too-few = Fewer than three people have said when they are free. There is something to see here once three have.
# The count would tell when somebody is free who was not in the last one.
free-too-alike = There is nothing to see here for a few days: next to the last count, a new one would give away when somebody is free.
free-not-asked = When people are free could not be looked up just now. You can pick a day without it.
free-coming = Looking up when people are free
free-no-script = When people are free is only shown with JavaScript on. You can pick a day without it.

## The item that makes committees, once there are some

item-committees = { $count ->
    [one] { $count } committee
   *[other] { $count } committees
}
# On a list of drafts: { $committee } is the one that works on it now, by name.
referred-to = Referred to the { $committee }
item-programs = { $count ->
    [one] { $count } program
   *[other] { $count } programs
}
item-more = Add others
item-more-note = They come beside the ones you have, which stay as they are.
item-add-more = Add Others in a Draft

## A parent’s

item-own = Write one of your own as well
item-own-note = It goes in your own bylaws, beside theirs.
item-change = Change It in a Draft
item-starts-draft = Whichever way you take starts a draft, and changes nothing until it is adopted.
item-in-draft = Or put it in a draft you are working on
item-edit-bylaws = Change It in the Bylaws
item-started-note = There is a place for it, with nothing in it yet.
item-go-on = Go On Writing
item-prompts = It could say
item-put-aside = You have said your group does without this.
item-following = Next

## What it takes to change something

# Of something such as the budget. $voters is whoever votes at its meetings: members, or directors.
placed-with-voters = The { $voters } adopt this, so changing it takes their vote at a meeting.
# After that, of a budget with lines given to a committee.
placed-with-lines = A committee can lay out the lines it was given another way by itself, as long as they come to no more than they did.

## Who can read a policy once it is adopted: only the organization's own people, or anyone who comes by

read-by-anyone = Anyone can read this once it is adopted.
# After that, which page they read it on.
read-by-terms = It is part of your terms of membership.
read-by-privacy = It is part of your privacy policy.
# Of one that is on neither of those pages, where the documents are kept in a public place.
read-by-repository = Anyone can read this, because the files this site is built from are public.
# Over questions, or an example: not all of what they write has to be about that.
will-be-read-terms = Once it is adopted, anyone can read what this says about membership, in your terms of membership.
will-be-read-privacy = Once it is adopted, anyone can read what this says about people’s details, in your privacy policy.
# Each choice of who it is, and what was chosen.
readers-members = Only people in your organization
readers-terms = Anyone, in your terms of membership
readers-privacy = Anyone, in your privacy policy

## Examples to start from

add-starter = Add It to the Draft

## What is wrong, or worth a thought, in the documents. Each follows the name of what it is about.

question-new = New
# Over an item of the checklist that an organization this one is a part of asks for.
checklist-asked = Asked by { $name }
# Over regular meetings on the same day as another that some of the same people go to.
clashes-title = { $count ->
    [one] A meeting to move to another day
   *[other] { $count } meetings to move to another day
}
