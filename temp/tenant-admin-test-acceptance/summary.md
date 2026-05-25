# Test Tenant Admin Acceptance

- baseUrl: https://test.legalcoop.cn
- sampleBoundaryCaseId: CASE-8ZZMUZV7
- fixtureCaseId: CASE-8R2P8XR3

## Role Matrix
- TEAM_ADMIN platform tenants blocked: 401
- TEAM_ADMIN tenant case detail allowed: 200
- TEAM_LEAD roles/full blocked: 403
- TEAM_LEAD data-boundaries blocked: 403
- TEAM_LEAD audit-trail blocked: 403
- MEMBER boundary case blocked: 404
- CROSS_TENANT boundary case blocked: 404
- PLATFORM_ADMIN platform tenants allowed: 200

## High Risk Actions
- member change add/update/remove: 200/500/200
- case close: 200
- archive finalize: 200
- role boundary save: 400
- case export: 200
- cleanup delete: 200
