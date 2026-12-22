import { randomUUID } from "node:crypto";
import { expect, test, responseJson, jsonObject } from "./fixtures";
import {
  authMeResponseSchema,
  errorResponseSchema,
  expectSchema,
} from "./schemas";

test("@smoke API-01 registers a user with an isolated account", async ({
  api,
}) => {
  const user = await api.createUser();

  expect(Number.isInteger(user.id)).toBe(true);
  expect(user.email).toContain("@");
  expect(user.token.split(".")).toHaveLength(3);
});

test("@regression API-02 rejects invalid and duplicate registrations", async ({
  api,
  request,
}) => {
  const registered = await api.createUser();
  const invalidPayloads: Record<string, unknown>[] = [
    { email: "not-an-email", password: "secret123" },
    { email: `short.${randomUUID()}@example.com`, password: "12345" },
    { email: registered.email, password: registered.password },
  ];

  for (const payload of invalidPayloads) {
    const response = await request.post(api.url("/auth/register"), {
      data: payload,
    });

    expect(response.status()).toBe(400);
    const body = await responseJson(response);
    expectSchema(body, errorResponseSchema);
    expect(body.success).toBe(false);
    expect(typeof body.error).toBe("string");
    if (body.details !== undefined) {
      expect(Array.isArray(body.details)).toBe(true);
    }
  }
});

test("@smoke API-03 logs in and returns the register/login user.id contract", async ({
  api,
}) => {
  const registered = await api.createUser();
  const loggedIn = await api.login(registered.email, registered.password);

  expect(loggedIn.id).toBe(registered.id);
  expect(loggedIn.email).toBe(registered.email);
  expect(loggedIn.token.split(".")).toHaveLength(3);
});

test("@regression API-04 rejects wrong or malformed login credentials", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const invalidPayloads: Record<string, unknown>[] = [
    { email: user.email, password: "wrong-password" },
    { email: user.email },
    { password: user.password },
    { email: "invalid-email", password: user.password },
  ];

  for (const payload of invalidPayloads) {
    const response = await request.post(api.url("/auth/login"), {
      data: payload,
    });

    expect(response.status()).toBe(400);
    const body = await responseJson(response);
    expectSchema(body, errorResponseSchema);
    expect(body.success).toBe(false);
    expect(typeof body.error).toBe("string");
  }
});

test("@regression API-05 returns 400 for an unregistered login in the sandbox", async ({
  api,
  request,
}) => {
  const response = await request.post(api.url("/auth/login"), {
    data: {
      email: `missing.${randomUUID()}@example.com`,
      password: `EventHub-${randomUUID()}!`,
    },
  });

  // The sandbox returns 400 here, although the OpenAPI contract documents 404.
  expect(response.status()).toBe(400);
  const body = await responseJson(response);
  expectSchema(body, errorResponseSchema);
  expect(body.success).toBe(false);
  expect(typeof body.error).toBe("string");
});

test("@smoke API-06 validates the distinct /auth/me user.userId contract", async ({
  api,
  request,
}) => {
  const registered = await api.createUser();
  const login = await api.login(registered.email, registered.password);
  const response = await request.get(api.url("/auth/me"), {
    headers: api.headers(login.token),
  });

  expect(response.status()).toBe(200);
  const body = await responseJson(response);
  expectSchema(body, authMeResponseSchema);
  expect(body.success).toBe(true);

  const currentUser = jsonObject(body.user, "authenticated user");
  expect(Number.isInteger(currentUser.userId)).toBe(true);
  expect(currentUser.email).toBe(registered.email);

  // Register/login use user.id; /auth/me uses user.userId.
  expect(Number.isInteger(registered.id)).toBe(true);
  expect(currentUser.userId).toBeDefined();
});

test("@regression API-07 rejects missing, invalid, and malformed JWTs", async ({
  api,
  request,
}) => {
  const invalidCases: {
    headers: Record<string, string>;
    expectedErrors: string[];
  }[] = [
    { headers: {}, expectedErrors: ["Unauthorized"] },
    {
      headers: { Authorization: "Bearer invalid" },
      expectedErrors: ["Invalid or expired token"],
    },
    {
      headers: { Authorization: "Bearer" },
      expectedErrors: ["Invalid or expired token", "Unauthorized"],
    },
    {
      headers: { Authorization: "JWT malformed" },
      expectedErrors: ["Invalid or expired token", "Unauthorized"],
    },
  ];

  for (const invalidCase of invalidCases) {
    const response = await request.get(api.url("/auth/me"), {
      headers: invalidCase.headers,
    });

    expect(response.status()).toBe(401);
    const body = await responseJson(response);
    expectSchema(body, errorResponseSchema);
    expect(body.success).toBe(false);
    expect(invalidCase.expectedErrors).toContain(body.error);
  }
});
