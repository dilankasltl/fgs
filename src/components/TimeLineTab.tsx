"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  Calendar,
  Printer,
  BarChart3,
  RefreshCw,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Package,
} from "lucide-react";

interface OrderQtyTag {
  orderName: string;
  orderNo: string;
  qty: number;
}

interface HourlyScanItem {
  barcode: string;
  pid2: string;
  tyreName: string;
  orderName: string;
  orderNo: string;
  status: string;
  fromOutInvert: boolean;
  scannedAt: string;
  timeStr: string;
}

interface HourlyBucket {
  hour: number;
  label: string;
  shortLabel: string;
  total: number;
  allocated: number;
  excess: number;
  outInvert: number;
  orders: OrderQtyTag[];
  scans: HourlyScanItem[];
}

interface DailyBucket {
  date: string;
  total: number;
  allocated: number;
  excess: number;
  outInvert: number;
  orders: OrderQtyTag[];
}

interface ShortageItem {
  pid2: string;
  tyreName: string;
  orderQty: number;
  fgsCount: number;
  balance: number;
  availableStock: number;
}

interface ShortageOrder {
  colLetter: string;
  orderNo: string;
  orderName: string;
  month: string;
  orderQty: number;
  fgsTotal: number;
  balance: number;
  shortageItems: ShortageItem[];
}

interface TimelineData {
  timezone: string;
  selectedDate: string;
  selectedMonth: string;
  today: string;
  currentMonth: string;
  liveMonth: string;
  dateTotals: {
    total: number;
    allocated: number;
    excess: number;
    outInvert: number;
  };
  monthTotals: {
    total: number;
    allocated: number;
    excess: number;
    outInvert: number;
  };
  hourly: HourlyBucket[];
  daily: DailyBucket[];
  monthOrders: OrderQtyTag[];
  shortages: ShortageOrder[];
  overallOrderStats: {
    totalOrders: number;
    completedOrders: number;
    pendingOrders: number;
    totalOrderQty: number;
    totalFgsQty: number;
    totalBalanceQty: number;
  };
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString();
}

export default function TimeLineTab() {
  const [viewMode, setViewMode] = useState<"daily" | "monthly">("daily");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [showAllHours, setShowAllHours] = useState(false);
  const [expandedHour, setExpandedHour] = useState<number | null>(null);
  const [expandedShortage, setExpandedShortage] = useState<string | null>(null);
  const [showShortagesSection, setShowShortagesSection] = useState(true);

  const [data, setData] = useState<TimelineData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTimeline = useCallback(async (dateVal: string, monthVal: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (dateVal) params.set("date", dateVal);
      if (monthVal) params.set("month", monthVal);
      const res = await fetch(`/api/timeline?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load timeline");

      setData(json);
      if (!dateVal && json.selectedDate) setSelectedDate(json.selectedDate);
      if (!monthVal && json.selectedMonth) setSelectedMonth(json.selectedMonth);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load timeline."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTimeline(selectedDate, selectedMonth);
  }, [selectedDate, selectedMonth, loadTimeline]);

  const visibleHours = useMemo(() => {
    if (!data) return [];
    if (showAllHours) return data.hourly;
    // Show shift hours 06:00-22:00 plus any hour that has activity
    return data.hourly.filter(
      (h) => (h.hour >= 6 && h.hour <= 22) || h.total > 0
    );
  }, [data, showAllHours]);

  const maxHourlyCount = useMemo(() => {
    if (visibleHours.length === 0) return 1;
    return Math.max(1, ...visibleHours.map((h) => h.total));
  }, [visibleHours]);

  const maxDailyCount = useMemo(() => {
    if (!data || data.daily.length === 0) return 1;
    return Math.max(1, ...data.daily.map((d) => d.total));
  }, [data]);

  function handlePrint() {
    window.print();
  }

  return (
    <section className="space-y-5">
      {/* Print-Only Header */}
      <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-black">
              FGS Time Line &amp; Balance Summary Report
            </h1>
            <p className="text-xs text-slate-700 mt-1">
              Live Month: {data?.liveMonth || "-"} ·{" "}
              {viewMode === "daily"
                ? `Date: ${selectedDate}`
                : `Month: ${selectedMonth}`}{" "}
              · Generated: {new Date().toLocaleString()}
            </p>
          </div>
          <img
            src="/sun-tws-logo.jpg"
            alt="SUN-TWS"
            className="h-10 w-auto object-contain"
          />
        </div>
      </div>

      {/* Controls Bar */}
      <div className="no-print flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              FGS Hourly &amp; Monthly Time Line
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live date hourly FGS scan updates, order routing, monthly history &amp; shortages printout
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Daily / Monthly toggle */}
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode("daily")}
              className={`rounded-lg px-3 py-1.5 transition-all cursor-pointer ${
                viewMode === "daily"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Daily Hourly (Live Date)
            </button>
            <button
              type="button"
              onClick={() => setViewMode("monthly")}
              className={`rounded-lg px-3 py-1.5 transition-all cursor-pointer ${
                viewMode === "monthly"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Monthly Activity
            </button>
          </div>

          {viewMode === "daily" ? (
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-slate-400" />
              <input
                type="date"
                value={selectedDate || data?.today || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedDate(val);
                  if (val) setSelectedMonth(val.slice(0, 7));
                  setExpandedHour(null);
                }}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-slate-400" />
              <input
                type="month"
                value={selectedMonth || data?.currentMonth || ""}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => loadTimeline(selectedDate, selectedMonth)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:from-violet-500 hover:to-indigo-500 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Summary
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="no-print rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {/* KPI Summary Strip */}
      {data && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {viewMode === "daily"
                ? `FGS Scanned (${data.selectedDate})`
                : `Month FGS Scanned (${data.selectedMonth})`}
            </p>
            <p className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {fmtNum(
                viewMode === "daily"
                  ? data.dateTotals.total
                  : data.monthTotals.total
              )}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Allocated:{" "}
              <strong>
                {fmtNum(
                  viewMode === "daily"
                    ? data.dateTotals.allocated
                    : data.monthTotals.allocated
                )}
              </strong>{" "}
              · Excess:{" "}
              <strong>
                {fmtNum(
                  viewMode === "daily"
                    ? data.dateTotals.excess
                    : data.monthTotals.excess
                )}
              </strong>
            </p>
          </div>

          <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              This Month Total ({data.selectedMonth})
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {fmtNum(data.monthTotals.total)} pcs
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              OUT Invert:{" "}
              <strong>{fmtNum(data.monthTotals.outInvert)}</strong>
            </p>
          </div>

          <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Completed / Pending Orders
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {fmtNum(data.overallOrderStats.completedOrders)}{" "}
              <span className="text-sm font-semibold text-amber-600 dark:text-amber-400">
                / {fmtNum(data.overallOrderStats.pendingOrders)} Pending
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Total Live Orders: {fmtNum(data.overallOrderStats.totalOrders)}
            </p>
          </div>

          <div className="print-reset rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-4 shadow-sm">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
              Total Balance
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-800 dark:text-amber-300 tabular-nums">
              {fmtNum(data.overallOrderStats.totalBalanceQty)} pcs
            </p>
            <p className="mt-0.5 text-[11px] text-amber-700/80 dark:text-amber-400/80">
              Order Qty: {fmtNum(data.overallOrderStats.totalOrderQty)} · FGS:{" "}
              {fmtNum(data.overallOrderStats.totalFgsQty)}
            </p>
          </div>
        </div>
      )}

      {/* DAILY HOURLY VIEW */}
      {data && viewMode === "daily" && (
        <>
          {/* Hourly Bar Chart */}
          <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Hourly FGS Graph — {data.selectedDate}
                </h3>
              </div>
              <div className="no-print flex items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                  <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500" />
                  Allocated
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                  <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
                  Excess
                </span>
                <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showAllHours}
                    onChange={(e) => setShowAllHours(e.target.checked)}
                    className="h-3.5 w-3.5 accent-indigo-600"
                  />
                  Show all 24h
                </label>
              </div>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="min-w-[680px] flex items-end gap-2 h-48 pt-6 px-2 border-b border-slate-200 dark:border-slate-800">
                {visibleHours.map((h) => {
                  const totalH = Math.round((h.total / maxHourlyCount) * 140);
                  const allocH =
                    h.total > 0 ? Math.round((h.allocated / h.total) * totalH) : 0;
                  const excessH = Math.max(0, totalH - allocH);
                  const isSelected = expandedHour === h.hour;
                  return (
                    <button
                      key={h.hour}
                      type="button"
                      onClick={() =>
                        setExpandedHour(isSelected ? null : h.hour)
                      }
                      title={`${h.label}: ${h.total} pcs`}
                      className={`flex-1 flex flex-col items-center justify-end group cursor-pointer rounded-t-lg px-0.5 transition-colors ${
                        isSelected
                          ? "bg-indigo-50 dark:bg-indigo-950/40"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <span
                        className={`text-[10px] font-bold tabular-nums mb-1 ${
                          h.total > 0
                            ? "text-indigo-700 dark:text-indigo-300"
                            : "text-slate-400 dark:text-slate-600"
                        }`}
                      >
                        {h.total > 0 ? h.total : ""}
                      </span>
                      <div className="w-full max-w-[26px] flex flex-col justify-end rounded-t-md overflow-hidden">
                        {excessH > 0 && (
                          <div
                            className="w-full bg-amber-500 transition-all"
                            style={{ height: `${Math.max(3, excessH)}px` }}
                          />
                        )}
                        {allocH > 0 && (
                          <div
                            className="w-full bg-gradient-to-t from-indigo-600 to-blue-500 transition-all"
                            style={{ height: `${Math.max(4, allocH)}px` }}
                          />
                        )}
                        {h.total === 0 && (
                          <div className="w-full h-[2px] bg-slate-200 dark:bg-slate-800" />
                        )}
                      </div>
                      <span className="mt-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {h.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Hourly Breakdown Table (07-08, 08-09, etc. + Which Order + Timestamps) */}
          <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
            <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Hourly FGS Breakdown &amp; Orders — {data.selectedDate}
              </h3>
              <span className="no-print text-[11px] text-slate-500 dark:text-slate-400">
                Click any active hour row to see exact scan timestamps
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleHours.map((h) => {
                const isExpanded = expandedHour === h.hour;
                return (
                  <div key={h.hour}>
                    <button
                      type="button"
                      onClick={() =>
                        h.total > 0 &&
                        setExpandedHour(isExpanded ? null : h.hour)
                      }
                      className={`w-full flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                        h.total > 0
                          ? "hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                          : "opacity-55 cursor-default"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-[160px]">
                        {h.total > 0 ? (
                          isExpanded ? (
                            <ChevronDown className="no-print h-4 w-4 text-indigo-500" />
                          ) : (
                            <ChevronRight className="no-print h-4 w-4 text-slate-400" />
                          )
                        ) : (
                          <span className="no-print w-4" />
                        )}
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {h.label}
                        </span>
                      </div>

                      {/* Orders this hour went to */}
                      <div className="flex-1 flex flex-wrap items-center gap-1.5">
                        {h.orders.length === 0 ? (
                          <span className="text-[11px] text-slate-400 dark:text-slate-600">
                            No scans
                          </span>
                        ) : (
                          h.orders.map((ord) => (
                            <span
                              key={ord.orderName}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 px-2 py-0.5 text-[11px] font-medium text-indigo-800 dark:text-indigo-200"
                            >
                              <span>{ord.orderName}</span>
                              {ord.orderNo && (
                                <span className="text-[10px] opacity-75">
                                  ({ord.orderNo})
                                </span>
                              )}
                              <strong className="ml-0.5 rounded bg-indigo-600 px-1.5 py-0.2 text-[10px] text-white">
                                {ord.qty}
                              </strong>
                            </span>
                          ))
                        )}
                      </div>

                      {/* Hour Qty badges */}
                      <div className="flex items-center gap-2 text-xs tabular-nums">
                        {h.outInvert > 0 && (
                          <span className="rounded-full bg-rose-100 dark:bg-rose-950 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            {h.outInvert} INVERT
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            h.total > 0
                              ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-500"
                          }`}
                        >
                          {fmtNum(h.total)} tyres
                        </span>
                      </div>
                    </button>

                    {/* Exact timestamps inside this hour */}
                    {isExpanded && h.scans.length > 0 && (
                      <div className="bg-slate-50/70 dark:bg-slate-950/50 px-4 pb-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px]">
                              <tr>
                                <th className="px-3 py-2">Time</th>
                                <th className="px-3 py-2">Barcode</th>
                                <th className="px-3 py-2">PID2</th>
                                <th className="px-3 py-2">Tyre name</th>
                                <th className="px-3 py-2">Work Order</th>
                                <th className="px-3 py-2">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {h.scans.map((s) => (
                                <tr key={s.barcode}>
                                  <td className="px-3 py-1.5 font-mono font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                                    {s.timeStr}
                                  </td>
                                  <td className="px-3 py-1.5 font-mono text-slate-900 dark:text-white whitespace-nowrap">
                                    {s.barcode}
                                  </td>
                                  <td className="px-3 py-1.5 font-mono font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                    {s.pid2}
                                  </td>
                                  <td className="px-3 py-1.5 text-slate-700 dark:text-slate-300">
                                    {s.tyreName}
                                  </td>
                                  <td className="px-3 py-1.5 font-medium text-slate-900 dark:text-slate-100">
                                    {s.orderName || "Excess"}
                                  </td>
                                  <td className="px-3 py-1.5 whitespace-nowrap">
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        s.fromOutInvert
                                          ? "bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300"
                                          : s.status === "allocated"
                                          ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                                          : "bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300"
                                      }`}
                                    >
                                      {s.fromOutInvert
                                        ? "FGS INVERT"
                                        : s.status === "allocated"
                                        ? "Allocated"
                                        : "Excess"}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* MONTHLY ACTIVITY VIEW */}
      {data && viewMode === "monthly" && (
        <div className="space-y-4">
          {/* Daily Graph for Month */}
          <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Daily FGS Graph — {data.selectedMonth}
              </h3>
            </div>
            {data.daily.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No FGS scans recorded in {data.selectedMonth}.
              </div>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[500px] flex items-end gap-3 h-44 pt-6 px-2 border-b border-slate-200 dark:border-slate-800">
                  {data.daily.map((d) => {
                    const barH = Math.max(
                      6,
                      Math.round((d.total / maxDailyCount) * 130)
                    );
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => {
                          setSelectedDate(d.date);
                          setViewMode("daily");
                        }}
                        className="flex-1 max-w-[56px] flex flex-col items-center justify-end cursor-pointer hover:opacity-85"
                        title={`Click to view hourly breakdown for ${d.date}`}
                      >
                        <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 mb-1 tabular-nums">
                          {d.total}
                        </span>
                        <div
                          className="w-full max-w-[30px] rounded-t-md bg-gradient-to-t from-indigo-600 to-blue-500"
                          style={{ height: `${barH}px` }}
                        />
                        <span className="mt-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {d.date.slice(5)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Month Orders & Day-by-Day Table */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7 print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Day-by-Day Activity ({data.selectedMonth})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px]">
                    <tr>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5 text-right">Total FGS</th>
                      <th className="px-3 py-2.5 text-right">Allocated</th>
                      <th className="px-3 py-2.5 text-right">Excess</th>
                      <th className="px-3 py-2.5">Orders Touched</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.daily.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                        >
                          No activity recorded in {data.selectedMonth}.
                        </td>
                      </tr>
                    ) : (
                      data.daily.map((d) => (
                        <tr
                          key={d.date}
                          onClick={() => {
                            setSelectedDate(d.date);
                            setViewMode("daily");
                          }}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                        >
                          <td className="px-3 py-2 font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                            {d.date}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                            {fmtNum(d.total)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                            {fmtNum(d.allocated)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-amber-700 dark:text-amber-400">
                            {fmtNum(d.excess)}
                          </td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                            {d.orders
                              .map((o) => `${o.orderName} (${o.qty})`)
                              .join(", ")}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Orders Fulfilled in {data.selectedMonth} ({data.monthOrders.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {data.monthOrders.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No orders scanned in {data.selectedMonth}.
                  </div>
                ) : (
                  data.monthOrders.map((ord) => (
                    <div
                      key={ord.orderName}
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {ord.orderName}
                        </p>
                        {ord.orderNo && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            WO NO: {ord.orderNo}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
                        {fmtNum(ord.qty)} pcs
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHORTAGES / REMAINING BALANCE SUMMARY ("ADU EWA") — Always Included for Printout */}
      {data && (
        <div className="print-reset rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="border-b border-amber-200/70 dark:border-slate-800 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                Remaining Order Balance Summary (Bal:{" "}
                {fmtNum(data.overallOrderStats.totalBalanceQty)} pcs across{" "}
                {data.shortages.length} Orders)
              </h3>
            </div>
            <label className="no-print inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showShortagesSection}
                onChange={(e) => setShowShortagesSection(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-600"
              />
              Show shortage details
            </label>
          </div>

          {showShortagesSection && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.shortages.length === 0 ? (
                <div className="p-6 text-center text-xs text-emerald-700 dark:text-emerald-400 flex items-center justify-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  All live orders are 100% fulfilled! No shortages.
                </div>
              ) : (
                data.shortages.map((ord) => {
                  const isOpen = expandedShortage === ord.colLetter;
                  return (
                    <div key={ord.colLetter}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedShortage(isOpen ? null : ord.colLetter)
                        }
                        className="w-full flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="no-print h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronRight className="no-print h-4 w-4 text-slate-400" />
                          )}
                          <Package className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {ord.orderName}
                          </span>
                          {ord.orderNo && (
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                              WO: {ord.orderNo}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs tabular-nums">
                          <span className="text-slate-500 dark:text-slate-400">
                            Order: <strong>{fmtNum(ord.orderQty)}</strong>
                          </span>
                          <span className="text-emerald-700 dark:text-emerald-400">
                            FGS: <strong>{fmtNum(ord.fgsTotal)}</strong>
                          </span>
                          <span className="rounded-full bg-amber-100 dark:bg-amber-950/70 px-2.5 py-0.5 font-bold text-amber-800 dark:text-amber-300">
                            Bal: {fmtNum(ord.balance)}
                          </span>
                        </div>
                      </button>

                      {/* Expanded on screen OR always visible when printing if expanded */}
                      {isOpen && (
                        <div className="bg-slate-50/70 dark:bg-slate-950/50 px-4 pb-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px]">
                                <tr>
                                  <th className="px-3 py-2">PID2</th>
                                  <th className="px-3 py-2">Tyre name</th>
                                  <th className="px-3 py-2 text-right">
                                    Order Qty
                                  </th>
                                  <th className="px-3 py-2 text-right">FGS</th>
                                  <th className="px-3 py-2 text-right bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300">
                                    Bal
                                  </th>
                                  <th className="px-3 py-2 text-right">
                                    Avail. Stock
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {ord.shortageItems.map((it) => (
                                  <tr key={`${ord.colLetter}-${it.pid2}`}>
                                    <td className="px-3 py-1.5 font-mono font-semibold text-slate-900 dark:text-white">
                                      {it.pid2}
                                    </td>
                                    <td className="px-3 py-1.5 text-slate-700 dark:text-slate-300">
                                      {it.tyreName}
                                    </td>
                                    <td className="px-3 py-1.5 text-right tabular-nums">
                                      {fmtNum(it.orderQty)}
                                    </td>
                                    <td className="px-3 py-1.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                                      {fmtNum(it.fgsCount)}
                                    </td>
                                    <td className="px-3 py-1.5 text-right tabular-nums font-bold text-amber-700 dark:text-amber-300 bg-amber-50/40 dark:bg-amber-950/20">
                                      {fmtNum(it.balance)}
                                    </td>
                                    <td className="px-3 py-1.5 text-right tabular-nums text-cyan-700 dark:text-cyan-400 font-semibold">
                                      {fmtNum(it.availableStock)}
                                    </td>
                                  </tr>
                                ))}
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
          )}
        </div>
      )}
    </section>
  );
}
