import { BillboardGridSkeleton } from "~/features/ad-bounties";
import { Skeleton } from "~/shared/components/ui/skeleton";

export default function BoardLoading() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-4 min-[700px]:px-6">
      <Skeleton className="h-12 w-56" />
      <BillboardGridSkeleton />
    </main>
  );
}
