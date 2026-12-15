import { VillagePopup } from "@/components/map/layers/VillagePopup";
import { ReportsPanel } from "@/components/reports/ReportsPanel";
import { GeographySummary } from "@/components/map/layers/GeographySummary";
import { GeographyLayer } from "@/components/map/layers/geography";
import { SatelliteMap } from "@/components/map";

export default function Home() {
  return (
    <>
      <header className="border-b border-border bg-panel px-5 py-4">
        <h1 className="text-lg font-semibold text-forest-900">
          Wildlife reserve dashboard
        </h1>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <main className="relative h-[60vh] md:order-2 md:h-auto md:flex-1">
          <h2 className="sr-only">Map</h2>
          <SatelliteMap className="absolute inset-0">
            <GeographyLayer />
            <GeographySummary />
            <VillagePopup />
          </SatelliteMap>
        </main>
        <aside
          aria-labelledby="reports-heading"
          className="border-t border-border bg-panel p-5 md:order-1 md:flex md:flex-col md:w-80 md:shrink-0 md:border-t-0 md:border-r"
        >
          <h2 id="reports-heading" tabIndex={-1} className="font-semibold text-forest-900">
            Reports
          </h2>
          <ReportsPanel />
        </aside>
      </div>
    </>
  );
}
