import cx from './cx';

// One grey placeholder block. Size and shape come from `className`.
export function Skeleton({ className }) {
  return <div className={cx('rounded bg-gray-200', className)} />;
}

// Wraps a page's placeholder blocks: pulses them together and gives screen
// readers one "loading" message.
export default function SkeletonGroup({ className, children }) {
  return (
    <div role="status" className={cx('animate-pulse motion-reduce:animate-none', className)}>
      <span className="sr-only">불러오는 중</span>
      {children}
    </div>
  );
}
