import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import type { LiveOrder, TyreBalanceRow } from "@/lib/excelParser";
import {
  extractPid2FromBarcode,
  getFgsCountsByOrderAndPid,
  parseBarcodeInput,
  reallocateAllScans,
} from "@/lib/fgsAllocator";
import { getSessionUser } from "@/lib/auth";
import { extractBarcodeParts, PdiScanRecord } from "@/lib/pdiHelpers";

export const dynamic = "force-dynamic";

export type PdiLocationStatus = "matched" | "mismatch" | "not_in_location";

export interface PdiScanOutcome {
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

function normalizeOrderNameForCompare(raw: unknown): string {
  return String(raw || "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function evaluateLocationMatch(
  locDoc: { location?: unknown; orderName?: unknown } | undefined,
  pdiOrderName: string
): {
  locationStatus: PdiLocationStatus;
  locationRack: string | null;
  locationOrderName: string | null;
} {
  if (!locDoc) {
    return {
      locationStatus: "not_in_location",
      locationRack: null,
      locationOrderName: null,
    };
  }
  const rack = String(locDoc.location || "").trim() || null;
  const locOrder = String(locDoc.orderName || "").trim();
  const isSameOrder =
    Boolean(locOrder) &&
    normalizeOrderNameForCompare(locOrder) ===
      normalizeOrderNameForCompare(pdiOrderName);

  return {
    locationStatus: isSameOrder ? "matched" : "mismatch",
    locationRack: rack,
    locationOrderName: locOrder || null,
  };
}

let pdiIndexesReady = false;

async function ensurePdiIndexes() {
  if (pdiIndexesReady) return;
  const db = await getDb();
  const col = db.collection("pdi_scans");
  await col.createIndex({ barcode: 1 }, { unique: true }).catch(() => {});
  await col.createIndex({ orderCol: 1, pid2: 1 }).catch(() => {});
  pdiIndexesReady = true;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewReadyPdi) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const { searchParams } = new URL(req.url);
    const orderCol = (searchParams.get("orderCol") || "").trim();

    const pdiCol = db.collection("pdi_scans");

    const [ordersRaw, pdiAgg, fgsCounts, selectedOrderScans] = await Promise.all([
      db
        .collection("orders")
        .find({}, { projection: { _id: 0 } })
        .sort({ colIndex: 1 })
        .toArray(),
      pdiCol
        .aggregate<{
          _id: { orderCol: string; pid2: string };
          count: number;
        }>([
          {
            $group: {
              _id: { orderCol: "$orderCol", pid2: "$pid2" },
              count: { $sum: 1 },
            },
          },
        ])
        .toArray(),
      getFgsCountsByOrderAndPid(db),
      orderCol
        ? pdiCol
            .find({ orderCol }, { projection: { _id: 0 } })
            .sort({ scannedAt: -1, _id: -1 })
            .limit(2000)
            .toArray()
        : Promise.resolve([]),
    ]);

    const pdiByOrderAndPid = new Map<string, number>();
    const pdiByOrder = new Map<string, number>();
    for (const row of pdiAgg) {
      const col = (row._id.orderCol || "").trim();
      const pid = (row._id.pid2 || "").trim().toUpperCase();
      if (!col || !pid) continue;
      pdiByOrderAndPid.set(`${col}::${pid}`, row.count);
      pdiByOrder.set(col, (pdiByOrder.get(col) || 0) + row.count);
    }

    const typedOrders = ordersRaw as unknown as LiveOrder[];
    const selectedOrderMeta = orderCol
      ? typedOrders.find((o) => o.colLetter === orderCol)
      : undefined;

    const scanBarcodes = (selectedOrderScans as Array<{ barcode?: string }>)
      .map((s) => String(s.barcode || "").trim().toUpperCase())
      .filter(Boolean);

    const locMatchesForSelected =
      scanBarcodes.length > 0
        ? await db
            .collection<{
              barcode?: string;
              location?: string;
              orderName?: string;
            }>("fgs_locations")
            .find(
              { barcode: { $in: scanBarcodes } },
              { projection: { _id: 0, barcode: 1, location: 1, orderName: 1 } }
            )
            .toArray()
        : [];

    const locByBarcode = new Map<
      string,
      { location?: unknown; orderName?: unknown }
    >();
    for (const loc of locMatchesForSelected) {
      locByBarcode.set(String(loc.barcode || "").trim().toUpperCase(), loc);
    }

    const enrichedSelectedScans = selectedOrderScans.map((scan) => {
      const bc = String(scan.barcode || "").trim().toUpperCase();
      const targetOrderName =
        selectedOrderMeta?.orderName || String(scan.orderName || "");
      const locCheck = evaluateLocationMatch(
        locByBarcode.get(bc),
        targetOrderName
      );
      return {
        ...scan,
        ...locCheck,
      };
    });

    let completeOrders = 0;
    let totalOrderQty = 0;
    let totalPdiScanned = 0;

    const orders = typedOrders.map((order) => {
      const pdiTotal = pdiByOrder.get(order.colLetter) || 0;
      const fgsTotal = fgsCounts.byOrder.get(order.colLetter) || 0;
      const items = order.items.map((item) => {
        const key = `${order.colLetter}::${item.pid2.trim().toUpperCase()}`;
        const pdiCount = pdiByOrderAndPid.get(key) || 0;
        const fgsCount = fgsCounts.byOrderAndPid.get(key) || 0;
        return {
          ...item,
          pdiCount,
          fgsCount,
        };
      });

      const computedTotalQty = items.reduce((sum, it) => sum + (it.qty || 0), 0);
      const effectiveOrderQty = order.orderQty || computedTotalQty;
      const isComplete =
        items.length > 0 &&
        items.every((it) => it.qty <= 0 || it.pdiCount >= it.qty) &&
        pdiTotal >= effectiveOrderQty;

      if (isComplete && effectiveOrderQty > 0) completeOrders += 1;
      totalOrderQty += effectiveOrderQty;
      totalPdiScanned += pdiTotal;

      return {
        ...order,
        orderQty: effectiveOrderQty,
        pdiTotal,
        fgsTotal,
        isComplete,
        items,
      };
    });

    return NextResponse.json({
      orders,
      scans: enrichedSelectedScans,
      totals: {
        totalOrders: orders.length,
        completeOrders,
        totalOrderQty,
        totalPdiScanned,
      },
    });
  } catch (err) {
    console.error("PDI GET error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load PDI data." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewReadyPdi || !session.permissions.canEditFgs) {
      return NextResponse.json(
        { error: "Read-only access: PDI scanning is disabled for your account." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const orderCol = typeof body?.orderCol === "string" ? body.orderCol.trim() : "";
    const selectedPid2Raw =
      typeof body?.pid2 === "string" ? body.pid2.trim().toUpperCase() : "";
    const rawBarcodes = body?.barcodes ?? body?.barcode ?? "";

    if (!orderCol) {
      return NextResponse.json(
        { error: "Please select an order first." },
        { status: 400 }
      );
    }
    if (!selectedPid2Raw) {
      return NextResponse.json(
        { error: "Please select a PID2 from the order before scanning." },
        { status: 400 }
      );
    }

    const barcodes = parseBarcodeInput(rawBarcodes);
    if (barcodes.length === 0) {
      return NextResponse.json(
        { error: "Please scan or enter at least one barcode." },
        { status: 400 }
      );
    }

    const db = await getDb();
    await ensurePdiIndexes();

    const orderDoc = (await db
      .collection("orders")
      .findOne({ colLetter: orderCol }, { projection: { _id: 0 } })) as unknown as LiveOrder | null;

    if (!orderDoc) {
      return NextResponse.json(
        { error: `Order (${orderCol}) not found.` },
        { status: 404 }
      );
    }

    const targetItem = orderDoc.items.find(
      (it) => it.pid2.trim().toUpperCase() === selectedPid2Raw
    );
    if (!targetItem) {
      return NextResponse.json(
        { error: `PID2 ${selectedPid2Raw} does not belong to this order.` },
        { status: 400 }
      );
    }

    const pdiCol = db.collection("pdi_scans");
    const [existingDupes, currentPidCount, fgsMatches, locMatches, tyreDoc] =
      await Promise.all([
        pdiCol
          .find(
            { barcode: { $in: barcodes } },
            { projection: { _id: 0, barcode: 1, orderName: 1, orderCol: 1 } }
          )
          .toArray(),
        pdiCol.countDocuments({ orderCol, pid2: selectedPid2Raw }),
        db
          .collection("fgs_scans")
          .find(
            { barcode: { $in: barcodes } },
            { projection: { _id: 0, barcode: 1 } }
          )
          .toArray(),
        db
          .collection<{
            barcode?: string;
            location?: string;
            orderName?: string;
          }>("fgs_locations")
          .find(
            { barcode: { $in: barcodes } },
            { projection: { _id: 0, barcode: 1, location: 1, orderName: 1 } }
          )
          .toArray(),
        db
          .collection("tyres")
          .findOne(
            { pid2: { $in: [selectedPid2Raw, targetItem.pid2] } },
            { projection: { _id: 0, tyreName: 1 } }
          ) as Promise<Pick<TyreBalanceRow, "tyreName"> | null>,
      ]);

    const dupeMap = new Map<string, { orderName: string; orderCol: string }>();
    for (const d of existingDupes) {
      dupeMap.set(String(d.barcode).toUpperCase(), {
        orderName: String(d.orderName || d.orderCol || ""),
        orderCol: String(d.orderCol || ""),
      });
    }

    const fgsSet = new Set(fgsMatches.map((f) => String(f.barcode).toUpperCase()));
    const locMap = new Map<
      string,
      { location?: unknown; orderName?: unknown }
    >();
    for (const loc of locMatches) {
      locMap.set(String(loc.barcode || "").trim().toUpperCase(), loc);
    }
    const tyreName = targetItem.tyreName || tyreDoc?.tyreName || selectedPid2Raw;

    let remaining = Math.max(0, (targetItem.qty || 0) - currentPidCount);
    const nowIso = new Date().toISOString();
    const docsToInsert: PdiScanRecord[] = [];
    const outcomes: PdiScanOutcome[] = [];

    for (const barcode of barcodes) {
      const parts = extractBarcodeParts(barcode);
      const scannedPid = extractPid2FromBarcode(barcode).toUpperCase();

      if (scannedPid !== selectedPid2Raw) {
        outcomes.push({
          barcode,
          pid2: scannedPid,
          tyreName: "",
          result: "wrong_pid",
          message: `Wrong PID2 (${scannedPid || "unknown"}). Selected PID2 is ${selectedPid2Raw}.`,
        });
        continue;
      }

      const existing = dupeMap.get(barcode);
      if (existing) {
        outcomes.push({
          barcode,
          pid2: selectedPid2Raw,
          tyreName,
          result: "duplicate",
          message: `Duplicate barcode — already scanned in PDI (${existing.orderName || existing.orderCol}).`,
        });
        continue;
      }

      if (remaining <= 0) {
        outcomes.push({
          barcode,
          pid2: selectedPid2Raw,
          tyreName,
          result: "order_full",
          message: `${selectedPid2Raw} is already COMPLETE (${targetItem.qty}/${targetItem.qty}).`,
        });
        continue;
      }

      const inFgs = fgsSet.has(barcode);
      remaining -= 1;
      dupeMap.set(barcode, {
        orderName: orderDoc.orderName,
        orderCol: orderDoc.colLetter,
      });

      docsToInsert.push({
        barcode,
        pid2: selectedPid2Raw,
        tyreName,
        orderCol: orderDoc.colLetter,
        orderNo: orderDoc.orderNo || "",
        orderName: orderDoc.orderName || "",
        stencilNo: parts.stencilNo,
        grade: parts.grade,
        inFgs,
        scannedAt: nowIso,
        scannedBy: session.user.username,
      });

      const locCheck = evaluateLocationMatch(
        locMap.get(barcode),
        orderDoc.orderName || ""
      );
      const locNote =
        locCheck.locationStatus === "matched"
          ? `LOCATION: Matched (${locCheck.locationRack || "-"})`
          : locCheck.locationStatus === "mismatch"
          ? `LOCATION Mismatch: Scanned for "${
              locCheck.locationOrderName || "No Order"
            }" (${locCheck.locationRack || "-"})`
          : "LOCATION: Not scanned in LOCATION";

      outcomes.push({
        barcode,
        pid2: selectedPid2Raw,
        tyreName,
        result: "scanned",
        inFgs,
        ...locCheck,
        message: `Saved for ${selectedPid2Raw} (${
          targetItem.qty - remaining
        }/${targetItem.qty}) · ${locNote}`,
      });
    }

    if (docsToInsert.length > 0) {
      await pdiCol.insertMany(docsToInsert, { ordered: false });
    }

    const updatedPidCount = currentPidCount + docsToInsert.length;

    return NextResponse.json({
      ok: true,
      outcomes,
      addedCount: docsToInsert.length,
      selectedPidScanned: updatedPidCount,
      selectedPidOrderQty: targetItem.qty,
      isPidComplete: updatedPidCount >= targetItem.qty,
    });
  } catch (err) {
    console.error("PDI POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save PDI scan." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const barcode =
      typeof body?.barcode === "string" ? body.barcode.trim().toUpperCase() : "";
    const orderCol =
      typeof body?.orderCol === "string" ? body.orderCol.trim() : "";
    const pid2 =
      typeof body?.pid2 === "string" ? body.pid2.trim().toUpperCase() : "";
    const clearOrder = Boolean(body?.clearOrder);
    const removeComplete = Boolean(body?.removeComplete);

    const db = await getDb();
    const pdiCol = db.collection("pdi_scans");

    // Admin & Mr. Dhammika: delete completed PDI order or PID2 and purge those barcodes everywhere
    if (removeComplete) {
      if (!session.permissions.canDeleteCompletePdi) {
        return NextResponse.json(
          {
            error:
              "Only Admin and Mr. Dhammika can delete completed PDI items and purge barcodes.",
          },
          { status: 403 }
        );
      }
      if (!orderCol) {
        return NextResponse.json(
          { error: "orderCol is required to remove completed PDI." },
          { status: 400 }
        );
      }

      const orderDoc = (await db
        .collection("orders")
        .findOne({ colLetter: orderCol }, { projection: { _id: 0 } })) as unknown as LiveOrder | null;

      if (!orderDoc) {
        return NextResponse.json(
          { error: `Order (${orderCol}) not found.` },
          { status: 404 }
        );
      }

      let barcodesToPurge: string[] = [];

      if (pid2) {
        const targetItem = orderDoc.items.find(
          (it) => it.pid2.trim().toUpperCase() === pid2
        );
        if (!targetItem) {
          return NextResponse.json(
            { error: `PID2 ${pid2} not found in this order.` },
            { status: 404 }
          );
        }
        const pidScans = await pdiCol
          .find({ orderCol, pid2 }, { projection: { _id: 0, barcode: 1 } })
          .toArray();
        if (targetItem.qty <= 0 || pidScans.length < targetItem.qty) {
          return NextResponse.json(
            {
              error: `${pid2} is not COMPLETE (${pidScans.length}/${targetItem.qty}). Only COMPLETE items can be purged.`,
            },
            { status: 400 }
          );
        }
        barcodesToPurge = pidScans
          .map((s) => String(s.barcode || "").trim().toUpperCase())
          .filter(Boolean);
      } else {
        const orderScans = await pdiCol
          .find({ orderCol }, { projection: { _id: 0, barcode: 1, pid2: 1 } })
          .toArray();
        const countsByPid = new Map<string, number>();
        for (const s of orderScans) {
          const k = String(s.pid2 || "").trim().toUpperCase();
          countsByPid.set(k, (countsByPid.get(k) || 0) + 1);
        }
        const isOrderComplete =
          orderDoc.items.length > 0 &&
          orderDoc.items.every(
            (it) =>
              it.qty <= 0 ||
              (countsByPid.get(it.pid2.trim().toUpperCase()) || 0) >= it.qty
          ) &&
          orderScans.length > 0;

        if (!isOrderComplete) {
          return NextResponse.json(
            {
              error:
                "This order is not COMPLETE in READY TO PDI. Only COMPLETE orders can be deleted and purged.",
            },
            { status: 400 }
          );
        }
        barcodesToPurge = orderScans
          .map((s) => String(s.barcode || "").trim().toUpperCase())
          .filter(Boolean);
      }

      if (barcodesToPurge.length === 0) {
        return NextResponse.json(
          { error: "No barcodes found to purge." },
          { status: 400 }
        );
      }

      const [pdiDel, fgsDel, locDel, gtDel, repairDel] = await Promise.all([
        pdiCol.deleteMany({ barcode: { $in: barcodesToPurge } }),
        db.collection("fgs_scans").deleteMany({ barcode: { $in: barcodesToPurge } }),
        db
          .collection("fgs_locations")
          .deleteMany({ barcode: { $in: barcodesToPurge } }),
        db.collection("gt_scans").deleteMany({ barcode: { $in: barcodesToPurge } }),
        db
          .collection("repair_scans")
          .deleteMany({ barcode: { $in: barcodesToPurge } }),
      ]);

      if (fgsDel.deletedCount > 0) {
        await reallocateAllScans(db);
      }

      return NextResponse.json({
        ok: true,
        purgedBarcodesCount: barcodesToPurge.length,
        deletedByCollection: {
          pdi: pdiDel.deletedCount,
          fgs: fgsDel.deletedCount,
          location: locDel.deletedCount,
          gt: gtDel.deletedCount,
          out: repairDel.deletedCount,
        },
      });
    }

    if (!session.permissions.canViewReadyPdi || !session.permissions.canEditFgs) {
      return NextResponse.json(
        { error: "Read-only access: delete is disabled for your account." },
        { status: 403 }
      );
    }

    if (barcode) {
      const res = await pdiCol.deleteOne({ barcode });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    if (orderCol && pid2) {
      const res = await pdiCol.deleteMany({ orderCol, pid2 });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    if (orderCol && clearOrder) {
      const res = await pdiCol.deleteMany({ orderCol });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    return NextResponse.json(
      { error: "Provide barcode, or orderCol + pid2, or orderCol + clearOrder." },
      { status: 400 }
    );
  } catch (err) {
    console.error("PDI DELETE error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete PDI scan." },
      { status: 500 }
    );
  }
}
