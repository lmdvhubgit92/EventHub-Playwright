# EventHub API Test Automation

Playwright API test suite for authentication, events, bookings, JWT isolation, and runtime contracts on the EventHub API.

[![EventHub API Tests](https://github.com/lmdvhubgit92/EventHub-Playwright/actions/workflows/api-tests.yml/badge.svg)](https://github.com/lmdvhubgit92/EventHub-Playwright/actions/workflows/api-tests.yml)

## Tech stack

- Playwright `APIRequestContext`
- TypeScript with strict type checking
- AJV and `ajv-formats` for JSON Schema contract validation
- GitHub Actions for smoke and regression CI

## Target API

- **Base URL:** `https://api.eventhub.rahulshettyacademy.com/api`
- **Swagger documentation:** `https://api.eventhub.rahulshettyacademy.com/api/docs/`

## Test coverage

The suite contains 41 tests across four domains:

| Domain | Tests | `@smoke` | `@regression` |
| --- | ---: | ---: | ---: |
| Auth | 7 | 3 | 4 |
| Events | 12 | 4 | 8 |
| Bookings | 15 | 5 | 10 |
| JWT isolation | 7 | 1 | 6 |
| **Total** | **41** | **13** | **28** |

Counts are derived from `tests/api/*.spec.ts`.

## Test design approach

- The test plan is maintained in [docs/api-test-plan.md](docs/api-test-plan.md).
- Domain specifications are in [specs/](specs/), with separate files for auth, events, bookings, and JWT isolation.
- Tests use IDs `API-01` through `API-34` and `JWT-01` through `JWT-07`, preserving their existing names and tags.
- Each test receives a fresh registered user where account isolation is relevant.
- Created events and bookings are cleaned up in `finally` blocks.
- Coverage includes success responses, missing and malformed fields, invalid credentials, not-found resources, seat boundaries, and cross-user access behavior.

## Contract validation

JSON contracts are stored in [tests/api/schemas/](tests/api/schemas/):

| Schema file | Validates |
| --- | --- |
| `auth-response.schema.json` | Register/login success with `success`, JWT `token`, and `user.id` plus `user.email` |
| `auth-me-response.schema.json` | `/auth/me` success with `success` and `user.userId` plus `user.email` |
| `event.schema.json` | Event fields, data types, and date formats |
| `events-list-response.schema.json` | Event list `data[]` and pagination metadata |
| `booking.schema.json` | Booking fields, status, booking reference, total price, and associated event |
| `bookings-list-response.schema.json` | Booking list `data[]` and pagination metadata |
| `error-response.schema.json` | `success=false`, string `error`, and optional `details` |

[tests/api/schemas/index.ts](tests/api/schemas/index.ts) exports the schemas and the `expectSchema(body, schema)` helper. It compiles schemas with AJV using `allErrors: true`, and throws readable validation messages containing AJV instance paths and error details.

## AI-assisted workflow

- [playwright-test-planner.md](.claude/agents/playwright-test-planner.md) defines the planner agent used to explore scenarios and create the test plan.
- [playwright-test-generator.md](.claude/agents/playwright-test-generator.md) defines the generator agent used to produce Playwright test implementations.
- [playwright-test-healer.md](.claude/agents/playwright-test-healer.md) defines the healer agent used to diagnose failing tests and remediate issues.

Every generated test was reviewed and adjusted manually.

## Project structure

```text
.
├── .claude/agents/       # Planner, generator, and healer agent definitions
├── .github/workflows/    # GitHub Actions API test workflow
├── docs/                 # API contract notes and test plan
├── specs/                # Domain-specific test specifications
├── tests/api/            # Playwright API tests and fixtures
│   └── schemas/          # JSON contracts and AJV helper
├── playwright.config.ts  # Playwright configuration
├── tsconfig.json         # Strict TypeScript configuration
├── package.json          # Scripts and development dependencies
└── .env.example          # Example API and test-user environment variables
```

## Setup

API tests do not require browser binaries.

```bash
npm ci
cp .env.example .env
```

Configure `API_BASE_URL` and the optional test-user variables in `.env`. The example environment file contains:

```text
API_BASE_URL=https://api.eventhub.rahulshettyacademy.com/api
TEST_USER_EMAIL=
TEST_USER_PASSWORD=
```

## How to run

```bash
npm run test:api
npm run test:api:smoke
npm run typecheck
```

Open the generated HTML report with:

```bash
npx playwright show-report
```

## CI

- Smoke tests run on pull requests and pushes targeting `main`.
- The full suite runs nightly at 06:00 UTC through a schedule.
- The full suite also runs on manual `workflow_dispatch`.
- Both jobs upload the `playwright-report/` directory as an artifact with 7-day retention.

The workflow is [api-tests.yml](.github/workflows/api-tests.yml).

## Known notes

Runtime behavior differs in a few places from the Swagger contract. These differences are documented in [docs/api-endpoints.md](docs/api-endpoints.md), including numeric-string event prices and sandbox booking references using both `EVT-` and `P-` prefixes.

## Author

Luis Manuel de Veer - QA Analyst  
[LinkedIn](https://www.linkedin.com/in/luisdeveer)
