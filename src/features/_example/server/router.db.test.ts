import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { callerAs } from "~/server/api/test-session";
import { __setEmailTransportForTests } from "~/server/email";

describe("example router", () => {
  afterEach(() => {
    __setEmailTransportForTests(null);
  });

  // Session ids are Supabase user ids (uuid), so each name maps to one random uuid.
  const uuids = new Map<string, string>();
  const callerFor = (name: string) => {
    let id = uuids.get(name);
    if (!id) {
      id = randomUUID();
      uuids.set(name, id);
    }
    return callerAs({ id, linked: true, provider: null, aal: "aal1", totpAt: null });
  };

  it("create notifies the owner and enforces tenant isolation", async () => {
    const sent: string[] = [];
    __setEmailTransportForTests(async (message) => {
      sent.push(message.subject);
      return { delivered: true, id: "test" };
    });
    const alice = callerFor("example-alice");
    const created = await alice.example.create({ title: "Sliced", body: "thin" });
    expect(created.title).toBe("Sliced");
    expect(sent).toHaveLength(1);

    const bob = callerFor("example-bob");
    await expect(bob.example.get({ id: created.id })).rejects.toThrow();
    await expect(bob.example.delete({ id: created.id })).rejects.toThrow();
    expect((await alice.example.delete({ id: created.id })).success).toBe(true);
  });
});
