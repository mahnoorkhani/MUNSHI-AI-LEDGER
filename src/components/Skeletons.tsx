export function TodaySummarySkeleton() {
  return (
    <div
      className="bg-white border border-[#E6E1D6] rounded-3xl p-5 space-y-4 animate-pulse motion-reduce:animate-none"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between">
        <div className="h-5 w-32 rounded-lg bg-[#E6E1D6]" />
        <div className="h-4 w-20 rounded-lg bg-[#F2EFE8]" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="h-20 rounded-2xl bg-[#F2EFE8]" />
        <div className="h-20 rounded-2xl bg-[#F2EFE8]" />
      </div>
      <div className="space-y-2.5 border-t border-[#E6E1D6] pt-3">
        <div className="h-12 rounded-xl bg-[#FAF8F4]" />
        <div className="h-12 rounded-xl bg-[#FAF8F4]" />
        <div className="h-12 rounded-xl bg-[#FAF8F4]" />
      </div>
    </div>
  );
}

export function ConfirmationSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white border border-[#0F766E]/30 rounded-2xl p-5 space-y-4 animate-pulse motion-reduce:animate-none"
    >
      <span className="sr-only">{label}</span>
      <div className="flex items-center justify-between gap-3">
        <div className="h-5 w-48 rounded-lg bg-[#E6E1D6]" />
        <div className="h-7 w-20 rounded-lg bg-[#F2EFE8]" />
      </div>
      <div className="rounded-2xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 space-y-3">
        <div className="flex justify-between gap-4">
          <div className="h-6 w-36 rounded-lg bg-[#E6E1D6]" />
          <div className="h-5 w-24 rounded-lg bg-[#E6E1D6]" />
        </div>
        <div className="border-t border-[#E6E1D6] pt-3 space-y-2">
          <div className="h-8 w-40 rounded-lg bg-[#E6E1D6]" />
          <div className="h-4 w-56 rounded-lg bg-[#F2EFE8]" />
        </div>
      </div>
      <div className="flex gap-2.5">
        <div className="h-12 w-24 rounded-xl bg-[#F2EFE8]" />
        <div className="h-12 flex-1 rounded-xl bg-[#E6E1D6]" />
      </div>
    </div>
  );
}

export function CustomerListSkeleton() {
  return (
    <div
      className="bg-white border border-[#E6E1D6] rounded-3xl overflow-hidden animate-pulse motion-reduce:animate-none"
      aria-hidden="true"
    >
      <div className="divide-y divide-[#E6E1D6]">
        {[0, 1, 2, 3, 4].map((idx) => (
          <div key={idx} className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3">
            <div className="space-y-2 flex-1">
              <div className="h-4 w-40 rounded-md bg-[#E6E1D6]" />
              <div className="h-3 w-28 rounded-md bg-[#F2EFE8]" />
            </div>
            <div className="h-5 w-20 rounded-md bg-[#E6E1D6]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function RemindersSkeleton() {
  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-pulse motion-reduce:animate-none"
      aria-hidden="true"
    >
      {[0, 1].map((idx) => (
        <div
          key={idx}
          className="bg-white border border-[#E6E1D6] rounded-3xl p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <div className="h-5 w-36 rounded-md bg-[#E6E1D6]" />
              <div className="h-3.5 w-28 rounded-md bg-[#FEE2E2]" />
              <div className="h-3 w-44 rounded-md bg-[#F2EFE8]" />
            </div>
            <div className="h-6 w-24 rounded-md bg-[#FEE2E2]" />
          </div>
          <div className="h-11 w-full rounded-xl bg-[#E6E1D6]" />
        </div>
      ))}
    </div>
  );
}

export function ReminderDraftSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-3.5 space-y-2.5 animate-pulse motion-reduce:animate-none"
    >
      <span className="sr-only">{label}</span>
      <div className="h-3.5 w-11/12 rounded bg-[#E6E1D6]" />
      <div className="h-3.5 w-4/5 rounded bg-[#E6E1D6]" />
      <div className="h-3.5 w-2/3 rounded bg-[#F2EFE8]" />
    </div>
  );
}

export function SummaryLinesSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-2.5 py-1 animate-pulse motion-reduce:animate-none"
    >
      <span className="sr-only">{label}</span>
      <div className="h-3.5 w-full rounded bg-[#E6E1D6]" />
      <div className="h-3.5 w-11/12 rounded bg-[#E6E1D6]" />
      <div className="h-3.5 w-3/4 rounded bg-[#F2EFE8]" />
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse motion-reduce:animate-none" aria-hidden="true">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="h-24 rounded-2xl bg-white border border-[#E6E1D6] p-4 space-y-2">
          <div className="h-3 w-24 rounded bg-[#E6E1D6]" />
          <div className="h-7 w-32 rounded bg-[#E6E1D6]" />
        </div>
        <div className="h-24 rounded-2xl bg-white border border-[#E6E1D6] p-4 space-y-2">
          <div className="h-3 w-24 rounded bg-[#E6E1D6]" />
          <div className="h-7 w-16 rounded bg-[#E6E1D6]" />
        </div>
        <div className="h-24 rounded-2xl bg-white border border-[#E6E1D6] p-4 space-y-2">
          <div className="h-3 w-24 rounded bg-[#E6E1D6]" />
          <div className="h-7 w-32 rounded bg-[#E6E1D6]" />
        </div>
      </div>

      <div className="bg-white border border-[#E6E1D6] rounded-3xl p-5 sm:p-6 space-y-3">
        <div className="h-5 w-48 rounded bg-[#E6E1D6]" />
        <div className="h-3.5 w-full rounded bg-[#F2EFE8]" />
        <div className="h-3.5 w-5/6 rounded bg-[#F2EFE8]" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E6E1D6] rounded-3xl p-5 space-y-3">
          <div className="h-5 w-36 rounded bg-[#E6E1D6]" />
          <div className="h-16 rounded-2xl bg-[#FAF8F4]" />
          <div className="h-16 rounded-2xl bg-[#FAF8F4]" />
          <div className="h-16 rounded-2xl bg-[#FAF8F4]" />
        </div>
        <div className="lg:col-span-5 bg-white border border-[#E6E1D6] rounded-3xl p-5 space-y-3">
          <div className="h-5 w-36 rounded bg-[#E6E1D6]" />
          <div className="h-10 rounded-xl bg-[#FAF8F4]" />
          <div className="h-10 rounded-xl bg-[#FAF8F4]" />
        </div>
      </div>
    </div>
  );
}
