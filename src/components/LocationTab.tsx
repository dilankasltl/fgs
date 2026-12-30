"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MapPin,
  ChevronLeft,
  ChevronRight,
  Trash2,
  RefreshCw,
  Printer,
  Maximize2,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Barcode,
  PackageCheck,
  X,
  ArrowRightLeft,
  Layers,
  Lock,
} from "lucide-react";
import {
  ALL_LOCATIONS,
  getLocationsForSection,
  isWipLocation,
} from "@/lib/locations";
import { parseBarcodeInput } from "@/lib/barcode";
import type {
  LocationPreviewItem,
  LocationScanOutcome,
} from "@/app/api/locations/route";

interface LocationStoredRow {
  barcode: string;
  pid2: string;
  tyreName: string;
  location: string;
  orderName: string;
  scannedAt: string;
  scannedBy?: string;
}

interface LiveOrderLite {
  colLetter: string;
  colIndex: number;
  orderNo: string;
  orderName: string;
  items: Array<{ pid2: string; qty: number }>;
}

interface QueuedLocationItem extends LocationPreviewItem {
  addedAt: number;
}

interface LocationTabProps {
  readOnly?: boolean;
  onLocationChanged?: () => void;
}

const SECTIONS: Array<"A" | "B" | "C" | "WIP"> = ["A", "B", "C", "WIP"];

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

export default function LocationTab({
  readOnly = false,
  onLocationChanged,
}: LocationTabProps) {
  const [selectedLocation, setSelectedLocation] = useState<string>("A-1-1");
  const [locationCounts, setLocationCounts] = useState<Record<string, number>>({});
  const [totalItems, setTotalItems] = useState(0);
  const [occupiedCount, setOccupiedCount] = useState(0);
  const [items, setItems] = useState<LocationStoredRow[]>([]);
  const [liveOrders, setLiveOrders] = useState<LiveOrderLite[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Scanner & Pending Queue state
  const [scanMode, setScanMode] = useState<"single" | "multi">("single");
  const [singleInput, setSingleInput] = useState("");
  const [multiInput, setMultiInput] = useState("");
  const [checkingPreview, setCheckingPreview] = useState(false);
  const [queue, setQueue] = useState<QueuedLocationItem[]>([]);
  const [lastPreview, setLastPreview] = useState<LocationPreviewItem | null>(null);
  const [outcomes, setOutcomes] = useState<LocationScanOutcome[]>([]);
  const [saving, setSaving] = useState(false);

  // Modals
  const [expandedSection, setExpandedSection] = useState<
    "A" | "B" | "C" | "WIP" | null
  >(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [selectedOrderOption, setSelectedOrderOption] = useState<string>("");
  const [customOrderName, setCustomOrderName] = useState<string>("");

  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printAllItems, setPrintAllItems] = useState<LocationStoredRow[]>([]);
  const [loadingPrint, setLoadingPrint] = useState(false);
  const [printFilterLocation, setPrintFilterLocation] = useState<string>("All");
  const [printFilterOrder, setPrintFilterOrder] = useState<string>("All");

  const singleInputRef = useRef<HTMLInputElement>(null);
  const customOrderInputRef = useRef<HTMLInputElement>(null);

  const loadLocationData = useCallback(
    async (loc: string, q: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (q.trim()) {
          params.set("location", "ALL");
          params.set("q", q.trim());
        } else {
          params.set("location", loc);
        }
        const res = await fetch(`/api/locations?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load location data.");
        }
        setLocationCounts(data.locationCounts || {});
        setTotalItems(data.totalItems || 0);
        setOccupiedCount(data.occupiedCount || 0);
        setItems(data.items || []);
        setLiveOrders(data.liveOrders || []);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load location data."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLocationData(selectedLocation, searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [selectedLocation, searchQuery, loadLocationData]);

  const currentLocIndex = ALL_LOCATIONS.indexOf(selectedLocation);
  const currentLocItemCount = locationCounts[selectedLocation] || 0;

  function goPrevLocation() {
    if (currentLocIndex > 0) {
      setSelectedLocation(ALL_LOCATIONS[currentLocIndex - 1]);
    }
  }

  function goNextLocation() {
    if (currentLocIndex >= 0 && currentLocIndex < ALL_LOCATIONS.length - 1) {
      setSelectedLocation(ALL_LOCATIONS[currentLocIndex + 1]);
    }
  }

  async function addBarcodesToQueue(rawText: string) {
    if (readOnly) return;
    const barcodes = parseBarcodeInput(rawText);
    if (barcodes.length === 0) return;

    setCheckingPreview(true);
    setErrorMsg(null);
    setOutcomes([]);

    try {
      const existingQueuedSet = new Set(queue.map((qItem) => qItem.barcode));
      const newBarcodes = barcodes.filter((b) => !existingQueuedSet.has(b));
      const alreadyQueuedOutcomes: LocationScanOutcome[] = barcodes
        .filter((b) => existingQueuedSet.has(b))
        .map((b) => ({
          barcode: b,
          pid2: "",
          tyreName: "",
          location: selectedLocation,
          orderName: "",
          previousLocation: null,
          result: "duplicate",
          message: "Already in current pending scan queue.",
        }));

      if (newBarcodes.length === 0) {
        setOutcomes(alreadyQueuedOutcomes);
        return;
      }

      const params = new URLSearchParams({
        preview: newBarcodes.join(","),
        targetLocation: selectedLocation,
      });
      const res = await fetch(`/api/locations?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to look up scanned barcodes.");
      }

      const previews: LocationPreviewItem[] = data.previews || [];
      const toQueue: QueuedLocationItem[] = [];
      const immediateOutcomes: LocationScanOutcome[] = [...alreadyQueuedOutcomes];
      let latestValid: LocationPreviewItem | null = null;

      for (const p of previews) {
        if (!p.found) {
          immediateOutcomes.push({
            barcode: p.barcode,
            pid2: p.pid2,
            tyreName: "",
            location: selectedLocation,
            orderName: "",
            previousLocation: p.existingLocation,
            result: "unknown_pid",
            message: `PID2 "${p.pid2}" not found in ORDER BALANCE.`,
          });
          continue;
        }

        if (p.existingLocation && !p.isWipMove) {
          immediateOutcomes.push({
            barcode: p.barcode,
            pid2: p.pid2,
            tyreName: p.tyreName,
            location: selectedLocation,
            orderName: p.existingOrderName || "",
            previousLocation: p.existingLocation,
            result: "duplicate",
            message: `Already stored in ${p.existingLocation}${
              p.existingOrderName ? ` (${p.existingOrderName})` : ""
            }.`,
          });
          continue;
        }

        latestValid = p;
        toQueue.push({ ...p, addedAt: Date.now() });
      }

      if (latestValid) {
        setLastPreview(latestValid);
      } else if (previews.length > 0) {
        setLastPreview(previews[previews.length - 1]);
      }

      if (toQueue.length > 0) {
        setQueue((prev) => [...toQueue, ...prev]);
      }
      if (immediateOutcomes.length > 0) {
        setOutcomes(immediateOutcomes);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to verify barcodes."
      );
    } finally {
      setCheckingPreview(false);
    }
  }

  async function handleSingleScanKeyDown(
    e: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const val = singleInput.trim();
    if (!val) return;
    setSingleInput("");
    await addBarcodesToQueue(val);
    singleInputRef.current?.focus();
  }

  async function handleMultiQueueSubmit() {
    const val = multiInput.trim();
    if (!val) return;
    setMultiInput("");
    await addBarcodesToQueue(val);
  }

  // Compute available orders matching the tyres currently in the pending queue
  const queueOrderChoices = useMemo(() => {
    const queuePids = new Set(queue.map((q) => q.pid2.trim().toUpperCase()));
    const matchedOrderScores = new Map<
      string,
      {
        orderName: string;
        orderNo: string;
        colIndex: number;
        matchedQueueItems: number;
        totalOrderQtyForPids: number;
        fromFgsScan: boolean;
      }
    >();

    // Prioritize any order names directly matched via FGS scan allocation
    const fgsSuggestedNames = new Set<string>();
    for (const qItem of queue) {
      if (qItem.fgsOrderName) {
        fgsSuggestedNames.add(qItem.fgsOrderName.trim());
      }
    }

    for (const order of liveOrders) {
      const matchedItems = order.items.filter((it) =>
        queuePids.has(it.pid2.trim().toUpperCase())
      );
      if (matchedItems.length === 0) continue;

      const matchedQueueItems = queue.filter((qItem) =>
        matchedItems.some(
          (mi) => mi.pid2.trim().toUpperCase() === qItem.pid2.trim().toUpperCase()
        )
      ).length;
      const totalOrderQtyForPids = matchedItems.reduce(
        (sum, mi) => sum + (mi.qty || 0),
        0
      );

      const existing = matchedOrderScores.get(order.orderName);
      if (existing) {
        existing.matchedQueueItems = Math.max(
          existing.matchedQueueItems,
          matchedQueueItems
        );
        existing.totalOrderQtyForPids += totalOrderQtyForPids;
      } else {
        matchedOrderScores.set(order.orderName, {
          orderName: order.orderName,
          orderNo: order.orderNo,
          colIndex: order.colIndex,
          matchedQueueItems,
          totalOrderQtyForPids,
          fromFgsScan: fgsSuggestedNames.has(order.orderName),
        });
      }
    }

    const availableForTyres = Array.from(matchedOrderScores.values()).sort(
      (a, b) => {
        if (a.fromFgsScan !== b.fromFgsScan) return a.fromFgsScan ? -1 : 1;
        if (a.matchedQueueItems !== b.matchedQueueItems) {
          return b.matchedQueueItems - a.matchedQueueItems;
        }
        return a.colIndex - b.colIndex;
      }
    );

    const availableNamesSet = new Set(
      availableForTyres.map((o) => o.orderName)
    );
    const otherLiveOrders = liveOrders
      .filter((o) => !availableNamesSet.has(o.orderName))
      .reduce<Array<{ orderName: string; orderNo: string }>>((acc, o) => {
        if (!acc.some((x) => x.orderName === o.orderName)) {
          acc.push({ orderName: o.orderName, orderNo: o.orderNo });
        }
        return acc;
      }, []);

    return { availableForTyres, otherLiveOrders };
  }, [queue, liveOrders]);

  function openSaveOrderModal() {
    if (readOnly || queue.length === 0) return;
    if (queueOrderChoices.availableForTyres.length > 0) {
      setSelectedOrderOption(queueOrderChoices.availableForTyres[0].orderName);
      setCustomOrderName("");
    } else {
      setSelectedOrderOption("__OTHERS__");
      setCustomOrderName("");
      setTimeout(() => customOrderInputRef.current?.focus(), 60);
    }
    setShowOrderModal(true);
  }

  async function confirmSaveLocation() {
    const finalOrderName =
      selectedOrderOption === "__OTHERS__"
        ? customOrderName.trim()
        : selectedOrderOption.trim();

    if (!finalOrderName) {
      setErrorMsg("Please select or type an Order Name.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location: selectedLocation,
          orderName: finalOrderName,
          barcodes: queue.map((q) => q.barcode),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save location barcodes.");
      }

      const saveOutcomes: LocationScanOutcome[] = data.outcomes || [];
      setOutcomes(saveOutcomes);

      const savedOrDupSet = new Set(
        saveOutcomes
          .filter(
            (o) =>
              o.result === "saved" ||
              o.result === "moved_from_wip" ||
              o.result === "duplicate"
          )
          .map((o) => o.barcode)
      );
      setQueue((prev) => prev.filter((q) => !savedOrDupSet.has(q.barcode)));
      setShowOrderModal(false);
      await loadLocationData(selectedLocation, searchQuery);
      onLocationChanged?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save location items."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSingleItem(barcode: string) {
    if (readOnly) return;
    if (!confirm(`Remove ${barcode} from location storage?`)) return;
    try {
      const res = await fetch(
        `/api/locations?barcode=${encodeURIComponent(barcode)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete item");
      await loadLocationData(selectedLocation, searchQuery);
      onLocationChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleClearCurrentLocation() {
    if (readOnly || currentLocItemCount === 0) return;
    if (
      !confirm(
        `Delete ALL ${currentLocItemCount} items stored in location ${selectedLocation}?`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(
        `/api/locations?location=${encodeURIComponent(selectedLocation)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to clear location");
      await loadLocationData(selectedLocation, searchQuery);
      onLocationChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Clear failed");
    }
  }

  async function handleClearSection(section: "A" | "B" | "C" | "WIP") {
    if (readOnly) return;
    if (
      !confirm(
        `WARNING: Clear ALL stored tyres in Section ${section}? This cannot be undone.`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(
        `/api/locations?section=${encodeURIComponent(section)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to clear section");
      await loadLocationData(selectedLocation, searchQuery);
      onLocationChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Clear section failed");
    }
  }

  async function openPrintReport() {
    setPrintFilterLocation(
      (locationCounts[selectedLocation] || 0) > 0 ? selectedLocation : "All"
    );
    setPrintFilterOrder("All");
    setShowPrintModal(true);
    setLoadingPrint(true);
    try {
      const res = await fetch("/api/locations?location=ALL", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load print data");
      }
      setPrintAllItems(data.items || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load print data"
      );
    } finally {
      setLoadingPrint(false);
    }
  }

  // Group items summary by Tyre Name for current displayed list
  const tyreSummaryInLocation = useMemo(() => {
    const counts = new Map<string, { tyreName: string; pid2: string; count: number }>();
    for (const row of items) {
      const key = `${row.pid2}::${row.tyreName}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, {
          tyreName: row.tyreName,
          pid2: row.pid2,
          count: 1,
        });
      }
    }
    return Array.from(counts.values()).sort((a, b) =>
      a.tyreName.localeCompare(b.tyreName)
    );
  }, [items]);

  // Print report cascading filters & tyre count summary
  const printOrderOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of printAllItems) {
      if (
        printFilterLocation === "All" ||
        r.location.toUpperCase() === printFilterLocation.toUpperCase()
      ) {
        if (r.orderName?.trim()) set.add(r.orderName.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [printAllItems, printFilterLocation]);

  useEffect(() => {
    if (
      printFilterOrder !== "All" &&
      !printOrderOptions.includes(printFilterOrder)
    ) {
      setPrintFilterOrder("All");
    }
  }, [printOrderOptions, printFilterOrder]);

  const printTyreSummary = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const r of printAllItems) {
      if (
        printFilterLocation !== "All" &&
        r.location.toUpperCase() !== printFilterLocation.toUpperCase()
      ) {
        continue;
      }
      if (
        printFilterOrder !== "All" &&
        r.orderName.trim() !== printFilterOrder
      ) {
        continue;
      }
      const key = r.tyreName || r.pid2 || "Unknown";
      counts.set(key, (counts.get(key) || 0) + 1);
      total += 1;
    }
    const rows = Array.from(counts.entries())
      .map(([tyreName, count]) => ({ tyreName, count }))
      .sort((a, b) => a.tyreName.localeCompare(b.tyreName));
    return { rows, total };
  }, [printAllItems, printFilterLocation, printFilterOrder]);

  const printTodayStr = useMemo(() => {
    return new Date().toLocaleDateString("en-GB", {
      timeZone: "Asia/Colombo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }, []);

  const hideOnPrint = showPrintModal ? "no-print" : "";

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className={`grid grid-cols-2 gap-3 lg:grid-cols-4 ${hideOnPrint}`}>
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Stored Tyres
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {totalItems.toLocaleString()}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400">
            <Layers className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Occupied Locations
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {occupiedCount}{" "}
              <span className="text-xs font-medium text-slate-400">
                / {ALL_LOCATIONS.length}
              </span>
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <MapPin className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Selected Location
            </p>
            <p className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {selectedLocation}
            </p>
          </div>
          <span className="rounded-xl bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1.5 text-sm font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
            {currentLocItemCount} pcs
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pending Scan Queue
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {queue.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
            <Barcode className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Read-only notice */}
      {readOnly && (
        <div
          className={`flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300 ${hideOnPrint}`}
        >
          <Lock className="h-4 w-4 shrink-0" />
          Read-only View: Location scanning and rack modifications are restricted
          to FGS staff and Admin.
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 ${hideOnPrint}`}
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Location Selector Toolbar */}
      <section
        className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm ${hideOnPrint}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Location:
            </span>
            <button
              type="button"
              onClick={goPrevLocation}
              disabled={currentLocIndex <= 0}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              Prev
            </button>

            <select
              value={selectedLocation}
              onChange={(e) => {
                setSearchQuery("");
                setSelectedLocation(e.target.value);
              }}
              className="rounded-xl border-2 border-indigo-500/70 bg-slate-50 dark:bg-slate-950 px-4 py-2 text-sm font-extrabold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {ALL_LOCATIONS.map((loc) => {
                const cnt = locationCounts[loc] || 0;
                return (
                  <option key={loc} value={loc}>
                    {loc} {cnt > 0 ? `(${cnt})` : ""}
                  </option>
                );
              })}
            </select>

            <button
              type="button"
              onClick={goNextLocation}
              disabled={currentLocIndex >= ALL_LOCATIONS.length - 1}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 dark:bg-indigo-950/70 px-3.5 py-1.5 text-xs font-extrabold text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
              <MapPin className="h-3.5 w-3.5" />
              {selectedLocation} | Items: {currentLocItemCount}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!readOnly && (
              <button
                type="button"
                onClick={handleClearCurrentLocation}
                disabled={currentLocItemCount === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Location
              </button>
            )}

            <button
              type="button"
              onClick={() => loadLocationData(selectedLocation, searchQuery)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={openPrintReport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-sky-500 hover:to-indigo-500 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Report
            </button>
          </div>
        </div>
      </section>

      {/* Storage Locations Overview (Sections A, B, C, WIP) */}
      <section
        className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-3 ${hideOnPrint}`}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <Layers className="h-4 w-4 text-teal-500" />
            Storage Locations Overview (Sections A, B, C & WIP)
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Click any occupied cell to open that location
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {SECTIONS.map((sec) => {
            const secLocs = getLocationsForSection(sec);
            const occupied = secLocs.filter(
              (l) => (locationCounts[l] || 0) > 0
            );
            const secTotalQty = occupied.reduce(
              (sum, l) => sum + (locationCounts[l] || 0),
              0
            );

            return (
              <div
                key={sec}
                className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {sec === "WIP" ? "WIP Locations" : `Section ${sec}`}
                      </span>
                      <span className="rounded-full bg-teal-100 dark:bg-teal-950/80 px-2 py-0.5 text-[11px] font-bold text-teal-700 dark:text-teal-300 tabular-nums">
                        {secTotalQty} pcs
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {occupied.length} / {secLocs.length} occupied
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setExpandedSection(sec)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Maximize2 className="h-3 w-3" />
                      Expand
                    </button>
                    {!readOnly && secTotalQty > 0 && (
                      <button
                        type="button"
                        onClick={() => handleClearSection(sec)}
                        className="rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {occupied.length === 0 ? (
                    <span className="text-xs text-slate-400 dark:text-slate-500 py-2">
                      Empty
                    </span>
                  ) : (
                    occupied.map((loc) => {
                      const isActive = loc === selectedLocation;
                      return (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => {
                            setSearchQuery("");
                            setSelectedLocation(loc);
                          }}
                          className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-all cursor-pointer tabular-nums ${
                            isActive
                              ? "bg-indigo-600 text-white ring-2 ring-indigo-400"
                              : "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300/70 dark:border-emerald-700/60 hover:bg-emerald-200 dark:hover:bg-emerald-900/70"
                          }`}
                        >
                          {loc}: {locationCounts[loc]}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Barcode Scanner & Pending Queue Card */}
      {!readOnly && (
        <section
          className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 ${hideOnPrint}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Barcode className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                Scan Barcodes to Location{" "}
                <span className="rounded-lg bg-indigo-100 dark:bg-indigo-950 px-2.5 py-0.5 text-indigo-700 dark:text-indigo-300 font-extrabold">
                  {selectedLocation}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Barcode left of <code className="font-mono font-bold">L</code>{" "}
                or <code className="font-mono font-bold">M</code> resolves PID2
                and Tyre Name automatically. Click{" "}
                <strong>Save to Location</strong> to pick the Order Name.
              </p>
            </div>

            <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setScanMode("single")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  scanMode === "single"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Single Scan
              </button>
              <button
                type="button"
                onClick={() => setScanMode("multi")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  scanMode === "multi"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Multiple Scan
              </button>
            </div>
          </div>

          {scanMode === "single" ? (
            <div className="flex gap-2">
              <input
                ref={singleInputRef}
                type="text"
                value={singleInput}
                onChange={(e) => setSingleInput(e.target.value)}
                onKeyDown={handleSingleScanKeyDown}
                disabled={checkingPreview}
                placeholder={`Scan or type barcode for ${selectedLocation} & press Enter...`}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-sm font-mono text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                autoFocus
              />
              <button
                type="button"
                disabled={checkingPreview || !singleInput.trim()}
                onClick={async () => {
                  const val = singleInput.trim();
                  if (!val) return;
                  setSingleInput("");
                  await addBarcodesToQueue(val);
                  singleInputRef.current?.focus();
                }}
                className="rounded-xl bg-teal-600 hover:bg-teal-500 px-5 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {checkingPreview ? "Checking..." : "Add Scan"}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <textarea
                rows={4}
                value={multiInput}
                onChange={(e) => setMultiInput(e.target.value)}
                placeholder="Paste or scan multiple barcodes (one per line, or separated by commas)..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-sm font-mono text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {multiInput.trim()
                    ? `${parseBarcodeInput(multiInput).length} unique barcodes ready`
                    : "Ready for batch input"}
                </span>
                <button
                  type="button"
                  disabled={checkingPreview || !multiInput.trim()}
                  onClick={handleMultiQueueSubmit}
                  className="rounded-xl bg-teal-600 hover:bg-teal-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {checkingPreview ? "Checking..." : "Add Batch to Queue"}
                </button>
              </div>
            </div>
          )}

          {/* Last Scanned Live Preview Banner */}
          {lastPreview && (
            <div
              className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${
                !lastPreview.found
                  ? "border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200"
                  : lastPreview.existingLocation && !lastPreview.isWipMove
                  ? "border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200"
                  : "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200"
              }`}
            >
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-mono font-bold">
                  {lastPreview.barcode}
                </span>
                <span className="rounded bg-black/10 dark:bg-white/10 px-2 py-0.5 font-mono font-semibold">
                  PID2: {lastPreview.pid2}
                </span>
                <span className="font-extrabold">
                  {lastPreview.tyreName || "Unknown Tyre"}
                </span>
              </div>
              <div className="text-xs font-bold">
                {!lastPreview.found
                  ? "PID2 not in ORDER BALANCE"
                  : lastPreview.isWipMove
                  ? `Will move from ${lastPreview.existingLocation} → ${selectedLocation}`
                  : lastPreview.existingLocation
                  ? `Already stored in ${lastPreview.existingLocation}`
                  : `Queued for ${selectedLocation}`}
              </div>
            </div>
          )}

          {/* Outcome alerts (duplicates / unknowns / save results) */}
          {outcomes.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5 max-h-40 overflow-y-auto">
              {outcomes.map((o, idx) => (
                <div
                  key={`${o.barcode}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg bg-white dark:bg-slate-900 px-3 py-1.5 border border-slate-200/70 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2">
                    {o.result === "saved" && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    )}
                    {o.result === "moved_from_wip" && (
                      <ArrowRightLeft className="h-4 w-4 text-sky-500 shrink-0" />
                    )}
                    {o.result === "duplicate" && (
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                    )}
                    {o.result === "unknown_pid" && (
                      <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                    )}
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {o.barcode}
                    </span>
                    {o.tyreName && (
                      <span className="text-slate-600 dark:text-slate-300">
                        {o.tyreName}
                      </span>
                    )}
                  </div>
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    {o.message}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Pending Queue Table */}
          {queue.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Pending Save Queue ({queue.length} barcodes)
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Clear Queue
                  </button>
                  <button
                    type="button"
                    onClick={openSaveOrderModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-5 py-2 text-xs font-extrabold text-white shadow-sm cursor-pointer"
                  >
                    <PackageCheck className="h-4 w-4" />
                    Save {queue.length} to {selectedLocation}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/70">
                    <tr>
                      <th className="px-3 py-2 text-left font-bold text-slate-500 dark:text-slate-400">
                        #
                      </th>
                      <th className="px-3 py-2 text-left font-bold text-slate-500 dark:text-slate-400">
                        Barcode
                      </th>
                      <th className="px-3 py-2 text-left font-bold text-slate-500 dark:text-slate-400">
                        PID2
                      </th>
                      <th className="px-3 py-2 text-left font-bold text-slate-500 dark:text-slate-400">
                        Tyre Name
                      </th>
                      <th className="px-3 py-2 text-left font-bold text-slate-500 dark:text-slate-400">
                        Available Orders
                      </th>
                      <th className="px-3 py-2 text-center font-bold text-slate-500 dark:text-slate-400">
                        Status
                      </th>
                      <th className="px-3 py-2 text-center font-bold text-slate-500 dark:text-slate-400">
                        Remove
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {queue.map((qItem, idx) => (
                      <tr
                        key={qItem.barcode}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-3 py-2 text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {qItem.barcode}
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          {qItem.pid2}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                          {qItem.tyreName}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                          {qItem.matchingOrders.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {qItem.matchingOrders.slice(0, 3).map((mo) => (
                                <span
                                  key={`${mo.colLetter}-${mo.orderName}`}
                                  className="rounded-md bg-blue-50 dark:bg-blue-950/70 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300"
                                >
                                  {mo.orderName}
                                </span>
                              ))}
                              {qItem.matchingOrders.length > 3 && (
                                <span className="text-[11px] text-slate-400">
                                  +{qItem.matchingOrders.length - 3} more
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">
                              No matching live order
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap">
                          {qItem.isWipMove ? (
                            <span className="rounded-full bg-sky-100 dark:bg-sky-950 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                              Move from {qItem.existingLocation}
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                              Ready
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setQueue((prev) =>
                                prev.filter((x) => x.barcode !== qItem.barcode)
                              )
                            }
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 cursor-pointer"
                            title="Remove from queue"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Stored Items Table + Search */}
      <section
        className={`rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden ${hideOnPrint}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 p-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {searchQuery.trim()
                ? `Search Results Across All Locations (${items.length})`
                : `Stored Tyres in ${selectedLocation} (${items.length})`}
            </h3>
            {tyreSummaryInLocation.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tyreSummaryInLocation.map((ts) => (
                  <span
                    key={`${ts.pid2}-${ts.tyreName}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <span>{ts.tyreName}</span>
                    <span className="rounded bg-indigo-600 px-1.5 py-0.2 text-[10px] font-extrabold text-white tabular-nums">
                      {ts.count}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search barcode, PID2, tyre, order..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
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
                  Scanned Time
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  Location
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  PID2
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  Tyre Name
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  Barcode
                </th>
                <th className="px-3 py-2.5 text-left font-bold text-slate-500 dark:text-slate-400">
                  Order Name
                </th>
                {!readOnly && (
                  <th className="px-3 py-2.5 text-center font-bold text-slate-500 dark:text-slate-400">
                    Delete
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading && items.length === 0 ? (
                <tr>
                  <td
                    colSpan={readOnly ? 7 : 8}
                    className="px-4 py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    Loading location items...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={readOnly ? 7 : 8}
                    className="px-4 py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    {searchQuery.trim()
                      ? "No matching stored barcodes found."
                      : `No items stored in ${selectedLocation} yet.`}
                  </td>
                </tr>
              ) : (
                items.map((row, idx) => (
                  <tr
                    key={`${row.barcode}-${row.location}`}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-3 py-2.5 text-slate-400 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatSriLankaTime(row.scannedAt)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedLocation(row.location);
                        }}
                        className={`rounded-lg px-2 py-0.5 font-extrabold cursor-pointer ${
                          isWipLocation(row.location)
                            ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300"
                            : "bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300"
                        }`}
                      >
                        {row.location}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {row.pid2}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                      {row.tyreName}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.barcode}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-block rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                        {row.orderName}
                      </span>
                    </td>
                    {!readOnly && (
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteSingleItem(row.barcode)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 cursor-pointer"
                          title="Delete item from location"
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

      {/* EXPAND SECTION MODAL */}
      {expandedSection && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 ${hideOnPrint}`}
        >
          <div className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-indigo-600 to-teal-600 px-5 py-4 text-white">
              <h3 className="text-base font-extrabold">
                {expandedSection === "WIP"
                  ? "WIP Locations (WIP1 - WIP10)"
                  : `Section ${expandedSection} — All Locations`}
              </h3>
              <button
                type="button"
                onClick={() => setExpandedSection(null)}
                className="rounded-lg p-1 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-[70vh] overflow-y-auto">
              {getLocationsForSection(expandedSection).map((loc) => {
                const count = locationCounts[loc] || 0;
                const isSelected = loc === selectedLocation;
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedLocation(loc);
                      setExpandedSection(null);
                    }}
                    className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 ring-2 ring-indigo-500/40"
                        : count > 0
                        ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {loc}
                    </div>
                    <div
                      className={`text-xs font-semibold mt-0.5 tabular-nums ${
                        count > 0
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-slate-400"
                      }`}
                    >
                      {count} items
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ORDER NAME SELECTION MODAL (Matching Available Orders + Others Manual Input) */}
      {showOrderModal && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 ${hideOnPrint}`}
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-4 text-white">
              <div>
                <h3 className="text-base font-extrabold">
                  Select Order Name for {selectedLocation}
                </h3>
                <p className="text-xs text-white/85 mt-0.5">
                  Saving {queue.length} scanned tyre(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOrderModal(false)}
                className="rounded-lg p-1 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1 max-h-28 overflow-y-auto">
                <div className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px]">
                  Queued Tyre Sizes:
                </div>
                {Array.from(
                  new Set(queue.map((q) => `${q.pid2} — ${q.tyreName}`))
                ).map((label) => (
                  <div
                    key={label}
                    className="font-semibold text-slate-800 dark:text-slate-200"
                  >
                    • {label}
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Available Order Name:
                </label>
                <select
                  value={selectedOrderOption}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedOrderOption(val);
                    if (val === "__OTHERS__") {
                      setTimeout(() => customOrderInputRef.current?.focus(), 40);
                    }
                  }}
                  className="w-full rounded-xl border-2 border-teal-500/70 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {queueOrderChoices.availableForTyres.length > 0 && (
                    <optgroup label="Available Orders for Scanned Tyre(s)">
                      {queueOrderChoices.availableForTyres.map((o) => (
                        <option key={o.orderName} value={o.orderName}>
                          {o.orderName}
                          {o.orderNo ? ` (${o.orderNo})` : ""} — Qty:{" "}
                          {o.totalOrderQtyForPids}
                          {o.fromFgsScan ? " ★ FGS Matched" : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {queueOrderChoices.otherLiveOrders.length > 0 && (
                    <optgroup label="Other Live Month Orders">
                      {queueOrderChoices.otherLiveOrders.map((o) => (
                        <option key={`other-${o.orderName}`} value={o.orderName}>
                          {o.orderName}
                          {o.orderNo ? ` (${o.orderNo})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  <option value="__OTHERS__">
                    Others (Type Order Name manually)
                  </option>
                </select>
              </div>

              {selectedOrderOption === "__OTHERS__" && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                    Enter Order Name:
                  </label>
                  <input
                    ref={customOrderInputRef}
                    type="text"
                    value={customOrderName}
                    onChange={(e) => setCustomOrderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        confirmSaveLocation();
                      }
                    }}
                    placeholder="Type Order Name here..."
                    className="w-full rounded-xl border-2 border-indigo-500 bg-white dark:bg-slate-950 px-4 py-3 text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOrderModal(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    saving ||
                    (selectedOrderOption === "__OTHERS__"
                      ? !customOrderName.trim()
                      : !selectedOrderOption.trim())
                  }
                  onClick={confirmSaveLocation}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Saving..." : "OK & Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRINT LOCATION & ORDER REPORT MODAL */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block">
          <div className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-4 print:my-0 print:border-none print:shadow-none print:bg-white print:max-w-none print:rounded-none">
            <div className="no-print flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-sky-600 to-indigo-600 px-5 py-4 text-white">
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <Printer className="h-5 w-5" />
                Print Location & Order Report
              </h3>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="rounded-lg p-1 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 print:p-4">
              {/* Filter Toolbar (hidden on print) */}
              <div className="no-print flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Filter by Location:
                    </label>
                    <select
                      value={printFilterLocation}
                      onChange={(e) => setPrintFilterLocation(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-bold text-slate-900 dark:text-white min-w-[180px]"
                    >
                      <option value="All">All Locations</option>
                      {ALL_LOCATIONS.map((loc) => (
                        <option key={`print-${loc}`} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Filter by Order Name:
                    </label>
                    <select
                      value={printFilterOrder}
                      onChange={(e) => setPrintFilterOrder(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-bold text-slate-900 dark:text-white min-w-[220px]"
                    >
                      <option value="All">All Order Names</option>
                      {printOrderOptions.map((ord) => (
                        <option key={`print-ord-${ord}`} value={ord}>
                          {ord}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm cursor-pointer"
                  >
                    <Printer className="h-4 w-4" />
                    PRINT REPORT
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPrintModal(false)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

              {/* Printable Report Body (Large bold Location & Order Name for A4) */}
              <div className="print-section space-y-5">
                <div className="rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 p-5 space-y-3 print:border-slate-800 print:bg-white">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 print:border-slate-300">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      DATE
                    </span>
                    <span className="text-lg font-extrabold text-slate-900 dark:text-white print:text-black">
                      {printTodayStr}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 print:border-slate-300">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      LOCATION
                    </span>
                    <span className="text-4xl font-black tracking-tight text-indigo-700 dark:text-indigo-400 print:text-black">
                      {printFilterLocation === "All"
                        ? "ALL LOCATIONS"
                        : printFilterLocation}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      ORDER NAME
                    </span>
                    <span className="text-3xl font-black tracking-tight text-emerald-700 dark:text-emerald-400 print:text-black">
                      {printFilterOrder === "All"
                        ? "ALL ORDERS"
                        : printFilterOrder}
                    </span>
                  </div>
                </div>

                {loadingPrint ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    Loading location records for report...
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 print:border-slate-800">
                    <table className="min-w-full divide-y divide-slate-300 dark:divide-slate-700 text-sm">
                      <thead className="bg-slate-100 dark:bg-slate-950">
                        <tr>
                          <th className="px-4 py-3 text-left font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 print:text-black">
                            TYRE NAME
                          </th>
                          <th className="w-40 px-4 py-3 text-center font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 print:text-black">
                            COUNT
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {printTyreSummary.rows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={2}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              No matching records found for print
                            </td>
                          </tr>
                        ) : (
                          <>
                            {printTyreSummary.rows.map((r) => (
                              <tr key={r.tyreName}>
                                <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white print:text-black">
                                  {r.tyreName}
                                </td>
                                <td className="px-4 py-2.5 text-center text-lg font-black text-slate-900 dark:text-white tabular-nums print:text-black">
                                  {r.count}
                                </td>
                              </tr>
                            ))}
                            <tr className="bg-slate-100 dark:bg-slate-800/80 print:bg-slate-100">
                              <td className="px-4 py-3 text-base font-black text-slate-900 dark:text-white print:text-black">
                                TOTAL QTY
                              </td>
                              <td className="px-4 py-3 text-center text-2xl font-black text-indigo-700 dark:text-indigo-300 tabular-nums print:text-black">
                                {printTyreSummary.total}
                              </td>
                            </tr>
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
