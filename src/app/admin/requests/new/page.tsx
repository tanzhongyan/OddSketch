import { RequestNewScreen, requestPrefillFrom } from "~/features/admin";

export default async function AdminNewRequestPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RequestNewScreen prefill={requestPrefillFrom(await searchParams)} />;
}
