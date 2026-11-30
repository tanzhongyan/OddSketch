import { Skeleton } from "~/shared/components/ui/skeleton";

export default function RoomsLoading() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-4 min-[700px]:px-6">
      <Skeleton className="h-12 w-56" />
      <div role="status" aria-label="Loading rooms" className="flex flex-col gap-3">
        <Skeleton className="h-14 w-72" />
        <Skeleton className="h-24 w-full max-w-xl" />
      </div>
    </main>
  );
}
