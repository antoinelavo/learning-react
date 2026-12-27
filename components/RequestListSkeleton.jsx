import { SkeletonGroup, Skeleton, cardClasses } from '@/components/ui';

// Placeholder for the collapsed cards on /students and /hagwon-requests.
export default function RequestListSkeleton({ count = 4 }) {
  return (
    <SkeletonGroup className="space-y-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={cardClasses({ padding: 'sm' })}>
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
          <div className="flex gap-2 mt-3">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-14 rounded-full" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
          <Skeleton className="h-3 w-32 mt-3 bg-gray-100" />
        </div>
      ))}
    </SkeletonGroup>
  );
}
