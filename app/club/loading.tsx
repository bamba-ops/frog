import { Skeleton } from "@/components/ui/skeleton";

export default function ClubLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading club view">
      {/* Top progress bar */}
      <div className="fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-frog-forest/20">
        <div className="animate-frog-progress h-full w-2/5 bg-frog-lime" />
      </div>

      {/* Greeting bar skeleton */}
      <div className="flex items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-5 w-32 rounded-md bg-frog-sage/40" />
          <Skeleton className="h-9 w-64 rounded-md bg-frog-sage/35 sm:w-80" />
        </div>
        <Skeleton className="h-9 w-24 rounded-md bg-frog-sage/35" />
      </div>

      {/* Electric-lime Member Pass Card skeleton */}
      <div className="rounded-2xl border-2 border-frog-ink bg-frog-lime/45 p-6 shadow-frog-sm">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2.5">
            <Skeleton className="h-4 w-44 bg-frog-forest/20" />
            <Skeleton className="h-8 w-52 bg-frog-forest/20" />
          </div>
          <Skeleton className="h-16 w-28 rounded-lg bg-frog-paper/80" />
        </div>
        <div className="mt-6 flex items-center justify-between border-t-2 border-frog-ink/15 pt-4">
          <Skeleton className="h-4 w-28 bg-frog-forest/20" />
          <Skeleton className="h-4 w-32 bg-frog-forest/20" />
        </div>
      </div>

      {/* Quick cards skeleton */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="space-y-3 rounded-xl border-2 border-frog-ink/25 bg-frog-paper p-5"
          >
            <Skeleton className="h-5 w-36 bg-frog-sage/35" />
            <Skeleton className="h-4 w-full bg-frog-sage/25" />
            <Skeleton className="h-9 w-full rounded-md bg-frog-sage/30" />
          </div>
        ))}
      </div>
    </div>
  );
}
