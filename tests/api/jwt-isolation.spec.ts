import { expect, test, responseJson, jsonObject } from "./fixtures";
import {
  authMeResponseSchema,
  bookingSchema,
  errorResponseSchema,
  eventSchema,
  expectSchema,
} from "./schemas";

test("@smoke JWT-01 accepts a fresh Bearer token and validates user.id vs user.userId", async ({
  api,
  request,
}) => {
  const registered = await api.createUser();
  const loggedIn = await api.login(registered.email, registered.password);
  const response = await request.get(api.url("/auth/me"), {
    headers: api.headers(loggedIn.token),
  });

  expect(response.status()).toBe(200);
  const body = await responseJson(response);
  expectSchema(body, authMeResponseSchema);
  expect(body.success).toBe(true);
  const currentUser = jsonObject(body.user, "authenticated user");

  expect(Number.isInteger(registered.id)).toBe(true);
  expect(Number.isInteger(loggedIn.id)).toBe(true);
  expect(Number.isInteger(currentUser.userId)).toBe(true);
  expect(currentUser.email).toBe(registered.email);
  expect(currentUser.userId).toBeDefined();
});

test("@regression JWT-02 rejects missing, invalid, and malformed Bearer tokens", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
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
    {
      headers: { Authorization: `Bearer ${user.token.slice(0, 12)}` },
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

test("@regression JWT-03 probes event mutations without auth and with an invalid token", async ({
  api,
  request,
}) => {
  const owner = await api.createUser();
  const event = await api.createEvent(owner.token);
  const authModes: {
    name: string;
    headers: Record<string, string>;
  }[] = [
    { name: "no token", headers: {} },
    {
      name: "invalid bearer",
      headers: { Authorization: "Bearer invalid" },
    },
  ];

  try {
    for (const mode of authModes) {
      const update = api.eventInput({
        title: `${event.title} unauthorized probe`,
      });
      const response = await request.put(api.url(`/events/${event.id}`), {
        data: update,
        headers: mode.headers,
      });

      test.info().annotations.push({
        type: "runtime-auth-probe",
        description: `PUT /events/{id} with ${mode.name} returned ${response.status()}`,
      });
      expect([200, 401, 403, 404]).toContain(response.status());

      if (response.status() === 200) {
        const body = await responseJson(response);
        expectSchema(jsonObject(body.data, "updated event"), eventSchema);
        expect(body.success).toBe(true);
      }

      const ownerRead = await request.get(api.url(`/events/${event.id}`), {
        headers: api.headers(owner.token),
      });
      expect(ownerRead.status()).toBe(200);
      const ownerBody = await responseJson(ownerRead);
      const ownerEvent = jsonObject(ownerBody.data, "event after auth probe");
      expect(ownerEvent.title).toBe(event.title);
    }
  } finally {
    await api.cleanupEvent(event.id, owner.token);
  }
});

test("@regression JWT-04 verifies unauthenticated booking reads and cancellation at runtime", async ({
  api,
  request,
}) => {
  const owner = await api.createUser();
  const event = await api.createEvent(owner.token, { totalSeats: 3 });
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(owner.token, event.id, 2);
    bookingId = booking.id;
    const authModes: {
      name: string;
      headers: Record<string, string>;
    }[] = [
      { name: "no token", headers: {} },
      {
        name: "invalid bearer",
        headers: { Authorization: "Bearer invalid" },
      },
    ];

    for (const mode of authModes) {
      const readResponse = await request.get(
        api.url(`/bookings/${booking.id}`),
        { headers: mode.headers },
      );
      test.info().annotations.push({
        type: "runtime-auth-probe",
        description: `GET /bookings/{id} with ${mode.name} returned ${readResponse.status()}`,
      });
      expect([200, 401, 403, 404]).toContain(readResponse.status());

      if (readResponse.status() === 200) {
        const readBody = await responseJson(readResponse);
        const returnedBooking = jsonObject(
          readBody.data,
          "unauthenticated booking lookup",
        );
        expectSchema(returnedBooking, bookingSchema);
        expect(returnedBooking.id).not.toBe(booking.id);
      }

      const cancelResponse = await request.delete(
        api.url(`/bookings/${booking.id}`),
        { headers: mode.headers },
      );
      test.info().annotations.push({
        type: "runtime-auth-probe",
        description: `DELETE /bookings/{id} with ${mode.name} returned ${cancelResponse.status()}`,
      });
      expect([200, 401, 403, 404]).toContain(cancelResponse.status());

      const ownerRead = await request.get(api.url(`/bookings/${booking.id}`), {
        headers: api.headers(owner.token),
      });
      expect(ownerRead.status()).toBe(200);
      const ownerBody = await responseJson(ownerRead);
      expect(jsonObject(ownerBody.data, "owner booking").id).toBe(booking.id);
    }
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, owner.token);
    }
    await api.cleanupEvent(event.id, owner.token);
  }
});

test("@regression JWT-05 prevents another user from reading or mutating an event", async ({
  api,
  request,
}) => {
  const owner = await api.createUser();
  const otherUser = await api.createUser();
  const event = await api.createEvent(owner.token);

  try {
    const readResponse = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(otherUser.token),
    });
    test.info().annotations.push({
      type: "runtime-auth-probe",
      description: `GET /events/{id} with another user's token returned ${readResponse.status()}`,
    });
    expect([200, 401, 403, 404]).toContain(readResponse.status());

    if (readResponse.status() === 200) {
      const readBody = await responseJson(readResponse);
      const returnedEvent = jsonObject(readBody.data, "cross-user event");
      expect(returnedEvent.id).not.toBe(event.id);
    }

    const update = api.eventInput({
      title: `${event.title} cross-user attempt`,
    });
    const updateResponse = await request.put(api.url(`/events/${event.id}`), {
      data: update,
      headers: api.headers(otherUser.token),
    });
    test.info().annotations.push({
      type: "runtime-auth-probe",
      description: `PUT /events/{id} with another user's token returned ${updateResponse.status()}`,
    });
    expect([200, 401, 403, 404]).toContain(updateResponse.status());

    const ownerRead = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(owner.token),
    });
    expect(ownerRead.status()).toBe(200);
    const ownerBody = await responseJson(ownerRead);
    expect(jsonObject(ownerBody.data, "owner event").title).toBe(event.title);
  } finally {
    await api.cleanupEvent(event.id, owner.token);
  }
});

test("@regression JWT-06 prevents another user from reading or canceling a booking", async ({
  api,
  request,
}) => {
  const owner = await api.createUser();
  const otherUser = await api.createUser();
  const event = await api.createEvent(owner.token, { totalSeats: 3 });
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(owner.token, event.id, 2);
    bookingId = booking.id;

    const readResponse = await request.get(api.url(`/bookings/${booking.id}`), {
      headers: api.headers(otherUser.token),
    });
    test.info().annotations.push({
      type: "runtime-auth-probe",
      description: `GET /bookings/{id} with another user's token returned ${readResponse.status()}`,
    });
    expect([200, 401, 403, 404]).toContain(readResponse.status());

    if (readResponse.status() === 200) {
      const readBody = await responseJson(readResponse);
      expectSchema(jsonObject(readBody.data, "owner booking"), bookingSchema);
      const returnedBooking = jsonObject(readBody.data, "cross-user booking");
      expect(returnedBooking.id).not.toBe(booking.id);
    }

    const cancelResponse = await request.delete(
      api.url(`/bookings/${booking.id}`),
      { headers: api.headers(otherUser.token) },
    );
    test.info().annotations.push({
      type: "runtime-auth-probe",
      description: `DELETE /bookings/{id} with another user's token returned ${cancelResponse.status()}`,
    });
    expect([200, 401, 403, 404]).toContain(cancelResponse.status());

    const ownerRead = await request.get(api.url(`/bookings/${booking.id}`), {
      headers: api.headers(owner.token),
    });
    expect(ownerRead.status()).toBe(200);
    const ownerBody = await responseJson(ownerRead);
    expectSchema(jsonObject(ownerBody.data, "owner booking"), bookingSchema);
    expect(jsonObject(ownerBody.data, "owner booking").id).toBe(booking.id);

    const eventRead = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(owner.token),
    });
    expect(eventRead.status()).toBe(200);
    const eventBody = await responseJson(eventRead);
    expect(jsonObject(eventBody.data, "event seat count").availableSeats).toBe(
      1,
    );
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, owner.token);
    }
    await api.cleanupEvent(event.id, owner.token);
  }
});

test("@regression JWT-07 verifies a fresh login token without assuming refresh behavior", async ({
  api,
  request,
}) => {
  const registered = await api.createUser();
  const freshLogin = await api.login(registered.email, registered.password);
  const response = await request.get(api.url("/auth/me"), {
    headers: api.headers(freshLogin.token),
  });

  expect(response.status()).toBe(200);
  const body = await responseJson(response);
  expectSchema(body, authMeResponseSchema);
  expect(body.success).toBe(true);
  const currentUser = jsonObject(body.user, "user returned for fresh token");
  expect(currentUser.email).toBe(registered.email);
  expect(Number.isInteger(currentUser.userId)).toBe(true);
  // Swagger does not define token refresh or revocation endpoints.
});
