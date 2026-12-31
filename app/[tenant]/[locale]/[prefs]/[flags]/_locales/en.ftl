# Everything Procedures says outside its drafts: the documents in force, who is
# on what, and the pages around them. What an organization writes is its own.
#
# What a policy says is not here: `lib/handbook/english.ts` writes its
# sentences, since the same ones are in the Rego and what members vote on.

procedures = Procedures
procedures-description = Your organization's bylaws, and how it does things.

## Said in more than one place

status-error = Error
status-information = Information
status-warning = Warning
status-success = Done
sign-out = Sign Out
remove = Remove
print = Print
not-in-force-yet = Nothing is in force yet
yes = Yes
no = No
optional = (optional)
# Someone who has not shared a name with this service.
unnamed = Someone with no name here

## The bar over every page, and the sidebar

skip-to-content = Skip to main content
# The button that opens the sidebar on a narrow screen, and the one that closes it.
menu = Menu
close = Close
# The button in the bar that says who is signed in, and signs them out.
account-menu = Account
# What the logo links to, for someone who hears the page.
# Variables:
#   $name (String) - What the site calls itself, and this service.
site-home = { $name } home
# The bar at the foot of the window that says something was done, for someone who hears the page.
notifications = Notifications
# In the account menu, first: the front page of the members service, which leads into every app.
home = Home
# In the account menu: the list of services, which the id service keeps.
your-services = Your services
your-account = Your account
language = Language
theme = Theme
theme-system = System
theme-light = Light
theme-dark = Dark

nav-in-force = In force
nav-changing = Changing it
nav-more = More
# In the sidebar, under the name of an organization that this one follows: what it has changed, and nobody here has looked over yet.
nav-parent-changes = What changed
nav-overview = Overview
nav-policies-and-procedures = Policies and procedures
nav-programs = Programs
nav-bylaws = Bylaws
nav-drafts = Drafts
nav-structure = Positions and groups
# The other services the group uses, which go by these documents.
nav-apps = Apps
nav-updates = Updates
updates-count = { $count ->
    [one] { $count } update to look over
   *[other] { $count } updates to look over
}
updates-title = Improvements to the questions and examples you used
updates-lede = The questions and the examples your documents were written from are improved now and then. Here is what each would write now, beside what you have. Keep yours, or look them over in a draft: only a draft your group agrees to changes what is in force.
updates-start = Look Them Over in a Draft
updates-draft-title = Improvements to the questions and examples we used
updates-underway = They are being looked over in the draft “{ $title }”.
updates-underway-see = See the Draft
updates-reading-note = An officer, or anyone on a committee or in another group, can look these over.
updates-none = Nothing your documents were written from has been improved since.
# Above policies that leave something to somebody who is no position and no committee, or not any more.
nobody-title = Who does this is nobody here
nobody-about = A position or a committee took another name, or there never was one. Until each of these names one there is, only an officer can do it in the apps.
# { $what } is whoever the policy names: “the clerk”.
nobody-one = It says “{ $what }”.
# Above the policy that says what color name tags are, where somebody who has one is no position and no committee, or not any more.
tags-title = Somebody with a name tag color is nobody here
tags-about = A position or a committee took another name, or there never was one. Until each of these names is one there is, whoever it means goes without the color.
# { $what } is whoever the policy names: “the clerk”.
tags-one = It is { $color ->
    [orange] orange
    [purple] purple
    [red] red
    [yellow] yellow
    [blue] blue
   *[green] green
  } for “{ $what }”.
# Above the same policy, where its words were changed by hand, and say another color than the apps go by.
tags-otherwise-title = The words say another name tag color than the apps go by
tags-otherwise-about = Somebody changed the words by hand, and the apps go by the answers. Change the answers instead, in a draft.
# Why, there and on the policy's own page. { $said } is the color in the words, { $color } the one the apps go by, and { $what } whose it is: “the treasurer”.
color-otherwise = The words say { $said ->
    [orange] orange
    [purple] purple
    [red] red
    [yellow] yellow
    [blue] blue
    [green] green
   *[white] white
  } for { $what }, and the apps go by { $color ->
    [orange] orange
    [purple] purple
    [red] red
    [yellow] yellow
    [blue] blue
    [green] green
   *[white] white
  }.
# The same, for whoever has none of the colors.
color-otherwise-rest = The words say { $said ->
    [orange] orange
    [purple] purple
    [red] red
    [yellow] yellow
    [blue] blue
    [green] green
   *[white] white
  } for everybody else, and the apps go by { $color ->
    [orange] orange
    [purple] purple
    [red] red
    [yellow] yellow
    [blue] blue
    [green] green
   *[white] white
  }.
# The same, for a color that nobody has as the apps read it.
color-otherwise-nobody = The words say { $said ->
    [orange] orange
    [purple] purple
    [red] red
    [yellow] yellow
    [blue] blue
    [green] green
   *[white] white
  }, and as the apps have it that is nobody’s color.
alike-title = Two positions with one title
alike-about = In the apps, a role of that name counts for both. Give one of them another title in a draft.
# Above policies that do not go by how the dues are paid, as another policy has it.
dues-title = Your documents do not agree on the dues
dues-about = One policy says how they can be paid, and these do not go by it yet.
# After it, where any of them can be changed on the site.
dues-in-draft = You can change them in a draft.
# { $what } is the policy that says how they are paid.
dues-otherwise = It says when they are paid, and “{ $what }” says it another way. Say it there alone.
dues-collected-otherwise = It goes by other ways or months to pay than “{ $what }” has now.
# After it: the way out where the questions wrote the rule, or where it is in the group's own words.
dues-collected-again = Answer “Collecting the dues” again, and it goes by those.
dues-collected-own = Change one of the two in a draft, so that both say the same.
dues-to-vote = It asks for all of this year’s dues, so whoever pays in parts could not vote until the last one is paid.
# { $what } is what belongs to a federation: “a garden”.
dues-to-vote-sent = It asks for all of this year’s dues, so nobody sent by { $what } that pays in parts could vote until the last one is paid.
dues-to-stand = It asks for all of this year’s dues, so whoever pays in parts is not in good standing until the last one is paid.
dues-to-stand-sent = It asks for all of this year’s dues, so nobody sent by { $what } that pays in parts is in good standing until the last one is paid.
# After any of the four: the way out where the questions wrote the rule, or where it is the group’s own.
dues-again = Answer “Good standing and voting” again, and it goes by what is due so far.
dues-own = On its page in a draft, “Count What Is Due So Far” has it go by that instead, with your own words for you to look over.
# In place of any of those, where the policy is changed in the repository and not here. { $file } is where it is there: “bylaws/members/good-standing/good-standing.rego”. dues-paid and dues-up-to-date are as the files have them.
dues-otherwise-there = This one is kept in the repository, and changed there: in “{ $file }”, leave out when they are paid.
dues-collected-there = This one is kept in the repository, and changed there: in “{ $file }”, name the ways and months that “{ $what }” has.
dues-whole-there = This one is kept in the repository, and changed there: in “{ $file }”, have it ask for “dues-up-to-date”, what is due so far, everywhere in place of “dues-paid”, and see that its texts say so.
# After any of those three: { $tests } is “good-standing_test.rego”.
dues-there-tests = Do the same in its tests, in “{ $tests }” beside it.
dues-there-words = The words in the “page.md” beside it are as your group adopted them. If those say it another way, change them once your group has agreed to that.
inconsistencies-title = Inconsistencies to resolve
inconsistencies-lede = Places where your documents disagree with themselves, or say too little to be applied the same way twice. Until one is resolved, your policies keep to the reading noted under it. To resolve one, change the words in a draft so that they agree: only a draft your group agrees to changes what is in force.
inconsistencies-none = Nothing to resolve. Nobody has noted anywhere your documents disagree with themselves.
inconsistencies-reading-note = An officer, or anyone on a committee or in another group, can resolve these in a draft.
inconsistencies-count = { $count ->
    [one] One inconsistency to resolve
   *[other] { $count } inconsistencies to resolve
}
inconsistencies-about = Your documents disagree with themselves here. Your policies keep to one reading for now, and your group can settle which is right when it is ready.
inconsistencies-see-all = See What Each One Says
inconsistency-in-draft = Being resolved in “{ $title }”
inconsistency-see-draft = See the Draft
inconsistency-start = Resolve It in a Draft
inconsistency-meanwhile = Until it is resolved
inconsistency-policies = { $count ->
    [one] The policy it is about
   *[other] The policies it is about
}
inconsistencies-find-start = Look for Them With an AI Agent
inconsistencies-draft-title = Where our documents disagree
inconsistencies-row = Inconsistencies to resolve
inconsistencies-row-none = None noted. An AI agent can look for them.
disagreement-title = { $policy } and { $other }
disagreement-says = In “{ $example }”, { $policy } has { $says } decide, and { $other } has { $otherSays }.
disagreement-other = The other:
# A regular meeting on the same day as another that some of the same people go to.
clashes-about = Somebody who has to be at both would have to choose. Pick another day, or ask for the other to move.
clash-ours = Yours is on { $when }.
# Variables:
#   $name (String) - An organization this one is a part of.
#   $who (String) - Whose meeting it is there: members, or its board.
#   $when (String) - "the first Tuesday of every month, from 6:30 p.m. to 7:30 p.m", as the end of a sentence: the point after it is both of theirs.
clash-theirs = { $who ->
    [board] At { $name }, the board meets on { $when }.
   *[members] At { $name }, the members meet on { $when }.
}
clash-own = “{ $title }” says it is on { $when }.
# To the questions that the year was written from.
unmet-answers = Change Your Answers
# Over a policy’s year: what comes round in each month, and before whose meeting.
year-by-month = The year, month by month
year-by-month-lede = Whoever keeps the agenda of a meeting is offered what is for that meeting when its month comes.
# Over the year, where something in it goes against another policy, or against when somebody meets. The months it is in come after, each a link to where it is said.
# Arguments:
#   $count (Number) - Of what does not go together.
year-disagreements = { $count ->
    [one] One thing here doesn’t go with the rest of your documents.
   *[other] { $count } things here don’t go with the rest of your documents.
}
year-disagreements-in = Look at
# In place of a month, over what comes round in every one of them; and over what no month is set for.
year-every-month = All year
year-no-month = No month is set
# Under each thing. { $who } is whose meeting: “the members”, “the Repairs Committee”.
year-brings = { $as ->
    [motion] Voted on by { $who }.
    [report] A report to { $who }.
    [election] An election, held by { $who }.
    [nominations] Nominations, taken by { $who }.
   *[discussion] Discussed by { $who }.
}
# Work that a meeting sends to a committee: { $to } is the one it is for, and { $month } the month of that meeting, the last before the work is done.
year-task = Work for { $to }, sent there by { $who }.
year-task-in = Work for { $to }, sent there by { $who } in { $month }.
year-task-open = Work for a committee, chosen by { $who }.
year-task-open-in = Work for a committee, chosen by { $who } in { $month }.
year-task-standing = Work that { $to } has already, so no meeting sends it there.
# { $from } is “the Treasurer”, or “the Events Committee”.
year-from = Brought by { $from }.
year-no-meeting = At no meeting.
# Of what another body has only because { $who } don't meet then: "the members".
year-told = This is because { $who } don’t meet then. They are told of it at their next meeting.
# Under "All year", of something that is in some of its months alone.
year-only-in = Only in { $months }.
# How something stands that a meeting decided. { $date } is the day of that meeting, and { $on } the day of the one that put its minutes right.
stands-decided = Decided on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }.
stands-unapproved = The minutes that have it are not approved yet.
stands-approved = The minutes that have it were approved on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }.
stands-corrected = Corrected with the minutes of { DATETIME($date, dateStyle: "long", timeZone: "UTC") }, approved on { DATETIME($on, dateStyle: "long", timeZone: "UTC") }.
stands-correcting = Corrected on { DATETIME($on, dateStyle: "long", timeZone: "UTC") }, with the minutes of { DATETIME($date, dateStyle: "long", timeZone: "UTC") }. Those are not approved yet.
# Before a link to the version that has it as it was put right to.
stands-since = The minutes put it right in
stands-since-version = version { $number }
stands-minutes = Read the Minutes
# Where the minutes were put right with another day for it to take effect, and it was in force before that: { $on } is the day of the meeting that did.
stands-day = The minutes were put right on { DATETIME($on, dateStyle: "long", timeZone: "UTC") }: it was to take effect on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }.
stands-at-once = The minutes were put right on { DATETIME($on, dateStyle: "long", timeZone: "UTC") }: it was to take effect as soon as it was adopted.
# Of a version that isn't what a meeting decided. { $date } is the day of that meeting.
stands-otherwise = A meeting decided something else on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }. This was adopted instead, by whoever can change it by themselves.
# To where what was decided is beside what was adopted.
stands-both = See Both
# Over some of those, where what was in force stayed as it was.
otherwise-kept = Somebody chose to keep some of what was in force over what was decided.
# Under either, where the two are one text with what differs marked.
otherwise-marks = What was decided is crossed out, and what was adopted instead is underlined.
# Over either, where the day it takes effect is another than was decided: first what was decided, and then what the draft says, or that it was adopted sooner.
otherwise-day = What was decided takes effect on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }.
otherwise-at-once = What was decided takes effect as soon as it is adopted.
otherwise-day-says = This draft takes effect on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }.
otherwise-at-once-says = This draft takes effect as soon as it is adopted.
otherwise-day-early = It was adopted before that.
# What each side of that is called.
as-decided = As decided
as-adopted = As adopted
# Keeping a policy up to date: when it changed, and when somebody last read it and said that it is right.
upkeep-title = Keeping it up to date
upkeep-changed = It was last changed on { DATETIME($date, dateStyle: "long") }, in version { $number }: “{ $title }”.
upkeep-looked = { $name } looked it over on { DATETIME($date, dateStyle: "long") }, and said that it is right as it is.
upkeep-due = { $months ->
    [12] Nobody has looked at it for over a year. Is it still what people do?
   *[other] Nobody has looked at it for over { $months } months. Is it still what people do?
  }
upkeep-change = Suggest a Change
# { $title } is a draft's, which changes the policy or the procedure this is on the page of.
upkeep-underway = A draft is changing this: { $title }
upkeep-change-another = Suggest Another Change
upkeep-right = Mark as Still Right
upkeep-draft-title = Changing “{ $title }”
upkeep-versions = The { $count } versions that changed it
upkeep-list-title = Worth looking over
upkeep-list-about = Nobody has looked at these for a while. Read each one, and ask somebody who goes by it: is it still what people do?
upkeep-since = Last changed, or looked over, on { DATETIME($date, dateStyle: "long") }.
upkeep-more = { $count } more
suggestions-title = Easier to keep up to date
suggestions-about = These parts of your bylaws are about running things day to day, or hold a sum of money that will want changing. In your policies and procedures they could be changed without notice and a vote at a meeting each time. Moving one keeps its words exactly as they are, and is agreed to once, in a draft.
suggestions-none = Nothing to suggest.
suggestions-see-all = See All { $count }
suggestions-all-aside = Keep Them All in the Bylaws
suggestion-title = Section { $number }: { $title }
suggestion-rules = { $count ->
    [one] One rule
   *[other] { $count } rules
}
suggestion-amount = It holds a sum of money, which will want changing.
suggestion-move = Move It to the P&P
suggestion-aside = Keep It in the Bylaws
suggestion-draft-title = Moving “{ $title }” to the P&P
disagreements-title = Found by comparing your policies
# Over what was found by holding the policies against one another, and the days of meetings.
disagreements-note = These don’t go together. Nothing is stopped by it. Change one side in a draft, or note it there, to resolve later.
# Over what the checks held the policies against, and what they could not.
compared-title = What the checks compared
# Where the checks could not be run.
compared-failed-title = Your policies could not be compared.
compared-failed = Something went wrong here, so nobody knows whether they go together. Try again in a while.
# Arguments:
#   $count (Number) - Of what could not be compared.
uncompared-title = { $count ->
    [one] One thing could not be compared
   *[other] { $count } things could not be compared
}
uncompared-note = Nobody knows whether these go together, so look at them yourselves.
update-untouched = Nobody here has changed it since it was written.
update-edited = Your group has changed it since it was written. Using the new one undoes that change.
update-maybe-edited = It may have been changed here since it was written. Using the new one undoes any such change.
update-added = It is written now as well, and your documents do not have it yet.
update-now = Now
update-new = New
update-take = Use the New One
update-keep = Keep Ours
update-add = Add It
update-leave-out = Leave It Out
update-questions = It asks something now that it did not when your group answered it:
update-keep-usual = Keep the Usual Answers
update-answer = Answer Them
update-answer-again = Answer Its Questions Again
nav-versions = Past versions

## Signing in

# The page somebody sees who could not be signed in. Under it is one of the lines
# below that say why, and a button to try again.
not-signed-in = You're not signed in
try-again = Try Again
# The same button for somebody who was signed out.
sign-in = Sign In
# In place of any page that could not be made: most often since it cannot be
# looked up whether whoever is looking is still signed in.
trouble = Something is wrong here
trouble-lede = This site cannot show you this page just now. It is nothing you did, and you need not sign in again. Load the page again in a few minutes.
load-again = Load Again

# The page for somebody who signed in, and is not a member as far as this site
# was told.
members-only = This is for members
members-only-lede = Only members, and whoever they have advise them, can read the bylaws, the policies and the drafts here.
# Variables:
#   $who (String) - The address they signed in with, or their name.
members-only-who = You are signed in as { $who }, and this site was not told that you are a member.
# The same, where they shared neither.
members-only-somebody = You are signed in, and this site was not told that you are a member.
members-only-already = If you have just joined, or are a member already, press Check Again.
# After the same line, for somebody who followed a link to a page here.
members-only-wanted = It takes you on to the page you came for.
# For somebody who pressed Check Again and is still not known as a member.
members-only-still = That was checked just now, and this site was still not told. Ask whoever looks after the members.
# A button, to the page where somebody joins.
become-a-member = Become a Member
# A button, that signs them in again.
check-again = Check Again
# Where the site has no list of members at all.
members-only-none = Nothing here says who the members are yet, so nobody can come in. Whoever looks after this site sets that up.

# Over the same lines for somebody who is signed in all the same.
error-title = That didn't work.
error-access-denied = You cancelled signing in.
error-expired = Signing in took too long.
# They were signed out everywhere, or what they are to the organization changed, just as they signed in.
error-ended-meanwhile = You were signed out while you were signing in.
error-not-kept = Your browser didn't keep the sign-in. Allow cookies for this site, or open it in another browser.
error-sign-in-failed = Signing in did not work.
# They sent a form once their session was over.
error-signed-out = Nothing was changed, since you were signed out by then.
# They signed out, and their account is signed in to other services as well.
error-signed-out-here = You are signed out here. You may still be signed in to your account, which can't be reached right now.
error-unreachable = Your account can't be reached right now. Try again in a few minutes.
error-unanswered = Their site did not take the signature, so nothing is signed. Try again in a while.
error-unknown-key = Their site does not know the key that this one signs with now. An officer of each meets, and they confirm each other: see “Confirm Each Other in Person”.
error-signs-there = They have a site of their own, and sign there. Nobody writes it down for them here.
error-told-when = They can’t have been told before this version was saved, or on a day that is still to come.
error-unknown = Something went wrong. Try again.
# Where the browser had no answer from the site: most likely it never got there, and it can have.
error-not-sent = There was no answer, so it may not have got through. Check your connection, and try again. What you wrote is here until you load the page again.
# Where the site has been updated while the page was open, which can then send it nothing any more.
error-outdated = This site has been updated since you opened this page, so nothing can be sent from it any more. Copy what you wrote, then load the page again.

## Any form, and what went wrong with it

saved = Saved
move-up = Move Up
move-down = Move Down
failed = That was not done.
error-not-found = It is not there any more.
error-not-allowed = You cannot do that here.
error-finished = This draft is finished.
error-changed-meanwhile = Someone else changed this at the same time. What is here now is theirs: look it over, and make your change again.
error-nothing-changed = There is nothing new in it.
error-unsaved = Save a version first.
error-checks-failed = Something in it has to be put right first.
error-conflicts = Something was changed here and in what is in force. Choose which to keep first.
error-not-in-review = It is not in review.
# Somebody writes down by hand how a vote went, that the app the meeting was held in has told already.
error-as-sent = Your bylaws have a change voted on as it was sent. If its words change, its notice starts over.
error-vote-told = The app the meeting was held in has written down a later vote. If something in it is wrong, put it right there. A vote of an earlier day would decide nothing any more.
# The same, of the very day. “It is another vote” is a box in the form.
error-vote-that-day = The app the meeting was held in has written down a vote of that day. If something in it is wrong, put it right there. If there was another one after it that day, check “It is another vote”, and save it again.
# Where somebody adopts a draft that they still see as voted for. The page they have by then says which vote, under “The vote”.
error-vote-taken-back = The vote on it was taken back in the app the meeting was held in, so it can’t be adopted on that. See “The vote” for what there is now.
# Where somebody writes down by hand how a vote went, of a day whose vote was taken back.
error-another-vote = The vote of that day was taken back in the app the meeting was held in. If there was another one that day, check “It is another vote”, and save it again.
error-in-review = It is in review, and this is a part of what people are agreeing to. Take it back first.
error-needs-not-met = It does not have everything it takes yet.
error-session-ended = You have been signed out, and this is not saved yet. Sign in again in another tab, then come back and press the button again.
# A link, after that.
sign-in-elsewhere = Open another tab to sign in
error-unreadable = That is not a file of documents this can read. It is the one that Download These Documents gives, whole.
error-unfit = What your agent gave back does not fit in the draft, and nothing has been changed. Copy what to tell it, and paste what it answers.
error-held = That is another organization's to change. You can add a rule of your own beside it.
error-in-repository = That is kept in the repository, and is changed there. You can add a rule of your own beside it.
error-on-its-way = This has been agreed to, and is on its way. It cannot be changed any more.
error-incomplete = Fill in everything it asks for.
# Where somebody writes a policy with the words of a motion, and picked no chapter for it.
error-no-chapter = Choose a chapter for it first.
error-address = Nothing has been changed: one of the addresses is not one. It looks like https://maple.example/procedure.
error-numbers = Nothing has been changed: these need a number it can read.
error-number-whole = “{ $label }”: a whole number from { $min } to { $max }.
error-number-amount = “{ $label }”: a number from { $min } to { $max }.
error-number = “{ $label }”: a number, { $min } or more.
# Somebody named more people than there is room for. Each question it was, and how much it takes, comes after it.
error-too-long = Nothing has been changed: there is not that much room.
error-long = “{ $label }”: whoever you name comes to more than { $most } letters. Name fewer.
error-long-typed = “{ $label }”: what you type can be up to { $most } letters.
# Under a field that was left empty, and cannot be.
field-needed = This one is needed.

## Taking something to an AI agent, which is one that somebody uses somewhere else

copied = Copied
copy-failed = It could not be copied
copy-failed-note = Your browser would not do it, or you have been signed out. Try again.
copy-prompt = Copy the Prompt
download-prompt = Download It as a File
prompt-note = It is long, with all of your bylaws, policies and procedures in it, and whoever runs the agent gets to see them. If the agent will not take that much at once, download it and attach the file.
prompt-copied-ask = Paste it into your AI agent, and ask your question under it.
# For when what an agent wrote will not do.
agent-tell = Copy What to Tell It
agent-tell-copied = Paste it into the same conversation with your agent.

ask-agent = Ask an AI agent
ask-agent-button = Ask an AI Agent
# { $title } is a policy's.
ask-agent-about = Ask an AI agent about “{ $title }”
ask-agent-lede = Copy one prompt with everything that is in force, paste it into the AI agent you use, and ask in your own words. It changes nothing here.
ask-agent-wrong = An agent can be wrong. It tells you which section it goes by: look there before you act on it.
ask-agent-could = You could ask
ask-agent-example-member = Somebody joined last week. Can they vote at the next meeting?
ask-agent-example-spend = Who has to say yes before we spend $200?
ask-agent-example-complaint = Two members are not speaking to each other. What do we do first?

## Where a draft has got to

state-open = Being written
state-review = In review
state-approved = On its way
state-adopted = Adopted
state-closed = Given up

## The overview

overview = Overview
overview-lede = What is in force at { $organization }, and what is on its way.
overview-lede-unnamed = What is in force, and what is on its way.
overview-lede-new = Nothing is written down yet. Here is where to start.
overview-lede-writing = Nothing is in force yet. This is what your group is working on.
start-lede = Or take one thing at a time. Each asks a few questions, and writes it for you.
start-other = Start a Draft About Something Else
start-examples = Find an Example From Other Groups
checklist-see-all = See the Whole Checklist
# Over the overview, for whoever a draft is waiting for.
waiting-for-you = Waiting for you
waiting-to-review = Sent for review: it needs your approval
waiting-to-adopt = Ready: it has everything it takes
# Of one whose day has come, to an officer.
waiting-for-more = Something is still missing before you can adopt it
# Of a draft in review, on the day that was decided for it, and after that. What else there is to say of it comes after either.
takes-effect-today = It takes effect today
took-no-effect = It was to take effect on { DATETIME($date, dateStyle: "long", timeZone: "UTC") }
# { $title } is a draft's.
waiting-review = Review “{ $title }”
waiting-adopt = Look Over “{ $title }” to Adopt It
waiting-more = See What “{ $title }” Still Takes
not-written-yet = Not written yet
# Before anything is in force: the quick way to a first draft, and the way back to it.
first-title = Write your first bylaws
first-about = Answer one page of questions, and you have a first draft: the least a group needs, to read and change together. It counts for nothing until your group agrees to it.
first-start = Start Here
first-have = We Have Bylaws Already
first-underway = This is your first draft. Add to it from the list below, and send it to the others when it is ready.
first-in-review = The others are reading it. It counts once your group has agreed to it.
first-go-on = Go On With It
first-see = See Where It Is
start-reading-note = An officer, or anyone on a committee or in another group, can start the first draft.
count-procedures = { $count ->
    [one] { $count } procedure
   *[other] { $count } procedures
  }
count-policies = { $count ->
    [one] { $count } policy
   *[other] { $count } policies
  }
count-articles = { $count ->
    [one] { $count } article
   *[other] { $count } articles
  }
in-force-since = Version { $number }, in force since { DATETIME($date, dateStyle: "long") }
checklist = Checklist
checklist-lede = What a group comes to need written down. Check each off your own way: answer a few questions, take an example, write it yourself, or point to what you have.
checklist-note = What a group comes to need written down. It goes better before anybody needs the answer.
# { $title } is the draft that a new group is writing.
checklist-writing = What a group comes to need written down. Whatever you do here goes in “{ $title }”.
checklist-more = { $count } more
checklist-done = { $count } done
checklist-drafting = { $count } being drafted
checklist-bylaws = In the bylaws
checklist-procedures = As procedures
# What is on the list depends on what the group said it does.
checklist-others = { $count } more that other groups write down
checklist-others-note = Your list has what a group like yours comes to need. If one of these is for you too, open it and answer it: it goes on your list.
checklist-about-label = What does your group do, or have?
checklist-about-ask = No two groups need the same things written down. Your list has what a group like yours comes to need, and leaves out the rest.
checklist-about-save = Save
checklist-about-say = Say what your group does
checklist-about-change = Change what your group does
# The checklist is in milestones: how far along a group is, and what it comes to need then. See lib/handbook/milestones.ts.
milestone-starting = A small group
milestone-starting-about = Who you are, who has a say, and how you meet and decide.
milestone-sharing = Sharing out the work
milestone-sharing-about = Once there are enough of you to split things up: committees, and who sees to meetings, new members and money.
milestone-doing = What you are there to do
milestone-doing-about = How the things you do get done, and who can take part.
milestone-growing = As more people join
milestone-growing-about = Once people you do not know yet ask to join: what they are asked, what each gives, and how an election runs.
milestone-caring = Looking after each other
milestone-caring-about = Once not everyone knows everyone: complaints, safety, and what happens when a rule is broken.
milestone-outside = Money and people from outside
milestone-outside-about = Once you take gifts, sign contracts or pay anybody: who says yes, and what the law asks of you.
milestone-lasting = Built to last
milestone-lasting-about = So that it outlasts whoever started it: records, what comes round every year, and how it would end.
# { $name } is an organization this one is a part of.
milestone-asked = What { $name } asks
milestone-asked-about = What it asks of every group that is a part of it, beside what every group settles.
# Beside a milestone, where the group is with it.
milestone-done = Done
milestone-now = Now
milestone-later = Later
milestones-label = Milestones
# { $number } is which milestone it is, of { $count }.
milestone-of = Milestone { $number } of { $count }
milestone-things = { $count ->
        [one] One thing
       *[other] { $count } things
    }{ $settled ->
        [0] {""}
       *[other] , { $settled } settled
    }{ $drafting ->
        [0] {""}
       *[other] , { $drafting } being drafted
    }
milestone-all-settled = { $count ->
        [one] Settled
       *[other] All { $count } settled
    }
# Under how much of a milestone is checked off, where some of it is on its way or done without.
milestone-besides = { $drafting ->
        [0] {""}
       *[other] { $drafting } being drafted
    }{ $unneeded ->
        [0] {""}
       *[other] { $drafting ->
            [0] {""}
           *[other] {", "}
        }{ $unneeded } not needed
    }
milestone-all-drafted = Everything here is written, and waiting to be adopted.
milestone-all-written = Nothing is left to write here. It is checked off once the draft is adopted.
milestone-checked-off = Checked off
checked-off = { $settled } of { $total }{ $drafting ->
        [0] {""}
       *[other] , { $drafting } being drafted
    }{ $unneeded ->
        [0] {""}
       *[other] , { $unneeded } not needed
    }
# { $title } is a draft's.
check-in-draft = On its way in “{ $title }”
# { $because } is why the group does without it, in its own words.
check-because = Done without: { $because }
# Under an item of the checklist that nobody lacks, and that has no box to check off.
check-if-you-like = Only if you like
# Read out beside an item of the checklist, whose box only shows it.
check-settled = Settled:
check-started = Started:
check-drafting = Being drafted, not yet adopted:
check-unneeded = Not needed:
check-open = Not yet:
drafts-underway = Drafts underway
no-drafts = Nobody is working on a change right now.
all-drafts = All Drafts

## Reading the documents

bylaws = Bylaws
policies-and-procedures = Policies and Procedures
bylaws-of = Bylaws of { $organization }
policies-and-procedures-of = Policies and Procedures of { $organization }
bylaws-empty = No bylaws are in force yet
bylaws-empty-about = Bylaws say who belongs, who decides, and how that changes. Once a draft of them is adopted, they are here.
empty-see-checklist = See the Checklist
procedures-empty = No policies or procedures are in force yet
procedures-empty-about = They say how things are done, day to day. Once a draft with some in it is adopted, they are here.
article-number = Article { $number }
# A section of the bylaws, as they are cited: Section 2.3.
section-number = Section { $article }.{ $number }
# One item of a list in it.
section-item-number = Section { $article }.{ $number }, item { $item }
# The same, under a document's own heading: (D) GARDEN USE, item 7.
heading-item-number = { $heading }, item { $item }
chapter-number = Chapter { $number }
procedure-number = Procedure { $chapter }.{ $number }
policy-number = Policy { $chapter }.{ $number }
# Beside a title: whose it was, or still is.
# Variables:
#   $name (String) - Another organization.
from-parent = From { $name }
from-previous = Taken over from { $name }
# Over the documents of an organization that this one follows, as a garden does its land trust.
followed = What your group follows
followed-note = These apply here too, and are for the organization they come from to change.
# Variables:
#   $name (String) - The organization they come from.
applies-here = Applies here too
followed-as-of = What { $name } had adopted when this site was last updated, on { DATETIME($date, dateStyle: "long") }. It applies here too.
# The same, where they come from its own site.
followed-now = What { $name } adopted on { DATETIME($date, dateStyle: "long") }. It applies here too.
# After it: what the parent's own documents have this group down as.
# Variables:
#   $name (String) - The parent: The Manhattan Land Trust.
#   $affiliations (String) - Member Garden, Licensee.
followed-is = What your group is to { $name }: { $affiliations }.
# A badge, on what is kept in a repository that anybody can read. Pressed, it says what that means.
is-public = Public
is-public-note = Anybody can read this, whether or not they can sign in here, and see every change that was ever made to it.
is-public-change = Change it here like anything else. A draft that does is public too, as it is written, and is in force once it is adopted and the site has been updated.
# The same badge where only some people can read that repository, or nobody can say.
is-protected = Protected
is-protected-note = It is kept with the files this site is built from, and only whoever can see those can read it there.
is-protected-fixed = It is changed there, by whoever looks after them, and is in force here once the site is updated. You can write rules of your own beside it.
is-protected-change = Change it here like anything else. They can read a draft that does as well, as it is written, and it is in force once it is adopted and the site has been updated.
# A title, where something cannot be changed here: it is one of the files that
# the site is built from, and not adopted here.
in-repository = Kept in the repository
in-repository-note = It is one of the files this site is built from. It is changed there, by whoever looks after them, and is in force here once the site is updated. You can write rules of your own beside it.
# A link to those files.
in-repository-see = See where it is kept
# Agreed to here, and kept in the repository: it is in force once the site has been updated with it, by itself.
on-its-way = Agreed to, and on its way
on-its-way-note = It is in force once this site has been updated with it. That is usually a few minutes, and nobody has to do anything.
on-its-way-stopped = Agreed to, and not in force yet
on-its-way-stopped-note = Whoever keeps the site may have something to do first. It is tried again by itself.
# Folded away: what the repository answered, and a link there.
for-keepers = For whoever keeps the site
looked-after-by = Looked after by the { $committee }
# Of a chapter, such as the budget. $voters is whoever votes at its meetings: members, or directors.
adopted-by-voters = Adopted by the { $voters }, who vote on every change to it.
# { $board } is what the board is called. Not even its executive committee changes this for it.
adopted-by-board = Adopted by the { $board }, which makes every change to it itself.
# Of a chapter, before who looks after it.
is-program = A program.
nobody-looks-after = Looked after by the executive committee
starts-when = Starts when
# Before how often: "Done every year".
done-every = Done
ends-when = Ends when
why = Why
if-not = If not:
go-to-step = Go to step { $number }.
stops-here = It ends there.
# On a policy's page, under the words it is read from. A link to where they are comes after it.
adopted-in = As adopted, in
# Over what a policy does, under the words it is read from.
how-it-is-read = How it is read
how-it-is-read-lede = Only the words above are binding. What follows is how they are read here, and used.
also-read = Also read from these words
used-in = Used in
not-used = No procedure uses it yet.

# Over the list of a document's articles or chapters, beside it or pinned over it; and the link up to that list, without JavaScript.
contents = Contents
# A table of what "a third of the members" comes to, for groups of a few sizes.
in-numbers = What that comes to in groups of different sizes
# Under a policy that says who may do something: whom the apps let do it, as they read its words. { $who } is a list: “the Secretary, everybody on the Events Committee, and any officer”.
in-the-apps = In the apps: { $who }.
# The same, where it has more than one answer. { $answer } is one of them, in its own words: “nobody but them”.
in-the-apps-answer = In the apps, for “{ $answer }”: { $who }.
# The same, for what is locked once it is checked, as an address is.
in-the-apps-locks = In the apps, it is locked by { $who }.
in-the-apps-position = the { $title }
in-the-apps-body = everybody on the { $name }
in-the-apps-officer = any officer
# { $one } is what one of the members is called here: “resident”.
in-the-apps-everybody = every { $one }
in-the-apps-in-full = every { $one } whose trial is over
in-the-apps-theirs = nobody but whoever it is about
in-the-apps-nobody = nobody
# Of who books the place when a committee meets: whoever heads the one that does.
in-the-apps-its-head = the head of the committee that meets
# Under the policy that says what color name tags are: whose each one is, as the apps read its words.
in-the-apps-tags = On a name tag, by what somebody is here:
# { $who } is a list: “the Treasurer and everybody on the Finance Committee”.
in-the-apps-tag = { $color ->
    [orange] Orange
    [purple] Purple
    [red] Red
    [yellow] Yellow
    [blue] Blue
    [green] Green
   *[white] White
  }: { $who }
in-the-apps-tag-rest = everybody else
# { $what } is whoever the policy names, and nobody here: “the clerk”.
in-the-apps-tag-nobody = nobody, since nobody here is called “{ $what }”
# The same, where the policy names somebody besides who is here: { $who } is a list of them, and { $what } whoever is not.
in-the-apps-tag-some = { $who }. Nobody here is called “{ $what }”.
# Under these, where the policy has no term for it. An order that it says in words of its own is not read.
in-the-apps-tag-first = Somebody with two of these has the color that comes first here.
out-of = Out of
how-bylaws-change = How these bylaws change
how-pnp-changes = How this document changes
bylaws-change-notice = { $days ->
    [0] A change may be voted on as soon as it is proposed.
    [one] A change is in front of everyone for { $days } day before they vote.
   *[other] A change is in front of everyone for { $days } days before they vote.
  }
bylaws-change-majority = It is adopted when more votes are for it than against.
bylaws-change-more-than = It is adopted when more than { $share } of the votes cast are for it.
bylaws-change-at-least = It is adopted when at least { $share } of the votes cast are for it.
bylaws-change-present-more-than = It is adopted when more than { $share } of those present, abstaining or not, are for it.
bylaws-change-present-at-least = It is adopted when at least { $share } of those present, abstaining or not, are for it.
bylaws-change-quorum = The vote counts when at least { $share } of those entitled to vote take part.
bylaws-change-unannounced = Without that notice, it is adopted when more than { $share } of all those entitled to vote are for it.
bylaws-change-consent = { $by } has to agree to it as well, in writing.
bylaws-change-as-sent = It is voted on word for word as it was sent out.
bylaws-change-within = At the meeting its words can still be changed, as long as that goes no further than what was sent out.
bylaws-change-abstain = Someone who abstains takes part, and is neither for nor against.
pnp-change-approvals = { $count ->
    [one] A change takes the approval of { $count } person who looks after each part it touches, and did not write it.
   *[other] A change takes the approval of { $count } people who look after each part it touches, and did not write it.
  }
pnp-referred-decide = Where a committee refers a change to another one, that one's approval is what it takes, in place of its own.
# { $voters } is what they are called: “members”.
pnp-change-voted = What the { $voters } decide at a meeting takes nobody else’s approval.
# { $board } is what theirs is called: “board of directors”.
pnp-change-voted-board = What the { $voters } decide at a meeting takes nobody else’s approval, but for a chapter that the { $board } adopts itself.
pnp-under-bylaws = Where this document and the bylaws disagree, the bylaws are followed.
pnp-affiliates-within = { $days ->
    [one] An affiliated organization looks over a change to these documents, and goes by it, within { $days } day.
   *[other] An affiliated organization looks over a change to these documents, and goes by it, within { $days } days.
  }

## One policy

examples = Examples
examples-lede = Each is run against the policy before any change to it is saved.
example-allowed = Yes
example-refused = No
because = Because: { $reasons }
try-it = Try it
try-it-lede = Say how things are, and the policy in force answers.
# For a policy that goes by others: all of their questions are asked at once.
try-it-with = Say how things are. This goes by other policies too, so it asks what they need to know, and answers for all of them.
# Over the questions of another policy that this one goes by. { $title } is its title.
to-know = To know: { $title }
# The same, for one that only helps to answer: nothing turns on it.
to-go-by = To go by, if you like: { $title }
ask-that-policy = See whose that is
# Over the other policies that one turns on.
goes-by = It goes by
spending-from-it = Spending from it
spending-from-it-lede = Whether a cost fits what is left of a line, with what has been spent from it already.
ask = See the Answer
answer-yes = Yes.
answer-no = No.
answer-is = The answer is: { $outcome }
answer-missing = It needs to know more: { $facts }.
answer-unavailable = The policy cannot be run right now. Try again later.
# Over the fingerprint of the policy that gave an answer, folded away: the page has a part for auditors besides.
answered-by-which = Which rules answered
answered-by = Answered by revision { $revision }
for-programs = For other apps
for-programs-lede = What another app is told by this policy, and the name it asks by.
known-to = Asked as
no-terms = It answers what it is asked, and settles nothing besides.
for-auditors = For auditors
for-auditors-lede = The same rule in the language a computer runs it in.
read-rego = Show the Code
hide-rego = Hide the Code
read-rego-tests = Read its tests
hide-rego-tests = Hide its tests
rego-of = Rego of { $title }
download-bundle = Download All the Rules as Code
# For a policy that another app shows people, for whoever looks after that app.
change-in = Change It in { $app ->
    [members] Members
    [id] Accounts
   *[other] { $name }
}

## Past versions

versions = Past versions
version-from-repository-title = Changed in the repository
read-current = Read What Is in Force

## What one version of the documents changes from another

change-added = New
change-changed = Changed
change-removed = Removed
deleted = Taken out
inserted = Put in
the-organization = The organization's name, and who decides in it
the-bylaws-title = The title of the bylaws
the-articles = The articles of the bylaws
the-bylaws-changes = How the bylaws change
the-chapters = The chapters of the policies and procedures
the-pnp-changes = How the policies and procedures change
the-checklist = The checklist
the-inconsistencies = Inconsistencies to resolve

## Positions and groups: what there is to be, and never who is it

structure = Positions and groups
structure-lede = The parts there are in running your organization, and the bodies each sits on.
# Variables:
#   $service (String) - What the site calls the service people sign in with.
structure-who = This says what there is, and not who has it. Another service, such as the one you sign in with, says which position is whose, by its name here.
# { $positions } is a list of the titles somebody holds, such as “Treasurer and Events Committee Head”.
you-hold = You are { $positions }.
you-are-officer = You are an officer.
you-sit-on = You are on { $committees }.
you-hold-nothing = You hold no position here.
# For somebody from outside who helps the organization: on its first page, and in place of what they hold.
you-advise = You're an advisor here: you read what members read, and write drafts. Members decide what becomes of them.
advisors = Advisors
advisors-note = They help from outside the organization. They read what members read and write drafts, and have no vote or approval in any of it. Whoever lets people join can end that at any time, where the members are listed.
# The part that answers whose something is to do.
whose-is-it = Who does what
whose-is-it-note = Pick something that has to be done, and see whose it is
whose-is-it-all = See everything, and who it is for
officers = Officers
officers-note = They are elected. They write down how votes went, and put into force what has been approved.
executive-committee = Executive committee
board-note = Its directors look after the organization between meetings, and approve changes to what no committee looks after.
# { $positions } is a list of titles.
also-on = And, as officers: { $positions }
executive-of-board-note = It acts for the board between the board's meetings.
executive-note = It acts between meetings, and approves changes to what no committee looks after.
no-positions = None yet. A draft adds them.
no-positions-add = Say which there are
committees = Committees
committees-note = A committee does a part of the group's work: the tool shed, the events, the books. Some look after a part of the policies and procedures besides, and then their approval is needed to change it.
no-committees = There are no committees in the documents yet.
kind-organization = Organization committee
# { $voter } is what somebody who votes is called: "Member", "Resident".
kind-member = { $voter } committee
kind-member-task-force = { $voter } task force
kind-board = Board committee
kind-board-task-force = Board task force
kinds-note = The bylaws create an organization committee. The { $voters } create any other by a vote.
kinds-with-board-note = The bylaws create an organization committee. The { $voters } create a { $voter } committee by a vote, and the board creates a board committee for a part of its own work.
# The chapters a committee looks after.
looks-after = Looks after, in the policies and procedures: { $chapters }
# Before a list of what a committee does.
handles = Handles
known-as-title = For whoever sets up accounts: the name each goes by
# A group whose own name another group had before it. { $role } is what the other service has to say, such as “seed-swap-2”.
known-as-role = { $name }, as “{ $role }”
chosen-elected = Elected
chosen-appointed = Appointed
chosen-volunteers = Volunteers
affiliates = Affiliated organizations
affiliates-note = They go by your documents as well. What each is to you is set out in them.
# Before the heading that says so: "Licensee, as set out in:" License Agreement.
affiliation-set-in = { $name }, as set out in:
task-forces = Task forces
task-forces-note = A task force is for a single job, and is done once it has reported on it. The { $voters } create one by a vote.
task-forces-with-board-note = A task force is for a single job, and is done once it has reported on it. The { $voters } create one by a vote, and so can the board.
no-task-forces = There are none right now.
reports-by = Reports by { DATETIME($date, dateStyle: "long") }
# In a draft, where whoever creates it votes on it.
start-task-force = Propose a Task Force
task-force-done = It Has Reported
# What the draft is called that takes it off the list. { $name } is a task force: "Fence Task Force".
task-force-done-title = { $name } has reported
ad-hoc = Working groups
ad-hoc-note = A working group looks after something for as long as it needs looking after, such as a tutorial. Anybody here can start one: it is in no document, and approves nothing.
no-ad-hoc = There are none right now.
membership = Everyone who votes
membership-note = Everyone in good standing, as Members knows them.
end-group = End This Group
new-ad-hoc = Start a working group
ad-hoc-name = Name
ad-hoc-purpose = What it is for
create-ad-hoc = Create It
who-does-what = Who does what

## Printing

print-note = Your browser prints this, or saves it as a PDF.
print-page = Print This
# The version that is being printed, among the pages over a page for paper: Past versions, and then this, which goes to it.
print-back-version = Version { $number }
print-draft = Draft, not in force
print-chapter = Print this chapter
# The title of one chapter printed by itself: "Founding agreement of Maple Street Garden".
chapter-of = { $chapter } of { $organization }
founders-sign = Signed by
founders-sign-note = Each of the people it names signs beside their own name, on the day that they adopt it.
signed-date = Date
print-as-of = Version { $number }, in force from { DATETIME($date, dateStyle: "long") }

## Finding one

find = Find a policy or a procedure
find-example = refunds, keys, who can spend
find-clear = Clear
find-none = Nothing is about that. Try another word for it.

## Whoever there is, where a form asks who does something

who-show = Show who there is
who-positions = Positions
who-committees = Committees
who-groups = Everyone together
who-others = In other steps
who-none = Nobody here is called that yet. It is written as you typed it.

## A link to what is not there

nothing-here = There is nothing here
nothing-here-note = It may have been renamed or taken out since somebody gave you the link.
no-longer-in-force = No longer in force
# $title is what the draft that took it out was called.
taken-out-in = It was taken out on { DATETIME($date, dateStyle: "long") }, in version { $number }: “{ $title }”.
what-it-said = What it said
what-changed-in = What Version { $number } Changed

## An organization that this one follows has changed its documents, and nobody here has looked that over yet

waiting-title = { $name } has changed its documents
waiting-any = Until somebody here looks that over, you go by them as they were.
waiting-by = Look over what changed by { DATETIME($date, dateStyle: "long") }. Until somebody here does, you go by them as they were.
waiting-overdue = It asked for that to be looked over by { DATETIME($date, dateStyle: "long") }. You still go by them as they were.
waiting-see = See What Changed

## Policies that bind an affiliated organization, and who has signed them

binding-in-effect = In effect
binding-authorized = Waiting for signatures
# $name is a kind of affiliate, such as a licensee.
binding-each = Each { $name }
binding-title = Who is bound
binding-who = It binds:
binding-to = To keep to:
bound-by = Who is bound by it
bound-here = What binds you to them
binding-signed = Both sides have signed it, as of { DATETIME($date, dateStyle: "long") }.
binding-waiting = Agreed to, and not in effect yet
binding-waiting-both = It takes effect once both sides have signed.
binding-waiting-for = It takes effect once { $organization } has signed too.
# The day the later of the two signed.
signing-changed = It has changed since both sides signed it
signing-changed-note = It stays in effect as it was signed on { DATETIME($date, dateStyle: "long") }, until both sides sign what changed.
signing-before = As it was signed
signing-after = As it would be
signing-before-gone = What it said when it was last signed cannot be shown just now. All of it, as it is now, is here to read.
signing-same-words = It reads the same. What changed is how an app applies it.
signing-whole = Read all of what is signed
signing-whole-now = Read all of it, with what changed
signing-title = What is signed
signing-read = Read or download what was signed
signing-print = Print it, or save a PDF to send
signing-between = Between { $us } and { $them }.
signing-to-sign = To be signed by both sides.
signing-change-to-sign = What changed since both sides last signed, to be signed by both.
signing-first = All of it, signed on { DATETIME($date, dateStyle: "long") }.
signing-later = What changed, signed on { DATETIME($date, dateStyle: "long") }.
signing-attached = Attached: all of it, with what changed
signing-attached-note = To read. What is signed is what changed, and this is what the agreement says with that. It has been signed { $number ->
    [2] twice
   *[other] { NUMBER($number) } times
  }, counting this one.
signatures = Signatures
download-pdf = Download PDF
download-data = Download Proof of the Signatures
line-signature = Signature
line-name = Name
line-as = Position
line-date = Date
signing-gone = What was signed cannot be shown just now. The signatures are here.
signed-first = All of it, on { DATETIME($date, dateStyle: "long") }
signed-later = What changed, on { DATETIME($date, dateStyle: "long") }
signings-past = Signed before
sign-all = Sign all { $count } for the group
# What there is to say of a signature that was made on a site, to whoever relies on it.
proof-first = Verified: signed on { $host }.
proof-same = Verified: signed on { $host }, by the same organization that signed on { DATETIME($date, dateStyle: "long") }.
proof-met = Verified: signed on { $host }, by an organization an officer confirmed in person on { DATETIME($date, dateStyle: "long") }.
proof-unknown = Signed on { $host }, but nothing shows that it is the same organization that signed on { DATETIME($date, dateStyle: "long") }. An officer of each should meet and confirm it.
proof-invalid = This is not what was signed. Do not rely on it.
# Two organizations making sure of each other in person.
meet-them = Confirm Each Other in Person
meet-title = Meet { $organization }
meet-lede = So that each of your sites knows the other for certain, an officer of { $organization } points their phone's camera at this code, on your screen.
meet-whose = An officer does this, with an officer of theirs beside them.
meet-code = A code for an officer of { $organization } to scan
meet-note = It opens a page on their site, which asks them to confirm that they are with you. Show it to nobody who is not an officer of { $organization }.
meet-no-camera = Their camera does not read it
meet-address = They can type this address instead:
confirm-title = Confirm { $organization }
confirm-lede = This code is from { $host }. Once you confirm it, your site takes what is signed there as signed by { $organization }.
confirm-only-if = Only if an officer of theirs is with you now
confirm-only-if-note = You scanned this from their own screen, and you know them. If the link came in a message, close this page.
confirm-button = They Are Here, and Showed Me This
confirm-not = { $host } does not have this key
confirm-not-note = Do not confirm it. Ask them to open their page again, and scan the code that is there now.
confirmed = { $organization } was confirmed on { DATETIME($date, dateStyle: "long") }
confirm-back = Now let them confirm you
confirm-back-note = Show this to the officer of { $organization }, for them to scan.
signed-for = For { $organization }
signed-on = Signed on { DATETIME($date, dateStyle: "long") }.
signed-on-paper = Signed on paper, on { DATETIME($date, dateStyle: "long") }.
unsigned = Not signed yet.
seal-of = The seal of { $organization }
sign-name = Your name, as you sign it
sign-as = What you sign as
sign-as-example = President
sign-seal = Seal
sign-seal-yes = Affix the seal of { $organization }
sign-note = Sign with your name, the seal, or both. It counts from today for { $organization }, and whoever may read the policy sees it.
sign-button = Sign for { $organization }
sign-whose = { $positions } signs for the group.
sign-nobody = { $positions } signs for the group, and nobody who has signed in here is one yet. Say who is where your members are looked after, and they sign in here.
sign-whose-officer = An officer signs for the group.
sign-nobody-officer = An officer signs for the group, and nobody who has signed in here is one yet. Say who is where your members are looked after, and they sign in here.
paper-title = Write down a paper signature
paper-note = Once you have it, and it says what this does, write down who signed it, that it has their seal, or both.
paper-name = Who signed it
paper-as = What they signed as
paper-on = The day it was signed
paper-seal = It has the seal of { $organization }
paper-button = Save This Signature
paper-file = The signed PDF
paper-add = Add the signed PDF
paper-keep = Add It
paper-copy = The PDF that was signed
paper-remove = Remove This Signature
paper-remove-ask = Remove this signature?
paper-remove-about = The record that it was signed is taken out, and the agreement waits to be signed again.
paper-remove-keep = Keep the Signature
signed-in-repository = It is kept in the group's files, so signatures are written there.
they-sign = They agree to it and sign on their own site, and the signature is sent here.
they-sign-on-paper = They have no site like this one, so they sign on paper.
# Before a link to the policy that says it.
how-it-is-sent = How it may be sent to them:
# On the site of the one who is bound.
agree-first = { $organization } has agreed to this. Your group decides whether it does too, the way it decides anything, and then somebody signs.
agree-again = It has changed since your group agreed to it. Your group decides whether it agrees to what changed, and then somebody signs that.
agree-start = Draft Your Agreement
agree-start-again = Draft Your Agreement to the Change
agreed-in = Your group has agreed to it:
agrees-to = What it agrees to
agreed-to-changed = That has changed since this was agreed to.
sign-on-paper-for = This site does not know of one of { $organization } to send a signature to. If they have one, whoever looks after this site can add its address. If they have none, sign it on paper, and they write that down.
to-sign = { $count ->
    [one] Something waits for you to agree and sign
   *[other] { $count } things wait for you to agree and sign
  }
try-about = Asked about
try-about-nobody = Nobody in particular
try-settled = Settled already for { $name }: { $settled }
# Variables:
#   $policies (String) - What each policy that was asked so is called.
try-as-signed = This has changed since { $name } last signed it. They still go by what was signed on { DATETIME($date, dateStyle: "long") }: { $policies }

## A list that is read a page at a time

# What the row of page numbers under it is called, to somebody who cannot see it.
more-pages = More pages
page-previous = Previous
page-next = Next
page-number = Page { $number }
page-of = Page { $number } of { $count }

## Programs

programs = Programs
programs-lede = What you put on for people, who runs each, and how it is done.
programs-none = None are written down yet. A program is something you put on again and again: concerts, workshops, workdays, a mentor for whoever is new.
start-program = Start a Program
# { $committee } is its name: "Events Committee".
program-run-by = Run by the { $committee }
program-run-by-nobody = Run by the executive committee
# { $often } is in the documents' own words: "every week from May to October".
program-held = Held { $often }

## Where a page is, over its title

# What the row of links to the pages over this one is called, to somebody who cannot see it.
trail = Where this page is
# The button that shows the levels left out of that row, where there are too many for one line.
trail-more = More levels

## What a rule is about, on its own page

# Each is a small label beside the rule's number: which of six subjects it is one of.
subject-running = How the group is run
subject-money = Money
subject-people = People
subject-programs = Programs and events
subject-places = Safety and places
subject-records = Records

## While a page is on its way

# Said aloud, where a page takes more than a second to come. Nobody sees it.
loading-page = Loading the page…
# Said aloud, where the answer to what somebody asked of a policy takes more than a second. Nobody sees it.
answer-coming = Working out the answer…
# Under the title of the list of drafts, there from the moment it is asked for.
drafts-lede = A draft changes nothing until it is adopted. Work on it for as long as it takes.
# The title of the list of drafts that are over, and what is under it, there from the moment it is asked for.
drafts-finished-title = Finished drafts
drafts-finished-lede = Every draft that was adopted, or given up.
# Under the title of the list of past versions, there from the moment it is asked for.
versions-lede = Every version that has been in force, and what each one changed.
# Under the title of the page of apps, there from the moment it is asked for.
apps-lede = Each app goes by your documents. Here is who looks after it, and whether it can write drafts for you.
