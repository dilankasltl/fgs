"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Repeat,
  Search,
  Edit3,
  Trash2,
  Save,
  X,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Lock,
  Barcode,
  ArrowRight,
} from "lucide-react";
import { replacePid2InBarcode } from "@/lib/barcode";

interface RebandRecordRow {
  oldBarcode: string;
  oldPid2: string;
  oldTyreName: string;
  newBarcode: string;
  newPid2: string;
  newTyreName: string;
  updatedCollections: string[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

interface CatalogItem {
  pid2: string;
  tyreName: string;
}

interface RebandTabProps {
  readOnly?: boolean;
  onRebandChanged?: () => void;
}

export default function RebandTab({
  readOnly = false,
  onRebandChanged,
}: RebandTabProps) {
  const [records, setRecords] = useState<RebandRecordRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [barcodeInput, setBarcodeInput] = useState("");
  const [newPidInput, setNewPidInput] = useState("");
  const [keepNewPid, setKeepNewPid] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Inline edit state
  const [editingOldBarcode, setEditingOldBarcode] = useState<string | null>(
    null
  );
  const [editNewPid2, setEditNewPid2] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [copiedBarcode, setCopiedBarcode] = useState<string | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const catalogByPid = useMemo(() => {
    const m = new Map<string, CatalogItem>();
    for (const item of catalog) {
      m.set(item.pid2.toUpperCase(), item);
    }
    return m;
  }, [catalog]);

  const loadRebandData = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/reband?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load REBAND data");
      setRecords(data.records || []);
      setTotalCount(data.totalCount || 0);
      setCatalog(data.catalog || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load REBAND data"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadRebandData(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery, loadRebandData]);

  const livePreview = useMemo(() => {
    const rawBc = barcodeInput.trim();
    const rawNew = newPidInput.trim().toUpperCase();
    if (!rawBc) return null;
    const replaced = replacePid2InBarcode(rawBc, rawNew || "NEW-PID2");
    const oldInfo = catalogByPid.get(replaced.oldPid2);
    const newInfo = rawNew ? catalogByPid.get(rawNew) : undefined;
    return {
      ...replaced,
      hasNewPid: Boolean(rawNew),
      oldTyreName: oldInfo?.tyreName || "",
      newTyreName: newInfo?.tyreName || "",
      newPidValid: Boolean(newInfo),
    };
  }, [barcodeInput, newPidInput, catalogByPid]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const bc = barcodeInput.trim();
    const newPid = newPidInput.trim().toUpperCase();
    if (!bc || !newPid) return;

    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/reband", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldBarcode: bc, newPid2: newPid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save REBAND");

      const rec = data.inserted?.[0] as RebandRecordRow | undefined;
      setStatusMsg(
        rec
          ? `Rebanded ${rec.oldBarcode} → ${rec.newBarcode} (${rec.newPid2})`
          : "REBAND saved."
      );
      setBarcodeInput("");
      if (!keepNewPid) {
        setNewPidInput("");
      }
      await loadRebandData(searchQuery);
      onRebandChanged?.();
      barcodeInputRef.current?.focus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save REBAND");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEdit(oldBarcode: string) {
    const cleanNew = editNewPid2.trim().toUpperCase();
    if (!cleanNew) return;
    setSavingEdit(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/reband", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldBarcode, newPid2: cleanNew }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update REBAND");

      setEditingOldBarcode(null);
      setStatusMsg(
        `Updated ${oldBarcode} → ${data.record?.newBarcode} (${cleanNew})`
      );
      await loadRebandData(searchQuery);
      onRebandChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(rec: RebandRecordRow) {
    if (
      !window.confirm(
        `Remove REBAND record "${rec.oldBarcode} → ${rec.newBarcode}"?`
      )
    ) {
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/reband?oldBarcode=${encodeURIComponent(rec.oldBarcode)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");

      setStatusMsg(`Removed REBAND record for ${rec.oldBarcode}.`);
      await loadRebandData(searchQuery);
      onRebandChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed");
    }
  }

  function handleCopy(text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedBarcode(text);
    setTimeout(() => setCopiedBarcode(null), 1500);
  }

  return (
    <section className="space-y-5">
      {/* Shared datalist for New PID2 selection */}
      <datalist id="reband-pid2-catalog">
        {catalog.map((c) => (
          <option key={c.pid2} value={c.pid2}>
            {c.tyreName}
          </option>
        ))}
      </datalist>

      {/* Top Scanner + Live Preview Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-indigo-600 text-white shadow-sm">
                <Repeat className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  REBAND (Change Barcode PID2 &rarr; New Barcode)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Scan an existing barcode and enter a new PID2 to generate and
                  save the new barcode.
                </p>
              </div>
            </div>
          </div>

          {readOnly ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                View-only access: you can view all REBAND records below.
              </span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    1. Scan Old Barcode
                  </label>
                  <div className="relative">
                    <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-fuchsia-500" />
                    <input
                      ref={barcodeInputRef}
                      type="text"
                      autoFocus
                      required
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      placeholder="e.g. P-087308L230706493A"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2.5 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-fuchsia-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      2. Select / Enter New PID2
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={keepNewPid}
                        onChange={(e) => setKeepNewPid(e.target.checked)}
                        className="h-3 w-3 accent-fuchsia-600"
                      />
                      Keep PID2 for next scan
                    </label>
                  </div>
                  <input
                    type="text"
                    required
                    list="reband-pid2-catalog"
                    value={newPidInput}
                    onChange={(e) => setNewPidInput(e.target.value)}
                    placeholder="Type or pick new PID2 (e.g. P-099999)"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-fuchsia-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              {/* Live Conversion Preview */}
              {livePreview && (
                <div className="rounded-xl border border-fuchsia-200 dark:border-fuchsia-900/60 bg-fuchsia-50/70 dark:bg-fuchsia-950/30 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                        Old Barcode ({livePreview.oldPid2})
                      </div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        {livePreview.oldBarcode}
                      </div>
                      {livePreview.oldTyreName && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {livePreview.oldTyreName}
                        </div>
                      )}
                    </div>

                    <ArrowRight className="h-5 w-5 text-fuchsia-600 dark:text-fuchsia-400 shrink-0" />

                    <div>
                      <div className="text-[10px] font-bold uppercase text-fuchsia-700 dark:text-fuchsia-300">
                        New Barcode (
                        {livePreview.hasNewPid
                          ? livePreview.newPid2
                          : "Enter New PID2"}
                        )
                      </div>
                      <div className="font-mono font-extrabold text-fuchsia-800 dark:text-fuchsia-200 text-sm">
                        {livePreview.hasNewPid
                          ? livePreview.newBarcode
                          : `${livePreview.newPid2}${livePreview.suffix}`}
                      </div>
                      {livePreview.hasNewPid && (
                        <div className="text-[11px]">
                          {livePreview.newPidValid ? (
                            <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                              {livePreview.newTyreName}
                            </span>
                          ) : (
                            <span className="text-red-600 dark:text-red-400 font-medium">
                              PID2 not found in ORDER BALANCE
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={
                    submitting || !barcodeInput.trim() || !newPidInput.trim()
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-fuchsia-500 hover:to-indigo-500 disabled:opacity-50 cursor-pointer transition-all"
                >
                  <Repeat className="h-4 w-4" />
                  {submitting ? "Saving REBAND..." : "Save REBAND"}
                </button>
              </div>
            </form>
          )}

          {errorMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
        </div>

        {/* Summary KPI */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          <div className="rounded-2xl border border-fuchsia-200/80 dark:border-fuchsia-900/50 bg-fuchsia-50/70 dark:bg-fuchsia-950/30 p-5 shadow-sm">
            <div className="text-xs font-medium text-fuchsia-700 dark:text-fuchsia-300">
              Total REBAND Tyres
            </div>
            <div className="mt-1 text-3xl font-extrabold text-fuchsia-900 dark:text-fuchsia-100 tabular-nums">
              {totalCount.toLocaleString()}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
            <div className="font-bold text-slate-800 dark:text-slate-200">
              How REBAND works
            </div>
            <p>
              Replaces the PID2 prefix of the scanned barcode while keeping its
              stencil &amp; grade suffix intact, and automatically updates
              matching records in FGS / LOCATION / REPAIR.
            </p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search old/new barcode, PID2, or tyre name..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-fuchsia-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
          />
        </div>
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Showing {records.length} records
        </span>
      </div>

      {/* REBAND Table */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-4 py-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            REBAND History ({records.length})
          </h3>
        </div>

        <div className="overflow-x-auto max-h-[520px]">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[11px] sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2.5">Old Barcode</th>
                <th className="px-3 py-2.5">Old PID2 &amp; Tyre</th>
                <th className="px-3 py-2.5">New PID2</th>
                <th className="px-3 py-2.5">New Barcode</th>
                <th className="px-3 py-2.5">New Tyre Name</th>
                <th className="px-3 py-2.5">Updated In</th>
                <th className="px-3 py-2.5">Updated By</th>
                {!readOnly && (
                  <th className="px-3 py-2.5 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={readOnly ? 7 : 8}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    Loading REBAND records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td
                    colSpan={readOnly ? 7 : 8}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    No REBAND records yet.
                  </td>
                </tr>
              ) : (
                records.map((rec) => {
                  const isEditing = editingOldBarcode === rec.oldBarcode;
                  return (
                    <tr
                      key={rec.oldBarcode}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {rec.oldBarcode}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono font-bold text-slate-700 dark:text-slate-300">
                          {rec.oldPid2}
                        </div>
                        {rec.oldTyreName && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {rec.oldTyreName}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            list="reband-pid2-catalog"
                            value={editNewPid2}
                            onChange={(e) => setEditNewPid2(e.target.value)}
                            className="w-32 rounded-lg border border-fuchsia-400 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                          />
                        ) : (
                          <span className="rounded bg-fuchsia-100 dark:bg-fuchsia-950/70 px-2 py-0.5 font-mono font-bold text-fuchsia-800 dark:text-fuchsia-200">
                            {rec.newPid2}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-extrabold text-fuchsia-700 dark:text-fuchsia-300 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span>
                            {isEditing && editNewPid2.trim()
                              ? replacePid2InBarcode(
                                  rec.oldBarcode,
                                  editNewPid2.trim()
                                ).newBarcode
                              : rec.newBarcode}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(rec.newBarcode)}
                            title="Copy New Barcode"
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {copiedBarcode === rec.newBarcode ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                        {rec.newTyreName || "-"}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {rec.updatedCollections &&
                        rec.updatedCollections.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {rec.updatedCollections.map((c) => (
                              <span
                                key={c}
                                className="rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        <div>{rec.updatedBy || rec.createdBy}</div>
                        <div className="text-[10px]">
                          {new Date(rec.updatedAt || rec.createdAt).toLocaleString()}
                        </div>
                      </td>
                      {!readOnly && (
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={savingEdit || !editNewPid2.trim()}
                                onClick={() => handleSaveEdit(rec.oldBarcode)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                              >
                                <Save className="h-3 w-3" />
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingOldBarcode(null)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOldBarcode(rec.oldBarcode);
                                  setEditNewPid2(rec.newPid2);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(rec)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                Remove
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
