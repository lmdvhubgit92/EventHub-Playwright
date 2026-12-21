# EventHub API Test Plan

## 1. Overview & Objectives
- **Project:** EventHub API Test Automation (`EventHub_Playwright`)
- **Target API Base URL:** `https://api.eventhub.rahulshettyacademy.com`
- **API Documentation (Swagger):** `https://api.eventhub.rahulshettyacademy.com/api/docs/`
- **Primary Tooling:** Playwright (`APIRequestContext`) + TypeScript (with planned Postman/Newman secondary smoke execution in CI/CD)
- **Agentic Workflow:**
  - **Planner:** Refine endpoints, schemas, and edge cases directly from Swagger.
  - **Generator:** Implement typed API specs under `tests/api/`.
  - **Healer:** Diagnose and stabilize flaky assertions, payload mismatches, or environment errors.

## 2. Scope

### In Scope
- Authentication and authorization token handling (`POST` login/auth endpoints, protected routes without token, invalid/expired token).
- Core resource CRUD lifecycle (`GET`, `POST`, `PUT`/`PATCH`, `DELETE`) for events and bookings/registrations exposed in Swagger.
- HTTP status code validation (`200`, `201`, `204`, `400`, `401`, `403`, `404`).
- Response contract/schema checks (required fields, data types, JSON content-type headers).
- Negative and boundary scenarios (non-existent IDs, missing required fields, malformed payloads).

### Out of Scope (Current Iteration)
- UI end-to-end browser verification (covered in separate portfolio repo).
- Performance/load/stress testing.
- Visual regression testing.

## 3. Environment & Test Data Strategy
- **Configuration:** Environment variables loaded via `.env` (never committed):
  - `API_BASE_URL`
  - `TEST_USER_EMAIL`
  - `TEST_USER_PASSWORD`
- **Data Isolation:** Use unique/timestamped values for created records and clean up test data via `DELETE` in `afterAll` / `afterEach` where supported by the API.
- **No Hardcoded Secrets:** Pass credentials and tokens through environment variables or GitHub Secrets in CI.

## 4. Test Matrix & Priorities

| ID | Area | Method & Endpoint | Scenario | Expected Result | Tag |
| :--- | :--- | :--- | :--- | :--- | :--- |
| API-01 | Health / Events | `GET /<events-endpoint>` | Retrieve public list of events | `200 OK`, valid JSON array/object structure | `@smoke` |
| API-02 | Events | `GET /<events-endpoint>/:id` | Retrieve an existing event by valid ID | `200 OK`, matching ID and required fields | `@smoke` |
| API-03 | Events | `GET /<events-endpoint>/:id` | Retrieve event with non-existent ID | `404 Not Found` | `@regression` |
| API-04 | Auth | `POST /<login-endpoint>` | Authenticate with valid credentials | `200 OK`, returns valid auth token | `@smoke` |
| API-05 | Auth | `POST /<login-endpoint>` | Authenticate with invalid password | `401 Unauthorized` (or documented `400`) | `@regression` |
| API-06 | Auth | `POST /<login-endpoint>` | Authenticate with missing required fields | `400 Bad Request` / `422` | `@regression` |
| API-07 | Protected CRUD | `POST /<resource-endpoint>` | Create resource without auth token | `401 Unauthorized` | `@regression` |
| API-08 | Protected CRUD | `POST /<resource-endpoint>` | Create resource with valid token & payload | `201 Created`, returns created record ID | `@smoke` |
| API-09 | Protected CRUD | `PUT/PATCH /<resource-endpoint>/:id` | Update existing resource | `200 OK`, updated fields persisted | `@regression` |
| API-10 | Protected CRUD | `DELETE /<resource-endpoint>/:id` | Delete created test resource | `200 OK` or `204 No Content` | `@regression` |

*(Planner agent note: replace `<...>` endpoint placeholders with exact paths, request bodies, and response schemas verified from the EventHub Swagger documentation.)*

## 5. Risk Matrix & Mitigations

| Risk | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| Shared public sandbox data mutation | High | Medium | Create isolated records with unique identifiers and clean up after tests |
| Auth token expiration or rate limits | Medium | Medium | Generate fresh tokens per test run/fixture and avoid excessive parallel writes |
| External API downtime or latency in CI | Low-Medium | High | Configure reasonable request timeouts and retry only transient network failures |
| Schema drift in demo API | Low | Medium | Validate required contract fields rather than brittle full-object snapshots |

## 6. Execution Commands
- All API tests: `npm run test:api`
- Smoke suite: `npm run test:api:smoke`
- Regression suite: `npx playwright test --grep @regression`
- Type check: `npm run typecheck`
- Lint & format: `npm run lint` / `npm run format`

## 7. Next Steps (Backlog)
- Export Postman collection v2.1 and environment (`postman/`) with no hardcoded secrets.
- Add Newman CLI smoke run to GitHub Actions workflow.
- Add JSON Schema validation (e.g., `ajv` or `zod`) for critical endpoints.