/** The app's JSON 404, the same for an unknown API route and a refused admin route. */
export const notFoundResponse = (): Response =>
  Response.json({ error: "Not found" }, { status: 404 });
