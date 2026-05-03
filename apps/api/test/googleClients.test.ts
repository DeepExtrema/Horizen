import { describe, expect, test } from "vitest";
import { createAction } from "../../../packages/contracts/src/index.js";
import {
  buildCalendarCreateRequest,
  buildRoutesComputeRequest,
  ensureDrivePermissionUpdateAllowed
} from "../src/integrations/google/index.js";

describe("Google integration request builders", () => {
  test("builds Calendar create requests with deterministic event IDs", () => {
    const action = createAction({
      id: "act_calendar",
      guildId: "guild_1",
      requesterId: "user_1",
      tool: "google_calendar",
      kind: "create_event",
      risk: "read",
      subject: {
        title: "Discovery",
        startsAt: "2026-05-06T14:00:00-04:00",
        endsAt: "2026-05-06T14:30:00-04:00",
        attendeeEmails: ["a@example.com"]
      },
      idempotencyKey: "guild_1:create_event:discovery"
    });

    const request = buildCalendarCreateRequest(action);

    expect(request.calendarId).toBe("primary");
    expect(request.event.id).toMatch(/^[a-v0-9]+$/);
    expect(request.event.summary).toBe("Discovery");
    expect(request.event.attendees).toEqual([{ email: "a@example.com" }]);
  });

  test("builds Routes requests with explicit field masks", () => {
    expect(
      buildRoutesComputeRequest({
        originPlaceId: "place_1",
        destinationPlaceId: "place_2",
        fieldMask: ["routes.duration", "routes.distanceMeters"]
      })
    ).toEqual({
      body: {
        origin: { placeId: "place_1" },
        destination: { placeId: "place_2" },
        travelMode: "DRIVE"
      },
      headers: {
        "X-Goog-FieldMask": "routes.duration,routes.distanceMeters"
      }
    });
  });

  test("blocks Drive permission updates when the file cannot be shared", () => {
    expect(() => ensureDrivePermissionUpdateAllowed({ canShare: false })).toThrow("drive_file_cannot_be_shared");
    expect(() => ensureDrivePermissionUpdateAllowed({ canShare: true })).not.toThrow();
  });
});
