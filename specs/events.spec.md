# Events API Test Specification

**Base URL:** `https://api.eventhub.rahulshettyacademy.com/api`  
**Source of truth:** `docs/api-test-plan.md`, `docs/api-endpoints.md`

## API-08 — List and filter events

**Tag:** `@smoke`

**Request**

- `GET /events`
- Query parameters:
  - `category=Conference`
  - `city=Bangalore`
  - `search=summit`
  - `page=1`
  - `limit=10`
- Authentication: not declared in Swagger

**Assertions**

- Status: `200 OK`
- `success === true`
- `data` is an array
- `pagination` contains `total`, `page`, `limit`, and `totalPages`
- Each returned event can contain `id`, `title`, `description`, `category`, `venue`, `city`, `eventDate`, `price`, `totalSeats`, `availableSeats`, `imageUrl`, `createdAt`, and `updatedAt`

## API-09 — Get an existing event

**Tag:** `@smoke`

**Request**

- `GET /events/{id}`
- Authentication: not declared in Swagger

**Assertions**

- Status: `200 OK`
- `success === true`
- `data.id` equals the requested event ID
- Required event fields have the types documented by Swagger

## API-10 — Reject a missing event

**Tag:** `@regression`

**Request**

- `GET /events/{id}` using a non-existent integer ID
- Authentication: not declared in Swagger

**Assertions**

- Status: `404 Not Found`
- `success === false`
- `error` is a non-empty string

## API-11 — Create a valid event

**Tag:** `@smoke`

**Request**

- `POST /events`
- Authentication: not declared in Swagger
- Body:
  ```json
  {
    "title": "Tech Summit {timestamp}",
    "description": "A premier technology conference.",
    "category": "Conference",
    "venue": "Bangalore International Centre",
    "city": "Bangalore",
    "eventDate": "2026-06-15T09:00:00.000Z",
    "price": 1500,
    "totalSeats": 500,
    "imageUrl": "https://example.com/banner.jpg"
  }
  ```

**Assertions**

- Status: `201 Created`
- `success === true`
- `data.id` is an integer
- `data.availableSeats === data.totalSeats`
- `message` is a non-empty string

## API-12 — Reject invalid event creation

**Tag:** `@regression`

**Cases**

- Missing `title`
- Missing `category`
- Missing `venue`
- Missing `city`
- Missing `eventDate`
- Missing `price`
- Missing `totalSeats`
- Invalid or malformed values

**Request**

- `POST /events`

**Assertions**

- Status: `400 Bad Request`
- `success === false`
- `error === "Validation failed"` if documented by the runtime contract
- `details` is an array of field/message objects when present

## API-13 — Update an event

**Tag:** `@regression`

**Request**

- `PUT /events/{id}`
- Authentication: not declared in Swagger
- Body uses the full required `CreateEventInput` fields:
  ```json
  {
    "title": "Updated Tech Summit {timestamp}",
    "description": "Updated conference description.",
    "category": "Conference",
    "venue": "Bangalore International Centre",
    "city": "Bangalore",
    "eventDate": "2026-06-15T09:00:00.000Z",
    "price": 1600,
    "totalSeats": 450,
    "imageUrl": "https://example.com/updated-banner.jpg"
  }
  ```

**Assertions**

- Status: `200 OK`
- `success === true`
- `data.id` equals the requested ID
- Updated fields are reflected in `data`
- `message` is a non-empty string

## API-14 — Reject updating a missing event

**Tag:** `@regression`

**Request**

- `PUT /events/{id}` using a non-existent integer ID
- Body uses the valid `CreateEventInput` payload

**Assertions**

- Status: `404 Not Found`
- `success === false`
- `error` is a non-empty string

## API-15 — Delete an owned event

**Tag:** `@smoke`

**Request**

- `DELETE /events/{id}`
- Authentication: not declared in Swagger
- Preconditions: event is owned by the active test user and has no booking lifecycle data needed by the test

**Assertions**

- Status: `200 OK`
- `success === true`
- `message` is a non-empty string
- Subsequent `GET /events/{id}` returns `404 Not Found`

**Cleanup warning**

The API description states deletion is permanent and cascades to associated bookings. Never delete shared or unknown events.

## API-16 — Reject deleting a missing or other-user event

**Tag:** `@regression`

**Cases**

- Non-existent event ID
- Event owned by another registered test user, only where safe runtime isolation exists

**Assertions**

- No successful mutation
- Documented missing-ID result is `404 Not Found`
- Cross-user behavior must use the runtime-confirmed authorization or isolation result
- Do not assert a fixed Swagger status for cross-user access because Swagger does not specify one

## API-17 — Runtime authentication ambiguity

**Tag:** `@regression`

**Cases**

For a controlled event mutation, repeat the request:

1. Without an authorization header
2. With a valid Bearer token
3. With an invalid Bearer token

**Assertions**

- Record the actual status and response for each case
- Verify that a valid request is scoped to the account-isolated sandbox
- Verify that invalid or missing auth cannot mutate another user's event
- Do not assume `401 Unauthorized` unless the runtime response confirms that behavior
- Swagger does not declare auth for Events, so the runtime result is the source of truth for test behavior until Swagger changes

## API-28 — Event list is isolated per account

**Tag:** `@regression`

**Setup**

- Register `User A` and `User B`
- Create an event under `User A`

**Request**

- `GET /events?search={event title}` with each user's token

**Assertions**

- Both responses return `200 OK` and match the events list schema
- `User A`'s list contains the event
- `User B`'s list does not contain the event

## API-34 — Event filters return only matching events

**Tag:** `@regression`

**Setup**

- Create two events with the same unique title:
  - `Conference` in `Bangalore`
  - `Concert` in `Delhi`

**Request**

- `GET /events?search={title}&category=Conference`
- `GET /events?search={title}&city=Bangalore`

**Assertions**

- Both responses return `200 OK` and match the events list schema
- The matching event is in the list
- Every returned event matches the filter