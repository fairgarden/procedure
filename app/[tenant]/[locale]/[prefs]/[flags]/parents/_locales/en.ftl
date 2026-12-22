## What an organization that this one follows has changed, to look over and then go by

changes-title = What { $name } changed
# Variables:
#   $adopted (Date) - When it adopted what this group goes by now.
#   $latest (Date) - When it adopted the newest there is.
changes-lede = You go by its documents as they were on { DATETIME($adopted, dateStyle: "long") }. This is what is different in the ones it adopted on { DATETIME($latest, dateStyle: "long") }.
changes-none = You go by the newest documents { $name } has.
# What each side of a change is called.
as-before = As you go by them
as-now = As they are now

ours-title = Yours on the same subjects
ours-note = Read each beside what changed. Where yours would no longer fit, change it in a draft first.

take-title = Once you have looked it over
take-note = Your group goes by the new ones from then on, and so does every service here.
take = Go by These Now
take-whose = An officer, or someone on the body that leads your group, does this.
take-with-the-site = This site goes by a copy kept with its own files. Whoever keeps the site brings the new one in.
take-for-keepers = For whoever keeps the site
# Variables:
#   $parent (String) - What the file calls the organization: mlt.
#   $moment (String) - The moment to write, as a file has it: 2026-12-21T18:00:00.000Z.
take-moment = In parents.json, beside the documents, give { $parent } an "asOf" of { $moment }. If its files are here too, bring them up to date in the same change.
