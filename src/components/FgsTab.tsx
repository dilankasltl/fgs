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
} from "lucide-react";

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
  scannedAt: string;
}

interface ScanOutcome {
  barcode: string;
  pid2: string;
  tyreName: string;
  result: "allocated" | "excess" | "duplicate" | "unknown_pid";
  matchedOrderCol: string | null;
  matchedOrderNo: string;
  matchedOrderName: string;
  message: string;
}

interface FgsTabProps {
  onFgsChanged?: () => void;
}

function previewPid2(raw: string): string {
  const upper = raw.trim().toUpperCase();
  const idx = upper.indexOf("L");
  return idx > 0 ? upper.slice(0, idx) : upper;
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString();
}

export default function FgsTab({ onFgsChanged }: FgsTabProps) {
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
  const [onlyOrdersWithFgs, setOnlyOrdersWithFgs] = useState(true);
  const [expandedCol, setExpandedCol] = useState<string | null>(null);

  const singleInputRef = useRef<HTMLInputElement>(null);

  const loadFgsData = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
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
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFgsData(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery, loadFgsData]);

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
      await loadFgsData(searchQuery);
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
      await loadFgsData(searchQuery);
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
      await loadFgsData(searchQuery);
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
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Barcode className="h-5 w-5 text-slate-900" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  FGS Barcode Scanner
                </h2>
                <p className="text-xs text-slate-500">
                  Extracts PID2 left of <code className="font-mono font-semibold text-slate-700">L</code> (e.g.{" "}
                  <code className="font-mono">P-087308L230706493A</code> &rarr;{" "}
                  <code className="font-mono font-semibold text-blue-700">P-087308</code>) and matches first open Work Order.
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setScanMode("single")}
                className={`rounded-md px-3 py-1.5 transition-colors cursor-pointer ${
                  scanMode === "single"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Single Scan
              </button>
              <button
                type="button"
                onClick={() => setScanMode("multi")}
                className={`rounded-md px-3 py-1.5 transition-colors cursor-pointer ${
                  scanMode === "multi"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Multiple / Bulk Scan
              </button>
            </div>
          </div>

          {scanMode === "single" ? (
            <form onSubmit={handleSingleSubmit} className="mt-4 space-y-2.5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  ref={singleInputRef}
                  type="text"
                  autoFocus
                  value={singleInput}
                  onChange={(e) => setSingleInput(e.target.value)}
                  placeholder="Scan barcode here (e.g. P-087308L230706493A) and press Enter..."
                  className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting || !singleInput.trim()}
                  className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Matching..." : "Scan & Match"}
                </button>
              </div>
              {singleInput.trim() && (
                <p className="text-xs text-slate-500">
                  Extracted PID2:{" "}
                  <span className="font-mono font-bold text-blue-700">
                    {previewPid2(singleInput)}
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
                placeholder={"Scan or paste multiple barcodes (one per line or comma-separated):\nP-087308L230706493A\nP-014205L240100112B"}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Detected{" "}
                  <strong className="text-slate-800">
                    {multiPreviewCount}
                  </strong>{" "}
                  barcodes
                </span>
                <button
                  type="submit"
                  disabled={submitting || multiPreviewCount === 0}
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? "Processing..."
                    : `Process ${multiPreviewCount} Scans`}
                </button>
              </div>
            </form>
          )}

          {errorMsg && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {/* Latest Scan Outcomes */}
          {outcomes.length > 0 && (
            <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Latest Scan Result ({outcomes.length})
              </p>
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {outcomes.map((o, idx) => (
                  <div
                    key={`${o.barcode}-${idx}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      o.result === "allocated"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : o.result === "excess"
                        ? "border-amber-200 bg-amber-50 text-amber-900"
                        : o.result === "duplicate"
                        ? "border-slate-200 bg-slate-100 text-slate-700"
                        : "border-red-200 bg-red-50 text-red-900"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {o.result === "allocated" && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      )}
                      {o.result === "excess" && (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                      )}
                      {o.result === "duplicate" && (
                        <CopyCheck className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      {o.result === "unknown_pid" && (
                        <XCircle className="h-4 w-4 shrink-0 text-red-600" />
                      )}
                      <span className="font-mono font-semibold">
                        {o.barcode}
                      </span>
                      <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px]">
                        {o.pid2}
                      </span>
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
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">
              Total FGS Scanned
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
              {fmtNum(totals.totalScanned)}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="text-xs font-medium text-emerald-700">
              Allocated to Live Orders
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-800 tabular-nums">
              {fmtNum(totals.totalAllocated)}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <div className="text-xs font-medium text-amber-700">
              Excess / No Open Order
            </div>
            <div className="mt-1 text-2xl font-bold text-amber-800 tabular-nums">
              {fmtNum(totals.totalExcess)}
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search barcode, PID2, or Work Order Name..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 py-1.5 text-sm focus:border-slate-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyOrdersWithFgs}
              onChange={(e) => setOnlyOrdersWithFgs(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Show orders with FGS stock only
          </label>
          {totals.totalScanned > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All Scans
            </button>
          )}
        </div>
      </div>

      {/* Work Order FGS Breakdown */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-slate-700" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Work Order Name — FGS Count vs Order Total ({displayedOrders.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-500">
            Click a Work Order to view PID2 value vs FGS count
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Loading FGS allocations...
            </div>
          ) : displayedOrders.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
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
                    className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                        {order.colLetter}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {order.orderName}
                      </span>
                      {order.orderNo && (
                        <span className="text-[11px] text-slate-500">
                          ({order.orderNo})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs tabular-nums">
                      <span className="text-slate-600">
                        Order Total:{" "}
                        <strong className="text-slate-900">
                          {fmtNum(order.orderQty)}
                        </strong>
                      </span>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                        FGS: {fmtNum(order.fgsTotal)}
                      </span>
                      <span className="text-slate-500">
                        Bal: <strong>{fmtNum(remaining)}</strong>
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="bg-slate-50/70 px-4 pb-4 pt-1 border-t border-slate-100">
                      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 text-slate-600 uppercase text-[11px]">
                            <tr>
                              <th className="px-3 py-2">PID2</th>
                              <th className="px-3 py-2">Tyre name</th>
                              <th className="px-3 py-2 text-right">
                                Order Value
                              </th>
                              <th className="px-3 py-2 text-right bg-emerald-50 text-emerald-900">
                                FGS
                              </th>
                              <th className="px-3 py-2 text-right">Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {order.items.map((item) => {
                              const fgs = item.fgsCount || 0;
                              const bal = Math.max(0, item.qty - fgs);
                              return (
                                <tr key={`${order.colLetter}-${item.rowNum}`}>
                                  <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                                    {item.pid2}
                                  </td>
                                  <td className="px-3 py-1.5 text-slate-700">
                                    {item.tyreName}
                                  </td>
                                  <td className="px-3 py-1.5 text-right tabular-nums font-medium">
                                    {fmtNum(item.qty)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right tabular-nums font-bold text-emerald-700 bg-emerald-50/40">
                                    {fmtNum(fgs)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">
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
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Scanned Barcodes Log ({scans.length})
          </h3>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 uppercase text-[11px] sticky top-0">
              <tr>
                <th className="px-3 py-2">Barcode</th>
                <th className="px-3 py-2">PID2</th>
                <th className="px-3 py-2">Tyre name</th>
                <th className="px-3 py-2">Work Order Name</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Scanned At</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scans.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    No barcodes scanned yet.
                  </td>
                </tr>
              ) : (
                scans.map((s) => (
                  <tr key={s.barcode} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {s.barcode}
                    </td>
                    <td className="px-3 py-2 font-mono text-blue-700 font-medium whitespace-nowrap">
                      {s.pid2}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{s.tyreName}</td>
                    <td className="px-3 py-2 text-slate-900 font-medium">
                      {s.matchedOrderName ? (
                        <span>
                          {s.matchedOrderName}{" "}
                          <span className="text-slate-400 font-mono">
                            (Col {s.matchedOrderCol})
                          </span>
                        </span>
                      ) : (
                        <span className="text-amber-700">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {s.status === "allocated" ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          Allocated
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          Excess
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-500 whitespace-nowrap">
                      {new Date(s.scannedAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteBarcode(s.barcode)}
                        title="Remove scan"
                        className="inline-flex items-center rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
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
