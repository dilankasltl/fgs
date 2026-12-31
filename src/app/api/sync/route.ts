import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import {
  LiveOrder,
  normalizeDropboxDownloadUrl,
  parseOrderBalanceBuffer,
  TyreBalanceRow,
} from "@/lib/excelParser";
import { reallocateAllScans } from "@/lib/fgsAllocator";
import { getSessionUser } from "@/lib/auth";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

function sha256(val: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(val)).digest("hex");
}

function tyreEqual(a: TyreBalanceRow, b: TyreBalanceRow): boolean {
  return (
    (a.pid || "") === (b.pid || "") &&
    a.pid2 === b.pid2 &&
    a.tyreName === b.tyreName &&
    a.totalProdBalance === b.totalProdBalance &&
    a.thisMonthProdBalance === b.thisMonthProdBalance &&
    a.left === b.left &&
    a.right === b.right &&
    a.totalReqPcs === b.totalReqPcs &&
    a.thisMonthReqPcs === b.thisMonthReqPcs &&
    a.availableStock === b.availableStock &&
    (a.originalMouldSize || "") === (b.originalMouldSize || "") &&
    (a.curingTimeMinutes || 0) === (b.curingTimeMinutes || 0) &&
    (a.curingTimeHours || 0) === (b.curingTimeHours || 0) &&
    (a.greenTyreWeight || 0) === (b.greenTyreWeight || 0)
  );
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let syncLockOwner: string | null = null;
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const requestedUrl =
      typeof body?.dropboxUrl === "string" ? body.dropboxUrl.trim() : "";
    const ifChanged = Boolean(body?.ifChanged);

    const db = await getDb();
    const metaCol = db.collection("sync_meta");
    const existingMeta = await metaCol.findOne({
      _id: "current" as unknown as never,
    });

    // Prevent concurrent auto-sync / manual-sync stampedes from duplicating work
    const lockOwner = crypto.randomUUID();
    const nowMs = Date.now();
    const lockUntilMs = nowMs + 55_000;
    const lockRes = await db.collection("app_flags").findOneAndUpdate(
      {
        _id: "sync_lock" as unknown as never,
        $or: [
          { lockedUntil: { $lt: nowMs } },
          { lockedUntil: { $exists: false } },
        ],
      },
      {
        $set: {
          owner: lockOwner,
          lockedUntil: lockUntilMs,
          updatedAt: new Date(nowMs).toISOString(),
        },
      },
      { upsert: true, returnDocument: "after" }
    ).catch(() => null);

    if (!lockRes || lockRes.owner !== lockOwner) {
      if (ifChanged && existingMeta) {
        return NextResponse.json({
          ok: true,
          unchanged: true,
          liveMonth: existingMeta.liveMonth,
          totalTyres: existingMeta.totalTyres,
          totalLiveOrders: existingMeta.totalLiveOrders,
          syncedAt: existingMeta.syncedAt,
          durationMs: Date.now() - startedAt,
        });
      }
    } else {
      syncLockOwner = lockOwner;
    }

    const savedUrl =
      (typeof existingMeta?.sourceUrl === "string" &&
        existingMeta.sourceUrl.trim()) ||
      process.env.DROPBOX_URL ||
      "";

    const isChangingUrl = Boolean(requestedUrl && requestedUrl !== savedUrl);

    if (isChangingUrl && !session.permissions.canChangeDropboxUrl) {
      return NextResponse.json(
        {
          error:
            "Only Admin and Avishka (Planning) can change the Dropbox link.",
        },
        { status: 403 }
      );
    }

    if (!ifChanged && !session.permissions.canSync) {
      return NextResponse.json(
        { error: "You do not have permission to sync Dropbox." },
        { status: 403 }
      );
    }

    const rawUrl = requestedUrl || savedUrl;
    if (!rawUrl) {
      return NextResponse.json(
        { error: "Dropbox URL is required." },
        { status: 400 }
      );
    }

    const downloadUrl = normalizeDropboxDownloadUrl(rawUrl);
    const ac = new AbortController();
    const response = await fetch(downloadUrl, {
      redirect: "follow",
      cache: "no-store",
      signal: ac.signal,
    });

    if (!response.ok) {
      return NextResponse.json(
        {
          error: `Failed to download Dropbox file (HTTP ${response.status}).`,
        },
        { status: 502 }
      );
    }

    const etag = response.headers.get("etag") || "";

    // Fast ETag short-circuit for auto-sync checks when URL hasn't changed
    if (
      ifChanged &&
      !isChangingUrl &&
      etag &&
      existingMeta?.dropboxEtag &&
      etag === existingMeta.dropboxEtag
    ) {
      ac.abort();
      return NextResponse.json({
        ok: true,
        unchanged: true,
        liveMonth: existingMeta.liveMonth,
        totalTyres: existingMeta.totalTyres,
        totalLiveOrders: existingMeta.totalLiveOrders,
        syncedAt: existingMeta.syncedAt,
        durationMs: Date.now() - startedAt,
      });
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const parsed = await parseOrderBalanceBuffer(buffer, rawUrl);

    const tyresHash = sha256(parsed.tyres);
    const ordersHash = sha256(parsed.orders);

    const tyresCol = db.collection<TyreBalanceRow>("tyres");
    const ordersCol = db.collection("orders");

    let tyresUpdated = 0;
    if (tyresHash !== existingMeta?.tyresHash) {
      const existingTyres = await tyresCol
        .find({}, { projection: { _id: 0 } })
        .toArray();

      if (existingTyres.length === 0) {
        if (parsed.tyres.length > 0) {
          await tyresCol.insertMany(parsed.tyres, { ordered: false });
          tyresUpdated = parsed.tyres.length;
        }
      } else {
        const existingMap = new Map<number, TyreBalanceRow>();
        for (const t of existingTyres) {
          existingMap.set(t.rowNum, t);
        }
        const newRowSet = new Set<number>();
        const bulkOps: Array<
          | {
              replaceOne: {
                filter: { rowNum: number };
                replacement: TyreBalanceRow;
                upsert: boolean;
              };
            }
          | { deleteMany: { filter: { rowNum: { $nin: number[] } } } }
        > = [];

        for (const row of parsed.tyres) {
          newRowSet.add(row.rowNum);
          const prev = existingMap.get(row.rowNum);
          if (!prev || !tyreEqual(prev, row)) {
            bulkOps.push({
              replaceOne: {
                filter: { rowNum: row.rowNum },
                replacement: row,
                upsert: true,
              },
            });
          }
        }

        if (existingTyres.some((t) => !newRowSet.has(t.rowNum))) {
          bulkOps.push({
            deleteMany: { filter: { rowNum: { $nin: Array.from(newRowSet) } } },
          });
        }

        tyresUpdated = bulkOps.length;
        if (bulkOps.length > 0) {
          await tyresCol.bulkWrite(bulkOps, { ordered: false });
        }
      }
    }

    let realloc = {
      totalScans: 0,
      totalAllocated: Number(existingMeta?.totalAllocated || 0),
      totalExcess: Number(existingMeta?.totalExcess || 0),
      newlyAllocatedFromExcess: 0,
    };

    // Deduplicate parsed orders by colLetter just in case
    const uniqueOrdersMap = new Map<string, LiveOrder>();
    for (const o of parsed.orders) {
      uniqueOrdersMap.set(o.colLetter, o);
    }
    const dedupedOrders = Array.from(uniqueOrdersMap.values());
    const newColLetters = dedupedOrders.map((o) => o.colLetter);

    const existingOrdersCount = await ordersCol.countDocuments({});
    if (
      ordersHash !== existingMeta?.ordersHash ||
      existingOrdersCount !== dedupedOrders.length
    ) {
      await ordersCol
        .createIndex({ colLetter: 1 }, { unique: true })
        .catch(() => {});

      const orderBulkOps = dedupedOrders.map((order) => ({
        replaceOne: {
          filter: { colLetter: order.colLetter },
          replacement: order,
          upsert: true,
        },
      }));
      if (orderBulkOps.length > 0) {
        await ordersCol.bulkWrite(orderBulkOps, { ordered: false });
      }
      await ordersCol.deleteMany({ colLetter: { $nin: newColLetters } });
      realloc = await reallocateAllScans(db);
    }

    const syncedAt = new Date().toISOString();
    await metaCol.updateOne(
      { _id: "current" as unknown as never },
      {
        $set: {
          liveMonth: parsed.liveMonth,
          sourceUrl: parsed.sourceUrl,
          totalTyres: parsed.totalTyres,
          totalLiveOrders: parsed.totalLiveOrders,
          dropboxEtag: etag || null,
          tyresHash,
          ordersHash,
          totalAllocated: realloc.totalAllocated,
          totalExcess: realloc.totalExcess,
          syncedAt,
        },
      },
      { upsert: true }
    );

    return NextResponse.json({
      ok: true,
      unchanged: false,
      liveMonth: parsed.liveMonth,
      totalTyres: parsed.totalTyres,
      totalLiveOrders: parsed.totalLiveOrders,
      tyresUpdated,
      reallocatedFromExcess: realloc.newlyAllocatedFromExcess,
      totalAllocated: realloc.totalAllocated,
      totalExcess: realloc.totalExcess,
      syncedAt,
      durationMs: Date.now() - startedAt,
    });
  } catch (err) {
    console.error("Sync error:", err);
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Sync failed.",
      },
      { status: 500 }
    );
  } finally {
    if (syncLockOwner) {
      try {
        const db = await getDb();
        await db
          .collection("app_flags")
          .deleteOne({
            _id: "sync_lock" as unknown as never,
            owner: syncLockOwner,
          });
      } catch {
        // ignore lock cleanup errors
      }
    }
  }
}
