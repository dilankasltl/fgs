import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import type { LiveOrder } from "@/lib/excelParser";
import { getFgsCountsByOrderAndPid } from "@/lib/fgsAllocator";
import { computeGtInspectionPending } from "@/lib/gtAllocator";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

function attachFgsToOrders(
  orders: LiveOrder[],
  counts: { byOrderAndPid: Map<string, number>; byOrder: Map<string, number> },
  gtCounts?: { byOrderAndPid: Map<string, number>; byOrder: Map<string, number> }
) {
  return orders.map((order) => ({
    ...order,
    fgsTotal: counts.byOrder.get(order.colLetter) || 0,
    inspectionPendingTotal: gtCounts?.byOrder.get(order.colLetter) || 0,
    items: order.items.map((item) => {
      const key = `${order.colLetter}::${item.pid2.trim().toUpperCase()}`;
      return {
        ...item,
        fgsCount: counts.byOrderAndPid.get(key) || 0,
        inspectionPendingCount: gtCounts?.byOrderAndPid.get(key) || 0,
      };
    }),
  }));
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await getDb();
    const { searchParams } = new URL(req.url);
    const view = searchParams.get("view") || "all";

    const meta = await db
      .collection("sync_meta")
      .findOne({ _id: "current" as unknown as never });

    if (view === "orders") {
      if (!session.permissions.canViewFgs) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const [orders, counts] = await Promise.all([
        db
          .collection("orders")
          .find({}, { projection: { _id: 0 } })
          .sort({ colIndex: 1 })
          .toArray(),
        getFgsCountsByOrderAndPid(db),
      ]);
      const typedOrders = orders as unknown as LiveOrder[];
      const gtResult = await computeGtInspectionPending(db, typedOrders, counts);
      return NextResponse.json({
        meta,
        orders: attachFgsToOrders(typedOrders, counts, gtResult),
      });
    }

    if (view === "balance") {
      const q = (searchParams.get("q") || "").trim();
      const onlyActive = searchParams.get("onlyActive") === "true";
      const page = Math.max(1, Number(searchParams.get("page") || "1"));
      const limit = Math.min(200, Math.max(10, Number(searchParams.get("limit") || "50")));

      const filter: Record<string, unknown> = {};
      if (q) {
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
          { pid2: { $regex: escaped, $options: "i" } },
          { tyreName: { $regex: escaped, $options: "i" } },
        ];
      }
      if (onlyActive) {
        filter.$and = [
          {
            $or: [
              { totalReqPcs: { $gt: 0 } },
              { thisMonthReqPcs: { $gt: 0 } },
              { totalProdBalance: { $gt: 0 } },
              { thisMonthProdBalance: { $gt: 0 } },
              { availableStock: { $gt: 0 } },
              { left: { $nin: ["-", ""] } },
              { right: { $nin: ["-", ""] } },
            ],
          },
        ];
      }

      const tyresCol = db.collection("tyres");
      const [total, tyres] = await Promise.all([
        tyresCol.countDocuments(filter),
        tyresCol
          .find(filter, { projection: { _id: 0 } })
          .sort({ rowNum: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .toArray(),
      ]);

      return NextResponse.json({
        meta,
        tyres,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
    }

    // Default: return meta + orders + first page of tyres
    const [orders, counts, totalTyresCount, tyres] = await Promise.all([
      db
        .collection("orders")
        .find({}, { projection: { _id: 0 } })
        .sort({ colIndex: 1 })
        .toArray(),
      getFgsCountsByOrderAndPid(db),
      db.collection("tyres").countDocuments({}),
      db
        .collection("tyres")
        .find({}, { projection: { _id: 0 } })
        .sort({ rowNum: 1 })
        .limit(50)
        .toArray(),
    ]);

    const typedDefaultOrders = orders as unknown as LiveOrder[];
    const gtDefaultResult = await computeGtInspectionPending(
      db,
      typedDefaultOrders,
      counts
    );

    return NextResponse.json({
      meta,
      orders: attachFgsToOrders(typedDefaultOrders, counts, gtDefaultResult),
      tyres,
      totalTyresCount,
    });
  } catch (err) {
    console.error("Fetch data error:", err);
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load data.",
      },
      { status: 500 }
    );
  }
}
