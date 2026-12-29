import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import type { LiveOrder, TyreBalanceRow } from "@/lib/excelParser";
import {
  getDefaultMouldConfig,
  getPobGroupByKey,
  isSrtMould,
  normalizeMouldKey,
  POB_MOULD_DEFAULTS,
} from "@/lib/mouldCategories";

export const dynamic = "force-dynamic";

interface MouldSettingDoc {
  mouldKey: string;
  mouldSize: string;
  mouldsAvailable: number;
  perDayOutput: number;
}

export interface ShipmentCellDto {
  orderQty: number;
  shortageQty: number;
  status: "COMPLETED" | "SCHEDULED" | "NO_MOULD";
  completionDate: string | null; // YYYY-MM-DD
  daysNeeded: number;
}

export interface ShipmentOrderHeaderDto {
  colLetter: string;
  colIndex: number;
  orderNo: string;
  orderName: string;
  month: string;
  orderQty: number;
  categoryQty: number;
  shortageQty: number;
  status: "COMPLETED" | "SCHEDULED" | "NO_MOULD";
  completionDate: string | null; // YYYY-MM-DD
}

export interface ShipmentMouldRowDto {
  rowKey: string;
  settingKey: string;
  originalMould: string;
  sizeName: string; // For SRT, same as originalMould; for POB, specific size
  isGroupFirst: boolean;
  groupSpan: number;
  thisMonthReqPcs: number;
  groupThisMonthReqPcs: number;
  mouldsAvailable: number;
  perDayOutput: number;
  totalOutput: number;
  cells: Record<string, ShipmentCellDto>; // keyed by colLetter
}

function calcReqFromProdBalance(balance: number): number {
  if (!Number.isFinite(balance) || balance >= 0) return 0;
  return Math.abs(balance);
}

function roundOutput(val: number): number {
  return Math.round(val * 100) / 100;
}

function getSriLankaDateStr(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addCalendarDays(ymd: string, offsetDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewPlanning) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const typeParam = (searchParams.get("type") || "srt").trim().toLowerCase();
    const isPob = typeParam === "pob";

    const db = await getDb();
    const [tyres, allOrders, customSettings, syncMeta] = await Promise.all([
      db
        .collection<TyreBalanceRow>("tyres")
        .find(
          { originalMouldSize: { $nin: ["", null as unknown as string] } },
          {
            projection: {
              _id: 0,
              pid2: 1,
              tyreName: 1,
              thisMonthProdBalance: 1,
              thisMonthReqPcs: 1,
              availableStock: 1,
              originalMouldSize: 1,
            },
          }
        )
        .toArray() as unknown as Promise<TyreBalanceRow[]>,
      db
        .collection<LiveOrder>("orders")
        .find({}, { projection: { _id: 0 } })
        .sort({ colIndex: 1 })
        .toArray() as unknown as Promise<LiveOrder[]>,
      db
        .collection<MouldSettingDoc>("mould_settings")
        .find({}, { projection: { _id: 0 } })
        .toArray(),
      db
        .collection("sync_meta")
        .findOne({ _id: "current" as unknown as never }),
    ]);

    const liveDate = getSriLankaDateStr();
    const liveMonth = String(
      (syncMeta as { liveMonth?: string } | null)?.liveMonth ||
        allOrders[0]?.month ||
        "LIVE"
    ).trim();

    const settingsMap = new Map<string, MouldSettingDoc>();
    for (const s of customSettings) {
      if (s.mouldKey) settingsMap.set(s.mouldKey.toUpperCase(), s);
    }

    // 1. Index tyres by normalized PID2 and track total live-month demand per PID2
    const tyreByPid = new Map<string, TyreBalanceRow>();
    for (const t of tyres) {
      const pid = (t.pid2 || "").trim().toUpperCase();
      if (pid && !tyreByPid.has(pid)) {
        tyreByPid.set(pid, t);
      }
    }

    // 2. Filter live-month orders that contain at least one item belonging to SRT (or POB)
    const liveMonthOrders = allOrders.filter((o) => {
      if (!o.month) return true;
      return !liveMonth || o.month.trim().toUpperCase() === liveMonth.toUpperCase();
    });

    const totalPidDemandInOrders = new Map<string, number>();
    const categoryOrders: LiveOrder[] = [];

    for (const ord of liveMonthOrders) {
      let hasCategoryItem = false;
      for (const it of ord.items || []) {
        const pid = (it.pid2 || "").trim().toUpperCase();
        const ms = (it.originalMouldSize || tyreByPid.get(pid)?.originalMouldSize || "").trim();
        if (!ms) continue;
        const itemIsSrt = isSrtMould(ms);
        if (isPob ? !itemIsSrt : itemIsSrt) {
          hasCategoryItem = true;
        }
        if (pid && it.qty > 0) {
          totalPidDemandInOrders.set(
            pid,
            (totalPidDemandInOrders.get(pid) || 0) + it.qty
          );
        }
      }
      if (hasCategoryItem) {
        categoryOrders.push(ord);
      }
    }

    // 3. Allocate stock FIFO across ALL liveMonthOrders per PID2 using thisMonthProdBalance
    // coveredQty = max(0, totalDemand - abs(min(0, thisMonthProdBalance)))
    // This respects both available stock and Order Balance's This Month Prod. Balance!
    const remainingCoveredByPid = new Map<string, number>();
    for (const [pid, totalDemand] of totalPidDemandInOrders.entries()) {
      const t = tyreByPid.get(pid);
      const pidShortage = t ? calcReqFromProdBalance(t.thisMonthProdBalance) : 0;
      remainingCoveredByPid.set(pid, Math.max(0, totalDemand - pidShortage));
    }

    // Per order -> per normalized mould size -> { orderQty, shortageQty }
    const orderMouldAlloc = new Map<
      string,
      Map<string, { orderQty: number; shortageQty: number }>
    >();

    for (const ord of liveMonthOrders) {
      const perMould = new Map<
        string,
        { orderQty: number; shortageQty: number }
      >();
      for (const it of ord.items || []) {
        const qty = Number(it.qty || 0);
        if (qty <= 0) continue;
        const pid = (it.pid2 || "").trim().toUpperCase();
        const rawMs = (
          it.originalMouldSize ||
          tyreByPid.get(pid)?.originalMouldSize ||
          ""
        ).trim();
        if (!rawMs) continue;

        const itemIsSrt = isSrtMould(rawMs);
        if (isPob ? itemIsSrt : !itemIsSrt) continue;

        const avail = remainingCoveredByPid.get(pid) ?? qty;
        const coveredHere = Math.min(qty, avail);
        remainingCoveredByPid.set(pid, Math.max(0, avail - coveredHere));
        const shortageHere = qty - coveredHere;

        const normMs = normalizeMouldKey(rawMs);
        const cur = perMould.get(normMs) || { orderQty: 0, shortageQty: 0 };
        cur.orderQty += qty;
        cur.shortageQty += shortageHere;
        perMould.set(normMs, cur);
      }
      orderMouldAlloc.set(ord.colLetter, perMould);
    }

    // 4. Compute thisMonthReqPcs per normalized mould size from tyres table
    const tyreMonthReqBySize = new Map<string, number>();
    const extraSizesInCategory = new Map<string, string>();
    for (const t of tyres) {
      const rawMs = (t.originalMouldSize || "").trim();
      if (!rawMs) continue;
      const itemIsSrt = isSrtMould(rawMs);
      if (isPob ? itemIsSrt : !itemIsSrt) continue;
      const norm = normalizeMouldKey(rawMs);
      if (!extraSizesInCategory.has(norm)) extraSizesInCategory.set(norm, rawMs);
      tyreMonthReqBySize.set(
        norm,
        (tyreMonthReqBySize.get(norm) || 0) +
          calcReqFromProdBalance(t.thisMonthProdBalance)
      );
    }

    // Helper for resolving mould capacity config
    function resolveSetting(
      settingKey: string,
      defaultAvail: number,
      defaultPerDay: number
    ) {
      const override = settingsMap.get(settingKey.toUpperCase());
      const mouldsAvailable =
        override && typeof override.mouldsAvailable === "number"
          ? override.mouldsAvailable
          : defaultAvail;
      const perDayOutput =
        override && typeof override.perDayOutput === "number"
          ? override.perDayOutput
          : defaultPerDay;
      return {
        mouldsAvailable,
        perDayOutput,
        totalOutput: roundOutput(mouldsAvailable * perDayOutput),
      };
    }

    // 5. Build logical mould capacity groups (for shared queue in POB or single mould in SRT)
    interface MouldSpecGroup {
      settingKey: string;
      originalMould: string;
      mouldsAvailable: number;
      perDayOutput: number;
      totalOutput: number;
      sizes: Array<{ sizeName: string; normKey: string; thisMonthReqPcs: number }>;
      groupThisMonthReqPcs: number;
    }

    const specGroups: MouldSpecGroup[] = [];

    if (isPob) {
      const seenNormSizes = new Set<string>();
      for (const def of POB_MOULD_DEFAULTS) {
        const settingKey = def.groupKey.toUpperCase();
        const cfg = resolveSetting(
          settingKey,
          def.mouldsAvailable,
          def.perDayOutput
        );
        const sizes = def.sizes.map((sz) => {
          const normKey = normalizeMouldKey(sz);
          seenNormSizes.add(normKey);
          return {
            sizeName: sz,
            normKey,
            thisMonthReqPcs: tyreMonthReqBySize.get(normKey) || 0,
          };
        });
        const groupThisMonthReqPcs = sizes.reduce(
          (s, sz) => s + sz.thisMonthReqPcs,
          0
        );
        specGroups.push({
          settingKey,
          originalMould: def.originalMould,
          ...cfg,
          sizes,
          groupThisMonthReqPcs,
        });
      }

      // Fallback for any Excel POB sizes not in POB_MOULD_DEFAULTS
      for (const [normKey, rawSize] of extraSizesInCategory.entries()) {
        if (seenNormSizes.has(normKey)) continue;
        const settingKey = `POB:${normKey}`;
        const pobDef = getPobGroupByKey(settingKey);
        const cfg = resolveSetting(
          settingKey,
          pobDef?.mouldsAvailable ?? 0,
          pobDef?.perDayOutput ?? 0
        );
        const req = tyreMonthReqBySize.get(normKey) || 0;
        specGroups.push({
          settingKey,
          originalMould: rawSize,
          ...cfg,
          sizes: [{ sizeName: rawSize, normKey, thisMonthReqPcs: req }],
          groupThisMonthReqPcs: req,
        });
      }
    } else {
      for (const [normKey, rawSize] of extraSizesInCategory.entries()) {
        const settingKey = rawSize.toUpperCase();
        const def = getDefaultMouldConfig(rawSize);
        const cfg = resolveSetting(
          settingKey,
          def.mouldsAvailable,
          def.perDayOutput
        );
        const req = tyreMonthReqBySize.get(normKey) || 0;
        specGroups.push({
          settingKey,
          originalMould: rawSize,
          ...cfg,
          sizes: [{ sizeName: rawSize, normKey, thisMonthReqPcs: req }],
          groupThisMonthReqPcs: req,
        });
      }
    }

    // 6. Schedule FIFO curing across categoryOrders for each Original Mould group
    // Track per-order overall status/max completionDate across all moulds in that order
    const orderAgg = new Map<
      string,
      {
        categoryQty: number;
        shortageQty: number;
        hasNoMould: boolean;
        maxCompletionDate: string | null;
      }
    >();
    for (const ord of categoryOrders) {
      orderAgg.set(ord.colLetter, {
        categoryQty: 0,
        shortageQty: 0,
        hasNoMould: false,
        maxCompletionDate: null,
      });
    }

    const unsortedRows: ShipmentMouldRowDto[] = [];

    for (const grp of specGroups) {
      // Running cumulative cure queue for this Original Mould across FIFO orders
      let cumCureQty = 0;

      // Build cells map per size
      const cellsBySize = new Map<string, Record<string, ShipmentCellDto>>();
      for (const sz of grp.sizes) {
        cellsBySize.set(sz.normKey, {});
      }

      for (const ord of categoryOrders) {
        const perMould = orderMouldAlloc.get(ord.colLetter);
        if (!perMould) continue;
        const agg = orderAgg.get(ord.colLetter)!;

        // First compute total shortage needed in THIS order for THIS mould group
        // so all sizes sharing this mould in the same order share the same batch completion day,
        // or allocate size-by-size sequentially within the order. Batch per mould-in-order is exact
        // because an order completes when all its pcs on that mould finish curing.
        let orderGroupShortage = 0;
        for (const sz of grp.sizes) {
          const alloc = perMould.get(sz.normKey);
          if (!alloc || alloc.orderQty <= 0) continue;
          orderGroupShortage += alloc.shortageQty;
          agg.categoryQty += alloc.orderQty;
          agg.shortageQty += alloc.shortageQty;
        }

        let groupCompletionDate: string | null = null;
        let groupDaysNeeded = 0;
        let groupCellStatus: "COMPLETED" | "SCHEDULED" | "NO_MOULD" = "COMPLETED";

        if (orderGroupShortage > 0) {
          if (grp.totalOutput <= 0) {
            groupCellStatus = "NO_MOULD";
            agg.hasNoMould = true;
          } else {
            cumCureQty += orderGroupShortage;
            groupDaysNeeded = Math.max(
              1,
              Math.ceil(cumCureQty / grp.totalOutput)
            );
            groupCompletionDate = addCalendarDays(
              liveDate,
              groupDaysNeeded - 1
            );
            groupCellStatus = "SCHEDULED";
            if (
              !agg.maxCompletionDate ||
              groupCompletionDate > agg.maxCompletionDate
            ) {
              agg.maxCompletionDate = groupCompletionDate;
            }
          }
        }

        for (const sz of grp.sizes) {
          const alloc = perMould.get(sz.normKey);
          if (!alloc || alloc.orderQty <= 0) continue;
          const sizeCells = cellsBySize.get(sz.normKey)!;
          if (alloc.shortageQty <= 0) {
            sizeCells[ord.colLetter] = {
              orderQty: alloc.orderQty,
              shortageQty: 0,
              status: "COMPLETED",
              completionDate: null,
              daysNeeded: 0,
            };
          } else {
            sizeCells[ord.colLetter] = {
              orderQty: alloc.orderQty,
              shortageQty: alloc.shortageQty,
              status: groupCellStatus,
              completionDate: groupCompletionDate,
              daysNeeded: groupDaysNeeded,
            };
          }
        }
      }

      // Emit mould rows for this group (sort groups later by req > 0 then name, preserving sizes together!)
      grp.sizes.forEach((sz, idx) => {
        unsortedRows.push({
          rowKey: `${grp.settingKey}::${sz.sizeName}`,
          settingKey: grp.settingKey,
          originalMould: grp.originalMould,
          sizeName: sz.sizeName,
          isGroupFirst: idx === 0,
          groupSpan: grp.sizes.length,
          thisMonthReqPcs: sz.thisMonthReqPcs,
          groupThisMonthReqPcs: grp.groupThisMonthReqPcs,
          mouldsAvailable: grp.mouldsAvailable,
          perDayOutput: grp.perDayOutput,
          totalOutput: grp.totalOutput,
          cells: cellsBySize.get(sz.normKey) || {},
        });
      });
    }

    // Sort groups cleanly: groups with groupThisMonthReqPcs > 0 first, then alphabetical by originalMould, keeping sizes in group order
    const groupOrderRank = new Map<string, number>();
    let rank = 0;
    const sortedGroups = [...specGroups].sort((a, b) => {
      if (b.groupThisMonthReqPcs !== a.groupThisMonthReqPcs) {
        return b.groupThisMonthReqPcs - a.groupThisMonthReqPcs;
      }
      return a.originalMould.localeCompare(b.originalMould);
    });
    for (const g of sortedGroups) {
      groupOrderRank.set(g.settingKey, rank++);
    }
    unsortedRows.sort((a, b) => {
      const ra = groupOrderRank.get(a.settingKey) ?? 0;
      const rb = groupOrderRank.get(b.settingKey) ?? 0;
      return ra - rb;
    });

    const ordersOut: ShipmentOrderHeaderDto[] = categoryOrders.map((ord) => {
      const agg = orderAgg.get(ord.colLetter)!;
      let status: "COMPLETED" | "SCHEDULED" | "NO_MOULD" = "COMPLETED";
      if (agg.hasNoMould) status = "NO_MOULD";
      else if (agg.maxCompletionDate) status = "SCHEDULED";
      return {
        colLetter: ord.colLetter,
        colIndex: ord.colIndex,
        orderNo: ord.orderNo,
        orderName: ord.orderName,
        month: ord.month,
        orderQty: ord.orderQty,
        categoryQty: agg.categoryQty,
        shortageQty: agg.shortageQty,
        status,
        completionDate: agg.maxCompletionDate,
      };
    });

    const summary = {
      liveDate,
      liveMonth,
      totalOrders: ordersOut.length,
      completedOrders: ordersOut.filter((o) => o.status === "COMPLETED").length,
      scheduledOrders: ordersOut.filter((o) => o.status === "SCHEDULED").length,
      noMouldOrders: ordersOut.filter((o) => o.status === "NO_MOULD").length,
      totalMouldGroups: specGroups.length,
      activeThisMonthMouldGroups: specGroups.filter(
        (g) => g.groupThisMonthReqPcs > 0
      ).length,
      totalThisMonthReqPcs: specGroups.reduce(
        (s, g) => s + g.groupThisMonthReqPcs,
        0
      ),
    };

    return NextResponse.json({
      type: isPob ? "pob" : "srt",
      summary,
      orders: ordersOut,
      rows: unsortedRows,
    });
  } catch (err) {
    console.error("Shipment Dates GET error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to calculate Shipment Dates.",
      },
      { status: 500 }
    );
  }
}
