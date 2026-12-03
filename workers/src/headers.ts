/** Headers the Worker sets on a forwarded upgrade; any copy a client sends is dropped first. */
export const USER_HEADERS = {
  id: "x-room-user-id",
  linked: "x-room-user-linked",
  handle: "x-room-user-handle",
  character: "x-room-user-character",
  pen: "x-room-user-pen",
} as const;
