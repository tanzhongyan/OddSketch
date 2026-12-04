import { afterEach, describe, expect, it, vi } from "vitest";
import { parseSentryDsn } from "./error-reporter";

describe("error reporter", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("parses valid Sentry DSNs and rejects invalid ones", () => {
    expect(parseSentryDsn("https://abc123@o100.ingest.sentry.io/456789")).toEqual({
      envelopeUrl: "https://o100.ingest.sentry.io/api/456789/envelope/",
      publicKey: "abc123",
      dsn: "https://abc123@o100.ingest.sentry.io/456789",
    });
    expect(parseSentryDsn("https://abc123@sentry.example.com/sub/42")).toEqual({
      envelopeUrl: "https://sentry.example.com/sub/api/42/envelope/",
      publicKey: "abc123",
      dsn: "https://abc123@sentry.example.com/sub/42",
    });
    expect(parseSentryDsn("not-a-dsn")).toBeNull();
    expect(parseSentryDsn("https://no-key.sentry.io/123")).toBeNull();
    expect(parseSentryDsn("https://key@sentry.io/not-numeric")).toBeNull();
  });

  it("stays dormant when SENTRY_DSN is unset", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "");
    const { reportServerError } = await import("./error-reporter");
    await expect(reportServerError(new Error("boom"), { requestId: "req-1" })).resolves.toEqual({
      reported: false,
    });
  });

  it("sends a Sentry envelope when SENTRY_DSN is configured", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "https://pub123@o1.ingest.sentry.io/99");
    const { __setErrorReporterTransportForTests, reportServerError } = await import(
      "./error-reporter"
    );

    const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
    __setErrorReporterTransportForTests(async (req) => {
      calls.push(req);
    });

    const rootCause = new Error("root failure");
    const outerError = new Error("boom", { cause: rootCause });
    const res = await reportServerError(outerError, {
      requestId: "req-99",
      path: "/api/trpc/example.list",
      method: "GET",
      digest: "dig-1",
    });
    __setErrorReporterTransportForTests(null);

    expect(res).toEqual({ reported: true });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://o1.ingest.sentry.io/api/99/envelope/");
    expect(calls[0]?.headers["X-Sentry-Auth"]).toContain("sentry_key=pub123");
    expect(calls[0]?.body).toContain('"requestId":"req-99"');
    expect(calls[0]?.body).toContain('"digest":"dig-1"');
    expect(calls[0]?.body).toContain('"value":"root failure"');
    expect(calls[0]?.body).toContain('"stacktrace"');
  });

  it("treats non-2xx Sentry HTTP responses as failed delivery and logs an error", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "https://pub123@o1.ingest.sentry.io/99");
    const { __setErrorReporterTransportForTests, reportServerError } = await import(
      "./error-reporter"
    );
    __setErrorReporterTransportForTests(null);

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("rate limited", { status: 429 }));

    try {
      const res = await reportServerError(new Error("boom"), { requestId: "req-429" });
      expect(res).toEqual({ reported: false });
      expect(errorSpy).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("swallows transport failures cleanly", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "https://pub123@o1.ingest.sentry.io/99");
    const { __setErrorReporterTransportForTests, reportServerError } = await import(
      "./error-reporter"
    );

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    __setErrorReporterTransportForTests(async () => {
      throw new Error("network down");
    });

    const res = await reportServerError(new Error("boom"), { requestId: "req-fail" });
    __setErrorReporterTransportForTests(null);
    errorSpy.mockRestore();

    expect(res).toEqual({ reported: false });
  });
});

describe("error reporter: envelope shape and transport branches", () => {
  afterEach(() => {
    vi.doUnmock("~/shared/config/env");
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("accepts http DSNs and rejects other schemes, a missing key and an empty project path", () => {
    expect(parseSentryDsn("http://k1@localhost:9000/7")).toMatchObject({
      envelopeUrl: "http://localhost:9000/api/7/envelope/",
      publicKey: "k1",
    });
    expect(parseSentryDsn("ftp://k1@sentry.example.com/7")).toBeNull();
    expect(parseSentryDsn("https://sentry.example.com/7")).toBeNull();
    expect(parseSentryDsn("https://k1@sentry.example.com/")).toBeNull();
  });

  it("builds the envelope with the exception chain (cause first), stack frames, tags and environment", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "https://pub9@o2.ingest.sentry.io/12");
    vi.stubEnv("VERCEL_ENV", "development");
    const sent: { url: string; headers: Record<string, string>; body: string }[] = [];
    const { __setErrorReporterTransportForTests, reportServerError } = await import(
      "./error-reporter"
    );
    __setErrorReporterTransportForTests(async (request) => {
      sent.push(request);
    });

    const root = new TypeError("db down");
    root.stack = "TypeError: db down\n    at query (/app/db.ts:10:5)\n    at /app/x.ts:3:1";
    const top = new Error("checkout failed", { cause: root });
    top.stack = "Error: checkout failed\n    at pay (/app/pay.ts:4:9)";

    await expect(
      reportServerError(top, { requestId: "req-9", path: "/pay", method: "POST", digest: "d1" }),
    ).resolves.toEqual({ reported: true });

    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe("https://o2.ingest.sentry.io/api/12/envelope/");
    expect(sent[0]?.headers["X-Sentry-Auth"]).toContain("sentry_key=pub9");
    const [header, item, payloadLine] = String(sent[0]?.body).split("\n");
    expect(JSON.parse(String(header))).toMatchObject({
      dsn: "https://pub9@o2.ingest.sentry.io/12",
    });
    expect(JSON.parse(String(item))).toEqual({ type: "event" });
    const event = JSON.parse(String(payloadLine)) as {
      environment: string;
      tags: Record<string, string>;
      exception: { values: { type: string; value: string; stacktrace?: { frames: unknown[] } }[] };
    };
    expect(event.environment).toBe("development");
    expect(event.tags).toEqual({ requestId: "req-9", path: "/pay", method: "POST", digest: "d1" });
    expect(event.exception.values.map((v) => [v.type, v.value])).toEqual([
      ["TypeError", "db down"],
      ["Error", "checkout failed"],
    ]);
    expect(event.exception.values[0]?.stacktrace?.frames).toEqual([
      { filename: "/app/x.ts", lineno: 3, colno: 1 },
      { function: "query", filename: "/app/db.ts", lineno: 10, colno: 5 },
    ]);
  });

  it("wraps a non-Error throw as an Error and stops on a cause cycle", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "https://pub9@o2.ingest.sentry.io/12");
    const sent: string[] = [];
    const { __setErrorReporterTransportForTests, reportServerError } = await import(
      "./error-reporter"
    );
    __setErrorReporterTransportForTests(async ({ body }) => {
      sent.push(body);
    });

    await reportServerError("plain string", { requestId: "r" });
    const first = JSON.parse(String(sent[0]?.split("\n")[2])) as {
      environment: string;
      tags: Record<string, string>;
      exception: { values: { type: string; value: string; stacktrace?: unknown }[] };
    };
    expect(first.exception.values.map((v) => [v.type, v.value])).toEqual([
      ["Error", "plain string"],
    ]);
    expect(first.environment).toBe("test");
    expect(first.tags).toEqual({ requestId: "r" });

    const looped = new Error("loop") as Error & { cause?: unknown };
    looped.cause = looped;
    await reportServerError(looped, { requestId: "r2" });
    const second = JSON.parse(String(sent[1]?.split("\n")[2])) as {
      exception: { values: unknown[] };
    };
    expect(second.exception.values).toHaveLength(1);
  });

  it("caps the exception chain at three levels", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "https://pub9@o2.ingest.sentry.io/12");
    const sent: string[] = [];
    const { __setErrorReporterTransportForTests, reportServerError } = await import(
      "./error-reporter"
    );
    __setErrorReporterTransportForTests(async ({ body }) => {
      sent.push(body);
    });
    const deep = new Error("l4");
    const l3 = new Error("l3", { cause: deep });
    const l2 = new Error("l2", { cause: l3 });
    const l1 = new Error("l1", { cause: l2 });
    await reportServerError(l1, { requestId: "deep" });
    const event = JSON.parse(String(sent[0]?.split("\n")[2])) as {
      exception: { values: { value: string }[] };
    };
    expect(event.exception.values.map((v) => v.value)).toEqual(["l3", "l2", "l1"]);
  });

  it("uses the default fetch transport: an ok response reports, a rejected one logs the status", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "https://pub9@o2.ingest.sentry.io/12");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { reportServerError } = await import("./error-reporter");

    await expect(reportServerError(new Error("a"), { requestId: "f1" })).resolves.toEqual({
      reported: true,
    });
    await expect(reportServerError(new Error("b"), { requestId: "f2" })).resolves.toEqual({
      reported: false,
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://o2.ingest.sentry.io/api/12/envelope/");
    const logged = JSON.parse(String(errorSpy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(logged).toMatchObject({
      event: "error_reporter.failed",
      requestId: "f2",
      error: "Sentry rejected envelope (429)",
    });
  });

  it("logs an unknown error when the transport rejects with a non-Error value", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "https://pub9@o2.ingest.sentry.io/12");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { __setErrorReporterTransportForTests, reportServerError } = await import(
      "./error-reporter"
    );
    __setErrorReporterTransportForTests(async () => {
      throw "socket reset";
    });

    await expect(reportServerError(new Error("x"), { requestId: "t" })).resolves.toEqual({
      reported: false,
    });
    const logged = JSON.parse(String(errorSpy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(logged).toMatchObject({ error: "unknown error" });
  });

  it("does nothing when SENTRY_DSN is set but is not a valid DSN", async () => {
    vi.resetModules();
    vi.stubEnv("SENTRY_DSN", "https://sentry.example.com/7");
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const { reportServerError } = await import("./error-reporter");
    await expect(reportServerError(new Error("x"), { requestId: "bad" })).resolves.toEqual({
      reported: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
