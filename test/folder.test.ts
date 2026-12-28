import { describe, expect, it } from 'vitest'
import { readFolder, exportHandbook } from '@fairgarden/procedure/lib/export'
import { checklistOf } from '@fairgarden/procedure/lib/handbook/checklist'
import { compileHandbook } from '@fairgarden/procedure/lib/handbook/compile'
import { openBundle } from '@fairgarden/procedure/lib/handbook/evaluate'
import { canonical, filesOf } from '@fairgarden/procedure/lib/handbook/files'
import { FIRST_QUESTIONS, writeFirst } from '@fairgarden/procedure/lib/handbook/first'
import { folderOf, FolderError, handbookFromFolder, ownedIn, policyFolder, staleIn } from '@fairgarden/procedure/lib/handbook/folder'
import { commentsOf, escapeMarkdown, policyComments, policyWords, readWords, unescapeMarkdown, wrapMarkdown } from '@fairgarden/procedure/lib/handbook/markdown'
import { markdownOf } from '@fairgarden/procedure/lib/handbook/mdast'
import { bylawsMarkdown, documentMarkdown, referenceTo } from '@fairgarden/procedure/lib/handbook/pages'
import { policyTestRego, policyToRego, regoOptions } from '@fairgarden/procedure/lib/handbook/rego'
import { emptyHandbook, namespaceOf, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { answering } from './helpers/answering'
import { linkedRego } from '@fairgarden/policy/build'
import { markdownProblems } from '@fairgarden/policy/lint'

/** The documents as a folder for git: a folder for each heading, its binding words in page.md, comments in comments.md, and the Rego of each policy read from them. */

const written = (): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answering(FIRST_QUESTIONS, { name: 'Maple Street Garden', purpose: 'To look after a garden' }))
  for (const { form } of checklistOf(handbook)) form!.build(handbook, answering(form!.questions))
  return handbook
}
const USD = { currency: 'USD' }

describe('a policy as Rego, words and comments', () => {
  it('says what it is in its package METADATA, and links to its comments for its longer words', () => {
    const handbook = written()
    const policy = handbook.policies['who-may-serve']
    const rego = policyToRego(policy, regoOptions(handbook))
    expect(rego).toContain('# related_resources:\n#   - ref: "file://./page.md"')
    expect(rego).toContain('#     comments: "file://./comments.md#who-may-serve-as-an-officer"')
    // Each part of it on a line of its own where it does not fit on one, every line within the width.
    expect(rego).toContain('#       - id: "good-standing"\n#         condition:\n#           match: "all"\n#           tests: [{fact: "in-good-standing", is: true}]')
    expect(rego.split('\n').filter((line) => line.startsWith('#') && line.length > 80)).toEqual([])
    expect(markdownOf(policyWords(policy, USD))).toContain('- (a) the member is in good standing;')
    const comments = markdownOf(policyComments(policy, USD, { ownWords: true }))
    expect(comments).toMatch(/^## Who may serve as an officer\n/)
    expect(commentsOf(comments).get('who-may-serve-as-an-officer')?.get('purpose')).toBe(policy.purpose)
    // Where its words are a section's, it says how it reads them.
    expect(markdownOf(policyComments(policy, USD, { ownWords: false }))).toContain('### How it is read\n\nA member may serve as an officer only if')
  })

  it('says why an example is no by the letter of what stands in the way, where the rule letters it', () => {
    const handbook = written()
    const policy = handbook.policies['who-may-serve']
    if (policy.kind !== 'permission') throw new Error('A permission, for this test.')
    const [first] = policy.requirements
    // One requirement is not lettered, so its no is a no.
    const one = { ...policy, requirements: [first], examples: [{ id: 'out-of-standing', title: 'Not in good standing', facts: { 'in-good-standing': false }, expect: { allow: false, because: [first.id] } }] }
    const comments = markdownOf(policyComments(one, USD, { ownWords: true }))
    expect(comments).toContain('The answer is no.\n')
    expect(comments).not.toContain('because of')
    expect(policyTestRego(one, regoOptions(handbook))).toContain('# The answer should be no.\n')
    // Nothing to tell, and so nothing said before the answer.
    const always = { ...policy, facts: [], requirements: [], always: true as const, examples: [{ id: 'any', title: 'Anyone', facts: {}, expect: { allow: true } }] }
    expect(markdownOf(policyComments(always, USD, { ownWords: true }))).toContain('- **Anyone**: The answer is yes.\n')
    expect(policyTestRego(always, regoOptions(handbook))).toContain('# Example: Anyone\n# The answer should be yes.\n')
  })

  it('keeps words that look like headings, or the line under one, as words', () => {
    const words = '# Not a heading\n## Nor this\n\\# Nor this either\n---\n***\n\\---'
    expect(unescapeMarkdown(escapeMarkdown(words))).toBe(words)
    expect(escapeMarkdown(words).split('\n').every((line) => !/^(#|---$|\*\*\*$)/.test(line))).toBe(true)
    const comments = markdownOf(policyComments({ id: 'tricky', title: 'Tricky', topic: 'other', kind: 'statement', text: words, notes: 'Line one.\n\n## Notes\nMore.' }, USD, { ownWords: true }))
    expect(commentsOf(comments).get('tricky')?.get('text')).toBe(words)
    expect(commentsOf(comments).get('tricky')?.get('notes')).toBe('Line one.\n\n## Notes\nMore.')
  })

  it('makes a bare address a link, and leaves one inside a link’s own address as it is', () => {
    expect(escapeMarkdown('Write to garden@example.org (or https://example.org).')).toBe('Write to <garden@example.org> (or <https://example.org>).')
    for (const linked of ['[the treasurer](mailto:treasurer@example.org)', '[the form](https://example.org/form?to=a@b.org)']) expect(escapeMarkdown(linked)).toBe(linked)
  })

  it('keeps numbered lines that go on from an earlier list as lines, with their own numbers', () => {
    const words = '1. A warning\n2. A written warning\n\nSerious issues:\n\n3. A suspension\n4. A longer suspension\n\n6. If to the city: the director\nThe Arsenal\n1. Its own list\n2. Numbered from 1\n\n7\\. Already escaped'
    const markdown = wrapMarkdown(words)
    expect(readWords(markdown)).toBe(words)
    // Each line Markdown would take for an item of a list that starts at neither 0 nor 1 says its number as words, on a line of its own.
    expect(markdown).toContain('3\\. A suspension\\\n4\\. A longer suspension\n')
    expect(markdown).toContain('6\\. If to the city: the director\\\nThe Arsenal\n')
    expect(markdown).toContain('1. Its own list\n2. Numbered from 1\n')
    expect(markdown).toContain('7\\\\. Already escaped')
  })
})

describe('the documents as a folder', () => {
  const POLICY = 'bylaws/officers/who-may-serve'
  const RULES = `${POLICY}/who-may-serve.rego`

  /** The pages, in the order each lists the next, with their headings at the depth they are at, and only what is above their line. */
  const printed = (folder: ReadonlyMap<string, string>, file: string, depth: number): string[] => {
    const page = folder.get(file)!
    const line = page.indexOf('\n---\n')
    const words = (line >= 0 ? page.slice(0, line) : page)
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .replace(/^# /, `${'#'.repeat(depth)} `)
    const next = line >= 0 ? [...page.slice(line).matchAll(/^\d+\. \[[^\]]*\]\(\.\/([a-z0-9-]+)\/page\.md\)/gm)].map(([, id]) => `${path.posix.dirname(file)}/${id}/page.md`) : []
    return [words, ...next.flatMap((child) => printed(folder, child, depth + 1))]
  }

  it('keeps each heading a folder, and each policy beside the words it is read from, named for it', () => {
    const handbook = written()
    const files = folderOf(handbook)
    expect(policyFolder(handbook, 'who-may-serve')).toBe(POLICY)
    expect([...files.keys()]).toEqual(
      expect.arrayContaining([`${POLICY}/page.md`, `${POLICY}/comments.md`, RULES, `${POLICY}/who-may-serve_test.rego`, 'bylaws/officers/page.md', 'bylaws/page.md', 'bylaws/changes/page.md', 'bylaws/changes/changes.rego', 'executive/page.md', 'membership/page.md', 'page.md', '.manifest', 'organization.rego'])
    )
    // Nothing is kept as JSON. What the app puts together, whose each task and step is, is kept beside what says so, and is never a folder of its own.
    expect([...files.keys()].filter((file) => file.endsWith('.json'))).toEqual([])
    expect([...files.keys()].filter((file) => /who_does_(what|each-step)/.test(file))).toEqual([])
    const treasurer = files.get('bylaws/officers/the-officers/treasurer.position.rego')!
    expect(treasurer).toMatch(/^responsibilities := (\{\n\t"[a-z-]+": \{|said\.custom\.responsibilities if said := rego\.metadata\.rule\(\))/m)
    expect(treasurer).toContain('position:treasurer')
    // Each part of a record is read from the METADATA that keeps it, as opa compiles it: nothing is written twice.
    expect(treasurer).toContain('record := found if {\n\tsome entry in rego.metadata.chain()\n\tfound := entry.annotations.custom.position\n}')
    expect(treasurer).toMatch(/^title := record\.title$/m)
    expect(files.get('organization.rego')).toMatch(/^responsible_otherwise := \{"outcome": "executive", "label": "the [^"]+", "authority": "executive"\}$/m)
    expect([...files].some(([file, text]) => file.endsWith('.procedure.rego') && /^step_responsibilities := /m.test(text))).toBe(true)
    expect([...files].some(([file, text]) => file.endsWith('/changing-the-bylaws.rego') && /^responsibilities := \{\n\t"changing-the-bylaws": \{/m.test(text))).toBe(true)
    // Every comments file says first that it is not binding.
    const comments = [...files].filter(([file]) => file.endsWith('/comments.md'))
    expect(comments.length).toBeGreaterThan(10)
    // Each opens with its title, and that it is not binding.
    for (const [file, text] of comments) expect(text, file).toMatch(/^# Comments on \[[^\]]+\]\(\.\/page\.md\)\n\n> \[!NOTE\]\n> \*\*Not binding\.\*\* /)
    // The rest is Rego beside the words that set it: the officers with the bylaws' section on them, which the same item of the checklist wrote; procedures in their chapter.
    expect(files.get('bylaws/officers/the-officers/president.position.rego')).toContain('package handbook["maple-street-garden"].positions.president')
    expect([...files.keys()].filter((file) => file.endsWith('.procedure.rego')).length).toBeGreaterThan(0)
    // Its packages are under its own namespace, which the folder's manifest names beside any of the distribution's roots; never the one every organization once shared.
    expect(JSON.parse(files.get('.manifest')!)).toMatchObject({ roots: ['handbook/maple-street-garden'] })
    expect(JSON.parse(folderOf(handbook, { manifest: '{"roots":["fairgarden","handbook","org"],"metadata":{"organization":"Our garden"}}' }).get('.manifest')!)).toEqual({
      roots: ['fairgarden', 'org', 'handbook/maple-street-garden'],
      metadata: { organization: 'Our garden' },
    })
    // A namespace of its own, given, is kept with the organization, and read back.
    handbook.organization.namespace = 'maple'
    const named = folderOf(handbook)
    expect(named.get('organization.rego')).toContain('package handbook.maple.organization')
    expect(named.get('organization.rego')).toContain('#     namespace: "maple"')
    expect(named.get('organization.rego')).toContain('namespace := record.namespace')
    expect(handbookFromFolder(named).organization.namespace).toBe('maple')
  })

  it('reads back as the same documents, and says what it would write again', () => {
    const handbook = written()
    const folder = folderOf(handbook)
    const read = handbookFromFolder(folder)
    expect(canonical(filesOf(read))).toBe(canonical(filesOf(handbook)))
    expect(staleIn(folder)).toEqual([])
  })

  it('says which files no longer say what their policy does, and which rules are left over', () => {
    const handbook = written()
    const folder = new Map(folderOf(handbook))
    // Its purpose changed in its comments, and its title in its METADATA: each is read from where it is kept.
    folder.set(`${POLICY}/comments.md`, folder.get(`${POLICY}/comments.md`)!.replace('### Purpose\n\n', '### Purpose\n\nOur own reason. '))
    folder.set(RULES, folder.get(RULES)!.replace('#     title: "Who may serve as an officer"', '#     title: "Who may serve"'))
    folder.set('executive/gone/old-rule/old-rule.rego', 'package handbook.policies["old-rule"]')
    // The files that name it too: those of a policy and a procedure that go by it.
    expect(staleIn(folder)).toEqual([
      'bylaws/officers/electing-an-officer/comments.md',
      `${POLICY}/comments.md`,
      RULES,
      `${POLICY}/who-may-serve_test.rego`,
      'executive/gone/old-rule/old-rule.rego',
      'executive/officers/electing-officers/page.md',
    ])
    expect(handbookFromFolder(folder).policies['who-may-serve']).toMatchObject({ title: 'Who may serve', purpose: expect.stringMatching(/^Our own reason\. /) })
  })

  it('sits in a distribution’s policies/ beside the organization’s own rules and settings, and leaves them be', () => {
    const handbook = written()
    const folder = new Map(folderOf(handbook))
      .set('fairgarden/members/joining.rego', 'package fairgarden.members\n\nunmet["referred"] := "Ask a member to refer you." if false\n')
      .set('fairgarden/members/settings/data.json', '{"hours": 10}')
      .set('package.json', '{"name": "@example/policies"}')
      .set('Readme.md', '# How our policy is built')
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
    expect(staleIn(folder)).toEqual([])
    expect(ownedIn(folder).filter((file) => file.startsWith('fairgarden/') || ['package.json', 'Readme.md'].includes(file))).toEqual([])
  })

  it('keeps an organization’s domain as its namespace, in brackets, and compiles it', async () => {
    const handbook = written()
    handbook.organization.namespace = '11th.garden'
    const folder = folderOf(handbook)
    const [policy] = Object.keys(handbook.policies)
    const rego = [...folder].find(([file]) => file.endsWith(`/${policy}.rego`))![1]
    expect(rego).toContain(`\npackage handbook["11th.garden"].policies${policy.includes('-') ? `["${policy}"]` : `.${policy}`}\n`)
    expect(folder.get('organization.rego')).toContain('\npackage handbook["11th.garden"].organization\n')
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
    const compiled = await compileHandbook(handbook)
    expect(compiled.entrypoints.every((entrypoint) => entrypoint.startsWith('handbook/11th.garden/policies/'))).toBe(true)
    // And asked, by each policy's id.
    const evaluator = await openBundle(compiled.archive!)
    expect(evaluator.policies).toEqual(expect.arrayContaining([policy]))
    // Made from a name, it keeps the digits a name starts with.
    expect(namespaceOf({ name: '11th Street Community Garden' })).toBe('11th-street-community-garden')
  })

  it('links the words that mean a parent’s document to its page, kept beside these as files, and reads them back as words', () => {
    const handbook = written()
    handbook.origins.trust = {
      id: 'trust',
      name: 'The Land Trust',
      kind: 'parent',
      folder: '../parents/trust/org/policies',
      links: { 'license agreement': 'membership/license-agreement', 'Land Trust license agreement': 'membership/license-agreement' },
    }
    const article = handbook.bylaws.articles[0]
    article.sections[0] = { ...article.sections[0], text: 'Each member abides by the Land Trust license agreement, and by the license agreement’s rules.' }
    // In comments too: a policy's notes.
    handbook.policies['who-may-serve'] = { ...handbook.policies['who-may-serve'], notes: 'As the license agreement asks of every member.' }
    const folder = folderOf(handbook)
    const page = folder.get(`bylaws/${article.id}/${article.sections[0].id}/page.md`)!
    // The longest phrase that fits, and each once: never a link inside a link.
    expect(page).toMatch(/\[Land Trust\s+license agreement\]\(\.\.\/\.\.\/\.\.\/\.\.\/parents\/trust\/org\/policies\/membership\/license-agreement\/page\.md\)/)
    expect(page).toContain('[license agreement](../../../../parents/trust/org/policies/membership/license-agreement/page.md)’s')
    expect(page).not.toContain('[Land Trust [license agreement]')
    expect([...folder].find(([file]) => file.endsWith('comments.md') && file.includes('who-may-serve'))?.[1] ?? [...folder.values()].join('')).toContain('[license agreement](')
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
  })

  it('has a page for each heading, whose parent sets its order, with the words under it, read back from there', () => {
    const handbook = written()
    const officers = handbook.bylaws.articles.find(({ id }) => id === 'officers')!
    const article = handbook.bylaws.articles.indexOf(officers) + 1
    // A section's own words, as a group writes them: they are what is binding, and its policy how a program reads them.
    officers.sections[0].text = 'The officers are elected at the annual meeting.\n\n# Not a heading.\n\n---'
    const first = `bylaws/officers/${officers.sections[0].id}`
    const folder = new Map(folderOf(handbook))
    expect(folder.get('bylaws/page.md')).toContain(`${article}. [Article ${article}: Officers](./officers/page.md)`)
    expect(folder.get('bylaws/officers/page.md')).toContain(`# Article ${article}: Officers`)
    expect(folder.get('bylaws/officers/page.md')).toMatch(new RegExp(`\\d\\. \\[Section ${article}\\.\\d+: Who may serve as an officer\\]\\(\\./who-may-serve/page\\.md\\)`))
    const page = folder.get(`${first}/page.md`)!
    expect(page).toContain('The officers are elected at the annual meeting.\n\n\\# Not a heading.\n\n\\---\n\n---\n\n[Comments on Section')
    expect(folder.get(`${first}/comments.md`)).toContain('### How it is read\n\n')
    // Changed on its page, a section's words are read back changed.
    folder.set(`${first}/page.md`, page.replace('The officers are elected at the annual meeting.', 'Our own words.'))
    expect(handbookFromFolder(folder).bylaws.articles.find(({ id }) => id === 'officers')!.sections[0].text).toBe('Our own words.\n\n# Not a heading.\n\n---')
    // The order the bylaws' page lists the articles in is their order.
    const bylaws = folder.get('bylaws/page.md')!.split('\n')
    const [one, two] = [bylaws.findIndex((line) => line.startsWith('1. ')), bylaws.findIndex((line) => line.startsWith('2. '))]
    ;[bylaws[one], bylaws[two]] = [bylaws[two], bylaws[one]]
    folder.set('bylaws/page.md', bylaws.join('\n'))
    expect(handbookFromFolder(folder).bylaws.articles.slice(0, 2).map(({ id }) => id)).toEqual([handbook.bylaws.articles[1].id, handbook.bylaws.articles[0].id])
    // As written, read back exactly.
    expect(canonical(filesOf(handbookFromFolder(folderOf(handbook))))).toBe(canonical(filesOf(handbook)))
  })

  it('prints the bylaws from the pages: the same headings, numbers and words the app prints', () => {
    const handbook = written()
    const officers = handbook.bylaws.articles.find(({ id }) => id === 'officers')!
    const article = handbook.bylaws.articles.indexOf(officers) + 1
    officers.sections[0].text = 'The officers are elected at the annual meeting.'
    const folder = folderOf(handbook)
    const bylaws = bylawsMarkdown(handbookFromFolder(folder))
    expect(bylaws).toBe(bylawsMarkdown(handbook))
    expect(bylaws).toContain(`## Article ${article}: Officers\n\n### Section ${article}.1: ${officers.sections[0].title}\n\nThe officers are elected at the annual meeting.\n\n### Section ${article}.2: Who may serve as an officer\n\nA member may serve as an officer only if all of these are true:`)
    expect(bylaws).toMatch(new RegExp(`\\n## Article ${handbook.bylaws.articles.length + 1}: How these bylaws change\\n\\nA change is in front of the members for \\d+ days before they vote\\.\\s`))
    // Which is no more than the pages, in order, each to its line.
    expect(`${printed(folder, 'bylaws/page.md', 1).join('\n\n')}\n`).toBe(bylaws)
  })

  it('keeps every policy a section’s words set beside them, and reads each back', () => {
    const handbook = written()
    const section = handbook.bylaws.articles.flatMap(({ sections }) => sections).find(({ policy }) => policy === 'who-may-serve')!
    section.text = 'A member in good standing may serve as an officer, in one office at a time, for two terms in a row.'
    handbook.policies['one-office-at-a-time'] = { ...handbook.policies['who-may-serve'], id: 'one-office-at-a-time', title: 'One office at a time', standard: undefined }
    section.also = ['one-office-at-a-time']
    const folder = folderOf(handbook)
    expect([...folder.keys()].filter((file) => file.startsWith(`${POLICY}/`))).toEqual(
      expect.arrayContaining([`${POLICY}/one-office-at-a-time.rego`, `${POLICY}/one-office-at-a-time_test.rego`, RULES, `${POLICY}/comments.md`])
    )
    expect([...commentsOf(folder.get(`${POLICY}/comments.md`)!).keys()]).toEqual(['who-may-serve-as-an-officer', 'one-office-at-a-time'])
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
    // Two under one heading could not be told apart.
    handbook.policies['one-office-at-a-time'].title = handbook.policies['who-may-serve'].title
    expect(() => folderOf(handbook)).toThrow(/Two policies here have the heading #who-may-serve-as-an-officer/)
  })

  it('keeps a document in the P&P as it is written: a folder for each heading, as deep as it goes, with the policies read from each beside it', () => {
    const handbook = written()
    handbook.policies['checks-payable'] = { ...handbook.policies['who-may-serve'], id: 'checks-payable', title: 'Checks payable to the sponsor', standard: undefined }
    handbook.pnp.chapters.push({
      id: 'agreement',
      title: 'Fiscal Sponsorship Agreement',
      intro: 'This Agreement is entered into on [Date].',
      parts: [
        { id: 'article-i', title: 'Article I: Introduction', parts: [{ id: 'purpose', title: '§ 1.1 Purpose', text: 'It sets forth the terms.' }] },
        {
          id: 'article-ii',
          title: 'Article II: Donations',
          parts: [{ id: 'handling', title: '§ 2.2 Donation Handling', parts: [{ id: 'checks', title: '§ 2.2.1 Checks', text: 'All donation checks must be made payable to the sponsor.\n\n---', policy: 'checks-payable' }] }],
        },
      ],
      closing: 'By signing below, both sides affirm their agreement.',
      procedures: [],
      policies: [],
    })
    const folder = folderOf(handbook)
    const checks = 'executive/agreement/article-ii/handling/checks'
    expect(policyFolder(handbook, 'checks-payable')).toBe(checks)
    expect(folder.get(`${checks}/page.md`)).toContain('# § 2.2.1 Checks\n\n<!-- part: {id: "checks", policy: "checks-payable"} -->\n\nAll donation checks must be made payable to the sponsor.\n\n\\---\n\n---\n\n[Comments on it, which are not binding](./comments.md)')
    expect(folder.get(`${checks}/comments.md`)).toContain('### How it is read\n\nA member may serve as an officer only if')
    expect(folder.has(`${checks}/checks-payable.rego`)).toBe(true)
    expect(folder.get('executive/agreement/page.md')).toContain('1. [Article I: Introduction](./article-i/page.md)')
    // Its parts where they come in its words: after its opening ones, and before its closing ones.
    expect(folder.get('executive/agreement/page.md')).toMatch(
      /\[Date\]\.\n\n## Parts\n\n<!-- parts -->\n\n1\. \[Article I: Introduction\]\(\.\/article-i\/page\.md\)\n2\. [^\n]+\n\nBy signing below, both sides affirm their agreement\.\n/
    )
    // And a part's own parts after its words.
    expect(folder.get('executive/agreement/article-i/page.md')).toMatch(/## Parts\n\n<!-- parts -->\n\n1\. \[§ 1\.1 Purpose\]\(\.\/purpose\/page\.md\)/)
    // Read back exactly, and printed as it is written.
    const read = handbookFromFolder(folder)
    expect(canonical(filesOf(read))).toBe(canonical(filesOf(handbook)))
    expect(documentMarkdown(read, 'agreement')).toMatch(
      /^# Chapter \d+: Fiscal Sponsorship Agreement\n\nThis Agreement is entered into on \[Date\]\.\n\n## Article I: Introduction\n\n### § 1\.1 Purpose\n\nIt sets forth the terms\.\n\n## Article II: Donations\n\n### § 2\.2 Donation Handling\n\n#### § 2\.2\.1 Checks\n\nAll donation checks must be made payable to the sponsor\.\n\n\\---\n\nBy signing below, both sides affirm their agreement\.\n$/
    )
    // Elsewhere, it is referred to by the document and the heading its words are under.
    expect(referenceTo(handbook)('checks-payable')).toBe('Fiscal Sponsorship Agreement, § 2.2.1 Checks')
  })

  it('keeps a part’s closing words after its own parts, as a note on all of them', () => {
    const handbook = written()
    handbook.pnp.chapters.push({
      id: 'form',
      title: 'Financial Controls Form',
      parts: [
        {
          id: 'banking',
          title: '1. Banking Arrangement',
          text: 'Select One:',
          parts: [
            { id: 'option-a', title: 'Option A: Sub-Account', text: '- [ ] Authorized (up to 2)\n- [ ] Not Authorized' },
            { id: 'option-b', title: 'Option B: Main Account', text: '- (No sub-account signers required.)' },
          ],
          closing: '(Check the applicable option and fill in only the relevant details.)',
        },
        { id: 'petty-cash', title: '3. Petty Cash', text: '- Maximum: [Up to $100]', closing: 'Approved by MLT.' },
      ],
      procedures: [],
      policies: [],
    })
    const folder = folderOf(handbook)
    expect(folder.get('executive/form/banking/page.md')).toMatch(
      /Select One:\n\n## Parts\n\n<!-- parts -->\n\n1\. \[Option A: Sub-Account\]\(\.\/option-a\/page\.md\)\n2\. [^\n]+\n\n\(Check the applicable option and fill in only the relevant details\.\)\n/
    )
    // Where it has no parts of its own, after the comment that says where they would come.
    expect(folder.get('executive/form/petty-cash/page.md')).toMatch(/- Maximum: \[Up to \$100\]\n\n<!-- parts -->\n\nApproved by MLT\.\n/)
    const read = handbookFromFolder(folder)
    expect(canonical(filesOf(read))).toBe(canonical(filesOf(handbook)))
    expect(documentMarkdown(read, 'form')).toMatch(/## Option B: Main Account\n\n- \(No sub-account signers required\.\)\n\n\(Check the applicable option and fill in only the relevant details\.\)\n\n## 3\. Petty Cash\n/)
  })

  it('keeps a policy read from a document’s own words beside them, and links where something is left for another to set', () => {
    const handbook = written()
    handbook.policies['the-agreement-controls'] = { ...handbook.policies['who-may-serve'], id: 'the-agreement-controls', title: 'The agreement controls', standard: undefined }
    handbook.pnp.chapters.push({ id: 'agreement', title: 'An agreement', intro: 'Made between us.', parts: [{ id: 'one', title: '1. One', text: 'Words.' }], closing: 'Where this differs, the agreement controls.', policy: 'the-agreement-controls', procedures: [], policies: [] })
    handbook.policies['who-may-serve'] = { ...handbook.policies['who-may-serve'], setBy: ['the-agreement-controls'] }
    const folder = folderOf(handbook)
    expect(folder.has('executive/agreement/the-agreement-controls.rego')).toBe(true)
    expect(folder.get('executive/agreement/comments.md')).toContain('## The agreement controls')
    expect(folder.get(`${POLICY}/comments.md`)).toMatch(/### Set by\n\n- \[An agreement: The agreement controls\]\(\.\.\/\.\.\/\.\.\/executive\/agreement\/page\.md\)/)
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
  })

  it('keeps what a heading sets beside it: a position, a committee, a procedure, what it takes to change the bylaws', () => {
    const handbook = written()
    const officers = handbook.bylaws.articles.find(({ id }) => id === 'officers')!
    const where = `bylaws/officers/${officers.sections[1].id}`
    handbook.positions.president.setIn = where
    handbook.bylaws.changes.setIn = where
    const committee = Object.values(handbook.committees)[0]
    const procedure = Object.values(handbook.procedures)[0]
    if (committee) committee.setIn = where
    procedure.setIn = where
    const folder = folderOf(handbook)
    expect(folder.has(`${where}/president.position.rego`)).toBe(true)
    expect(folder.has(`${where}/changes.rego`)).toBe(true)
    expect(folder.has(`${where}/${procedure.id}.procedure.rego`)).toBe(true)
    if (committee) expect(folder.has(`${where}/${committee.id}.committee.rego`)).toBe(true)
    // No last article written from what the section says, and no page of the procedure's own: its steps are comments on the words.
    expect(folder.has('bylaws/changes/page.md')).toBe(false)
    expect(bylawsMarkdown(handbook)).not.toContain('How these bylaws change')
    expect(folder.get(`${where}/comments.md`)).toContain(`## ${procedure.title}\n`)
    expect([...folder.keys()].some((file) => file.endsWith(`/${procedure.id}/page.md`))).toBe(false)
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
  })

  it('keeps the line breaks its words have, wherever someone chose to put them, and wraps only words that changed', () => {
    const handbook = written()
    const officers = handbook.bylaws.articles.find(({ id }) => id === 'officers')!
    officers.sections[0].text = 'The officers are elected at the annual meeting of the members, each for a term of two years, and serve until the next are elected.'
    const page = 'bylaws/officers/the-officers/page.md'
    const folder = new Map(folderOf(handbook))
    // Broken by someone where it reads best: after each clause.
    const chosen = 'The officers are elected at the annual meeting of the members,\neach for a term of two years,\nand serve until the next are elected.'
    const original = folder.get(page)!
    const at = original.indexOf('The officers are elected')
    const end = original.indexOf('elected.', at) + 'elected.'.length
    folder.set(page, `${original.slice(0, at)}${chosen}${original.slice(end)}`)
    expect(handbookFromFolder(folder).bylaws.articles.find(({ id }) => id === 'officers')!.sections[0].text).toBe(officers.sections[0].text)
    // Written again, and checked, it is as it was chosen.
    expect(folderOf(handbook, { existing: folder }).get(page)).toContain(chosen)
    expect(staleIn(folder)).toEqual([])
    // Words that changed are wrapped again.
    officers.sections[0].text = 'The officers are elected at every annual meeting of the members, each for a term of two years, and serve until the next are elected.'
    expect(folderOf(handbook, { existing: folder }).get(page)).not.toContain(chosen)
  })

  it('links each part it points at, by where it is printed', () => {
    const handbook = written()
    const files = folderOf(handbook)
    const standing = handbook.bylaws.articles.findIndex(({ sections }) => sections.some(({ policy }) => policy === 'member-in-good-standing')) + 1
    expect(files.get(`${POLICY}/comments.md`)).toMatch(new RegExp(`### Goes by\\n\\n- \\[Bylaws § ${standing}\\.\\d+: A member in good\\s+standing\\]\\(\\.\\./\\.\\./[a-z-]+/member-in-good-standing/page\\.md\\)`))
    // A link is never broken; where it does not fit beside what comes before it, it goes on a line of its own.
    expect([...files.values()].some((text) => /- Goes by\s+\[P\\&P § \d+\.\d+: /.test(text))).toBe(true)
  })

  it('links each reference in the words to the heading it means, as it is printed, and reads the words back as they were', () => {
    const handbook = written()
    const [first, second] = handbook.bylaws.articles
    first.sections[0] = {
      ...first.sections[0],
      text: `As Section 2.1 says, and Bylaws § 2.1 and Article 2 of these Bylaws too; but not Article 6 of the State's law, nor Section 9.9, which there is none of.`,
    }
    const folder = folderOf(handbook)
    const page = folder.get(`bylaws/${first.id}/${first.sections[0].id}/page.md`)!
    const there = `../../${second.id}`
    expect(page).toContain(`[Section 2.1](${there}/${second.sections[0].id}/page.md)`)
    expect(page.replace(/\n/g, ' ')).toContain(`[Bylaws § 2.1](${there}/${second.sections[0].id}/page.md)`)
    expect(page.replace(/\n/g, ' ')).toContain(`[Article 2](${there}/page.md)`)
    expect(page.replace(/\n/g, ' ')).toMatch(/not Article 6 of the State's law, nor Section 9\.9,/)
    // As the words have it, and every line to the width.
    expect(handbookFromFolder(folder).bylaws.articles[0].sections[0].text).toBe(first.sections[0].text)
    expect(page.split('\n').every((line) => line.length <= 80 || !/\s/.test(line.slice(80)))).toBe(true)
  })

  it('refuses a folder with a policy it cannot read, or one policy twice, and says which file', () => {
    const folder = new Map(folderOf(written()))
    const broken = new Map(folder).set(RULES, folder.get(RULES)!.replace('#     kind: "permission"', '#     kind: "nothing"'))
    expect(() => handbookFromFolder(broken)).toThrow(FolderError)
    expect(() => handbookFromFolder(broken)).toThrow(/^bylaws\/officers\/who-may-serve\/who-may-serve\.rego: /)
    const lost = new Map(folder)
    lost.delete(`${POLICY}/comments.md`)
    expect(() => handbookFromFolder(lost)).toThrow(/who-may-serve\/comments\.md, where its comments are, is missing/)
    // A link to its words is file://./…, and reaches nothing outside its own folder.
    for (const link of ['file://comments.md#who-may-serve-as-an-officer', 'file://./../officers/comments.md#who-may-serve-as-an-officer', 'file://./sub/../comments.md#who-may-serve-as-an-officer']) {
      const linked = new Map(folder).set(RULES, folder.get(RULES)!.replace('#     comments: "file://./comments.md#who-may-serve-as-an-officer"', `#     comments: ${JSON.stringify(link)}`))
      expect(() => handbookFromFolder(linked), link).toThrow(/is not a link to where its words are, as file:\/\/\.\/page\.md#notes/)
    }
    const aliased = new Map(folder).set(RULES, folder.get(RULES)!.replace('#     title: "Who may serve as an officer"', '#     title: &a "x"\n#     subject: *a'))
    expect(() => handbookFromFolder(aliased)).toThrow(/YAML that can be read/)
    const twice = new Map(folder).set('executive/again/who-may-serve.rego', folder.get(RULES)!).set('executive/again/comments.md', folder.get(`${POLICY}/comments.md`)!)
    expect(() => handbookFromFolder(twice)).toThrow(/is the who-may-serve policy already/)
    const misnamed = new Map(folder).set(`${POLICY}/serving.rego`, folder.get(RULES)!)
    misnamed.delete(RULES)
    expect(() => handbookFromFolder(misnamed)).toThrow(/kept in who-may-serve\.rego, named for it/)
    const unlisted = new Map(folder).set('bylaws/page.md', folder.get('bylaws/page.md')!.replace('](./officers/page.md)', '](./nowhere/page.md)'))
    expect(() => handbookFromFolder(unlisted)).toThrow(/^bylaws\/page\.md: It lists nowhere, which has no bylaws\/nowhere\/page\.md/)
  })

  it('compiles to the very bundle the same documents do in the app, so a build can stand in for storage', async () => {
    const handbook = written()
    const out = mkdtempSync(path.join(tmpdir(), 'fg-procedure-folder-'))
    try {
      exportHandbook(handbook, out)
      const [fromApp, fromFolder] = await Promise.all([compileHandbook(handbook), compileHandbook(handbookFromFolder(readFolder(out)))])
      expect(fromFolder.digest).toBe(fromApp.digest)
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })
})

const hasRegal = spawnSync(process.env.REGAL ?? 'regal', ['version']).status === 0

describe('the folder’s Markdown, as markdownlint reads it', () => {
  it('has nothing in it to fix, with the configuration a distribution starts with', async () => {
    const handbook = written()
    // Words as documents have them: a section with no title, addresses in a step and in brackets, and a list numbered on from an earlier one.
    handbook.bylaws.articles[0].sections.push({ id: 'our-story', title: '', text: 'Neighbours started the garden (write to garden@example.org, or see https://example.org).' })
    const [procedure] = Object.values(handbook.procedures)
    procedure.steps[0] = { ...procedure.steps[0], action: 'signs up at https://example.org/sign-up, or writes to team@example.org' }
    handbook.pnp.chapters[0].intro = 'Minor issues:\n1. A warning\n2. A written warning\n\nSerious issues:\n\n3. A suspension\n4. A longer suspension'
    const folder = folderOf(handbook)
    expect(canonical(filesOf(handbookFromFolder(folder)))).toBe(canonical(filesOf(handbook)))
    const root = mkdtempSync(path.join(tmpdir(), 'procedure-markdownlint-'))
    try {
      // As \`fg-dist policy setup\` writes it.
      writeFileSync(path.join(root, '.markdownlint.jsonc'), '{ "MD024": { "siblings_only": true }, "MD013": { "headings": false } }\n')
      for (const [file, text] of folder) {
        mkdirSync(path.dirname(path.join(root, 'policies', file)), { recursive: true })
        writeFileSync(path.join(root, 'policies', file), text)
      }
      const problems = await markdownProblems(path.join(root, 'policies'), root)
      expect(problems.map(({ file, row, rule, message }) => `${file}:${row} ${rule} ${message}`)).toEqual([])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe.skipIf(!hasRegal)('the folder’s Rego, as Regal reads it', () => {
  it('has nothing in it Regal would change, but for the two rules a distribution turns off', () => {
    const handbook = written()
    handbook.policies['checks-payable'] = { ...handbook.policies['who-may-serve'], id: 'checks-payable', title: 'Checks payable to the sponsor', standard: undefined }
    handbook.pnp.chapters.push({
      id: 'agreement',
      title: 'Fiscal Sponsorship Agreement',
      intro: 'This Agreement is entered into on [Date].',
      parts: [{ id: 'checks', title: '1. Checks', text: 'All donation checks must be made payable to the sponsor.', policy: 'checks-payable' }],
      standard: 'finances.fairgarden.org/policies/fiscal-sponsorship-agreement',
      procedures: [],
      policies: [],
    })
    const folder = folderOf(handbook)
    // Its tests show what it says still stands in the agreement it is a clause of, as Regal would have them too.
    expect([...folder].some(([file, text]) => file.endsWith('/checks-payable_test.rego') && text.includes('_stands_in_the_agreement if {'))).toBe(true)
    const root = mkdtempSync(path.join(tmpdir(), 'procedure-regal-'))
    try {
      // As \`fg-dist policy setup\` writes it, with procedure's own policies beneath, for what the folder refers to.
      mkdirSync(path.join(root, '.regal'))
      writeFileSync(
        path.join(root, '.regal/config.yaml'),
        'rules:\n  idiomatic:\n    directory-package-mismatch:\n      level: ignore\n  style:\n    line-length:\n      level: ignore\n'
      )
      for (const [file, text] of folder) {
        mkdirSync(path.dirname(path.join(root, 'policies', file)), { recursive: true })
        writeFileSync(path.join(root, 'policies', file), text)
      }
      cpSync(path.resolve(import.meta.dirname, '../policies'), path.join(root, 'procedure'), { recursive: true })
      // And the standards the build writes from them, which their tests refer to.
      const rego = [...folder].filter(([file]) => file.endsWith('.rego') && !file.endsWith('_test.rego')).map(([file, text]) => ({ layer: 0, file, text }))
      for (const { pkg, text } of linkedRego(rego)) {
        mkdirSync(path.join(root, 'standards'), { recursive: true })
        writeFileSync(path.join(root, 'standards', `${pkg}.rego`), text)
      }
      // With procedure's own rule for how the documents' packages are named, as `fg-dist policy setup` copies it.
      cpSync(path.resolve(import.meta.dirname, '../regal/rules'), path.join(root, '.regal/rules/procedure'), { recursive: true })
      const regal = spawnSync(process.env.REGAL ?? 'regal', ['lint', '--format', 'json', 'policies', 'procedure', 'standards'], { cwd: root, encoding: 'utf8' })
      const { violations = [] } = JSON.parse(regal.stdout) as { violations?: Array<{ title: string; location: { file: string; row: number; text?: string } }> }
      const found = violations
        .filter((violation) => violation.location.file.startsWith('policies/'))
        .map((violation) => `${violation.location.file}:${violation.location.row} ${violation.title}: ${violation.location.text ?? ''}`)
      expect(found).toEqual([])

      // A policy kept in a file named for something else is one Regal finds.
      const [file] = [...folder.keys()].filter((name) => name.endsWith('/who-may-serve.rego'))
      writeFileSync(path.join(root, 'policies', file.replace(/who-may-serve\.rego$/, 'serving.rego')), folder.get(file)!)
      const renamed = spawnSync(process.env.REGAL ?? 'regal', ['lint', '--format', 'json', 'policies'], { cwd: root, encoding: 'utf8' })
      const { violations: named = [] } = JSON.parse(renamed.stdout) as { violations?: Array<{ title: string; description: string; location: { file: string } }> }
      expect(named.filter(({ title }) => title === 'handbook-package-named-for-file').map(({ description, location }) => `${location.file}: ${description}`)).toEqual([
        `policies/${file.replace(/who-may-serve\.rego$/, 'serving.rego')}: handbook.maple-street-garden.policies.who-may-serve is kept in who-may-serve.rego, named for it`,
      ])

      // And one whose METADATA, changed by hand, has an id that is not one, or another policy's.
      rmSync(path.join(root, 'policies', file.replace(/who-may-serve\.rego$/, 'serving.rego')))
      writeFileSync(path.join(root, 'policies', file), folder.get(file)!.replace('id: "who-may-serve"', 'id: "who-may-stand"').replace(/(facts:\n#\s+- id: )"[a-z0-9-]+"/, '$1"Member_Since"'))
      const edited = spawnSync(process.env.REGAL ?? 'regal', ['lint', '--format', 'json', 'policies'], { cwd: root, encoding: 'utf8' })
      const { violations: ids = [] } = JSON.parse(edited.stdout) as { violations?: Array<{ title: string; description: string; location: { file: string } }> }
      expect(ids.filter(({ title }) => title === 'handbook-ids').map(({ description }) => description).sort()).toEqual([
        'Member_Since, in its METADATA, is not an id: lowercase words and numbers joined by hyphens',
        'its METADATA says it is who-may-stand, in the package of who-may-serve',
      ])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
