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
  Edit3,
  Save,
  X,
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

interface PobSizeRow {
  sizeName: string;
  skuCount: number;
  totalReqPcs: number;
  thisMonthReqPcs: number;
  items: MouldItem[];
}

interface MouldGroup {
  settingKey: string;
  mouldSize: string;
  skuCount: number;
  totalReqPcs: number;
  thisMonthReqPcs: number;
  mouldsAvailable: number;
  perDayOutput: number;
  totalOutput: number;
  items: MouldItem[];
  sizeRows?: PobSizeRow[];
}

interface MouldCapacityTabProps {
  category: "srt" | "pob";
  canEdit?: boolean;
  refreshKey?: number;
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function Pid2BreakdownTable({
  items,
  label,
}: {
  items: MouldItem[];
  label?: string;
}) {
  return (
    <div className="space-y-2">
      {label && (
        <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
          PID2 Breakdown &mdash; {label} ({items.length} SKUs)
        </p>
      )}
      {items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
          No active PID2 SKUs mapped to this size in ORDER BALANCE sheet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px]">
              <tr>
                <th className="px-3 py-2">PID2</th>
                <th className="px-3 py-2">Tyre name</th>
                <th className="px-3 py-2 text-right">Total Prod. Bal</th>
                <th className="px-3 py-2 text-right bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200">
                  Total Req. Pcs
                </th>
                <th className="px-3 py-2 text-right">This Month Prod. Bal</th>
                <th className="px-3 py-2 text-right bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200">
                  This Month Req. Pcs
                </th>
                <th className="px-3 py-2 text-right">Avail. Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((it) => (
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
      )}
    </div>
  );
}

export default function MouldCapacityTab({
  category,
  canEdit = false,
  refreshKey,
}: MouldCapacityTabProps) {
  const isPob = category === "pob";
  const titleLabel = isPob ? "POB MOULD CAPACITY" : "SRT MOULD CAPACITY";

  const [moulds, setMoulds] = useState<MouldGroup[]>([]);
  const [totals, setTotals] = useState({
    totalMouldSizes: 0,
    activeMouldSizes: 0,
    totalReqPcs: 0,
    thisMonthReqPcs: 0,
    totalMouldsAvailable: 0,
    totalDailyOutput: 0,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyRequired, setOnlyRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  // Inline edit state for No of moulds available & Per Day 1 mould Output
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editAvailable, setEditAvailable] = useState<string>("");
  const [editPerDay, setEditPerDay] = useState<string>("");
  const [savingEdit, setSavingEdit] = useState(false);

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
            totalMouldsAvailable: 0,
            totalDailyOutput: 0,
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
    setExpandedKey(null);
    setEditingKey(null);
    const timer = setTimeout(() => {
      loadMoulds(searchQuery, onlyRequired);
    }, 180);
    return () => clearTimeout(timer);
  }, [category, searchQuery, onlyRequired, refreshKey, loadMoulds]);

  function startEdit(e: React.MouseEvent, m: MouldGroup) {
    e.stopPropagation();
    setEditingKey(m.settingKey);
    setEditAvailable(String(m.mouldsAvailable));
    setEditPerDay(String(m.perDayOutput));
  }

  async function saveEdit(e: React.MouseEvent, m: MouldGroup) {
    e.stopPropagation();
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/mould-capacity", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settingKey: m.settingKey,
          mouldSize: m.mouldSize,
          mouldsAvailable: Number(editAvailable),
          perDayOutput: Number(editPerDay),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save mould update");

      setEditingKey(null);
      await loadMoulds(searchQuery, onlyRequired);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingEdit(false);
    }
  }

  function renderEditButtons(m: MouldGroup, isEditing: boolean) {
    if (isEditing) {
      return (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={savingEdit}
            onClick={(e) => saveEdit(e, m)}
            title="Save"
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
          >
            <Save className="h-3 w-3" />
            Save
          </button>
          <button
            type="button"
            onClick={() => setEditingKey(null)}
            title="Cancel"
            className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 px-1.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={(e) => startEdit(e, m)}
        title="Edit moulds available / output"
        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
      >
        <Edit3 className="h-3 w-3" />
        Edit
      </button>
    );
  }

  const pobColSpan = canEdit ? 9 : 8;
  const srtColSpan = canEdit ? 8 : 7;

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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isPob
              ? "Original Moulds (Req > 0 / Total)"
              : "Mould Sizes (Req > 0 / Total)"}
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
            Total Req. Pcs
          </p>
          <p className="mt-1 text-2xl font-bold text-indigo-800 dark:text-indigo-200 tabular-nums">
            {fmtNum(totals.totalReqPcs)}
          </p>
        </div>

        <div className="print-reset rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 shadow-sm">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            This Month Req. Pcs
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
            {fmtNum(totals.thisMonthReqPcs)}
          </p>
        </div>

        <div className="print-reset rounded-2xl border border-cyan-200/80 dark:border-cyan-900/50 bg-cyan-50/70 dark:bg-cyan-950/30 p-4 shadow-sm">
          <p className="text-xs font-medium text-cyan-700 dark:text-cyan-300">
            No of Moulds Available
          </p>
          <p className="mt-1 text-2xl font-bold text-cyan-800 dark:text-cyan-200 tabular-nums">
            {fmtNum(totals.totalMouldsAvailable)}
          </p>
        </div>

        <div className="print-reset rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-4 shadow-sm">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
            Total Output / Day
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-800 dark:text-amber-200 tabular-nums">
            {fmtNum(totals.totalDailyOutput)}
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
            placeholder={
              isPob
                ? "Search Original Mould, Size, PID2, or Tyre name..."
                : "Search Original Mould Size, PID2, or Tyre name..."
            }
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
              {titleLabel} ({moulds.length}{" "}
              {isPob ? "Original Moulds" : "Mould Sizes"})
            </h3>
          </div>
          <span className="no-print text-[11px] text-slate-500 dark:text-slate-400">
            {isPob
              ? "Click any Size to see PID2 breakdown"
              : "Click a Mould Size to see PID2 breakdown"}
          </span>
        </div>

        <div className="overflow-x-auto">
          {isPob ? (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Original Mould
                  </th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Sizes
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap bg-cyan-100/80 dark:bg-cyan-950/70 text-cyan-900 dark:text-cyan-200">
                    No of Moulds Available
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap">
                    Per Day 1 Mould Output
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap bg-amber-100/80 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200">
                    Total Output
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap bg-indigo-100/80 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200">
                    Total Req.
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap bg-yellow-100/90 dark:bg-yellow-950/60 text-yellow-900 dark:text-yellow-200">
                    Total
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200">
                    This Month Req.
                  </th>
                  {canEdit && (
                    <th className="no-print px-3 py-3 font-semibold text-right whitespace-nowrap">
                      Edit
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={pobColSpan}
                      className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                    >
                      Loading POB Mould Capacity...
                    </td>
                  </tr>
                ) : moulds.length === 0 ? (
                  <tr>
                    <td
                      colSpan={pobColSpan}
                      className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                    >
                      No POB mould capacity rows found.
                    </td>
                  </tr>
                ) : (
                  moulds.map((m) => {
                    const sizeRows = m.sizeRows || [];
                    const spanCount = Math.max(sizeRows.length, 1);
                    const isEditing = editingKey === m.settingKey;
                    const previewTotal = isEditing
                      ? Math.round(
                          (Number(editAvailable) || 0) *
                            (Number(editPerDay) || 0) *
                            100
                        ) / 100
                      : m.totalOutput;
                    const expandedSize = sizeRows.find(
                      (sr) =>
                        expandedKey === `${m.settingKey}::${sr.sizeName}`
                    );

                    return (
                      <React.Fragment key={m.settingKey}>
                        {sizeRows.map((sr, idx) => {
                          const rowExpandKey = `${m.settingKey}::${sr.sizeName}`;
                          const isSizeOpen = expandedKey === rowExpandKey;
                          const isFirst = idx === 0;

                          return (
                            <tr
                              key={rowExpandKey}
                              className={`${
                                isFirst
                                  ? "border-t-2 border-slate-200 dark:border-slate-700"
                                  : "border-t border-slate-100 dark:border-slate-800/70"
                              } hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors`}
                            >
                              {isFirst && (
                                <td
                                  rowSpan={spanCount}
                                  className="px-4 py-2.5 align-top font-bold text-slate-900 dark:text-white whitespace-nowrap bg-slate-50/40 dark:bg-slate-900/60 border-r border-slate-100 dark:border-slate-800"
                                >
                                  <div>{m.mouldSize}</div>
                                  <div className="text-[10px] font-normal text-slate-400 mt-0.5">
                                    {sizeRows.length}{" "}
                                    {sizeRows.length === 1 ? "size" : "sizes"}
                                    {m.skuCount > 0 && ` · ${m.skuCount} SKUs`}
                                  </div>
                                </td>
                              )}

                              {/* Size cell (clickable for PID2 breakdown) */}
                              <td
                                onClick={() =>
                                  setExpandedKey(
                                    isSizeOpen ? null : rowExpandKey
                                  )
                                }
                                className={`px-4 py-2 whitespace-nowrap cursor-pointer font-semibold transition-colors ${
                                  isSizeOpen
                                    ? "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300"
                                    : "text-slate-800 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    {isSizeOpen ? (
                                      <ChevronDown className="no-print h-3.5 w-3.5 text-indigo-500 shrink-0" />
                                    ) : (
                                      <ChevronRight className="no-print h-3.5 w-3.5 text-slate-400 shrink-0" />
                                    )}
                                    <span>{sr.sizeName}</span>
                                  </div>
                                  {sr.skuCount > 0 && (
                                    <span className="text-[10px] font-medium text-slate-400">
                                      {sr.skuCount}
                                    </span>
                                  )}
                                </div>
                              </td>

                              {isFirst && (
                                <>
                                  {/* No of Moulds Available */}
                                  <td
                                    rowSpan={spanCount}
                                    onClick={(e) =>
                                      isEditing && e.stopPropagation()
                                    }
                                    className="px-3 py-2.5 align-middle text-right tabular-nums bg-cyan-50/50 dark:bg-cyan-950/20 border-l border-slate-100 dark:border-slate-800"
                                  >
                                    {isEditing ? (
                                      <input
                                        type="number"
                                        min={0}
                                        step="1"
                                        value={editAvailable}
                                        onChange={(e) =>
                                          setEditAvailable(e.target.value)
                                        }
                                        className="w-20 rounded-lg border border-cyan-500 bg-white dark:bg-slate-950 px-2 py-1 text-right text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                                      />
                                    ) : (
                                      <span className="inline-block rounded-md bg-cyan-600/15 dark:bg-cyan-500/20 px-2.5 py-0.5 font-extrabold text-cyan-800 dark:text-cyan-300">
                                        {fmtNum(m.mouldsAvailable)}
                                      </span>
                                    )}
                                  </td>

                                  {/* Per Day 1 Mould Output */}
                                  <td
                                    rowSpan={spanCount}
                                    onClick={(e) =>
                                      isEditing && e.stopPropagation()
                                    }
                                    className="px-3 py-2.5 align-middle text-right tabular-nums text-slate-800 dark:text-slate-200 font-semibold"
                                  >
                                    {isEditing ? (
                                      <input
                                        type="number"
                                        min={0}
                                        step="0.5"
                                        value={editPerDay}
                                        onChange={(e) =>
                                          setEditPerDay(e.target.value)
                                        }
                                        className="w-20 rounded-lg border border-indigo-500 bg-white dark:bg-slate-950 px-2 py-1 text-right text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                                      />
                                    ) : (
                                      fmtNum(m.perDayOutput)
                                    )}
                                  </td>

                                  {/* Total Output */}
                                  <td
                                    rowSpan={spanCount}
                                    className="px-3 py-2.5 align-middle text-right tabular-nums bg-amber-50/60 dark:bg-amber-950/20"
                                  >
                                    <span className="inline-block rounded-md bg-amber-600/15 dark:bg-amber-500/20 px-2.5 py-0.5 font-extrabold text-amber-800 dark:text-amber-300">
                                      {fmtNum(previewTotal)}
                                    </span>
                                  </td>
                                </>
                              )}

                              {/* Individual Size Total Req */}
                              <td className="px-3 py-2 text-right tabular-nums bg-indigo-50/50 dark:bg-indigo-950/20">
                                <span
                                  className={`font-bold ${
                                    sr.totalReqPcs > 0
                                      ? "text-indigo-700 dark:text-indigo-300"
                                      : "text-slate-400 dark:text-slate-600"
                                  }`}
                                >
                                  {fmtNum(sr.totalReqPcs)}
                                </span>
                              </td>

                              {isFirst && (
                                <td
                                  rowSpan={spanCount}
                                  className="px-3 py-2.5 align-middle text-right tabular-nums bg-yellow-50/80 dark:bg-yellow-950/30 border-x border-slate-100 dark:border-slate-800"
                                >
                                  <span className="inline-block rounded-md bg-yellow-500/20 dark:bg-yellow-500/25 px-2.5 py-0.5 font-extrabold text-yellow-900 dark:text-yellow-200">
                                    {fmtNum(m.totalReqPcs)}
                                  </span>
                                </td>
                              )}

                              {/* This Month Req (per size) */}
                              <td className="px-3 py-2 text-right tabular-nums bg-emerald-50/50 dark:bg-emerald-950/20">
                                <span
                                  className={`font-bold ${
                                    sr.thisMonthReqPcs > 0
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : "text-slate-400 dark:text-slate-600"
                                  }`}
                                >
                                  {fmtNum(sr.thisMonthReqPcs)}
                                </span>
                              </td>

                              {canEdit && isFirst && (
                                <td
                                  rowSpan={spanCount}
                                  className="no-print px-3 py-2.5 align-middle text-right whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {renderEditButtons(m, isEditing)}
                                </td>
                              )}
                            </tr>
                          );
                        })}

                        {expandedSize && (
                          <tr className="border-t border-indigo-200/70 dark:border-indigo-900/60">
                            <td
                              colSpan={pobColSpan}
                              className="bg-slate-50/90 dark:bg-slate-950/70 px-6 py-3"
                            >
                              <Pid2BreakdownTable
                                items={expandedSize.items}
                                label={`${m.mouldSize} / ${expandedSize.sizeName}`}
                              />
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">
                    Original Mould Size
                  </th>
                  <th className="px-3 py-3 font-semibold text-right whitespace-nowrap">
                    SKUs
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap bg-indigo-100/80 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200">
                    Total Req. Pcs
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200">
                    This Month Req. Pcs
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap bg-cyan-100/80 dark:bg-cyan-950/70 text-cyan-900 dark:text-cyan-200">
                    No of Moulds Available
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap">
                    Per Day 1 Mould Output
                  </th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap bg-amber-100/80 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200">
                    Total Output
                  </th>
                  {canEdit && (
                    <th className="no-print px-3 py-3 font-semibold text-right whitespace-nowrap">
                      Edit
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td
                      colSpan={srtColSpan}
                      className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                    >
                      Loading Mould Capacity...
                    </td>
                  </tr>
                ) : moulds.length === 0 ? (
                  <tr>
                    <td
                      colSpan={srtColSpan}
                      className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                    >
                      No mould capacity rows found.
                    </td>
                  </tr>
                ) : (
                  moulds.map((m) => {
                    const isOpen = expandedKey === m.settingKey;
                    const isEditing = editingKey === m.settingKey;
                    const previewTotal = isEditing
                      ? Math.round(
                          (Number(editAvailable) || 0) *
                            (Number(editPerDay) || 0) *
                            100
                        ) / 100
                      : m.totalOutput;

                    return (
                      <React.Fragment key={m.settingKey}>
                        <tr
                          onClick={() =>
                            setExpandedKey(isOpen ? null : m.settingKey)
                          }
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              {isOpen ? (
                                <ChevronDown className="no-print h-4 w-4 text-indigo-500 shrink-0" />
                              ) : (
                                <ChevronRight className="no-print h-4 w-4 text-slate-400 shrink-0" />
                              )}
                              <span>{m.mouldSize}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-500 dark:text-slate-400">
                            {m.skuCount}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums bg-indigo-50/70 dark:bg-indigo-950/30">
                            <span className="inline-block rounded-md bg-indigo-600/10 dark:bg-indigo-500/20 px-2.5 py-0.5 font-extrabold text-indigo-700 dark:text-indigo-300">
                              {fmtNum(m.totalReqPcs)}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums bg-emerald-50/70 dark:bg-emerald-950/30">
                            <span className="inline-block rounded-md bg-emerald-600/15 dark:bg-emerald-500/20 px-2.5 py-0.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                              {fmtNum(m.thisMonthReqPcs)}
                            </span>
                          </td>

                          {/* No of Moulds Available */}
                          <td
                            className="px-3 py-2.5 text-right tabular-nums bg-cyan-50/60 dark:bg-cyan-950/25"
                            onClick={(e) => isEditing && e.stopPropagation()}
                          >
                            {isEditing ? (
                              <input
                                type="number"
                                min={0}
                                step="1"
                                value={editAvailable}
                                onChange={(e) =>
                                  setEditAvailable(e.target.value)
                                }
                                className="w-20 rounded-lg border border-cyan-500 bg-white dark:bg-slate-950 px-2 py-1 text-right text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                              />
                            ) : (
                              <span className="inline-block rounded-md bg-cyan-600/15 dark:bg-cyan-500/20 px-2.5 py-0.5 font-extrabold text-cyan-800 dark:text-cyan-300">
                                {fmtNum(m.mouldsAvailable)}
                              </span>
                            )}
                          </td>

                          {/* Per Day 1 Mould Output */}
                          <td
                            className="px-3 py-2.5 text-right tabular-nums text-slate-800 dark:text-slate-200 font-semibold"
                            onClick={(e) => isEditing && e.stopPropagation()}
                          >
                            {isEditing ? (
                              <input
                                type="number"
                                min={0}
                                step="0.5"
                                value={editPerDay}
                                onChange={(e) => setEditPerDay(e.target.value)}
                                className="w-20 rounded-lg border border-indigo-500 bg-white dark:bg-slate-950 px-2 py-1 text-right text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                              />
                            ) : (
                              fmtNum(m.perDayOutput)
                            )}
                          </td>

                          {/* Total Output */}
                          <td className="px-3 py-2.5 text-right tabular-nums bg-amber-50/70 dark:bg-amber-950/25">
                            <span className="inline-block rounded-md bg-amber-600/15 dark:bg-amber-500/20 px-2.5 py-0.5 font-extrabold text-amber-800 dark:text-amber-300">
                              {fmtNum(previewTotal)}
                            </span>
                          </td>

                          {canEdit && (
                            <td
                              className="no-print px-3 py-2.5 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {renderEditButtons(m, isEditing)}
                            </td>
                          )}
                        </tr>

                        {isOpen && (
                          <tr>
                            <td
                              colSpan={srtColSpan}
                              className="bg-slate-50/80 dark:bg-slate-950/60 px-6 py-3"
                            >
                              <Pid2BreakdownTable items={m.items} />
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
