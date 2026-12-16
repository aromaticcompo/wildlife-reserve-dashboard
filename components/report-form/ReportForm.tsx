"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { SpeciesIcon } from "../species/SpeciesIcon";
import { SPECIES_INFO } from "@/data/species";
import { CROPS, HAZARDS, REPORT_TYPES, SEVERITIES, SOURCES, SPECIES } from "@/lib/types";
import { coordinates, cropLabel, labels, optionLabel, place } from "../reports/helpers";
import { replaceQuery } from "../reports/useSelectedReport";
import { affectedChoices, doneHref, placeAt, pointHref, readPoint, zoneChoices } from "./place";

const choices = zoneChoices();
const failure = "The report could not be saved. Try again.";
const row = "flex min-h-11! cursor-pointer items-center gap-2";
const box = "block w-full! min-h-11! rounded border border-border p-2";

function AnimalSelect({ invalid }: { invalid: boolean }) {
  const [species, setSpecies] = useState("");
  const selected = SPECIES.find(id => id === species);
  return <label>Animal
    <span className="flex items-center gap-1.5">
      {selected && <SpeciesIcon species={selected} />}
      <select className="block w-full min-h-11!" name="species" required value={species}
        onChange={event => setSpecies(event.target.value)}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? "species-error" : undefined}>
        <option value="">Choose…</option>
        {SPECIES.map(id => <option key={id} value={id}>{SPECIES_INFO[id].name}</option>)}
      </select>
    </span>
  </label>;
}

export function ReportForm({ onSaved }: { onSaved: () => void }) {
  const query = useSearchParams();
  const point = readPoint(query);
  const zone = point && placeAt(point)?.zone;
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  const [type, setType] = useState("");
  const [left, setLeft] = useState(500);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const expired = message === "Your sign-in has ended.";

  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => { if (message) alert.current?.focus(); }, [message]);

  function error(name: string) {
    if (name === "zone") {
      if (zone) return;
      if (point) return "That point is outside the villages and the reserve. Pick another.";
    }
    return errors[name];
  }

  function aria(name: string) {
    return error(name) ? { "aria-invalid": true, "aria-describedby": name + "-error" } as const : {};
  }

  function hint(name: string) {
    return error(name) && <p className="text-alert" id={name + "-error"}>{error(name)}</p>;
  }

  function select(name: string, title: string, values: readonly string[], initial = "") {
    return <div key={name}>
      <label>{title}
        <select className="block w-full min-h-11!" name={name} required defaultValue={initial} {...aria(name)}>
          {!initial && <option value="">Choose…</option>}
          {values.map(value => <option key={value} value={value}>
            {name === "crop" ? cropLabel(value) : optionLabel(value)}
          </option>)}
        </select>
      </label>
      {hint(name)}
    </div>;
  }

  function radios(name: "severity" | "type", title: string) {
    return <fieldset>
      <legend>{title}</legend>
      <div className={name === "severity" ? "grid grid-cols-2" : ""}>
        {(name === "type" ? REPORT_TYPES : SEVERITIES).map(value =>
          <label key={value} className={row}>
            <input type="radio" required name={name} value={value} {...aria(name)}
              onChange={() => { if (name === "type") setType(value); }} />
            {labels[value]}
          </label>)}
      </div>
      {hint(name)}
    </fieldset>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const issues: Record<string, string> = {};
    setMessage("");
    if (!zone) issues.zone = "Set the place on the map or choose a zone";
    if (!type) issues.type = "Choose a type";
    if (type === "crop_damage") {
      if (!data.get("crop")) issues.crop = "Choose a crop";
      const area = form.querySelector<HTMLInputElement>('[name="areaAcres"]');
      if (!area?.validity.valid) issues.areaAcres = "Enter 0.1 to 9999 acres in steps of 0.1";
    }
    if (type && type !== "disaster" && !data.get("species")) issues.species = "Choose an animal";
    if (type === "disaster" && zone) {
      if (!data.get("hazard")) issues.hazard = "Choose a hazard";
      if (!data.has("affectedZones")) issues.affectedZones = "Choose at least one affected zone";
    }
    if (!data.get("severity")) issues.severity = "Choose a severity";
    if (!data.get("source")) issues.source = "Choose a source";
    if (left < 0) issues.summary = "Use at most 500 characters";
    setErrors(issues);
    const first = Object.keys(issues)[0];
    if (first || !point) {
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[name="' + first + '"]')?.focus());
      return;
    }

    const body = {
      ...Object.fromEntries(data), lng: point[0], lat: point[1],
      areaAcres: type === "crop_damage" ? Number(data.get("areaAcres")) : undefined,
      affectedZones: type === "disaster" ? data.getAll("affectedZones") : undefined,
    };
    setSaving(true);
    try {
      const response = await fetch("/api/reports", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (response.status === 201) {
        const { report } = await response.json();
        replaceQuery(doneHref(window.location.search, report.id));
        window.dispatchEvent(new Event("report-saved"));
        onSaved();
      } else if (response.status === 401) setMessage("Your sign-in has ended.");
      else if (response.status === 400) setMessage((await response.json()).error);
      else setMessage(failure);
    } catch {
      setMessage(failure);
    } finally {
      setSaving(false);
    }
  }

  return <form noValidate onSubmit={submit} className="space-y-4 pb-4 text-text" onChange={event => {
    const name = event.target.name;
    if (errors[name]) setErrors(({ ...remaining }) => {
      delete remaining[name];
      return remaining;
    });
  }}>
    <div className="flex items-center justify-between md:sticky md:top-0 md:z-10 md:bg-panel">
      <h3 ref={heading} tabIndex={-1} className="font-semibold">Log a report</h3>
      <button className="min-h-11!" type="button" disabled={saving}
        onClick={() => replaceQuery(doneHref(window.location.search))}>Cancel</button>
    </div>
    {message && <div role="alert" ref={alert} tabIndex={-1} className="text-alert">
      {message} {expired && <a className="text-forest-800 underline" href="/sign-in">Sign in</a>}
    </div>}
    <fieldset>
      <legend>Place</legend>
      <div aria-live="polite" className="mb-2 text-muted">
        {!point ? "Click the map to set the place" : <>
          {zone && <p>{place(zone)}</p>}{coordinates(point[1], point[0])}
        </>}
        {hint("zone")}
      </div>
      <label>Or choose a zone
        <select className="block min-h-11! w-full" name="zone" value={zone ?? ""} {...aria("zone")}
          onChange={e => {
            const choice = choices.find(c => c.zone === e.target.value);
            if (choice) replaceQuery(pointHref(window.location.search, choice.point));
          }}>
          <option value="" disabled>Choose a zone</option>
          {choices.map(c => <option key={c.zone} value={c.zone}>{c.label}</option>)}
        </select>
      </label>
    </fieldset>
    {radios("type", "Type")}
    {type === "crop_damage" && <>
      {select("crop", "Crop", CROPS)}
      <div>
        <label>Area in acres
          <input className={box} required type="number" name="areaAcres" min="0.1" max="9999" step="0.1" {...aria("areaAcres")} />
        </label>
        {hint("areaAcres")}
      </div>
    </>}
    {type && type !== "disaster" && <div>
      <AnimalSelect invalid={!!error("species")} />
      {hint("species")}
    </div>}
    {type === "disaster" && zone && <>
      {select("hazard", "Hazard", HAZARDS)}
      <fieldset key={zone}>
        <legend>Affected zones</legend>
        {affectedChoices(zone).map(c => <label className={row} key={c.zone}>
          <input type="checkbox" name="affectedZones" value={c.zone} defaultChecked={zone === c.zone} {...aria("affectedZones")} />
          {c.label}
        </label>)}
        {hint("affectedZones")}
      </fieldset>
    </>}
    {radios("severity", "Severity")}
    {select("source", "Source", SOURCES, "villager_call")}
    <div>
      <label>Summary (optional)
        <textarea name="summary" className={box} rows={4} maxLength={500} {...aria("summary")}
          onChange={e => setLeft(500 - e.target.value.length)} />
      </label>
      <p aria-live="polite" className="text-muted">{left < 50 && left + " characters left"}</p>
      {hint("summary")}
    </div>
    <button className="min-h-11! w-full rounded border border-forest-700 disabled:opacity-60" disabled={saving}>
      {saving ? "Saving…" : "Save report"}
    </button>
  </form>;
}
