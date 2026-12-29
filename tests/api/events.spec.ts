import {
  expect,
  test,
  responseJson,
  jsonObject,
  isJsonObject,
} from "./fixtures";
import {
  errorResponseSchema,
  eventSchema,
  eventsListResponseSchema,
  expectSchema,
} from "./schemas";
import { randomUUID } from "node:crypto";

const missingEventId = 987654321;

test("@smoke API-08 lists and filters events with pagination", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const response = await request.get(api.url("/events"), {
    params: {
      category: "Conference",
      city: "Bangalore",
      search: "summit",
      page: 1,
      limit: 10,
    },
    headers: api.headers(user.token),
  });

  expect(response.status()).toBe(200);
  const body = await responseJson(response);
  expectSchema(body, eventsListResponseSchema);
  expect(body.success).toBe(true);
  expect(Array.isArray(body.data)).toBe(true);
  expect(isJsonObject(body.pagination)).toBe(true);

  const pagination = jsonObject(body.pagination, "event pagination");
  for (const field of ["total", "page", "limit", "totalPages"]) {
    expect(Number.isInteger(pagination[field])).toBe(true);
  }
});

test("@smoke API-09 creates and reads back an event", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token);

  try {
    const response = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(user.token),
    });

    expect(response.status()).toBe(200);
    const body = await responseJson(response);
    expect(body.success).toBe(true);
    const returnedEvent = jsonObject(body.data, "event");
    expectSchema(returnedEvent, eventSchema);
    expect(returnedEvent.id).toBe(event.id);
    expect(returnedEvent.title).toBe(event.title);
    expect(Number.isInteger(returnedEvent.availableSeats)).toBe(true);
  } finally {
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-10 returns 404 for a missing event", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const response = await request.get(api.url(`/events/${missingEventId}`), {
    headers: api.headers(user.token),
  });

  expect(response.status()).toBe(404);
  const body = await responseJson(response);
  expectSchema(body, errorResponseSchema);
  expect(body.success).toBe(false);
  expect(typeof body.error).toBe("string");
});

test("@smoke API-11 creates an event and initializes available seats", async ({
  api,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token, { totalSeats: 37 });

  try {
    expect(event.availableSeats).toBe(37);
    expect(event.totalSeats).toBe(37);
  } finally {
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-12 rejects each missing required event field", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const requiredFields = [
    "title",
    "category",
    "venue",
    "city",
    "eventDate",
    "price",
    "totalSeats",
  ];

  for (const field of requiredFields) {
    const payload: Record<string, unknown> = { ...api.eventInput() };
    delete payload[field];

    const response = await request.post(api.url("/events"), {
      data: payload,
      headers: api.headers(user.token),
    });

    expect(response.status(), `missing required field: ${field}`).toBe(400);
    const body = await responseJson(response);
    expectSchema(body, errorResponseSchema);
    expect(body.success).toBe(false);
    expect(typeof body.error).toBe("string");
    if (body.details !== undefined) {
      expect(Array.isArray(body.details)).toBe(true);
    }
  }
});

test("@regression API-13 updates an event using the full CreateEventInput body", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token);
  const update = api.eventInput({
    title: `Updated ${event.title}`,
    price: 1600,
    totalSeats: 12,
  });

  try {
    const response = await request.put(api.url(`/events/${event.id}`), {
      data: update,
      headers: api.headers(user.token),
    });

    expect(response.status()).toBe(200);
    const body = await responseJson(response);
    expect(body.success).toBe(true);
    const updatedEvent = jsonObject(body.data, "updated event");
    expectSchema(updatedEvent, eventSchema);
    expect(updatedEvent.id).toBe(event.id);
    expect(updatedEvent.title).toBe(update.title);
    // The sandbox serializes this schema-number field as a numeric string.
    expect(Number(updatedEvent.price)).toBe(update.price);
    expect(body.message).toBeTruthy();
  } finally {
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-14 returns 404 when updating a missing event", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const response = await request.put(api.url(`/events/${missingEventId}`), {
    data: api.eventInput(),
    headers: api.headers(user.token),
  });

  expect(response.status()).toBe(404);
  const body = await responseJson(response);
  expectSchema(body, errorResponseSchema);
  expect(body.success).toBe(false);
  expect(typeof body.error).toBe("string");
});

test("@smoke API-15 deletes an owned event and confirms it is gone", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const event = await api.createEvent(user.token);

  try {
    const deleteResponse = await request.delete(
      api.url(`/events/${event.id}`),
      { headers: api.headers(user.token) },
    );

    expect(deleteResponse.status()).toBe(200);
    const body = await responseJson(deleteResponse);
    expect(body.success).toBe(true);
    expect(body.message).toBeTruthy();

    const readResponse = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(user.token),
    });
    expect(readResponse.status()).toBe(404);
  } finally {
    await api.cleanupEvent(event.id, user.token);
  }
});

test("@regression API-16 missing and cross-user event deletes do not delete the owner event", async ({
  api,
  request,
}) => {
  const owner = await api.createUser();
  const otherUser = await api.createUser();
  const event = await api.createEvent(owner.token);

  try {
    const missingResponse = await request.delete(
      api.url(`/events/${missingEventId}`),
      { headers: api.headers(owner.token) },
    );
    expect(missingResponse.status()).toBe(404);

    const crossUserResponse = await request.delete(
      api.url(`/events/${event.id}`),
      { headers: api.headers(otherUser.token) },
    );
    test.info().annotations.push({
      type: "runtime-auth-probe",
      description: `DELETE /events/{id} with another user's token returned ${crossUserResponse.status()}`,
    });

    const ownerRead = await request.get(api.url(`/events/${event.id}`), {
      headers: api.headers(owner.token),
    });
    expect(ownerRead.status()).toBe(200);
    const ownerBody = await responseJson(ownerRead);
    expectSchema(jsonObject(ownerBody.data, "owner event"), eventSchema);
    const ownerEvent = jsonObject(ownerBody.data, "owner event");
    expect(ownerEvent.title).toBe(event.title);
  } finally {
    await api.cleanupEvent(event.id, owner.token);
  }
});

test("@regression API-17 records runtime auth behavior for event creation", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const authModes: {
    name: string;
    headers: Record<string, string>;
    cleanupToken?: string;
  }[] = [
      { name: "no token", headers: {} },
      {
        name: "valid bearer",
        headers: api.headers(user.token),
        cleanupToken: user.token,
      },
      { name: "invalid bearer", headers: { Authorization: "Bearer invalid" } },
    ];

  for (const mode of authModes) {
    const response = await request.post(api.url("/events"), {
      data: api.eventInput(),
      headers: mode.headers,
    });

    test.info().annotations.push({
      type: "runtime-auth-probe",
      description: `POST /events with ${mode.name} returned ${response.status()}`,
    });
    expect([201, 401, 403]).toContain(response.status());

    if (response.status() === 201) {
      const body = await responseJson(response);
      expect(body.success).toBe(true);
      const createdEvent = jsonObject(body.data, "runtime probe event");
      expectSchema(createdEvent, eventSchema);
      const eventId = createdEvent.id;
      if (typeof eventId !== "number" || !Number.isInteger(eventId)) {
        throw new Error("Expected runtime probe event.id to be an integer");
      }
      await api.cleanupEvent(eventId, mode.cleanupToken);
    } else {
      const body = await responseJson(response);
      expectSchema(body, errorResponseSchema);
      expect(body.success).toBe(false);
    }
  }
});


test("@regression API-28 does not list another user's events", async ({
  api,
  request,
}) => {
  const owner = await api.createUser();
  const otherUser = await api.createUser();
  const event = await api.createEvent(owner.token);

  try {
    const ownerResponse = await request.get(api.url("/events"), {
      params: { search: event.title },
      headers: api.headers(owner.token),
    });
    expect(ownerResponse.status()).toBe(200);
    const ownerBody = await responseJson(ownerResponse);
    expectSchema(ownerBody, eventsListResponseSchema);
    if (!Array.isArray(ownerBody.data)) {
      throw new Error("Expected events data to be an array");
    }
    expect(
      ownerBody.data.some(
        (item: unknown) => isJsonObject(item) && item.id === event.id,
      ),
    ).toBe(true);

    const otherResponse = await request.get(api.url("/events"), {
      params: { search: event.title },
      headers: api.headers(otherUser.token),
    });
    expect(otherResponse.status()).toBe(200);
    const otherBody = await responseJson(otherResponse);
    expectSchema(otherBody, eventsListResponseSchema);
    if (!Array.isArray(otherBody.data)) {
      throw new Error("Expected events data to be an array");
    }
    expect(
      otherBody.data.some(
        (item: unknown) => isJsonObject(item) && item.id === event.id,
      ),
    ).toBe(false);

  } finally {
    await api.cleanupEvent(event.id, owner.token);
  }
});

test("@regression API-34 filters events by category and city", async ({
  api,
  request,
}) => {
  const user = await api.createUser();
  const tag = `Filter ${randomUUID()}`;
  const eventIds: number[] = [];

  try {
    // Titles must differ: the API overwrites an event created with the same title.
    const matching = await api.createEvent(user.token, {
      title: `${tag} matching`,
      category: "Conference",
      city: "Bangalore",
    });
    eventIds.push(matching.id);
    const other = await api.createEvent(user.token, {
      title: `${tag} other`,
      category: "Concert",
      city: "Delhi",
    });
    eventIds.push(other.id);
    expect(other.id).not.toBe(matching.id);

    const filters = [
      { field: "category", value: "Conference" },
      { field: "city", value: "Bangalore" },
    ];

    for (const { field, value } of filters) {
      const response = await request.get(api.url("/events"), {
        params: { search: tag, [field]: value },
        headers: api.headers(user.token),
      });
      expect(response.status(), `filter by ${field}`).toBe(200);
      const body = await responseJson(response);
      expectSchema(body, eventsListResponseSchema);
      if (!Array.isArray(body.data)) {
        throw new Error("Expected events data to be an array");
      }
      expect(
        body.data.some(
          (item: unknown) => isJsonObject(item) && item.id === matching.id,
        ),
        `matching event is listed when filtering by ${field}`,
      ).toBe(true);
      expect(
        body.data.every(
          (item: unknown) => isJsonObject(item) && item[field] === value,
        ),
        `every event matches the ${field} filter`,
      ).toBe(true);
    }
  } finally {
    for (const id of eventIds) {
      await api.cleanupEvent(id, user.token);
    }
  }
});

