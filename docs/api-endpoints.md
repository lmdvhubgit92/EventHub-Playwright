# EventHub API: Auth, Events, and Bookings

**Base URL:** `https://api.eventhub.rahulshettyacademy.com/api`  
**Swagger documentation:** https://api.eventhub.rahulshettyacademy.com/api/docs/  
**Request body format:** JSON (`Content-Type: application/json`)

> **Authentication:** Swagger specifies Bearer JWT authentication for `GET /auth/me`. It does not specify a security requirement for Events or Bookings operations; this describes the specification and not necessarily the policies enforced by the server.

## Auth

> **Ambiguity note:** Swagger marks only `GET /auth/me` as Bearer-protected and states that JWTs are valid for 7 days, but does not document token revocation or refresh behavior; verify these expectations at runtime.

### `POST /auth/register` — Register a user

- **Authentication:** Not required.
- **Required body:**
  ```json
  {
    "email": "student@example.com",
    "password": "secret123"
  }
  ```
  `email` must be a valid email address. `password` must be at least 6 characters long.
- **Responses:**
  - `201 Created`: account created; returns `success`, a JWT `token`, and `user` with `id` and `email`.
  - `400 Bad Request`: invalid input or email already registered. May include `error` and `details` with fields and validation messages.

Each registered user gets an isolated sandbox; their events and bookings are private to their account, according to the endpoint description.

### `POST /auth/login` — Log in

- **Authentication:** Not required.
- **Required body:** Same schema as registration (`email`, `password`).
- **Responses:**
  - `200 OK`: returns `success`, a JWT `token`, and `user` (`id`, `email`).
  - `400 Bad Request`: incorrect password or validation error.
  - `404 Not Found`: no account exists for the supplied email.

The token is valid for 7 days. Send it as `Authorization: Bearer <token>` on protected routes.

### `GET /auth/me` — Get the authenticated user

- **Authentication:** Bearer JWT required.
- **Body:** None.
- **Responses:**
  - `200 OK`: returns `success` and `user` with `userId` and `email`.
  - `401 Unauthorized`: token is missing or invalid.

## Events

> **Ambiguity note:** Swagger does not declare authentication for Events; verify at runtime whether the account-isolated sandbox requires `Authorization: Bearer <token>`.

An event schema includes `id`, `title`, `description`, `category`, `venue`, `city`, `eventDate`, `price`, `totalSeats`, `availableSeats`, `imageUrl`, `createdAt`, and `updatedAt`.

Runtime compatibility note: the sandbox may serialize the event `price` field as a numeric string even though the Swagger/schema-facing field is a number.

### `GET /events` — List events

- **Authentication:** Not specified in Swagger.
- **Body:** None.
- **Optional query parameters:**
  - `category`: `Conference`, `Concert`, `Sports`, `Workshop`, or `Festival`.
  - `city`: filters by city.
  - `search`: searches event titles, descriptions, or venues.
  - `page`: page number; minimum `1`, defaults to `1`.
  - `limit`: results per page; between `1` and `100`, defaults to `10`.
- **Responses:**
  - `200 OK`: `success`, an event list in `data`, and `pagination` (`total`, `page`, `limit`, `totalPages`).
  - `500 Internal Server Error`: server error.

### `POST /events` — Create an event

- **Authentication:** Not specified in Swagger.
- **Required body:** `title`, `category`, `venue`, `city`, `eventDate`, `price`, and `totalSeats`. `description` and `imageUrl` are optional.
  ```json
  {
    "title": "Tech Summit 2026",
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
- **Responses:**
  - `201 Created`: `success`, the created event in `data`, and `message`.
  - `400 Bad Request`: validation error.
  - `500 Internal Server Error`: server error.

`availableSeats` is automatically initialized to the value of `totalSeats`.

Runtime note: creating an event with a title the same user already used returned `201 Created` with the existing event's `id` and replaced its data. Swagger does not document this behavior.

### `GET /events/{id}` — Get an event

- **Authentication:** Not specified in Swagger.
- **Path parameter:** `id` (required integer).
- **Body:** None.
- **Responses:**
  - `200 OK`: `success` and the event in `data`.
  - `404 Not Found`: event not found.
  - `500 Internal Server Error`: server error.

### `PUT /events/{id}` — Update an event

- **Authentication:** Not specified in Swagger.
- **Path parameter:** `id` (required integer).
- **Required body:** `CreateEventInput` schema; requires `title`, `category`, `venue`, `city`, `eventDate`, `price`, and `totalSeats`. `description` and `imageUrl` are optional.
- **Responses:**
  - `200 OK`: `success`, the updated event in `data`, and `message`.
  - `400 Bad Request`: validation error.
  - `404 Not Found`: event not found.
  - `500 Internal Server Error`: server error.

### `DELETE /events/{id}` — Delete an event

- **Authentication:** Not specified in Swagger.
- **Path parameter:** `id` (required integer).
- **Body:** None.
- **Responses:**
  - `200 OK`: `success` and `message`.
  - `404 Not Found`: event not found.
  - `500 Internal Server Error`: server error.

Deletion is permanent and also deletes associated bookings (cascade).

## Bookings

> **Ambiguity note:** Swagger does not declare authentication for Bookings; verify at runtime whether the sandbox requires a Bearer token and scopes bookings to the authenticated account.

A booking schema includes `id`, `eventId`, customer details, `quantity`, `totalPrice`, `status`, `bookingRef`, creation/update timestamps, and the associated event. `status` can be `confirmed` or `cancelled`.

### `GET /bookings` — List bookings

- **Authentication:** Not specified in Swagger.
- **Body:** None.
- **Optional query parameters:**
  - `eventId`: filters by event ID.
  - `status`: `confirmed` or `cancelled`.
  - `page`: page number; minimum `1`, defaults to `1`.
  - `limit`: results per page; between `1` and `100`, defaults to `10`.
- **Responses:**
  - `200 OK`: `success`, a booking list in `data` with event details, and `pagination` (`total`, `page`, `limit`, `totalPages`).
  - `500 Internal Server Error`: server error.

### `POST /bookings` — Create a booking

- **Authentication:** Not specified in Swagger.
- **Required body:**
  ```json
  {
    "eventId": 1,
    "customerName": "Priya Sharma",
    "customerEmail": "priya.sharma@email.com",
    "customerPhone": "+91-9876543210",
    "quantity": 2
  }
  ```
  `eventId` must be an integer; `customerName` must be at least 2 characters; `customerEmail` must be a valid email address; `customerPhone` must be at least 10 characters; `quantity` must be an integer between `1` and `10`.
- **Responses:**
  - `201 Created`: `success`, the booking in `data`, and `message`.
  - `400 Bad Request`: validation error or insufficient seats.
  - `404 Not Found`: event not found.
  - `500 Internal Server Error`: server error.

The operation verifies the event and seat availability, calculates the price, generates a unique `EVT-XXXXXX` booking reference, and creates the booking while decrementing available seats in an atomic transaction.

Runtime compatibility note: the sandbox has also returned `P-XXXXXX`-style booking references. Contract validation therefore accepts both `EVT-` and `P-` prefixes; the documented canonical format remains `EVT-XXXXXX`.

### `GET /bookings/{id}` — Get a booking by ID

- **Authentication:** Not specified in Swagger.
- **Path parameter:** `id` (required integer).
- **Body:** None.
- **Responses:**
  - `200 OK`: `success` and the booking in `data`.
  - `404 Not Found`: booking not found.
  - `500 Internal Server Error`: server error.

### `GET /bookings/ref/{ref}` — Get a booking by reference

- **Authentication:** Not specified in Swagger.
- **Path parameter:** `ref` (required string), for example `EVT-A1B2C3`.
- **Body:** None.
- **Responses:**
  - `200 OK`: `success` and the booking in `data`.
  - `404 Not Found`: booking not found for that reference.
  - `500 Internal Server Error`: server error.

Runtime note: requesting another user's booking reference returns `403 Forbidden`, which Swagger does not document. A non-existent reference returns `404 Not Found`.

### `DELETE /bookings/{id}` — Cancel a booking

- **Authentication:** Not specified in Swagger.
- **Path parameter:** `id` (required integer).
- **Body:** None.
- **Responses:**
  - `200 OK`: `success` and `message`; confirms cancellation and seat restoration.
  - `404 Not Found`: booking not found.
  - `500 Internal Server Error`: server error.

The Swagger description states that cancellation permanently deletes the booking and restores its seats to the event's available-seat count.