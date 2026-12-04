"use client";

/* Zero-CLS skeleton for the KPI grid — 4 identical cards with the same
   min-h-[136px] footprint as KpiCard, warm shimmer bars in place of
   label / value / sub. */
function SkeletonCard() {
  return (
    <div className="soft-panel flex min-h-[136px] flex-col justify-between rounded-[22px] p-6">
      <div className="skeleton h-[18px] w-[45%]" />
      <div className="skeleton h-[32px] w-[70%]" />
      <div className="skeleton h-[16px] w-[55%]" />
    </div>
  );
}

export default function SoftKpiSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </div>
  );
}
