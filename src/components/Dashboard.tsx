"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Search,
  Package,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
  Barcode,
  Sun,
  Moon,
  Layers,
  Calendar,
  Boxes,
  RotateCcw,
  LogOut,
  Clock,
  Printer,
  ShieldCheck,
  Edit3,
  X,
  Lock,
  CalendarClock,
  Activity,
  MapPin,
  GitMerge,
  ClipboardCheck,
  Wrench,
  Repeat,
} from "lucide-react";
import FgsTab from "@/components/FgsTab";
import LocationTab from "@/components/LocationTab";
import GtMergeTab from "@/components/GtMergeTab";
import TimeLineTab from "@/components/TimeLineTab";
import OutTab from "@/components/OutTab";
import ReadyToPdiTab from "@/components/ReadyToPdiTab";
import RebandTab from "@/components/RebandTab";
import MouldCapacityTab from "@/components/MouldCapacityTab";
import ShipmentDateTab from "@/components/ShipmentDateTab";
import LivePlanTab from "@/components/LivePlanTab";
import UsersTab from "@/components/UsersTab";
import LoginScreen, {
  ClientPermissions,
  ClientUser,
} from "@/components/LoginScreen";

interface SyncMeta {
  liveMonth: string;
  sourceUrl: string;
  totalTyres: number;
  totalLiveOrders: number;
  syncedAt: string;
}

interface TyreRow {
  rowNum: number;
  pid2: string;
  tyreName: string;
  totalProdBalance: number;
  thisMonthProdBalance: number;
  left: string | number;
  right: string | number;
  totalReqPcs: number;
  thisMonthReqPcs: number;
  availableStock: number;
  isOngoing?: boolean;
  ongoingPresses?: string[];
}

interface OrderItem extends TyreRow {
  qty: number;
  fgsCount?: number;
  inspectionPendingCount?: number;
}

interface LiveOrder {
  colLetter: string;
  colIndex: number;
  orderQty: number;
  month: string;
  orderNo: string;
  orderName: string;
  itemCount: number;
  totalItemQty: number;
  fgsTotal?: number;
  inspectionPendingTotal?: number;
  items: OrderItem[];
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString();
}

function renderStatusCell(val: string | number | undefined | null) {
  if (val === undefined || val === null) {
    return <span className="text-slate-400 dark:text-slate-600">-</span>;
  }
  const text = String(val).trim();
  if (!text || text === "-" || text === "0") {
    return <span className="text-slate-400 dark:text-slate-600">-</span>;
  }
  const isRunning = text.toUpperCase() === "RUNNING";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
        isRunning
          ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/30"
          : "bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-500/30"
      }`}
    >
      {text}
    </span>
  );
}

function getFirstAllowedTab(
  perms: ClientPermissions
):
  | "balance"
  | "srt_moulds"
  | "pob_moulds"
  | "shipment_srt"
  | "shipment_pob"
  | "live_plan"
  | "orders"
  | "fgs"
  | "location"
  | "gt_merge"
  | "timeline"
  | "out"
  | "ready_pdi"
  | "reband"
  | "users" {
  if (perms.canViewBalance) return "balance";
  if (perms.canViewPlanning) return "srt_moulds";
  if (perms.canViewOrders) return "orders";
  if (perms.canViewFgsTab) return "fgs";
  if (perms.canViewLocation) return "location";
  if (perms.canViewTimeline) return "timeline";
  if (perms.canViewOut) return "out";
  if (perms.canViewGtMerge) return "gt_merge";
  if (perms.canViewReadyPdi) return "ready_pdi";
  if (perms.canViewReband) return "reband";
  if (perms.canManageUsers) return "users";
  return "balance";
}

export default function Dashboard() {
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<ClientUser | null>(null);
  const [permissions, setPermissions] = useState<ClientPermissions | null>(null);
  const [activeTab, setActiveTab] = useState<
    | "balance"
    | "srt_moulds"
    | "pob_moulds"
    | "shipment_srt"
    | "shipment_pob"
    | "live_plan"
    | "orders"
    | "fgs"
    | "location"
    | "gt_merge"
    | "timeline"
    | "out"
    | "ready_pdi"
    | "reband"
    | "users"
  >("balance");
  const [meta, setMeta] = useState<SyncMeta | null>(null);

  // Sync state
  const [dropboxUrl, setDropboxUrl] = useState("");
  const [editingUrl, setEditingUrl] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);
  const [syncStatus, setSyncStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Order Balance state
  const [tyres, setTyres] = useState<TyreRow[]>([]);
  const [balanceTotal, setBalanceTotal] = useState(0);
  const [balancePage, setBalancePage] = useState(1);
  const [balanceTotalPages, setBalanceTotalPages] = useState(1);
  const [balanceSearch, setBalanceSearch] = useState("");
  const [onlyActiveTyres, setOnlyActiveTyres] = useState(true);
  const [loadingBalance, setLoadingBalance] = useState(false);

  // Order Names state
  const [orders, setOrders] = useState<LiveOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState("");
  const [selectedOrderCol, setSelectedOrderCol] = useState<string>("");
  const [itemSearch, setItemSearch] = useState("");

  // REPAIR total badge
  const [repairTotalQty, setRepairTotalQty] = useState(0);

  // Initialize theme from localStorage or system preference
  useEffect(() => {
    const saved = localStorage.getItem("fgs-theme");
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const initial: "light" | "dark" =
      saved === "light" || saved === "dark"
        ? saved
        : prefersDark
        ? "dark"
        : "light";
    setTheme(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");
  }, []);

  function applyTheme(next: "light" | "dark") {
    setTheme(next);
    localStorage.setItem("fgs-theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  }

  // Check authentication session on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (active && data.authenticated) {
            setCurrentUser(data.user);
            setPermissions(data.permissions);
            setActiveTab(getFirstAllowedTab(data.permissions));
          }
        }
      } catch {
        // not signed in
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    setPermissions(null);
    setActiveTab("balance");
    setOrders([]);
    setTyres([]);
    setSyncStatus(null);
  }

  const fetchOutBadge = useCallback(async () => {
    try {
      const res = await fetch("/api/out", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.totals) {
        setRepairTotalQty(data.totals.totalRepairQty || 0);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchBalance = useCallback(
    async (page: number, q: string, activeOnly: boolean) => {
      setLoadingBalance(true);
      try {
        const params = new URLSearchParams({
          view: "balance",
          page: String(page),
          limit: "50",
          onlyActive: String(activeOnly),
        });
        if (q.trim()) params.set("q", q.trim());

        const res = await fetch(`/api/data?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to fetch balance");

        setMeta(data.meta ?? null);
        if (data.meta?.sourceUrl && !dropboxUrl) {
          setDropboxUrl(data.meta.sourceUrl);
        }
        setTyres(data.tyres || []);
        setBalanceTotal(data.total || 0);
        setBalanceTotalPages(data.totalPages || 1);
      } catch (err) {
        console.error(err);
        setSyncStatus({
          type: "error",
          message:
            err instanceof Error
              ? err.message
              : "Failed to load data from server.",
        });
      } finally {
        setLoadingBalance(false);
      }
    },
    [dropboxUrl]
  );

  const fetchOrders = useCallback(async () => {
    setLoadingOrders(true);
    setOrdersError(null);
    try {
      const res = await fetch("/api/data?view=orders", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch orders");

      setMeta(data.meta ?? null);
      const list: LiveOrder[] = data.orders || [];
      setOrders(list);
      if (list.length > 0) {
        setSelectedOrderCol((prev) =>
          list.some((o) => o.colLetter === prev) ? prev : list[0].colLetter
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load live orders.";
      setOrdersError(msg);
      console.error(err);
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    if (!currentUser || !permissions) return;
    if (permissions.canViewFgs) {
      fetchOrders();
    }
    if (permissions.canViewOut) {
      fetchOutBadge();
    }
  }, [currentUser, permissions, fetchOrders, fetchOutBadge]);

  useEffect(() => {
    if (!currentUser || !permissions) return;
    if (activeTab === "balance" && permissions.canViewBalance) {
      fetchBalance(balancePage, balanceSearch, onlyActiveTyres);
    }
    if (
      activeTab === "orders" &&
      permissions.canViewOrders &&
      orders.length === 0 &&
      !loadingOrders
    ) {
      fetchOrders();
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!currentUser || !permissions?.canViewBalance) return;
    const timer = setTimeout(() => {
      fetchBalance(balancePage, balanceSearch, onlyActiveTyres);
    }, 200);
    return () => clearTimeout(timer);
  }, [currentUser, permissions, balancePage, balanceSearch, onlyActiveTyres, fetchBalance]);

  const checkAutoSync = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ifChanged: true }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok && !data.unchanged) {
        const secs = data.durationMs
          ? ` (${(data.durationMs / 1000).toFixed(1)}s)`
          : "";
        const reallocMsg =
          data.reallocatedFromExcess > 0
            ? ` · Auto-allocated ${fmtNum(data.reallocatedFromExcess)} Excess tyres!`
            : "";
        setSyncStatus({
          type: "success",
          message: `Auto-updated from Dropbox${secs}: ${fmtNum(
            data.totalTyres
          )} tyres & ${fmtNum(data.totalLiveOrders)} live (${
            data.liveMonth
          }) orders${reallocMsg}`,
        });
        setSyncVersion((v) => v + 1);
        await Promise.all([
          fetchBalance(balancePage, balanceSearch, onlyActiveTyres),
          ...(permissions?.canViewFgs ? [fetchOrders()] : []),
        ]);
      }
    } catch {
      // silent background check
    }
  }, [
    currentUser,
    permissions,
    balancePage,
    balanceSearch,
    onlyActiveTyres,
    fetchBalance,
    fetchOrders,
  ]);

  // Auto-check Dropbox for changes on login and every 3 minutes
  useEffect(() => {
    if (!currentUser) return;
    const initTimer = setTimeout(() => {
      checkAutoSync();
    }, 1200);
    const interval = setInterval(() => {
      checkAutoSync();
    }, 3 * 60 * 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [currentUser, checkAutoSync]);

  async function handleSync(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setSyncing(true);
    setSyncStatus(null);
    try {
      const payload = permissions?.canChangeDropboxUrl
        ? { dropboxUrl: dropboxUrl.trim() || undefined }
        : {};
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");

      const secs = data.durationMs
        ? ` in ${(data.durationMs / 1000).toFixed(1)}s`
        : "";
      const reallocMsg =
        data.reallocatedFromExcess > 0
          ? ` · Auto-allocated ${fmtNum(data.reallocatedFromExcess)} Excess tyres to open orders!`
          : "";

      setSyncStatus({
        type: "success",
        message: `Synced${secs}: ${fmtNum(data.totalTyres)} tyres & ${fmtNum(
          data.totalLiveOrders
        )} live (${data.liveMonth}) orders${reallocMsg}`,
      });
      setBalancePage(1);
      setSyncVersion((v) => v + 1);
      setEditingUrl(false);
      await Promise.all([
        fetchBalance(1, balanceSearch, onlyActiveTyres),
        ...(permissions?.canViewFgs ? [fetchOrders()] : []),
      ]);
    } catch (err) {
      setSyncStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Sync failed.",
      });
    } finally {
      setSyncing(false);
    }
  }

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.orderName.toLowerCase().includes(q) ||
        o.orderNo.toLowerCase().includes(q)
    );
  }, [orders, orderSearch]);

  const selectedOrder = useMemo(() => {
    return (
      orders.find((o) => o.colLetter === selectedOrderCol) ||
      filteredOrders[0] ||
      null
    );
  }, [orders, filteredOrders, selectedOrderCol]);

  const filteredOrderItems = useMemo(() => {
    if (!selectedOrder) return [];
    const q = itemSearch.trim().toLowerCase();
    if (!q) return selectedOrder.items;
    return selectedOrder.items.filter(
      (item) =>
        item.pid2.toLowerCase().includes(q) ||
        item.tyreName.toLowerCase().includes(q)
    );
  }, [selectedOrder, itemSearch]);

  const totalLiveOrderQty = useMemo(
    () => orders.reduce((acc, o) => acc + (o.orderQty || 0), 0),
    [orders]
  );

  const totalAllocatedFgs = useMemo(
    () => orders.reduce((acc, o) => acc + (o.fgsTotal || 0), 0),
    [orders]
  );

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        Loading SUN-TWS Portal...
      </div>
    );
  }

  if (!currentUser || !permissions) {
    return (
      <LoginScreen
        theme={theme}
        onToggleTheme={applyTheme}
        onLoginSuccess={(user, perms) => {
          setCurrentUser(user);
          setPermissions(perms);
          setActiveTab(getFirstAllowedTab(perms));
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="mx-auto max-w-[1600px] px-4 py-3 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-xl bg-white px-2.5 py-1.5 shadow-xs ring-1 ring-slate-200/80">
                <img
                  src="/sun-tws-logo.jpg"
                  alt="SUN-TWS"
                  className="h-7 w-auto object-contain"
                />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                    Order Balance &amp; Live Orders
                  </h1>
                  {meta?.liveMonth && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/30">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Live: {meta.liveMonth}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sheet:{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    ORDER BALANCE
                  </span>
                  {meta?.syncedAt && (
                    <>
                      {" · "}Last synced:{" "}
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {new Date(meta.syncedAt).toLocaleString()}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Sync Form (URL edit restricted to Admin & Avishka; Dimuthu can Refresh saved link) + User Pill + Light/Dark Mode Switch */}
            <div className="flex flex-1 flex-wrap max-w-4xl items-center gap-2.5 justify-end">
              {permissions.canChangeDropboxUrl ? (
                editingUrl ? (
                  <form
                    onSubmit={handleSync}
                    className="flex flex-1 min-w-[260px] items-center gap-2"
                  >
                    <input
                      type="url"
                      autoFocus
                      required
                      value={dropboxUrl}
                      onChange={(e) => setDropboxUrl(e.target.value)}
                      placeholder="Paste new Dropbox Excel link..."
                      className="w-full rounded-xl border border-indigo-500 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    <button
                      type="submit"
                      disabled={syncing || !dropboxUrl.trim()}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 cursor-pointer transition-all"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                      />
                      {syncing ? "Updating..." : "Update"}
                    </button>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => {
                        setDropboxUrl(meta?.sourceUrl || "");
                        setEditingUrl(false);
                      }}
                      title="Cancel editing"
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-1 min-w-[260px] items-center gap-2">
                    <div className="relative flex-1">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="url"
                        readOnly
                        value={dropboxUrl}
                        placeholder="No Dropbox link set — click Edit to add"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950/70 pl-8 pr-3 py-2 text-xs text-slate-500 dark:text-slate-400 cursor-default focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingUrl(true)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSync()}
                      disabled={syncing || !dropboxUrl.trim()}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-blue-500 disabled:opacity-60 cursor-pointer transition-all"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                      />
                      {syncing ? "Refreshing..." : "Refresh"}
                    </button>
                  </div>
                )
              ) : permissions.canSync ? (
                <button
                  type="button"
                  onClick={() => handleSync()}
                  disabled={syncing}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-blue-500 disabled:opacity-60 cursor-pointer transition-all"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                  />
                  {syncing ? "Refreshing..." : "Refresh Excel"}
                </button>
              ) : null}

              {/* Labeled Light / Dark Mode Switcher */}
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => applyTheme("light")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-all cursor-pointer ${
                    theme === "light"
                      ? "bg-white text-amber-600 shadow-xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => applyTheme("dark")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-all cursor-pointer ${
                    theme === "dark"
                      ? "bg-slate-900 text-indigo-300 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                  Dark
                </button>
              </div>

              {/* Current User & Sign Out */}
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 text-xs">
                <div className="leading-tight">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {currentUser.fullName}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {currentUser.department}
                    {currentUser.readOnly ? " · View Only" : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="ml-1 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-300 cursor-pointer transition-colors"
                >
                  <LogOut className="h-3 w-3" />
                  Logout
                </button>
              </div>
            </div>
          </div>

          {syncStatus && (
            <div
              className={`mt-2.5 flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs ${
                syncStatus.type === "success"
                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60"
                  : "bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800/60"
              }`}
            >
              {syncStatus.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{syncStatus.message}</span>
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 dark:border-slate-800 pt-2.5">
            {permissions.canViewBalance && (
            <button
              type="button"
              onClick={() => setActiveTab("balance")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "balance"
                  ? "bg-slate-900 dark:bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Package className="h-4 w-4" />
              Order Balance
              {meta?.totalTyres ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    activeTab === "balance"
                      ? "bg-white/20 text-white"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {fmtNum(meta.totalTyres)}
                </span>
              ) : null}
            </button>
            )}

            {permissions.canViewPlanning && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab("srt_moulds")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                    activeTab === "srt_moulds"
                      ? "bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Layers className="h-4 w-4" />
                  SRT MOULD CAPACITY
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("pob_moulds")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                    activeTab === "pob_moulds"
                      ? "bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Layers className="h-4 w-4" />
                  POB MOULD CAPACITY
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("shipment_srt")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                    activeTab === "shipment_srt"
                      ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <CalendarClock className="h-4 w-4" />
                  SHIPMENT DATE SRT
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("shipment_pob")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                    activeTab === "shipment_pob"
                      ? "bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <CalendarClock className="h-4 w-4" />
                  SHIPMENT DATE POB
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("live_plan")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                    activeTab === "live_plan"
                      ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Activity className="h-4 w-4" />
                  LIVE PLAN
                </button>
              </>
            )}

            {permissions.canViewFgs && (
            <>
            {permissions.canViewOrders && (
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "orders"
                  ? "bg-slate-900 dark:bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <ClipboardList className="h-4 w-4" />
              Order Names ({meta?.liveMonth || "Live"})
              {(orders.length > 0 || (meta?.totalLiveOrders ?? 0) > 0) && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    activeTab === "orders"
                      ? "bg-white/20 text-white"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {orders.length || meta?.totalLiveOrders}
                </span>
              )}
            </button>
            )}

            {permissions.canViewFgsTab && (
            <button
              type="button"
              onClick={() => setActiveTab("fgs")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "fgs"
                  ? "bg-slate-900 dark:bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Barcode className="h-4 w-4" />
              FGS
              {totalAllocatedFgs > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    activeTab === "fgs"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {fmtNum(totalAllocatedFgs)}
                </span>
              )}
            </button>
            )}

            {permissions.canViewLocation && (
            <button
              type="button"
              onClick={() => setActiveTab("location")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "location"
                  ? "bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <MapPin className="h-4 w-4" />
              LOCATION
            </button>
            )}

            {permissions.canViewTimeline && (
            <button
              type="button"
              onClick={() => setActiveTab("timeline")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "timeline"
                  ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Clock className="h-4 w-4" />
              TIME LINE
            </button>
            )}

            {permissions.canViewOut && (
            <button
              type="button"
              onClick={() => setActiveTab("out")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "out"
                  ? "bg-gradient-to-r from-orange-500 to-rose-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Wrench className="h-4 w-4" />
              REPAIR
              {repairTotalQty > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    activeTab === "out"
                      ? "bg-white/20 text-white"
                      : "bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300"
                  }`}
                >
                  {fmtNum(repairTotalQty)}
                </span>
              )}
            </button>
            )}

            {permissions.canViewGtMerge && (
            <button
              type="button"
              onClick={() => setActiveTab("gt_merge")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "gt_merge"
                  ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <GitMerge className="h-4 w-4" />
              STOCK MERGE WITH GT
            </button>
            )}

            {permissions.canViewReadyPdi && (
            <button
              type="button"
              onClick={() => setActiveTab("ready_pdi")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "ready_pdi"
                  ? "bg-gradient-to-r from-emerald-600 to-cyan-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              READY TO PDI
            </button>
            )}

            {permissions.canViewReband && (
            <button
              type="button"
              onClick={() => setActiveTab("reband")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                activeTab === "reband"
                  ? "bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Repeat className="h-4 w-4" />
              REBAND
            </button>
            )}
            </>
            )}

            {permissions.canManageUsers && (
              <button
                type="button"
                onClick={() => setActiveTab("users")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === "users"
                    ? "bg-gradient-to-r from-slate-800 to-slate-900 dark:from-indigo-600 dark:to-violet-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Users
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 space-y-5">
        {/* Top KPI Cards */}
        {meta &&
          permissions.canViewFgs &&
          activeTab !== "gt_merge" &&
          activeTab !== "ready_pdi" &&
          activeTab !== "reband" && (
          <div className="no-print grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Tyre SKUs
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {fmtNum(meta.totalTyres)}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Boxes className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Live Month ({meta.liveMonth})
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {fmtNum(orders.length || meta.totalLiveOrders)} Orders
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Calendar className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Order Qty ({meta.liveMonth})
                </p>
                <p className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {fmtNum(totalLiveOrderQty)}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Layers className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  FGS QTY
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {fmtNum(totalAllocatedFgs)}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Barcode className="h-5 w-5" />
              </div>
            </div>
          </div>
        )}

        {!meta && !loadingBalance && !loadingOrders && permissions.canSync && (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-200 flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold">No data synced to MongoDB yet.</p>
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                Click &ldquo;Sync Dropbox&rdquo; above to import the{" "}
                <code>ORDER BALANCE</code> sheet into MongoDB.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSync()}
              disabled={syncing}
              className="rounded-xl bg-amber-900 dark:bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 dark:hover:bg-amber-500 cursor-pointer"
            >
              {syncing ? "Syncing..." : "Sync Now"}
            </button>
          </div>
        )}

        {/* TAB 1: ORDER BALANCE */}
        {activeTab === "balance" && permissions.canViewBalance && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={balanceSearch}
                  onChange={(e) => {
                    setBalanceSearch(e.target.value);
                    setBalancePage(1);
                  }}
                  placeholder="Search by PID2 or Tyre name..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyActiveTyres}
                    onChange={(e) => {
                      setOnlyActiveTyres(e.target.checked);
                      setBalancePage(1);
                    }}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-indigo-600"
                  />
                  <Filter className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  Active / non-zero rows only
                </label>

                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Showing{" "}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {fmtNum(balanceTotal)}
                  </span>{" "}
                  tyres
                </span>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-3 py-3 font-semibold whitespace-nowrap">
                        PID2
                      </th>
                      <th className="px-3 py-3 font-semibold min-w-[260px]">
                        Tyre name
                      </th>
                      <th className="px-3 py-3 font-semibold text-right whitespace-nowrap">
                        Total Prod. Bal
                      </th>
                      <th className="px-3 py-3 font-semibold text-right whitespace-nowrap">
                        This Month Prod. Bal
                      </th>
                      <th className="px-3 py-3 font-semibold text-center whitespace-nowrap">
                        LEFT
                      </th>
                      <th className="px-3 py-3 font-semibold text-center whitespace-nowrap">
                        RIGHT
                      </th>
                      <th className="px-3 py-3 font-semibold text-right whitespace-nowrap">
                        Total Req. Pcs
                      </th>
                      <th className="px-3 py-3 font-semibold text-right whitespace-nowrap">
                        This Month Req. Pcs
                      </th>
                      <th className="px-3 py-3 font-semibold text-right whitespace-nowrap bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300">
                        Available Stock
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {loadingBalance ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                        >
                          Loading order balance...
                        </td>
                      </tr>
                    ) : tyres.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                        >
                          No matching tyre records found.
                        </td>
                      </tr>
                    ) : (
                      tyres.map((t) => (
                        <tr
                          key={`${t.rowNum}-${t.pid2}`}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <span>{t.pid2 || "-"}</span>
                              {t.isOngoing && (
                                <span
                                  title={
                                    t.ongoingPresses &&
                                    t.ongoingPresses.length > 0
                                      ? `LIVE RUNNING in: ${t.ongoingPresses.join(
                                          ", "
                                        )}`
                                      : "LIVE RUNNING in LIVE PLAN"
                                  }
                                  className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/40"
                                >
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  ONGOING
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-800 dark:text-slate-200">
                            {t.tyreName}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                            {fmtNum(t.totalProdBalance)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                            {fmtNum(t.thisMonthProdBalance)}
                          </td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            {renderStatusCell(t.left)}
                          </td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            {renderStatusCell(t.right)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-medium text-slate-800 dark:text-slate-200">
                            {fmtNum(t.totalReqPcs)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-blue-600 dark:text-sky-400">
                            {fmtNum(t.thisMonthReqPcs)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/25">
                            {fmtNum(t.availableStock)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                <span>
                  Page{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {balancePage}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {balanceTotalPages}
                  </strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={balancePage <= 1}
                    onClick={() => setBalancePage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={balancePage >= balanceTotalPages}
                    onClick={() =>
                      setBalancePage((p) => Math.min(balanceTotalPages, p + 1))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: ORDER NAMES (LIVE MONTH) */}
        {activeTab === "orders" && permissions.canViewOrders && (
          <section className="space-y-4">
            {ordersError && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
                <span>{ordersError}</span>
                <button
                  type="button"
                  onClick={fetchOrders}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-600 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left List: Work Order Names */}
              <div className="no-print lg:col-span-4 xl:col-span-4 flex flex-col rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden h-[calc(100vh-250px)] min-h-[520px] shadow-sm">
                <div className="border-b border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/90">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Work Orders ({filteredOrders.length})
                    </h2>
                    <div className="flex items-center gap-1.5">
                      {meta?.liveMonth && (
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800/60">
                          Month: {meta.liveMonth}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={fetchOrders}
                        title="Refresh orders"
                        className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            loadingOrders ? "animate-spin" : ""
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Filter Work Order Name or WO NO..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-2">
                  {loadingOrders ? (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      Loading live Work Orders...
                    </div>
                  ) : filteredOrders.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                      <p>No live Work Orders found.</p>
                      <button
                        type="button"
                        onClick={fetchOrders}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-white font-medium hover:bg-indigo-500 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reload Orders
                      </button>
                    </div>
                  ) : (
                    filteredOrders.map((o) => {
                      const isSelected =
                        selectedOrder?.colLetter === o.colLetter;
                      const fgsVal = o.fgsTotal || 0;
                      const balVal = Math.max(0, o.orderQty - fgsVal);
                      const pct =
                        o.orderQty > 0
                          ? Math.min(100, Math.round((fgsVal / o.orderQty) * 100))
                          : 0;
                      return (
                        <button
                          key={o.colLetter}
                          type="button"
                          onClick={() => {
                            setSelectedOrderCol(o.colLetter);
                            setItemSearch("");
                          }}
                          className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                            isSelected
                              ? "border-indigo-500 bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-md"
                              : "border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 hover:bg-white dark:hover:bg-slate-800/80 text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold leading-snug">
                              {o.orderName}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isSelected
                                  ? "bg-white/20 text-white"
                                  : "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                              }`}
                            >
                              {pct}%
                            </span>
                          </div>

                          <div
                            className={`mt-1.5 flex flex-wrap items-center gap-2 text-[11px] ${
                              isSelected
                                ? "text-indigo-100"
                                : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            <span
                              className={`rounded-md px-1.5 py-0.5 font-medium ${
                                isSelected
                                  ? "bg-white/15 text-white"
                                  : "bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                              }`}
                            >
                              WO: {o.orderNo || "-"}
                            </span>
                            <span>{o.itemCount} SKUs</span>
                          </div>

                          <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
                            <div
                              className={`rounded-lg px-2 py-1 ${
                                isSelected
                                  ? "bg-white/15 text-white"
                                  : "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-sky-300"
                              }`}
                            >
                              <div className="text-[9px] uppercase opacity-75">
                                Order Qty
                              </div>
                              <div className="font-bold">
                                {fmtNum(o.orderQty)}
                              </div>
                            </div>
                            <div
                              className={`rounded-lg px-2 py-1 ${
                                isSelected
                                  ? "bg-white/15 text-emerald-200"
                                  : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                              }`}
                            >
                              <div className="text-[9px] uppercase opacity-75">
                                FGS
                              </div>
                              <div className="font-bold">{fmtNum(fgsVal)}</div>
                            </div>
                            <div
                              className={`rounded-lg px-2 py-1 ${
                                isSelected
                                  ? "bg-white/15 text-amber-200"
                                  : "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300"
                              }`}
                            >
                              <div className="text-[9px] uppercase opacity-75">
                                Balance
                              </div>
                              <div className="font-bold">{fmtNum(balVal)}</div>
                            </div>
                          </div>

                          {/* Progress Bar */}
                          <div
                            className={`mt-2.5 h-1.5 w-full rounded-full overflow-hidden ${
                              isSelected
                                ? "bg-white/20"
                                : "bg-slate-200 dark:bg-slate-800"
                            }`}
                          >
                            <div
                              className={`h-full rounded-full transition-all ${
                                isSelected ? "bg-emerald-300" : "bg-emerald-500"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Panel: Selected Work Order Details */}
              <div className="print-section lg:col-span-8 xl:col-span-8 print:col-span-12 flex flex-col rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden h-[calc(100vh-250px)] min-h-[520px] shadow-sm">
                {!selectedOrder ? (
                  <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500 dark:text-slate-400">
                    Select a Work Order Name on the left to view its tyre items.
                  </div>
                ) : (
                  <>
                    {/* Order Summary Header */}
                    <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                              Month: {selectedOrder.month}
                            </span>
                            {selectedOrder.orderNo && (
                              <span className="rounded-md bg-indigo-100 dark:bg-indigo-950/70 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 dark:text-indigo-300">
                                WO NO: {selectedOrder.orderNo}
                              </span>
                            )}
                            <span className="rounded-md bg-slate-200 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                              {selectedOrder.itemCount} Tyre SKUs
                            </span>
                          </div>
                          <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                            {selectedOrder.orderName}
                          </h3>
                          <div className="hidden print-only items-center justify-between mt-1">
                            <p className="text-[11px] text-slate-600">
                              SUN-TWS &middot; Printed: {new Date().toLocaleString()}
                            </p>
                          </div>
                        </div>

                        {/* Highlighted KPI Pills + Print Order Button */}
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/50 px-3 py-1.5 text-right">
                            <div className="text-[10px] uppercase text-blue-700 dark:text-sky-300 font-semibold">
                              Order Qty
                            </div>
                            <div className="text-sm font-extrabold text-blue-800 dark:text-sky-200 tabular-nums">
                              {fmtNum(selectedOrder.orderQty)}
                            </div>
                          </div>
                          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-right">
                            <div className="text-[10px] uppercase text-emerald-700 dark:text-emerald-300 font-semibold">
                              FGS
                            </div>
                            <div className="text-sm font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
                              {fmtNum(selectedOrder.fgsTotal || 0)}
                            </div>
                          </div>
                          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 text-right">
                            <div className="text-[10px] uppercase text-amber-700 dark:text-amber-300 font-semibold">
                              Balance
                            </div>
                            <div className="text-sm font-extrabold text-amber-800 dark:text-amber-200 tabular-nums">
                              {fmtNum(
                                Math.max(
                                  0,
                                  selectedOrder.orderQty -
                                    (selectedOrder.fgsTotal || 0)
                                )
                              )}
                            </div>
                          </div>
                          <div className="rounded-xl border border-violet-200 dark:border-violet-800/60 bg-violet-50 dark:bg-violet-950/50 px-3 py-1.5 text-right">
                            <div className="text-[10px] uppercase text-violet-700 dark:text-violet-300 font-semibold">
                              Insp. Pending
                            </div>
                            <div className="text-sm font-extrabold text-violet-800 dark:text-violet-200 tabular-nums">
                              {fmtNum(selectedOrder.inspectionPendingTotal || 0)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="no-print inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:from-violet-500 hover:to-indigo-500 cursor-pointer transition-all"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print Order
                          </button>
                        </div>
                      </div>

                      <div className="no-print mt-3 relative max-w-sm">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={itemSearch}
                          onChange={(e) => setItemSearch(e.target.value)}
                          placeholder="Search PID2 or Tyre name inside this order..."
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Filtered Non-Zero Items Table with Highlighted Order Qty, FGS, Balance, Available Stock */}
                    <div className="print-expand flex-1 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-700 sticky top-0 z-10">
                          <tr>
                            <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                              PID2
                            </th>
                            <th className="px-3 py-2.5 font-semibold min-w-[220px]">
                              Tyre name
                            </th>
                            <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap bg-blue-100/90 dark:bg-blue-950/80 text-blue-900 dark:text-sky-200 border-x border-blue-200/70 dark:border-blue-900/50">
                              Order Qty
                            </th>
                            <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap bg-emerald-100/90 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200 border-r border-emerald-200/70 dark:border-emerald-900/50">
                              FGS
                            </th>
                            <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap bg-amber-100/90 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border-r border-amber-200/70 dark:border-amber-900/50">
                              Balance
                            </th>
                            <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap bg-cyan-100/90 dark:bg-cyan-950/80 text-cyan-900 dark:text-cyan-200 border-r border-cyan-200/70 dark:border-cyan-900/50">
                              Available Stock
                            </th>
                            <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap bg-violet-100/90 dark:bg-violet-950/80 text-violet-900 dark:text-violet-200 border-r border-violet-200/70 dark:border-violet-900/50">
                              Inspection Pending
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-center whitespace-nowrap">
                              LEFT
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-center whitespace-nowrap">
                              RIGHT
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                              This Month Prod. Bal
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                              Total Prod. Bal
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                              This Month Req.
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {filteredOrderItems.length === 0 ? (
                            <tr>
                              <td
                                colSpan={12}
                                className="px-4 py-10 text-center text-slate-500 dark:text-slate-400"
                              >
                                No tyre items with values for this filter.
                              </td>
                            </tr>
                          ) : (
                            filteredOrderItems.map((item) => {
                              const fgs = item.fgsCount || 0;
                              const rem = Math.max(0, item.qty - fgs);
                              return (
                                <tr
                                  key={`${selectedOrder.colLetter}-${item.rowNum}`}
                                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                >
                                  <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                    {item.pid2 || "-"}
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-800 dark:text-slate-200">
                                    {item.tyreName}
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums bg-blue-50/80 dark:bg-blue-950/40 border-x border-blue-100 dark:border-blue-900/30">
                                    <span className="inline-block rounded-md bg-blue-600/10 dark:bg-sky-500/20 px-2 py-0.5 font-extrabold text-blue-700 dark:text-sky-300">
                                      {fmtNum(item.qty)}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums bg-emerald-50/80 dark:bg-emerald-950/40 border-r border-emerald-100 dark:border-emerald-900/30">
                                    <span className="inline-block rounded-md bg-emerald-600/15 dark:bg-emerald-500/20 px-2 py-0.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                                      {fmtNum(fgs)}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums bg-amber-50/80 dark:bg-amber-950/40 border-r border-amber-100 dark:border-amber-900/30">
                                    <span className="inline-block rounded-md bg-amber-600/15 dark:bg-amber-500/20 px-2 py-0.5 font-extrabold text-amber-800 dark:text-amber-300">
                                      {fmtNum(rem)}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums bg-cyan-50/80 dark:bg-cyan-950/40 border-r border-cyan-100 dark:border-cyan-900/30">
                                    <span className="inline-block rounded-md bg-cyan-600/15 dark:bg-cyan-500/20 px-2 py-0.5 font-extrabold text-cyan-800 dark:text-cyan-300">
                                      {fmtNum(item.availableStock)}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums bg-violet-50/80 dark:bg-violet-950/40 border-r border-violet-100 dark:border-violet-900/30">
                                    <span className="inline-block rounded-md bg-violet-600/15 dark:bg-violet-500/20 px-2 py-0.5 font-extrabold text-violet-800 dark:text-violet-300">
                                      {fmtNum(item.inspectionPendingCount || 0)}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                    {renderStatusCell(item.left)}
                                  </td>
                                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                    {renderStatusCell(item.right)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                    {fmtNum(item.thisMonthProdBalance)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                    {fmtNum(item.totalProdBalance)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                    {fmtNum(item.thisMonthReqPcs)}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: FGS SCANNING */}
        {activeTab === "fgs" && permissions.canViewFgsTab && (
          <FgsTab
            refreshKey={syncVersion}
            readOnly={!permissions.canEditFgs}
            onFgsChanged={() => {
              fetchOrders();
              if (permissions.canViewOut) fetchOutBadge();
            }}
          />
        )}

        {/* TAB 4: FGS LOCATION */}
        {activeTab === "location" && permissions.canViewLocation && (
          <LocationTab readOnly={!permissions.canEditFgs} />
        )}

        {/* TAB 5: STOCK MERGE WITH GT */}
        {activeTab === "gt_merge" && permissions.canViewGtMerge && (
          <GtMergeTab
            readOnly={!permissions.canEditFgs}
            onGtMerged={fetchOrders}
          />
        )}

        {/* TAB 5: TIME LINE */}
        {activeTab === "timeline" && permissions.canViewTimeline && (
          <TimeLineTab />
        )}

        {/* TAB 5: REPAIR SCANNING */}
        {activeTab === "out" && permissions.canViewOut && (
          <OutTab
            readOnly={!permissions.canEditFgs}
            onOutChanged={() => {
              fetchOutBadge();
              fetchOrders();
            }}
          />
        )}

        {/* TAB: READY TO PDI */}
        {activeTab === "ready_pdi" && permissions.canViewReadyPdi && (
          <ReadyToPdiTab
            readOnly={!permissions.canEditFgs}
            canDeleteCompletePdi={permissions.canDeleteCompletePdi}
            refreshKey={syncVersion}
            onPdiChanged={fetchOrders}
          />
        )}

        {/* TAB: REBAND (Dimuthu, Dhammika, Admin only) */}
        {activeTab === "reband" && permissions.canViewReband && (
          <RebandTab
            readOnly={!permissions.canEditFgs}
            onRebandChanged={() => {
              fetchOrders();
              if (permissions.canViewOut) fetchOutBadge();
            }}
          />
        )}

        {/* TABS: SRT & POB MOULD CAPACITY (Planning / Admin / Dhammika) */}
        {activeTab === "srt_moulds" && permissions.canViewPlanning && (
          <MouldCapacityTab
            category="srt"
            canEdit={permissions.canEditPlanning}
            refreshKey={syncVersion}
          />
        )}
        {activeTab === "pob_moulds" && permissions.canViewPlanning && (
          <MouldCapacityTab
            category="pob"
            canEdit={permissions.canEditPlanning}
            refreshKey={syncVersion}
          />
        )}
        {activeTab === "shipment_srt" && permissions.canViewPlanning && (
          <ShipmentDateTab category="srt" refreshKey={syncVersion} />
        )}
        {activeTab === "shipment_pob" && permissions.canViewPlanning && (
          <ShipmentDateTab category="pob" refreshKey={syncVersion} />
        )}
        {activeTab === "live_plan" && permissions.canViewPlanning && (
          <LivePlanTab
            canEdit={permissions.canEditPlanning}
            refreshKey={syncVersion}
          />
        )}

        {/* TAB 6: ADMIN USER MANAGEMENT */}
        {activeTab === "users" && permissions.canManageUsers && (
          <UsersTab currentUsername={currentUser.username} />
        )}
      </main>
    </div>
  );
}
