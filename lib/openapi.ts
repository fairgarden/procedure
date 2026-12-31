import { z } from 'zod'
import { SentVote } from './amendments.ts'
import { AmendedText } from './handbook/amended.ts'
import { API_VERSION, PolicyReview } from './api.ts'
import { SentDraft } from './apps.ts'
import { Approved, Meeting, SentApproval, SentDecision } from './decision-spec.ts'
import { CommitteeDay, Handbook, JOINING, Policy, Procedure } from './handbook/model.ts'
import { SETTING_KINDS } from './handbook/settings.ts'
import { WholeChange } from './handbook/whole-change.ts'
import { DECISION_STATES, Otherwise } from './meeting-decisions.ts'
import type { Site } from './site.ts'

/**
 * The OpenAPI 3.1 document for this service's API on a site: the policies and
 * procedures in force, asking a policy, and replacing the keys this service
 * signs in to the id service with. The schemas are the ones everything here is
 * checked against, so the two cannot drift.
 */

const schemaOf = (schema: z.ZodType) => {
  const { $schema: _draft, ...rest } = z.toJSONSchema(schema, { io: 'output' })
  return rest
}

/** What is sent, which may leave out whatever goes without saying. */
const sentAs = (schema: z.ZodType) => {
  const { $schema: _draft, ...rest } = z.toJSONSchema(schema, { io: 'input' })
  return rest
}

const object = (kind: string, spec: unknown, status?: unknown) => ({
  type: 'object',
  properties: {
    apiVersion: { const: API_VERSION },
    kind: { const: kind },
    metadata: { type: 'object', properties: { name: { type: 'string' } } },
    ...(spec ? { spec } : {}),
    ...(status ? { status: { type: 'object', readOnly: true, properties: status } } : {}),
  },
})

const listOf = (kind: string) => ({
  type: 'object',
  properties: {
    apiVersion: { const: API_VERSION },
    kind: { const: `${kind}List` },
    items: { type: 'array', items: { $ref: `#/components/schemas/${kind}` } },
  },
})

export const openApiFor = ({ url, issuer }: Pick<Site, 'url' | 'issuer'>) => {
  const statusSchema = { $ref: `${issuer}/api/openapi/v3#/components/schemas/Status` }
  const delivery = {
    type: 'object',
    properties: {
      apiVersion: { const: 'policy.fairgarden.org/v1alpha1' },
      kind: { const: 'PolicyDelivery' },
      request: { type: 'object', properties: { service: { type: 'string', description: 'The service asking, by its URL, so that it is told whatever it said before.' } } },
    },
  }
  const sent = schemaOf(SentDraft) as { properties: Record<string, unknown> }
  const draft = {
    ...sent,
    properties: {
      ...sent.properties,
      status: {
        type: 'object',
        readOnly: true,
        properties: { state: { enum: ['open', 'review', 'approved'] }, title: { type: 'string' }, url: { type: 'string', format: 'uri' } },
      },
    },
  }
  const form = { type: 'array', items: { type: 'object' }, description: 'As `spec.form` of a draft.' }
  const draftList = {
    type: 'object',
    properties: {
      apiVersion: { const: 'policy.fairgarden.org/v1alpha1' },
      kind: { const: 'PolicyDraftList' },
      items: { type: 'array', items: draft },
      status: {
        type: 'object',
        properties: {
          granted: { type: 'boolean' },
          grantUrl: { type: 'string', format: 'uri' },
          inForce: { type: 'object', properties: { form, resourceVersion: { type: 'string' }, url: { type: 'string', format: 'uri' } } },
          suggested: { type: 'object', properties: { form } },
        },
      },
    },
  }
  const signature = {
    type: 'object',
    required: ['apiVersion', 'kind', 'spec'],
    properties: {
      apiVersion: { const: 'procedure.fairgarden.org/v1alpha1' },
      kind: { const: 'Signature' },
      spec: {
        type: 'object',
        required: ['signed'],
        additionalProperties: false,
        properties: {
          signed: { type: 'string', description: 'A compact JWS, of type `fg-agreement+jwt`, with the key it was made with in its header: which policy (`sub`), the digest of what it says, who signed, and as what.' },
          chain: { type: 'array', items: { type: 'string' }, default: [], description: 'How that key came after the earlier ones, first to last: each a JWS of type `fg-next-key+jwt`, made with the key before.' },
        },
      },
      status: {
        type: 'object',
        readOnly: true,
        properties: { policy: { type: 'string' }, inForce: { type: 'boolean', description: 'False while it is on its way into the organization’s repository.' } },
      },
    },
  }
  const rotation = {
    type: 'object',
    required: ['spec'],
    properties: {
      apiVersion: { const: 'procedure.fairgarden.org/v1alpha1' },
      kind: { const: 'KeyRotation' },
      spec: {
        type: 'object',
        additionalProperties: false,
        properties: { retire: { type: 'boolean', default: false }, allTenants: { type: 'boolean', default: false } },
      },
      status: {
        type: 'object',
        readOnly: true,
        properties: {
          replaced: {
            type: 'array',
            items: { type: 'object', properties: { tenant: { type: 'string' }, name: { type: 'string' } } },
          },
        },
      },
    },
  }
  // Said of a draft, of a setting, and of what is only asked about.
  const wordsAsked = {
    bylaws: { type: 'boolean', description: 'Whether it changes the bylaws, which take their own notice and vote.' },
    wordForWord: { type: 'boolean', description: 'Whether everybody who votes has to have its exact words before the meeting: the bylaws, and whatever else the documents would not have pass without that. No minutes put it right either.' },
    within: { type: 'boolean', description: 'Where it takes its exact words: whether those can still be changed at the meeting, as long as that goes no further than what was sent. Otherwise it is voted on as it was sent, or sent again.' },
  }
  const heldTo = {
    type: 'array',
    items: { enum: ['bylaws', 'decision', 'again'] },
    description: 'What a vote of the members on it is held to, all of it at once, by the names that `meetings.fairgarden.org/policies/enough-votes` takes as `matters`: what the bylaws say changing them takes, what any decision does, and what going back on one does, where the organization has a rule for that.',
  }
  const effectiveOn = { type: 'string', format: 'date', description: 'The day it takes effect, where it says one. Everything else can be settled before that, and an officer puts it into force from that day on.' }
  const meeting = { ...schemaOf(Meeting), description: 'Which meeting it was, by the id that Meetings has for it, and when it was called to order. Of two meetings, whichever started later is the later, also on one day.' }
  const amendment = {
    title: { type: 'string', description: 'What the draft is called.' },
    state: { enum: ['open', 'review', 'approved', 'adopted', 'closed'], description: 'It is voted on in `review`, which is when everybody has it in front of them.' },
    version: { type: 'string', description: 'Which change it is: another for any other, by all of the data it changes and not only by its words, and by the day it takes effect. A vote names the one it was on.' },
    effectiveOn,
    ...wordsAsked,
    heldTo,
    noticedOn: { type: 'string', format: 'date', description: 'The day everybody who votes got these words in front of them, on the organization’s own calendar. They knew of it where the vote is on a later day. Left out, where nobody has them yet.' },
    voteFrom: { type: 'string', format: 'date', description: 'The first day that a vote on these words counts, on the same calendar, where the bylaws ask a notice of it, or a policy on changing them does: the later of the two. Before that, only as many votes as they let do without the notice. Where it is the same day as `noticedOn`, no notice is asked and there is nothing to wait for. Before the first bylaws nobody may have said yet what time zone the organization is in: both are by UTC then, and can be tomorrow there. A vote that evening counts all the same.' },
    unreached: { type: 'integer', description: 'How many members the email with their notice could not be sent to, as of the day in `noticedOn`: somebody has to tell them another way. Left out where no such email was sent.' },
    approvals: {
      type: 'array',
      items: {
        type: 'object',
        required: ['from', 'name', 'met'],
        properties: {
          from: { type: 'string', description: '`committee:` and its id, `executive`, or `board`.' },
          name: { type: 'string', description: 'As it is called in a sentence: “the Tool Committee”.' },
          met: { type: 'boolean', description: 'Whether as many of them have approved this `version` as it takes. An approval of other words does not count.' },
        },
      },
      description: 'Whose approval it takes before it goes on the members’ agenda, and whether that is there. Empty, where it takes nobody’s: for a change to the bylaws, for what the members adopt themselves, and where nobody but whoever wrote it could approve it. It is only for the agenda: once the members have adopted the draft, none of these is asked for any more, but for the board’s own.',
    },
    editUrl: { type: 'string', format: 'uri', description: 'Where whoever writes it goes on with it.' },
  }
  const sentVote = sentAs(SentVote) as { properties: Record<string, unknown> }
  const vote = {
    ...sentVote,
    properties: {
      ...sentVote.properties,
      status: {
        type: 'object',
        readOnly: true,
        properties: {
          counts: { type: 'boolean', description: 'Whether it decides what it was about: enough were there, enough were for it, everybody had notice, and it is theirs to decide.' },
          ready: { type: 'boolean', description: 'Whether an officer can put the draft into force now.' },
          missing: { type: 'array', items: { type: 'string' }, description: 'What the draft still takes, each a sentence to read to a meeting. Before those, why this vote is not the one that counts, where another is or the draft says something else by now. Where somebody wrote down a vote of the same day by hand, it says that an officer has to say which of the two counts.' },
          instead: {
            type: 'object',
            required: ['heldOn'],
            description: 'The vote that counts on the draft, where that is another meeting’s: of a later one, or of whichever is left where this one was taken back.',
            properties: { heldOn: { type: 'string', format: 'date' }, meeting: { ...meeting, description: 'Which meeting it was. Not there of one that somebody wrote down by hand.' }, minutes: { type: 'string', description: 'Where its minutes are, or what an officer wrote of that.' } },
          },
        },
      },
    },
  }
  const inForce = {
    state: {
      enum: [...DECISION_STATES],
      description: 'Of one that was told. `to-write`: nobody has written what carries it out. `waiting`: `missing` says for what; without a `draft`, the documents say it already, and it gets one as soon as something is adopted that has them say something else. `ready`: an officer can put it into force, and `missing` can still say what was decided since about the same thing. `in-force`: it is, since `since`, and stays so while it is being put right; without a `draft`, the documents said so already, and nothing was still to come before it. `something-else`: whoever can change it by themselves adopted something else since then, which is in force as their own change, and `differs` has both. `given-up`: its draft was, or it was not adopted after all, or somebody chose what is in force over all of it, which `missing` says; also where somebody’s own draft is still open, with nothing left in it.',
    },
    since: { type: 'string', format: 'date-time' },
    replaced: {
      type: 'object',
      required: ['since', 'title'],
      properties: {
        since: { type: 'string', format: 'date-time', description: 'Since when that is as it is now.' },
        title: { type: 'string', description: 'What the draft was called that did.' },
        partly: { const: true, description: 'Where some of what was decided is in the documents still, so that is in force, and something adopted later changed the rest. Without this, nothing that it said is left.' },
      },
      description: 'Of one that was in force, where something adopted later changed what it had changed: the same number, answer or paragraph. Whatever else was written in the same policy since is no reason for it.',
    },
    effectiveOn: { ...effectiveOn, description: 'The day it takes effect, where one was decided. It is `waiting` until then, once it has everything else, also where the documents say it already, and `missing` says the day.' },
  }
  const differs = {
    type: 'array',
    items: schemaOf(Otherwise),
    description: 'Each text that says something else than was decided, in the draft or in force: `decided` is how it should read, and `says` how it does. Null, where the one or the other has no such text. The day it takes effect is among them, as a text of its own. Not there where nothing does, or where nobody had said in words what was decided.',
  }
  const carrying = {
    type: 'object',
    properties: { name: { type: 'string', description: 'The `metadata.name` of the amendment that it is.' }, title: amendment.title, state: amendment.state, version: amendment.version, editUrl: amendment.editUrl },
    description: 'The draft that carries it out.',
  }
  const approved = { ...schemaOf(Approved), description: 'The minutes that have it, once they are approved. What a meeting changes after that is a decision of its own.' }
  const { properties: whole } = schemaOf(WholeChange) as { properties: Record<string, unknown> }
  const change = (kind: string, properties: Record<string, unknown>) => ({
    type: 'object',
    properties: {
      apiVersion: { const: 'procedure.fairgarden.org/v1alpha1' },
      kind: { const: kind },
      metadata: { type: 'object', properties: { name: { type: 'string' } } },
      status: { type: 'object', readOnly: true, properties: { ...properties, ...whole } },
    },
  })
  const amendmentChange = change('AmendmentChange', { version: amendment.version, effectiveOn })
  const sentDecision = sentAs(SentDecision) as { properties: Record<string, unknown> }
  const howVoted = (sentDecision.properties.spec as { properties: { vote: unknown } }).properties.vote
  const correction = { revision: { type: 'integer', description: 'The telling of the decision that put it right.' }, heldOn: { type: 'string', format: 'date', description: 'The day of the meeting that did.' }, meeting }
  const decidedSince = {
    type: 'array',
    items: {
      type: 'object',
      properties: { uid: { type: 'string' }, title: { type: 'string' }, heldOn: { type: 'string', format: 'date' }, effectiveOn: { type: 'string', format: 'date', description: 'The day it takes effect, where it has one.' }, meeting, minutes: { type: 'string', format: 'uri' } },
    },
    description: 'What later meetings decided about the same thing, the first of them first; and what an earlier one did, where that is in force from a later day than this was to be. Which of them counts is for the chair to say. `missing` has a sentence for each. Not there where nothing was.',
  }
  const decisionChange = change('DecisionChange', {
    ...inForce,
    corrections: { type: 'array', items: { type: 'object', properties: { ...correction, ...inForce, ...whole } }, description: 'The same of each time that minutes put it right, from first to last: `before` is then what was in force, and `after` what they should have said.' },
  })
  const approval = sentAs(SentApproval)
  const decision = {
    ...sentDecision,
    properties: {
      ...sentDecision.properties,
      metadata: { type: 'object', readOnly: true, properties: { name: { type: 'string', description: '`spec.uid`. Left out of what is only asked.' } } },
      status: {
        type: 'object',
        readOnly: true,
        properties: {
          ...inForce,
          missing: { type: 'array', items: { type: 'string' }, description: 'What it still takes, each a sentence: of one that is being put right, what that takes. Where nobody objected, and too few were there for that to count, it says how many were, and of how many.' },
          decidedSince,
          differs,
          draft: carrying,
          corrections: {
            type: 'array',
            items: { type: 'object', properties: { ...correction, minutes: { type: 'string', format: 'uri' }, vote: { ...(howVoted as object), description: 'How it was voted on, as it was told.' }, ...inForce, missing: { type: 'array', items: { type: 'string' } }, decidedSince, differs, draft: carrying } },
            description: 'Each time that minutes put it right once it was in force, from first to last. `draft` and `since` beside this are of the last that is in force.',
          },
          approved,
          url: { type: 'string', format: 'uri', description: 'What it changed, in the documents in force.' },
          version: { type: 'string', description: 'Of what is only asked: the version of the change it would be.' },
          texts: { type: 'array', items: schemaOf(AmendedText), description: 'Of what is only asked: each text it would change, as an amendment has them.' },
          ...wordsAsked,
          against: {
            type: 'array',
            items: { type: 'object', properties: { policy: { type: 'string' }, title: { type: 'string' }, says: { type: 'string' } } },
            description: 'Of what is only asked: what in force it would go against, and how, in a sentence. It is not put into force before that is settled.',
          },
          related: {
            type: 'array',
            items: { type: 'object', properties: { policy: { type: 'string' }, title: { type: 'string' }, url: { type: 'string', format: 'uri' } } },
            description: 'Of `words` that are only asked about: what in force is about the same, to read beside them. No program can tell whether they go against it.',
          },
        },
      },
    },
  }
  const errors = { default: { description: 'An error', content: { 'application/json': { schema: statusSchema } } } }
  const security = [{ service: [] }, { session: [] }]
  const read = (operationId: string, summary: string, schema: unknown, named = false, asked: unknown[] = []) => ({
    get: {
      operationId,
      summary,
      security,
      ...(named || asked.length > 0 ? { parameters: [...(named ? [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }] : []), ...asked] } : {}),
      responses: { 200: { description: summary, content: { 'application/json': { schema } } }, ...errors },
    },
  })
  const ref = (kind: string) => ({ $ref: `#/components/schemas/${kind}` })
  return {
    openapi: '3.1.0',
    info: {
      title: 'Procedure API',
      version: 'v1alpha1',
      description: 'What the procedure service answers: an organization’s policies and procedures, as they are in force. Resources follow Kubernetes API conventions.',
    },
    servers: [{ url }],
    paths: {
      '/api/v1alpha1/policies': read('listPolicies', 'Every policy in force', listOf('Policy')),
      '/api/v1alpha1/policies/{name}': read('readPolicy', 'A policy in force, by its id', ref('Policy'), true),
      '/api/v1alpha1/procedures': read('listProcedures', 'Every procedure in force', listOf('Procedure')),
      '/api/v1alpha1/procedures/{name}': read('readProcedure', 'A procedure in force, by its id', ref('Procedure'), true),
      '/api/v1alpha1/positions': read('listPositions', 'Every position there is to hold', listOf('Position')),
      '/api/v1alpha1/positions/{name}': read('readPosition', 'A position, by the name people are assigned to it by', ref('Position'), true),
      '/api/v1alpha1/committees': read('listCommittees', 'Every committee', listOf('Committee')),
      '/api/v1alpha1/committees/{name}': read('readCommittee', 'A committee, by the name people are assigned to it by', ref('Committee'), true),
      '/api/v1alpha1/handbooks/{name}': read('readHandbook', 'The documents whole, by the number of a version or `current`, which an affiliated organization’s service may read too', ref('Handbook'), true, [
        { name: 'asOf', in: 'query', description: 'With `current`: the ones that were in force at this moment, which are the same whenever they are asked for.', schema: { type: 'string', format: 'date-time' } },
      ]),
      '/api/v1alpha1/revisions': read('listRevisions', 'Every compiled policy that has been in force', listOf('Revision')),
      '/api/v1alpha1/revisions/{name}': read('readRevision', 'A compiled policy, by its revision or `current`', ref('Revision'), true),
      '/api/v1alpha1/revisions/{name}/bundle': {
        get: {
          operationId: 'readRevisionBundle',
          summary: 'The compiled policy itself, as an OPA bundle',
          security,
          parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'The bundle', content: { 'application/gzip': {} } }, ...errors },
        },
      },
      '/api/v1alpha1/amendments': {
        get: {
          operationId: 'listAmendments',
          summary: 'The changes there are to vote on',
          description: 'For the meetings service alone. The drafts that are being written or are in review and have something saved in them, those last worked on first, without `status.texts`.',
          security: [{ meetings: [] }],
          responses: { 200: { description: 'The drafts', content: { 'application/json': { schema: listOf('Amendment') } } }, ...errors },
          'x-kubernetes-action': 'list',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'Amendment' },
        },
      },
      '/api/v1alpha1/amendments/{name}': {
        get: {
          operationId: 'readAmendment',
          summary: 'One of them, with every text it changes',
          description: 'For the meetings service alone, by the id of the draft. Everything it changes is in `status.texts`, as it was last saved: words, and in a sentence each what is kept with them, as who votes. What there are no words for is there by its title, and says that something else about it changed. One that is in force says what it changed.',
          security: [{ meetings: [] }],
          parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'The draft', content: { 'application/json': { schema: ref('Amendment') } } }, ...errors },
          'x-kubernetes-action': 'get',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'Amendment' },
        },
      },
      '/api/v1alpha1/amendments/{name}/change': {
        get: {
          operationId: 'readAmendmentChange',
          summary: 'All that one of them changes, to be read as a whole',
          description: 'For the meetings service alone, by the id of the draft. Each text it touches is whole, before and after, and not only what differs in it. Each rule is there in words, with what it comes to in a few cases, answered by the rule itself, and as the Rego that the apps go by.',
          security: [{ meetings: [] }],
          parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'The change', content: { 'application/json': { schema: amendmentChange } } }, ...errors },
          'x-kubernetes-action': 'get',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'AmendmentChange' },
        },
      },
      '/api/v1alpha1/amendments/{name}/votes': {
        post: {
          operationId: 'createAmendmentVote',
          summary: 'How they voted on it, at a meeting',
          description:
            'For the meetings service alone, as each vote is taken and not at the end of the meeting: something else that is adopted meanwhile can make it another version. It is a vote of whoever adopts the document, and is held to what the documents in force say, as one that an officer writes down is. One that does not count is written down as well, and `status.missing` says why. Putting the draft into force stays with an officer. A correction has a higher `spec.revision`, and takes the place of what was told, also where the vote of a later meeting is the one that counts. The same revision again, or a lower one, changes nothing: the answer has the vote as it is written down, and how that stands now. Refused with `Conflict` where the draft changes something else by now than `spec.version`; with `AnotherBody` where it was not a meeting of everybody who votes; with `NotInReview` where nobody has been sent it; and with `Finished` where it is in force, given up, or on its way into force. The vote of the meeting that started last counts, whichever was told first, and the answer to any other has that one in `status.instead`. Where an officer wrote down a vote of the same day by hand, neither counts until an officer has said which of the two does. Where there was no vote after all, `spec.taken` is `false` in a telling with a higher revision: the draft is then where it was before that vote, with the one of an earlier meeting where there was one, and the answer has `spec.taken` as `false` and `status.counts` as `false`. That is taken of a draft in any state, but for one that is in force, or that the repository has already, which is refused with `Finished`. A draft that everybody had agreed to goes back in review where it lacks a vote without this one.',
          security: [{ meetings: [] }],
          parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: { 'application/json': { schema: vote } } },
          responses: {
            200: { description: 'Known already: as it is written down', content: { 'application/json': { schema: vote } } },
            201: { description: 'Written down', content: { 'application/json': { schema: vote } } },
            ...errors,
          },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'AmendmentVote' },
        },
      },
      '/api/v1alpha1/settings': {
        get: {
          operationId: 'listSettings',
          summary: 'What a motion can change by a value alone',
          description: 'For the meetings service alone. Each number, amount, time, choice, or yes or no in the documents in force that can become another without anything being written, with what it is now. In the order of the documents.',
          security: [{ meetings: [] }],
          responses: { 200: { description: 'The settings', content: { 'application/json': { schema: listOf('Setting') } } }, ...errors },
          'x-kubernetes-action': 'list',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'Setting' },
        },
      },
      '/api/v1alpha1/decisions': {
        post: {
          operationId: 'createDecision',
          summary: 'What a meeting decided, to be carried out; or what it would change',
          description:
            'For the meetings service alone. A motion as it was adopted, and what it does to the documents: it changes a setting, or it is carried out by a draft, one that exists or a new one to write in. What a meeting decides once, as a purchase, a project, an event, or something in the motion’s own words, is kept in Meetings: it can only be asked here what that would go against. This service writes the draft and sends it for review, and nothing about what it takes is easier for it: the documents in force say that, a vote of everybody who votes is written down where they ask for one, and an officer puts it into force. Where nobody counted the votes, that is enough only where a majority is. With a higher `spec.revision` it takes the place of what was told before; with the same one, or a lower, nothing changes. Once it is in force, only `spec.corrected` changes what it did: the minutes put right at a later meeting, in a draft of its own, which takes no objection, or the votes that the change itself took, and changes nothing that the decision did not. Without `spec.vote` nothing is kept, and the answer is what it would change. The same goes for minutes that put it right before it is in force. Where the chair asked whether anybody objects and nobody did, everybody who was there counts as for it, and as many have to have been there as for any vote. Refused with `KeptInMeetings`; `WordForWord` where minutes would put right what is voted on in the words that were sent; `AnotherChange` where they would change something else; `MinutesApproved` where they were approved before, and this is of something else than they say; `NotInForce` where they were not approved, and nothing is in force that stays as it is; `NoSuchBody`, `UnknownSetting`, `Unfit` where the setting cannot have that value, `NothingInForce`, `KeptElsewhere` where it is kept in the organization’s repository, `Finished` where the draft is over or on its way, `NotFound` where there is no such draft, and `Conflict` where something changed at the same moment.',
          security: [{ meetings: [] }],
          requestBody: { required: true, content: { 'application/json': { schema: decision } } },
          responses: {
            200: { description: 'Known already: as it stands. Or, without a vote, what it would change', content: { 'application/json': { schema: decision } } },
            201: { description: 'Taken, with its draft', content: { 'application/json': { schema: decision } } },
            ...errors,
          },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'Decision' },
        },
      },
      '/api/v1alpha1/decisions/{uid}': {
        get: {
          operationId: 'readDecision',
          summary: 'How a decision stands now',
          description: 'For the meetings service alone, by the `spec.uid` it was told with.',
          security: [{ meetings: [] }],
          parameters: [{ name: 'uid', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'The decision', content: { 'application/json': { schema: decision } } }, ...errors },
          'x-kubernetes-action': 'get',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'Decision' },
        },
      },
      '/api/v1alpha1/decisions/{uid}/change': {
        get: {
          operationId: 'readDecisionChange',
          summary: 'All that a decision changed, or would, to be read as a whole',
          description: 'For the meetings service alone, for whoever is asked to approve the minutes: is this what you decided? The same as of an amendment, and of each time that minutes put it right since. Nothing is in it where nobody has written what carries it out.',
          security: [{ meetings: [] }],
          parameters: [{ name: 'uid', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'The change', content: { 'application/json': { schema: decisionChange } } }, ...errors },
          'x-kubernetes-action': 'get',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'DecisionChange' },
        },
      },
      '/api/v1alpha1/decisions/{uid}/approval': {
        post: {
          operationId: 'createDecisionApproval',
          summary: 'The minutes that have a decision were approved',
          description: 'For the meetings service alone, once for each decision in the minutes. Until then the pages say that they are not approved yet, and a later meeting can put it right with them. Told again, the one with the highest `spec.revision` counts, whenever it comes. Refused with `Invalid` where it is of no later meeting than the decision, or of one that is more than a day ahead.',
          security: [{ meetings: [] }],
          parameters: [{ name: 'uid', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: { 'application/json': { schema: approval } } },
          responses: { 200: { description: 'The decision, as it stands', content: { 'application/json': { schema: decision } } }, ...errors },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'DecisionApproval' },
        },
      },
      '/api/v1alpha1/policyreviews': {
        post: {
          operationId: 'createPolicyReview',
          summary: 'Ask a policy in force',
          description:
            'The facts go in `spec.facts`, and the answer comes back in `status`. A permission answers `allow`, and `reasons` for a no; a choice answers `outcome`, and its `authority` where that is a role; a statement answers its words and `terms`. A policy that goes by others is asked with what they have to know, or with what they would answer. With a fact `missing` the answer is no. `spec.policy` may be a standard policy’s name, such as `procedure.fairgarden.org/policies/membership`, which the policy that fills it answers; or a standard agreement’s, such as `finances.fairgarden.org/policies/fiscal-sponsorship-agreement`, with `spec.facts.clause` the standard one of its clauses fills, or that clause’s own id. With `spec.affiliate`, an affiliated organization’s id, what the policies in effect that bind it settle is used before anything in `spec.facts`, and is in `status.settled`. Where a policy it signed has changed since, it is asked as they last signed it, and `status.asSigned` says so. Nothing is kept.',
          security,
          requestBody: { required: true, content: { 'application/json': { schema: schemaOf(PolicyReview) } } },
          responses: { 200: { description: 'The review, answered', content: { 'application/json': { schema: ref('PolicyReview') } } }, ...errors },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'PolicyReview' },
        },
      },
      '/api/v1alpha1/keyrotations': {
        post: {
          operationId: 'createKeyRotation',
          summary: 'Replace the keys this service signs in to the id service with, before their time',
          description:
            'This site’s, or every site’s. The next is made when somebody next signs in, published for a day and then used; with `spec.retire`, for keys that may have leaked, they are gone at once. Authorized by `FG_OPERATOR_TOKEN`, each value of which works once.',
          security: [{ operator: [] }],
          requestBody: { required: true, content: { 'application/json': { schema: rotation } } },
          responses: {
            201: { description: 'Replaced, in `status.replaced`', content: { 'application/json': { schema: rotation } } },
            default: { description: 'An error', content: { 'application/json': { schema: statusSchema } } },
          },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'KeyRotation' },
        },
      },
      '/api/v1alpha1/signatures': {
        post: {
          operationId: 'createSignature',
          summary: 'Sign a policy that binds you, as an affiliated organization',
          description:
            'Sent by the affiliate’s own service once its members have agreed and somebody has signed for them. Authorized as when it reads the documents: by a request signed with the keys at its `/auth/jwks`, the same one as made `spec.signed`. A key that does not follow from the one it is known by is refused, with the reason `UnknownKey`, until an officer of each has confirmed it in person.',
          security: [{ affiliate: [] }],
          requestBody: { required: true, content: { 'application/json': { schema: signature } } },
          responses: {
            201: { description: 'Signed', content: { 'application/json': { schema: signature } } },
            default: { description: 'An error', content: { 'application/json': { schema: statusSchema } } },
          },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'procedure.fairgarden.org', version: 'v1alpha1', kind: 'Signature' },
        },
      },
      '/api/v1alpha1/policydrafts': {
        get: {
          operationId: 'listPolicyDrafts',
          summary: 'What there is for somebody to go on with, in a service that writes drafts for them',
          description:
            'Whether they let it, in `status.granted`, and where they do; the policy as it is in force, in `status.inForce`, or what others ask in `status.suggested` where there is none; and the drafts of it that are underway, once they do. Authorized by a token the service signs for this person and this policy.',
          security: [{ app: [] }],
          parameters: [{ name: 'standard', in: 'query', required: true, description: 'The policy, by the standard it fills.', schema: { type: 'string' } }],
          responses: { 200: { description: 'The drafts', content: { 'application/json': { schema: draftList } } }, default: { description: 'An error', content: { 'application/json': { schema: statusSchema } } } },
          'x-kubernetes-action': 'list',
          'x-kubernetes-group-version-kind': { group: 'policy.fairgarden.org', version: 'v1alpha1', kind: 'PolicyDraft' },
        },
        post: {
          operationId: 'createPolicyDraft',
          summary: 'Send what somebody put together in a service, as a draft of theirs',
          description:
            'It is sent for review like any other draft, and stays `open` where a check finds something wrong. `metadata.name` goes on with the one that is underway. `metadata.resourceVersion` is what it was written from, and where that has changed since it is refused with the reason `Conflict`. Refused with `NotGranted` where they have not let the service, and `NotTheirs` where the documents leave it to somebody else. The token has the digest of the body.',
          security: [{ app: [] }],
          requestBody: { required: true, content: { 'application/json': { schema: draft } } },
          responses: {
            200: { description: 'The draft that was underway, changed', content: { 'application/json': { schema: draft } } },
            201: { description: 'A new draft', content: { 'application/json': { schema: draft } } },
            default: { description: 'An error', content: { 'application/json': { schema: statusSchema } } },
          },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'policy.fairgarden.org', version: 'v1alpha1', kind: 'PolicyDraft' },
        },
      },
      '/api/v1alpha1/securityevents': {
        post: {
          operationId: 'createSecurityEvent',
          summary: 'Say what has changed of somebody',
          description:
            'For the other services of the site. A security event token as the OpenID Shared Signals Framework has them, pushed as RFC 8935 says. From the members service, signed with the keys it publishes at its `/auth/jwks`: CAEP’s `session-revoked`, about one person, where what they are to the organization has changed. Any session they have from before is over, and they are told anew who they are here as they sign in. From the id service, signed with its own keys: the same, about one person or one sign-in of theirs; and CAEP’s `token-claims-change`, with what they let this service know now. An event of another kind is taken, and nothing comes of it.',
          security: [],
          requestBody: { required: true, content: { 'application/secevent+jwt': { schema: { type: 'string' } } } },
          responses: {
            202: { description: 'Taken' },
            400: { description: 'Not an event of this site’s, as `err` says', content: { 'application/json': { schema: { type: 'object', required: ['err'], properties: { err: { type: 'string' }, description: { type: 'string' } } } } } },
            503: { description: 'It could not be checked, or kept, just now: send it again' },
          },
        },
      },
      '/api/v1alpha1/policydeliveries': {
        post: {
          operationId: 'createPolicyDelivery',
          summary: 'Ask that every service be told what is in force',
          description:
            'For a service that was just deployed, or has missed something: it is told at its own `/api/v1alpha1/policydeliveries`, in a request signed with the keys at `/auth/jwks`, and answers what it has. Whoever asks learns nothing here, and nobody is told again within ten seconds.',
          security: [],
          requestBody: { content: { 'application/json': { schema: delivery } } },
          responses: { 202: { description: 'They will be told', content: { 'application/json': { schema: delivery } } } },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'policy.fairgarden.org', version: 'v1alpha1', kind: 'PolicyDelivery' },
        },
      },
      '/api/v1alpha1/policybundles': {
        post: {
          operationId: 'createPolicyBundle',
          summary: 'The policy a service was told of, built into the one it was deployed with',
          description:
            'Authorized by the token of the delivery itself. `deployed` is what the service was deployed with, and each `only` a package whose decisions it asks. The answer has `delivered`, which says what it is; `minified`, with only those; and `whole`. The last two are left out where nothing is in force that it was not deployed with.',
          security: [{ delivery: [] }],
          requestBody: {
            required: true,
            content: { 'multipart/form-data': { schema: { type: 'object', required: ['deployed', 'only'], properties: { deployed: { type: 'string', format: 'binary' }, only: { type: 'array', items: { type: 'string' } } } } } },
          },
          responses: {
            200: {
              description: 'The policy',
              content: { 'multipart/form-data': { schema: { type: 'object', required: ['delivered'], properties: { delivered: { type: 'string' }, minified: { type: 'string', format: 'binary' }, whole: { type: 'string', format: 'binary' } } } } },
            },
            default: { description: 'An error', content: { 'application/json': { schema: statusSchema } } },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        delivery: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'The token this service sent with a PolicyDelivery, for five minutes.' },
        app: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'A token that one of the group’s services signs for this one, with a key it publishes: for one person and one policy, for a few minutes.' },
        affiliate: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'A token an affiliated organization’s service signs for this one, with a key it publishes, for a few minutes.' },
        meetings: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'A token of type `fg-amendment+jwt` for amendments, and `fg-decision+jwt` for settings and decisions, that the site’s meetings service signs for this one, with a key it publishes, for two minutes. Its `digest` is the SHA-256 of the body, or where there is none, of what comes after `/api/v1alpha1/` in the address.' },
        operator: {
          type: 'http',
          scheme: 'bearer',
          description: 'The deployment’s `FG_OPERATOR_TOKEN`: a random value set by whoever runs it, which works once.',
        },
        service: {
          type: 'http',
          scheme: 'bearer',
          description: 'The deployment’s `FG_PROCEDURE_API_TOKEN`, for another service.',
        },
        session: { type: 'apiKey', in: 'cookie', name: 'fg_procedure_session', description: 'A member who is signed in here.' },
      },
      schemas: {
        Policy: object('Policy', schemaOf(Policy), {
          text: { type: 'string', description: 'What it says, in plain English.' },
          rego: { type: 'string', description: 'The same, as it is run.' },
          decision: { type: 'string', description: 'Where an OPA server running the bundle answers it.' },
          needs: {
            type: 'array',
            description: 'Everything that has to be known for an answer: for it, and for every policy it goes by.',
            items: { type: 'object', properties: { fact: { type: 'string' }, policy: { type: 'string', description: 'The policy that asks for it.' }, required: { type: 'boolean' } } },
          },
          policies: { type: 'array', items: { type: 'string' }, description: 'Every policy an answer takes, the ones that others go by first.' },
          terms: { type: 'object', description: 'What it settles, by name: a number of days, a month, a share of the votes.' },
          workedOut: { type: 'boolean', description: 'Put together from the rest of the documents, as `who-does-what` is.' },
          place: { enum: ['bylaws', 'pnp', null] },
          procedures: { type: 'array', items: { type: 'string' } },
        }),
        Procedure: object('Procedure', schemaOf(Procedure)),
        Handbook: object('Handbook', schemaOf(Handbook)),
        Position: object('Position', {
          type: 'object',
          properties: {
            title: { type: 'string' },
            duties: { type: 'string' },
            chosen: { enum: ['elected', 'appointed', 'volunteers'] },
            on: { type: 'array', items: { type: 'string' }, description: '`officers`, `board`, `executive`, or `committee:` and its name.' },
            signs: { type: 'boolean', description: 'Signs for the organization.' },
          },
        }),
        Committee: object('Committee', { type: 'object', properties: { title: { type: 'string' }, of: { enum: ['organization', 'member', 'board'] }, taskForce: { type: 'boolean' }, reportsBy: { type: 'string', format: 'date' }, purpose: { type: 'string' }, handles: { type: 'array', items: { type: 'string' } }, joining: { enum: [...JOINING], description: 'How somebody joins it: by themselves, by asking its head, or by its vote. Left out where the documents don’t say.' }, meets: { ...schemaOf(CommitteeDay), description: 'Its regular meeting, which whoever is on it comes to: every other month starts in January, `quarterly` is January, April, July, and October, and `yearly` is January. With `months`, it meets in those, whatever `often` says. Left out where the documents name no day.' } } }, {
          positions: { type: 'array', items: { type: 'string' } },
          chapters: { type: 'array', items: { type: 'string' } },
        }),
        Revision: object('Revision', {
          type: 'object',
          properties: { version: { type: 'integer' }, sha256: { type: 'string' } },
        }),
        Amendment: object('Amendment', undefined, {
          ...amendment,
          texts: { type: 'array', items: schemaOf(AmendedText), description: 'Every text it changes, as it reads. `before` is null for one that is new, and `after` for one that goes. With the first article of the bylaws comes how they change from then on, in a sentence, whether or not anybody changed the numbers.' },
        }),
        Setting: object('Setting', undefined, {
          policy: { type: 'string', description: 'The policy it is in.' },
          title: { type: 'string', description: 'What that is called.' },
          label: { type: 'string', description: 'Which of its values it is, in words.' },
          type: { enum: [...SETTING_KINDS] },
          value: { type: ['number', 'string', 'boolean'], description: 'What it is now: of a choice its id, and of a time as `18:30`.' },
          unit: { type: 'string', description: 'What a number is of.' },
          choices: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, label: { type: 'string' } } } },
          least: { type: 'number' },
          most: { type: 'number' },
          whole: { type: 'boolean', description: 'Only a whole number will do.' },
          line: { enum: ['income', 'expense'], description: 'Of a line of a budget: which way its money goes.' },
          ...wordsAsked,
          heldTo,
          url: { type: 'string', format: 'uri' },
        }),
        PolicyReview: object('PolicyReview', schemaOf(PolicyReview.shape.spec), {
          allow: { type: 'boolean' },
          reasons: { type: 'object', additionalProperties: { type: 'string' } },
          outcome: { type: ['string', 'null'] },
          label: { type: ['string', 'null'] },
          authority: {
            type: ['string', 'null'],
            description: 'The role that an outcome is: `membership`, `officers`, `board`, `executive`, `position:` or `committee:` and its name; or `policy:` and the one that says whose it is.',
          },
          statement: { type: 'string', description: 'What there is to keep to, for a policy that decides nothing.' },
          terms: { type: 'object', description: 'What it settles besides, by name.' },
          policies: { type: 'array', items: { type: 'object' }, description: 'What each policy it went by answered on the way.' },
          settled: { type: 'object', description: 'What the policies that bind `spec.affiliate` settle of what it asks, by each fact’s id.' },
          asSigned: { type: 'object', description: 'Each policy that was asked as `spec.affiliate` last signed it, where it has changed since, by its id: `on`, the day they did, and `asOf`, the moment the documents were read as of.' },
          missing: { type: 'array', items: { type: 'string' } },
          revision: { type: 'string' },
          version: { type: 'integer' },
          evaluationTimestamp: { type: 'string', format: 'date-time' },
        }),
      },
    },
  }
}
