export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-[#FAF8F4]">
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-[#E6E1D8] bg-[#FAF8F4]/90 px-6 py-3 backdrop-blur-md">
        <div className="h-6 w-32 animate-pulse rounded-lg bg-[#F3EFE7]" />
        <div className="h-8 w-8 animate-pulse rounded-full bg-[#F3EFE7]" />
      </div>

      <div className="mx-auto max-w-6xl space-y-6 p-5 lg:p-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="rounded-3xl border border-[#E6E1D8] bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between">
                <div className="h-3 w-24 animate-pulse rounded bg-[#F3EFE7]" />
                <div className="h-8 w-8 animate-pulse rounded-xl bg-[#F3EFE7]" />
              </div>
              <div className="mt-4 h-7 w-16 animate-pulse rounded bg-[#F3EFE7]" />
              <div className="mt-2 h-3 w-32 animate-pulse rounded bg-[#F3EFE7]" />
            </div>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {[1, 2].map((panel) => (
            <div
              key={panel}
              className="min-h-[380px] rounded-3xl border border-[#E6E1D8] bg-white p-6 shadow-sm"
            >
              <div className="mb-6 h-4 w-40 animate-pulse rounded bg-[#F3EFE7]" />
              <div className="space-y-4">
                {[1, 2, 3, 4].map((row) => (
                  <div
                    key={row}
                    className="h-12 w-full animate-pulse rounded-2xl bg-[#F3EFE7]"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
