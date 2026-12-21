# JWT and Account-Isolation Test Specification

**Base URL:** `https://api.eventhub.rahulshettyacademy.com/api`  
**Source of truth:** `docs/api-test-plan.md`, `docs/api-endpoints.md`

## Purpose

Verify Bearer JWT behavior, per-user data isolation, and the discrepancy between Swagger-declared authentication and runtime behavior. Use two registered users, `User A` and `User B`, for controlled cross-user checks.

**Tags:** `@smoke`, `@regression`

## Security setup

- Register or reuse `User A` and `User B`
- Generate one valid JWT for each user
- Use unique, timestamped emails
- Store passwords and tokens in environment variables or Playwright fixtures, never in test source or snapshots
- Create test events and bookings only under `User A` where possible

## JWT-01 — `/auth/me` positive contract

**Tag:** `@smoke`

**Request**

- `GET /auth/me`
- Header: `Authorization: Bearer <User A token>`

**Assertions**

- `200 OK`
- `success === true`
- `user.userId` identifies `User A`
- `user.email === User A email`

**Contract note**

Do not validate `/auth/me` using `user.id`; this endpoint's Swagger schema defines `user.userId`. `user.id` belongs to the register/login response contract.

## JWT-02 — `/auth/me` negative contract

**Tag:** `@regression`

**Cases**

- Missing Bearer header
- `Bearer invalid`
- Truncated valid token
- Random malformed authorization value

**Assertions**

- Swagger declares `401 Unauthorized`
- `success === false`
- `error === "Unauthorized"`
- No user identity is returned

## JWT-03 — Verify Event auth ambiguity

**Tag:** `@regression`

**Requests**

Run the same owned mutation with:

- No authorization header
- `Authorization: Bearer <User A token>`
- `Authorization: Bearer <User B token>`
- `Authorization: Bearer invalid`

**Assertions**

- Record status and response for every request
- Swagger does not declare auth for Events, so do not assume `401`
- Confirm whether a valid token is required and whether token ownership affects access
- Verify `User B` cannot update or delete `User A`'s event if runtime isolation is enforced
- Any permitted public behavior must be documented as such and must not permit cross-account mutation

## JWT-04 — Verify Booking auth ambiguity

**Tag:** `@regression`

**Requests**

Run controlled booking reads and cancellation with:

- No authorization header
- `Authorization: Bearer <User A token>`
- `Authorization: Bearer <User B token>`
- `Authorization: Bearer invalid`

**Assertions**

- Record status and response for every request
- Swagger does not declare auth for Bookings, so do not assume `401`
- Confirm whether valid Bearer tokens scope list, detail, and cancellation operations
- Verify `User B` cannot read or cancel `User A`'s booking if account isolation is enforced
- Verify successful cancellation restores available seats only once

## JWT-05 — Cross-user event isolation

**Tag:** `@regression`

**Setup**

- Create an event under `User A`

**Cases**

1. `User A` reads, updates, or deletes the event
2. `User B` attempts to read, update, or delete the event
3. No-token request attempts to read or mutate the event

**Assertions**

- No cross-user mutation succeeds
- If runtime isolation hides records, the response may be `404 Not Found`
- If runtime isolation denies access, use the runtime-confirmed authorization status
- Do not assert `401` unless observed
- Cleanup remains owned by `User A`

## JWT-06 — Cross-user booking isolation

**Tag:** `@regression`

**Setup**

- Create an event and booking under `User A`

**Cases**

1. `User A` reads or cancels the booking
2. `User B` attempts to read or cancel the booking
3. No-token request attempts to read or cancel the booking

**Assertions**

- No cross-user read or cancellation succeeds if account isolation is enforced
- Missing or hidden booking may return `404 Not Found`
- Runtime-confirmed authorization responses are acceptable if documented by the server
- Cancellation by `User A` restores available seats atomically

## JWT-07 — Fresh token and ambiguity scope

**Tag:** `@regression`

**Assertions**

- A freshly logged-in token works for `/auth/me`
- Invalid or missing tokens fail `/auth/me` as `401`
- Revocation and refresh are out of scope because Swagger does not document them
- Token behavior for Events and Bookings must be described from observed runtime behavior, not inferred solely from `/auth/me`

## Cleanup and failure handling

- Cancel only owned bookings
- Delete only owned events after associated bookings are cleared
- Continue cleanup after assertion failures where ownership and state are known
- Never attempt cross-user cleanup as a way to verify isolation
- Record endpoint, method, status, authorization mode, account, and response summary for runtime ambiguity findings
