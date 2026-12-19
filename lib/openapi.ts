import { z } from 'zod'
import { API_VERSION, PolicyReview } from './api.ts'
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
  const read = (operationId: string, summary: string, schema: unknown, named = false) => ({
    get: {
      operationId,
      summary,
      security,
      ...(named ? { parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }] } : {}),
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
      '/api/v1alpha1/handbooks/{name}': read('readHandbook', 'The documents whole, by the number of a version or `current`', ref('Handbook'), true),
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
            'The facts go in `spec.facts`, and the answer comes back in `status`. A permission answers `allow`, and `reasons` for a no; a choice answers `outcome`, and its `authority` where that is a role; a statement answers its words and `terms`. A policy that goes by others is asked with what they have to know, or with what they would answer. With a fact `missing` the answer is no. `spec.policy` may be a standard policy’s name, such as `procedure.fairgarden.org/policies/membership`, which the policy that fills it answers; or a standard agreement’s, such as `finances.fairgarden.org/policies/fiscal-sponsorship-agreement`, with `spec.facts.clause` the standard one of its clauses fills, or that clause’s own id. Nothing is kept.',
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
    },
    components: {
      securitySchemes: {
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
        session: { type: 'apiKey', in: 'cookie', name: 'fg_procedure_session', description: 'Someone signed in here.' },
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
          },
        }),
        Committee: object('Committee', { type: 'object', properties: { title: { type: 'string' }, of: { enum: ['organization', 'board'] }, purpose: { type: 'string' }, handles: { type: 'array', items: { type: 'string' } } } }, {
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
          missing: { type: 'array', items: { type: 'string' } },
          revision: { type: 'string' },
          version: { type: 'integer' },
          evaluationTimestamp: { type: 'string', format: 'date-time' },
        }),
      },
    },
  }
}
