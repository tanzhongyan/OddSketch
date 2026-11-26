/**
 * Build request headers for tRPC client requests, adding the bearer token when available.
 */
export async function buildTrpcHeaders(getToken: () => Promise<string | null>): Promise<Headers> {
  const headers = new Headers();
  headers.set("x-trpc-source", "nextjs-react");
  const token = await getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return headers;
}
