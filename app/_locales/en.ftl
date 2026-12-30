# What people are sent by email about the documents. Whoever looks after deliveries can
# read it as well, so it says nothing that every member may not read here.

## To every member, before a vote

# Variables:
#   $title (String) - What the draft is called.
notice-subject = To be voted on: { $title }
# Variables:
#   $name (String) - What the organization is called.
#   $title (String) - What the draft is called.
notice-bylaws = A change to the bylaws of { $name } is to be voted on: “{ $title }”.
# Something that isn't in the bylaws, and that the members adopt all the same.
# Variables:
#   $name (String) - What the organization is called.
#   $title (String) - What the draft is called.
notice-members = Something is to be voted on at { $name }: “{ $title }”.
notice-again = You were told of it before. It has been changed since, so please read it again.
# Variables:
#   $days (Number) - How many days before a vote everyone has to be told.
notice-days = { $days ->
    [one] Everyone has at least { $days } day to read it before the vote.
   *[other] Everyone has at least { $days } days to read it before the vote.
  }
# Where the bylaws let more than a certain share of all the members do without that.
# Variables:
#   $days (Number) - How many days before a vote everyone has to be told.
notice-days-or-enough = { $days ->
    [one] Everyone has at least { $days } day to read it before the vote, unless enough of all the members are for it sooner.
   *[other] Everyone has at least { $days } days to read it before the vote, unless enough of all the members are for it sooner.
  }
notice-meeting = The vote is at a meeting.
# Over a list of what it changes, each by its name.
notice-changes = What it changes:
# The last in that list.
# Variables:
#   $count (Number) - How many more there are.
notice-more = { $count ->
    [one] and { $count } more
   *[other] and { $count } more
  }
notice-see = Read What Changes

## To whoever something waits for

# Variables:
#   $title (String) - What the draft is called.
approval-subject = Waiting for your approval: { $title }
# Variables:
#   $title (String) - What the draft is called.
approval-intro = “{ $title }” is ready to be looked over, and your approval counts.
# Variables:
#   $title (String) - What the draft is called.
approval-again = “{ $title }” has been changed since you looked it over. What you said was about the version before, so it waits for you again.
approval-how = Read what it changes, and then approve it or ask for changes.
approval-see = Look It Over

# Variables:
#   $title (String) - What the draft is called.
changes-subject = Changes asked for: { $title }
# Variables:
#   $person (String) - Who asked for them.
#   $title (String) - What the draft is called.
changes-intro = { $person } asked for changes to “{ $title }”.
changes-how = It can't be adopted as it is. Everything that was said of it is on its page.
# In place of the name of somebody who has shared none.
a-member = A member
open-draft = Open the Draft

# Variables:
#   $title (String) - What the draft is called.
ready-subject = Ready to adopt: { $title }
# Variables:
#   $title (String) - What the draft is called.
ready-intro = “{ $title }” has everything it needs. An officer can adopt it now.
ready-how = It isn't in force until one does.

# Variables:
#   $title (String) - What the agreement is called.
sign-subject = Waiting for your signature: { $title }
# There are two or more.
# Variables:
#   $count (Number) - How many agreements.
sign-subject-several = { $count ->
    [one] { $count } agreement is waiting for your signature
   *[other] { $count } agreements are waiting for your signature
  }
# Variables:
#   $name (String) - What the organization is called.
#   $count (Number) - How many agreements.
sign-intro = { $count ->
    [one] You sign for { $name }, which has decided on an agreement.
   *[other] You sign for { $name }, which has decided on { $count } agreements.
  }
# Over a list of them, each by its name.
# Variables:
#   $count (Number) - How many agreements.
sign-how = { $count ->
    [one] It binds nobody until both sides have signed it:
   *[other] They bind nobody until both sides have signed them:
  }
sign-see = Read and Sign

# Another organization, which this one follows as a garden follows its land trust, has adopted an agreement between the two.
# Variables:
#   $organization (String) - What the other organization is called.
#   $name (String) - What this one is called.
bound-subject = { $organization } asks { $name } to agree to something
# Variables:
#   $organization (String) - What the other organization is called.
#   $name (String) - What this one is called.
bound-intro = { $organization } has adopted something that binds { $name } once { $name } has agreed to it and both sides have signed.
# Over a list of what that is, each by its name.
bound-how = Read it on your site. If it suits you, start a draft there that agrees to it:
bound-see = Read It

# At the foot of every one of them.
# Variables:
#   $name (String) - What the site is called.
answer-this = You can answer this email. Somebody at { $name } reads it.
