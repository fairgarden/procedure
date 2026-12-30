// Kubernetes-style discovery: every resource, and the verbs each takes.
const resource = (name: string, singularName: string, kind: string, verbs: string[]) => ({
  name,
  singularName,
  namespaced: false,
  group: 'procedure.fairgarden.org',
  version: 'v1alpha1',
  kind,
  verbs,
})

export const GET = () =>
  Response.json({
    apiVersion: 'v1',
    kind: 'APIResourceList',
    groupVersion: 'procedure.fairgarden.org/v1alpha1',
    resources: [
      resource('policies', 'policy', 'Policy', ['get', 'list']),
      resource('procedures', 'procedure', 'Procedure', ['get', 'list']),
      resource('positions', 'position', 'Position', ['get', 'list']),
      resource('committees', 'committee', 'Committee', ['get', 'list']),
      resource('handbooks', 'handbook', 'Handbook', ['get']),
      resource('revisions', 'revision', 'Revision', ['get', 'list']),
      resource('amendments', 'amendment', 'Amendment', ['get', 'list']),
      resource('amendments/change', '', 'AmendmentChange', ['get']),
      resource('amendments/votes', '', 'AmendmentVote', ['create']),
      resource('settings', 'setting', 'Setting', ['list']),
      resource('decisions', 'decision', 'Decision', ['get', 'create']),
      resource('decisions/change', '', 'DecisionChange', ['get']),
      resource('decisions/approval', '', 'DecisionApproval', ['create']),
      resource('policyreviews', 'policyreview', 'PolicyReview', ['create']),
      resource('policybundles', 'policybundle', 'PolicyBundle', ['create']),
      { ...resource('policydeliveries', 'policydelivery', 'PolicyDelivery', ['create']), group: 'policy.fairgarden.org' },
      { ...resource('policydrafts', 'policydraft', 'PolicyDraft', ['list', 'create']), group: 'policy.fairgarden.org' },
      resource('signatures', 'signature', 'Signature', ['create']),
      resource('keyrotations', 'keyrotation', 'KeyRotation', ['create']),
    ],
  })
