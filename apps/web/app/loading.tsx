export default function Loading() {
  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-slate-950 animate-pulse"
      aria-busy="true"
      aria-label="Đang tải dữ liệu thị trường vàng"
    >
      {/* Ticker Skeleton */}
      <div className="h-10 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800" />

      {/* Header Skeleton */}
      <div className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between">
          <div className="h-9 w-40 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="hidden lg:flex gap-4">
            <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="h-8 w-36 rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>

      {/* Main Content Skeleton */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-col md:flex-row justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-3">
            <div className="h-6 w-52 rounded-full bg-amber-100 dark:bg-amber-500/20" />
            <div className="h-8 w-80 max-w-full rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-96 max-w-full rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="h-16 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
        </div>

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-32 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-7 w-36 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800/60" />
            </div>
          ))}
        </div>

        {/* Chart Placeholder */}
        <div className="h-96 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6" />
      </div>
    </div>
  );
}
