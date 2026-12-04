import { beforeEach, describe, expect, it, vi } from "vitest";
import { runCampaignTransitions } from "~/features/ad-bounties/server/campaigns";
import { inRequestScope } from "~/server/api/request-scope";
import { db } from "~/server/db";
import { GET as handler } from "./route";

const GET = inRequestScope(handler);

vi.mock("~/features/ad-bounties/server/campaigns", () => ({
  runCampaignTransitions: vi.fn(),
}));

vi.mock("~/server/db", () => ({
  db: {},
}));

describe("GET /api/cron/campaigns", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("answers 401 without the secret and runs nothing", async () => {
    const request = new Request("http://localhost/api/cron/campaigns");
    const response = await GET(request);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
    expect(runCampaignTransitions).not.toHaveBeenCalled();
  });

  it("answers 200 with the advanced count", async () => {
    const mockReport = { advanced: 2, failures: [] };
    vi.mocked(runCampaignTransitions).mockResolvedValue(mockReport);

    const request = new Request("http://localhost/api/cron/campaigns", {
      headers: { Authorization: "Bearer test-cron-secret" },
    });
    const response = await GET(request);

    expect(runCampaignTransitions).toHaveBeenCalledTimes(1);
    expect(runCampaignTransitions).toHaveBeenCalledWith(db, expect.any(Date));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(mockReport);
  });

  it("answers 500 with the failures listed when one campaign failed", async () => {
    const failedReport = {
      advanced: 1,
      failures: [{ id: "11111111-1111-4111-8111-111111111111", message: "database timeout" }],
    };
    vi.mocked(runCampaignTransitions).mockResolvedValue(failedReport);

    const request = new Request("http://localhost/api/cron/campaigns", {
      headers: { Authorization: "Bearer test-cron-secret" },
    });
    const response = await GET(request);

    expect(runCampaignTransitions).toHaveBeenCalledTimes(1);
    expect(runCampaignTransitions).toHaveBeenCalledWith(db, expect.any(Date));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual(failedReport);
  });
});
