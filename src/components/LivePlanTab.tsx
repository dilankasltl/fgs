"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  Printer,
  Plus,
  Trash2,
  Edit3,
  Save,
  X,
  ArrowUpCircle,
  Clock,
  Weight,
  Gauge,
  CheckCircle2,
  Layers,
} from "lucide-react";

interface MouldSlotView {
  pid2: string;
  tyreName: string;
  totalProdBalance: number | null;
  thisMonthProdBalance: number | null;
  curingTimeHours: number;
  greenTyreWeight: number;
}

interface LivePlanPressView {
  pressId: string;
  pressName: string;
  live: MouldSlotView;
  changing: MouldSlotView;
  noOfTyres: number;
  curingTimeHours: number;
  greenTyreWeight: number;
  totalPlanTyres: number;
  totalPlanWeight: number;
  totalPlanHours: number;
  startTime: string;
  estEndTime: string;
}

interface LivePlanLineView {
  lineId: string;
  name: string;
  sortOrder: number;
  pressCount: number;
  totalPlanTyres: number;
  totalPlanWeight: number;
  presses: LivePlanPressView[];
}

interface CatalogTyre {
  pid2: string;
  tyreName: string;
  totalProdBalance: number;
  thisMonthProdBalance: number;
  curingTimeHours: number;
  greenTyreWeight: number;
  originalMouldSize: string;
}

interface LivePlanSummary {
  totalLines: number;
  totalPresses: number;
  runningAssigned: number;
  changingAssigned: number;
  totalPlanTyres: number;
  totalPlanWeight: number;
}

interface LivePlanTabProps {
  canEdit?: boolean;
  refreshKey?: number;
}

function fmtNum(n: number | undefined | null, maxDigits = 2): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: maxDigits });
}

function fmtHoursAsClock(hours: number): string {
  if (!hours || hours <= 0) return "";
  const totalMin = Math.round(hours * 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/**
 * Negative balances render in BOLD RED WITHOUT the minus sign;
 * Non-negative balances render in normal black/dark text.
 */
function renderProdBalance(val: number | null | undefined) {
  if (val === null || val === undefined) {
    return <span className="text-slate-400 dark:text-slate-600">-</span>;
  }
  if (val < 0) {
    return (
      <span className="inline-block rounded-md bg-red-500/10 dark:bg-red-500/15 px-2 py-0.5 font-extrabold text-red-600 dark:text-red-400 tabular-nums">
        {Math.abs(val).toLocaleString()}
      </span>
    );
  }
  return (
    <span className="font-bold text-slate-950 dark:text-slate-100 tabular-nums">
      {val.toLocaleString()}
    </span>
  );
}

interface SlotLookupCellProps {
  lineId: string;
  pressId: string;
  slot: MouldSlotView;
  canEdit: boolean;
  catalogByPid: Map<string, CatalogTyre>;
  catalogByName: Map<string, CatalogTyre>;
  onSavePid: (pid2: string) => Promise<void>;
}

function SlotLookupCells({
  slot,
  canEdit,
  catalogByPid,
  catalogByName,
  onSavePid,
}: SlotLookupCellProps) {
  const [pidInput, setPidInput] = useState(slot.pid2);
  const [nameInput, setNameInput] = useState(slot.tyreName);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPidInput(slot.pid2);
    setNameInput(slot.tyreName);
  }, [slot.pid2, slot.tyreName]);

  async function handlePidChange(val: string) {
    setPidInput(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setNameInput("");
      if (slot.pid2) {
        setSaving(true);
        try {
          await onSavePid("");
        } finally {
          setSaving(false);
        }
      }
      return;
    }
    const found = catalogByPid.get(trimmed.toUpperCase());
    if (found) {
      setNameInput(found.tyreName);
      if (found.pid2.toUpperCase() !== slot.pid2.toUpperCase()) {
        setSaving(true);
        try {
          await onSavePid(found.pid2);
        } finally {
          setSaving(false);
        }
      }
    }
  }

  async function handlePidCommit() {
    const trimmed = pidInput.trim();
    if (trimmed.toUpperCase() === slot.pid2.toUpperCase()) return;
    setSaving(true);
    try {
      await onSavePid(trimmed);
    } finally {
      setSaving(false);
    }
  }

  async function handleNameChange(val: string) {
    setNameInput(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setPidInput("");
      if (slot.pid2) {
        setSaving(true);
        try {
          await onSavePid("");
        } finally {
          setSaving(false);
        }
      }
      return;
    }
    const found = catalogByName.get(trimmed.toUpperCase());
    if (found) {
      setPidInput(found.pid2);
      if (found.pid2.toUpperCase() !== slot.pid2.toUpperCase()) {
        setSaving(true);
        try {
          await onSavePid(found.pid2);
        } finally {
          setSaving(false);
        }
      }
    }
  }

  async function handleNameCommit() {
    const found = catalogByName.get(nameInput.trim().toUpperCase());
    if (found && found.pid2.toUpperCase() !== slot.pid2.toUpperCase()) {
      setSaving(true);
      try {
        await onSavePid(found.pid2);
      } finally {
        setSaving(false);
      }
    } else if (!found && nameInput !== slot.tyreName) {
      // Revert invalid manual text to stored slot name
      setNameInput(slot.tyreName);
    }
  }

  async function handleClear() {
    setPidInput("");
    setNameInput("");
    setSaving(true);
    try {
      await onSavePid("");
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit) {
    return (
      <>
        <td className="px-2.5 py-2 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
          {slot.pid2 || <span className="text-slate-400">-</span>}
        </td>
        <td className="px-2.5 py-2 text-slate-800 dark:text-slate-200 min-w-[210px]">
          {slot.tyreName || <span className="text-slate-400">-</span>}
        </td>
      </>
    );
  }

  return (
    <>
      <td className="px-2 py-1.5 whitespace-nowrap">
        <div className="relative flex items-center gap-1">
          <input
            type="text"
            list="live-plan-pid2-list"
            value={pidInput}
            disabled={saving}
            onChange={(e) => handlePidChange(e.target.value)}
            onBlur={handlePidCommit}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            placeholder="PID2..."
            className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
          {slot.pid2 && (
            <button
              type="button"
              onClick={handleClear}
              title="Clear mould"
              className="no-print rounded p-0.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-rose-500 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </td>
      <td className="px-2 py-1.5 min-w-[230px]">
        <input
          type="text"
          list="live-plan-tyre-list"
          value={nameInput}
          disabled={saving}
          onChange={(e) => handleNameChange(e.target.value)}
          onBlur={handleNameCommit}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          placeholder="Type Tyre name or PID2..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      </td>
    </>
  );
}

interface PressPlanMetricsCellsProps {
  press: LivePlanPressView;
  canEdit: boolean;
  onUpdateNoOfTyres: (qty: number) => Promise<void>;
  onUpdateStartTime: (startTime: string) => Promise<void>;
}

function PressPlanNumericCell({
  press,
  canEdit,
  onUpdateNoOfTyres,
}: Pick<PressPlanMetricsCellsProps, "press" | "canEdit" | "onUpdateNoOfTyres">) {
  const [val, setVal] = useState(String(press.noOfTyres));

  useEffect(() => {
    setVal(String(press.noOfTyres));
  }, [press.noOfTyres]);

  async function commit() {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) {
      setVal(String(press.noOfTyres));
      return;
    }
    if (n !== press.noOfTyres) {
      await onUpdateNoOfTyres(n);
    }
  }

  return (
    <td
      rowSpan={2}
      className="px-2.5 py-2 align-middle text-right tabular-nums border-l border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40"
    >
      {canEdit ? (
        <input
          type="number"
          min={0}
          step="1"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="w-16 rounded-lg border border-indigo-400 dark:border-indigo-600 bg-white dark:bg-slate-950 px-2 py-1 text-right text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
        />
      ) : (
        <span className="font-bold text-slate-800 dark:text-slate-200">
          {fmtNum(press.noOfTyres)}
        </span>
      )}
    </td>
  );
}

export default function LivePlanTab({
  canEdit = false,
  refreshKey,
}: LivePlanTabProps) {
  const [summary, setSummary] = useState<LivePlanSummary>({
    totalLines: 0,
    totalPresses: 0,
    runningAssigned: 0,
    changingAssigned: 0,
    totalPlanTyres: 0,
    totalPlanWeight: 0,
  });
  const [lines, setLines] = useState<LivePlanLineView[]>([]);
  const [catalog, setCatalog] = useState<CatalogTyre[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedLineId, setSelectedLineId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Line / Press management state (Admin & Avishka)
  const [addingLine, setAddingLine] = useState(false);
  const [newLineName, setNewLineName] = useState("");
  const [renamingLineId, setRenamingLineId] = useState<string | null>(null);
  const [renameLineVal, setRenameLineVal] = useState("");
  const [addingPressLineId, setAddingPressLineId] = useState<string | null>(null);
  const [newPressName, setNewPressName] = useState("");
  const [editingPressKey, setEditingPressKey] = useState<string | null>(null);
  const [editPressNameVal, setEditPressNameVal] = useState("");

  const loadPlan = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/live-plan", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load LIVE PLAN");
      setSummary(
        data.summary || {
          totalLines: 0,
          totalPresses: 0,
          runningAssigned: 0,
          changingAssigned: 0,
          totalPlanTyres: 0,
          totalPlanWeight: 0,
        }
      );
      setLines(data.lines || []);
      setCatalog(data.catalog || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load LIVE PLAN"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlan();
  }, [loadPlan, refreshKey]);

  const { catalogByPid, catalogByName } = useMemo(() => {
    const byPid = new Map<string, CatalogTyre>();
    const byName = new Map<string, CatalogTyre>();
    for (const item of catalog) {
      if (item.pid2) byPid.set(item.pid2.toUpperCase(), item);
      if (item.tyreName) {
        const nameKey = item.tyreName.toUpperCase();
        if (!byName.has(nameKey)) byName.set(nameKey, item);
      }
    }
    return { catalogByPid: byPid, catalogByName: byName };
  }, [catalog]);

  async function mutatePlan(payload: Record<string, unknown>) {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/live-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      await loadPlan();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed");
    }
  }

  const filteredLines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lines
      .filter((l) => selectedLineId === "all" || l.lineId === selectedLineId)
      .map((l) => {
        if (!q) return l;
        const lineNameMatches = l.name.toLowerCase().includes(q);
        if (lineNameMatches) return l;
        const matchedPresses = l.presses.filter(
          (p) =>
            p.pressName.toLowerCase().includes(q) ||
            p.live.pid2.toLowerCase().includes(q) ||
            p.live.tyreName.toLowerCase().includes(q) ||
            p.changing.pid2.toLowerCase().includes(q) ||
            p.changing.tyreName.toLowerCase().includes(q)
        );
        return {
          ...l,
          presses: matchedPresses,
        };
      })
      .filter((l) => !q || l.presses.length > 0 || l.name.toLowerCase().includes(q));
  }, [lines, selectedLineId, searchQuery]);

  return (
    <section className="space-y-4">
      {/* Shared Datalists for Instant PID2 & Tyre Name Autocomplete */}
      <datalist id="live-plan-pid2-list">
        {catalog.map((c) => (
          <option key={`pid-${c.pid2}`} value={c.pid2}>
            {c.tyreName}
          </option>
        ))}
      </datalist>
      <datalist id="live-plan-tyre-list">
        {catalog.map((c) => (
          <option key={`name-${c.pid2}`} value={c.tyreName}>
            {c.pid2}
          </option>
        ))}
      </datalist>

      {/* Print-Only Header */}
      <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-black">LIVE PLAN Summary</h1>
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="print-reset rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Press Lines / Presses
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.totalLines}{" "}
              <span className="text-sm font-medium text-slate-400">
                / {summary.totalPresses}
              </span>
            </p>
          </div>
          <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
            <Layers className="h-4 w-4" />
          </div>
        </div>

        <div className="print-reset rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
              Live Running Assigned
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
              {fmtNum(summary.runningAssigned)}
            </p>
          </div>
          <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        </div>

        <div className="print-reset rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
              Mould Changing
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-800 dark:text-amber-200 tabular-nums">
              {fmtNum(summary.changingAssigned)}
            </p>
          </div>
          <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Clock className="h-4 w-4" />
          </div>
        </div>

        <div className="print-reset rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
              Total Plan Tyres
            </p>
            <p className="mt-1 text-2xl font-bold text-indigo-800 dark:text-indigo-200 tabular-nums">
              {fmtNum(summary.totalPlanTyres)}
            </p>
          </div>
          <div className="h-9 w-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Gauge className="h-4 w-4" />
          </div>
        </div>

        <div className="print-reset rounded-2xl border border-cyan-200/80 dark:border-cyan-900/50 bg-cyan-50/70 dark:bg-cyan-950/30 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-cyan-700 dark:text-cyan-300">
              Total Plan Weight (kg)
            </p>
            <p className="mt-1 text-2xl font-bold text-cyan-800 dark:text-cyan-200 tabular-nums">
              {fmtNum(summary.totalPlanWeight)}
            </p>
          </div>
          <div className="h-9 w-9 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
            <Weight className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Filter & Line Selector Bar */}
      <div className="no-print space-y-3 bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Press, PID2, Tyre name, or Line..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              addingLine ? (
                <div className="inline-flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newLineName}
                    onChange={(e) => setNewLineName(e.target.value)}
                    placeholder="New Line Name..."
                    className="rounded-xl border border-indigo-400 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newLineName.trim()) return;
                      await mutatePlan({ action: "add_line", name: newLineName.trim() });
                      setNewLineName("");
                      setAddingLine(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingLine(false);
                      setNewLineName("");
                    }}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingLine(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Press Line
                </button>
              )
            )}

            <button
              type="button"
              onClick={loadPlan}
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

        {/* Press Line Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedLineId("all")}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              selectedLineId === "all"
                ? "bg-slate-900 dark:bg-indigo-600 text-white shadow-sm"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            All Lines ({summary.totalPresses})
          </button>
          {lines.map((l) => (
            <button
              key={l.lineId}
              type="button"
              onClick={() => setSelectedLineId(l.lineId)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                selectedLineId === l.lineId
                  ? "bg-slate-900 dark:bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              {l.name} ({l.pressCount})
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Press Line Cards */}
      {loading && lines.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-12 text-center text-xs text-slate-500">
          Loading LIVE PLAN...
        </div>
      ) : filteredLines.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-12 text-center text-xs text-slate-500">
          No matching press lines or presses found.
        </div>
      ) : (
        filteredLines.map((line) => (
          <div
            key={line.lineId}
            className="print-section rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
          >
            {/* Line Header */}
            <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {renamingLineId === line.lineId ? (
                  <div className="inline-flex items-center gap-1.5">
                    <input
                      type="text"
                      value={renameLineVal}
                      onChange={(e) => setRenameLineVal(e.target.value)}
                      className="rounded-lg border border-indigo-400 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!renameLineVal.trim()) return;
                        await mutatePlan({
                          action: "rename_line",
                          lineId: line.lineId,
                          name: renameLineVal.trim(),
                        });
                        setRenamingLineId(null);
                      }}
                      className="rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingLineId(null)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-white">
                      {line.name}
                    </span>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {line.pressCount} Presses
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-3 text-xs">
                  <span className="rounded-lg bg-indigo-500/10 dark:bg-indigo-500/20 px-2.5 py-1 font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                    Plan Tyres: {fmtNum(line.totalPlanTyres)}
                  </span>
                  <span className="rounded-lg bg-cyan-500/10 dark:bg-cyan-500/20 px-2.5 py-1 font-bold text-cyan-800 dark:text-cyan-300 tabular-nums">
                    Plan Weight: {fmtNum(line.totalPlanWeight)} kg
                  </span>
                </div>
              </div>

              {canEdit && (
                <div className="no-print flex flex-wrap items-center gap-2">
                  {addingPressLineId === line.lineId ? (
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newPressName}
                        onChange={(e) => setNewPressName(e.target.value)}
                        placeholder="e.g. CP 163"
                        className="w-32 rounded-lg border border-emerald-400 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newPressName.trim()) return;
                          await mutatePlan({
                            action: "add_press",
                            lineId: line.lineId,
                            pressName: newPressName.trim(),
                          });
                          setNewPressName("");
                          setAddingPressLineId(null);
                        }}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingPressLineId(null);
                          setNewPressName("");
                        }}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingPressLineId(line.lineId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      Add Press
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setRenamingLineId(line.lineId);
                      setRenameLineVal(line.name);
                    }}
                    title="Rename Press Line"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Edit3 className="h-3 w-3" />
                    Rename
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete press line "${line.name}" and its presses?`
                        )
                      ) {
                        mutatePlan({
                          action: "delete_line",
                          lineId: line.lineId,
                        });
                      }
                    }}
                    title="Delete Press Line"
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Press Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">
                      Press
                    </th>
                    <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">
                      Status
                    </th>
                    <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">
                      PID2
                    </th>
                    <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">
                      Tyre Name
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap">
                      Total Prod. Bal
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap">
                      This Month Prod. Bal
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap bg-amber-100/70 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200">
                      C. Time (Hours)
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap">
                      Green Tyre Wt (kg)
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap">
                      No of Tyre
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap bg-indigo-100/70 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200">
                      Total Plan Tyres
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap bg-cyan-100/70 dark:bg-cyan-950/50 text-cyan-900 dark:text-cyan-200">
                      Total Plan Weight
                    </th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">
                      Start Time / Finish
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {line.presses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={12}
                        className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                      >
                        No presses in this line yet. Click &ldquo;Add Press&rdquo; above.
                      </td>
                    </tr>
                  ) : (
                    line.presses.map((press) => {
                      const editKey = `${line.lineId}::${press.pressId}`;
                      const isRenamingPress = editingPressKey === editKey;

                      return (
                        <React.Fragment key={press.pressId}>
                          {/* SUB-ROW 1: LIVE RUNNING */}
                          <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                            {/* Merged Press Name cell */}
                            <td
                              rowSpan={2}
                              className="px-3 py-2 align-middle font-extrabold text-slate-900 dark:text-white whitespace-nowrap bg-slate-50/60 dark:bg-slate-900/70 border-r border-slate-200 dark:border-slate-800"
                            >
                              {isRenamingPress ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={editPressNameVal}
                                    onChange={(e) =>
                                      setEditPressNameVal(e.target.value)
                                    }
                                    className="w-24 rounded border border-indigo-400 bg-white dark:bg-slate-950 px-1.5 py-0.5 text-xs font-bold text-slate-900 dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!editPressNameVal.trim()) return;
                                      await mutatePlan({
                                        action: "update_press",
                                        lineId: line.lineId,
                                        pressId: press.pressId,
                                        pressName: editPressNameVal.trim(),
                                      });
                                      setEditingPressKey(null);
                                    }}
                                    className="rounded bg-emerald-600 p-1 text-white cursor-pointer"
                                  >
                                    <Save className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingPressKey(null)}
                                    className="rounded border border-slate-300 dark:border-slate-700 p-1 text-slate-500 cursor-pointer"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <span>{press.pressName}</span>
                                  {canEdit && (
                                    <div className="no-print inline-flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingPressKey(editKey);
                                          setEditPressNameVal(press.pressName);
                                        }}
                                        title="Rename Press"
                                        className="rounded p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-indigo-500 cursor-pointer"
                                      >
                                        <Edit3 className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (
                                            window.confirm(
                                              `Delete press "${press.pressName}"?`
                                            )
                                          ) {
                                            mutatePlan({
                                              action: "delete_press",
                                              lineId: line.lineId,
                                              pressId: press.pressId,
                                            });
                                          }
                                        }}
                                        title="Delete Press"
                                        className="rounded p-1 text-slate-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 hover:text-rose-500 cursor-pointer"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* Status Badge: LIVE RUNNING */}
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              <span className="inline-flex items-center rounded-md bg-emerald-600/15 dark:bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                LIVE RUNNING
                              </span>
                            </td>

                            {/* PID2 + Tyre Name Lookup */}
                            <SlotLookupCells
                              lineId={line.lineId}
                              pressId={press.pressId}
                              slot={press.live}
                              canEdit={canEdit}
                              catalogByPid={catalogByPid}
                              catalogByName={catalogByName}
                              onSavePid={(pid2) =>
                                mutatePlan({
                                  action: "update_press",
                                  lineId: line.lineId,
                                  pressId: press.pressId,
                                  livePid2: pid2,
                                })
                              }
                            />

                            {/* LIVE RUNNING Total Prod. Bal & This Month Prod. Bal */}
                            <td className="px-2.5 py-2 text-right whitespace-nowrap">
                              {renderProdBalance(press.live.totalProdBalance)}
                            </td>
                            <td className="px-2.5 py-2 text-right whitespace-nowrap">
                              {renderProdBalance(
                                press.live.thisMonthProdBalance
                              )}
                            </td>

                            {/* Merged C. TIME (HOURS) from LIVE RUNNING */}
                            <td
                              rowSpan={2}
                              className="px-2.5 py-2 align-middle text-right tabular-nums bg-amber-50/50 dark:bg-amber-950/20 border-l border-slate-200 dark:border-slate-800 whitespace-nowrap"
                            >
                              {press.curingTimeHours > 0 ? (
                                <div>
                                  <div className="font-extrabold text-amber-800 dark:text-amber-200">
                                    {fmtNum(press.curingTimeHours)} hrs
                                  </div>
                                  <div className="text-[10px] text-amber-600 dark:text-amber-400">
                                    ({fmtHoursAsClock(press.curingTimeHours)})
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>

                            {/* Merged Green Tyre Weight (kg) from LIVE RUNNING */}
                            <td
                              rowSpan={2}
                              className="px-2.5 py-2 align-middle text-right tabular-nums font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                            >
                              {press.greenTyreWeight > 0 ? (
                                `${fmtNum(press.greenTyreWeight, 3)} kg`
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>

                            {/* Merged No of Tyre (default 5, editable) */}
                            <PressPlanNumericCell
                              press={press}
                              canEdit={canEdit}
                              onUpdateNoOfTyres={(qty) =>
                                mutatePlan({
                                  action: "update_press",
                                  lineId: line.lineId,
                                  pressId: press.pressId,
                                  noOfTyres: qty,
                                })
                              }
                            />

                            {/* Merged Total Plan Tyres */}
                            <td
                              rowSpan={2}
                              className="px-2.5 py-2 align-middle text-right tabular-nums bg-indigo-50/60 dark:bg-indigo-950/25"
                            >
                              <span className="inline-block rounded-md bg-indigo-600/15 dark:bg-indigo-500/20 px-2.5 py-0.5 font-extrabold text-indigo-700 dark:text-indigo-300">
                                {fmtNum(press.totalPlanTyres)}
                              </span>
                            </td>

                            {/* Merged Total Plan Weight */}
                            <td
                              rowSpan={2}
                              className="px-2.5 py-2 align-middle text-right tabular-nums bg-cyan-50/60 dark:bg-cyan-950/25 whitespace-nowrap"
                            >
                              <span className="inline-block rounded-md bg-cyan-600/15 dark:bg-cyan-500/20 px-2.5 py-0.5 font-extrabold text-cyan-800 dark:text-cyan-300">
                                {fmtNum(press.totalPlanWeight)} kg
                              </span>
                            </td>

                            {/* Merged Start Time / Est. Finish */}
                            <td
                              rowSpan={2}
                              className="px-3 py-2 align-middle whitespace-nowrap border-l border-slate-200 dark:border-slate-800"
                            >
                              <div className="flex flex-col gap-1">
                                {canEdit ? (
                                  <input
                                    type="time"
                                    value={press.startTime}
                                    onChange={(e) =>
                                      mutatePlan({
                                        action: "update_press",
                                        lineId: line.lineId,
                                        pressId: press.pressId,
                                        startTime: e.target.value,
                                      })
                                    }
                                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-semibold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                                  />
                                ) : (
                                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                    {press.startTime || "-"}
                                  </span>
                                )}
                                {press.estEndTime && (
                                  <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                    End: {press.estEndTime} (
                                    {fmtNum(press.totalPlanHours)}h)
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>

                          {/* SUB-ROW 2: MOULD CHANGING */}
                          <tr className="border-t border-slate-100 dark:border-slate-800/70 bg-amber-50/20 dark:bg-amber-950/10 hover:bg-amber-50/40 dark:hover:bg-amber-950/20">
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex items-center rounded-md bg-amber-500/20 dark:bg-amber-500/25 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                                  MOULD CHANGING
                                </span>
                                {canEdit && press.changing.pid2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      mutatePlan({
                                        action: "swap_to_live",
                                        lineId: line.lineId,
                                        pressId: press.pressId,
                                      })
                                    }
                                    title="Promote MOULD CHANGING to LIVE RUNNING"
                                    className="no-print rounded p-0.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 cursor-pointer"
                                  >
                                    <ArrowUpCircle className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>

                            <SlotLookupCells
                              lineId={line.lineId}
                              pressId={press.pressId}
                              slot={press.changing}
                              canEdit={canEdit}
                              catalogByPid={catalogByPid}
                              catalogByName={catalogByName}
                              onSavePid={(pid2) =>
                                mutatePlan({
                                  action: "update_press",
                                  lineId: line.lineId,
                                  pressId: press.pressId,
                                  changingPid2: pid2,
                                })
                              }
                            />

                            {/* MOULD CHANGING Total Prod. Bal & This Month Prod. Bal */}
                            <td className="px-2.5 py-2 text-right whitespace-nowrap">
                              {renderProdBalance(
                                press.changing.totalProdBalance
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right whitespace-nowrap">
                              {renderProdBalance(
                                press.changing.thisMonthProdBalance
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}
    </section>
  );
}
