import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiError, errorEnvelope, successEnvelope } from "../../lib/api/response";
import { parseJsonBody, requireUser } from "../../lib/api/guard";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

function setRequestCookies(cookieValue?: string) {
  const headers = cookieValue
    ? { cookie: `riri-e2e-session=${cookieValue}` }
    : undefined;
  const request = new NextRequest("http://localhost", { headers });
  const response = new NextResponse();
  const cookieStore = Object.assign(request.cookies, {
    set: response.cookies.set.bind(response.cookies),
    delete: response.cookies.delete.bind(response.cookies),
  });
  vi.mocked(cookies).mockResolvedValue(cookieStore);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("API response and guard helpers", () => {
  it("AC-5.2-4 returns an UNAUTHENTICATED envelope with HTTP 401", async () => {
    vi.stubEnv("NODE_ENV", "production");
    setRequestCookies();

    expect(await requireUser()).toBe(false);
    const response = apiError("UNAUTHENTICATED", "請先登入。", 401);
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error.code).toBe("UNAUTHENTICATED");
  });

  it("AC-5.2-4 does not accept the E2E cookie as a production login", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("E2E_TEST_MODE", "true");
    setRequestCookies("playwright");

    expect(await requireUser()).toBe(false);
    const response = apiError("UNAUTHENTICATED", "請先登入。", 401);
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error.code).toBe("UNAUTHENTICATED");
  });

  it("AC-5.2-4 accepts the E2E cookie only in development test mode", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("E2E_TEST_MODE", "true");
    setRequestCookies("playwright");

    await expect(requireUser()).resolves.toBe(true);
  });

  it("AC-5.2-5 returns VALIDATION_ERROR with HTTP 400 for malformed JSON", async () => {
    const result = await parseJsonBody(
      new Request("http://localhost", { method: "POST", body: "{" }),
      z.object({ name: z.string() }),
    );

    expect(result.success).toBe(false);
    if (result.success) throw new Error("Expected malformed JSON to fail validation.");

    const body = await result.response.json();
    expect(result.response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("AC-5.2-5 returns VALIDATION_ERROR with HTTP 400 for an invalid schema", async () => {
    const result = await parseJsonBody(
      new Request("http://localhost", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: 7 }),
      }),
      z.object({ name: z.string() }),
    );

    expect(result.success).toBe(false);
    if (result.success) throw new Error("Expected the request schema to reject the body.");

    const body = await result.response.json();
    expect(result.response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("AC-5.2-5 parses a valid request body", async () => {
    const result = await parseJsonBody(
      new Request("http://localhost", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "行程" }),
      }),
      z.object({ name: z.string() }),
    );

    expect(result).toEqual({ success: true, data: { name: "行程" } });
  });

  it("AC-5.2-5 creates the documented envelope shapes", () => {
    expect(successEnvelope({ id: "event-1" })).toEqual({
      success: true,
      data: { id: "event-1" },
    });
    expect(errorEnvelope("VALIDATION_ERROR", "格式錯誤")).toEqual({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "格式錯誤" },
    });
  });
});
