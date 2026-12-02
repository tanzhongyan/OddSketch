// Owner routes sit outside this group: a loading boundary flushes a 200 before their notFound() can answer 404.
import { Skeleton } from "~/shared/components/ui/skeleton";

export default function AdminLoading() {
  return (
    <output className="flex flex-col gap-6" aria-busy="true" aria-label="Loading console screen">
      <Skeleton className="h-10 w-56 rounded-lg" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </output>
  );
}
