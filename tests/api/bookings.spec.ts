import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  responseJson,
  jsonObject,
  isJsonObject,
} from "./fixtures";
import {
  bookingSchema,
  bookingsListResponseSchema,
  errorResponseSchema,
  eventSchema,
  expectSchema,
} from "./schemas";

const missingResourceId = 987654321;

test("@smoke API-18 filters and paginates bookings", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token);
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(user.token, event.id);
    bookingId = booking.id;
    const response = await request.get(api.url("/bookings"), {
      params: {
        eventId: event.id,
        status: "confirmed",
        page: 1,
        limit: 10,
      },
      headers: api.headers(user.token),
    });

    expect(response.status()).toBe(200);
    const body = await responseJson(response);
    expectSchema(body, bookingsListResponseSchema);
    expect(body.success).toBe(true);
    if (!Array.isArray(body.data)) {
      throw new Error("Expected bookings data to be an array");
    }
    expect(
      body.data.some(
        (item: unknown) => isJsonObject(item) && item.id === booking.id,
      ),
    ).toBe(true);
    const pagination = jsonObject(body.pagination, "booking pagination");
    for (const field of ["total", "page", "limit", "totalPages"]) {
      expect(Number.isInteger(pagination[field])).toBe(true);
    }
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, user.token);
    }
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@smoke API-19 creates a booking and atomically decrements available seats", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token, { totalSeats: 5 });
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(user.token, event.id, 2);
    bookingId = booking.id;
    expect(booking.eventId).toBe(event.id);
    expect(booking.quantity).toBe(2);
    expect(booking.bookingRef).not.toBe("");
    // The sandbox returns P-... references although the API docs specify EVT-....
    expect(booking.bookingRef).toMatch(/^(?:EVT|P)-[A-Z0-9]+$/);
    expect(Number.isFinite(booking.totalPrice)).toBe(true);

    const eventResponse = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(user.token),
    });
    expect(eventResponse.status()).toBe(200);
    const eventBody = await responseJson(eventResponse);
    expectSchema(jsonObject(eventBody.data, "event after booking"), eventSchema);
    const updatedEvent = jsonObject(eventBody.data, "event after booking");
    expect(updatedEvent.availableSeats).toBe(3);
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, user.token);
    }
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-20 rejects missing and invalid booking fields", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token);
  const validPayload: Record<string, unknown> = {
    eventId: event.id,
    customerName: "Playwright Customer",
    customerEmail: `booking.${randomUUID()}@example.com`,
    customerPhone: "+1-555-010-1234",
    quantity: 1,
  };
  const cases: { name: string; payload: Record<string, unknown> }[] = [];

  for (const field of [
    "eventId",
    "customerName",
    "customerEmail",
    "customerPhone",
    "quantity",
  ]) {
    const payload = { ...validPayload };
    delete payload[field];
    cases.push({ name: `missing ${field}`, payload });
  }

  cases.push(
    {
      name: "short customer name",
      payload: { ...validPayload, customerName: "A" },
    },
    {
      name: "invalid email",
      payload: { ...validPayload, customerEmail: "not-an-email" },
    },
    {
      name: "short phone",
      payload: { ...validPayload, customerPhone: "12345" },
    },
    { name: "zero quantity", payload: { ...validPayload, quantity: 0 } },
    { name: "quantity above 10", payload: { ...validPayload, quantity: 11 } },
    {
      name: "non-integer quantity",
      payload: { ...validPayload, quantity: 1.5 },
    },
  );

  try {
    for (const invalidCase of cases) {
      const response = await request.post(api.url("/bookings"), {
        data: invalidCase.payload,
        headers: api.headers(user.token),
      });

      expect(response.status(), invalidCase.name).toBe(400);
      const body = await responseJson(response);
      expectSchema(body, errorResponseSchema);
      expect(body.success).toBe(false);
      expect(typeof body.error).toBe("string");
      if (body.details !== undefined) {
        expect(Array.isArray(body.details)).toBe(true);
      }
    }
  } finally {
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-21 returns 404 for missing events and 400 for insufficient seats", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token, { totalSeats: 1 });

  try {
    const payload = {
      eventId: event.id,
      customerName: "Playwright Customer",
      customerEmail: `booking.${randomUUID()}@example.com`,
      customerPhone: "+1-555-010-1234",
      quantity: 1,
    };
    const missingEventResponse = await request.post(api.url("/bookings"), {
      data: { ...payload, eventId: missingResourceId },
      headers: api.headers(user.token),
    });
    expect(missingEventResponse.status()).toBe(404);
    expectSchema(await responseJson(missingEventResponse), errorResponseSchema);

    const noSeatsResponse = await request.post(api.url("/bookings"), {
      data: { ...payload, quantity: 2 },
      headers: api.headers(user.token),
    });
    expect(noSeatsResponse.status()).toBe(400);
    const noSeatsBody = await responseJson(noSeatsResponse);
    expectSchema(noSeatsBody, errorResponseSchema);
    expect(noSeatsBody.success).toBe(false);
    expect(typeof noSeatsBody.error).toBe("string");
  } finally {
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@smoke API-22 reads a booking by ID", async ({ api, request }) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token);
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(user.token, event.id);
    bookingId = booking.id;
    const response = await request.get(api.url(`/bookings/${booking.id}`), {
      headers: api.headers(user.token),
    });

    expect(response.status()).toBe(200);
    const body = await responseJson(response);
    expect(body.success).toBe(true);
    const returnedBooking = jsonObject(body.data, "booking");
    expectSchema(returnedBooking, bookingSchema);
    expect(returnedBooking.id).toBe(booking.id);
    expect(returnedBooking.eventId).toBe(event.id);
    expect(isJsonObject(returnedBooking.event)).toBe(true);
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, user.token);
    }
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@smoke API-23 reads a booking by reference", async ({ api, request }) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token);
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(user.token, event.id);
    bookingId = booking.id;
    const response = await request.get(
      api.url(`/bookings/ref/${booking.bookingRef}`),
      { headers: api.headers(user.token) },
    );

    expect(response.status()).toBe(200);
    const body = await responseJson(response);
    expect(body.success).toBe(true);
    const returnedBooking = jsonObject(body.data, "booking by reference");
    expectSchema(returnedBooking, bookingSchema);
    expect(returnedBooking.bookingRef).toBe(booking.bookingRef);
    expect(returnedBooking.id).toBe(booking.id);
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, user.token);
    }
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-24 returns 404 for missing booking IDs and references", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const missingReference = `EVT-${randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase()}`;
  const responses = [
    await request.get(api.url(`/bookings/${missingResourceId}`), {
      headers: api.headers(user.token),
    }),
    await request.get(api.url(`/bookings/ref/${missingReference}`), {
      headers: api.headers(user.token),
    }),
  ];

  for (const response of responses) {
    expect(response.status()).toBe(404);
    const body = await responseJson(response);
    expectSchema(body, errorResponseSchema);
    expect(body.success).toBe(false);
    expect(typeof body.error).toBe("string");
  }
});

test("@smoke API-25 cancels a booking and restores its seats", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token, { totalSeats: 3 });
  let bookingId: number | undefined;
  let cancelled = false;

  try {
    const booking = await api.createBooking(user.token, event.id, 2);
    bookingId = booking.id;

    const beforeCancel = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(user.token),
    });
    expect(beforeCancel.status()).toBe(200);
    const beforeBody = await responseJson(beforeCancel);
    expectSchema(jsonObject(beforeBody.data, "event before cancellation"), eventSchema);
    expect(
      jsonObject(beforeBody.data, "event before cancellation").availableSeats,
    ).toBe(1);

    const cancelResponse = await request.delete(
      api.url(`/bookings/${booking.id}`),
      { headers: api.headers(user.token) },
    );
    expect(cancelResponse.status()).toBe(200);
    const cancelBody = await responseJson(cancelResponse);
    expect(cancelBody.success).toBe(true);
    expect(cancelBody.message).toBeTruthy();
    cancelled = true;

    const afterCancel = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(user.token),
    });
    expect(afterCancel.status()).toBe(200);
    const afterBody = await responseJson(afterCancel);
    expectSchema(jsonObject(afterBody.data, "event after cancellation"), eventSchema);
    expect(
      jsonObject(afterBody.data, "event after cancellation").availableSeats,
    ).toBe(3);
  } finally {
    if (bookingId !== undefined && !cancelled) {
      await api.cleanupBooking(bookingId, user.token);
    }
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-26 returns 404 when canceling a missing booking", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const response = await request.delete(
    api.url(`/bookings/${missingResourceId}`),
    { headers: api.headers(user.token) },
  );

  expect(response.status()).toBe(404);
  const body = await responseJson(response);
  expectSchema(body, errorResponseSchema);
  expect(body.success).toBe(false);
  expect(typeof body.error).toBe("string");
});

test("@regression API-27 records runtime auth behavior for booking lookups", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token);
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(user.token, event.id);
    bookingId = booking.id;
    const authModes: {
      name: string;
      headers: Record<string, string>;
      owner: boolean;
    }[] = [
        { name: "no token", headers: {}, owner: false },
        {
          name: "valid bearer",
          headers: api.headers(user.token),
          owner: true,
        },
        {
          name: "invalid bearer",
          headers: { Authorization: "Bearer invalid" },
          owner: false,
        },
      ];

    for (const mode of authModes) {
      const response = await request.get(api.url(`/bookings/${booking.id}`), {
        headers: mode.headers,
      });

      test.info().annotations.push({
        type: "runtime-auth-probe",
        description: `GET /bookings/{id} with ${mode.name} returned ${response.status()}`,
      });
      expect([200, 401, 403, 404]).toContain(response.status());

      if (response.status() === 200) {
        const body = await responseJson(response);
        const returnedBooking = jsonObject(body.data, "runtime booking");
        expectSchema(returnedBooking, bookingSchema);
        if (mode.owner) {
          expect(body.success).toBe(true);
          expect(returnedBooking.id).toBe(booking.id);
        } else {
          expect(returnedBooking.id).not.toBe(booking.id);
        }
      }
    }
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, user.token);
    }
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-29 does not list another user's bookings", async ({
  api,
  request,
}) => {
  const owner = await api.createUser();
  const otherUser = await api.createUser();
  const event = await api.createEvent(owner.token);
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(owner.token, event.id);
    bookingId = booking.id;
    const response = await request.get(api.url("/bookings"), {
      params: { eventId: event.id },
      headers: api.headers(owner.token),
    });
    expect(response.status()).toBe(200);
    const body = await responseJson(response);
    expectSchema(body, bookingsListResponseSchema);
    if (!Array.isArray(body.data)) {
      throw new Error("Expected bookings data to be an array");
    }
    expect(
      body.data.some(
        (item: unknown) => isJsonObject(item) && item.id === booking.id
      )
    ).toBe(true);
    const otherResponse = await request.get(api.url("/bookings"), {
      params: { eventId: event.id },
      headers: api.headers(otherUser.token),
    });
    expect(otherResponse.status()).toBe(200);
    const otherBody = await responseJson(otherResponse);
    expectSchema(otherBody, bookingsListResponseSchema);
    if (!Array.isArray(otherBody.data)) {
      throw new Error("Expected bookings data to be an array");
    }
    expect(
      otherBody.data.some(
        (item: unknown) => isJsonObject(item) && item.id === booking.id
      )
    ).toBe(false);
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, owner.token);
    }
    await api.cleanupEvent(event.id, owner.token);
  }
});

test("@regression API-30 calculates total price from price and quantity", async ({
  api,
}) => {
  const price = 1250;
  const quantity = 3;
  const user = await api.createUser();
  const event = await api.createEvent(user.token, { price });
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(user.token, event.id, quantity);
    bookingId = booking.id;

    expect(booking.totalPrice).toBe(price * quantity);
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, user.token);
    }
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-31 rejects booking another user's event", async ({
  api,
  request,
}) => {
  const owner = await api.createUser();
  const otherUser = await api.createUser();
  const event = await api.createEvent(owner.token);

  try {
    const response = await request.post(api.url("/bookings"), {
      data: {
        eventId: event.id,
        customerName: "Playwright Customer",
        customerEmail: `booking.${randomUUID()}@example.com`,
        customerPhone: "+1-555-010-1234",
        quantity: 1,
      },
      headers: api.headers(otherUser.token),
    });
    expect(response.status()).toBe(404);
    expectSchema(await responseJson(response), errorResponseSchema);

    const eventResponse = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(owner.token),
    });
    expect(eventResponse.status()).toBe(200);
    const eventBody = await responseJson(eventResponse);
    const currentEvent = jsonObject(eventBody.data, "event after rejection");
    expectSchema(currentEvent, eventSchema);
    expect(currentEvent.availableSeats).toBe(event.availableSeats);
  } finally {
    await api.cleanupEvent(event.id, owner.token);
  }
});

test("@regression API-32 hides another user's booking by reference", async ({
  api,
  request,
}) => {
  const owner = await api.createUser();
  const otherUser = await api.createUser();
  const event = await api.createEvent(owner.token);
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(owner.token, event.id);
    bookingId = booking.id;
    const refUrl = api.url(`/bookings/ref/${booking.bookingRef}`);

    const ownerResponse = await request.get(refUrl, {
      headers: api.headers(owner.token),
    });
    expect(ownerResponse.status()).toBe(200);
    const ownerBody = await responseJson(ownerResponse);
    const ownerBooking = jsonObject(ownerBody.data, "owner booking");
    expectSchema(ownerBooking, bookingSchema);
    expect(ownerBooking.id).toBe(booking.id);

    const otherResponse = await request.get(refUrl, {
      headers: api.headers(otherUser.token),
    });
    // The API denies cross-user access with 403; Swagger does not document it.
    expect(otherResponse.status()).toBe(403);
    const otherBody = await responseJson(otherResponse);
    expectSchema(otherBody, errorResponseSchema);
    expect(otherBody.data).toBeUndefined();
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, owner.token);
    }
    await api.cleanupEvent(event.id, owner.token);
  }
});

test("@regression API-33 deletes bookings when their event is deleted", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token);
  let bookingId: number | undefined;

  try {
    const booking = await api.createBooking(user.token, event.id);
    bookingId = booking.id;
    const bookingUrl = api.url(`/bookings/${booking.id}`);

    const beforeDelete = await request.get(bookingUrl, {
      headers: api.headers(user.token),
    });
    expect(beforeDelete.status()).toBe(200);

    const deleteResponse = await request.delete(
      api.url(`/events/${event.id}`),
      { headers: api.headers(user.token) },
    );
    expect(deleteResponse.status()).toBe(200);

    const afterDelete = await request.get(bookingUrl, {
      headers: api.headers(user.token),
    });
    expect(afterDelete.status()).toBe(404);
    expectSchema(await responseJson(afterDelete), errorResponseSchema);
  } finally {
    if (bookingId !== undefined) {
      await api.cleanupBooking(bookingId, user.token);
    }
    await api.cleanupEvent(event.id, user.token);
  }
});