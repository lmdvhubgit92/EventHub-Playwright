# Bookings API Test Specification

**Base URL:** `https://api.eventhub.rahulshettyacademy.com/api`  
**Source of truth:** `docs/api-test-plan.md`, `docs/api-endpoints.md`

## API-18 — List and filter bookings

**Tag:** `@smoke`

**Request**

- `GET /bookings`
- Query parameters:
  - `eventId={eventId}`
  - `status=confirmed`
  - `page=1`
  - `limit=10`
- Authentication: not declared in Swagger

**Assertions**

- Status: `200 OK`
- `success === true`
- `data` is an array
- Returned bookings include event details
- `pagination` contains `total`, `page`, `limit`, and `totalPages`

## API-19 — Create a valid booking

**Tag:** `@smoke`

**Request**

- `POST /bookings`
- Authentication: not declared in Swagger
- Body:
  ```json
  {
    "eventId": 1,
    "customerName": "Priya Sharma",
    "customerEmail": "priya-{timestamp}@email.com",
    "customerPhone": "+91-9876543210",
    "quantity": 2
  }
  ```

**Assertions**

- Status: `201 Created`
- `success === true`
- `data.id` is an integer
- `data.eventId` equals the requested event ID
- `data.quantity === 2`
- `data.bookingRef` matches `EVT-[A-Z0-9]+`
- `data.status === "confirmed"`
- `data.totalPrice` is numeric
- `message` is a non-empty string
- Available seats decrease atomically by `quantity`

## API-20 — Reject invalid booking payloads

**Tag:** `@regression`

**Cases**

- Missing `eventId`
- Missing `customerName`
- Missing `customerEmail`
- Missing `customerPhone`
- Missing `quantity`
- `customerName` shorter than 2 characters
- Invalid customer email
- Customer phone shorter than 10 characters
- `quantity=0`
- `quantity=11`
- Non-integer quantity

**Request**

- `POST /bookings`

**Assertions**

- Status: `400 Bad Request`
- `success === false`
- `error` is a non-empty string
- Validation `details` is an array of `field`/`message` objects when present

## API-21 — Reject missing events and insufficient seats

**Tag:** `@regression`

**Cases**

1. `eventId` does not exist
2. Quantity exceeds the event's current `availableSeats`

**Assertions**

- Missing event: `404 Not Found`
- Insufficient seats: `400 Bad Request`
- `success === false`
- Insufficient-seat response identifies available/requested quantity in `error`

## API-22 — Get a booking by ID

**Tag:** `@smoke`

**Request**

- `GET /bookings/{id}`
- Authentication: not declared in Swagger

**Assertions**

- Status: `200 OK`
- `success === true`
- `data.id` equals the requested booking ID
- Booking fields and associated event match the documented schema

## API-23 — Get a booking by reference

**Tag:** `@smoke`

**Request**

- `GET /bookings/ref/{ref}`
- Reference example: `EVT-A1B2C3`
- Authentication: not declared in Swagger

**Assertions**

- Status: `200 OK`
- `success === true`
- `data.bookingRef` equals the requested reference
- Booking fields and associated event match the documented schema

## API-24 — Reject missing booking lookups

**Tag:** `@regression`

**Cases**

- Non-existent integer booking ID
- Non-existent booking reference

**Assertions**

- Status: `404 Not Found`
- `success === false`
- `error` is a non-empty string

## API-25 — Cancel an owned booking

**Tag:** `@smoke`

**Request**

- `DELETE /bookings/{id}`
- Authentication: not declared in Swagger
- Precondition: booking belongs to the active test user

**Assertions**

- Status: `200 OK`
- `success === true`
- `message` is a non-empty string
- Booking is deleted or cancellation is reflected as runtime behavior
- Event `availableSeats` is restored by the booking quantity atomically

## API-26 — Reject canceling missing or other-user bookings

**Tag:** `@regression`

**Cases**

- Non-existent booking ID
- Booking belonging to another registered test user, only where safe isolation testing exists

**Assertions**

- No successful cancellation
- Missing booking: `404 Not Found`
- Cross-user behavior must use the runtime-confirmed authorization or isolation result
- Do not assert a fixed Swagger status for cross-user access

## API-27 — Runtime authentication ambiguity

**Tag:** `@regression`

**Cases**

Repeat a controlled booking read or mutation:

1. Without an authorization header
2. With a valid Bearer token
3. With an invalid Bearer token

**Assertions**

- Record the actual status and response for each request
- Verify account scope and isolation behavior
- Verify an invalid or missing token cannot cancel or retrieve another user's booking if isolation is enforced
- Do not assume `401 Unauthorized` because Swagger does not declare auth for Bookings

## API-29 — Booking list is isolated per account

**Tag:** `@regression`

**Setup**

- Register `User A` and `User B`
- Create an event and a booking under `User A`

**Request**

- `GET /bookings?eventId={eventId}` with each user's token

**Assertions**

- Both responses return `200 OK` and match the bookings list schema
- `User A`'s list contains the booking
- `User B`'s list does not contain the booking

## API-30 — Booking total price is calculated correctly

**Tag:** `@regression`

**Setup**

- Create an event with a known price

**Request**

- `POST /bookings` with a quantity greater than 1

**Assertions**

- `data.totalPrice` equals event price × quantity

## API-31 — Reject booking another user's event

**Tag:** `@regression`

**Setup**

- Create an event under `User A`

**Request**

- `POST /bookings` with a valid payload and `User B`'s token

**Assertions**

- Status: `404 Not Found`
- Response matches the error schema
- `User A`'s event keeps its original `availableSeats`

## API-32 — Hide another user's booking by reference

**Tag:** `@regression`

**Setup**

- Create an event and a booking under `User A`

**Request**

- `GET /bookings/ref/{bookingRef}` with each user's token

**Assertions**

- `User A` receives `200 OK` and the matching booking
- `User B` receives `403 Forbidden` (runtime-confirmed), the error schema, and no booking data

## API-33 — Deleting an event removes its bookings

**Tag:** `@regression`

**Setup**

- Create an event and a booking under the same user

**Request**

- `DELETE /events/{id}`, then `GET /bookings/{id}`

**Assertions**

- The booking is readable before the deletion (`200 OK`)
- The event deletion returns `200 OK`
- The booking returns `404 Not Found` afterwards