import { SponsorSkeleton } from "~/features/sponsor";
import { Skeleton } from "~/shared/components/ui/skeleton";

export default function SponsorLoading() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-3 py-6 min-[700px]:px-6">
      <Skeleton className="h-14 w-3/4" />
      <Skeleton className="h-16 w-full" />
      <SponsorSkeleton />
    </main>
  );
}
