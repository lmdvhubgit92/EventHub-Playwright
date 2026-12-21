# Auth API Test Specification

**Base URL:** `https://api.eventhub.rahulshettyacademy.com/api`  
**Source of truth:** `docs/api-test-plan.md`, `docs/api-endpoints.md`

## API-01 — Register a valid user

**Tag:** `@smoke`

**Request**

- `POST /auth/register`
- Authentication: not declared
- Body:
  ```json
  {
    "email": "student-{timestamp}@example.com",
    "password": "secret123"
  }
  ```

**Assertions**

- Status: `201 Created`
- Response is JSON
- `success === true`
- `token` is a non-empty JWT string
- `user.id` is an integer
- `user.email` equals the registered email

## API-02 — Reject invalid registration

**Tag:** `@regression`

**Cases**

1. Invalid email format
2. Password shorter than 6 characters
3. Email that is already registered

**Request**

- `POST /auth/register`
- Authentication: not declared
- Body uses `email` and `password`, with each invalid value applied independently

**Assertions**

- Status: `400 Bad Request`
- `success === false`
- `error` is a non-empty string
- If validation `details` is present, it is an array of objects with `field` and `message`

## API-03 — Log in successfully

**Tag:** `@smoke`

**Request**

- `POST /auth/login`
- Authentication: not declared
- Body:
  ```json
  {
    "email": "student-{timestamp}@example.com",
    "password": "secret123"
  }
  ```

**Assertions**

- Status: `200 OK`
- `success === true`
- `token` is a non-empty JWT string
- `user.id` is an integer
- `user.email` equals the login email

## API-04 — Reject invalid login credentials

**Tag:** `@regression`

**Cases**

- Wrong password
- Missing `email`
- Missing `password`
- Invalid email format

**Request**

- `POST /auth/login`
- Authentication: not declared

**Assertions**

- Status: `400 Bad Request`
- `success === false`
- `error` is a non-empty string

## API-05 — Reject an unregistered login

**Tag:** `@regression`

**Request**

- `POST /auth/login`
- Authentication: not declared
- Body:
  ```json
  {
    "email": "missing-{timestamp}@example.com",
    "password": "secret123"
  }
  ```

**Assertions**

- Status: `404 Not Found`
- `success === false`
- `error === "User not found"` if the runtime response matches the documented contract

## API-06 — Get the authenticated user

**Tag:** `@smoke`

**Request**

- `GET /auth/me`
- Header: `Authorization: Bearer <valid-token>`

**Assertions**

- Status: `200 OK`
- `success === true`
- `user.userId` is an integer
- `user.email` is the authenticated account email

**Contract note**

The Swagger schema for `/auth/me` uses `user.userId`. Registration and login responses use `user.id`. Validation must not require `user.id` for `/auth/me`.

## API-07 — Reject missing or invalid authentication

**Tag:** `@regression`

**Cases**

- No `Authorization` header
- `Authorization: Bearer invalid`
- Malformed authorization header

**Request**

- `GET /auth/me`

**Assertions**

- Status: `401 Unauthorized`
- `success === false`
- `error === "Unauthorized"`

## Runtime and contract notes

- Swagger declares Bearer JWT authentication only for `GET /auth/me`.
- `/auth/register` and `/auth/login` should not be expected to require an authorization header unless runtime testing demonstrates otherwise.
- Swagger does not document refresh or revocation behavior. Verify only fresh, missing, malformed, and invalid bearer tokens in this suite.
- A JWT is documented as valid for 7 days, but refresh and revocation behavior is not covered.
