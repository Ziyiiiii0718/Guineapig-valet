// @vitest-environment node

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

const { createServerClient, getUser } = vi.hoisted(() => {
  const getUser = vi.fn();
  return { getUser, createServerClient: vi.fn(() => ({ auth: { getUser } })) };
});

vi.mock("@supabase/ssr", () => ({ createServerClient }));

describe("guest demo session boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:9");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "synthetic-only");
    getUser.mockResolvedValue({ data: { user: null } });
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each(["/demo", "/demo/", "/demo/photos", "/demo?view=dashboard"])(
    "skips the session client for %s even with a cookie",
    async (path) => {
      const response = await proxy(
        new NextRequest(`http://127.0.0.1${path}`, {
          headers: { cookie: "synthetic-session=present" },
        }),
      );
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(createServerClient).not.toHaveBeenCalled();
      expect(getUser).not.toHaveBeenCalled();
    },
  );

  it.each(["/demolition", "/demo-other"])(
    "still processes sessions for %s",
    async (path) => {
      await proxy(new NextRequest(`http://127.0.0.1${path}`));
      expect(createServerClient).toHaveBeenCalledOnce();
      expect(getUser).toHaveBeenCalledOnce();
    },
  );

  it.each(["/dashboard", "/pets", "/photos/demo", "/albums"])(
    "still redirects signed-out visitors at %s",
    async (path) => {
      const response = await proxy(new NextRequest(`http://127.0.0.1${path}`));
      expect(new URL(response.headers.get("location")!).pathname).toBe(
        "/login",
      );
      expect(getUser).toHaveBeenCalledOnce();
    },
  );
});
