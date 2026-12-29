"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  CalendarClock,
  CheckCircle2,
  Clock,
  Filter,
  Printer,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";

interface ShipmentCellDto {
  orderQty: number;
  shortageQty: number;
  status: "COMPLETED" | "SCHEDULED" | "NO_MOULD";
  completionDate: string | null;
  daysNeeded: number;
}

interface ShipmentOrderHeaderDto {
  colLetter: string;
  colIndex: number;
  orderNo: string;
  orderName: string;
  month: string;
  orderQty: number;
  categoryQty: number;
  shortageQty: number;
  status: "COMPLETED" | "SCHEDULED" | "NO_MOULD";
  completionDate: string | null;
}

interface ShipmentMouldRowDto {
  rowKey: string;
  settingKey: string;
  originalMould: string;
  sizeName: string;
  isGroupFirst: boolean;
  groupSpan: number;
  thisMonthReqPcs: number;
  groupThisMonthReqPcs: number;
  mouldsAvailable: number;
  perDayOutput: number;
  totalOutput: number;
  cells: Record<string, ShipmentCellDto>;
}

interface ShipmentSummaryDto {
  liveDate: string;
  liveMonth: string;
  totalOrders: number;
  completedOrders: number;
  scheduledOrders: number;
  noMouldOrders: number;
  totalMouldGroups: number;
  activeThisMonthMouldGroups: number;
  totalThisMonthReqPcs: number;
}

interface ShipmentDateTabProps {
  category: "srt" | "pob";
  refreshKey?: number;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function fmtYmd(ymd: string | null | undefined, withYear = true): string {
  if (!ymd) return "-";
  const parts = ymd.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return ymd;
  }
  const [y, m, d] = parts;
  const mon = MONTHS[m - 1] || String(m);
  return withYear ? `${d} ${mon} ${y}` : `${d} ${mon}`;
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export default function ShipmentDateTab({
  category,
  refreshKey,
}: ShipmentDateTabProps) {
  const isPob = category === "pob";
  const titleLabel = isPob ? "SHIPMENT DATE POB" : "SHIPMENT DATE SRT";

  const [summary, setSummary] = useState<ShipmentSummaryDto | null>(null);
  const [orders, setOrders] = useState<ShipmentOrderHeaderDto[]>([]);
  const [rows, setRows] = useState<ShipmentMouldRowDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [onlyPendingOrders, setOnlyPendingOrders] = useState(false);
  const [onlyReqMoulds, setOnlyReqMoulds] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/shipment-dates?type=${category}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load Shipment Dates");
      }
      setSummary(data.summary || null);
      setOrders(data.orders || []);
      setRows(data.rows || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load Shipment Dates"
      );
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const { visibleOrders, visibleRows } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matchedOrdersByQuery = q
      ? orders.filter(
          (o) =>
            o.orderName.toLowerCase().includes(q) ||
            o.orderNo.toLowerCase().includes(q) ||
            o.colLetter.toLowerCase() === q
        )
      : [];

    const matchedMouldKeysByQuery = new Set<string>();
    if (q) {
      for (const r of rows) {
        if (
          r.originalMould.toLowerCase().includes(q) ||
          r.sizeName.toLowerCase().includes(q)
        ) {
          matchedMouldKeysByQuery.add(r.settingKey);
        }
      }
    }

    let filtOrders = orders;
    if (onlyPendingOrders) {
      filtOrders = filtOrders.filter((o) => o.status !== "COMPLETED");
    }
    if (q) {
      if (matchedOrdersByQuery.length > 0 && matchedMouldKeysByQuery.size === 0) {
        const ordSet = new Set(matchedOrdersByQuery.map((o) => o.colLetter));
        filtOrders = filtOrders.filter((o) => ordSet.has(o.colLetter));
      } else if (
        matchedOrdersByQuery.length > 0 &&
        matchedMouldKeysByQuery.size > 0
      ) {
        const ordSet = new Set(matchedOrdersByQuery.map((o) => o.colLetter));
        filtOrders = filtOrders.filter((o) => ordSet.has(o.colLetter));
      } else if (matchedMouldKeysByQuery.size === 0) {
        filtOrders = [];
      }
    }

    let filtRows = rows;
    if (onlyReqMoulds) {
      filtRows = filtRows.filter((r) => r.groupThisMonthReqPcs > 0);
    }
    if (q) {
      if (matchedMouldKeysByQuery.size > 0) {
        filtRows = filtRows.filter((r) =>
          matchedMouldKeysByQuery.has(r.settingKey)
        );
      } else if (matchedOrdersByQuery.length > 0) {
        // Keep only mould groups used by at least one matched order
        const matchedCols = matchedOrdersByQuery.map((o) => o.colLetter);
        const usedGroups = new Set<string>();
        for (const r of filtRows) {
          if (matchedCols.some((c) => Boolean(r.cells[c]))) {
            usedGroups.add(r.settingKey);
          }
        }
        filtRows = filtRows.filter((r) => usedGroups.has(r.settingKey));
      } else {
        filtRows = [];
      }
    }

    // Recompute isGroupFirst & groupSpan on visibleRows so rowSpan is always valid
    const groupCounts = new Map<string, number>();
    for (const r of filtRows) {
      groupCounts.set(r.settingKey, (groupCounts.get(r.settingKey) || 0) + 1);
    }
    const seenGroup = new Set<string>();
    const normalizedRows = filtRows.map((r) => {
      const isFirst = !seenGroup.has(r.settingKey);
      seenGroup.add(r.settingKey);
      return {
        ...r,
        isGroupFirst: isFirst,
        groupSpan: groupCounts.get(r.settingKey) || 1,
      };
    });

    return { visibleOrders: filtOrders, visibleRows: normalizedRows };
  }, [orders, rows, searchQuery, onlyPendingOrders, onlyReqMoulds]);

  const leftColCount = isPob ? 5 : 3;

  return (
    <section className="space-y-4">
      {/* Print-Only Header */}
      <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-black">
              {titleLabel} ({summary?.liveMonth || "LIVE"})
            </h1>
            <p className="text-xs text-slate-700 mt-1">
              SUN-TWS &middot; Live Date: {fmtYmd(summary?.liveDate)} &middot;
              Printed: {new Date().toLocaleString()}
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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Live Date ({summary?.liveMonth || "-"})
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {fmtYmd(summary?.liveDate)}
          </p>
        </div>

        <div className="print-reset rounded-2xl border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 p-4 shadow-sm">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
            Live {category.toUpperCase()} Orders
          </p>
          <p className="mt-1 text-2xl font-bold text-blue-800 dark:text-blue-200 tabular-nums">
            {fmtNum(summary?.totalOrders)}
          </p>
        </div>

        <div className="print-reset rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 shadow-sm">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Completed Orders
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
            {fmtNum(summary?.completedOrders)}
          </p>
        </div>

        <div className="print-reset rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-4 shadow-sm">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
            Scheduled / Pending Orders
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-800 dark:text-amber-200 tabular-nums">
            {fmtNum((summary?.scheduledOrders || 0) + (summary?.noMouldOrders || 0))}
          </p>
        </div>

        <div className="print-reset rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 shadow-sm">
          <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
            This Month Req. Pcs
          </p>
          <p className="mt-1 text-2xl font-bold text-indigo-800 dark:text-indigo-200 tabular-nums">
            {fmtNum(summary?.totalThisMonthReqPcs)}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="no-print flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Mould Size, Order Name, or WO No..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyPendingOrders}
              onChange={(e) => setOnlyPendingOrders(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-amber-600"
            />
            <Clock className="h-3.5 w-3.5 text-amber-500" />
            Pending orders only
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyReqMoulds}
              onChange={(e) => setOnlyReqMoulds(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-indigo-600"
            />
            <Filter className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            This Month Req &gt; 0 only
          </label>

          <button
            type="button"
            onClick={loadData}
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

      {/* Shipment Matrix Table */}
      <div className="print-section rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {titleLabel} &mdash; {visibleRows.length} Mould Rows &times;{" "}
              {visibleOrders.length} {summary?.liveMonth || "Live"} Orders
            </h3>
          </div>
          <span className="no-print text-[11px] text-slate-500 dark:text-slate-400">
            FIFO allocation from left to right &middot; Includes live date ({fmtYmd(summary?.liveDate, false)})
          </span>
        </div>

        <div className="overflow-auto max-h-[72vh]">
          <table className="w-max min-w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b-2 border-slate-300 dark:border-slate-700">
              <tr>
                {isPob ? (
                  <>
                    <th className="sticky left-0 z-30 w-[145px] min-w-[145px] bg-slate-100 dark:bg-slate-800 px-3 py-3 font-bold uppercase tracking-wider border-r border-slate-200 dark:border-slate-700 align-bottom">
                      Original Mould
                    </th>
                    <th className="sticky left-[145px] z-30 w-[145px] min-w-[145px] bg-slate-100 dark:bg-slate-800 px-3 py-3 font-bold uppercase tracking-wider border-r border-slate-200 dark:border-slate-700 align-bottom">
                      Sizes
                    </th>
                    <th className="sticky left-[290px] z-30 w-[90px] min-w-[90px] bg-emerald-100 dark:bg-emerald-950 px-2.5 py-3 font-bold text-right uppercase tracking-wider text-emerald-900 dark:text-emerald-200 border-r border-slate-200 dark:border-slate-700 align-bottom">
                      This Month Req.
                    </th>
                    <th className="sticky left-[380px] z-30 w-[72px] min-w-[72px] bg-yellow-100 dark:bg-yellow-950 px-2.5 py-3 font-bold text-right uppercase tracking-wider text-yellow-900 dark:text-yellow-200 border-r border-slate-200 dark:border-slate-700 align-bottom">
                      Total
                    </th>
                    <th className="sticky left-[452px] z-30 w-[84px] min-w-[84px] bg-amber-100 dark:bg-amber-950 px-2.5 py-3 font-bold text-right uppercase tracking-wider text-amber-900 dark:text-amber-200 border-r-2 border-slate-300 dark:border-slate-600 align-bottom">
                      Total Output
                    </th>
                  </>
                ) : (
                  <>
                    <th className="sticky left-0 z-30 w-[170px] min-w-[170px] bg-slate-100 dark:bg-slate-800 px-3 py-3 font-bold uppercase tracking-wider border-r border-slate-200 dark:border-slate-700 align-bottom">
                      Original Mould Size
                    </th>
                    <th className="sticky left-[170px] z-30 w-[105px] min-w-[105px] bg-emerald-100 dark:bg-emerald-950 px-3 py-3 font-bold text-right uppercase tracking-wider text-emerald-900 dark:text-emerald-200 border-r border-slate-200 dark:border-slate-700 align-bottom">
                      This Month Req. Pcs
                    </th>
                    <th className="sticky left-[275px] z-30 w-[95px] min-w-[95px] bg-amber-100 dark:bg-amber-950 px-3 py-3 font-bold text-right uppercase tracking-wider text-amber-900 dark:text-amber-200 border-r-2 border-slate-300 dark:border-slate-600 align-bottom">
                      Total Output
                    </th>
                  </>
                )}

                {visibleOrders.map((ord) => (
                  <th
                    key={ord.colLetter}
                    className="min-w-[165px] max-w-[195px] px-2.5 py-2.5 align-top border-r border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/90"
                  >
                    <div className="flex flex-col gap-1.5">
                      {/* Completion Status / Date ABOVE Order Name */}
                      {ord.status === "COMPLETED" ? (
                        <div className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600/15 dark:bg-emerald-500/20 border border-emerald-500/30 px-2 py-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          COMPLETED
                        </div>
                      ) : ord.status === "NO_MOULD" ? (
                        <div className="inline-flex items-center justify-center gap-1 rounded-lg bg-rose-600/15 dark:bg-rose-500/20 border border-rose-500/30 px-2 py-1 text-[11px] font-extrabold text-rose-700 dark:text-rose-300">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          NO MOULD
                        </div>
                      ) : (
                        <div className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-500/20 dark:bg-amber-500/25 border border-amber-500/40 px-2 py-1 text-[11px] font-extrabold text-amber-800 dark:text-amber-200">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          {fmtYmd(ord.completionDate)}
                        </div>
                      )}

                      {/* WO Number */}
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="rounded bg-indigo-600/10 dark:bg-indigo-500/20 px-1.5 py-0.5 font-mono font-bold text-indigo-700 dark:text-indigo-300">
                          {ord.orderNo || ord.colLetter}
                        </span>
                        <span className="text-slate-400 font-semibold tabular-nums">
                          {fmtNum(ord.categoryQty)} pcs
                        </span>
                      </div>

                      {/* Order Name */}
                      <div
                        title={ord.orderName}
                        className="text-[11px] font-semibold leading-snug text-slate-800 dark:text-slate-100 line-clamp-2 whitespace-normal"
                      >
                        {ord.orderName}
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={leftColCount + Math.max(visibleOrders.length, 1)}
                    className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                  >
                    Calculating Shipment Dates...
                  </td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={leftColCount + Math.max(visibleOrders.length, 1)}
                    className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                  >
                    No matching mould or order rows found.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr
                    key={row.rowKey}
                    className={`${
                      row.isGroupFirst
                        ? "border-t-2 border-slate-200 dark:border-slate-700"
                        : "border-t border-slate-100 dark:border-slate-800/70"
                    } hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors`}
                  >
                    {isPob ? (
                      <>
                        {row.isGroupFirst && (
                          <td
                            rowSpan={row.groupSpan}
                            className="sticky left-0 z-10 w-[145px] min-w-[145px] bg-white dark:bg-slate-900 px-3 py-2 align-top font-bold text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800 whitespace-nowrap"
                          >
                            {row.originalMould}
                          </td>
                        )}
                        <td className="sticky left-[145px] z-10 w-[145px] min-w-[145px] bg-white dark:bg-slate-900 px-3 py-2 font-semibold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                          {row.sizeName}
                        </td>
                        <td className="sticky left-[290px] z-10 w-[90px] min-w-[90px] bg-emerald-50/90 dark:bg-emerald-950/80 px-2.5 py-2 text-right tabular-nums border-r border-slate-200 dark:border-slate-800">
                          <span
                            className={`font-bold ${
                              row.thisMonthReqPcs > 0
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-slate-400 dark:text-slate-600"
                            }`}
                          >
                            {fmtNum(row.thisMonthReqPcs)}
                          </span>
                        </td>
                        {row.isGroupFirst && (
                          <>
                            <td
                              rowSpan={row.groupSpan}
                              className="sticky left-[380px] z-10 w-[72px] min-w-[72px] bg-yellow-50/95 dark:bg-yellow-950/80 px-2.5 py-2 align-middle text-right tabular-nums border-r border-slate-200 dark:border-slate-800"
                            >
                              <span
                                className={`font-extrabold ${
                                  row.groupThisMonthReqPcs > 0
                                    ? "text-yellow-900 dark:text-yellow-200"
                                    : "text-slate-400 dark:text-slate-500"
                                }`}
                              >
                                {fmtNum(row.groupThisMonthReqPcs)}
                              </span>
                            </td>
                            <td
                              rowSpan={row.groupSpan}
                              className="sticky left-[452px] z-10 w-[84px] min-w-[84px] bg-amber-50/95 dark:bg-amber-950/80 px-2.5 py-2 align-middle text-right tabular-nums border-r-2 border-slate-300 dark:border-slate-600"
                            >
                              <span className="font-extrabold text-amber-800 dark:text-amber-300">
                                {fmtNum(row.totalOutput)}
                              </span>
                            </td>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <td className="sticky left-0 z-10 w-[170px] min-w-[170px] bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                          {row.originalMould}
                        </td>
                        <td className="sticky left-[170px] z-10 w-[105px] min-w-[105px] bg-emerald-50/90 dark:bg-emerald-950/80 px-3 py-2 text-right tabular-nums border-r border-slate-200 dark:border-slate-800">
                          <span
                            className={`font-bold ${
                              row.thisMonthReqPcs > 0
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {fmtNum(row.thisMonthReqPcs)}
                          </span>
                        </td>
                        <td className="sticky left-[275px] z-10 w-[95px] min-w-[95px] bg-amber-50/95 dark:bg-amber-950/80 px-3 py-2 text-right tabular-nums border-r-2 border-slate-300 dark:border-slate-600">
                          <span className="font-extrabold text-amber-800 dark:text-amber-300">
                            {fmtNum(row.totalOutput)}
                          </span>
                        </td>
                      </>
                    )}

                    {/* Cells for each order */}
                    {visibleOrders.map((ord) => {
                      const cell = row.cells[ord.colLetter];
                      if (!cell) {
                        return (
                          <td
                            key={ord.colLetter}
                            className="px-2.5 py-2 text-center text-slate-300 dark:text-slate-700 border-r border-slate-100 dark:border-slate-800/70"
                          >
                            &ndash;
                          </td>
                        );
                      }
                      if (cell.status === "COMPLETED") {
                        return (
                          <td
                            key={ord.colLetter}
                            className="px-2.5 py-1.5 text-center border-r border-slate-100 dark:border-slate-800/70 bg-emerald-50/30 dark:bg-emerald-950/10"
                          >
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-block rounded bg-emerald-600/15 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                COMPLETED
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                                Qty: {fmtNum(cell.orderQty)}
                              </span>
                            </div>
                          </td>
                        );
                      }
                      if (cell.status === "NO_MOULD") {
                        return (
                          <td
                            key={ord.colLetter}
                            className="px-2.5 py-1.5 text-center border-r border-slate-100 dark:border-slate-800/70 bg-rose-50/50 dark:bg-rose-950/20"
                          >
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-block rounded bg-rose-600/15 dark:bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-300">
                                NO MOULD
                              </span>
                              <span className="text-[10px] text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                                Req: {fmtNum(cell.shortageQty)} / {fmtNum(cell.orderQty)}
                              </span>
                            </div>
                          </td>
                        );
                      }
                      return (
                        <td
                          key={ord.colLetter}
                          className="px-2.5 py-1.5 text-center border-r border-slate-100 dark:border-slate-800/70 bg-amber-50/50 dark:bg-amber-950/20"
                        >
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-block rounded bg-amber-500/25 dark:bg-amber-500/30 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900 dark:text-amber-200">
                              {fmtYmd(cell.completionDate)}
                            </span>
                            <span className="text-[10px] text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
                              Bal: {fmtNum(cell.shortageQty)} / {fmtNum(cell.orderQty)}
                            </span>
                          </div>
                        </td>
                      );
                    })}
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
