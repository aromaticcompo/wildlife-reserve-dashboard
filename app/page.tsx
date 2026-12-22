import { Suspense } from "react";
import { AlertZones } from "@/components/alerts/AlertZones";
import { FlashBanner } from "@/components/alerts/FlashBanner";
import Link from "next/link";
import { currentStaff } from "@/lib/auth";
import { signOut } from "./sign-in/actions";
import { ReportPins } from "@/components/map/layers/ReportPins";
import { PlacePicker } from "@/components/report-form/PlacePicker";
import { VillagePopup } from "@/components/map/layers/VillagePopup";
import { ReportsPanel } from "@/components/reports/ReportsPanel";
import { GeographySummary } from "@/components/map/layers/GeographySummary";
import { GeographyLayer } from "@/components/map/layers/geography";
import { SatelliteMap } from "@/components/map";

async function StaffMenu() {
  const staff = await currentStaff();
  return staff ? (
    <form action={signOut} className="flex min-w-0 items-center gap-3">
      <span className="truncate text-sand-200">Signed in as {staff.name}</span>
      <button className="shrink-0 font-semibold text-ochre-200 underline">Sign out</button>
    </form>
  ) : (
    <Link href="/sign-in" className="font-semibold text-ochre-200 underline">Staff sign-in</Link>
  );
}

async function StaffReports() {
  return <ReportsPanel staff={await currentStaff()} />;
}

async function MapControls() {
  const staff = !!(await currentStaff());
  return <>
    <VillagePopup staff={staff} />
    <ReportPins staff={staff} />
    {staff && <PlacePicker />}
  </>;
}

export default function Home() {
  return (
    <>
      <header className="flex items-center justify-between gap-3 whitespace-nowrap text-sm border-b-4 border-ochre-600 bg-forest-900 px-5 py-4">
        <a href="#reports-heading" className="skip-link">Skip to reports</a>
        <h1 className="shrink-0 font-semibold sm:text-lg text-panel">
          Wildlife<span className="max-sm:sr-only text-ochre-200"> reserve dashboard</span>
        </h1>
        <Suspense fallback={null}><StaffMenu /></Suspense>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <main className="relative flex h-[55vh] flex-col md:order-2 md:h-auto md:flex-1">
          <Suspense fallback={null}><FlashBanner /></Suspense>
          <h2 className="sr-only">Map</h2>
          <div className="relative flex-1">
            <SatelliteMap className="absolute inset-0">
              <GeographyLayer />
              <Suspense fallback={null}><AlertZones /></Suspense>
              <GeographySummary />
              <Suspense fallback={null}><MapControls /></Suspense>
            </SatelliteMap>
          </div>
        </main>
        <aside
          aria-labelledby="reports-heading"
          className="border-t border-border bg-panel p-5 md:order-1 md:flex md:flex-col md:w-80 md:shrink-0 md:border-t-0 md:border-r"
        >
          <h2 id="reports-heading" tabIndex={-1} className="text-xl font-semibold text-forest-900">
            Reports
          </h2>
          <Suspense fallback={null}><StaffReports /></Suspense>
        </aside>
      </div>
      <footer className="border-t-4 border-ochre-600 bg-forest-900 px-5 py-3 text-sm text-sand-200">
        <p>
          <span className="font-semibold text-ochre-200">Credits</span>{" "}
          <span aria-hidden="true" className="hidden sm:inline">· </span>
          <span className="block sm:inline">
            <span className="font-semibold text-panel">Abhiram Tapoonidhi</span>: front-end &amp; back-end development, testing
          </span>{" "}
          <span aria-hidden="true" className="hidden sm:inline">· </span>
          <span className="block sm:inline">
            <span className="font-semibold text-panel">Syeda Siddique Hafiza</span>: UI theme design, presentation lead, testing
          </span>
        </p>
      </footer>
    </>
  );
}
