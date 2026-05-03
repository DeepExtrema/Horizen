import { describe, expect, test } from "vitest";
import {
  DriveFileLock,
  makeDeterministicCalendarEventId,
  requireMapsFieldMask
} from "../src/integrations/google/providerSafety.js";

describe("Google provider safety helpers", () => {
  test("derives stable provider-safe Calendar event IDs for retry idempotency", () => {
    const first = makeDeterministicCalendarEventId("guild_1:create_event:demo");
    const second = makeDeterministicCalendarEventId("guild_1:create_event:demo");

    expect(first).toBe(second);
    expect(first).toMatch(/^[a-v0-9]{5,1024}$/);
  });

  test("requires field masks for Routes API calls", () => {
    expect(() => requireMapsFieldMask(["routes.duration", "routes.distanceMeters"])).not.toThrow();
    expect(() => requireMapsFieldMask([])).toThrow("missing_maps_field_mask");
  });

  test("serializes Drive permission updates for the same file", async () => {
    const lock = new DriveFileLock();
    const events: string[] = [];

    await Promise.all([
      lock.withFileLock("file_1", async () => {
        events.push("a-start");
        await new Promise((resolve) => setTimeout(resolve, 5));
        events.push("a-end");
      }),
      lock.withFileLock("file_1", async () => {
        events.push("b-start");
        events.push("b-end");
      })
    ]);

    expect(events).toEqual(["a-start", "a-end", "b-start", "b-end"]);
  });
});
