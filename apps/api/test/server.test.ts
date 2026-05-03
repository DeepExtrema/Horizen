import { describe, expect, test } from "vitest";
import { buildApp } from "../src/server.js";

describe("Fastify policy API slice", () => {
  test("health endpoint exposes service readiness without leaking integration credentials", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "GET", url: "/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ok: true,
      service: "policy-action-api"
    });
  });
});
