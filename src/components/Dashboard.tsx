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
} from "lucide-react";
import FgsTab from "@/components/FgsTab";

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
  left: number;
  right: number;
  totalReqPcs: number;
  thisMonthReqPcs: number;
  availableStock: number;
}

interface OrderItem extends TyreRow {
  qty: number;
  fgsCount?: number;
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
  items: OrderItem[];
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString();
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<"balance" | "orders" | "fgs">(
    "balance"
  );
  const [meta, setMeta] = useState<SyncMeta | null>(null);

  // Sync state
  const [dropboxUrl, setDropboxUrl] = useState("");
  const [syncing, setSyncing] = useState(false);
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
  const [orderSearch, setOrderSearch] = useState("");
  const [selectedOrderCol, setSelectedOrderCol] = useState<string>("");
  const [itemSearch, setItemSearch] = useState("");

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
      console.error(err);
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBalance(balancePage, balanceSearch, onlyActiveTyres);
    }, 200);
    return () => clearTimeout(timer);
  }, [balancePage, balanceSearch, onlyActiveTyres, fetchBalance]);

  async function handleSync(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setSyncing(true);
    setSyncStatus(null);
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dropboxUrl: dropboxUrl.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");

      setSyncStatus({
        type: "success",
        message: `Synced ${fmtNum(data.totalTyres)} tyres & ${fmtNum(
          data.totalLiveOrders
        )} live (${data.liveMonth}) orders.`,
      });
      setBalancePage(1);
      await Promise.all([
        fetchBalance(1, balanceSearch, onlyActiveTyres),
        fetchOrders(),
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
        o.orderNo.toLowerCase().includes(q) ||
        o.colLetter.toLowerCase().includes(q)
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-20">
        <div className="mx-auto max-w-[1600px] px-4 py-3 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white font-bold text-sm">
                FGS
              </div>
              <div>
                <h1 className="text-lg font-semibold leading-tight text-slate-900">
                  Order Balance &amp; Live Orders
                </h1>
                <p className="text-xs text-slate-500">
                  Sheet: <span className="font-medium text-slate-700">ORDER BALANCE</span>
                  {meta?.syncedAt && (
                    <>
                      {" · "}Last synced:{" "}
                      <span className="font-medium text-slate-700">
                        {new Date(meta.syncedAt).toLocaleString()}
                      </span>
                    </>
                  )}
                </p>
              </div>
              {meta?.liveMonth && (
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  Live Month: {meta.liveMonth}
                </span>
              )}
            </div>

            {/* Sync Form */}
            <form
              onSubmit={handleSync}
              className="flex flex-1 max-w-2xl items-center gap-2"
            >
              <input
                type="url"
                value={dropboxUrl}
                onChange={(e) => setDropboxUrl(e.target.value)}
                placeholder="Dropbox Excel link (uses default .env DROPBOX_URL if blank)"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={syncing}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                />
                {syncing ? "Syncing..." : "Sync Dropbox"}
              </button>
            </form>
          </div>

          {syncStatus && (
            <div
              className={`mt-2.5 flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
                syncStatus.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-red-50 text-red-800 border border-red-200"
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

          {/* Tabs */}
          <div className="mt-3 flex items-center gap-1 border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={() => setActiveTab("balance")}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === "balance"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Package className="h-4 w-4" />
              Order Balance
              {meta?.totalTyres ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    activeTab === "balance"
                      ? "bg-slate-700 text-slate-100"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {fmtNum(meta.totalTyres)}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === "orders"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <ClipboardList className="h-4 w-4" />
              Order Names ({meta?.liveMonth || "Live"})
              {orders.length > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    activeTab === "orders"
                      ? "bg-slate-700 text-slate-100"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {orders.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("fgs")}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === "fgs"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Barcode className="h-4 w-4" />
              FGS
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
        {!meta && !loadingBalance && !loadingOrders && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold">No data synced to MongoDB yet.</p>
              <p className="text-xs text-amber-700 mt-0.5">
                Click &ldquo;Sync Dropbox&rdquo; above to import the{" "}
                <code>ORDER BALANCE</code> sheet into MongoDB.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSync()}
              disabled={syncing}
              className="rounded-lg bg-amber-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-800 cursor-pointer"
            >
              {syncing ? "Syncing..." : "Sync Now"}
            </button>
          </div>
        )}

        {/* TAB 1: ORDER BALANCE */}
        {activeTab === "balance" && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white p-3.5 rounded-xl border border-slate-200">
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
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 py-1.5 text-sm focus:border-slate-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyActiveTyres}
                    onChange={(e) => {
                      setOnlyActiveTyres(e.target.checked);
                      setBalancePage(1);
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900"
                  />
                  <Filter className="h-3.5 w-3.5 text-slate-500" />
                  Active / non-zero rows only
                </label>

                <span className="text-xs text-slate-500">
                  Showing{" "}
                  <span className="font-semibold text-slate-800">
                    {fmtNum(balanceTotal)}
                  </span>{" "}
                  tyres
                </span>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                        PID2
                      </th>
                      <th className="px-3 py-2.5 font-semibold min-w-[260px]">
                        Tyre name
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                        Total Prod. Bal
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                        This Month Prod. Bal
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                        LEFT
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                        RIGHT
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                        Total Req. Pcs
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                        This Month Req. Pcs
                      </th>
                      <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                        Available Stock
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loadingBalance ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="px-4 py-10 text-center text-slate-500"
                        >
                          Loading order balance...
                        </td>
                      </tr>
                    ) : tyres.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="px-4 py-10 text-center text-slate-500"
                        >
                          No matching tyre records found.
                        </td>
                      </tr>
                    ) : (
                      tyres.map((t) => (
                        <tr
                          key={`${t.rowNum}-${t.pid2}`}
                          className="hover:bg-slate-50/80"
                        >
                          <td className="px-3 py-2 font-mono font-medium text-slate-900 whitespace-nowrap">
                            {t.pid2 || "-"}
                          </td>
                          <td className="px-3 py-2 text-slate-800">
                            {t.tyreName}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {fmtNum(t.totalProdBalance)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {fmtNum(t.thisMonthProdBalance)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {fmtNum(t.left)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {fmtNum(t.right)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-medium">
                            {fmtNum(t.totalReqPcs)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold text-blue-700">
                            {fmtNum(t.thisMonthReqPcs)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold text-emerald-700">
                            {fmtNum(t.availableStock)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                <span>
                  Page <strong>{balancePage}</strong> of{" "}
                  <strong>{balanceTotalPages}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={balancePage <= 1}
                    onClick={() => setBalancePage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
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
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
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
        {activeTab === "orders" && (
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left List: Order Names */}
            <div className="lg:col-span-4 xl:col-span-4 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden h-[calc(100vh-210px)] min-h-[500px]">
              <div className="border-b border-slate-200 p-3 space-y-2 bg-slate-50/70">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Live Month Orders ({filteredOrders.length})
                  </h2>
                  {meta?.liveMonth && (
                    <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Month: {meta.liveMonth}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Filter order name or order no..."
                    className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {loadingOrders ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Loading live orders...
                  </div>
                ) : filteredOrders.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No live orders found.
                  </div>
                ) : (
                  filteredOrders.map((o) => {
                    const isSelected =
                      selectedOrder?.colLetter === o.colLetter;
                    return (
                      <button
                        key={o.colLetter}
                        type="button"
                        onClick={() => {
                          setSelectedOrderCol(o.colLetter);
                          setItemSearch("");
                        }}
                        className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-slate-900 text-white"
                            : "hover:bg-slate-50 text-slate-900"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold leading-snug">
                            {o.orderName}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono ${
                              isSelected
                                ? "bg-slate-700 text-slate-200"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            Col {o.colLetter}
                          </span>
                        </div>
                        <div
                          className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] ${
                            isSelected ? "text-slate-300" : "text-slate-500"
                          }`}
                        >
                          <span>
                            Order No:{" "}
                            <strong
                              className={
                                isSelected ? "text-white" : "text-slate-700"
                              }
                            >
                              {o.orderNo || "-"}
                            </strong>
                          </span>
                          <span>
                            Req Qty:{" "}
                            <strong
                              className={
                                isSelected ? "text-white" : "text-slate-700"
                              }
                            >
                              {fmtNum(o.orderQty)}
                            </strong>
                          </span>
                          <span>
                            Values:{" "}
                            <strong
                              className={
                                isSelected ? "text-emerald-300" : "text-emerald-700"
                              }
                            >
                              {o.itemCount} items
                            </strong>
                          </span>
                          <span>
                            FGS:{" "}
                            <strong
                              className={
                                isSelected ? "text-sky-300" : "text-sky-700"
                              }
                            >
                              {fmtNum(o.fgsTotal || 0)} / {fmtNum(o.orderQty)}
                            </strong>
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Panel: Selected Order Details */}
            <div className="lg:col-span-8 xl:col-span-8 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden h-[calc(100vh-210px)] min-h-[500px]">
              {!selectedOrder ? (
                <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500">
                  Select an Order Name on the left to view its tyre items.
                </div>
              ) : (
                <>
                  {/* Order Summary Header */}
                  <div className="border-b border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-mono text-white">
                            Col {selectedOrder.colLetter}
                          </span>
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            {selectedOrder.month}
                          </span>
                          {selectedOrder.orderNo && (
                            <span className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              Order No: {selectedOrder.orderNo}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 text-base font-bold text-slate-900">
                          {selectedOrder.orderName}
                        </h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-right">
                          <div className="text-[10px] uppercase text-slate-500 font-medium">
                            Header Qty (R2)
                          </div>
                          <div className="text-sm font-bold text-slate-900 tabular-nums">
                            {fmtNum(selectedOrder.orderQty)}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-right">
                          <div className="text-[10px] uppercase text-slate-500 font-medium">
                            Tyre Values
                          </div>
                          <div className="text-sm font-bold text-blue-700 tabular-nums">
                            {selectedOrder.itemCount} rows ({fmtNum(selectedOrder.totalItemQty)} pcs)
                          </div>
                        </div>
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-right">
                          <div className="text-[10px] uppercase text-emerald-700 font-medium">
                            FGS Stock
                          </div>
                          <div className="text-sm font-bold text-emerald-800 tabular-nums">
                            {fmtNum(selectedOrder.fgsTotal || 0)} / {fmtNum(selectedOrder.orderQty)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 relative max-w-sm">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={itemSearch}
                        onChange={(e) => setItemSearch(e.target.value)}
                        placeholder="Search PID2 or Tyre name inside this order..."
                        className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-slate-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Filtered Non-Zero Items Table */}
                  <div className="flex-1 overflow-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 uppercase tracking-wider border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold whitespace-nowrap">
                            PID2
                          </th>
                          <th className="px-3 py-2.5 font-semibold min-w-[240px]">
                            Tyre name
                          </th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap bg-blue-50 text-blue-900">
                            Order Qty
                          </th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap bg-emerald-50 text-emerald-900">
                            FGS
                          </th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                            Balance
                          </th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                            Available Stock
                          </th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                            This Month Prod. Bal
                          </th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                            Total Prod. Bal
                          </th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                            LEFT
                          </th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                            RIGHT
                          </th>
                          <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">
                            This Month Req.
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredOrderItems.length === 0 ? (
                          <tr>
                            <td
                              colSpan={11}
                              className="px-4 py-10 text-center text-slate-500"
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
                              className="hover:bg-slate-50"
                            >
                              <td className="px-3 py-2 font-mono font-medium text-slate-900 whitespace-nowrap">
                                {item.pid2 || "-"}
                              </td>
                              <td className="px-3 py-2 text-slate-800">
                                {item.tyreName}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums font-bold text-blue-700 bg-blue-50/40">
                                {fmtNum(item.qty)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums font-bold text-emerald-700 bg-emerald-50/40">
                                {fmtNum(fgs)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                                {fmtNum(rem)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums font-semibold text-emerald-700">
                                {fmtNum(item.availableStock)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {fmtNum(item.thisMonthProdBalance)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {fmtNum(item.totalProdBalance)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {fmtNum(item.left)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {fmtNum(item.right)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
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
          </section>
        )}

        {/* TAB 3: FGS SCANNING */}
        {activeTab === "fgs" && <FgsTab onFgsChanged={fetchOrders} />}
      </main>
    </div>
  );
}
