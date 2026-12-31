"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Barcode,
  CheckCircle2,
  ClipboardCheck,
  CopyCheck,
  Download,
  Lock,
  PackageCheck,
  RefreshCw,
  Search,
  Trash2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Layers,
  MapPin,
} from "lucide-react";

interface PdiOrderItem {
  rowNum: number;
  pid2: string;
  tyreName: string;
  qty: number;
  pdiCount: number;
  fgsCount?: number;
  availableStock?: number;
}

interface PdiOrderSummary {
  colLetter: string;
  colIndex: number;
  orderQty: number;
  month: string;
  orderNo: string;
  orderName: string;
  itemCount: number;
  totalItemQty: number;
  pdiTotal: number;
  fgsTotal: number;
  isComplete: boolean;
  items: PdiOrderItem[];
}

type PdiLocationStatus = "matched" | "mismatch" | "not_in_location";

interface PdiScanRow {
  barcode: string;
  pid2: string;
  tyreName: string;
  orderCol: string;
  orderNo: string;
  orderName: string;
  stencilNo: string;
  grade: string;
  inFgs: boolean;
  locationStatus?: PdiLocationStatus;
  locationRack?: string | null;
  locationOrderName?: string | null;
  scannedAt: string;
  scannedBy: string;
}

interface PdiScanOutcome {
  barcode: string;
  pid2: string;
  tyreName: string;
  result: "scanned" | "wrong_pid" | "duplicate" | "order_full";
  inFgs?: boolean;
  locationStatus?: PdiLocationStatus;
  locationRack?: string | null;
  locationOrderName?: string | null;
  message: string;
}

interface ReadyToPdiTabProps {
  readOnly?: boolean;
  canDeleteCompletePdi?: boolean;
  refreshKey?: number;
  onPdiChanged?: () => void;
}

function fmtNum(n: number | undefined | null): string {
  if (n === undefined || n === null) return "0";
  return Number(n).toLocaleString();
}

function formatSriLankaTime(iso: string): string {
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

export default function ReadyToPdiTab({
  readOnly = false,
  canDeleteCompletePdi = false,
  refreshKey,
  onPdiChanged,
}: ReadyToPdiTabProps) {
  const [orders, setOrders] = useState<PdiOrderSummary[]>([]);
  const [scans, setScans] = useState<PdiScanRow[]>([]);
  const [totals, setTotals] = useState({
    totalOrders: 0,
    completeOrders: 0,
    totalOrderQty: 0,
    totalPdiScanned: 0,
  });

  const [selectedOrderCol, setSelectedOrderCol] = useState<string>("");
  const [selectedPid2, setSelectedPid2] = useState<string>("");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    "all" | "pending" | "complete"
  >("all");
  const [itemSearch, setItemSearch] = useState("");
  const [scanScope, setScanScope] = useState<"selected_pid" | "all_order">(
    "selected_pid"
  );

  const [scanMode, setScanMode] = useState<"single" | "multi">("single");
  const [singleInput, setSingleInput] = useState("");
  const [multiInput, setMultiInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [purging, setPurging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<PdiScanOutcome[]>([]);

  const singleInputRef = useRef<HTMLInputElement>(null);

  const loadPdiData = useCallback(
    async (targetOrderCol?: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        const col = targetOrderCol ?? selectedOrderCol;
        if (col) params.set("orderCol", col);
        const res = await fetch(`/api/pdi?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load PDI data");

        const loadedOrders: PdiOrderSummary[] = data.orders || [];
        setOrders(loadedOrders);
        setTotals(
          data.totals || {
            totalOrders: 0,
            completeOrders: 0,
            totalOrderQty: 0,
            totalPdiScanned: 0,
          }
        );

        let activeCol = col;
        if (
          loadedOrders.length > 0 &&
          (!activeCol || !loadedOrders.some((o) => o.colLetter === activeCol))
        ) {
          activeCol = loadedOrders[0].colLetter;
          setSelectedOrderCol(activeCol);
          // Fetch scans for the newly chosen default order
          const scanRes = await fetch(
            `/api/pdi?orderCol=${encodeURIComponent(activeCol)}`,
            { cache: "no-store" }
          );
          const scanData = await scanRes.json();
          if (scanRes.ok) {
            setScans(scanData.scans || []);
          }
        } else {
          setScans(data.scans || []);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load PDI data"
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedOrderCol]
  );

  useEffect(() => {
    loadPdiData(selectedOrderCol || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter === "complete" && !o.isComplete) return false;
      if (orderStatusFilter === "pending" && o.isComplete) return false;
      if (!q) return true;
      if (o.orderName.toLowerCase().includes(q)) return true;
      if (o.orderNo.toLowerCase().includes(q)) return true;
      if (o.colLetter.toLowerCase().includes(q)) return true;
      return o.items.some(
        (it) =>
          it.pid2.toLowerCase().includes(q) ||
          it.tyreName.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.colLetter === selectedOrderCol) || null,
    [orders, selectedOrderCol]
  );

  // Ensure selectedPid2 stays valid for the active order
  useEffect(() => {
    if (!selectedOrder || selectedOrder.items.length === 0) {
      setSelectedPid2("");
      return;
    }
    const stillValid = selectedOrder.items.some(
      (it) => it.pid2.trim().toUpperCase() === selectedPid2.trim().toUpperCase()
    );
    if (!stillValid) {
      const firstPending = selectedOrder.items.find(
        (it) => it.pdiCount < it.qty
      );
      setSelectedPid2(
        (firstPending || selectedOrder.items[0]).pid2.trim().toUpperCase()
      );
    }
  }, [selectedOrder, selectedPid2]);

  const selectedPidItem = useMemo(() => {
    if (!selectedOrder || !selectedPid2) return null;
    return (
      selectedOrder.items.find(
        (it) => it.pid2.trim().toUpperCase() === selectedPid2.trim().toUpperCase()
      ) || null
    );
  }, [selectedOrder, selectedPid2]);

  const nextIncompletePid = useMemo(() => {
    if (!selectedOrder) return null;
    return (
      selectedOrder.items.find(
        (it) =>
          it.pdiCount < it.qty &&
          it.pid2.trim().toUpperCase() !== selectedPid2.trim().toUpperCase()
      ) || null
    );
  }, [selectedOrder, selectedPid2]);

  const filteredOrderItems = useMemo(() => {
    if (!selectedOrder) return [];
    const q = itemSearch.trim().toLowerCase();
    if (!q) return selectedOrder.items;
    return selectedOrder.items.filter(
      (it) =>
        it.pid2.toLowerCase().includes(q) ||
        it.tyreName.toLowerCase().includes(q)
    );
  }, [selectedOrder, itemSearch]);

  const visibleScans = useMemo(() => {
    if (scanScope === "all_order" || !selectedPid2) return scans;
    return scans.filter(
      (s) => s.pid2.trim().toUpperCase() === selectedPid2.trim().toUpperCase()
    );
  }, [scans, scanScope, selectedPid2]);

  const locationCheckStats = useMemo(() => {
    const matched = scans.filter((s) => s.locationStatus === "matched");
    const mismatched = scans.filter((s) => s.locationStatus === "mismatch");
    const notInLocation = scans.filter(
      (s) => !s.locationStatus || s.locationStatus === "not_in_location"
    );
    const nonMatchingOrderAll = scans.filter(
      (s) => s.locationStatus !== "matched"
    );
    return {
      matchedCount: matched.length,
      mismatchCount: mismatched.length,
      notInLocationCount: notInLocation.length,
      nonMatchingOrderAll,
    };
  }, [scans]);

  async function handleSelectOrder(colLetter: string) {
    setSelectedOrderCol(colLetter);
    setSelectedPid2("");
    setOutcomes([]);
    setItemSearch("");
    await loadPdiData(colLetter);
  }

  function handleSelectPid2(pid2: string) {
    setSelectedPid2(pid2.trim().toUpperCase());
    setOutcomes([]);
    setTimeout(() => {
      singleInputRef.current?.focus();
    }, 30);
  }

  async function submitBarcodes(payload: string) {
    if (!selectedOrder || !selectedPid2 || !payload.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/pdi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderCol: selectedOrder.colLetter,
          pid2: selectedPid2,
          barcodes: payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "PDI scan failed");

      setOutcomes(data.outcomes || []);
      await loadPdiData(selectedOrder.colLetter);
      onPdiChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "PDI scan failed");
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

  async function handleDeleteScan(barcode: string) {
    if (readOnly) return;
    try {
      const res = await fetch("/api/pdi", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      await loadPdiData(selectedOrderCol);
      onPdiChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleClearOrderPdi() {
    if (readOnly || !selectedOrder) return;
    if (
      !window.confirm(
        `Clear all ${selectedOrder.pdiTotal} PDI scanned tyres for "${selectedOrder.orderName}"?`
      )
    ) {
      return;
    }
    try {
      const res = await fetch("/api/pdi", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderCol: selectedOrder.colLetter,
          clearOrder: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to clear order PDI");
      setOutcomes([]);
      await loadPdiData(selectedOrder.colLetter);
      onPdiChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Clear failed");
    }
  }

  async function handleRemoveCompletePurge(targetPid2?: string) {
    if (!canDeleteCompletePdi || !selectedOrder) return;
    const label = targetPid2
      ? `COMPLETE PID2 "${targetPid2}" in "${selectedOrder.orderName}"`
      : `COMPLETE order "${selectedOrder.orderName}"`;
    if (
      !window.confirm(
        `Delete ${label} from READY TO PDI AND permanently remove all its barcodes from FGS, LOCATION, GT MERGE, and OUT across the entire system?`
      )
    ) {
      return;
    }

    setPurging(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/pdi", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderCol: selectedOrder.colLetter,
          ...(targetPid2 ? { pid2: targetPid2 } : {}),
          removeComplete: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to purge completed PDI barcodes");
      }

      const d = data.deletedByCollection || {};
      setOutcomes([]);
      setStatusMsg(
        `Removed ${data.purgedBarcodesCount || 0} completed PDI barcode(s) across system (PDI: ${
          d.pdi || 0
        }, FGS: ${d.fgs || 0}, Location: ${d.location || 0}, GT: ${
          d.gt || 0
        }, OUT: ${d.out || 0}).`
      );
      await loadPdiData(selectedOrder.colLetter);
      onPdiChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Purge failed");
    } finally {
      setPurging(false);
    }
  }

  async function handleDownloadExcel() {
    if (!selectedOrder) return;
    setExporting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/pdi/export?orderCol=${encodeURIComponent(selectedOrder.colLetter)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Failed to export Excel file");
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="([^"]+)"/i);
      const filename =
        match?.[1] ||
        `PDI-${selectedOrder.orderNo || selectedOrder.colLetter}.xlsx`;

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to download Excel"
      );
    } finally {
      setExporting(false);
    }
  }

  const orderRemaining = selectedOrder
    ? Math.max(0, selectedOrder.orderQty - selectedOrder.pdiTotal)
    : 0;
  const pidRemaining = selectedPidItem
    ? Math.max(0, selectedPidItem.qty - selectedPidItem.pdiCount)
    : 0;
  const isPidComplete =
    Boolean(selectedPidItem) &&
    selectedPidItem!.qty > 0 &&
    selectedPidItem!.pdiCount >= selectedPidItem!.qty;

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Available Orders
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {fmtNum(totals.totalOrders)}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Layers className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              PDI Complete Orders
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {fmtNum(totals.completeOrders)}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <PackageCheck className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Orders Qty
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {fmtNum(totals.totalOrderQty)}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <ClipboardCheck className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total PDI Scanned
            </p>
            <p className="mt-1 text-2xl font-bold text-cyan-600 dark:text-cyan-400 tabular-nums">
              {fmtNum(totals.totalPdiScanned)}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
            <Barcode className="h-5 w-5" />
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Available Orders */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col max-h-[840px]">
          <div className="p-4 border-b border-slate-200/70 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Available Orders ({filteredOrders.length})
              </h2>
              <button
                type="button"
                onClick={() => loadPdiData(selectedOrderCol || undefined)}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3 w-3 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order name, WO no, or PID2..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(["all", "pending", "complete"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderStatusFilter(st)}
                  className={`flex-1 rounded-lg py-1.5 text-[11px] font-semibold uppercase tracking-wide cursor-pointer transition-colors ${
                    orderStatusFilter === st
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {filteredOrders.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching orders found.
              </div>
            ) : (
              filteredOrders.map((order) => {
                const active = order.colLetter === selectedOrderCol;
                const pct =
                  order.orderQty > 0
                    ? Math.min(
                        100,
                        Math.round((order.pdiTotal / order.orderQty) * 100)
                      )
                    : 0;
                return (
                  <button
                    key={order.colLetter}
                    type="button"
                    onClick={() => handleSelectOrder(order.colLetter)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active
                        ? "bg-indigo-50/90 dark:bg-indigo-950/50 border-l-4 border-indigo-600"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-4 border-transparent"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                          {order.colLetter}
                        </span>
                        {order.orderNo && (
                          <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                            {order.orderNo}
                          </span>
                        )}
                      </div>
                      {order.isComplete ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          COMPLETE
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 dark:bg-amber-950/80 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                          {fmtNum(order.pdiTotal)} / {fmtNum(order.orderQty)}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                      {order.orderName}
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{order.items.length} PID2s</span>
                      <span className="tabular-nums font-semibold">
                        Order Qty: {fmtNum(order.orderQty)} · {pct}%
                      </span>
                    </div>

                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          order.isComplete ? "bg-emerald-500" : "bg-indigo-500"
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

        {/* Right Column: Order Summary, PID2 Selector & Scanner */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedOrder ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Select an order from the left panel to start PDI scanning.
            </div>
          ) : (
            <>
              {/* Order Header & Top Totals + Excel Download */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-indigo-100 dark:bg-indigo-950 px-2 py-0.5 text-[11px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                        Col {selectedOrder.colLetter}
                      </span>
                      {selectedOrder.orderNo && (
                        <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          WO: {selectedOrder.orderNo}
                        </span>
                      )}
                      {selectedOrder.isComplete ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/30">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          ORDER PDI COMPLETE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 ring-1 ring-inset ring-amber-500/30">
                          IN PROGRESS
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">
                      {selectedOrder.orderName}
                    </h3>
                  </div>

                  {/* Export Excel & Clear */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadExcel}
                      disabled={exporting}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 cursor-pointer transition-all"
                    >
                      <Download className="h-4 w-4" />
                      {exporting
                        ? "Generating Excel..."
                        : "Download PID Excel (.xlsx)"}
                    </button>

                    {canDeleteCompletePdi &&
                      selectedOrder.isComplete &&
                      selectedOrder.pdiTotal > 0 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCompletePurge()}
                          disabled={purging}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-500 disabled:opacity-60 cursor-pointer transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {purging
                            ? "Removing..."
                            : "Delete Complete & Purge Barcodes"}
                        </button>
                      )}

                    {!readOnly && selectedOrder.pdiTotal > 0 && (
                      <button
                        type="button"
                        onClick={handleClearOrderPdi}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Clear Order
                      </button>
                    )}
                  </div>
                </div>

                {/* Order Totals Strip */}
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/40 px-3.5 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-sky-300">
                      Total Order Qty
                    </div>
                    <div className="mt-0.5 text-xl font-extrabold text-blue-900 dark:text-sky-200 tabular-nums">
                      {fmtNum(selectedOrder.orderQty)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      PDI Scanned
                    </div>
                    <div className="mt-0.5 text-xl font-extrabold text-emerald-900 dark:text-emerald-200 tabular-nums">
                      {fmtNum(selectedOrder.pdiTotal)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      Balance Needed
                    </div>
                    <div className="mt-0.5 text-xl font-extrabold text-amber-900 dark:text-amber-200 tabular-nums">
                      {fmtNum(orderRemaining)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      PID2 Items
                    </div>
                    <div className="mt-0.5 text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {
                        selectedOrder.items.filter(
                          (it) => it.qty > 0 && it.pdiCount >= it.qty
                        ).length
                      }{" "}
                      / {selectedOrder.items.length}
                    </div>
                  </div>
                </div>
              </div>

              {/* PID2 Summary & Click-to-Select Table */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      1. Select PID2 &amp; Order Summary
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Click any PID2 row below to lock the scanner to that PID2 only.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Filter PID2 or tyre name..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="max-h-72 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase tracking-wider sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold w-10">#</th>
                        <th className="px-3 py-2.5 font-semibold">PID2</th>
                        <th className="px-3 py-2.5 font-semibold">Tyre Name</th>
                        <th className="px-3 py-2.5 font-bold text-right">
                          Order Qty
                        </th>
                        <th className="px-3 py-2.5 font-bold text-right">
                          Scanned
                        </th>
                        <th className="px-3 py-2.5 font-bold text-right">
                          Balance
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-center">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredOrderItems.map((item, idx) => {
                        const pidKey = item.pid2.trim().toUpperCase();
                        const isSelected =
                          pidKey === selectedPid2.trim().toUpperCase();
                        const done = item.qty > 0 && item.pdiCount >= item.qty;
                        const rem = Math.max(0, item.qty - item.pdiCount);

                        return (
                          <tr
                            key={`${selectedOrder.colLetter}-${item.pid2}-${idx}`}
                            onClick={() => handleSelectPid2(item.pid2)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? "bg-indigo-50 dark:bg-indigo-950/60 ring-1 ring-inset ring-indigo-500/40"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                            }`}
                          >
                            <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2.5 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span>{item.pid2}</span>
                                {isSelected && (
                                  <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                                    Active
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-slate-800 dark:text-slate-200">
                              {item.tyreName}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold tabular-nums text-blue-700 dark:text-sky-300">
                              {fmtNum(item.qty)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                              {fmtNum(item.pdiCount)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold tabular-nums text-amber-700 dark:text-amber-300">
                              {fmtNum(rem)}
                            </td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {done ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                    <CheckCircle2 className="h-3 w-3" />
                                    COMPLETE
                                  </span>
                                ) : (
                                  <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                    PENDING
                                  </span>
                                )}
                                {canDeleteCompletePdi &&
                                  done &&
                                  item.pdiCount > 0 && (
                                    <button
                                      type="button"
                                      disabled={purging}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleRemoveCompletePurge(item.pid2);
                                      }}
                                      title={`Delete completed ${item.pid2} and purge barcodes from all tabs`}
                                      className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                      Remove
                                    </button>
                                  )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Active PID2 Scanner Panel */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        2. Scan Tyres for Selected PID2
                      </h4>
                      {selectedPidItem && (
                        <span className="rounded-lg bg-indigo-600 px-2.5 py-0.5 text-xs font-mono font-bold text-white">
                          {selectedPidItem.pid2}
                        </span>
                      )}
                    </div>
                    {selectedPidItem && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {selectedPidItem.tyreName} &middot;{" "}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          Scanned {fmtNum(selectedPidItem.pdiCount)} /{" "}
                          {fmtNum(selectedPidItem.qty)}
                        </strong>{" "}
                        ({fmtNum(pidRemaining)} remaining)
                      </p>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setScanMode("single")}
                        className={`rounded-lg px-3 py-1 cursor-pointer transition-colors ${
                          scanMode === "single"
                            ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-300 shadow-xs"
                            : "text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        Single Scan
                      </button>
                      <button
                        type="button"
                        onClick={() => setScanMode("multi")}
                        className={`rounded-lg px-3 py-1 cursor-pointer transition-colors ${
                          scanMode === "multi"
                            ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-300 shadow-xs"
                            : "text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        Multi / Batch
                      </button>
                    </div>
                  )}
                </div>

                {isPidComplete && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {selectedPidItem?.pid2} is COMPLETE (
                        {selectedPidItem?.pdiCount} / {selectedPidItem?.qty})!
                      </span>
                    </div>
                    {nextIncompletePid && (
                      <button
                        type="button"
                        onClick={() => handleSelectPid2(nextIncompletePid.pid2)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        Next PID2: {nextIncompletePid.pid2}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {readOnly ? (
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    <Lock className="h-4 w-4" />
                    <span>
                      View-only account: PDI scanning is disabled for your role.
                    </span>
                  </div>
                ) : !selectedPidItem ? null : scanMode === "single" ? (
                  <form
                    onSubmit={handleSingleSubmit}
                    className="flex flex-col sm:flex-row gap-2.5"
                  >
                    <div className="relative flex-1">
                      <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-indigo-500" />
                      <input
                        ref={singleInputRef}
                        type="text"
                        value={singleInput}
                        onChange={(e) => setSingleInput(e.target.value)}
                        disabled={submitting || isPidComplete}
                        placeholder={
                          isPidComplete
                            ? `${selectedPidItem.pid2} is already complete — select another PID2`
                            : `Scan ${selectedPidItem.pid2} barcode and press Enter...`
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || !singleInput.trim() || isPidComplete}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                    >
                      <Barcode className="h-4 w-4" />
                      {submitting ? "Scanning..." : "Scan"}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleMultiSubmit} className="space-y-2.5">
                    <textarea
                      rows={4}
                      value={multiInput}
                      onChange={(e) => setMultiInput(e.target.value)}
                      disabled={submitting || isPidComplete}
                      placeholder={`Paste multiple ${selectedPidItem.pid2} barcodes (one per line or comma-separated)...`}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submitting || !multiInput.trim() || isPidComplete}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                      >
                        <Barcode className="h-4 w-4" />
                        {submitting ? "Processing..." : "Submit Batch"}
                      </button>
                    </div>
                  </form>
                )}

                {/* Scan Outcomes */}
                {outcomes.length > 0 && (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {outcomes.map((out, i) => {
                      const isOk = out.result === "scanned";
                      const isLocMismatch =
                        isOk && out.locationStatus === "mismatch";
                      const isNotInLoc =
                        isOk && out.locationStatus === "not_in_location";
                      const isDup = out.result === "duplicate";
                      return (
                        <div
                          key={`${out.barcode}-${i}`}
                          className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs border ${
                            isLocMismatch
                              ? "bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200"
                              : isNotInLoc
                              ? "bg-cyan-50 dark:bg-cyan-950/40 border-cyan-200 dark:border-cyan-800/60 text-cyan-900 dark:text-cyan-200"
                              : isOk
                              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200"
                              : isDup
                              ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200"
                              : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60 text-red-800 dark:text-red-200"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isLocMismatch ? (
                              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                            ) : isOk ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0" />
                            ) : isDup ? (
                              <CopyCheck className="h-4 w-4 shrink-0" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                            )}
                            <span className="font-mono font-bold shrink-0">
                              {out.barcode}
                            </span>
                            <span className="truncate">{out.message}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* LOCATION Order Check — Separate Mismatch & Not-Scanned Panel */}
              {scans.length > 0 && (
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          LOCATION Order Check (Selected Order vs LOCATION)
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Checks whether scanned tyres were assigned to{" "}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {selectedOrder.orderName}
                          </strong>{" "}
                          in LOCATION. Non-matching &amp; un-scanned barcodes are listed separately below.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2.5 py-1 text-emerald-700 dark:text-emerald-300 tabular-nums">
                        Same Order: {fmtNum(locationCheckStats.matchedCount)}
                      </span>
                      <span className="rounded-full bg-rose-100 dark:bg-rose-950/80 px-2.5 py-1 text-rose-700 dark:text-rose-300 tabular-nums">
                        Different Order: {fmtNum(locationCheckStats.mismatchCount)}
                      </span>
                      <span className="rounded-full bg-amber-100 dark:bg-amber-950/80 px-2.5 py-1 text-amber-800 dark:text-amber-300 tabular-nums">
                        Not in LOCATION:{" "}
                        {fmtNum(locationCheckStats.notInLocationCount)}
                      </span>
                    </div>
                  </div>

                  {locationCheckStats.nonMatchingOrderAll.length === 0 ? (
                    <div className="px-4 py-3.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      All {fmtNum(scans.length)} scanned tyres in this order match LOCATION for &ldquo;{selectedOrder.orderName}&rdquo;!
                    </div>
                  ) : (
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-rose-50/80 dark:bg-rose-950/30 text-slate-700 dark:text-slate-300 uppercase tracking-wider sticky top-0 z-10 border-b border-rose-200/80 dark:border-rose-900/50">
                          <tr>
                            <th className="px-3 py-2 font-semibold w-10">#</th>
                            <th className="px-3 py-2 font-semibold">
                              Barcode (Not Matching)
                            </th>
                            <th className="px-3 py-2 font-semibold">PID2</th>
                            <th className="px-3 py-2 font-semibold">
                              LOCATION Rack
                            </th>
                            <th className="px-3 py-2 font-semibold">
                              Scanned Order in LOCATION
                            </th>
                            <th className="px-3 py-2 font-semibold text-center">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {locationCheckStats.nonMatchingOrderAll.map(
                            (scan, idx) => {
                              const isMismatch =
                                scan.locationStatus === "mismatch";
                              return (
                                <tr
                                  key={`loc-diff-${scan.barcode}`}
                                  className={
                                    isMismatch
                                      ? "bg-rose-50/30 dark:bg-rose-950/10"
                                      : "bg-amber-50/30 dark:bg-amber-950/10"
                                  }
                                >
                                  <td className="px-3 py-2 text-slate-500 dark:text-slate-400 tabular-nums">
                                    {idx + 1}
                                  </td>
                                  <td className="px-3 py-2 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                    {scan.barcode}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                    {scan.pid2}
                                  </td>
                                  <td className="px-3 py-2 font-mono font-semibold text-teal-700 dark:text-teal-300 whitespace-nowrap">
                                    {scan.locationRack || "-"}
                                  </td>
                                  <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                                    {isMismatch ? (
                                      <span className="text-rose-700 dark:text-rose-300 font-semibold">
                                        {scan.locationOrderName ||
                                          "(No Order Assigned)"}
                                      </span>
                                    ) : (
                                      <span className="text-amber-700 dark:text-amber-300 italic">
                                        Not scanned in LOCATION
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-center whitespace-nowrap">
                                    {isMismatch ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-950/80 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                        <AlertTriangle className="h-3 w-3" />
                                        Different Order
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center rounded-full bg-amber-100 dark:bg-amber-950/80 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                        Not Scanned in LOCATION
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            }
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Scanned Barcodes Table */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Scanned Serials ({visibleScans.length})
                  </h4>

                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setScanScope("selected_pid")}
                      className={`rounded-lg px-3 py-1 cursor-pointer transition-colors ${
                        scanScope === "selected_pid"
                          ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-300 shadow-xs"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      Selected PID2 ({selectedPidItem?.pdiCount || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setScanScope("all_order")}
                      className={`rounded-lg px-3 py-1 cursor-pointer transition-colors ${
                        scanScope === "all_order"
                          ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-300 shadow-xs"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      All Order Scans ({scans.length})
                    </button>
                  </div>
                </div>

                <div className="max-h-80 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase tracking-wider sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold w-10">#</th>
                        <th className="px-3 py-2.5 font-semibold">Serial Number</th>
                        <th className="px-3 py-2.5 font-semibold">PID2</th>
                        <th className="px-3 py-2.5 font-semibold">Stencil</th>
                        <th className="px-3 py-2.5 font-semibold text-center">
                          Grade
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-center">
                          FGS
                        </th>
                        <th className="px-3 py-2.5 font-semibold">
                          LOCATION Check
                        </th>
                        <th className="px-3 py-2.5 font-semibold">Scanned At</th>
                        <th className="px-3 py-2.5 font-semibold">By</th>
                        {!readOnly && (
                          <th className="px-3 py-2.5 font-semibold text-right">
                            Action
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {visibleScans.length === 0 ? (
                        <tr>
                          <td
                            colSpan={readOnly ? 9 : 10}
                            className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                          >
                            No tyres scanned yet for this selection.
                          </td>
                        </tr>
                      ) : (
                        visibleScans.map((scan, idx) => (
                          <tr
                            key={scan.barcode}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-3 py-2 text-slate-500 dark:text-slate-400 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                              {scan.barcode}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {scan.pid2}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {scan.stencilNo || "-"}
                            </td>
                            <td className="px-3 py-2 text-center font-bold text-slate-800 dark:text-slate-200">
                              {scan.grade || "-"}
                            </td>
                            <td className="px-3 py-2 text-center whitespace-nowrap">
                              {scan.inFgs ? (
                                <span className="rounded-full bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  In FGS
                                </span>
                              ) : (
                                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                  No FGS
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              {scan.locationStatus === "matched" ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  Same Order ({scan.locationRack || "-"})
                                </span>
                              ) : scan.locationStatus === "mismatch" ? (
                                <span
                                  title={`LOCATION Order: ${
                                    scan.locationOrderName || "None"
                                  }`}
                                  className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-950/80 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300"
                                >
                                  {scan.locationOrderName || "Other Order"} (
                                  {scan.locationRack || "-"})
                                </span>
                              ) : (
                                <span className="rounded-full bg-amber-100 dark:bg-amber-950/80 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                  Not in LOCATION
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {formatSriLankaTime(scan.scannedAt)}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {scan.scannedBy || "-"}
                            </td>
                            {!readOnly && (
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteScan(scan.barcode)}
                                  title="Remove scan"
                                  className="inline-flex items-center rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/60 dark:hover:text-red-400 cursor-pointer"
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
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
