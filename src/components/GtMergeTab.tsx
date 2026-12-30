"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Database,
  Wifi,
  WifiOff,
  RefreshCw,
  Download,
  GitMerge,
  Calendar,
  Search,
  Trash2,
  CheckCircle2,
  Clock,
  Layers,
  Lock,
  Settings2,
} from "lucide-react";

interface GtStats {
  totalMerged: number;
  alreadyInFgs: number;
  pendingTotal: number;
  allocatedToOrders: number;
  waitingForOrder: number;
}

interface LastMergeMeta {
  lastMergedAt: string;
  lastMergedBy: string;
  lastScope: string;
  lastFetchedCount: number;
  lastInsertedCount: number;
  lastDuplicateSkipped: number;
}

interface GtRecordRow {
  barcode: string;
  pid2: string;
  tyreName: string;
  createDate: string;
  mergedAt: string;
  mergedBy: string;
  mergeScope: string;
  status: "allocated" | "waiting" | "completed_in_fgs";
  matchedOrderCol: string | null;
  matchedOrderNo: string;
  matchedOrderName: string;
}

interface BridgeStatus {
  checked: boolean;
  checking: boolean;
  bridgeReachable: boolean;
  pingOk: boolean;
  sqlOk: boolean;
  online: boolean;
  error: string;
  pingOutput: string;
  checkedAt: string | null;
}

interface GtMergeTabProps {
  readOnly?: boolean;
  onGtMerged?: () => void;
}

const DEFAULT_BRIDGE_URL = "http://localhost/gt_bridge.php";
const BRIDGE_STORAGE_KEY = "fgs-gt-bridge-url";

function todaySriLanka(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}

function monthSriLanka(): string {
  return todaySriLanka().slice(0, 7);
}

function formatDateTime(iso: string): string {
  if (!iso) return "-";
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString("en-GB", {
      timeZone: "Asia/Colombo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export default function GtMergeTab({
  readOnly = false,
  onGtMerged,
}: GtMergeTabProps) {
  const [bridgeUrl, setBridgeUrl] = useState(DEFAULT_BRIDGE_URL);
  const [editingBridgeUrl, setEditingBridgeUrl] = useState(false);

  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>({
    checked: false,
    checking: false,
    bridgeReachable: false,
    pingOk: false,
    sqlOk: false,
    online: false,
    error: "",
    pingOutput: "",
    checkedAt: null,
  });

  // Merge filter controls
  const [mode, setMode] = useState<"date" | "range" | "month">("date");
  const [singleDate, setSingleDate] = useState(todaySriLanka);
  const [fromDate, setFromDate] = useState(todaySriLanka);
  const [toDate, setToDate] = useState(todaySriLanka);
  const [selectedMonth, setSelectedMonth] = useState(monthSriLanka);

  const [merging, setMerging] = useState(false);
  const [mergeBanner, setMergeBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Stored GT data state
  const [stats, setStats] = useState<GtStats>({
    totalMerged: 0,
    alreadyInFgs: 0,
    pendingTotal: 0,
    allocatedToOrders: 0,
    waitingForOrder: 0,
  });
  const [lastMerge, setLastMerge] = useState<LastMergeMeta | null>(null);
  const [records, setRecords] = useState<GtRecordRow[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [loadingData, setLoadingData] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "allocated" | "waiting" | "completed_in_fgs"
  >("all");

  useEffect(() => {
    const saved = localStorage.getItem(BRIDGE_STORAGE_KEY);
    if (saved && saved.trim()) {
      setBridgeUrl(saved.trim());
    }
  }, []);

  const checkBridgeStatus = useCallback(async (urlToCheck: string) => {
    setBridgeStatus((prev) => ({ ...prev, checking: true }));
    try {
      const cleanBase = urlToCheck.trim().replace(/\?.*$/, "");
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const res = await fetch(`${cleanBase}?action=status`, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const data = await res.json();
      setBridgeStatus({
        checked: true,
        checking: false,
        bridgeReachable: true,
        pingOk: Boolean(data.pingOk),
        sqlOk: Boolean(data.sqlOk),
        online: Boolean(data.pingOk && data.sqlOk),
        error: data.error || "",
        pingOutput: data.pingOutput || "",
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      setBridgeStatus({
        checked: true,
        checking: false,
        bridgeReachable: false,
        pingOk: false,
        sqlOk: false,
        online: false,
        error:
          err instanceof Error && err.name === "AbortError"
            ? "Connection timed out checking local XAMPP bridge."
            : `Local XAMPP bridge not reachable at ${urlToCheck}. Start Apache in XAMPP & place gt_bridge.php in C:\\xampp\\htdocs\\.`,
        pingOutput: "",
        checkedAt: new Date().toISOString(),
      });
    }
  }, []);

  useEffect(() => {
    checkBridgeStatus(bridgeUrl);
    const interval = setInterval(() => {
      checkBridgeStatus(bridgeUrl);
    }, 15000);
    return () => clearInterval(interval);
  }, [bridgeUrl, checkBridgeStatus]);

  const loadGtData = useCallback(
    async (
      q: string,
      st: "all" | "allocated" | "waiting" | "completed_in_fgs"
    ) => {
      setLoadingData(true);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (st !== "all") params.set("status", st);
        const res = await fetch(`/api/gt-merge?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load GT merge data.");
        }
        setStats(
          data.stats || {
            totalMerged: 0,
            alreadyInFgs: 0,
            pendingTotal: 0,
            allocatedToOrders: 0,
            waitingForOrder: 0,
          }
        );
        setLastMerge(data.lastMerge || null);
        setRecords(data.records || []);
        setTotalFiltered(data.totalFiltered || 0);
      } catch (err) {
        setMergeBanner({
          type: "error",
          message:
            err instanceof Error
              ? err.message
              : "Failed to load GT merge data.",
        });
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadGtData(searchQuery, statusFilter);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery, statusFilter, loadGtData]);

  async function handleStockMerge() {
    if (readOnly || !bridgeStatus.online || merging) return;
    setMerging(true);
    setMergeBanner(null);

    try {
      // 1. Re-verify ping/SQL online before fetching
      const cleanBase = bridgeUrl.trim().replace(/\?.*$/, "");
      const params = new URLSearchParams({ action: "fetch", mode });
      let scopeLabel = "";

      if (mode === "date") {
        params.set("date", singleDate);
        scopeLabel = `Date: ${singleDate}`;
      } else if (mode === "range") {
        params.set("from", fromDate);
        params.set("to", toDate);
        scopeLabel = `Range: ${fromDate} to ${toDate}`;
      } else {
        params.set("month", selectedMonth);
        scopeLabel = `Month: ${selectedMonth}`;
      }

      const sqlRes = await fetch(`${cleanBase}?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const sqlData = await sqlRes.json();
      if (!sqlRes.ok || !sqlData.ok) {
        await checkBridgeStatus(bridgeUrl);
        throw new Error(
          sqlData.error || "Failed to fetch records from 192.168.5.253 GTDBSLTL."
        );
      }

      const fetchedRows = Array.isArray(sqlData.rows) ? sqlData.rows : [];
      if (fetchedRows.length === 0) {
        setMergeBanner({
          type: "success",
          message: `No barcodes found in tbqualitycontrol for ${scopeLabel}.`,
        });
        return;
      }

      // 2. Send fetched rows to Next.js API -> MongoDB & FIFO Allocation
      const mergeRes = await fetch("/api/gt-merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: fetchedRows,
          mode,
          scopeLabel,
        }),
      });
      const mergeData = await mergeRes.json();
      if (!mergeRes.ok) {
        throw new Error(mergeData.error || "Failed to merge GT records.");
      }

      setMergeBanner({
        type: "success",
        message: `Stock Merge complete (${scopeLabel}): Fetched ${mergeData.fetchedCount.toLocaleString()} rows · Added ${mergeData.insertedCount.toLocaleString()} new · Skipped ${mergeData.duplicateSkipped.toLocaleString()} existing · Pending Inspection: ${mergeData.stats?.pendingTotal?.toLocaleString() ?? 0} (${mergeData.stats?.allocatedToOrders?.toLocaleString() ?? 0} allocated to open orders).`,
      });

      await loadGtData(searchQuery, statusFilter);
      onGtMerged?.();
    } catch (err) {
      setMergeBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Stock Merge failed.",
      });
    } finally {
      setMerging(false);
    }
  }

  async function handleDeleteSingle(barcode: string) {
    if (readOnly) return;
    if (!confirm(`Remove ${barcode} from GT Stock Merge records?`)) return;
    try {
      const res = await fetch(
        `/api/gt-merge?barcode=${encodeURIComponent(barcode)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      await loadGtData(searchQuery, statusFilter);
      onGtMerged?.();
    } catch (err) {
      setMergeBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Delete failed",
      });
    }
  }

  async function handleClearAll() {
    if (readOnly || stats.totalMerged === 0) return;
    if (
      !confirm(
        `Clear ALL ${stats.totalMerged.toLocaleString()} merged GT records? Order Names Inspection Pending counts will reset to 0.`
      )
    ) {
      return;
    }
    try {
      const res = await fetch("/api/gt-merge?all=true", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Clear failed");
      setMergeBanner({
        type: "success",
        message: "Cleared all GT Stock Merge records.",
      });
      await loadGtData(searchQuery, statusFilter);
      onGtMerged?.();
    } catch (err) {
      setMergeBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Clear failed",
      });
    }
  }

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Merged (GT)
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {stats.totalMerged.toLocaleString()}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            <Database className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-violet-200/80 dark:border-violet-900/50 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-violet-600 dark:text-violet-400">
              Inspection Pending
            </p>
            <p className="mt-1 text-2xl font-bold text-violet-700 dark:text-violet-300 tabular-nums">
              {stats.pendingTotal.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Already in FGS: {stats.alreadyInFgs.toLocaleString()}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Allocated to Orders
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {stats.allocatedToOrders.toLocaleString()}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
              Waiting for Open Order
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              {stats.waitingForOrder.toLocaleString()}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <Layers className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Read-only banner */}
      {readOnly && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
          <Lock className="h-4 w-4 shrink-0" />
          Read-only View: Running Stock Merge is restricted to FGS staff and
          Admin.
        </div>
      )}

      {/* Server Connectivity + Merge Control Card */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-5">
        {/* Top Row: Server Status & XAMPP Bridge Setup */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                bridgeStatus.online
                  ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400"
                  : "bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400"
              }`}
            >
              {bridgeStatus.online ? (
                <Wifi className="h-6 w-6" />
              ) : (
                <WifiOff className="h-6 w-6" />
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  GT Server Status (192.168.5.253 · GTDBSLTL)
                </h2>
                {bridgeStatus.checking && !bridgeStatus.checked ? (
                  <span className="rounded-full bg-slate-200 dark:bg-slate-800 px-3 py-0.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                    Checking...
                  </span>
                ) : bridgeStatus.online ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-extrabold text-white shadow-sm">
                    <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                    ONLINE
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-0.5 text-xs font-extrabold text-white shadow-sm">
                    <span className="h-2 w-2 rounded-full bg-white/80" />
                    OFFLINE
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {bridgeStatus.online
                  ? "Ping reply OK from 192.168.5.253 & GTDBSLTL SQL connected — Ready for Stock Merge."
                  : bridgeStatus.error ||
                    "Ping 192.168.5.253 offline or XAMPP bridge not started."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => checkBridgeStatus(bridgeUrl)}
              disabled={bridgeStatus.checking}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  bridgeStatus.checking ? "animate-spin" : ""
                }`}
              />
              Check Ping
            </button>

            <a
              href="/gt_bridge.php"
              download="gt_bridge.php"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
            >
              <Download className="h-3.5 w-3.5" />
              Download gt_bridge.php
            </a>

            <button
              type="button"
              onClick={() => setEditingBridgeUrl((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" />
              XAMPP URL
            </button>
          </div>
        </div>

        {/* Optional Bridge URL editor */}
        {editingBridgeUrl && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-600 dark:text-slate-300">
              Local XAMPP Bridge URL:
            </span>
            <input
              type="text"
              value={bridgeUrl}
              onChange={(e) => setBridgeUrl(e.target.value)}
              placeholder="http://localhost/gt_bridge.php"
              className="flex-1 min-w-[240px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => {
                const clean = bridgeUrl.trim() || DEFAULT_BRIDGE_URL;
                setBridgeUrl(clean);
                localStorage.setItem(BRIDGE_STORAGE_KEY, clean);
                setEditingBridgeUrl(false);
                checkBridgeStatus(clean);
              }}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white cursor-pointer"
            >
              Save & Test
            </button>
          </div>
        )}

        {/* Filter Mode + Stock Merge Button */}
        {!readOnly && (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-violet-500" />
                  Select Period:
                </span>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setMode("date")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      mode === "date"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Single Date
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("range")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      mode === "range"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Date Range
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("month")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      mode === "month"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Month
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {mode === "date" && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Create Date
                    </label>
                    <input
                      type="date"
                      value={singleDate}
                      onChange={(e) => setSingleDate(e.target.value)}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                {mode === "range" && (
                  <>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                        From Date
                      </label>
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                        To Date
                      </label>
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                  </>
                )}

                {mode === "month" && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Select Month
                    </label>
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!bridgeStatus.online || merging}
                onClick={handleStockMerge}
                className={`inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold shadow-sm transition-all ${
                  bridgeStatus.online
                    ? "bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white cursor-pointer"
                    : "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed"
                }`}
              >
                <GitMerge
                  className={`h-4 w-4 ${merging ? "animate-spin" : ""}`}
                />
                {merging ? "Merging from GT..." : "Stock Merge"}
              </button>
            </div>
          </div>
        )}

        {/* Last Merge Status & Feedback */}
        {lastMerge && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>
              Last Merge: <strong>{lastMerge.lastScope}</strong> by{" "}
              <strong>{lastMerge.lastMergedBy}</strong> on{" "}
              {formatDateTime(lastMerge.lastMergedAt)}
            </span>
            <span>
              Fetched {lastMerge.lastFetchedCount} · Added{" "}
              {lastMerge.lastInsertedCount} new
            </span>
          </div>
        )}

        {mergeBanner && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
              mergeBanner.type === "success"
                ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200"
                : "border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200"
            }`}
          >
            <span>{mergeBanner.message}</span>
            <button
              type="button"
              onClick={() => setMergeBanner(null)}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Merged Barcodes Breakdown Table */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              GT Merged Tyres ({totalFiltered.toLocaleString()})
            </h3>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
              {(
                [
                  ["all", "All"],
                  ["allocated", "Allocated"],
                  ["waiting", "Waiting Order"],
                  ["completed_in_fgs", "In FGS"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-lg px-2.5 py-1 transition-all cursor-pointer ${
                    statusFilter === key
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search barcode, PID2, order..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            {!readOnly && stats.totalMerged > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[500px]">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  #
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  GT CreateDate
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  Barcode
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  PID2
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  Tyre Name
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  Matched Work Order
                </th>
                <th className="px-3 py-2.5 text-center font-bold text-slate-500 dark:text-slate-400">
                  Status
                </th>
                {!readOnly && (
                  <th className="px-3 py-2.5 text-center font-bold text-slate-500 dark:text-slate-400">
                    Delete
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loadingData && records.length === 0 ? (
                <tr>
                  <td
                    colSpan={readOnly ? 7 : 8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Loading GT merged records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td
                    colSpan={readOnly ? 7 : 8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    No GT records merged yet. Connect to 192.168.5.253 and click
                    Stock Merge.
                  </td>
                </tr>
              ) : (
                records.map((row, idx) => (
                  <tr
                    key={row.barcode}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-3 py-2 text-slate-400 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {row.createDate || "-"}
                    </td>
                    <td className="px-3 py-2 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {row.barcode}
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                      {row.pid2}
                    </td>
                    <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                      {row.tyreName || "-"}
                    </td>
                    <td className="px-3 py-2">
                      {row.matchedOrderName ? (
                        <span className="inline-block rounded-md bg-violet-50 dark:bg-violet-950/60 px-2 py-0.5 font-bold text-violet-700 dark:text-violet-300">
                          {row.matchedOrderName}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center whitespace-nowrap">
                      {row.status === "allocated" && (
                        <span className="rounded-full bg-violet-100 dark:bg-violet-950/80 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-700 dark:text-violet-300">
                          Inspection Pending
                        </span>
                      )}
                      {row.status === "waiting" && (
                        <span className="rounded-full bg-amber-100 dark:bg-amber-950/80 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                          Waiting Order
                        </span>
                      )}
                      {row.status === "completed_in_fgs" && (
                        <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                          Completed in FGS
                        </span>
                      )}
                    </td>
                    {!readOnly && (
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteSingle(row.barcode)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 cursor-pointer"
                          title="Delete record"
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
      </section>
    </div>
  );
}
