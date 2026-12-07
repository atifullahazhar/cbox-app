import React from 'react';

interface LoadingSkeletonProps {
  rows?: number;
  variant?: 'list' | 'card' | 'profile';
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  rows = 3,
  variant = 'list',
}) => {
  if (variant === 'profile') {
    return (
      <div className=" space-y-6">
        <div className="h-44 rounded-2xl cb-shimmer" />
        <div className="flex items-center gap-4 px-4 -mt-12">
          <div className="h-24 w-24 rounded-full bg-cbox-surface border-4 border-cbox-bg" />
          <div className="space-y-2 pt-8">
            <div className="h-5 w-40 rounded cb-shimmer" />
            <div className="h-4 w-28 rounded cb-shimmer" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div className="space-y-4 ">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="rounded-3xl cb-bento-card p-4 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full cb-shimmer" />
              <div className="space-y-2">
                <div className="h-3.5 w-32 rounded cb-shimmer" />
                <div className="h-3 w-20 rounded cb-shimmer" />
              </div>
            </div>
            <div className="h-64 w-full rounded-xl cb-shimmer" />
            <div className="h-3.5 w-3/4 rounded cb-shimmer" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3 ">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 p-3 rounded-2xl cb-bento-card"
        >
          <div className="h-11 w-11 rounded-full cb-shimmer" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-36 rounded cb-shimmer" />
            <div className="h-3 w-24 rounded cb-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
};
