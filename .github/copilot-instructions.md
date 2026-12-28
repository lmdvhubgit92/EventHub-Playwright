# Copilot Instructions

## Project
- This is a Playwright API test suite in TypeScript. Never use `page` or a browser.
- The API contract is documented in `docs/api-endpoints.md`.

## Writing tests
- Import `test` and `expect` from `./fixtures`, and reuse the `api` helpers.
- Each test creates its own users and data, and cleans up in a `finally` block.
- Title format: `@smoke API-XX description` or `@regression API-XX description`.
- Before adding a test, find the highest existing `API-XX` ID and use the next one.
- Validate responses with `expectSchema`, and also assert the specific values.

## Failing tests
- If the API behaves differently from the contract, report the difference.
- Never loosen or change an assertion just to make a test pass.