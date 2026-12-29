# EventHub API Test Plan

## 1. Overview & Objectives
- **Project:** EventHub API Test Automation (`EventHub_Playwright`)
- **Target API Base URL:** `https://api.eventhub.rahulshettyacademy.com/api`
- **API Documentation (Swagger):** `https://api.eventhub.rahulshettyacademy.com/api/docs/`
- **Primary Tooling:** Playwright (`APIRequestContext`) + TypeScript (with planned Postman/Newman secondary smoke execution in CI/CD)
- **Agentic Workflow:**
  - **Planner:** Use `docs/api-endpoints.md` and Swagger for exact endpoints, schemas, and edge cases.
  - **Generator:** Implement typed API specs under `tests/api/`.
  - **Healer:** Diagnose and stabilize flaky assertions, payload mismatches, or environment errors.

## 2. Scope

### In Scope
- Authentication and authorization token handling: `POST /auth/register`, `POST /auth/login`, and Bearer-protected `GET /auth/me` with missing, malformed, and invalid tokens.
- Core resource lifecycle: event listing/detail/create/update/delete and booking listing/create/detail-by-ID/detail-by-reference/cancel.
- Runtime verification of whether Events and Bookings enforce the Bearer JWT header despite Swagger not declaring auth requirements.
- HTTP status code validation for documented success, validation, not-found, unauthorized, and server-error responses.
- Response contract/schema checks (required fields, data types, JSON content-type headers).
- Negative and boundary scenarios (non-existent IDs/references, missing required fields, malformed payloads, seat limits, and pagination limits).
- Isolation checks that each registered user's events and bookings remain private to that account.

### Out of Scope (Current Iteration)
- UI end-to-end browser verification (covered in separate portfolio repo).
- Performance/load/stress testing.
- Visual regression testing.
- Testing token refresh or revocation behavior, because Swagger does not document refresh or revocation endpoints.
- Cross-user data mutation where runtime isolation or test credentials cannot be established safely.

## 3. Environment & Test Data Strategy
- **Configuration:** Environment variables loaded via `.env` (never committed):
  - `API_BASE_URL=https://api.eventhub.rahulshettyacademy.com/api`
  - `TEST_USER_EMAIL`
  - `TEST_USER_PASSWORD`
- **Test Users:** Register or reuse two isolated users when isolation behavior must be compared. Use unique/timestamped emails and passwords of at least 6 characters.
- **Data Isolation:** The registered-user sandbox is expected to isolate events and bookings per account. Create records only under their owning test user, verify negative cross-user access where runtime behavior allows it, and clean up test data through supported delete/cancel endpoints.
- **Payloads:** Event creation requires `title`, `category`, `venue`, `city`, `eventDate`, `price`, and `totalSeats`; booking creation requires `eventId`, `customerName`, `customerEmail`, `customerPhone`, and `quantity` from 1 through 10.
- **No Hardcoded Secrets:** Pass credentials and tokens through environment variables or GitHub Secrets in CI.
- **Authentication Ambiguity:** Assert the Swagger-declared `401 Unauthorized` behavior for `GET /auth/me`. For Events and Bookings, run controlled negative cases with and without Bearer tokens and accept only the behavior confirmed by runtime plus Swagger; do not assume undeclared auth requirements.

## 4. Test Matrix & Priorities

| ID | Area | Method & Endpoint | Scenario | Expected Result | Tag |
| :--- | :--- | :--- | :--- | :--- | :--- |
| API-01 | Auth | `POST /auth/register` | Register with unique valid email and password (minimum 6 characters) | `201 Created`; `success`, JWT `token`, and `user.id`/`user.email` | `@smoke` |
| API-02 | Auth | `POST /auth/register` | Register with invalid email, short password, or existing email | `400 Bad Request`; `success=false`, `error`, and optional `details` | `@regression` |
| API-03 | Auth | `POST /auth/login` | Log in with valid credentials | `200 OK`; `success`, JWT `token`, and `user.id`/`user.email` | `@smoke` |
| API-04 | Auth | `POST /auth/login` | Log in with wrong password or invalid/missing fields | Documented `400 Bad Request` for invalid credentials/validation | `@regression` |
| API-05 | Auth | `POST /auth/login` | Log in with an unregistered email | `404 Not Found`; `success=false` and `error="User not found"` | `@regression` |
| API-06 | Auth | `GET /auth/me` | Send a valid Bearer JWT | `200 OK`; `success` and `user.userId`/`user.email` | `@smoke` |
| API-07 | Auth | `GET /auth/me` | Send no token or malformed/invalid token | `401 Unauthorized`; `success=false` and `error="Unauthorized"` | `@regression` |
| API-08 | Events | `GET /events?category=Conference&city=Bangalore&search=summit&page=1&limit=10` | Filter and paginate events | `200 OK`; `success`, `data[]`, and `pagination` | `@smoke` |
| API-09 | Events | `GET /events/{id}` | Retrieve an existing event ID | `200 OK`; `success` and event in `data` | `@smoke` |
| API-10 | Events | `GET /events/{id}` | Retrieve a non-existent event ID | `404 Not Found`; `success=false` and `error` | `@regression` |
| API-11 | Events | `POST /events` | Create event with valid required payload and optional description/imageUrl | `201 Created`; created event in `data` and `message`; `availableSeats=totalSeats` | `@smoke` |
| API-12 | Events | `POST /events` | Create event with missing fields or invalid values | `400 Bad Request`; validation `success=false`, `error`, and `details` | `@regression` |
| API-13 | Events | `PUT /events/{id}` | Update event using full required `CreateEventInput` payload | `200 OK`; updated event in `data` and `message` | `@regression` |
| API-14 | Events | `PUT /events/{id}` | Update a non-existent ID | `404 Not Found`; `success=false` and `error` | `@regression` |
| API-15 | Events | `DELETE /events/{id}` | Delete an owned event with no cleanup dependencies | `200 OK`; `success` and `message` | `@smoke` |
| API-16 | Events | `DELETE /events/{id}` | Delete a non-existent or other-user event when isolation permits negative verification | `404 Not Found` or runtime-confirmed authorization result; no successful cross-user mutation | `@regression` |
| API-17 | Events auth ambiguity | Event mutations with and without Bearer token | Runtime-confirm authorization behavior; Swagger does not declare auth, so do not assert a fixed status beyond observed behavior and isolation rules | `@regression` |
| API-18 | Bookings | `GET /bookings?eventId={id}&status=confirmed&page=1&limit=10` | Filter and paginate confirmed bookings | `200 OK`; `success`, `data[]` with event details, and `pagination` | `@smoke` |
| API-19 | Bookings | `POST /bookings` | Create with valid event ID, customer fields, and quantity 1-10 | `201 Created`; booking in `data`, unique `EVT-...` reference, and updated seat count | `@smoke` |
| API-20 | Bookings | `POST /bookings` | Request quantity above 10, quantity 0, malformed email/phone, or missing fields | `400 Bad Request`; validation `details` or insufficient-seat `error` | `@regression` |
| API-21 | Bookings | `POST /bookings` | Create for an unavailable event ID or exceed available seats | `404 Not Found` for event missing; `400 Bad Request` for insufficient seats | `@regression` |
| API-22 | Bookings | `GET /bookings/{id}` | Retrieve an existing booking ID | `200 OK`; `success` and booking in `data` | `@smoke` |
| API-23 | Bookings | `GET /bookings/ref/{ref}` | Retrieve an existing `EVT-...` reference | `200 OK`; `success` and booking in `data` | `@smoke` |
| API-24 | Bookings | `GET /bookings/{id}` and `GET /bookings/ref/{ref}` | Retrieve non-existent ID/reference | `404 Not Found`; `success=false` and `error` | `@regression` |
| API-25 | Bookings | `DELETE /bookings/{id}` | Cancel an existing owned booking | `200 OK`; `success` and `message`; seats restored atomically | `@smoke` |
| API-26 | Bookings | `DELETE /bookings/{id}` | Cancel a non-existent or other-user booking | `404 Not Found` or runtime-confirmed authorization result; no successful cross-user mutation | `@regression` |
| API-27 | Bookings auth ambiguity | Booking operations with and without Bearer token | Runtime-confirm authorization and account isolation; Swagger does not declare auth, so verify observed behavior rather than assuming `401` | `@regression` |
| API-28 | Events | `GET /events?search={title}` | List events as another user | Owner sees the event; other user does not | `@regression` |
| API-29 | Bookings | `GET /bookings?eventId={id}` | List bookings as another user | Owner sees the booking; other user does not | `@regression` |
| API-30 | Bookings | `POST /bookings` | Book several seats at a known price | `totalPrice` equals price × quantity | `@regression` |
| API-31 | Bookings | `POST /bookings` | Book another user's event | `404 Not Found`; available seats unchanged | `@regression` |
| API-32 | Bookings | `GET /bookings/ref/{ref}` | Read another user's booking by reference | `403 Forbidden` (runtime-confirmed); no booking data | `@regression` |
| API-33 | Bookings | `DELETE /events/{id}` | Delete an event that has a booking | `200 OK`; the booking then returns `404 Not Found` | `@regression` |
| API-34 | Events | `GET /events` | Filter by category and by city | Only matching events are returned | `@regression` |

## 5. Risk Matrix & Mitigations

| Risk | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| Cross-user or shared-sandbox data mutation | Medium | High | Use separate registered users, unique test data, account-scoped assertions, and cleanup only after ownership is established |
| Swagger omits auth requirements for Events/Bookings | High | Medium | Run controlled positive/negative runtime probes with and without Bearer tokens; document observed behavior and avoid hard-coded assumptions |
| Swagger documents only `GET /auth/me` as Bearer-protected | Medium | Medium | Never infer auth for `/auth/register` and `/auth/login`; test the exact token contract and documented `401` on `/auth/me` |
| Missing JWT revocation/refresh behavior | Medium | Medium | Test fresh login tokens and missing/invalid tokens only; keep revocation/refresh out of scope unless the API changes |
| Seat and booking state race conditions | Medium | High | Use low-volume owned test events and verify quantity, available seats, booking total, cancellation restoration, and atomic behavior |
| Event delete cascade affecting bookings | Medium | High | Never delete shared or unknown events; clean up owned bookings first and isolate event lifecycle tests |
| External API downtime or latency in CI | Low-Medium | High | Configure request timeouts and bounded retries, prefer smoke tests for reads, and fail with endpoint/status/payload diagnostics |
| Sandbox data or schema drift | Medium | Medium | Validate required contract fields and documented status codes rather than brittle full-object snapshots; add runtime probes for ambiguous auth |
| Parallel tests sharing account state | High | Medium | Serialize mutations or partition test users/resources, use timestamps, and prevent shared IDs from being asserted by multiple workers |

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