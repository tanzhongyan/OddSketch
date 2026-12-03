import { beforeEach, describe, expect, it, vi } from "vitest";
import { equippedOf } from "~/features/cosmetics/server";
import { workerAuthorized } from "~/server/worker-auth";
import { GET } from "./route";

vi.mock("~/server/worker-auth", () => ({ workerAuthorized: vi.fn() }));
vi.mock("~/features/cosmetics/server", () => ({ equippedOf: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));

const USER = "11111111-1111-4111-8111-111111111111";
const get = (query: string) =>
  GET(new Request(`http://localhost/api/internal/rooms/looks${query}`));

describe("GET /api/internal/rooms/looks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(workerAuthorized).mockReturnValue(true);
  });

  it("answers 401 without the Worker secret and reads nothing", async () => {
    vi.mocked(workerAuthorized).mockReturnValue(false);
    const response = await get(`?user=${USER}`);
    expect(response.status).toBe(401);
    expect(equippedOf).not.toHaveBeenCalled();
  });

  it("answers 400 for a user id that is not a uuid", async () => {
    expect((await get("?user=not-a-uuid")).status).toBe(400);
    expect(equippedOf).not.toHaveBeenCalled();
  });

  it("returns the equipped character and pen", async () => {
    vi.mocked(equippedOf).mockResolvedValue({
      tool: "wobble-spade",
      character: "lil-cloud",
      pen: "comet-crayon",
      frame: "doodle-box",
    } as Awaited<ReturnType<typeof equippedOf>>);
    const response = await get(`?user=${USER}`);
    expect(await response.json()).toEqual({ character: "lil-cloud", pen: "comet-crayon" });
  });

  it("returns null for an id that is not in the catalogue, so the room uses its default", async () => {
    vi.mocked(equippedOf).mockResolvedValue({
      tool: "wobble-spade",
      character: "retired-thing",
      pen: "plain-crayon",
      frame: "doodle-box",
    } as Awaited<ReturnType<typeof equippedOf>>);
    const response = await get(`?user=${USER}`);
    expect(await response.json()).toEqual({ character: null, pen: "plain-crayon" });
  });
});
