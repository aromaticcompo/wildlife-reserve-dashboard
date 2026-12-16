import { labels } from "@/components/reports/helpers";
import { CROP_INFO } from "@/data/crops";
import { formatAcres, type cropSummary } from "./cropSummary";

export function CropSummary({ summary }: { summary: ReturnType<typeof cropSummary> }) {
  const { reports, acres, crops, animals } = summary;
  const area = formatAcres(acres);
  return (
    <div className="px-3 pb-2">
      <h4 className="font-medium text-forest-900">Crop damage</h4>
      {reports === 0 ? <p>No crop damage in this range</p> : (
        <>
          <p>{area} {area === "1" ? "acre" : "acres"} in {reports} {reports === 1 ? "report" : "reports"}</p>
          {crops.length > 0 && <p>Crops: {crops.map(id => CROP_INFO[id].name).join(", ")}</p>}
          {animals.length > 0 && <p>Animals: {animals.map(id => labels[id]).join(", ")}</p>}
        </>
      )}
    </div>
  );
}
