"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Wrench,
  CheckCircle2,
  XCircle,
  CopyCheck,
  Trash2,
  Search,
  Boxes,
  ArrowRightLeft,
} from "lucide-react";

import { extractPid2FromBarcode } from "@/lib/barcode";

interface RepairScanRow {
  barcode: string;
  pid2: string;
  tyreName: string;
  removedFromFgs: boolean;
  removedFromLocation: string | null;
  previousOrderName?: string;
  status: string;
  scannedAt: string;
  scannedBy?: string;
}

interface RepairPidSummary {
  pid2: string;
  tyreName: string;
  qty: number;
  fromFgsCount: number;
  fromLocationCount: number;
}

interface RepairScanOutcome {
  barcode: string;
  pid2: string;
  tyreName: string;
  removedFromFgs: boolean;
  removedFromLocation: string | null;
  result: "transferred" | "duplicate" | "unknown_pid";
  message: string;
}

interface OutTabProps {
  onOutChanged?: () => void;
  readOnly?: boolean;
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString();
}

export default function OutTab({ onOutChanged, readOnly = false }: OutTabProps) {
  const [scanMode, setScanMode] = useState<"single" | "multi">("single");
  const [singleInput, setSingleInput] = useState("");
  const [multiInput, setMultiInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [outcomes, setOutcomes] = useState<RepairScanOutcome[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [scans, setScans] = useState<RepairScanRow[]>([]);
  const [pidSummary, setPidSummary] = useState<RepairPidSummary[]>([]);
  const [totals, setTotals] = useState({
    totalRepairQty: 0,
    fromFgsCount: 0,
    fromLocationCount: 0,
  });
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const singleInputRef = useRef<HTMLInputElement>(null);

  const loadRepairData = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/out?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load REPAIR data");
      setScans(data.scans || []);
      setPidSummary(data.pidSummary || []);
      setTotals(
        data.totals || {
          totalRepairQty: 0,
          fromFgsCount: 0,
          fromLocationCount: 0,
        }
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load REPAIR data"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadRepairData(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery, loadRepairData]);

  async function submitBarcodes(barcodesPayload: string) {
    if (!barcodesPayload.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcodes: barcodesPayload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "REPAIR scan failed");

      setOutcomes(data.outcomes || []);
      await loadRepairData(searchQuery);
      onOutChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "REPAIR scan failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSingleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const val = singleInput.trim();
    if (!val) return;
    setSingleInput("");
    await submitBarcodes(val);
    singleInputRef.current?.focus();
  }

  async function handleMultiSubmit(e: React.FormEvent) {
    e.preventDefault();
    const val = multiInput.trim();
    if (!val) return;
    await submitBarcodes(val);
    setMultiInput("");
  }

  async function handleDeleteBarcode(barcode: string) {
    try {
      const res = await fetch(
        `/api/out?barcode=${encodeURIComponent(barcode)}`,
        { method: "DELETE" }
      );
      if (!res.ok) return;
      await loadRepairData(searchQuery);
      onOutChanged?.();
    } catch (err) {
      console.error(err);
    }
  }

  async function handleClearAll() {
    if (!confirm("Clear all scanned REPAIR barcodes?")) return;
    try {
      const res = await fetch("/api/out?all=true", { method: "DELETE" });
      if (!res.ok) return;
      setOutcomes([]);
      await loadRepairData(searchQuery);
      onOutChanged?.();
    } catch (err) {
      console.error(err);
    }
  }

  const multiPreviewCount = useMemo(() => {
    return multiInput
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean).length;
  }, [multiInput]);

  return (
    <section className="space-y-5">
      {/* Scanner Card + Stats */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 text-white shadow-sm">
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  REPAIR Scanner (Transfer from FGS / LOCATION &rarr; REPAIR)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Scanning a barcode here automatically removes it from{" "}
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    FGS
                  </span>{" "}
                  and/or{" "}
                  <span className="font-semibold text-teal-600 dark:text-teal-400">
                    LOCATION
                  </span>{" "}
                  and marks it as{" "}
                  <span className="font-bold text-orange-600 dark:text-orange-400">
                    Transfer to REPAIR
                  </span>
                  .
                </p>
              </div>
            </div>

            {!readOnly && (
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setScanMode("single")}
                  className={`rounded-lg px-3 py-1.5 transition-all cursor-pointer ${
                    scanMode === "single"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Single Scan
                </button>
                <button
                  type="button"
                  onClick={() => setScanMode("multi")}
                  className={`rounded-lg px-3 py-1.5 transition-all cursor-pointer ${
                    scanMode === "multi"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Multiple / Bulk Scan
                </button>
              </div>
            )}
          </div>

          {readOnly ? (
            <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
              View-only access: you can monitor tyres transferred to REPAIR below.
            </div>
          ) : scanMode === "single" ? (
            <form onSubmit={handleSingleSubmit} className="mt-4 space-y-2.5">
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  ref={singleInputRef}
                  type="text"
                  autoFocus
                  value={singleInput}
                  onChange={(e) => setSingleInput(e.target.value)}
                  placeholder="Scan barcode to Transfer to REPAIR (e.g. P-087308L230706493A)..."
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 font-mono text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-orange-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                />
                <button
                  type="submit"
                  disabled={submitting || !singleInput.trim()}
                  className="rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-orange-400 hover:to-rose-500 disabled:opacity-50 cursor-pointer transition-all"
                >
                  {submitting ? "Transferring..." : "Transfer to REPAIR"}
                </button>
              </div>
              {singleInput.trim() && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Extracted PID2:{" "}
                  <span className="font-mono font-bold text-orange-600 dark:text-orange-400">
                    {extractPid2FromBarcode(singleInput)}
                  </span>
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={handleMultiSubmit} className="mt-4 space-y-2.5">
              <textarea
                rows={4}
                value={multiInput}
                onChange={(e) => setMultiInput(e.target.value)}
                placeholder={
                  "Scan or paste multiple barcodes to Transfer to REPAIR (one per line or comma-separated):\nP-087308L230706493A\nP-014205L240100112B"
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-orange-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Detected{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {multiPreviewCount}
                  </strong>{" "}
                  barcodes
                </span>
                <button
                  type="submit"
                  disabled={submitting || multiPreviewCount === 0}
                  className="rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:from-orange-400 hover:to-rose-500 disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? "Transferring..."
                    : `Transfer ${multiPreviewCount} to REPAIR`}
                </button>
              </div>
            </form>
          )}

          {errorMsg && (
            <div className="mt-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {outcomes.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Latest REPAIR Transfer Result ({outcomes.length})
              </p>
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {outcomes.map((o, idx) => (
                  <div
                    key={`${o.barcode}-${idx}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      o.result === "transferred"
                        ? "border-orange-200 dark:border-orange-800/60 bg-orange-50 dark:bg-orange-950/40 text-orange-900 dark:text-orange-200"
                        : o.result === "duplicate"
                        ? "border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                        : "border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {o.result === "transferred" && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
                      )}
                      {o.result === "duplicate" && (
                        <CopyCheck className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                      )}
                      {o.result === "unknown_pid" && (
                        <XCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                      )}
                      <span className="font-mono font-semibold">
                        {o.barcode}
                      </span>
                      <span className="rounded bg-white/80 dark:bg-slate-900/70 px-1.5 py-0.5 font-mono text-[11px]">
                        {o.pid2}
                      </span>
                      {o.tyreName && (
                        <span className="text-[11px] opacity-80">
                          {o.tyreName}
                        </span>
                      )}
                    </div>
                    <span className="font-semibold">{o.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Summary Stats */}
        <div className="lg:col-span-4 grid grid-cols-3 lg:grid-cols-1 gap-3">
          <div className="rounded-2xl border border-orange-200/80 dark:border-orange-900/50 bg-orange-50/70 dark:bg-orange-950/30 p-4 shadow-sm">
            <div className="text-xs font-medium text-orange-700 dark:text-orange-400">
              Total REPAIR Qty
            </div>
            <div className="mt-1 text-2xl font-bold text-orange-900 dark:text-orange-200 tabular-nums">
              {fmtNum(totals.totalRepairQty)}
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 shadow-sm">
            <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Removed from FGS
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
              {fmtNum(totals.fromFgsCount)}
            </div>
          </div>

          <div className="rounded-2xl border border-teal-200/80 dark:border-teal-900/50 bg-teal-50/70 dark:bg-teal-950/30 p-4 shadow-sm">
            <div className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Removed from LOCATION
            </div>
            <div className="mt-1 text-2xl font-bold text-teal-900 dark:text-teal-200 tabular-nums">
              {fmtNum(totals.fromLocationCount)}
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search REPAIR barcode, PID2, Location, or Tyre name..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-orange-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
          />
        </div>

        {!readOnly && totals.totalRepairQty > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
            className="inline-flex items-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All REPAIR
          </button>
        )}
      </div>

      {/* REPAIR QTY Summary by PID2 */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-orange-600 dark:text-orange-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              REPAIR Qty by PID2 ({pidSummary.length} SKUs ·{" "}
              {fmtNum(totals.totalRepairQty)} pcs)
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px] sticky top-0">
              <tr>
                <th className="px-3 py-2.5">PID2</th>
                <th className="px-3 py-2.5">Tyre name</th>
                <th className="px-3 py-2.5 text-right bg-orange-50 dark:bg-orange-950/50 text-orange-900 dark:text-orange-300">
                  REPAIR Qty
                </th>
                <th className="px-3 py-2.5 text-right bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-300">
                  From FGS
                </th>
                <th className="px-3 py-2.5 text-right bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-300">
                  From LOCATION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    Loading REPAIR summary...
                  </td>
                </tr>
              ) : pidSummary.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    No tyres transferred to REPAIR yet.
                  </td>
                </tr>
              ) : (
                pidSummary.map((row) => (
                  <tr
                    key={row.pid2}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {row.pid2}
                    </td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                      {row.tyreName}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-bold text-orange-700 dark:text-orange-300 bg-orange-50/40 dark:bg-orange-950/20">
                      {fmtNum(row.qty)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20">
                      {fmtNum(row.fromFgsCount)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-bold text-teal-700 dark:text-teal-300 bg-teal-50/40 dark:bg-teal-950/20">
                      {fmtNum(row.fromLocationCount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* REPAIR Scanned Barcodes Log */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            REPAIR Transferred Barcodes ({scans.length})
          </h3>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px] sticky top-0">
              <tr>
                <th className="px-3 py-2.5">Barcode</th>
                <th className="px-3 py-2.5">PID2</th>
                <th className="px-3 py-2.5">Tyre name</th>
                <th className="px-3 py-2.5">Removed From</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Transferred At</th>
                {!readOnly && <th className="px-3 py-2.5 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scans.length === 0 ? (
                <tr>
                  <td
                    colSpan={readOnly ? 6 : 7}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    No REPAIR barcodes to display.
                  </td>
                </tr>
              ) : (
                scans.map((s) => (
                  <tr
                    key={s.barcode}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {s.barcode}
                    </td>
                    <td className="px-3 py-2 font-mono text-orange-600 dark:text-orange-400 font-medium whitespace-nowrap">
                      {s.pid2}
                    </td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                      {s.tyreName}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1">
                        {s.removedFromFgs && (
                          <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            FGS{s.previousOrderName ? ` (${s.previousOrderName})` : ""}
                          </span>
                        )}
                        {s.removedFromLocation && (
                          <span className="rounded-full bg-teal-100 dark:bg-teal-950/70 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                            LOC: {s.removedFromLocation}
                          </span>
                        )}
                        {!s.removedFromFgs && !s.removedFromLocation && (
                          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            Direct
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 dark:bg-orange-950/80 px-2.5 py-0.5 text-[11px] font-bold text-orange-800 dark:text-orange-300 ring-1 ring-inset ring-orange-500/30">
                        <ArrowRightLeft className="h-3 w-3" />
                        Transfer to REPAIR
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(s.scannedAt).toLocaleString()}
                    </td>
                    {!readOnly && (
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteBarcode(s.barcode)}
                          title="Remove REPAIR scan"
                          className="inline-flex items-center rounded p-1 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
