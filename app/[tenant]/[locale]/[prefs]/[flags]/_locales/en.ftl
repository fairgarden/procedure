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
version = Version { $number }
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
nav-overview = Overview
nav-policies-and-procedures = Policies and procedures
nav-bylaws = Bylaws
nav-drafts = Drafts
nav-structure = Positions and groups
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
# Keeping a policy up to date: when it changed, and when somebody last read it and said that it is right.
upkeep-title = Keeping it up to date
upkeep-changed = It was last changed on { DATETIME($date, dateStyle: "long") }, in version { $number }: “{ $title }”.
upkeep-looked = { $name } looked it over on { DATETIME($date, dateStyle: "long") }, and said that it is right as it is.
upkeep-due = { $months ->
    [12] Nobody has looked at it for over a year. Is it still what people do?
   *[other] Nobody has looked at it for over { $months } months. Is it still what people do?
  }
upkeep-change = Suggest a Change
upkeep-right = It Is Still Right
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
disagreements-note = The checks asked two of your policies the same thing, and they have somebody different decide. Change one of them in a draft, or note it as an inconsistency to resolve later.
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

welcome = How your group does things, written down
welcome-lede = Your bylaws, and how you do things. Answer a few questions, and it writes them with you. Sign in to read yours, or to start.
sign-in = Sign In

error-title = That didn't work.
error-access-denied = You cancelled signing in.
error-expired = Signing in took too long. Try again.
error-sign-in-failed = Signing in did not work. Try again.
error-unknown = Something went wrong. Try again.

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
error-in-review = It is in review, and this is a part of what people are agreeing to. Take it back first.
error-needs-not-met = It does not have everything it takes yet.
error-session-ended = You have been signed out. Sign in again: what you saved is still here.
error-unreadable = That is not a file of documents this can read. It is the one that Download These Documents gives, whole.
error-unfit = What your agent gave back does not fit in the draft, and nothing has been changed. Copy what to tell it, and paste what it answers.
error-held = That is another organization's to change. You can add a rule of your own beside it.
error-incomplete = Fill in everything it asks for.
error-numbers = Nothing has been changed: these need a number it can read.
error-number-whole = “{ $label }”: a whole number from { $min } to { $max }.
error-number-amount = “{ $label }”: a number from { $min } to { $max }.
error-number = “{ $label }”: a number, { $min } or more.
# Under a field that was left empty, and cannot be.
field-needed = This one is needed.

## Taking something to an AI agent, which is one that somebody uses somewhere else

copied = Copied
copy-failed = It could not be copied
copy-failed-note = Your browser would not do it, or you have been signed out. Try again.
copy-prompt = Copy the Prompt
download-prompt = Download It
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
state-adopted = Adopted
state-closed = Given up

## The overview

overview = Overview
overview-lede = What is in force at { $organization }, and what is on its way.
overview-lede-unnamed = What is in force, and what is on its way.
overview-lede-new = Nothing is written down yet. Here is where to start.
overview-lede-writing = Nothing is in force yet. This is what your group is working on.
start-lede = Or take one thing at a time. Each asks a few questions, and writes it for you.
start-other = Something Else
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
checklist-asked = Asked by { $name }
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
bylaws-empty = No bylaws have been adopted yet.
procedures-empty = No policies or procedures have been adopted yet.
article-number = Article { $number }
# A section of the bylaws, as they are cited: Section 2.3.
section-number = Section { $article }.{ $number }
chapter-number = Chapter { $number }
procedure-number = Procedure { $chapter }.{ $number }
policy-number = Policy { $chapter }.{ $number }
# Beside a title: whose it was, or still is.
# Variables:
#   $name (String) - Another organization.
from-parent = From { $name }
from-previous = Taken over from { $name }
looked-after-by = Looked after by the { $committee }
nobody-looks-after = Looked after by the executive committee
starts-when = Starts when
# Before how often: "Done every year".
done-every = Done
ends-when = Ends when
why = Why
if-not = If not:
go-to-step = Go to step { $number }.
stops-here = It ends there.
used-in = Used in
not-used = No procedure uses it yet.

contents = Contents
# A table of what "a third of the members" comes to, for groups of a few sizes.
in-numbers = What that comes to in groups of different sizes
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
bylaws-change-abstain = Someone who abstains takes part, and is neither for nor against.
pnp-change-approvals = { $count ->
    [one] A change takes the approval of { $count } person who looks after each part it touches, and did not write it.
   *[other] A change takes the approval of { $count } people who look after each part it touches, and did not write it.
  }
pnp-under-bylaws = Where this document and the bylaws disagree, the bylaws are followed.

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
ask = Ask the Policy
answer-yes = Yes.
answer-no = No.
answer-is = The answer is: { $outcome }
answer-missing = It needs to know more: { $facts }.
answer-unavailable = The policy cannot be run right now. Try again later.
answered-by = Answered by revision { $revision }
for-programs = For other programs
for-programs-lede = What another service is told by this policy, and the name it asks by.
known-to = Asked as
no-terms = It answers what it is asked, and settles nothing besides.
for-auditors = For auditors
for-auditors-lede = The same rule in the language a computer runs it in.
read-rego = Read the Rego
hide-rego = Hide the Rego
read-rego-tests = Read its tests
hide-rego-tests = Hide its tests
rego-of = Rego of { $title }
download-bundle = Download the Bundle

## Past versions

versions = Past versions
versions-lede = Every version that has been in force, and what each one changed.
version-first = The first version
# How many things a version changed, said one after the other: 2 new, 3 changed.
count-added = { $count } new
count-changed = { $count } changed
count-removed = { $count } removed
no-versions = Nothing has been in force yet.
version-adopted = In force from { DATETIME($date, dateStyle: "long") }, adopted by { $name }
in-force-now = In force
# Over what a version changed from the one before it.
changed-from = What changed from version { $number }
changed-nothing = Nothing that anybody reads. Only what was answered to write it.
read-whole = Read it whole
read-whole-note = The bylaws, and the policies and procedures, as they were in this version.
reading-past = This is version { $number }, which is no longer in force.
read-current = Read what is in force

## What one version of the documents changes from another

change-added = New
change-changed = Changed
change-removed = Removed
deleted = Taken out
inserted = Put in
the-organization = The organization's name and currency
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
you-hold = You hold: { $positions }
you-hold-nothing = You hold no position here.
# The part that answers whose something is to do.
whose-is-it = Whose is it?
whose-is-it-note = Pick something that has to be done, and see which role it is for.
whose-is-it-all = See everything, and who it is for
officers = Officers
officers-note = They are elected. They write down how votes went, and put into force what has been approved.
executive-committee = Executive committee
board-note = Its directors look after the organization between meetings, and approve changes to what no committee looks after.
# { $positions } is a list of titles.
also-on = And, as officers: { $positions }
executive-of-board-note = It acts for the board between the board's meetings.
# { $name } is what the board is called.
of-the-board = A committee of the { $name }, which it answers to.
executive-note = It acts between meetings, and approves changes to what no committee looks after.
no-positions = None yet. A draft adds them, under Positions and committees.
committees = Committees
committees-note = A committee does a part of the group's work: the tool shed, the events, the books. Some look after a part of the policies and procedures besides, and then their approval is needed to change it.
no-committees = There are no committees in the documents yet.
# The chapters a committee looks after.
looks-after = Looks after, in the policies and procedures: { $chapters }
# Before a list of what a committee does.
handles = Handles
known-as = Assigned as
chosen-elected = Elected
chosen-appointed = Appointed
chosen-volunteers = Volunteers
ad-hoc = Task forces and working groups
ad-hoc-note = A task force is brought together for one thing, and ends when that is done. A working group goes on looking after something, such as a tutorial. Neither approves changes, and neither is in the documents.
no-ad-hoc = There are none right now.
kind-task-force = Task force
kind-working-group = Working group
membership = Everyone who votes
membership-note = Everyone in good standing, as Members knows them.
end-group = End This Group
new-ad-hoc = Start one
ad-hoc-kind = What kind of group?
ad-hoc-name = Name
ad-hoc-purpose = What it is for
create-ad-hoc = Create It
who-does-what = Who does what

## Printing

print-note = Your browser prints this, or saves it as a PDF.
print-page = Print This
download-handbook = Download These Documents
download-handbook-note = For a local group to follow, or for whoever comes after you.
print-draft = Draft, not in force
print-as-of = Version { $number }, in force from { DATETIME($date, dateStyle: "long") }

## Finding one

find = Find a policy or a procedure
find-example = refunds, keys, who can spend
find-clear = Clear
find-none = Nothing is about that. Try another word for it.

## A link to what is not there

nothing-here = There is nothing here
nothing-here-note = It may have been renamed or taken out since somebody gave you the link.
no-longer-in-force = No longer in force
# $title is what the draft that took it out was called.
taken-out-in = It was taken out on { DATETIME($date, dateStyle: "long") }, in version { $number }: “{ $title }”.
what-it-said = What it said
what-changed-in = What Version { $number } Changed
