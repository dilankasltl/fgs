import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import {
  normalizeDropboxDownloadUrl,
  parseOrderBalanceBuffer,
} from "@/lib/excelParser";
import { reallocateAllScans } from "@/lib/fgsAllocator";
import { getSessionUser } from "@/lib/auth";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canSync) {
      return NextResponse.json(
        { error: "You do not have permission to sync Dropbox." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawUrl =
      (typeof body?.dropboxUrl === "string" && body.dropboxUrl.trim()) ||
      process.env.DROPBOX_URL ||
      "";

    if (!rawUrl) {
      return NextResponse.json(
        { error: "Dropbox URL is required." },
        { status: 400 }
      );
    }

    const downloadUrl = normalizeDropboxDownloadUrl(rawUrl);
    const response = await fetch(downloadUrl, {
      redirect: "follow",
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json(
        {
          error: `Failed to download Dropbox file (HTTP ${response.status}).`,
        },
        { status: 502 }
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const parsed = await parseOrderBalanceBuffer(buffer, rawUrl);

    const db = await getDb();
    const tyresCol = db.collection("tyres");
    const ordersCol = db.collection("orders");
    const metaCol = db.collection("sync_meta");

    await Promise.all([
      tyresCol.deleteMany({}),
      ordersCol.deleteMany({}),
    ]);

    if (parsed.tyres.length > 0) {
      await tyresCol.insertMany(parsed.tyres, { ordered: false });
    }
    if (parsed.orders.length > 0) {
      await ordersCol.insertMany(parsed.orders, { ordered: false });
    }

    const realloc = await reallocateAllScans(db);

    const syncedAt = new Date().toISOString();
    await metaCol.updateOne(
      { _id: "current" as unknown as never },
      {
        $set: {
          liveMonth: parsed.liveMonth,
          sourceUrl: parsed.sourceUrl,
          totalTyres: parsed.totalTyres,
          totalLiveOrders: parsed.totalLiveOrders,
          syncedAt,
        },
      },
      { upsert: true }
    );

    return NextResponse.json({
      ok: true,
      liveMonth: parsed.liveMonth,
      totalTyres: parsed.totalTyres,
      totalLiveOrders: parsed.totalLiveOrders,
      reallocatedFromExcess: realloc.newlyAllocatedFromExcess,
      totalAllocated: realloc.totalAllocated,
      totalExcess: realloc.totalExcess,
      syncedAt,
    });
  } catch (err) {
    console.error("Sync error:", err);
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Sync failed.",
      },
      { status: 500 }
    );
  }
}
