export default function Home() {
  return (
    <>
      <header className="border-b border-border bg-panel px-5 py-4">
        <h1 className="text-lg font-semibold text-forest-900">
          Wildlife reserve dashboard
        </h1>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <main className="grid h-[60vh] place-items-center text-muted md:order-2 md:h-auto md:flex-1">
          <h2 className="text-sm font-medium">Map</h2>
        </main>
        <aside
          aria-labelledby="reports-heading"
          className="border-t border-border bg-panel p-5 md:order-1 md:w-80 md:shrink-0 md:border-t-0 md:border-r"
        >
          <h2 id="reports-heading" className="font-semibold text-forest-900">
            Reports
          </h2>
          <p className="mt-2 text-sm text-muted">No reports yet.</p>
        </aside>
      </div>
    </>
  );
}
