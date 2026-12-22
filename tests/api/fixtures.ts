import { randomUUID } from "node:crypto";
import {
  APIRequestContext,
  APIResponse,
  expect,
  test as base,
} from "@playwright/test";
import {
  authResponseSchema,
  bookingSchema,
  eventSchema,
  expectSchema,
} from "./schemas";

export type JsonObject = Record<string, unknown>;

export interface TestUser {
  email: string;
  password: string;
  token: string;
  id: number;
}

export interface TestEvent {
  id: number;
  title: string;
  totalSeats: number;
  availableSeats: number;
}

export interface TestBooking {
  id: number;
  eventId: number;
  quantity: number;
  bookingRef: string;
  status: string;
  totalPrice: number;
}

export interface EventInput {
  title: string;
  description: string;
  category: string;
  venue: string;
  city: string;
  eventDate: string;
  price: number;
  totalSeats: number;
  imageUrl: string;
}

export interface BookingInput {
  eventId: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  quantity: number;
}

export interface ApiHelpers {
  url(path: string): string;
  headers(token?: string): Record<string, string>;
  createUser(): Promise<TestUser>;
  login(email: string, password: string): Promise<TestUser>;
  eventInput(overrides?: Partial<EventInput>): EventInput;
  createEvent(
    token: string,
    overrides?: Partial<EventInput>,
  ): Promise<TestEvent>;
  createBooking(
    token: string,
    eventId: number,
    quantity?: number,
  ): Promise<TestBooking>;
  cleanupBooking(id: number, token?: string): Promise<void>;
  cleanupEvent(id: number, token?: string): Promise<void>;
}

interface ApiFixtures {
  api: ApiHelpers;
}

const defaultBaseUrl = "https://api.eventhub.rahulshettyacademy.com/api";

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function responseJson(response: APIResponse): Promise<JsonObject> {
  expect(response.headers()["content-type"]).toContain("application/json");

  const body: unknown = await response.json();
  if (!isJsonObject(body)) {
    throw new Error("Expected a JSON object response");
  }

  return body;
}

export function jsonObject(value: unknown, label: string): JsonObject {
  if (!isJsonObject(value)) {
    throw new Error(`Expected ${label} to be a JSON object`);
  }

  return value;
}

function integer(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`Expected ${label} to be an integer`);
  }

  return value;
}

function stringValue(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Expected ${label} to be a non-empty string`);
  }

  return value;
}

function createHelpers(request: APIRequestContext): ApiHelpers {
  const configuredBaseUrl = process.env.API_BASE_URL || defaultBaseUrl;
  const baseUrl = configuredBaseUrl.replace(/\/+$/, "");

  const url = (path: string): string =>
    `${baseUrl}/${path.replace(/^\/+/, "")}`;

  const headers = (token?: string): Record<string, string> =>
    token ? { Authorization: `Bearer ${token}` } : {};

  const createUser = async (): Promise<TestUser> => {
    const emailDomain =
      process.env.TEST_USER_EMAIL?.split("@")[1] || "example.com";
    const email = `playwright.${randomUUID()}@${emailDomain}`;
    const password =
      process.env.TEST_USER_PASSWORD || `EventHub-${randomUUID()}!`;

    const response = await request.post(url("/auth/register"), {
      data: { email, password },
    });
    expect(response.status()).toBe(201);

    const body = await responseJson(response);
    expect(body.success).toBe(true);
    expectSchema(body, authResponseSchema);

    const user = jsonObject(body.user, "registration user");
    expect(user.email).toBe(email);
    const id = integer(user.id, "registration user.id");
    const token = stringValue(body.token, "registration token");
    expect(token.split(".")).toHaveLength(3);

    return { email, password, token, id };
  };

  const login = async (email: string, password: string): Promise<TestUser> => {
    const response = await request.post(url("/auth/login"), {
      data: { email, password },
    });
    expect(response.status()).toBe(200);

    const body = await responseJson(response);
    expect(body.success).toBe(true);
    expectSchema(body, authResponseSchema);

    const user = jsonObject(body.user, "login user");
    expect(user.email).toBe(email);
    const id = integer(user.id, "login user.id");
    const token = stringValue(body.token, "login token");
    expect(token.split(".")).toHaveLength(3);

    return { email, password, token, id };
  };

  const eventInput = (overrides: Partial<EventInput> = {}): EventInput => ({
    title: `Playwright Event ${randomUUID()}`,
    description: "Created by the EventHub API test suite.",
    category: "Conference",
    venue: "Bangalore International Centre",
    city: "Bangalore",
    eventDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    price: 1500,
    totalSeats: 10,
    imageUrl: "https://example.com/banner.jpg",
    ...overrides,
  });

  const createEvent = async (
    token: string,
    overrides: Partial<EventInput> = {},
  ): Promise<TestEvent> => {
    const payload = eventInput(overrides);
    const response = await request.post(url("/events"), {
      data: payload,
      headers: headers(token),
    });
    expect(response.status()).toBe(201);

    const body = await responseJson(response);
    expect(body.success).toBe(true);
    const event = jsonObject(body.data, "created event");
    expectSchema(event, eventSchema);
    const id = integer(event.id, "event.id");
    expect(event.availableSeats).toBe(payload.totalSeats);
    expect(event.totalSeats).toBe(payload.totalSeats);

    return {
      id,
      title: stringValue(event.title, "event.title"),
      totalSeats: integer(event.totalSeats, "event.totalSeats"),
      availableSeats: integer(event.availableSeats, "event.availableSeats"),
    };
  };

  const createBooking = async (
    token: string,
    eventId: number,
    quantity = 1,
  ): Promise<TestBooking> => {
    const payload: BookingInput = {
      eventId,
      customerName: "Playwright Customer",
      customerEmail: `booking.${randomUUID()}@example.com`,
      customerPhone: "+1-555-010-1234",
      quantity,
    };
    const response = await request.post(url("/bookings"), {
      data: payload,
      headers: headers(token),
    });
    expect(response.status()).toBe(201);

    const body = await responseJson(response);
    expect(body.success).toBe(true);
    const booking = jsonObject(body.data, "created booking");
    expectSchema(booking, bookingSchema);
    const status = stringValue(booking.status, "booking.status");
    expect(status).toBe("confirmed");
    const rawTotalPrice = booking.totalPrice;
    // The sandbox may serialize the schema-number field as a numeric string.
    const totalPrice =
      typeof rawTotalPrice === "number"
        ? rawTotalPrice
        : typeof rawTotalPrice === "string" && rawTotalPrice.trim() !== ""
          ? Number(rawTotalPrice)
          : Number.NaN;
    if (!Number.isFinite(totalPrice)) {
      throw new Error("Expected booking.totalPrice to be a number or numeric string");
    }

    return {
      id: integer(booking.id, "booking.id"),
      eventId: integer(booking.eventId, "booking.eventId"),
      quantity: integer(booking.quantity, "booking.quantity"),
      bookingRef: stringValue(booking.bookingRef, "booking.bookingRef"),
      status,
      totalPrice,
    };
  };

  const cleanupBooking = async (id: number, token?: string): Promise<void> => {
    const response = await request.delete(url(`/bookings/${id}`), {
      headers: headers(token),
    });
    expect([200, 404]).toContain(response.status());
  };

  const cleanupEvent = async (id: number, token?: string): Promise<void> => {
    const response = await request.delete(url(`/events/${id}`), {
      headers: headers(token),
    });
    expect([200, 404]).toContain(response.status());
  };

  return {
    url,
    headers,
    createUser,
    login,
    eventInput,
    createEvent,
    createBooking,
    cleanupBooking,
    cleanupEvent,
  };
}

export const test = base.extend<ApiFixtures>({
  api: async ({ request }, use) => {
    await use(createHelpers(request));
  },
});

export { expect };
