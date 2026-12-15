"use client";

import Link from "next/link";
import { useState } from "react";
import { STATUSES, type Status } from "@/lib/types";

const labels = {
  new: "Reopen",
  acknowledged: "Acknowledge",
  responding: "Start responding",
  resolved: "Resolve",
};

type Props = { id: string; status: Status; retry: () => void };

export function StatusButtons({ id, status, retry }: Props) {
  const [state, setState] = useState<"idle" | "pending" | "expired" | "failed">("idle");

  async function change(next: Status) {
    setState("pending");
    try {
      const response = await fetch(`/api/reports/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (response.ok || response.status === 409) {
        setState("idle");
        retry();
      } else {
        setState(response.status === 401 ? "expired" : "failed");
      }
    } catch {
      setState("failed");
    }
  }

  return (
    <div role="group" aria-label="Change status" className="mt-3 flex flex-wrap gap-2">
      {STATUSES.filter((next) => next !== status).map((next) => (
        <button key={next} disabled={state === "pending"} onClick={() => change(next)}
          className="min-h-11 rounded border border-border px-2 disabled:opacity-50">
          {labels[next]}
        </button>
      ))}
      {state === "expired" && <p role="alert">Your sign-in has ended. <Link className="underline" href="/sign-in">Sign in again.</Link></p>}
      {state === "failed" && <p role="alert">The status could not be changed. Try again.</p>}
    </div>
  );
}
