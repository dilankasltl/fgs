import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import type { LiveOrder, TyreBalanceRow } from "@/lib/excelParser";
import {
  extractPid2FromBarcode,
  parseBarcodeInput,
} from "@/lib/barcode";
import {
  ALL_LOCATION_SET,
  getLocationsForSection,
  isWipLocation,
  normalizeLocationCode,
} from "@/lib/locations";

export const dynamic = "force-dynamic";

export interface FgsLocationRecord {
  barcode: string;
  pid2: string;
  tyreName: string;
  location: string;
  orderName: string;
  scannedAt: string;
  scannedBy?: string;
}

export interface LocationScanOutcome {
  barcode: string;
  pid2: string;
  tyreName: string;
  location: string;
  orderName: string;
  previousLocation: string | null;
  result: "saved" | "moved_from_wip" | "duplicate" | "unknown_pid";
  message: string;
}

export interface LocationPreviewItem {
  barcode: string;
  pid2: string;
  tyreName: string;
  found: boolean;
  inFgs: boolean;
  existingLocation: string | null;
  existingOrderName: string | null;
  isWipMove: boolean;
  fgsOrderName: string | null;
  matchingOrders: Array<{
    colLetter: string;
    orderNo: string;
    orderName: string;
    qty: number;
  }>;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewLocation) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const locCol = db.collection("fgs_locations");
    const tyresCol = db.collection("tyres");
    const ordersCol = db.collection("orders");
    const fgsCol = db.collection("fgs_scans");

    const { searchParams } = new URL(req.url);
    const previewParam = searchParams.get("preview");

    // Fast barcode lookup mode when scanning into queue
    if (previewParam !== null) {
      const targetLocation = normalizeLocationCode(
        searchParams.get("targetLocation") || ""
      );
      const barcodes = parseBarcodeInput(previewParam);
      if (barcodes.length === 0) {
        return NextResponse.json({ previews: [] });
      }

      const extracted = barcodes.map((barcode) => ({
        barcode,
        pid2: extractPid2FromBarcode(barcode),
      }));
      const uniquePids = Array.from(new Set(extracted.map((e) => e.pid2)));
      const pidQueryVariants = Array.from(
        new Set([...uniquePids, ...uniquePids.map((p) => p.toLowerCase())])
      );

      const [matchingTyres, existingLocDocs, existingFgsDocs, orders] =
        await Promise.all([
          tyresCol
            .find(
              { pid2: { $in: pidQueryVariants } },
              { projection: { _id: 0, pid2: 1, tyreName: 1 } }
            )
            .toArray(),
          locCol
            .find(
              { barcode: { $in: barcodes } },
              {
                projection: {
                  _id: 0,
                  barcode: 1,
                  location: 1,
                  orderName: 1,
                },
              }
            )
            .toArray(),
          fgsCol
            .find(
              { barcode: { $in: barcodes } },
              {
                projection: {
                  _id: 0,
                  barcode: 1,
                  matchedOrderName: 1,
                },
              }
            )
            .toArray(),
          ordersCol
            .find({}, { projection: { _id: 0 } })
            .sort({ colIndex: 1 })
            .toArray(),
        ]);

      const tyreMap = new Map<string, TyreBalanceRow>();
      for (const t of matchingTyres as unknown as TyreBalanceRow[]) {
        tyreMap.set(t.pid2.trim().toUpperCase(), t);
      }

      const existingLocMap = new Map<
        string,
        { location: string; orderName: string }
      >();
      for (const doc of existingLocDocs) {
        existingLocMap.set(String(doc.barcode).toUpperCase(), {
          location: String(doc.location || ""),
          orderName: String(doc.orderName || ""),
        });
      }

      const fgsBarcodeSet = new Set<string>();
      const fgsOrderMap = new Map<string, string>();
      for (const doc of existingFgsDocs) {
        const bc = String(doc.barcode || "").toUpperCase();
        if (!bc) continue;
        fgsBarcodeSet.add(bc);
        if (doc.matchedOrderName) {
          fgsOrderMap.set(bc, String(doc.matchedOrderName));
        }
      }

      const typedOrders = orders as unknown as LiveOrder[];

      const previews: LocationPreviewItem[] = extracted.map((item) => {
        const tyre = tyreMap.get(item.pid2);
        const existing = existingLocMap.get(item.barcode) || null;
        const existingLoc = existing?.location || null;
        const isWipMove = Boolean(
          existingLoc &&
            isWipLocation(existingLoc) &&
            targetLocation &&
            normalizeLocationCode(existingLoc) !== targetLocation
        );

        const matchingOrders: LocationPreviewItem["matchingOrders"] = [];
        for (const order of typedOrders) {
          const matchedItem = (order.items || []).find(
            (oi) =>
              oi.pid2.trim().toUpperCase() === item.pid2 && (oi.qty || 0) > 0
          );
          if (matchedItem) {
            matchingOrders.push({
              colLetter: order.colLetter,
              orderNo: order.orderNo,
              orderName: order.orderName,
              qty: matchedItem.qty,
            });
          }
        }

        return {
          barcode: item.barcode,
          pid2: tyre ? tyre.pid2.trim().toUpperCase() : item.pid2,
          tyreName: tyre ? tyre.tyreName : "",
          found: Boolean(tyre),
          inFgs: fgsBarcodeSet.has(item.barcode),
          existingLocation: existingLoc,
          existingOrderName: existing?.orderName || null,
          isWipMove,
          fgsOrderName: fgsOrderMap.get(item.barcode) || null,
          matchingOrders,
        };
      });

      return NextResponse.json({ previews });
    }

    const locationParam = (searchParams.get("location") || "").trim();
    const q = (searchParams.get("q") || "").trim();

    const itemFilter: Record<string, unknown> = {};
    if (locationParam && locationParam.toUpperCase() !== "ALL") {
      itemFilter.location = normalizeLocationCode(locationParam);
    }
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      itemFilter.$or = [
        { barcode: { $regex: escaped, $options: "i" } },
        { pid2: { $regex: escaped, $options: "i" } },
        { tyreName: { $regex: escaped, $options: "i" } },
        { orderName: { $regex: escaped, $options: "i" } },
        { location: { $regex: escaped, $options: "i" } },
      ];
    }

    const isFullReport = locationParam.toUpperCase() === "ALL" && !q;
    const itemLimit = isFullReport ? 5000 : q ? 300 : 1000;

    const [locAgg, items, totalItems, orders] = await Promise.all([
      locCol
        .aggregate<{ _id: string; count: number }>([
          { $group: { _id: "$location", count: { $sum: 1 } } },
        ])
        .toArray(),
      locCol
        .find(itemFilter, { projection: { _id: 0 } })
        .sort({ scannedAt: -1 })
        .limit(itemLimit)
        .toArray(),
      locCol.countDocuments({}),
      ordersCol
        .find({}, { projection: { _id: 0, colLetter: 1, colIndex: 1, orderNo: 1, orderName: 1, items: 1 } })
        .sort({ colIndex: 1 })
        .toArray(),
    ]);

    const itemBarcodes = items
      .map((i) => String(i.barcode || "").toUpperCase())
      .filter(Boolean);

    const fgsMatchesForItems =
      itemBarcodes.length > 0
        ? await fgsCol
            .find(
              { barcode: { $in: itemBarcodes } },
              { projection: { _id: 0, barcode: 1, matchedOrderName: 1 } }
            )
            .toArray()
        : [];

    const itemFgsSet = new Set<string>();
    const itemFgsOrderMap = new Map<string, string>();
    for (const fm of fgsMatchesForItems) {
      const bc = String(fm.barcode || "").toUpperCase();
      if (!bc) continue;
      itemFgsSet.add(bc);
      if (fm.matchedOrderName) {
        itemFgsOrderMap.set(bc, String(fm.matchedOrderName));
      }
    }

    const enrichedItems = items.map((row) => {
      const bc = String(row.barcode || "").toUpperCase();
      return {
        ...row,
        inFgs: itemFgsSet.has(bc),
        fgsOrderName: itemFgsOrderMap.get(bc) || null,
      };
    });

    const locationCounts: Record<string, number> = {};
    let occupiedCount = 0;
    for (const row of locAgg) {
      if (row._id && row.count > 0) {
        locationCounts[row._id] = row.count;
        occupiedCount += 1;
      }
    }

    const liveOrdersSummary = (orders as unknown as LiveOrder[]).map((o) => ({
      colLetter: o.colLetter,
      colIndex: o.colIndex,
      orderNo: o.orderNo,
      orderName: o.orderName,
      items: (o.items || [])
        .filter((it) => (it.qty || 0) > 0)
        .map((it) => ({
          pid2: it.pid2.trim().toUpperCase(),
          qty: it.qty,
        })),
    }));

    return NextResponse.json({
      locationCounts,
      occupiedCount,
      totalItems,
      items: enrichedItems,
      liveOrders: liveOrdersSummary,
    });
  } catch (err) {
    console.error("Locations GET error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load location data.",
      },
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
    if (!session.permissions.canViewLocation || !session.permissions.canEditFgs) {
      return NextResponse.json(
        {
          error:
            "Read-only access: location scanning is disabled for your account.",
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const location = normalizeLocationCode(String(body?.location || ""));
    const orderName = String(body?.orderName || "").trim();
    const rawInput = body?.barcodes ?? body?.barcode ?? "";
    const barcodes = parseBarcodeInput(rawInput);

    if (!ALL_LOCATION_SET.has(location)) {
      return NextResponse.json(
        { error: `Invalid location code: "${location || "empty"}".` },
        { status: 400 }
      );
    }
    if (!orderName) {
      return NextResponse.json(
        { error: "Please select or enter an Order Name." },
        { status: 400 }
      );
    }
    if (barcodes.length === 0) {
      return NextResponse.json(
        { error: "Please scan at least one barcode." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const locCol = db.collection("fgs_locations");
    const tyresCol = db.collection("tyres");

    const extracted = barcodes.map((barcode) => ({
      barcode,
      pid2: extractPid2FromBarcode(barcode),
    }));
    const uniquePids = Array.from(new Set(extracted.map((e) => e.pid2)));
    const pidQueryVariants = Array.from(
      new Set([...uniquePids, ...uniquePids.map((p) => p.toLowerCase())])
    );

    const [existingDocs, matchingTyres] = await Promise.all([
      locCol
        .find(
          { barcode: { $in: barcodes } },
          { projection: { _id: 0, barcode: 1, location: 1 } }
        )
        .toArray(),
      tyresCol
        .find(
          { pid2: { $in: pidQueryVariants } },
          { projection: { _id: 0, pid2: 1, tyreName: 1 } }
        )
        .toArray(),
    ]);

    const existingLocMap = new Map<string, string>();
    for (const d of existingDocs) {
      existingLocMap.set(
        String(d.barcode).toUpperCase(),
        normalizeLocationCode(String(d.location || ""))
      );
    }

    const tyreMap = new Map<string, TyreBalanceRow>();
    for (const t of matchingTyres as unknown as TyreBalanceRow[]) {
      tyreMap.set(t.pid2.trim().toUpperCase(), t);
    }

    const wipBarcodesToRemove: string[] = [];
    const docsToInsert: FgsLocationRecord[] = [];
    const outcomes: LocationScanOutcome[] = [];
    const now = new Date().toISOString();

    for (const item of extracted) {
      const existingLoc = existingLocMap.get(item.barcode) || null;
      const tyre = tyreMap.get(item.pid2);

      if (existingLoc) {
        const canMoveFromWip =
          isWipLocation(existingLoc) && existingLoc !== location;
        if (!canMoveFromWip) {
          outcomes.push({
            barcode: item.barcode,
            pid2: tyre ? tyre.pid2.trim().toUpperCase() : item.pid2,
            tyreName: tyre?.tyreName || "",
            location,
            orderName,
            previousLocation: existingLoc,
            result: "duplicate",
            message: `Already stored in ${existingLoc}.`,
          });
          continue;
        }
      }

      if (!tyre) {
        outcomes.push({
          barcode: item.barcode,
          pid2: item.pid2,
          tyreName: "",
          location,
          orderName,
          previousLocation: existingLoc,
          result: "unknown_pid",
          message: `PID2 "${item.pid2}" not found in ORDER BALANCE.`,
        });
        continue;
      }

      if (existingLoc && isWipLocation(existingLoc)) {
        wipBarcodesToRemove.push(item.barcode);
      }

      const doc: FgsLocationRecord = {
        barcode: item.barcode,
        pid2: tyre.pid2.trim().toUpperCase(),
        tyreName: tyre.tyreName,
        location,
        orderName,
        scannedAt: now,
        scannedBy: session.user.username,
      };
      docsToInsert.push(doc);

      outcomes.push({
        barcode: doc.barcode,
        pid2: doc.pid2,
        tyreName: doc.tyreName,
        location,
        orderName,
        previousLocation: existingLoc,
        result: existingLoc ? "moved_from_wip" : "saved",
        message: existingLoc
          ? `Moved from ${existingLoc} to ${location}.`
          : `Saved to ${location}.`,
      });
    }

    if (wipBarcodesToRemove.length > 0) {
      await locCol.deleteMany({ barcode: { $in: wipBarcodesToRemove } });
    }
    if (docsToInsert.length > 0) {
      await locCol.insertMany(docsToInsert, { ordered: false });
    }

    return NextResponse.json({
      ok: true,
      processed: outcomes.length,
      inserted: docsToInsert.length,
      movedFromWip: wipBarcodesToRemove.length,
      outcomes,
    });
  } catch (err) {
    console.error("Locations POST error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to save barcodes to location.",
      },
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
    if (!session.permissions.canViewLocation || !session.permissions.canEditFgs) {
      return NextResponse.json(
        {
          error:
            "Read-only access: deleting location items is disabled for your account.",
        },
        { status: 403 }
      );
    }

    const db = await getDb();
    const locCol = db.collection("fgs_locations");
    const { searchParams } = new URL(req.url);
    const barcode = (searchParams.get("barcode") || "").trim().toUpperCase();
    const location = normalizeLocationCode(searchParams.get("location") || "");
    const section = (searchParams.get("section") || "").trim().toUpperCase();

    if (barcode) {
      const res = await locCol.deleteOne({ barcode });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    if (location) {
      if (!ALL_LOCATION_SET.has(location)) {
        return NextResponse.json(
          { error: `Invalid location: ${location}` },
          { status: 400 }
        );
      }
      const res = await locCol.deleteMany({ location });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    if (section === "A" || section === "B" || section === "C" || section === "WIP") {
      const sectionLocs = getLocationsForSection(section);
      const res = await locCol.deleteMany({ location: { $in: sectionLocs } });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    const body = await req.json().catch(() => null);
    if (body && Array.isArray(body.barcodes) && body.barcodes.length > 0) {
      const cleanBarcodes = Array.from(
        new Set(
          body.barcodes
            .map((b: unknown) => String(b || "").trim().toUpperCase())
            .filter(Boolean)
        )
      );
      if (cleanBarcodes.length === 0) {
        return NextResponse.json(
          { error: "No valid barcodes provided for bulk delete." },
          { status: 400 }
        );
      }
      const res = await locCol.deleteMany({ barcode: { $in: cleanBarcodes } });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    if (body && Array.isArray(body.locations) && body.locations.length > 0) {
      const cleanLocs = Array.from(
        new Set(
          body.locations
            .map((l: unknown) => normalizeLocationCode(String(l || "")))
            .filter((l: string) => ALL_LOCATION_SET.has(l))
        )
      );
      if (cleanLocs.length === 0) {
        return NextResponse.json(
          { error: "No valid locations provided for bulk delete." },
          { status: 400 }
        );
      }
      const res = await locCol.deleteMany({ location: { $in: cleanLocs } });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    return NextResponse.json(
      {
        error:
          "Provide barcode, location, section, or JSON barcodes/locations array.",
      },
      { status: 400 }
    );
  } catch (err) {
    console.error("Locations DELETE error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to delete location items.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewLocation || !session.permissions.canEditFgs) {
      return NextResponse.json(
        {
          error:
            "Read-only access: moving location items is disabled for your account.",
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const targetLocation = normalizeLocationCode(
      String(body?.targetLocation || "")
    );
    if (!ALL_LOCATION_SET.has(targetLocation)) {
      return NextResponse.json(
        { error: `Invalid target location: "${targetLocation || "empty"}".` },
        { status: 400 }
      );
    }

    const db = await getDb();
    const locCol = db.collection("fgs_locations");
    const now = new Date().toISOString();
    let filter: Record<string, unknown> | null = null;

    if (Array.isArray(body?.barcodes) && body.barcodes.length > 0) {
      const cleanBarcodes = Array.from(
        new Set(
          body.barcodes
            .map((b: unknown) => String(b || "").trim().toUpperCase())
            .filter(Boolean)
        )
      );
      if (cleanBarcodes.length === 0) {
        return NextResponse.json(
          { error: "No valid barcodes provided to move." },
          { status: 400 }
        );
      }
      filter = {
        barcode: { $in: cleanBarcodes },
        location: { $ne: targetLocation },
      };
    } else if (Array.isArray(body?.fromLocations) && body.fromLocations.length > 0) {
      const cleanLocs = Array.from(
        new Set(
          body.fromLocations
            .map((l: unknown) => normalizeLocationCode(String(l || "")))
            .filter((l: string) => ALL_LOCATION_SET.has(l) && l !== targetLocation)
        )
      );
      if (cleanLocs.length === 0) {
        return NextResponse.json(
          { error: "Select at least one source location different from target." },
          { status: 400 }
        );
      }
      filter = { location: { $in: cleanLocs } };
    } else if (body?.fromLocation) {
      const fromLocation = normalizeLocationCode(String(body.fromLocation));
      if (!ALL_LOCATION_SET.has(fromLocation)) {
        return NextResponse.json(
          { error: `Invalid source location: "${fromLocation}".` },
          { status: 400 }
        );
      }
      if (fromLocation === targetLocation) {
        return NextResponse.json(
          { error: "Source and target location cannot be the same." },
          { status: 400 }
        );
      }
      filter = { location: fromLocation };
    }

    if (!filter) {
      return NextResponse.json(
        { error: "Provide barcodes, fromLocation, or fromLocations to move." },
        { status: 400 }
      );
    }

    const res = await locCol.updateMany(filter, {
      $set: {
        location: targetLocation,
        movedAt: now,
        movedBy: session.user.username,
      },
    });

    return NextResponse.json({
      ok: true,
      targetLocation,
      modifiedCount: res.modifiedCount,
    });
  } catch (err) {
    console.error("Locations PATCH error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to move location items.",
      },
      { status: 500 }
    );
  }
}
