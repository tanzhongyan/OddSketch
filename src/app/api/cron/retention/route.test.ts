import { beforeEach, describe, expect, it, vi } from "vitest";
import { inRequestScope } from "~/server/api/request-scope";
import { cronAuthorized, unauthorized } from "~/server/cron";
import { runRetention } from "~/server/retention";
import { GET as handler } from "./route";

const GET = inRequestScope(handler);

vi.mock("~/server/cron", () => ({
  cronAuthorized: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "Unauthorized" }, { status: 401 })),
}));

vi.mock("~/server/retention", () => ({
  runRetention: vi.fn(),
}));

vi.mock("~/server/db", () => ({
  db: {},
}));

describe("GET /api/cron/retention", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("answers 401 without the secret and runs nothing", async () => {
    vi.mocked(cronAuthorized).mockReturnValue(false);

    const request = new Request("http://localhost/api/cron/retention");
    const response = await GET(request);

    expect(cronAuthorized).toHaveBeenCalledWith(request);
    expect(unauthorized).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
    expect(runRetention).not.toHaveBeenCalled();
  });

  it("answers 200 with the report", async () => {
    vi.mocked(cronAuthorized).mockReturnValue(true);
    const mockReport = {
      strokesCleared: 3,
      roomsDeleted: 1,
      matchResultsDeleted: 2,
      adsDeleted: 0,
      votesDeleted: 4,
      auditDeleted: 0,
      productEventsDeleted: 0,
      partnerApplicationsDeleted: 0,
      issuancesDeleted: 0,
      impressionsDeleted: 0,
      errors: {},
    };
    vi.mocked(runRetention).mockResolvedValue(mockReport);

    const request = new Request("http://localhost/api/cron/retention");
    const response = await GET(request);

    expect(cronAuthorized).toHaveBeenCalledWith(request);
    expect(runRetention).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(mockReport);
  });

  it("answers 500 with the report when a rule failed", async () => {
    vi.mocked(cronAuthorized).mockReturnValue(true);
    const failedReport = {
      strokesCleared: 0,
      roomsDeleted: 1,
      matchResultsDeleted: 0,
      adsDeleted: 0,
      votesDeleted: 0,
      auditDeleted: 0,
      productEventsDeleted: 0,
      partnerApplicationsDeleted: 0,
      issuancesDeleted: 0,
      impressionsDeleted: 0,
      errors: { strokes: "database timeout" },
    };
    vi.mocked(runRetention).mockResolvedValue(failedReport);

    const request = new Request("http://localhost/api/cron/retention");
    const response = await GET(request);

    expect(cronAuthorized).toHaveBeenCalledWith(request);
    expect(runRetention).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual(failedReport);
  });
});
