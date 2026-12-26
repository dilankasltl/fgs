"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Barcode,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  CopyCheck,
  Trash2,
  Search,
  ChevronDown,
  ChevronRight,
  Layers,
  Sparkles,
} from "lucide-react";

import { extractPid2FromBarcode } from "@/lib/barcode";

interface OrderItemWithFgs {
  rowNum: number;
  pid2: string;
  tyreName: string;
  qty: number;
  fgsCount?: number;
  availableStock: number;
}

interface OrderSummaryWithFgs {
  colLetter: string;
  colIndex: number;
  orderQty: number;
  month: string;
  orderNo: string;
  orderName: string;
  itemCount: number;
  totalItemQty: number;
  fgsTotal: number;
  items: OrderItemWithFgs[];
}

interface FgsScanRow {
  barcode: string;
  pid2: string;
  tyreName: string;
  matchedOrderCol: string | null;
  matchedOrderNo: string;
  matchedOrderName: string;
  status: "allocated" | "excess";
  fromOutInvert?: boolean;
  scannedAt: string;
}

interface ScanOutcome {
  barcode: string;
  pid2: string;
  tyreName: string;
  result: "allocated" | "excess" | "duplicate" | "unknown_pid";
  fromOutInvert?: boolean;
  matchedOrderCol: string | null;
  matchedOrderNo: string;
  matchedOrderName: string;
  message: string;
}

interface FgsTabProps {
  onFgsChanged?: () => void;
  refreshKey?: number;
  readOnly?: boolean;
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString();
}

export default function FgsTab({
  onFgsChanged,
  refreshKey,
  readOnly = false,
}: FgsTabProps) {
  const [scanMode, setScanMode] = useState<"single" | "multi">("single");
  const [singleInput, setSingleInput] = useState("");
  const [multiInput, setMultiInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [outcomes, setOutcomes] = useState<ScanOutcome[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [scans, setScans] = useState<FgsScanRow[]>([]);
  const [orderSummary, setOrderSummary] = useState<OrderSummaryWithFgs[]>([]);
  const [totals, setTotals] = useState({
    totalScanned: 0,
    totalAllocated: 0,
    totalExcess: 0,
  });
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "allocated" | "excess">("all");
  const [onlyOrdersWithFgs, setOnlyOrdersWithFgs] = useState(true);
  const [expandedCol, setExpandedCol] = useState<string | null>(null);

  const singleInputRef = useRef<HTMLInputElement>(null);

  const loadFgsData = useCallback(
    async (q: string, status: "all" | "allocated" | "excess") => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (status !== "all") params.set("status", status);
        const res = await fetch(`/api/fgs?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load FGS data");
        setScans(data.scans || []);
        setOrderSummary(data.orderSummary || []);
        setTotals(
          data.totals || { totalScanned: 0, totalAllocated: 0, totalExcess: 0 }
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load FGS data"
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFgsData(searchQuery, statusFilter);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery, statusFilter, refreshKey, loadFgsData]);

  async function submitBarcodes(barcodesPayload: string) {
    if (!barcodesPayload.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/fgs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcodes: barcodesPayload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Scan failed");

      setOutcomes(data.outcomes || []);
      await loadFgsData(searchQuery, statusFilter);
      onFgsChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Scan failed");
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
        `/api/fgs?barcode=${encodeURIComponent(barcode)}`,
        { method: "DELETE" }
      );
      if (!res.ok) return;
      await loadFgsData(searchQuery, statusFilter);
      onFgsChanged?.();
    } catch (err) {
      console.error(err);
    }
  }

  async function handleClearAll() {
    if (!confirm("Clear all scanned FGS barcodes?")) return;
    try {
      const res = await fetch("/api/fgs?all=true", { method: "DELETE" });
      if (!res.ok) return;
      setOutcomes([]);
      await loadFgsData(searchQuery, statusFilter);
      onFgsChanged?.();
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

  const displayedOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orderSummary.filter((o) => {
      if (onlyOrdersWithFgs && o.fgsTotal === 0) return false;
      if (!q) return true;
      return (
        o.orderName.toLowerCase().includes(q) ||
        o.orderNo.toLowerCase().includes(q) ||
        o.items.some(
          (it) =>
            it.pid2.toLowerCase().includes(q) ||
            it.tyreName.toLowerCase().includes(q)
        )
      );
    });
  }, [orderSummary, onlyOrdersWithFgs, searchQuery]);

  return (
    <section className="space-y-5">
      {/* Scanner Card + Stats */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-sm">
                <Barcode className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  FGS Barcode Scanner
                  <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Extracts PID2 left of{" "}
                  <code className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                    L
                  </code>{" "}
                  or{" "}
                  <code className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                    M
                  </code>{" "}
                  (e.g.{" "}
                  <code className="font-mono">P-087308L...</code> /{" "}
                  <code className="font-mono">P-010925M...</code> &rarr;{" "}
                  <code className="font-mono font-semibold text-blue-600 dark:text-sky-400">
                    P-010925
                  </code>
                  ) and matches the first open Work Order.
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
              View-only access: you can inspect all live FGS allocations, Excess barcodes, and scan logs below.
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
                  placeholder="Scan barcode here (e.g. P-087308L230706493A) and press Enter..."
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 font-mono text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="submit"
                  disabled={submitting || !singleInput.trim()}
                  className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 cursor-pointer transition-all"
                >
                  {submitting ? "Matching..." : "Scan & Match"}
                </button>
              </div>
              {singleInput.trim() && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Extracted PID2:{" "}
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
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
                  "Scan or paste multiple barcodes (one per line or comma-separated):\nP-087308L230706493A\nP-014205L240100112B"
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                  className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? "Processing..."
                    : `Process ${multiPreviewCount} Scans`}
                </button>
              </div>
            </form>
          )}

          {errorMsg && (
            <div className="mt-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Latest Scan Outcomes */}
          {outcomes.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Latest Scan Result ({outcomes.length})
              </p>
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {outcomes.map((o, idx) => (
                  <div
                    key={`${o.barcode}-${idx}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      o.result === "allocated"
                        ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200"
                        : o.result === "excess"
                        ? "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200"
                        : o.result === "duplicate"
                        ? "border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                        : "border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {o.result === "allocated" && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      )}
                      {o.result === "excess" && (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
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
                      {o.fromOutInvert && (
                        <span className="rounded-full bg-rose-100 dark:bg-rose-950 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                          FGS INVERT
                        </span>
                      )}
                      {o.tyreName && (
                        <span className="text-[11px] opacity-80">
                          {o.tyreName}
                        </span>
                      )}
                    </div>
                    <span className="font-medium">{o.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Summary Stats */}
        <div className="lg:col-span-4 grid grid-cols-3 lg:grid-cols-1 gap-3">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`text-left rounded-2xl border p-4 shadow-sm transition-all cursor-pointer ${
              statusFilter === "all"
                ? "border-indigo-400 dark:border-indigo-500 ring-2 ring-indigo-500/20 bg-white dark:bg-slate-900"
                : "border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total FGS Scanned
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {fmtNum(totals.totalScanned)}
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) =>
                prev === "allocated" ? "all" : "allocated"
              )
            }
            className={`text-left rounded-2xl border p-4 shadow-sm transition-all cursor-pointer ${
              statusFilter === "allocated"
                ? "border-emerald-400 dark:border-emerald-500 ring-2 ring-emerald-500/25 bg-emerald-50 dark:bg-emerald-950/50"
                : "border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 hover:border-emerald-300 dark:hover:border-emerald-700"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Allocated to Live Orders
              </span>
              <span className="text-[10px] font-semibold text-emerald-600/80 dark:text-emerald-400/80">
                {statusFilter === "allocated" ? "Filtered" : "Click to filter"}
              </span>
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
              {fmtNum(totals.totalAllocated)}
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === "excess" ? "all" : "excess"))
            }
            className={`text-left rounded-2xl border p-4 shadow-sm transition-all cursor-pointer ${
              statusFilter === "excess"
                ? "border-amber-400 dark:border-amber-500 ring-2 ring-amber-500/30 bg-amber-50 dark:bg-amber-950/60"
                : "border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 hover:border-amber-300 dark:hover:border-amber-700"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Excess / No Open Order
              </span>
              <span className="text-[10px] font-semibold text-amber-700/80 dark:text-amber-400/80">
                {statusFilter === "excess" ? "Showing below" : "Click to view"}
              </span>
            </div>
            <div className="mt-1 text-2xl font-bold text-amber-800 dark:text-amber-300 tabular-nums">
              {fmtNum(totals.totalExcess)}
            </div>
          </button>
        </div>
      </div>

      {/* Dedicated Excess / No Open Order Barcodes Panel when Excess card is clicked */}
      {statusFilter === "excess" && (
        <div className="rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="border-b border-amber-200/70 dark:border-slate-800 bg-amber-50/80 dark:bg-amber-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                  Excess / No Open Order Barcodes ({scans.length})
                </h3>
                <p className="text-[11px] text-amber-700/90 dark:text-amber-300/80">
                  Automatically allocates in FIFO order whenever a matching live order arrives on Dropbox Sync.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Close / Show All
            </button>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px] sticky top-0">
                <tr>
                  <th className="px-3 py-2.5">Barcode</th>
                  <th className="px-3 py-2.5">PID2</th>
                  <th className="px-3 py-2.5">Tyre name</th>
                  <th className="px-3 py-2.5">Scanned At</th>
                  {!readOnly && <th className="px-3 py-2.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-slate-500 dark:text-slate-400"
                    >
                      Loading excess barcodes...
                    </td>
                  </tr>
                ) : scans.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-slate-500 dark:text-slate-400"
                    >
                      No Excess / No Open Order barcodes found.
                    </td>
                  </tr>
                ) : (
                  scans.map((s) => (
                    <tr
                      key={`excess-${s.barcode}`}
                      className="hover:bg-amber-50/40 dark:hover:bg-amber-950/20"
                    >
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {s.barcode}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                        {s.pid2}
                      </td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                        {s.tyreName}
                      </td>
                      <td className="px-3 py-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(s.scannedAt).toLocaleString()}
                      </td>
                      {!readOnly && (
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteBarcode(s.barcode)}
                          title="Remove scan"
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
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search barcode, PID2, or Work Order Name..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyOrdersWithFgs}
              onChange={(e) => setOnlyOrdersWithFgs(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-indigo-600"
            />
            Show orders with FGS stock only
          </label>
          {!readOnly && totals.totalScanned > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All Scans
            </button>
          )}
        </div>
      </div>

      {/* Work Order FGS Breakdown */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Work Order Name — FGS Count vs Order Total ({displayedOrders.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Click a Work Order to view PID2 value vs FGS count
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Loading FGS allocations...
            </div>
          ) : displayedOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {onlyOrdersWithFgs
                ? "No Work Orders have scanned FGS tyres yet. Scan a barcode above or uncheck the filter."
                : "No matching Work Orders found."}
            </div>
          ) : (
            displayedOrders.map((order) => {
              const isExpanded = expandedCol === order.colLetter;
              const remaining = Math.max(0, order.orderQty - order.fgsTotal);
              return (
                <div key={order.colLetter}>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCol(isExpanded ? null : order.colLetter)
                    }
                    className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                      )}
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {order.orderName}
                      </span>
                      {order.orderNo && (
                        <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          WO: {order.orderNo}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs tabular-nums">
                      <span className="text-slate-600 dark:text-slate-400">
                        Order Total:{" "}
                        <strong className="text-slate-900 dark:text-white">
                          {fmtNum(order.orderQty)}
                        </strong>
                      </span>
                      <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                        FGS: {fmtNum(order.fgsTotal)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Bal:{" "}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {fmtNum(remaining)}
                        </strong>
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="bg-slate-50/70 dark:bg-slate-950/50 px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px]">
                            <tr>
                              <th className="px-3 py-2">PID2</th>
                              <th className="px-3 py-2">Tyre name</th>
                              <th className="px-3 py-2 text-right">
                                Order Value
                              </th>
                              <th className="px-3 py-2 text-right bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-300">
                                FGS
                              </th>
                              <th className="px-3 py-2 text-right">Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {order.items.map((item) => {
                              const fgs = item.fgsCount || 0;
                              const bal = Math.max(0, item.qty - fgs);
                              return (
                                <tr
                                  key={`${order.colLetter}-${item.rowNum}`}
                                  className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                                >
                                  <td className="px-3 py-2 font-mono font-semibold text-slate-900 dark:text-white">
                                    {item.pid2}
                                  </td>
                                  <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                                    {item.tyreName}
                                  </td>
                                  <td className="px-3 py-2 text-right tabular-nums font-medium text-slate-800 dark:text-slate-200">
                                    {fmtNum(item.qty)}
                                  </td>
                                  <td className="px-3 py-2 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/30">
                                    {fmtNum(fgs)}
                                  </td>
                                  <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-400">
                                    {fmtNum(bal)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Scanned Barcodes Log */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Scanned Barcodes Log ({scans.length})
            {statusFilter !== "all" && (
              <span className="ml-2 rounded-full bg-indigo-100 dark:bg-indigo-950 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                {statusFilter.toUpperCase()} ONLY
              </span>
            )}
          </h3>
          {statusFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Show all scans
            </button>
          )}
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px] sticky top-0">
              <tr>
                <th className="px-3 py-2.5">Barcode</th>
                <th className="px-3 py-2.5">PID2</th>
                <th className="px-3 py-2.5">Tyre name</th>
                <th className="px-3 py-2.5">Work Order Name</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Scanned At</th>
                {!readOnly && <th className="px-3 py-2.5 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scans.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    No barcodes scanned yet.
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
                    <td className="px-3 py-2 font-mono text-indigo-600 dark:text-sky-400 font-medium whitespace-nowrap">
                      {s.pid2}
                    </td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                      {s.tyreName}
                    </td>
                    <td className="px-3 py-2 text-slate-900 dark:text-slate-100 font-medium">
                      {s.matchedOrderName ? (
                        <span>{s.matchedOrderName}</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          —
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {s.status === "allocated" ? (
                          <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            Allocated
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 dark:bg-amber-950/70 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                            Excess
                          </span>
                        )}
                        {s.fromOutInvert && (
                          <span className="rounded-full bg-rose-100 dark:bg-rose-950 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            FGS INVERT
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(s.scannedAt).toLocaleString()}
                    </td>
                    {!readOnly && (
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteBarcode(s.barcode)}
                        title="Remove scan"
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
