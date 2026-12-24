## Every version there has been, and what one changed

version = Version { $number }
versions-lede = Every version that has been in force, and what each one changed.
version-first = The first version
# How many things a version changed, said one after the other: 2 new, 3 changed.
count-added = { $count } new
count-changed = { $count } changed
count-removed = { $count } removed
no-versions = Nothing has been in force yet.
version-adopted = In force from { DATETIME($date, dateStyle: "long") }, adopted by { $name }
# One that came with an update of the site rather than being adopted here, and the title such a version has.
version-from-repository = In force from { DATETIME($date, dateStyle: "long") }, when the site was updated
in-force-now = In force
# Each over what it is, under the title of a version: since when, by whom, and the draft it was written in.
in-force-from = In force from
in-force-from-date = { DATETIME($date, dateStyle: "long") }
adopted-by = Adopted by
written-as = Its draft
# Over what a version changed from the one before it.
changed-from = What changed from version { $number }
changed-nothing = Nothing that anybody reads. Only what was answered to write it.
read-whole = Read it whole
read-whole-note = The bylaws, and the policies and procedures, as they were in this version.
reading-past = This is version { $number }, which is no longer in force.
download-handbook = Download These Documents
download-handbook-note = For a local group to follow, or for whoever comes after you.

## Which services go by what is in force: the list under past versions

in-use = Where it is in use
in-use-lede = Each of these goes by the version in force, and is given the next one as soon as it is adopted.
# What a service is called here, by what the site calls it.
service-id = Accounts and signing in
service-members = Members
has-it = Up to date
has-version = It has version { $number }.
# It has not said yet that it has the version in force.
is-behind = Not yet
behind-version = It still has version { $number }, and is given version { $next } by itself.
behind-none = It is given version { $next } by itself.
behind-trouble = It could not be given version { $next }, and that is tried again by itself.
what-it-said = What it said
takes-none = Not from here
takes-none-note = It goes by the rules it was set up with, whatever is adopted here.

## The organizations affiliated with this one, and which version each goes by

affiliates = Affiliated organizations
affiliates-lede = Each is told what you adopt, and looks it over before it goes by it.
goes-by = Goes by version { $number }
goes-by-latest = Goes by the version in force
looking-over = Looking over what changed
looking-over-by = Looking over what changed, by { DATETIME($date, dateStyle: "long") }
looking-over-late = It had until { DATETIME($date, dateStyle: "long") } to look over what changed.
is-late = Overdue
