# Changelog

## 0.1.0-alpha.11

## 0.1.0-alpha.10

- *Writing to people* is a new item on the checklist: which services may have an email or a letter sent to somebody, what goes by certified mail, and who reads what people write back. The id service asks `accounts.fairgarden.org/policies/writing` each time something is to be sent ([#27](https://github.com/fairgarden/procedure/pull/27))
- *Who looks after our apps* asks who looks after Delivery, where email and mail go out ([#27](https://github.com/fairgarden/procedure/pull/27))
- Three more items on the checklist, whose texts could only be found in the library before: *Somebody asks to join* (who looks over them, and what they are at first), *Collecting the dues* (what each member pays for a year, which is a new question, how and when it is paid, and what somebody pays who joins during the year), and *Accounts on our site*. With them, there is an item for nearly everything that the id, members and delivery services ask of the documents ([#27](https://github.com/fairgarden/procedure/pull/27))
- What a service of somebody else's may be given has a new answer: whatever it asks for, but where people live only to our own. And something the documents have no name for can be allowed or refused as *something else* ([#27](https://github.com/fairgarden/procedure/pull/27))
- The ready-made texts have other examples, and no longer speak of clubs, except where a group says that it is one ([#27](https://github.com/fairgarden/procedure/pull/27))

## 0.1.0-alpha.9

- The documents can say who may see the list of members (every member, members whose trial is over, or the officers and whoever is named), who keeps the record of dues, and, by a new item on the checklist, who checks somebody's name or address, puts it right and locks it. The other apps go by the answers ([#25](https://github.com/fairgarden/procedure/pull/25))
- A legal name is a detail of its own, apart from the name somebody goes by. By the usual text, a service of somebody else's never has it ([#25](https://github.com/fairgarden/procedure/pull/25))
- A policy that says who may do something also says whom the apps let do it. Where it names nobody there is, or two positions have one title, that is pointed out ([#25](https://github.com/fairgarden/procedure/pull/25))
- Dues can be paid once a year, every month, or in parts over the season, in as many of these ways as a group offers. The checklist asks which, in which months, and what a part comes to, and the documents say so in a statement that other apps read ([#25](https://github.com/fairgarden/procedure/pull/25))
- By the usual text, good standing asks whether what is due so far is paid, and no longer whether the whole year is. Where a group offers parts and its rule still asks for all of the year, the overview and the draft say so, and a page changes the rule and its texts together. Nothing changes by itself ([#25](https://github.com/fairgarden/procedure/pull/25))
- The documents can say what color name tags are, for which positions and committees, and which color counts for somebody with two of those roles. It is a question on the checklist, only for a group that likes it. The account service makes the tags by it, asking `accounts.fairgarden.org/policies/name-tag`. A name that is nobody's here is pointed out, and so are words that say another color than the apps go by ([#25](https://github.com/fairgarden/procedure/pull/25))
- The page of positions and committees lists the names to give roles by, for whoever sets up accounts ([#25](https://github.com/fairgarden/procedure/pull/25))
- Somebody who signs out, changes their name or loses a role in another app of the organization no longer stays as they were here until they sign in again: the account service and Members say so, and it counts from the next page on. Whoever is signed out while typing keeps what they typed, and is told how to go on ([#25](https://github.com/fairgarden/procedure/pull/25))
- The app keeps a list of the sign-ins that are over, in a new table, and looks there on every request. Signing out ends every copy of that browser's session ([#25](https://github.com/fairgarden/procedure/pull/25))
- The account menu leads to the front page of Members ([#25](https://github.com/fairgarden/procedure/pull/25))
- Where a page can't be shown, it says so inside the site's frame, with a button to load it again. The API answers 503 ([#25](https://github.com/fairgarden/procedure/pull/25))
- Fixed: once a committee took another name, a draft of its own could wait for good for people to approve it. It now says that somebody has to be put on it by that name, and its head can be given the matching title ([#25](https://github.com/fairgarden/procedure/pull/25))
- Fixed: a rule that names somebody who is no position and no committee no longer stops the documents from compiling ([#25](https://github.com/fairgarden/procedure/pull/25))
- Fixed: titles in letters other than Latin were all taken for one ([#25](https://github.com/fairgarden/procedure/pull/25))
- Fixed: whoever had the address of a draft could read its title without being signed in ([#25](https://github.com/fairgarden/procedure/pull/25))
- Fixed: a cookie that remembers where somebody was going could be used in place of being signed in, and signing out didn't end that ([#25](https://github.com/fairgarden/procedure/pull/25))

## 0.1.0-alpha.8

- A draft's page leads with what it still takes before it can be adopted, and the one next step. Under that it has three tabs: Overview, Changes and History. Its settings are a page of their own ([#22](https://github.com/fairgarden/procedure/pull/22))
- People can comment on what a draft changes: on the words they select, or on a whole paragraph by the button beside it. Commented words are highlighted, on paper too. Pressing them opens what was said in a panel beside the page, or at the foot of the window on a phone. History shows each comment with its lines and a link to the place. A comment stays with its paragraph for as long as that reads the same ([#22](https://github.com/fairgarden/procedure/pull/22))
- Every page under another has a breadcrumb. The bylaws and the policies and procedures list their contents beside them, or in a line over them where there is no room. A link to another rule shows a card with its title and first words ([#22](https://github.com/fairgarden/procedure/pull/22))
- While the next page is on its way, something in its shape stands in for it, so nothing moves when it arrives ([#22](https://github.com/fairgarden/procedure/pull/22))
- What a draft has written so far is a tree, the saved versions are a dated list, and a rule's subject and a committee's kind are tags ([#22](https://github.com/fairgarden/procedure/pull/22))
- Pages have the same margin at both sides. Where JavaScript is off the menu opens, a document's contents are a list over it, and commenting goes through a page with a form. A draft's page prints every tab ([#22](https://github.com/fairgarden/procedure/pull/22))
- In a draft's history a settled comment is folded to who settled it, and a comment shows one paragraph on each side of what it is about, with the rest a press away ([#22](https://github.com/fairgarden/procedure/pull/22))
- "New", "Changed" and "Removed" have a color each, as do a settled comment and what a rule's examples come to ([#22](https://github.com/fairgarden/procedure/pull/22))
- A form that never got through, for a lost connection or an update to the site, leaves the page as it was and says so, with what was typed still in it. Before, the whole page gave way to an error. A refusal that is out of sight is also said in a notice ([#22](https://github.com/fairgarden/procedure/pull/22))
- Fixed: a half-written review was emptied when somebody else's review arrived ([#22](https://github.com/fairgarden/procedure/pull/22))
- Takes design 0.1.0-alpha.9: its App Layout in place of the documentation layout, and its tools for commenting on a text in place of the app's own ([#22](https://github.com/fairgarden/procedure/pull/22))
- Takes design 0.1.0-alpha.10: a notice that stays no longer covers the end of a page, and what takes focus is scrolled clear of it. Forms and dialogs widen with larger text ([#23](https://github.com/fairgarden/procedure/pull/23))

## 0.1.0-alpha.7

- A draft's page shows who started it, who is working on it and when it was sent for review under its title, with its state beside it. A past version says who adopted it, and links to the draft it was written in ([#20](https://github.com/fairgarden/procedure/pull/20))
- A recorded vote shows a bar for each choice, and how many of those entitled to vote took part ([#20](https://github.com/fairgarden/procedure/pull/20))
- A draft's saved versions are a dated list of who saved what. What people said includes when the draft was sent for review ([#20](https://github.com/fairgarden/procedure/pull/20))
- Buttons for printing, deleting, sending, taking back, comparing and AI agents have icons of their own ([#20](https://github.com/fairgarden/procedure/pull/20))
- The account menu shows your name as well as your address ([#20](https://github.com/fairgarden/procedure/pull/20))
- Takes the design system's own way of showing what is folded away where JavaScript is off, of opening a row whose field cannot be sent, and of a second line on a folded row, in place of the app's ([#20](https://github.com/fairgarden/procedure/pull/20))

## 0.1.0-alpha.6

- The checklist is in milestones: what a small group settles first, and what it comes to need as it grows. The one a group is on is open, with what is left of it, and the rest are a line each. A draft takes on one milestone at most: a first draft is the first, whole. A parent can say which milestone each thing it asks for is in ([#17](https://github.com/fairgarden/procedure/pull/17))
- A draft's page says what to do next, then what the draft has written, then what is left of its milestone. In review, what it still takes comes first, then what it changes, then the review. Adopting a draft, giving one up, taking one out of review and deleting anything ask first ([#17](https://github.com/fairgarden/procedure/pull/17))
- Buttons have icons where one helps, and those that add, move and remove a row look like buttons. Several say more plainly what they do: "Take It Out of Review", "Read It All", "Start the Procedure", "Remove This Signature" ([#17](https://github.com/fairgarden/procedure/pull/17))
- Something wholly new or wholly removed is shown as it reads, under "New" or "Removed". Before, every line of it was underlined or struck through ([#17](https://github.com/fairgarden/procedure/pull/17))
- The overview leads with a draft that waits for whoever is reading. The sidebar has what is in force, what is changing it, and the rest ([#17](https://github.com/fairgarden/procedure/pull/17))
- A page printed from a draft, a version or the documents in force has a way back. An address that nothing is at shows the same page as a link that outlived what it was to ([#17](https://github.com/fairgarden/procedure/pull/17))
- Fixed: "Propose one", under task forces, led to a page that is not there. A situation suggested for a rule could have a number below zero ([#17](https://github.com/fairgarden/procedure/pull/17))
- Each position and committee in a draft is a line that says what it is, and opens to be changed. One that was just added is open, with the cursor in it. Whether a position signs, and a committee's own secretary, are under "More about it" ([#18](https://github.com/fairgarden/procedure/pull/18))
- A rule's sentence is written on whole lines: who, then what they may do. Its topic and the other kinds of sentence are folded under it, and what a yes-or-no question is called is asked as "If yes" and "If no" ([#18](https://github.com/fairgarden/procedure/pull/18))
- The organizations affiliated with a group come first on their page, and what one can be to it is folded under them: those already there are the first thing there is to be. Writing an agreement asks with whom, and what they agree to follow ([#18](https://github.com/fairgarden/procedure/pull/18))
- Bringing in what a group has starts with bylaws on paper, then an AI agent, then another organization's file. What came from another organization is counted under its name, and stopping following one asks first ([#18](https://github.com/fairgarden/procedure/pull/18))
- What people said about a draft is a list with the day and time of each, newest first ([#18](https://github.com/fairgarden/procedure/pull/18))
- A policy or procedure that a draft is changing links to that draft. "Suggest a Change", pressed again by somebody who only looked, goes on in the draft it started ([#18](https://github.com/fairgarden/procedure/pull/18))
- Positions and groups shows what there is first, says what whoever is reading is, and links to where positions are added. "Who does what", the form for a working group and the names other services know each by are folded ([#18](https://github.com/fairgarden/procedure/pull/18))
- Somebody who signs in and is not a member yet is taken to the page they came for once they are one, and is told when a second check changed nothing ([#18](https://github.com/fairgarden/procedure/pull/18))
- Where a browser runs no JavaScript, what is folded away is shown, so a form in a fold can still be filled in and sent ([#18](https://github.com/fairgarden/procedure/pull/18))
- Fixed: asked what its members are called together, a group was shown "residents" in the empty box, as if that were what it would get. It shows "members", which is what leaving it empty means ([#18](https://github.com/fairgarden/procedure/pull/18))
- Fixed: the page of past versions was drawn a second time in the browser, with an error behind it, when a service could not be given a version ([#18](https://github.com/fairgarden/procedure/pull/18))

## 0.1.0-alpha.5

- A rule in a long section can have a page of its own: an item of a list, or a paragraph or more, with the policies read from it. The section keeps its words, whole and in their order, and is adopted, printed and signed as one. Words that say again what a rule elsewhere says link to it, and are linked from it ([#15](https://github.com/fairgarden/procedure/pull/15))
- A policy's page starts with the words that were adopted, with where they are, and how they are read comes after. A link to it is a link to what binds people ([#15](https://github.com/fairgarden/procedure/pull/15))
- The documents of each organization that this one follows are in the sidebar, under its name ([#15](https://github.com/fairgarden/procedure/pull/15))
- The id and members services decide by the documents. Templates write what they ask that a group has not said yet: who looks over somebody who asks to join, and what they are at first; and who may have an account, what a service is given from it, how long what it did is kept, and how it is closed. A template for something that got out says whether people were told in time ([#15](https://github.com/fairgarden/procedure/pull/15))
- There are three kinds of committee. The bylaws create an organization committee, with a power of its own, such as a seat for its head on the executive committee, and say how the members elect that head. The members create a member committee by a vote, in a chapter they adopt, with no change to the bylaws. A board creates a board committee, in a chapter only it adopts. The executive committee creates none, and a new committee's head has no seat unless somebody asks for one ([#15](https://github.com/fairgarden/procedure/pull/15))
- Task forces are in the documents, created by a vote of the members or the board, with a day to report by. One that has reported comes off the list without a second vote. Those started before this stay until they are ended. Working groups are still in no document ([#15](https://github.com/fairgarden/procedure/pull/15))
- The checklist has an item for a group's first committees, with some to pick from. A parent can suggest others, can put an item of its own in place of one everybody has, and can say what a template’s questions start from ([#15](https://github.com/fairgarden/procedure/pull/15))
- What a parent asks reaches every group that follows it. Before, a group that read its parent's documents from a folder or a service was not asked anything ([#15](https://github.com/fairgarden/procedure/pull/15))
- A first draft asks what kind of organization it is: directed by its members, by its board, a supporting organization or a federation. The checklist asks which kind of non-profit it is, as section 501(c) and 509(a) of the U.S. tax law sort them, and the bylaws say what that asks of it ([#15](https://github.com/fairgarden/procedure/pull/15))
- The bylaws say from when to when a regular meeting is, as well as the day: 6:30 pm to 7:30 pm unless a group says otherwise. A board that the members elect has a regular day of its own. A group that is a part of another organization starts from a day when that one's members and board do not meet, and its dashboard says when two fall on the same day ([#15](https://github.com/fairgarden/procedure/pull/15))
- A first draft asks whether the group is just starting. One that is has a founding agreement, which does what articles of incorporation do, filed or not: it names the first members, for Members to invite. It is printed by itself, with a line for each to sign, as any chapter of the P&P now can be. Whoever sets an organization up can write its documents before it has members ([#15](https://github.com/fairgarden/procedure/pull/15))
- A policy can be a form: questions that somebody answers, with which of them still need it as part of its decision. The checklist has the membership application, which Members shows to whoever wants to join ([#15](https://github.com/fairgarden/procedure/pull/15))
- An app writes drafts for whoever the documents say looks after it, and for any officer, once they let it on the new *Apps* page: Members can, of the application. The checklist asks who looks after each app. Migration `0011_app_drafts` adds the table for it. Needs `@fairgarden/policy` 0.1.0-alpha.6 ([#15](https://github.com/fairgarden/procedure/pull/15))
- An organization can have advisors: people from outside it who read what members read and write drafts, and have no vote, approval or signature. Members says who they are, and the page of positions and groups names them to every member. Migration `0012_advisors` adds what is kept of it ([#15](https://github.com/fairgarden/procedure/pull/15))
- Members can say that what somebody is has changed, and they sign in again at once: a CAEP `session-revoked` event, to `POST /api/v1alpha1/securityevents` ([#15](https://github.com/fairgarden/procedure/pull/15))
- *Programs* lists what a group puts on for people, such as live music, crafts, workdays, workshops or mentorship. Each is a chapter of the policies and procedures, with what it is, when, who may help and how one is held. The committee that runs one starts it, changes it and ends it, with nobody else's approval ([#15](https://github.com/fairgarden/procedure/pull/15))
- A committee can refer a draft to another one, as an events committee does to a programs committee, which then writes it. It comes back for approval, unless the organization leaves that to the other committee as well. Migration `0013_referrals` adds the column for it. Rolling back past it forgets what was referred ([#15](https://github.com/fairgarden/procedure/pull/15))
- Somebody given the role "Membership Committee" is on it, whatever the documents keep it under. Before, a committee's role had to be its id, and the board and the executive committee went by their names here and not in the policy that other services ask ([#15](https://github.com/fairgarden/procedure/pull/15))
- A question about who does something suggests the positions and committees there are ([#15](https://github.com/fairgarden/procedure/pull/15))
- The bylaws come before the policies and procedures in the sidebar, and a rule's page is titled by its name ([#15](https://github.com/fairgarden/procedure/pull/15))
- A list in the documents is shown as one, with the numbers or letters it was given ([#15](https://github.com/fairgarden/procedure/pull/15))
- What a draft proposes to the repository changes only the files it is about. Before, it also wrote others again with the facts of their examples in another order, and so did `export` to a folder ([#15](https://github.com/fairgarden/procedure/pull/15))
- Two drafts that each create a committee can both be adopted, with both committees on the list ([#15](https://github.com/fairgarden/procedure/pull/15))
- An agreement signed before this release stays signed. What it comes to is now counted the same whatever order its parts are kept in ([#15](https://github.com/fairgarden/procedure/pull/15))
- The page of positions and committees, and the one of what a parent asks its groups, do not write over what somebody else changed meanwhile ([#15](https://github.com/fairgarden/procedure/pull/15))

## 0.1.0-alpha.4

- Policies are checked and compiled at the same time, which takes about a third less time ([#10](https://github.com/fairgarden/procedure/pull/10))
- Documents of any size can be asked. Before, those with more than about 260 KB of words in their policies could not be opened ([#10](https://github.com/fairgarden/procedure/pull/10))
- A distribution's policy compiles to about half the size with an organization's documents in it, and what looks through all of them, as routines and budgets, answers sooner ([#11](https://github.com/fairgarden/procedure/pull/11))
- Documents an organization keeps in its repository are in force on its dashboard, beside what it adopts there: one set, checked and compiled together. The repository's cannot be changed on the dashboard, and have a badge that explains itself: *Public*, or *Protected* where the repository is not. A deployment that brings others makes the next version ([#12](https://github.com/fairgarden/procedure/pull/12))
- A parent's documents can be read where they apply: in a garden, its land trust's bylaws, policies and procedures ([#12](https://github.com/fairgarden/procedure/pull/12))
- What is adopted reaches the other services at once, without a deployment. Each is told in a signed request, fetches its own part of the policy and keeps it, and *Past versions* says which have it ([#12](https://github.com/fairgarden/procedure/pull/12))
- An organization can follow a parent whose documents are in a service of its own. It goes by them as they were at one moment, kept in its repository (`parents.json`) or on its dashboard, and sees what changed, beside its own rules on the same subjects, before it goes by anything newer. A parent can say how many days its affiliates have for that, and sees who has yet to ([#12](https://github.com/fairgarden/procedure/pull/12))
- Who is affiliated with an organization is a matter of its policy: its documents say what a group can be to it, as a member or a licensee, by the words that make it so, and which organizations are. They are adopted, printed and kept like the rest, any rule can turn on them, and only those they name are given the documents ([#12](https://github.com/fairgarden/procedure/pull/12))
- A binding policy binds an affiliate to an agreement, or to any policy, on terms of its own, and the agreement never changes for it. Adopting one authorizes it, and it is in effect once both sides have signed. After that they sign only what changed, with all of it attached ([#12](https://github.com/fairgarden/procedure/pull/12))
- Two organizations that each have a site sign on their own: the affiliate's members agree, its president signs with a name or a seal, and the signature is sent to the other. Each is also signed with the site's key, and every key by the one before it, so it can be shown years later that it is the same organization. After a leak, officers meet and scan each other's code. With an organization that has no site, it is signed on paper ([#12](https://github.com/fairgarden/procedure/pull/12))
- A policy asked about an affiliate is answered as both sides last signed it, until both have signed what has changed since ([#12](https://github.com/fairgarden/procedure/pull/12))
- The template for signing a contract asks how it may be sent to the other side: by email, by mail, by certified mail or by hand ([#12](https://github.com/fairgarden/procedure/pull/12))
- What was signed downloads as a PDF, and as a file that `pnpm handbook verify` checks without asking either site ([#12](https://github.com/fairgarden/procedure/pull/12))
- What an organization keeps in its repository can be changed on its dashboard, where the deployment has a GitHub App. A draft is a draft pull request as it is written, ready for review when it is, and merged once it is adopted; it is in force with the next deployment. Without an app, those documents are only read. Where such a draft would take something that was only adopted on the dashboard with it, nothing is sent until an officer says that it may be ([#12](https://github.com/fairgarden/procedure/pull/12))
- Only members can come in. Before, anybody with an account could read everything in force, every draft and what was signed. Somebody who is not a member is told so, and where to join ([#12](https://github.com/fairgarden/procedure/pull/12))
- An organization can be one that another appoints some or all of the directors of, or a federation whose clubs each send delegates, from its first draft on. A board has a rule of its own on how many directors there are, how long they serve and who fills an empty seat ([#12](https://github.com/fairgarden/procedure/pull/12))
- Bylaws can ask for another organization's agreement to a change, or to ending or dividing. A change then waits for it as it does for the vote, and it can be named as who gets what is left ([#12](https://github.com/fairgarden/procedure/pull/12))
- Finished drafts and past versions are shown a page at a time, and every page answers in a fraction of the time for an organization with thousands of members, or years of versions ([#12](https://github.com/fairgarden/procedure/pull/12))
- Whoever approved something approves it again when it changes. A budget the members adopted takes their vote, counted by the group's own rules on how many that is, but for how a committee lays out the lines it was given. Each policy says what changing it takes, and the budget's questions ask who adopts it ([#12](https://github.com/fairgarden/procedure/pull/12))
- While a policy is written, it says whether anyone will be able to read it: in the terms of membership, where people join, or in the privacy policy, where they have their account. That can be changed for each policy, and a draft says how many of its policies are for anyone before it is sent for review ([#12](https://github.com/fairgarden/procedure/pull/12))

## 0.1.0-alpha.3

- Several organizations' documents can be kept side by side, each a tenant of one service, and an organization can go by a domain, as `11th.garden`. Its words can link to its parent's pages, and tests hold its rules to the parent's: stricter, never looser ([#6](https://github.com/fairgarden/procedure/pull/6))
- Where a group's documents disagree with themselves, its dashboard says so, for the group to settle: noted by whoever brought them in, found by comparing its policies, or found by an AI agent with a prompt to copy. Their words are never changed ([#6](https://github.com/fairgarden/procedure/pull/6))
- Templates and standards for what community gardens write down: plots and beds, keys, work and meetings, trial memberships, discipline, closing time, activities, partners, special meetings, and more ([#6](https://github.com/fairgarden/procedure/pull/6))
- Templates bend to a group: numbers in the unit it counts in, limits for some plants of their own, steps and lists of its own, and what a template asks out of habit left out. Questions start from the rule a group already has, and say what answering them would leave out ([#6](https://github.com/fairgarden/procedure/pull/6))
- Answering a template writes over the group's own rule for the same thing, in its place and under its name, and writes again what the template keeps in the bylaws. Before, answering one again changed nothing there ([#6](https://github.com/fairgarden/procedure/pull/6))
- The dashboard suggests which parts of the bylaws would be easier to keep up to date in the policies and procedures, to move with a button or put aside ([#6](https://github.com/fairgarden/procedure/pull/6))
- The checklist shows what a draft has started and not settled, and a draft named by it is titled by what it settles ([#6](https://github.com/fairgarden/procedure/pull/6))
- A change to the bylaws can take a share of the members present, rather than of the votes cast ([#6](https://github.com/fairgarden/procedure/pull/6))
- General templates and standards for any non-profit: staff and volunteers, programs, gifts and fundraisers, contracts, homes, animals, AI tools, what comes round every year, and more ([#7](https://github.com/fairgarden/procedure/pull/7))
- A few words about what a group does choose what its checklist asks and which answers are suggested. Its voters can be the members, a board the members elect, or the board alone, by the group's own word for them ([#7](https://github.com/fairgarden/procedure/pull/7))
- Changing a rule opens its answers, and the draft says what it has changed so far. Typing what to change, when starting a draft or on the policies page, finds the rule a group already has ([#7](https://github.com/fairgarden/procedure/pull/7))
- A group can add its own requirement or case to a template's rule, kept when the questions are answered again ([#7](https://github.com/fairgarden/procedure/pull/7))
- The overview lists the policies nobody has looked at for a year, to mark as still right or to change ([#7](https://github.com/fairgarden/procedure/pull/7))
- A page for each procedure, and a link to a policy or procedure no longer in force says what it said and when it was taken out ([#7](https://github.com/fairgarden/procedure/pull/7))
- An exception that every requirement of a policy shares is said once, after them. Answering a template again keeps what the group did to its steps, and takes out the procedures it no longer writes, unless the group has worked on them ([#7](https://github.com/fairgarden/procedure/pull/7))

## 0.1.0-alpha.2

- The documents are kept as files: each heading's words in `page.md`, comments on them in `comments.md`, each policy's Rego and tests beside the words it is read from, and positions, committees and procedures beside the words that set them. `pnpm handbook export`, `write`, `check`, `print` and `build` work on the folder, and the build compiles `policies/` for the service. A document adopted as written is a chapter with parts. Policies can bind the organizations that follow these documents, answer FairGarden's standards, set routines and spend from a budget, and every committee has a head. Two Regal rules ship in `regal/` ([#4](https://github.com/fairgarden/procedure/pull/4))

## 0.1.0-alpha.1

## 0.1.0-alpha.0

- An organization's bylaws, and its policies and procedures, drafted from what people do
- Policies written as plain English and compiled to Open Policy Agent policy, with examples that are run before anything is saved
- A first draft of the bylaws from one page of questions: the least a group needs, to add to from there
- A checklist of what every group comes to need written down, from meetings and officers to grievances and spending, each settled by answering a few questions, from an example, or by hand; a parent organization can add to it
- Examples of what other groups do, written the way a group answers a few questions about them, and blank ones to fill in for anything else
- Rules changed by the numbers in them, with the situations that come out another way shown; the whole editor, the checks and saved versions are folded away
- Examples suggested from what a draft is called
- Robert's Rules of Order Newly Revised (12th edition) as the answer already picked to every question it has one for, and marked as that
- Changes to the bylaws that can be amended within the notice members had of them, and take effect on a day they name
- Rules taken over from a previous group, or followed from a parent organization
- Positions and committees, apart from who holds them, for another service to assign; with an executive committee, a board of directors or both, and committees of either the organization or the board
- Drafts that officers, an executive committee, committees, task forces, working groups and the membership work on, checked, reviewed and voted on before they are in force
- Compiled policies kept in Vercel Blob or S3, and run by an API
- Policies that name the ones they go by, asked together: one answer takes everything that any of them has to know, and says what each of them said
- What a policy settles, such as a meeting day or a number of days, as values for another program, with its words written from them
- Who has the authority to do something, answered with the role, from what the positions, the committees and the rules say
- Past versions, with what each one changed from the one before
- The bylaws and the P&P, for print
- Prompts to take to an AI agent, with everything in the documents: to ask about what is in force or about a draft, to work out a change, or to bring in bylaws on paper as policies. What it gives back is checked, shown beside the draft, and put in by hand
- Numbers typed the way people write them, such as "1,500" or "$250.50", are read as meant; one that cannot be is refused by name, never replaced or capped ([#1](https://github.com/fairgarden/procedure/pull/1))
- The API answers by what is in force now, and never by a version before it; whose each task is can be asked wherever it is listed ([#1](https://github.com/fairgarden/procedure/pull/1))
- Following a parent organization, or changing what came from one, takes approval like any other change ([#1](https://github.com/fairgarden/procedure/pull/1))
- The rule for changing the bylaws and the numbers kept with them always say the same, or the rule says where they differ and asks which to keep ([#1](https://github.com/fairgarden/procedure/pull/1))
- The first draft asks every rule it writes that Robert's Rules leaves open, with the answer most groups give ([#1](https://github.com/fairgarden/procedure/pull/1))
- What has been improved in the questions and examples a group used is counted under Updates, shown beside what it has, and used in a draft or kept ([#1](https://github.com/fairgarden/procedure/pull/1))
- The first officers are whoever the members service gives an `officers` role, as it says who holds each position after that: there is no setting for them ([#1](https://github.com/fairgarden/procedure/pull/1))
