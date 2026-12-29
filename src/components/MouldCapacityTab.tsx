"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  Layers,
  Filter,
  Printer,
  ChevronDown,
  ChevronRight,
  RefreshCw,
} from "lucide-react";

interface MouldItem {
  rowNum: number;
  pid2: string;
  tyreName: string;
  totalProdBalance: number;
  thisMonthProdBalance: number;
  calcTotalReq: number;
  calcThisMonthReq: number;
  availableStock: number;
  left: string;
  right: string;
}

interface MouldGroup {
  mouldSize: string;
  skuCount: number;
  totalReqPcs: number;
  thisMonthReqPcs: number;
  items: MouldItem[];
}

interface MouldCapacityTabProps {
  category: "srt" | "pob";
  refreshKey?: number;
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString();
}

export default function MouldCapacityTab({
  category,
  refreshKey,
}: MouldCapacityTabProps) {
  const titleLabel =
    category === "srt" ? "SRT MOULD CAPACITY" : "POB MOULD CAPACITY";
  const [moulds, setMoulds] = useState<MouldGroup[]>([]);
  const [totals, setTotals] = useState({
    totalMouldSizes: 0,
    activeMouldSizes: 0,
    totalReqPcs: 0,
    thisMonthReqPcs: 0,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyRequired, setOnlyRequired] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedMould, setExpandedMould] = useState<string | null>(null);

  const loadMoulds = useCallback(
    async (q: string, reqOnly: boolean) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({
          type: category,
          onlyRequired: String(reqOnly),
        });
        if (q.trim()) params.set("q", q.trim());

        const res = await fetch(`/api/mould-capacity?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load Mould Capacity");
        }
        setMoulds(data.moulds || []);
        setTotals(
          data.totals || {
            totalMouldSizes: 0,
            activeMouldSizes: 0,
            totalReqPcs: 0,
            thisMonthReqPcs: 0,
          }
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load Mould Capacity"
        );
      } finally {
        setLoading(false);
      }
    },
    [category]
  );

  useEffect(() => {
    setExpandedMould(null);
    const timer = setTimeout(() => {
      loadMoulds(searchQuery, onlyRequired);
    }, 180);
    return () => clearTimeout(timer);
  }, [category, searchQuery, onlyRequired, refreshKey, loadMoulds]);

  return (
    <section className="space-y-4">
      {/* Print-Only Header */}
      <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-black">
              {titleLabel} Summary
            </h1>
            <p className="text-xs text-slate-700 mt-1">
              SUN-TWS &middot; Printed: {new Date().toLocaleString()}
            </p>
          </div>
          <img
            src="/sun-tws-logo.jpg"
            alt="SUN-TWS"
            className="h-10 w-auto object-contain"
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Original Mould Sizes (Req &gt; 0 / Total)
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {fmtNum(totals.activeMouldSizes)}{" "}
            <span className="text-sm font-medium text-slate-400">
              / {fmtNum(totals.totalMouldSizes)}
            </span>
          </p>
        </div>

        <div className="print-reset rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 shadow-sm">
          <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
            Total Req. Pcs (from Total Prod. Bal &lt; 0)
          </p>
          <p className="mt-1 text-2xl font-bold text-indigo-800 dark:text-indigo-200 tabular-nums">
            {fmtNum(totals.totalReqPcs)}
          </p>
        </div>

        <div className="print-reset rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 shadow-sm">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            This Month Req. Pcs (from This Month Prod. Bal &lt; 0)
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
            {fmtNum(totals.thisMonthReqPcs)}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Original Mould Size, PID2, or Tyre name..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyRequired}
              onChange={(e) => setOnlyRequired(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-indigo-600"
            />
            <Filter className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            Required moulds only (&gt; 0)
          </label>

          <button
            type="button"
            onClick={() => loadMoulds(searchQuery, onlyRequired)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:from-violet-500 hover:to-indigo-500 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Mould Capacity Table */}
      <div className="print-section rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {titleLabel} ({moulds.length} Mould Sizes)
            </h3>
          </div>
          <span className="no-print text-[11px] text-slate-500 dark:text-slate-400">
            Click a Mould Size to see PID2 breakdown
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">
                  Original Mould Size
                </th>
                <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                  SKUs
                </th>
                <th className="px-4 py-3 font-bold text-right whitespace-nowrap bg-indigo-100/80 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200">
                  Total Req. Pcs
                </th>
                <th className="px-4 py-3 font-bold text-right whitespace-nowrap bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200">
                  This Month Req. Pcs
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                  >
                    Loading Mould Capacity...
                  </td>
                </tr>
              ) : moulds.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                  >
                    No mould capacity rows found. (Try clicking Refresh Excel to sync column QP.)
                  </td>
                </tr>
              ) : (
                moulds.map((m) => {
                  const isOpen = expandedMould === m.mouldSize;
                  return (
                    <React.Fragment key={m.mouldSize}>
                      <tr
                        onClick={() =>
                          setExpandedMould(isOpen ? null : m.mouldSize)
                        }
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                          <div className="flex items-center gap-2">
                            {isOpen ? (
                              <ChevronDown className="no-print h-4 w-4 text-indigo-500 shrink-0" />
                            ) : (
                              <ChevronRight className="no-print h-4 w-4 text-slate-400 shrink-0" />
                            )}
                            <span>{m.mouldSize}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-500 dark:text-slate-400">
                          {m.skuCount}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums bg-indigo-50/70 dark:bg-indigo-950/30">
                          <span className="inline-block rounded-md bg-indigo-600/10 dark:bg-indigo-500/20 px-2.5 py-0.5 font-extrabold text-indigo-700 dark:text-indigo-300">
                            {fmtNum(m.totalReqPcs)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums bg-emerald-50/70 dark:bg-emerald-950/30">
                          <span className="inline-block rounded-md bg-emerald-600/15 dark:bg-emerald-500/20 px-2.5 py-0.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                            {fmtNum(m.thisMonthReqPcs)}
                          </span>
                        </td>
                      </tr>

                      {isOpen && (
                        <tr>
                          <td
                            colSpan={4}
                            className="bg-slate-50/80 dark:bg-slate-950/60 px-6 py-3"
                          >
                            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px]">
                                  <tr>
                                    <th className="px-3 py-2">PID2</th>
                                    <th className="px-3 py-2">Tyre name</th>
                                    <th className="px-3 py-2 text-right">
                                      Total Prod. Bal
                                    </th>
                                    <th className="px-3 py-2 text-right bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200">
                                      Total Req. Pcs
                                    </th>
                                    <th className="px-3 py-2 text-right">
                                      This Month Prod. Bal
                                    </th>
                                    <th className="px-3 py-2 text-right bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200">
                                      This Month Req. Pcs
                                    </th>
                                    <th className="px-3 py-2 text-right">
                                      Avail. Stock
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {m.items.map((it) => (
                                    <tr key={it.rowNum}>
                                      <td className="px-3 py-1.5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                        {it.pid2 || "-"}
                                      </td>
                                      <td className="px-3 py-1.5 text-slate-700 dark:text-slate-300">
                                        {it.tyreName}
                                      </td>
                                      <td className="px-3 py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-400">
                                        {fmtNum(it.totalProdBalance)}
                                      </td>
                                      <td className="px-3 py-1.5 text-right tabular-nums font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/40 dark:bg-indigo-950/20">
                                        {fmtNum(it.calcTotalReq)}
                                      </td>
                                      <td className="px-3 py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-400">
                                        {fmtNum(it.thisMonthProdBalance)}
                                      </td>
                                      <td className="px-3 py-1.5 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20">
                                        {fmtNum(it.calcThisMonthReq)}
                                      </td>
                                      <td className="px-3 py-1.5 text-right tabular-nums font-semibold text-cyan-700 dark:text-cyan-400">
                                        {fmtNum(it.availableStock)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
