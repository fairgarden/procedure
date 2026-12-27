import { z } from 'zod'
import { API_VERSION, PolicyReview } from './api.ts'
import { SentDraft } from './apps.ts'
import { Handbook, Policy, Procedure } from './handbook/model.ts'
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

const object = (kind: string, spec: unknown, status?: unknown) => ({
  type: 'object',
  properties: {
    apiVersion: { const: API_VERSION },
    kind: { const: kind },
    metadata: { type: 'object', properties: { name: { type: 'string' } } },
    spec,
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
        Committee: object('Committee', { type: 'object', properties: { title: { type: 'string' }, of: { enum: ['organization', 'member', 'board'] }, taskForce: { type: 'boolean' }, reportsBy: { type: 'string', format: 'date' }, purpose: { type: 'string' }, handles: { type: 'array', items: { type: 'string' } } } }, {
          positions: { type: 'array', items: { type: 'string' } },
          chapters: { type: 'array', items: { type: 'string' } },
        }),
        Revision: object('Revision', {
          type: 'object',
          properties: { version: { type: 'integer' }, sha256: { type: 'string' } },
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
