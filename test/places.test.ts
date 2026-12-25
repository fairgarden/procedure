import { describe, expect, it } from 'vitest'
import { hasContents, listedFor, standingFor } from '@fairgarden/procedure/lib/ui/places'

/** What the frame knows of a page from its address alone, before the page is there. */

const RULED = { own: ['dues'], theirs: { oak: ['quorum'] } }

describe('the page in the sidebar that another belongs to', () => {
  it('is the first of its address, except where it is found from somewhere else', () => {
    expect(['/', '/versions/3', '/drafts/ab12/policies/x', '/drafts/new/meetings', '/suggestions', '/parents/oak/changes'].map((path) => listedFor(path))).toEqual(['/', '/versions', '/drafts', '/checklist', '/', '/parents/oak/changes'])
  })

  it('is the document a rule is in, whoever’s it is', () => {
    expect(['/policies/dues', '/policies/spending', '/parents/oak/policies/quorum', '/parents/oak/policies/dues'].map((path) => listedFor(path, RULED))).toEqual(['/bylaws', '/procedures', '/parents/oak/bylaws', '/parents/oak/procedures'])
  })
})

describe('what stands in for a page on its way', () => {
  it('is of the kind the page is, with as many pages over it', () => {
    const shapes = (paths: string[]) => paths.map((path) => standingFor(path)).map((standing) => standing && `${standing.shape} ${standing.under}`)
    expect(shapes(['/', '/bylaws#article-name', '/versions?page=2', '/checklist', '/ask', '/ask?policy=dues'])).toEqual(['list 0', 'document 0', 'list 0', 'list 0', 'words 0', 'words 2'])
    expect(shapes(['/policies/dues', '/procedures/paying', '/programs/music', '/versions/3', '/apps/members', '/policies/x/signed/next'])).toEqual(['rule 2', 'procedure 2', 'words 1', 'record 1', 'words 1', 'words 3'])
    expect(shapes(['/parents/oak/bylaws', '/parents/oak/procedures/paying', '/parents/oak/policies/quorum'])).toEqual(['document 0', 'procedure 3', 'rule 3'])
    expect(shapes(['/drafts', '/drafts/finished', '/drafts/new/meetings', '/drafts/ab12', '/drafts/ab12/policies/x'])).toEqual(['list 0', 'list 1', 'form 1', 'record 1', 'form 2'])
    // For paper: under what it was opened from.
    expect(shapes(['/print/bylaws', '/print/all?version=3', '/print/all?draft=ab12', '/print/chapters/dues', '/print/nothing', '/meet/oak.example', '/meet/oak.example/key'])).toEqual(['paper 1', 'paper 2', 'paper 2', 'paper 1', undefined, 'words 0', undefined])
    expect(['/print/bylaws', '/print/all', '/print/all?version=3', '/print/all?draft=ab12'].map((path) => standingFor(path)?.listed)).toEqual(['/bylaws', '/procedures', '/versions', '/drafts'])
    // The ones there is only one of say what is known of them, though they are under another.
    expect(['/drafts/finished', '/inconsistencies', '/suggestions', '/drafts', '/drafts/ab12'].map((path) => standingFor(path)?.only)).toEqual(['/drafts/finished', '/inconsistencies', '/suggestions', undefined, undefined])
  })

  it('is nothing for an address this app has nothing to say of', () => {
    expect(['/print', '/meet', '/nowhere', '/policies'].map((path) => standingFor(path))).toEqual([undefined, undefined, undefined, undefined])
  })
})

describe('a page with contents beside it', () => {
  it('is one of the documents, whole', () => {
    expect(['/bylaws', '/procedures', '/parents/oak/bylaws'].every(hasContents)).toBe(true)
    expect(['/', '/procedures/paying', '/parents/oak/procedures/paying', '/parents/oak/changes', '/versions/2'].some(hasContents)).toBe(false)
  })
})
