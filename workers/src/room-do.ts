import { DurableObject } from "cloudflare:workers";

export class RoomDO extends DurableObject<Env> {
  /** True once the app has initialised this room. */
  async isLive(): Promise<boolean> {
    return (await this.ctx.storage.get("live")) === true;
  }
}
