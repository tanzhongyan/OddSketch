import { ProfileSkeleton } from "~/features/profile";

export default function ProfileLoading() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-4 min-[700px]:px-6">
      <ProfileSkeleton />
    </main>
  );
}
