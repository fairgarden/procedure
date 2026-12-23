## The apps a group uses, and what each may do for somebody who looks after it

apps-lede = Each app goes by your documents. Here is who looks after it, and whether it can write drafts for you.
# `$app` is the name the service goes by: `members`, `id`, or another. The names are as each calls itself.
app-name = { $app ->
    [members] Members
    [id] Accounts
   *[other] { $name }
}
app-for = { $app ->
    [members] Where people join, and see their membership.
    [id] Where people sign in, and choose what to share.
   *[other] Another service that your group uses.
}
open-app = Open { $app ->
    [members] Members
    [id] Accounts
   *[other] { $name }
}
# Variables:
#   $who (String) - As the documents call them: “the membership committee”.
looked-after-by = Looked after by { $who }.
# Where the documents do not say.
looked-after-by-officers = Looked after by the officers. Your documents don't say who else.
say-who = Choose Who Looks After Our Apps
who-is-in = Where your documents say so

## Letting it write drafts

let-title = Let the { $app ->
    [members] Members
    [id] Accounts
   *[other] { $name }
} app write drafts for you?
let-lede = You can then change these in { $app ->
    [members] Members
    [id] Accounts
   *[other] { $name }
}, where you see them as others do:
let-what = Each change you make there becomes a draft here, in your name. Whoever has to agree to it still does, here.
let-what-not = It can't change anything else, agree to anything, or put anything in force.
let-stop = You can stop it at any time, on this page.
let-it = Let It Write Drafts
not-now = Not Now
# Variables:
#   $granted (Date) - The day they let it.
let-since = Since { DATETIME($granted, dateStyle: "long") }, it can write drafts for you of:
let-more = It can now write drafts of more than you let it. Look over the list, and let it again if you agree.
stop-it = Stop Letting It Write Drafts
go-back = Go Back to { $app ->
    [members] Members
    [id] Accounts
   *[other] { $name }
}
# Where the documents it goes by are not changed on this site at all.
nothing-to-write = There's nothing { $app ->
    [members] Members
    [id] Accounts
   *[other] { $name }
} could write a draft of here: what it goes by is kept in your site's repository, or is another organization's, and is changed there.
not-yours = Only whoever looks after it, or an officer, can let it write drafts.
