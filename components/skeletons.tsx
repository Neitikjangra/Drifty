/** Loading placeholders shown the instant a page is opened, while its data streams in. */

function Bar({ className = "" }: { className?: string }) {
  return <div className={`bg-muted animate-pulse rounded-full ${className}`} />;
}

function Card({ className = "" }: { className?: string }) {
  return <div className={`bg-card animate-pulse rounded-2xl border ${className}`} />;
}

export function PageSkeleton({ label = "Loading…" }: { label?: string }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6" role="status" aria-label={label}>
      <Bar className="h-4 w-24" />
      <Bar className="h-8 w-64" />
      <Card className="h-24" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Card key={i} className="h-24" />
        ))}
      </div>
      <span className="sr-only">{label}</span>
    </main>
  );
}

export function ProjectSkeleton() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-6" role="status" aria-label="Opening project">
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-2">
          <Bar className="h-4 w-20" />
          <Bar className="h-7 w-56" />
        </div>
        <div className="flex gap-2">
          <Bar className="h-8 w-24" />
          <Bar className="h-8 w-24" />
        </div>
      </div>
      <Bar className="h-9 w-56" />
      <div className="flex flex-1 flex-col gap-4 lg:flex-row">
        <Card className="h-[60dvh] lg:h-auto lg:min-h-[560px] lg:flex-1" />
        <div className="w-full space-y-4 lg:w-80">
          <Card className="h-56" />
        </div>
      </div>
      <span className="sr-only">Opening project…</span>
    </main>
  );
}
