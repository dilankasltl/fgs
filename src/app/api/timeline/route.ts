import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import type { LiveOrder } from "@/lib/excelParser";
import {
  FgsScanRecord,
  getFgsCountsByOrderAndPid,
} from "@/lib/fgsAllocator";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const TZ = "Asia/Colombo";

function formatColomboParts(iso: string): {
  date: string;
  month: string;
  hour: number;
  timeStr: string;
} {
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return { date: "", month: "", hour: 0, timeStr: "" };
  }
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value || "00";
  const year = get("year");
  const monthNum = get("month");
  const day = get("day");
  const rawHour = Number(get("hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = get("minute");
  const second = get("second");

  return {
    date: `${year}-${monthNum}-${day}`,
    month: `${year}-${monthNum}`,
    hour,
    timeStr: `${String(hour).padStart(2, "0")}:${minute}:${second}`,
  };
}

function getCurrentColomboDate(): { today: string; currentMonth: string } {
  const { date, month } = formatColomboParts(new Date().toISOString());
  return { today: date, currentMonth: month };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewTimeline) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const { searchParams } = new URL(req.url);
    const { today, currentMonth } = getCurrentColomboDate();

    const selectedDate = (searchParams.get("date") || today).trim();
    const selectedMonth = (
      searchParams.get("month") ||
      selectedDate.slice(0, 7) ||
      currentMonth
    ).trim();

    const [allScans, orders, counts, meta] = await Promise.all([
      db
        .collection("fgs_scans")
        .find({}, { projection: { _id: 0 } })
        .sort({ scannedAt: 1 })
        .toArray(),
      db
        .collection("orders")
        .find({}, { projection: { _id: 0 } })
        .sort({ colIndex: 1 })
        .toArray(),
      getFgsCountsByOrderAndPid(db),
      db
        .collection("sync_meta")
        .findOne({ _id: "current" as unknown as never }),
    ]);

    const typedScans = allScans as unknown as FgsScanRecord[];

    // Initialize 24 hourly buckets for selectedDate
    const hourly = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: `${pad2(h)}:00 - ${pad2((h + 1) % 24)}:00`,
      shortLabel: `${pad2(h)}-${pad2((h + 1) % 24)}`,
      total: 0,
      allocated: 0,
      excess: 0,
      outInvert: 0,
      ordersMap: new Map<
        string,
        { orderName: string; orderNo: string; qty: number }
      >(),
      scans: [] as Array<{
        barcode: string;
        pid2: string;
        tyreName: string;
        orderName: string;
        orderNo: string;
        status: string;
        fromOutInvert: boolean;
        scannedAt: string;
        timeStr: string;
      }>,
    }));

    // Daily buckets for selectedMonth
    const dailyMap = new Map<
      string,
      {
        date: string;
        total: number;
        allocated: number;
        excess: number;
        outInvert: number;
        ordersMap: Map<
          string,
          { orderName: string; orderNo: string; qty: number }
        >;
      }
    >();

    // Month order summary
    const monthOrdersMap = new Map<
      string,
      { orderName: string; orderNo: string; qty: number }
    >();

    let dateTotals = { total: 0, allocated: 0, excess: 0, outInvert: 0 };
    let monthTotals = { total: 0, allocated: 0, excess: 0, outInvert: 0 };

    for (const scan of typedScans) {
      const { date, month, hour, timeStr } = formatColomboParts(scan.scannedAt);
      const orderKey = scan.matchedOrderName || "EXCESS / UNALLOCATED";
      const isAllocated = scan.status === "allocated";
      const isInvert = Boolean(scan.fromOutInvert);

      if (date === selectedDate) {
        dateTotals.total += 1;
        if (isAllocated) dateTotals.allocated += 1;
        else dateTotals.excess += 1;
        if (isInvert) dateTotals.outInvert += 1;

        const bucket = hourly[hour];
        if (bucket) {
          bucket.total += 1;
          if (isAllocated) bucket.allocated += 1;
          else bucket.excess += 1;
          if (isInvert) bucket.outInvert += 1;

          const existingOrder = bucket.ordersMap.get(orderKey);
          if (existingOrder) {
            existingOrder.qty += 1;
          } else {
            bucket.ordersMap.set(orderKey, {
              orderName: orderKey,
              orderNo: scan.matchedOrderNo || "",
              qty: 1,
            });
          }

          bucket.scans.push({
            barcode: scan.barcode,
            pid2: scan.pid2,
            tyreName: scan.tyreName,
            orderName: scan.matchedOrderName || "",
            orderNo: scan.matchedOrderNo || "",
            status: scan.status,
            fromOutInvert: isInvert,
            scannedAt: scan.scannedAt,
            timeStr,
          });
        }
      }

      if (month === selectedMonth) {
        monthTotals.total += 1;
        if (isAllocated) monthTotals.allocated += 1;
        else monthTotals.excess += 1;
        if (isInvert) monthTotals.outInvert += 1;

        const mOrd = monthOrdersMap.get(orderKey);
        if (mOrd) mOrd.qty += 1;
        else {
          monthOrdersMap.set(orderKey, {
            orderName: orderKey,
            orderNo: scan.matchedOrderNo || "",
            qty: 1,
          });
        }

        let dayBucket = dailyMap.get(date);
        if (!dayBucket) {
          dayBucket = {
            date,
            total: 0,
            allocated: 0,
            excess: 0,
            outInvert: 0,
            ordersMap: new Map(),
          };
          dailyMap.set(date, dayBucket);
        }
        dayBucket.total += 1;
        if (isAllocated) dayBucket.allocated += 1;
        else dayBucket.excess += 1;
        if (isInvert) dayBucket.outInvert += 1;

        const dOrd = dayBucket.ordersMap.get(orderKey);
        if (dOrd) dOrd.qty += 1;
        else {
          dayBucket.ordersMap.set(orderKey, {
            orderName: orderKey,
            orderNo: scan.matchedOrderNo || "",
            qty: 1,
          });
        }
      }
    }

    const hourlyResult = hourly.map((b) => ({
      hour: b.hour,
      label: b.label,
      shortLabel: b.shortLabel,
      total: b.total,
      allocated: b.allocated,
      excess: b.excess,
      outInvert: b.outInvert,
      orders: Array.from(b.ordersMap.values()).sort((a, b) => b.qty - a.qty),
      scans: b.scans.slice().reverse(),
    }));

    const dailyResult = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        date: d.date,
        total: d.total,
        allocated: d.allocated,
        excess: d.excess,
        outInvert: d.outInvert,
        orders: Array.from(d.ordersMap.values()).sort((a, b) => b.qty - a.qty),
      }));

    // Build shortages ("adu ewa") from live orders
    const typedOrders = orders as unknown as LiveOrder[];
    const shortages = typedOrders
      .map((order) => {
        const fgsTotal = counts.byOrder.get(order.colLetter) || 0;
        const balance = Math.max(0, order.orderQty - fgsTotal);
        const shortageItems = order.items
          .map((item) => {
            const key = `${order.colLetter}::${item.pid2.trim().toUpperCase()}`;
            const fgsCount = counts.byOrderAndPid.get(key) || 0;
            const itemBal = Math.max(0, item.qty - fgsCount);
            return {
              pid2: item.pid2,
              tyreName: item.tyreName,
              orderQty: item.qty,
              fgsCount,
              balance: itemBal,
              availableStock: item.availableStock,
            };
          })
          .filter((it) => it.balance > 0);

        return {
          colLetter: order.colLetter,
          orderNo: order.orderNo,
          orderName: order.orderName,
          month: order.month,
          orderQty: order.orderQty,
          fgsTotal,
          balance,
          shortageItems,
        };
      })
      .filter((o) => o.balance > 0);

    const overallOrderStats = {
      totalOrders: typedOrders.length,
      completedOrders: typedOrders.length - shortages.length,
      pendingOrders: shortages.length,
      totalOrderQty: typedOrders.reduce((s, o) => s + o.orderQty, 0),
      totalFgsQty: typedOrders.reduce(
        (s, o) => s + (counts.byOrder.get(o.colLetter) || 0),
        0
      ),
      totalBalanceQty: shortages.reduce((s, o) => s + o.balance, 0),
    };

    return NextResponse.json({
      timezone: TZ,
      selectedDate,
      selectedMonth,
      today,
      currentMonth,
      liveMonth: meta?.liveMonth || "",
      dateTotals,
      monthTotals,
      hourly: hourlyResult,
      daily: dailyResult,
      monthOrders: Array.from(monthOrdersMap.values()).sort(
        (a, b) => b.qty - a.qty
      ),
      shortages,
      overallOrderStats,
    });
  } catch (err) {
    console.error("TIME LINE GET error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load timeline data.",
      },
      { status: 500 }
    );
  }
}
