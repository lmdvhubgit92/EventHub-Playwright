import Ajv from "ajv";
import addFormats from "ajv-formats";

type JsonSchema = Record<string, unknown>;

const authResponseSchema = require("./auth-response.schema.json") as JsonSchema;
const authMeResponseSchema = require("./auth-me-response.schema.json") as JsonSchema;
const eventSchema = require("./event.schema.json") as JsonSchema;
const eventsListResponseSchema = require("./events-list-response.schema.json") as JsonSchema;
const bookingSchema = require("./booking.schema.json") as JsonSchema;
const bookingsListResponseSchema = require("./bookings-list-response.schema.json") as JsonSchema;
const errorResponseSchema = require("./error-response.schema.json") as JsonSchema;

export {
  authResponseSchema,
  authMeResponseSchema,
  eventSchema,
  eventsListResponseSchema,
  bookingSchema,
  bookingsListResponseSchema,
  errorResponseSchema,
};

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(eventSchema, "event.schema.json");
ajv.addSchema(bookingSchema, "booking.schema.json");

export function expectSchema(body: unknown, schema: object): void {
  const validate = ajv.compile(schema);
  if (!validate(body)) {
    const messages = (validate.errors ?? [])
      .map((error) => {
        const location = error.instancePath || "/";
        return `${location} ${error.message ?? "is invalid"}${error.params ? ` (${JSON.stringify(error.params)})` : ""}`;
      })
      .join("; ");
    throw new Error(`JSON schema validation failed: ${messages}`);
  }
}
