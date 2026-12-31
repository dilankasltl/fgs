"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  RefreshCw,
  Printer,
  Plus,
  Trash2,
  Edit3,
  Save,
  X,
  ArrowLeft,
  Clock,
  Weight,
  Gauge,
  CheckCircle2,
  Layers,
  Sun,
  Moon,
} from "lucide-react";
import {
  computePressScheduleWithMouldChange,
  formatDurationHMM,
  HANDLING_TIME_MINUTES,
  type LoadingTimeItem,
  START_TIME_OPTIONS,
} from "@/lib/livePlanDefaults";

interface MouldSlotView {
  pid2: string;
  tyreName: string;
  totalProdBalance: number | null;
  thisMonthProdBalance: number | null;
  curingTimeMinutes: number;
  curingTimeHours: number;
  greenTyreWeight: number;
}

interface LivePlanSlotView {
  slotId: string;
  live: MouldSlotView;
  changing: MouldSlotView;
  curingTimeMinutes: number;
  curingTimeHours: number;
  greenTyreWeight: number;
  dayNoOfTyres: number;
  nightNoOfTyres: number;
  noOfTyres: number;
}

interface LivePlanPressView {
  pressId: string;
  pressName: string;
  startTime: string;
  maxCuringMinutes: number;
  finalMaxCuringMinutes?: number;
  transitionLoadingNumber?: number | null;
  loadingTimes: LoadingTimeItem[];
  dayPlanTyres: number;
  nightPlanTyres: number;
  totalPlanTyres: number;
  dayPlanWeight: number;
  nightPlanWeight: number;
  totalPlanWeight: number;
  slots: LivePlanSlotView[];
}

interface LivePlanLineView {
  lineId: string;
  name: string;
  sortOrder: number;
  pressCount: number;
  dayPlanTyres: number;
  nightPlanTyres: number;
  totalPlanTyres: number;
  dayPlanWeight: number;
  nightPlanWeight: number;
  totalPlanWeight: number;
  presses: LivePlanPressView[];
}

interface CatalogTyre {
  pid2: string;
  tyreName: string;
  totalProdBalance: number;
  thisMonthProdBalance: number;
  curingTimeMinutes: number;
  curingTimeHours: number;
  greenTyreWeight: number;
  originalMouldSize: string;
}

interface LivePlanSummary {
  totalLines: number;
  totalPresses: number;
  totalSlots?: number;
  runningAssigned: number;
  changingAssigned: number;
  dayPlanTyres: number;
  nightPlanTyres: number;
  totalPlanTyres: number;
  dayPlanWeight: number;
  nightPlanWeight: number;
  totalPlanWeight: number;
}

interface LivePlanTabProps {
  canEdit?: boolean;
  refreshKey?: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function fmtNum(n: number | undefined | null, maxDigits = 2): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: maxDigits });
}

function makeClientId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

function emptyMouldSlotView(): MouldSlotView {
  return {
    pid2: "",
    tyreName: "",
    totalProdBalance: null,
    thisMonthProdBalance: null,
    curingTimeMinutes: 0,
    curingTimeHours: 0,
    greenTyreWeight: 0,
  };
}

function recomputeLines(lines: LivePlanLineView[]): {
  lines: LivePlanLineView[];
  summary: LivePlanSummary;
} {
  let runningAssigned = 0;
  let changingAssigned = 0;
  let totalSlots = 0;

  const updatedLines = lines.map((line) => {
    let lineDayTyres = 0;
    let lineNightTyres = 0;
    let lineTyres = 0;
    let lineDayWeight = 0;
    let lineNightWeight = 0;
    let lineWeight = 0;

    const updatedPresses = line.presses.map((p) => {
      let activeMouldsCount = 0;

      for (const s of p.slots) {
        totalSlots++;
        if (s.live.pid2) {
          runningAssigned++;
          activeMouldsCount++;
        }
        if (s.changing.pid2) {
          changingAssigned++;
        }
      }

      const scheduleRes = computePressScheduleWithMouldChange(
        p.startTime || "",
        p.slots.map((s) => ({
          livePid2: s.live.pid2,
          liveCuringMinutes: s.live.curingTimeMinutes,
          liveTotalProdBalance: s.live.totalProdBalance,
          liveGreenWeight: s.live.greenTyreWeight,
          changingPid2: s.changing.pid2,
          changingCuringMinutes: s.changing.curingTimeMinutes,
          changingGreenWeight: s.changing.greenTyreWeight,
        }))
      );

      const maxCuringMinutes = scheduleRes.initialMaxCuringMinutes;
      const loadingTimes = scheduleRes.loadingTimes;
      const scheduledCount = loadingTimes.length;
      const dayLoadingsCount = loadingTimes.filter(
        (lt) => lt.shift === "DAY"
      ).length;
      const nightLoadingsCount = loadingTimes.filter(
        (lt) => lt.shift === "NIGHT"
      ).length;
      const dayPlanTyres = activeMouldsCount * dayLoadingsCount;
      const nightPlanTyres = activeMouldsCount * nightLoadingsCount;

      let pressTyres = 0;
      let pressDayWeight = 0;
      let pressNightWeight = 0;
      let pressWeight = 0;

      const updatedSlots = p.slots.map((s, sIdx) => {
        const dayNoOfTyres = scheduledCount > 0 ? dayLoadingsCount : 0;
        const nightNoOfTyres = scheduledCount > 0 ? nightLoadingsCount : 0;
        const effectiveNoOfTyres =
          scheduledCount > 0 ? scheduledCount : s.noOfTyres;
        if (s.live.pid2) {
          pressTyres += effectiveNoOfTyres;
          if (scheduledCount > 0) {
            const sw = scheduleRes.slotWeights[sIdx];
            pressDayWeight = round3(pressDayWeight + sw.dayWeight);
            pressNightWeight = round3(pressNightWeight + sw.nightWeight);
            pressWeight = round3(pressWeight + sw.totalWeight);
          } else {
            pressDayWeight = round3(
              pressDayWeight + s.live.greenTyreWeight * dayNoOfTyres
            );
            pressNightWeight = round3(
              pressNightWeight + s.live.greenTyreWeight * nightNoOfTyres
            );
            pressWeight = round3(
              pressWeight + s.live.greenTyreWeight * effectiveNoOfTyres
            );
          }
        }
        return {
          ...s,
          curingTimeMinutes: s.live.curingTimeMinutes,
          curingTimeHours: s.live.curingTimeHours,
          greenTyreWeight: s.live.greenTyreWeight,
          dayNoOfTyres,
          nightNoOfTyres,
          noOfTyres: effectiveNoOfTyres,
        };
      });

      lineDayTyres += dayPlanTyres;
      lineNightTyres += nightPlanTyres;
      lineTyres += pressTyres;
      lineDayWeight = round3(lineDayWeight + pressDayWeight);
      lineNightWeight = round3(lineNightWeight + pressNightWeight);
      lineWeight = round3(lineWeight + pressWeight);

      return {
        ...p,
        maxCuringMinutes,
        finalMaxCuringMinutes: scheduleRes.finalMaxCuringMinutes,
        transitionLoadingNumber: scheduleRes.transitionLoadingNumber,
        loadingTimes,
        dayPlanTyres,
        nightPlanTyres,
        slots: updatedSlots,
        totalPlanTyres: pressTyres,
        dayPlanWeight: round2(pressDayWeight),
        nightPlanWeight: round2(pressNightWeight),
        totalPlanWeight: round2(pressWeight),
      };
    });

    return {
      ...line,
      pressCount: updatedPresses.length,
      dayPlanTyres: lineDayTyres,
      nightPlanTyres: lineNightTyres,
      totalPlanTyres: lineTyres,
      dayPlanWeight: round2(lineDayWeight),
      nightPlanWeight: round2(lineNightWeight),
      totalPlanWeight: round2(lineWeight),
      presses: updatedPresses,
    };
  });

  return {
    lines: updatedLines,
    summary: {
      totalLines: updatedLines.length,
      totalPresses: updatedLines.reduce((s, l) => s + l.pressCount, 0),
      totalSlots,
      runningAssigned,
      changingAssigned,
      dayPlanTyres: updatedLines.reduce((s, l) => s + l.dayPlanTyres, 0),
      nightPlanTyres: updatedLines.reduce((s, l) => s + l.nightPlanTyres, 0),
      totalPlanTyres: updatedLines.reduce((s, l) => s + l.totalPlanTyres, 0),
      dayPlanWeight: round2(
        updatedLines.reduce((s, l) => s + l.dayPlanWeight, 0)
      ),
      nightPlanWeight: round2(
        updatedLines.reduce((s, l) => s + l.nightPlanWeight, 0)
      ),
      totalPlanWeight: round2(
        updatedLines.reduce((s, l) => s + l.totalPlanWeight, 0)
      ),
    },
  };
}

/**
 * Negative balances render in BOLD RED WITHOUT the minus sign;
 * Non-negative balances render in black/white text.
 */
function renderProdBalance(val: number | null | undefined) {
  if (val === null || val === undefined) {
    return <span className="text-slate-400 dark:text-slate-600">-</span>;
  }
  if (val < 0) {
    return (
      <span className="inline-block rounded bg-red-500/10 dark:bg-red-500/15 px-1.5 py-0.5 font-extrabold text-red-600 dark:text-red-400 tabular-nums">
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

interface SlotLookupCellsProps {
  slot: MouldSlotView;
  canEdit: boolean;
  catalogByPid: Map<string, CatalogTyre>;
  catalogByName: Map<string, CatalogTyre>;
  onSavePid: (pid2: string) => void;
  extraPidAction?: React.ReactNode;
}

function SlotLookupCells({
  slot,
  canEdit,
  catalogByPid,
  catalogByName,
  onSavePid,
  extraPidAction,
}: SlotLookupCellsProps) {
  const [pidInput, setPidInput] = useState(slot.pid2);
  const [nameInput, setNameInput] = useState(slot.tyreName);

  useEffect(() => {
    setPidInput(slot.pid2);
    setNameInput(slot.tyreName);
  }, [slot.pid2, slot.tyreName]);

  function findByPidInput(raw: string): CatalogTyre | undefined {
    const u = raw.trim().toUpperCase();
    if (!u) return undefined;
    return catalogByPid.get(u);
  }

  function handlePidChange(val: string) {
    setPidInput(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setNameInput("");
      if (slot.pid2) onSavePid("");
      return;
    }
    const found = findByPidInput(trimmed);
    if (found) {
      setNameInput(found.tyreName);
      if (found.pid2.toUpperCase() !== slot.pid2.toUpperCase()) {
        onSavePid(found.pid2);
      }
    }
  }

  function handlePidCommit() {
    const trimmed = pidInput.trim();
    const found = findByPidInput(trimmed);
    const finalPid = found ? found.pid2 : trimmed;
    if (finalPid.toUpperCase() === slot.pid2.toUpperCase()) return;
    onSavePid(finalPid);
  }

  function handleNameChange(val: string) {
    setNameInput(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setPidInput("");
      if (slot.pid2) onSavePid("");
      return;
    }
    const found = catalogByName.get(trimmed.toUpperCase());
    if (found) {
      setPidInput(found.pid2);
      if (found.pid2.toUpperCase() !== slot.pid2.toUpperCase()) {
        onSavePid(found.pid2);
      }
    }
  }

  function handleNameCommit() {
    const found = catalogByName.get(nameInput.trim().toUpperCase());
    if (found && found.pid2.toUpperCase() !== slot.pid2.toUpperCase()) {
      onSavePid(found.pid2);
    } else if (!found && nameInput !== slot.tyreName) {
      setNameInput(slot.tyreName);
    }
  }

  function handleClear() {
    setPidInput("");
    setNameInput("");
    onSavePid("");
  }

  if (!canEdit) {
    return (
      <>
        <td className="px-2 py-1.5 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
          {slot.pid2 || <span className="text-slate-400">-</span>}
        </td>
        <td className="px-2 py-1.5 text-slate-800 dark:text-slate-200 min-w-[200px] max-w-[260px]">
          {slot.tyreName || <span className="text-slate-400">-</span>}
        </td>
      </>
    );
  }

  return (
    <>
      <td className="px-1.5 py-1.5 whitespace-nowrap">
        <div className="flex items-center gap-1">
          {extraPidAction}
          <input
            type="text"
            list="live-plan-pid2-list"
            value={pidInput}
            onChange={(e) => handlePidChange(e.target.value)}
            onBlur={handlePidCommit}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            placeholder="PID"
            className="w-24 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 font-mono text-[11px] font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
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
      <td className="px-1.5 py-1.5 min-w-[215px]">
        <input
          type="text"
          list="live-plan-tyre-list"
          value={nameInput}
          onChange={(e) => handleNameChange(e.target.value)}
          onBlur={handleNameCommit}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          placeholder="Tyre Name..."
          className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px] font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      </td>
    </>
  );
}

function SlotQtyInput({
  noOfTyres,
  autoFromSchedule,
  canEdit,
  onSaveQty,
}: {
  noOfTyres: number;
  autoFromSchedule: boolean;
  canEdit: boolean;
  onSaveQty: (qty: number) => void;
}) {
  const [val, setVal] = useState(String(noOfTyres));

  useEffect(() => {
    setVal(String(noOfTyres));
  }, [noOfTyres]);

  function commit() {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) {
      setVal(String(noOfTyres));
      return;
    }
    if (n !== noOfTyres) {
      onSaveQty(n);
    }
  }

  if (autoFromSchedule || !canEdit) {
    return (
      <span
        title={
          autoFromSchedule
            ? "Auto count from Press Loading Times"
            : undefined
        }
        className={`inline-block rounded px-1.5 py-0.5 font-extrabold tabular-nums ${
          autoFromSchedule
            ? "bg-emerald-600/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
            : "text-slate-800 dark:text-slate-200"
        }`}
      >
        {fmtNum(noOfTyres)}
      </span>
    );
  }

  return (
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
      className="w-14 rounded-md border border-indigo-400 dark:border-indigo-600 bg-white dark:bg-slate-950 px-1.5 py-1 text-right text-[11px] font-bold text-slate-900 dark:text-white focus:outline-none"
    />
  );
}

export default function LivePlanTab({
  canEdit = false,
  refreshKey,
}: LivePlanTabProps) {
  const [summary, setSummary] = useState<LivePlanSummary>({
    totalLines: 0,
    totalPresses: 0,
    totalSlots: 0,
    runningAssigned: 0,
    changingAssigned: 0,
    dayPlanTyres: 0,
    nightPlanTyres: 0,
    totalPlanTyres: 0,
    dayPlanWeight: 0,
    nightPlanWeight: 0,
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

  const mutationQueueRef = useRef<Promise<void>>(Promise.resolve());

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
          totalSlots: 0,
          runningAssigned: 0,
          changingAssigned: 0,
          dayPlanTyres: 0,
          nightPlanTyres: 0,
          totalPlanTyres: 0,
          dayPlanWeight: 0,
          nightPlanWeight: 0,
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
      if (item.pid2) {
        const up = item.pid2.toUpperCase();
        if (!byPid.has(up)) byPid.set(up, item);
      }
      if (item.tyreName) {
        const nameKey = item.tyreName.toUpperCase();
        if (!byName.has(nameKey)) byName.set(nameKey, item);
      }
    }
    return { catalogByPid: byPid, catalogByName: byName };
  }, [catalog]);

  const resolveSlotLocal = useCallback(
    (pidRaw: string): MouldSlotView => {
      const trimmed = (pidRaw || "").trim();
      if (!trimmed) return emptyMouldSlotView();
      const up = trimmed.toUpperCase();
      const match = catalogByPid.get(up);
      if (!match) {
        return {
          pid2: trimmed,
          tyreName: "Not found in sheet",
          totalProdBalance: null,
          thisMonthProdBalance: null,
          curingTimeMinutes: 0,
          curingTimeHours: 0,
          greenTyreWeight: 0,
        };
      }
      return {
        pid2: match.pid2,
        tyreName: match.tyreName,
        totalProdBalance: match.totalProdBalance,
        thisMonthProdBalance: match.thisMonthProdBalance,
        curingTimeMinutes: match.curingTimeMinutes,
        curingTimeHours: match.curingTimeHours,
        greenTyreWeight: match.greenTyreWeight,
      };
    },
    [catalogByPid]
  );

  const persistInBackground = useCallback(
    (payload: Record<string, unknown>) => {
      mutationQueueRef.current = mutationQueueRef.current.then(async () => {
        try {
          const res = await fetch("/api/live-plan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error || "Failed to save LIVE PLAN change");
          }
        } catch (err) {
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to save LIVE PLAN"
          );
          await loadPlan();
        }
      });
    },
    [loadPlan]
  );

  function applyOptimistic(
    updater: (prev: LivePlanLineView[]) => LivePlanLineView[]
  ) {
    setLines((prev) => {
      const { lines: nextLines, summary: nextSummary } = recomputeLines(
        updater(prev)
      );
      setSummary(nextSummary);
      return nextLines;
    });
  }

  function handleAddLine(name: string) {
    const lineId = makeClientId("line");
    applyOptimistic((prev) => [
      ...prev,
      {
        lineId,
        name,
        sortOrder: prev.length + 1,
        pressCount: 0,
        dayPlanTyres: 0,
        nightPlanTyres: 0,
        totalPlanTyres: 0,
        dayPlanWeight: 0,
        nightPlanWeight: 0,
        totalPlanWeight: 0,
        presses: [],
      },
    ]);
    persistInBackground({ action: "add_line", lineId, name });
  }

  function handleRenameLine(lineId: string, name: string) {
    applyOptimistic((prev) =>
      prev.map((l) => (l.lineId === lineId ? { ...l, name } : l))
    );
    persistInBackground({ action: "rename_line", lineId, name });
  }

  function handleDeleteLine(lineId: string) {
    applyOptimistic((prev) => prev.filter((l) => l.lineId !== lineId));
    persistInBackground({ action: "delete_line", lineId });
  }

  function handleAddPress(lineId: string, pressName: string) {
    const pressId = makeClientId("press");
    const defaultSlots: LivePlanSlotView[] = Array.from(
      { length: 4 },
      (_, idx) => ({
        slotId: `${pressId}-s${idx + 1}`,
        live: emptyMouldSlotView(),
        changing: emptyMouldSlotView(),
        curingTimeMinutes: 0,
        curingTimeHours: 0,
        greenTyreWeight: 0,
        dayNoOfTyres: 0,
        nightNoOfTyres: 0,
        noOfTyres: 5,
      })
    );
    applyOptimistic((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              presses: [
                ...l.presses,
                {
                  pressId,
                  pressName,
                  startTime: "",
                  maxCuringMinutes: 0,
                  loadingTimes: [],
                  dayPlanTyres: 0,
                  nightPlanTyres: 0,
                  totalPlanTyres: 0,
                  dayPlanWeight: 0,
                  nightPlanWeight: 0,
                  totalPlanWeight: 0,
                  slots: defaultSlots,
                },
              ],
            }
          : l
      )
    );
    persistInBackground({ action: "add_press", lineId, pressId, pressName });
  }

  function handleDeletePress(lineId: string, pressId: string) {
    applyOptimistic((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? { ...l, presses: l.presses.filter((p) => p.pressId !== pressId) }
          : l
      )
    );
    persistInBackground({ action: "delete_press", lineId, pressId });
  }

  function handleUpdatePress(
    lineId: string,
    pressId: string,
    fields: { pressName?: string; startTime?: string }
  ) {
    applyOptimistic((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              presses: l.presses.map((p) =>
                p.pressId === pressId ? { ...p, ...fields } : p
              ),
            }
          : l
      )
    );
    persistInBackground({
      action: "update_press",
      lineId,
      pressId,
      ...fields,
    });
  }

  function handleAddSlot(lineId: string, pressId: string) {
    const slotId = makeClientId("slot");
    applyOptimistic((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              presses: l.presses.map((p) =>
                p.pressId === pressId
                  ? {
                      ...p,
                      slots: [
                        ...p.slots,
                        {
                          slotId,
                          live: emptyMouldSlotView(),
                          changing: emptyMouldSlotView(),
                          curingTimeMinutes: 0,
                          curingTimeHours: 0,
                          greenTyreWeight: 0,
                          dayNoOfTyres: p.loadingTimes.filter(
                            (lt) => lt.shift === "DAY"
                          ).length,
                          nightNoOfTyres: p.loadingTimes.filter(
                            (lt) => lt.shift === "NIGHT"
                          ).length,
                          noOfTyres:
                            p.loadingTimes.length > 0
                              ? p.loadingTimes.length
                              : 5,
                        },
                      ],
                    }
                  : p
              ),
            }
          : l
      )
    );
    persistInBackground({ action: "add_slot", lineId, pressId, slotId });
  }

  function handleRemoveSlot(lineId: string, pressId: string, slotId: string) {
    applyOptimistic((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              presses: l.presses.map((p) =>
                p.pressId === pressId
                  ? {
                      ...p,
                      slots:
                        p.slots.length > 1
                          ? p.slots.filter((s) => s.slotId !== slotId)
                          : p.slots,
                    }
                  : p
              ),
            }
          : l
      )
    );
    persistInBackground({ action: "remove_slot", lineId, pressId, slotId });
  }

  function handleUpdateSlot(
    lineId: string,
    pressId: string,
    slotId: string,
    fields: { livePid2?: string; changingPid2?: string; noOfTyres?: number }
  ) {
    applyOptimistic((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              presses: l.presses.map((p) =>
                p.pressId === pressId
                  ? {
                      ...p,
                      slots: p.slots.map((s) => {
                        if (s.slotId !== slotId) return s;
                        const next = { ...s };
                        if (fields.livePid2 !== undefined) {
                          next.live = resolveSlotLocal(fields.livePid2);
                        }
                        if (fields.changingPid2 !== undefined) {
                          next.changing = resolveSlotLocal(fields.changingPid2);
                        }
                        if (fields.noOfTyres !== undefined) {
                          next.noOfTyres = fields.noOfTyres;
                        }
                        return next;
                      }),
                    }
                  : p
              ),
            }
          : l
      )
    );
    persistInBackground({
      action: "update_slot",
      lineId,
      pressId,
      slotId,
      ...fields,
    });
  }

  function handleSwapSlotToLive(
    lineId: string,
    pressId: string,
    slotId: string
  ) {
    applyOptimistic((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              presses: l.presses.map((p) =>
                p.pressId === pressId
                  ? {
                      ...p,
                      slots: p.slots.map((s) =>
                        s.slotId === slotId && s.changing.pid2
                          ? {
                              ...s,
                              live: s.changing,
                              changing: emptyMouldSlotView(),
                            }
                          : s
                      ),
                    }
                  : p
              ),
            }
          : l
      )
    );
    persistInBackground({
      action: "swap_slot_to_live",
      lineId,
      pressId,
      slotId,
    });
  }

  const filteredLines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lines
      .filter((l) => selectedLineId === "all" || l.lineId === selectedLineId)
      .map((l) => {
        if (!q) return l;
        if (l.name.toLowerCase().includes(q)) return l;
        const matchedPresses = l.presses.filter(
          (p) =>
            p.pressName.toLowerCase().includes(q) ||
            p.slots.some(
              (s) =>
                s.live.pid2.toLowerCase().includes(q) ||
                s.live.tyreName.toLowerCase().includes(q) ||
                s.changing.pid2.toLowerCase().includes(q) ||
                s.changing.tyreName.toLowerCase().includes(q)
            )
        );
        return { ...l, presses: matchedPresses };
      })
      .filter(
        (l) => !q || l.presses.length > 0 || l.name.toLowerCase().includes(q)
      );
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

      {/* Compact Top KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        <div className="print-reset rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Lines / Presses
            </p>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.totalLines}{" "}
              <span className="text-xs font-medium text-slate-400">
                / {summary.totalPresses}
              </span>
            </p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
            <Layers className="h-4 w-4" />
          </div>
        </div>

        <div className="print-reset rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              Live / Changing
            </p>
            <p className="text-lg font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
              {fmtNum(summary.runningAssigned)}{" "}
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                / {fmtNum(summary.changingAssigned)} chg
              </span>
            </p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        </div>

        <div className="print-reset rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              Total DAY (Qty / Wt)
            </p>
            <p className="text-base font-extrabold text-amber-900 dark:text-amber-100 tabular-nums">
              {fmtNum(summary.dayPlanTyres)}{" "}
              <span className="text-[11px] font-semibold">pcs</span>{" "}
              <span className="text-slate-400">&middot;</span>{" "}
              {fmtNum(summary.dayPlanWeight)}{" "}
              <span className="text-[11px] font-semibold">kg</span>
            </p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Sun className="h-4 w-4" />
          </div>
        </div>

        <div className="print-reset rounded-xl border border-violet-200/80 dark:border-violet-900/50 bg-violet-50/70 dark:bg-violet-950/30 px-3.5 py-2.5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-violet-800 dark:text-violet-300">
              Total NIGHT (Qty / Wt)
            </p>
            <p className="text-base font-extrabold text-violet-900 dark:text-violet-100 tabular-nums">
              {fmtNum(summary.nightPlanTyres)}{" "}
              <span className="text-[11px] font-semibold">pcs</span>{" "}
              <span className="text-slate-400">&middot;</span>{" "}
              {fmtNum(summary.nightPlanWeight)}{" "}
              <span className="text-[11px] font-semibold">kg</span>
            </p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <Moon className="h-4 w-4" />
          </div>
        </div>

        <div className="print-reset rounded-xl border border-cyan-200/80 dark:border-cyan-900/50 bg-cyan-50/70 dark:bg-cyan-950/30 px-3.5 py-2.5 shadow-sm flex items-center justify-between col-span-2 lg:col-span-1">
          <div>
            <p className="text-[11px] font-semibold text-cyan-800 dark:text-cyan-300">
              GRAND TOTAL (Qty / Wt)
            </p>
            <p className="text-base font-extrabold text-cyan-900 dark:text-cyan-100 tabular-nums">
              {fmtNum(summary.totalPlanTyres)}{" "}
              <span className="text-[11px] font-semibold">pcs</span>{" "}
              <span className="text-slate-400">&middot;</span>{" "}
              {fmtNum(summary.totalPlanWeight)}{" "}
              <span className="text-[11px] font-semibold">kg</span>
            </p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
            <Weight className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Compact Line-Wise Summary Table Strip */}
      {lines.length > 0 && (
        <div className="print-reset rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
              Line Summary:
            </span>
            {lines.map((l) => {
              const isSelected = selectedLineId === l.lineId;
              return (
                <button
                  key={`sum-${l.lineId}`}
                  type="button"
                  onClick={() =>
                    setSelectedLineId(isSelected ? "all" : l.lineId)
                  }
                  className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition-all cursor-pointer ${
                    isSelected
                      ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {l.name}:
                  </span>
                  <span className="text-amber-700 dark:text-amber-300 font-bold tabular-nums">
                    Day {fmtNum(l.dayPlanTyres)} / {fmtNum(l.dayPlanWeight)}kg
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span className="text-violet-700 dark:text-violet-300 font-semibold tabular-nums">
                    Night {fmtNum(l.nightPlanTyres)} / {fmtNum(l.nightPlanWeight)}kg
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span className="text-cyan-800 dark:text-cyan-300 font-extrabold tabular-nums">
                    Tot {fmtNum(l.totalPlanTyres)} / {fmtNum(l.totalPlanWeight)}kg
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter & Line Selector Bar */}
      <div className="no-print space-y-3 bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Press, PID, Tyre name, or Line..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit &&
              (addingLine ? (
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
                    onClick={() => {
                      if (!newLineName.trim()) return;
                      handleAddLine(newLineName.trim());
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
              ))}

            <button
              type="button"
              onClick={loadPlan}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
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

      {/* Press Line Tables */}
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
                      onClick={() => {
                        if (!renameLineVal.trim()) return;
                        handleRenameLine(line.lineId, renameLineVal.trim());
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

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-lg bg-amber-500/15 dark:bg-amber-500/20 px-2.5 py-1 font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                    Day: {fmtNum(line.dayPlanTyres)} pcs &middot;{" "}
                    {fmtNum(line.dayPlanWeight)} kg
                  </span>
                  <span className="rounded-lg bg-violet-500/15 dark:bg-violet-500/20 px-2.5 py-1 font-bold text-violet-800 dark:text-violet-300 tabular-nums">
                    Night: {fmtNum(line.nightPlanTyres)} pcs &middot;{" "}
                    {fmtNum(line.nightPlanWeight)} kg
                  </span>
                  <span className="rounded-lg bg-indigo-500/10 dark:bg-indigo-500/20 px-2.5 py-1 font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                    Total Plan: {fmtNum(line.totalPlanTyres)} pcs
                  </span>
                  <span className="rounded-lg bg-cyan-500/10 dark:bg-cyan-500/20 px-2.5 py-1 font-bold text-cyan-800 dark:text-cyan-300 tabular-nums">
                    Total Wt: {fmtNum(line.totalPlanWeight)} kg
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
                        onClick={() => {
                          if (!newPressName.trim()) return;
                          handleAddPress(line.lineId, newPressName.trim());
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
                        handleDeleteLine(line.lineId);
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

            {/* Wide Side-by-Side Table: LIVE RUNNING | MOULD CHANGING | SPECS & QTY | PRESS TOTALS & LOADING SCHEDULE */}
            <div className="overflow-x-auto">
              <table className="w-max min-w-full text-left text-[11px] border-collapse">
                <thead>
                  {/* Group Banner Row */}
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-[10px] font-extrabold uppercase tracking-wider">
                    <th className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-slate-700 dark:text-slate-200 border-r border-slate-200 dark:border-slate-700">
                      Press
                    </th>
                    <th
                      colSpan={4}
                      className="bg-emerald-100/90 dark:bg-emerald-950/80 px-3 py-1.5 text-center text-emerald-900 dark:text-emerald-200 border-r-2 border-emerald-300 dark:border-emerald-800"
                    >
                      LIVE RUNNING
                    </th>
                    <th
                      colSpan={4}
                      className="bg-amber-100/90 dark:bg-amber-950/80 px-3 py-1.5 text-center text-amber-900 dark:text-amber-200 border-r-2 border-amber-300 dark:border-amber-800"
                    >
                      MOULD CHANGING
                    </th>
                    <th
                      colSpan={canEdit ? 6 : 5}
                      className="bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-center text-slate-700 dark:text-slate-200 border-r-2 border-slate-300 dark:border-slate-700"
                    >
                      Mould Specs &amp; Qty
                    </th>
                    <th
                      colSpan={8}
                      className="bg-indigo-100/90 dark:bg-indigo-950/80 px-3 py-1.5 text-center text-indigo-900 dark:text-indigo-200"
                    >
                      Press Plan &amp; Day / Night Loading Schedule
                    </th>
                  </tr>

                  {/* Column Header Row */}
                  <tr className="bg-slate-50 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 uppercase text-[10px] tracking-wider border-b-2 border-slate-300 dark:border-slate-700">
                    <th className="sticky left-0 z-20 min-w-[140px] bg-slate-50 dark:bg-slate-800 px-3 py-2 font-bold border-r border-slate-200 dark:border-slate-700">
                      Press Name
                    </th>

                    {/* LIVE RUNNING columns */}
                    <th className="px-2 py-2 font-bold whitespace-nowrap bg-emerald-50/70 dark:bg-emerald-950/40">
                      PID
                    </th>
                    <th className="px-2 py-2 font-bold whitespace-nowrap bg-emerald-50/70 dark:bg-emerald-950/40">
                      Tyre Name
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-emerald-50/70 dark:bg-emerald-950/40">
                      Total Prod. Bal
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-emerald-50/70 dark:bg-emerald-950/40 border-r-2 border-emerald-200 dark:border-emerald-800/80">
                      This Month Bal
                    </th>

                    {/* MOULD CHANGING columns */}
                    <th className="px-2 py-2 font-bold whitespace-nowrap bg-amber-50/70 dark:bg-amber-950/40">
                      PID
                    </th>
                    <th className="px-2 py-2 font-bold whitespace-nowrap bg-amber-50/70 dark:bg-amber-950/40">
                      Mould Change Tyre
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-amber-50/70 dark:bg-amber-950/40">
                      Total Prod. Bal
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-amber-50/70 dark:bg-amber-950/40 border-r-2 border-amber-200 dark:border-amber-800/80">
                      This Month Bal
                    </th>

                    {/* Specs & Qty (from LIVE RUNNING) */}
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap">
                      C. Time
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap">
                      Green Wt (kg)
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
                      Day No
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-violet-50/70 dark:bg-violet-950/40 text-violet-900 dark:text-violet-200">
                      Night No
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap">
                      No of Tyre
                    </th>
                    {canEdit && (
                      <th className="no-print px-1.5 py-2 font-bold text-center whitespace-nowrap border-r-2 border-slate-200 dark:border-slate-700">
                        Row
                      </th>
                    )}

                    {/* Press Totals & Schedule */}
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
                      Day Plan Tyres
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-violet-50/70 dark:bg-violet-950/40 text-violet-900 dark:text-violet-200">
                      Night Plan Tyres
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200">
                      Total Plan Tyres
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
                      Day Plan Wt
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-violet-50/70 dark:bg-violet-950/40 text-violet-900 dark:text-violet-200">
                      Night Plan Wt
                    </th>
                    <th className="px-2 py-2 font-bold text-right whitespace-nowrap bg-cyan-50/70 dark:bg-cyan-950/40 text-cyan-900 dark:text-cyan-200">
                      Total Plan Wt
                    </th>
                    <th className="px-2.5 py-2 font-bold whitespace-nowrap">
                      Start Time
                    </th>
                    <th className="px-2.5 py-2 font-bold whitespace-nowrap min-w-[330px]">
                      Loading Times (DAY 07AM-07PM / NIGHT 07PM-07AM)
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {line.presses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit ? 23 : 22}
                        className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                      >
                        No presses in this line yet. Click &ldquo;Add Press&rdquo; above.
                      </td>
                    </tr>
                  ) : (
                    line.presses.map((press) => {
                      const editKey = `${line.lineId}::${press.pressId}`;
                      const isRenamingPress = editingPressKey === editKey;
                      const spanCount = Math.max(press.slots.length, 1);
                      const hasAutoSchedule = press.loadingTimes.length > 0;
                      const isCustomStart =
                        press.startTime &&
                        !START_TIME_OPTIONS.some(
                          (o) => o.value === press.startTime
                        );

                      return (
                        <React.Fragment key={press.pressId}>
                          {press.slots.map((slot, sIdx) => {
                            const isFirst = sIdx === 0;
                            const cTimeHMM = formatDurationHMM(
                              slot.curingTimeMinutes
                            );
                            return (
                              <tr
                                key={slot.slotId}
                                className={`${
                                  isFirst
                                    ? "border-t-2 border-slate-300 dark:border-slate-700"
                                    : "border-t border-slate-100 dark:border-slate-800/70"
                                } hover:bg-slate-50/70 dark:hover:bg-slate-800/30`}
                              >
                                {/* Merged Sticky Press Cell */}
                                {isFirst && (
                                  <td
                                    rowSpan={spanCount}
                                    className="sticky left-0 z-10 min-w-[140px] bg-white dark:bg-slate-900 px-2.5 py-2 align-top font-extrabold text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-800"
                                  >
                                    {isRenamingPress ? (
                                      <div className="flex items-center gap-1">
                                        <input
                                          type="text"
                                          value={editPressNameVal}
                                          onChange={(e) =>
                                            setEditPressNameVal(e.target.value)
                                          }
                                          className="w-20 rounded border border-indigo-400 bg-white dark:bg-slate-950 px-1.5 py-0.5 text-xs font-bold text-slate-900 dark:text-white"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (!editPressNameVal.trim()) return;
                                            handleUpdatePress(
                                              line.lineId,
                                              press.pressId,
                                              {
                                                pressName:
                                                  editPressNameVal.trim(),
                                              }
                                            );
                                            setEditingPressKey(null);
                                          }}
                                          className="rounded bg-emerald-600 p-1 text-white cursor-pointer"
                                        >
                                          <Save className="h-3 w-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditingPressKey(null)
                                          }
                                          className="rounded border border-slate-300 dark:border-slate-700 p-1 text-slate-500 cursor-pointer"
                                        >
                                          <X className="h-3 w-3" />
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-1">
                                          <span className="text-xs whitespace-nowrap">
                                            {press.pressName}
                                          </span>
                                          {canEdit && (
                                            <div className="no-print inline-flex items-center">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setEditingPressKey(editKey);
                                                  setEditPressNameVal(
                                                    press.pressName
                                                  );
                                                }}
                                                title="Rename Press"
                                                className="rounded p-0.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-indigo-500 cursor-pointer"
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
                                                    handleDeletePress(
                                                      line.lineId,
                                                      press.pressId
                                                    );
                                                  }
                                                }}
                                                title="Delete Press"
                                                className="rounded p-0.5 text-slate-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 hover:text-rose-500 cursor-pointer"
                                              >
                                                <Trash2 className="h-3 w-3" />
                                              </button>
                                            </div>
                                          )}
                                        </div>

                                        <div className="flex items-center justify-between gap-1">
                                          <span className="text-[10px] font-medium text-slate-400">
                                            {press.slots.length}{" "}
                                            {press.slots.length === 1
                                              ? "mould"
                                              : "moulds"}
                                          </span>
                                          {canEdit && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleAddSlot(
                                                  line.lineId,
                                                  press.pressId
                                                )
                                              }
                                              title="Add another LIVE RUNNING / MOULD CHANGING row"
                                              className="no-print inline-flex items-center gap-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
                                            >
                                              <Plus className="h-2.5 w-2.5" />
                                              Mould
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                )}

                                {/* LIVE RUNNING PID2 + Tyre Name */}
                                <SlotLookupCells
                                  slot={slot.live}
                                  canEdit={canEdit}
                                  catalogByPid={catalogByPid}
                                  catalogByName={catalogByName}
                                  onSavePid={(pid2) =>
                                    handleUpdateSlot(
                                      line.lineId,
                                      press.pressId,
                                      slot.slotId,
                                      { livePid2: pid2 }
                                    )
                                  }
                                />

                                {/* LIVE RUNNING Total Prod. Bal & This Month Prod. Bal */}
                                <td className="px-2 py-1.5 text-right whitespace-nowrap">
                                  {renderProdBalance(
                                    slot.live.totalProdBalance
                                  )}
                                </td>
                                <td className="px-2 py-1.5 text-right whitespace-nowrap border-r-2 border-emerald-200/70 dark:border-emerald-900/60">
                                  {renderProdBalance(
                                    slot.live.thisMonthProdBalance
                                  )}
                                </td>

                                {/* MOULD CHANGING (right in front of LIVE RUNNING on the same row) */}
                                <SlotLookupCells
                                  slot={slot.changing}
                                  canEdit={canEdit}
                                  catalogByPid={catalogByPid}
                                  catalogByName={catalogByName}
                                  onSavePid={(pid2) =>
                                    handleUpdateSlot(
                                      line.lineId,
                                      press.pressId,
                                      slot.slotId,
                                      { changingPid2: pid2 }
                                    )
                                  }
                                  extraPidAction={
                                    slot.changing.pid2 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSwapSlotToLive(
                                            line.lineId,
                                            press.pressId,
                                            slot.slotId
                                          )
                                        }
                                        title="Move MOULD CHANGING to LIVE RUNNING"
                                        className="no-print rounded p-0.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 cursor-pointer"
                                      >
                                        <ArrowLeft className="h-3.5 w-3.5" />
                                      </button>
                                    ) : undefined
                                  }
                                />

                                {/* MOULD CHANGING Total Prod. Bal & This Month Prod. Bal */}
                                <td className="px-2 py-1.5 text-right whitespace-nowrap">
                                  {renderProdBalance(
                                    slot.changing.totalProdBalance
                                  )}
                                </td>
                                <td className="px-2 py-1.5 text-right whitespace-nowrap border-r-2 border-amber-200/70 dark:border-amber-900/60">
                                  {renderProdBalance(
                                    slot.changing.thisMonthProdBalance
                                  )}
                                </td>

                                {/* C. TIME (H:MM format matching Excel) */}
                                <td className="px-2 py-1.5 text-right tabular-nums bg-amber-50/40 dark:bg-amber-950/15 whitespace-nowrap">
                                  {cTimeHMM ? (
                                    <span className="font-extrabold text-amber-800 dark:text-amber-200">
                                      {cTimeHMM}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">-</span>
                                  )}
                                </td>

                                {/* Green Tyre Wt (kg) from LIVE RUNNING */}
                                <td className="px-2 py-1.5 text-right tabular-nums font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                  {slot.greenTyreWeight > 0 ? (
                                    fmtNum(slot.greenTyreWeight, 3)
                                  ) : (
                                    <span className="text-slate-400">-</span>
                                  )}
                                </td>

                                {/* Day No of Tyre (from DAY loadings) */}
                                <td className="px-2 py-1.5 text-right tabular-nums bg-amber-50/40 dark:bg-amber-950/15">
                                  {hasAutoSchedule && slot.live.pid2 ? (
                                    <span className="font-bold text-amber-800 dark:text-amber-200">
                                      {fmtNum(slot.dayNoOfTyres)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">-</span>
                                  )}
                                </td>

                                {/* Night No of Tyre (from NIGHT loadings) */}
                                <td className="px-2 py-1.5 text-right tabular-nums bg-violet-50/40 dark:bg-violet-950/15">
                                  {hasAutoSchedule && slot.live.pid2 ? (
                                    <span className="font-bold text-violet-800 dark:text-violet-200">
                                      {fmtNum(slot.nightNoOfTyres)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">-</span>
                                  )}
                                </td>

                                {/* No of Tyre (auto = loadingTimes.length when scheduled, else editable default 5) */}
                                <td className="px-2 py-1.5 text-right tabular-nums">
                                  <SlotQtyInput
                                    noOfTyres={slot.noOfTyres}
                                    autoFromSchedule={
                                      hasAutoSchedule && Boolean(slot.live.pid2)
                                    }
                                    canEdit={canEdit}
                                    onSaveQty={(qty) =>
                                      handleUpdateSlot(
                                        line.lineId,
                                        press.pressId,
                                        slot.slotId,
                                        { noOfTyres: qty }
                                      )
                                    }
                                  />
                                </td>

                                {/* Remove slot row button */}
                                {canEdit && (
                                  <td className="no-print px-1.5 py-1.5 text-center border-r-2 border-slate-200 dark:border-slate-700">
                                    {press.slots.length > 1 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRemoveSlot(
                                            line.lineId,
                                            press.pressId,
                                            slot.slotId
                                          )
                                        }
                                        title="Remove this mould row"
                                        className="rounded p-1 text-slate-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 hover:text-rose-500 cursor-pointer"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </button>
                                    ) : (
                                      <span className="text-[10px] text-slate-300 dark:text-slate-700">
                                        1
                                      </span>
                                    )}
                                  </td>
                                )}

                                {/* Press Totals, Start Time, & DAY/NIGHT Loading Times (Merged across slots) */}
                                {isFirst && (
                                  <>
                                    <td
                                      rowSpan={spanCount}
                                      className="px-2.5 py-2 align-middle text-right tabular-nums bg-amber-50/50 dark:bg-amber-950/20"
                                    >
                                      <span className="inline-block rounded-md bg-amber-500/20 dark:bg-amber-500/25 px-2 py-0.5 font-extrabold text-amber-800 dark:text-amber-200">
                                        {fmtNum(press.dayPlanTyres)}
                                      </span>
                                    </td>

                                    <td
                                      rowSpan={spanCount}
                                      className="px-2.5 py-2 align-middle text-right tabular-nums bg-violet-50/50 dark:bg-violet-950/20"
                                    >
                                      <span className="inline-block rounded-md bg-violet-500/20 dark:bg-violet-500/25 px-2 py-0.5 font-extrabold text-violet-800 dark:text-violet-200">
                                        {fmtNum(press.nightPlanTyres)}
                                      </span>
                                    </td>

                                    <td
                                      rowSpan={spanCount}
                                      className="px-2.5 py-2 align-middle text-right tabular-nums bg-indigo-50/50 dark:bg-indigo-950/20"
                                    >
                                      <span className="inline-block rounded-md bg-indigo-600/15 dark:bg-indigo-500/20 px-2 py-0.5 font-extrabold text-indigo-700 dark:text-indigo-300">
                                        {fmtNum(press.totalPlanTyres)}
                                      </span>
                                    </td>

                                    <td
                                      rowSpan={spanCount}
                                      className="px-2.5 py-2 align-middle text-right tabular-nums bg-amber-50/50 dark:bg-amber-950/20 whitespace-nowrap"
                                    >
                                      <span className="inline-block rounded-md bg-amber-500/20 dark:bg-amber-500/25 px-2 py-0.5 font-extrabold text-amber-800 dark:text-amber-200">
                                        {fmtNum(press.dayPlanWeight)} kg
                                      </span>
                                    </td>

                                    <td
                                      rowSpan={spanCount}
                                      className="px-2.5 py-2 align-middle text-right tabular-nums bg-violet-50/50 dark:bg-violet-950/20 whitespace-nowrap"
                                    >
                                      <span className="inline-block rounded-md bg-violet-500/20 dark:bg-violet-500/25 px-2 py-0.5 font-extrabold text-violet-800 dark:text-violet-200">
                                        {fmtNum(press.nightPlanWeight)} kg
                                      </span>
                                    </td>

                                    <td
                                      rowSpan={spanCount}
                                      className="px-2.5 py-2 align-middle text-right tabular-nums bg-cyan-50/50 dark:bg-cyan-950/20 whitespace-nowrap"
                                    >
                                      <span className="inline-block rounded-md bg-cyan-600/15 dark:bg-cyan-500/20 px-2 py-0.5 font-extrabold text-cyan-800 dark:text-cyan-300">
                                        {fmtNum(press.totalPlanWeight)} kg
                                      </span>
                                    </td>

                                    <td
                                      rowSpan={spanCount}
                                      className="px-2.5 py-2 align-middle whitespace-nowrap border-l border-slate-200 dark:border-slate-800"
                                    >
                                      {canEdit ? (
                                        <select
                                          value={press.startTime}
                                          onChange={(e) =>
                                            handleUpdatePress(
                                              line.lineId,
                                              press.pressId,
                                              { startTime: e.target.value }
                                            )
                                          }
                                          className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px] font-semibold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                                        >
                                          <option value="">-- Select --</option>
                                          {isCustomStart && (
                                            <option value={press.startTime}>
                                              {press.startTime}
                                            </option>
                                          )}
                                          {START_TIME_OPTIONS.map((opt) => (
                                            <option
                                              key={opt.value}
                                              value={opt.value}
                                            >
                                              {opt.label}
                                            </option>
                                          ))}
                                        </select>
                                      ) : (
                                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                          {START_TIME_OPTIONS.find(
                                            (o) => o.value === press.startTime
                                          )?.label ||
                                            press.startTime ||
                                            "-"}
                                        </span>
                                      )}
                                    </td>

                                    {/* Auto DAY & NIGHT Loading Schedule Cell */}
                                    <td
                                      rowSpan={spanCount}
                                      className="px-2.5 py-2 align-middle border-l border-slate-200 dark:border-slate-800 min-w-[330px] max-w-[420px]"
                                    >
                                      {hasAutoSchedule ? (
                                        (() => {
                                          const dayTimes =
                                            press.loadingTimes.filter(
                                              (lt) => lt.shift === "DAY"
                                            );
                                          const nightTimes =
                                            press.loadingTimes.filter(
                                              (lt) => lt.shift === "NIGHT"
                                            );
                                          return (
                                            <div className="space-y-1.5">
                                              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                                <span className="inline-flex items-center rounded bg-emerald-600/15 dark:bg-emerald-500/20 px-1.5 py-0.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                                                  {press.loadingTimes.length}{" "}
                                                  Loadings
                                                </span>
                                                <span className="text-slate-500 dark:text-slate-400 font-medium">
                                                  Max C.T:{" "}
                                                  {formatDurationHMM(
                                                    press.maxCuringMinutes
                                                  )}
                                                  {press.finalMaxCuringMinutes &&
                                                    press.finalMaxCuringMinutes >
                                                      press.maxCuringMinutes && (
                                                      <>
                                                        {" "}
                                                        &rarr;{" "}
                                                        <strong className="text-rose-600 dark:text-rose-400">
                                                          {formatDurationHMM(
                                                            press.finalMaxCuringMinutes
                                                          )}
                                                        </strong>
                                                      </>
                                                    )}{" "}
                                                  + {HANDLING_TIME_MINUTES}m
                                                </span>
                                                {press.transitionLoadingNumber && (
                                                  <span className="inline-flex items-center rounded bg-rose-500/15 dark:bg-rose-500/20 px-1.5 py-0.5 font-bold text-rose-700 dark:text-rose-300">
                                                    Mould Change @ #
                                                    {press.transitionLoadingNumber}
                                                  </span>
                                                )}
                                              </div>

                                              {/* DAY (07:00 AM - 07:00 PM) */}
                                              <div className="rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-1.5">
                                                <div className="flex items-center gap-1 text-[10px] font-extrabold text-amber-800 dark:text-amber-300 mb-1">
                                                  <Sun className="h-3 w-3 shrink-0" />
                                                  <span>
                                                    DAY (07:00 AM - 07:00 PM)
                                                    &middot; {dayTimes.length}
                                                  </span>
                                                </div>
                                                <div className="flex flex-wrap gap-1">
                                                  {dayTimes.length === 0 ? (
                                                    <span className="text-[10px] text-slate-400">
                                                      -
                                                    </span>
                                                  ) : (
                                                    dayTimes.map((lt, idx) => (
                                                      <span
                                                        key={`${press.pressId}-d-${idx}`}
                                                        title={
                                                          lt.mouldChanged
                                                            ? `After mould change (C.T ${formatDurationHMM(
                                                                lt.curingMinutes || 0
                                                              )})`
                                                            : undefined
                                                        }
                                                        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums border ${
                                                          lt.mouldChanged
                                                            ? "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200"
                                                            : "bg-white dark:bg-slate-900 border-amber-300/70 dark:border-amber-700/60 text-amber-900 dark:text-amber-200"
                                                        }`}
                                                      >
                                                        {lt.timeLabel}
                                                      </span>
                                                    ))
                                                  )}
                                                </div>
                                              </div>

                                              {/* NIGHT (07:00 PM - 07:00 AM) */}
                                              <div className="rounded-lg border border-violet-200/80 dark:border-violet-900/50 bg-violet-50/50 dark:bg-violet-950/20 p-1.5">
                                                <div className="flex items-center gap-1 text-[10px] font-extrabold text-violet-800 dark:text-violet-300 mb-1">
                                                  <Moon className="h-3 w-3 shrink-0" />
                                                  <span>
                                                    NIGHT (07:00 PM - 07:00 AM)
                                                    &middot; {nightTimes.length}
                                                  </span>
                                                </div>
                                                <div className="flex flex-wrap gap-1">
                                                  {nightTimes.length === 0 ? (
                                                    <span className="text-[10px] text-slate-400">
                                                      -
                                                    </span>
                                                  ) : (
                                                    nightTimes.map(
                                                      (lt, idx) => (
                                                        <span
                                                          key={`${press.pressId}-n-${idx}`}
                                                          title={
                                                            lt.mouldChanged
                                                              ? `After mould change (C.T ${formatDurationHMM(
                                                                  lt.curingMinutes || 0
                                                                )})`
                                                              : undefined
                                                          }
                                                          className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums border ${
                                                            lt.mouldChanged
                                                              ? "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200"
                                                              : "bg-white dark:bg-slate-900 border-violet-300/70 dark:border-violet-700/60 text-violet-900 dark:text-violet-200"
                                                          }`}
                                                        >
                                                          {lt.timeLabel}
                                                        </span>
                                                      )
                                                    )
                                                  )}
                                                </div>
                                              </div>
                                            </div>
                                          );
                                        })()
                                      ) : (
                                        <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                          {press.startTime
                                            ? "Assign LIVE RUNNING mould to calculate"
                                            : "Select Start Time (07:00 AM - 12:00 PM)"}
                                        </span>
                                      )}
                                    </td>
                                  </>
                                )}
                              </tr>
                            );
                          })}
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
