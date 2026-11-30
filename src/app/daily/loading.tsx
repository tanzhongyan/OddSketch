import { Skeleton } from "~/shared/components/ui/skeleton";

export default function DailyLoading() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-4 min-[700px]:px-6">
      <Skeleton className="h-12 w-56" />
      <div role="status" aria-label="Loading today's dig" className="flex max-w-xl flex-col gap-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-14 w-32" />
      </div>
    </main>
  );
}
