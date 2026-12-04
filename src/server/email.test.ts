import { afterEach, describe, expect, it, vi } from "vitest";
import { __setEmailTransportForTests, sendEmail } from "./email";

describe("email sender", () => {
  afterEach(() => {
    __setEmailTransportForTests(null);
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses the injected transport in tests", async () => {
    __setEmailTransportForTests(async (message) => {
      expect(message.to).toBe("owner@example.com");
      return { delivered: true, id: "test-id" };
    });
    const result = await sendEmail({ to: "owner@example.com", subject: "Hi", html: "<p>Hi</p>" });
    expect(result).toEqual({ delivered: true, id: "test-id" });
  });

  it("refuses console email outside local development", async () => {
    // NODE_ENV=test here, so the dev shortcut is off and no RESEND_API_KEY is set.
    await expect(sendEmail({ to: "a@b.c", subject: "x", html: "x" })).rejects.toThrow(
      /local development only/,
    );
  });

  describe("Resend transport", () => {
    const loadWithKey = async (key: string) => {
      vi.resetModules();
      vi.stubEnv("RESEND_API_KEY", key);
      vi.stubEnv("EMAIL_FROM", "OddSketch <hi@app.test>");
      return import("./email");
    };

    it("posts the mail to the Resend API with the bearer key and returns the message id", async () => {
      const fakeFetch = vi.fn<typeof fetch>(
        async () => new Response(JSON.stringify({ id: "re_123" }), { status: 200 }),
      );
      vi.stubGlobal("fetch", fakeFetch);
      const { sendEmail: send } = await loadWithKey("re_key_1");

      const result = await send({
        to: "owner@example.com",
        subject: "Receipt",
        html: "<p>Thanks</p>",
        text: "Thanks",
      });

      expect(result).toEqual({ delivered: true, id: "re_123" });
      const [url, init] = fakeFetch.mock.calls[0] ?? [];
      expect(String(url)).toBe("https://api.resend.com/emails");
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer re_key_1");
      expect(JSON.parse(String(init?.body))).toEqual({
        from: "OddSketch <hi@app.test>",
        to: "owner@example.com",
        subject: "Receipt",
        html: "<p>Thanks</p>",
        text: "Thanks",
      });
    });

    it("reports a non-ok response from Resend as an error", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn<typeof fetch>(async () => new Response("{}", { status: 422 })),
      );
      const { sendEmail: send } = await loadWithKey("re_key_2");
      await expect(send({ to: "a@b.c", subject: "x", html: "x" })).rejects.toThrow(
        "Resend rejected the mail with status 422",
      );
    });

    it("returns the id 'unknown' when Resend answers ok without an id", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 })),
      );
      const { sendEmail: send } = await loadWithKey("re_key_3");
      await expect(send({ to: "a@b.c", subject: "x", html: "x" })).resolves.toEqual({
        delivered: true,
        id: "unknown",
      });
    });
  });

  it("prints the mail to the console in local development when no key is set", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("RESEND_API_KEY", "");
    const fakeFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fakeFetch);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const { sendEmail: send } = await import("./email");

    const result = await send({
      to: "dev@example.com",
      subject: "Code",
      html: "<p>1</p>",
      text: "123456",
    });

    expect(result).toEqual({ delivered: false, reason: "dev-console" });
    expect(fakeFetch).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("[dev email] to=dev@example.com subject=Code\n123456");
  });
});
