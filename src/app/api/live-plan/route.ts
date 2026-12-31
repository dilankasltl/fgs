import { NextRequest, NextResponse } from "next/server";
import type { Db } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { getSessionUser } from "@/lib/auth";
import type { TyreBalanceRow } from "@/lib/excelParser";
import {
  computePressScheduleWithMouldChange,
  DEFAULT_PRESS_LINES,
  type LoadingTimeItem,
  makeId,
} from "@/lib/livePlanDefaults";

export const dynamic = "force-dynamic";

export interface StoredMouldSlotDoc {
  slotId: string;
  livePid2: string;
  changingPid2: string;
  noOfTyres: number;
}

export interface StoredPressDoc {
  pressId: string;
  pressName: string;
  startTime: string; // HH:MM (e.g. "08:40")
  default4Applied?: boolean;
  slots: StoredMouldSlotDoc[];
  livePid2?: string;
  changingPid2?: string;
  noOfTyres?: number;
}

export interface StoredPressLineDoc {
  lineId: string;
  name: string;
  sortOrder: number;
  presses: StoredPressDoc[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface MouldSlotView {
  pid2: string;
  tyreName: string;
  totalProdBalance: number | null;
  thisMonthProdBalance: number | null;
  curingTimeMinutes: number;
  curingTimeHours: number;
  greenTyreWeight: number;
}

export interface LivePlanSlotView {
  slotId: string;
  live: MouldSlotView;
  changing: MouldSlotView;
  curingTimeMinutes: number;
  curingTimeHours: number;
  greenTyreWeight: number;
  dayNoOfTyres: number;
  nightNoOfTyres: number;
  noOfTyres: number;
}

export interface LivePlanPressView {
  pressId: string;
  pressName: string;
  startTime: string;
  maxCuringMinutes: number;
  finalMaxCuringMinutes?: number;
  transitionLoadingNumber?: number | null;
  loadingTimes: LoadingTimeItem[];
  dayPlanTyres: number;
  nightPlanTyres: number;
  totalPlanTyres: number;
  dayPlanWeight: number;
  nightPlanWeight: number;
  totalPlanWeight: number;
  slots: LivePlanSlotView[];
}

export interface LivePlanLineView {
  lineId: string;
  name: string;
  sortOrder: number;
  pressCount: number;
  dayPlanTyres: number;
  nightPlanTyres: number;
  totalPlanTyres: number;
  dayPlanWeight: number;
  nightPlanWeight: number;
  totalPlanWeight: number;
  presses: LivePlanPressView[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function getTyreCuringMinutes(t: TyreBalanceRow): number {
  if (typeof t.curingTimeMinutes === "number" && t.curingTimeMinutes > 0) {
    return Math.round(t.curingTimeMinutes);
  }
  if (typeof t.curingTimeHours === "number" && t.curingTimeHours > 0) {
    return Math.round(t.curingTimeHours * 60);
  }
  return 0;
}

function buildDefaultSlots(pressId: string, count = 4): StoredMouldSlotDoc[] {
  return Array.from({ length: count }, (_, idx) => ({
    slotId: `${pressId}-s${idx + 1}`,
    livePid2: "",
    changingPid2: "",
    noOfTyres: 5,
  }));
}

function normalizePressSlots(p: StoredPressDoc): StoredMouldSlotDoc[] {
  if (Array.isArray(p.slots) && p.slots.length > 0) {
    return p.slots.map((s, idx) => ({
      slotId: s.slotId || `${p.pressId}-s${idx + 1}`,
      livePid2: s.livePid2 || "",
      changingPid2: s.changingPid2 || "",
      noOfTyres:
        typeof s.noOfTyres === "number" && s.noOfTyres >= 0 ? s.noOfTyres : 5,
    }));
  }
  return buildDefaultSlots(p.pressId, 4);
}

async function ensureSeededLines(db: Db): Promise<StoredPressLineDoc[]> {
  const col = db.collection<StoredPressLineDoc>("live_plan_lines");
  const existing = await col
    .find({}, { projection: { _id: 0 } })
    .sort({ sortOrder: 1 })
    .toArray();

  if (existing.length > 0) {
    for (const line of existing) {
      let lineChanged = false;
      for (const p of line.presses || []) {
        if (!Array.isArray(p.slots) || p.slots.length === 0) {
          lineChanged = true;
          p.slots = normalizePressSlots(p);
          p.default4Applied = true;
        } else if (!p.default4Applied) {
          lineChanged = true;
          if (
            p.slots.length === 1 &&
            !p.slots[0].livePid2 &&
            !p.slots[0].changingPid2
          ) {
            p.slots = buildDefaultSlots(p.pressId, 4);
          }
          p.default4Applied = true;
        }
      }
      if (lineChanged) {
        await col.updateOne(
          { lineId: line.lineId },
          { $set: { presses: line.presses } }
        );
      }
    }
    return existing;
  }

  const now = new Date().toISOString();
  const docs: StoredPressLineDoc[] = DEFAULT_PRESS_LINES.map((line, lIdx) => ({
    lineId: line.lineId,
    name: line.name,
    sortOrder: lIdx + 1,
    presses: line.presses.map((pName, pIdx) => {
      const pressId = `${line.lineId}-p${pIdx + 1}`;
      return {
        pressId,
        pressName: pName,
        startTime: "",
        default4Applied: true,
        slots: buildDefaultSlots(pressId, 4),
      };
    }),
    updatedBy: "system",
    updatedAt: now,
  }));

  await col.insertMany(docs, { ordered: true });
  return docs;
}

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!session.permissions.canViewPlanning) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const [rawLines, tyres] = await Promise.all([
      ensureSeededLines(db),
      db
        .collection<TyreBalanceRow>("tyres")
        .find(
          {
            $or: [
              { pid: { $nin: ["", null as unknown as string] } },
              { pid2: { $nin: ["", null as unknown as string] } },
            ],
          },
          {
            projection: {
              _id: 0,
              pid: 1,
              pid2: 1,
              tyreName: 1,
              totalProdBalance: 1,
              thisMonthProdBalance: 1,
              curingTimeMinutes: 1,
              curingTimeHours: 1,
              greenTyreWeight: 1,
              originalMouldSize: 1,
            },
          }
        )
        .sort({ rowNum: 1 })
        .toArray() as unknown as Promise<TyreBalanceRow[]>,
    ]);

    const byPid = new Map<string, TyreBalanceRow>();
    const byFallbackPid2 = new Map<string, TyreBalanceRow>();
    const catalog = [];
    for (const t of tyres) {
      const colAPid = (t.pid || "").trim();
      const colBPid2 = (t.pid2 || "").trim();
      const primaryPid = colAPid || colBPid2;
      if (!primaryPid) continue;

      const primaryKey = primaryPid.toUpperCase();
      if (!byPid.has(primaryKey)) {
        byPid.set(primaryKey, t);
        const curingTimeMinutes = getTyreCuringMinutes(t);
        catalog.push({
          pid2: primaryPid,
          tyreName: (t.tyreName || "").trim(),
          totalProdBalance: t.totalProdBalance ?? 0,
          thisMonthProdBalance: t.thisMonthProdBalance ?? 0,
          curingTimeMinutes,
          curingTimeHours: round2(curingTimeMinutes / 60),
          greenTyreWeight: round3(t.greenTyreWeight ?? 0),
          originalMouldSize: (t.originalMouldSize || "").trim(),
        });
      }
      if (colBPid2) {
        const p2Key = colBPid2.toUpperCase();
        if (!byFallbackPid2.has(p2Key)) {
          byFallbackPid2.set(p2Key, t);
        }
      }
    }

    function resolveSlot(pidRaw: string): MouldSlotView {
      const trimmed = (pidRaw || "").trim();
      if (!trimmed) {
        return {
          pid2: "",
          tyreName: "",
          totalProdBalance: null,
          thisMonthProdBalance: null,
          curingTimeMinutes: 0,
          curingTimeHours: 0,
          greenTyreWeight: 0,
        };
      }
      const upper = trimmed.toUpperCase();
      const match = byPid.get(upper) || byFallbackPid2.get(upper);
      if (!match) {
        return {
          pid2: trimmed,
          tyreName: "Not found in sheet",
          totalProdBalance: null,
          thisMonthProdBalance: null,
          curingTimeMinutes: 0,
          curingTimeHours: 0,
          greenTyreWeight: 0,
        };
      }
      const resolvedPid = (match.pid || match.pid2 || "").trim();
      const curingTimeMinutes = getTyreCuringMinutes(match);
      return {
        pid2: resolvedPid,
        tyreName: (match.tyreName || "").trim(),
        totalProdBalance: match.totalProdBalance ?? 0,
        thisMonthProdBalance: match.thisMonthProdBalance ?? 0,
        curingTimeMinutes,
        curingTimeHours: round2(curingTimeMinutes / 60),
        greenTyreWeight: round3(match.greenTyreWeight ?? 0),
      };
    }

    const lines: LivePlanLineView[] = rawLines.map((line) => {
      let lineTotalTyres = 0;
      let lineDayTyres = 0;
      let lineNightTyres = 0;
      let lineDayWeight = 0;
      let lineNightWeight = 0;
      let lineTotalWeight = 0;

      const presses: LivePlanPressView[] = (line.presses || []).map((p) => {
        const rawSlots = normalizePressSlots(p);
        const resolved = rawSlots.map((s) => ({
          slotId: s.slotId,
          live: resolveSlot(s.livePid2),
          changing: resolveSlot(s.changingPid2),
          storedNoOfTyres: s.noOfTyres,
        }));

        const activeMouldsCount = resolved.filter((r) =>
          Boolean(r.live.pid2)
        ).length;

        const scheduleRes = computePressScheduleWithMouldChange(
          p.startTime || "",
          resolved.map((r) => ({
            livePid2: r.live.pid2,
            liveCuringMinutes: r.live.curingTimeMinutes,
            liveTotalProdBalance: r.live.totalProdBalance,
            liveGreenWeight: r.live.greenTyreWeight,
            changingPid2: r.changing.pid2,
            changingCuringMinutes: r.changing.curingTimeMinutes,
            changingGreenWeight: r.changing.greenTyreWeight,
          }))
        );

        const maxCuringMinutes = scheduleRes.initialMaxCuringMinutes;
        const loadingTimes = scheduleRes.loadingTimes;
        const scheduledCount = loadingTimes.length;
        const dayLoadingsCount = loadingTimes.filter(
          (lt) => lt.shift === "DAY"
        ).length;
        const nightLoadingsCount = loadingTimes.filter(
          (lt) => lt.shift === "NIGHT"
        ).length;

        const dayPlanTyres = activeMouldsCount * dayLoadingsCount;
        const nightPlanTyres = activeMouldsCount * nightLoadingsCount;

        let pressTotalTyres = 0;
        let pressDayWeight = 0;
        let pressNightWeight = 0;
        let pressTotalWeight = 0;

        const slots: LivePlanSlotView[] = resolved.map((r, sIdx) => {
          const isAssigned = Boolean(r.live.pid2);
          const dayNoOfTyres = scheduledCount > 0 ? dayLoadingsCount : 0;
          const nightNoOfTyres = scheduledCount > 0 ? nightLoadingsCount : 0;
          const effectiveNoOfTyres =
            scheduledCount > 0 ? scheduledCount : r.storedNoOfTyres;
          if (isAssigned) {
            pressTotalTyres += effectiveNoOfTyres;
            if (scheduledCount > 0) {
              const sw = scheduleRes.slotWeights[sIdx];
              pressDayWeight = round3(pressDayWeight + sw.dayWeight);
              pressNightWeight = round3(pressNightWeight + sw.nightWeight);
              pressTotalWeight = round3(pressTotalWeight + sw.totalWeight);
            } else {
              pressDayWeight = round3(
                pressDayWeight + r.live.greenTyreWeight * dayNoOfTyres
              );
              pressNightWeight = round3(
                pressNightWeight + r.live.greenTyreWeight * nightNoOfTyres
              );
              pressTotalWeight = round3(
                pressTotalWeight + r.live.greenTyreWeight * effectiveNoOfTyres
              );
            }
          }
          return {
            slotId: r.slotId,
            live: r.live,
            changing: r.changing,
            curingTimeMinutes: r.live.curingTimeMinutes,
            curingTimeHours: r.live.curingTimeHours,
            greenTyreWeight: r.live.greenTyreWeight,
            dayNoOfTyres,
            nightNoOfTyres,
            noOfTyres: effectiveNoOfTyres,
          };
        });

        lineDayTyres += dayPlanTyres;
        lineNightTyres += nightPlanTyres;
        lineTotalTyres += pressTotalTyres;
        lineDayWeight = round3(lineDayWeight + pressDayWeight);
        lineNightWeight = round3(lineNightWeight + pressNightWeight);
        lineTotalWeight = round3(lineTotalWeight + pressTotalWeight);

        return {
          pressId: p.pressId,
          pressName: p.pressName,
          startTime: p.startTime || "",
          maxCuringMinutes,
          finalMaxCuringMinutes: scheduleRes.finalMaxCuringMinutes,
          transitionLoadingNumber: scheduleRes.transitionLoadingNumber,
          loadingTimes,
          dayPlanTyres,
          nightPlanTyres,
          totalPlanTyres: pressTotalTyres,
          dayPlanWeight: round2(pressDayWeight),
          nightPlanWeight: round2(pressNightWeight),
          totalPlanWeight: round2(pressTotalWeight),
          slots,
        };
      });

      return {
        lineId: line.lineId,
        name: line.name,
        sortOrder: line.sortOrder,
        pressCount: presses.length,
        dayPlanTyres: lineDayTyres,
        nightPlanTyres: lineNightTyres,
        totalPlanTyres: lineTotalTyres,
        dayPlanWeight: round2(lineDayWeight),
        nightPlanWeight: round2(lineNightWeight),
        totalPlanWeight: round2(lineTotalWeight),
        presses,
      };
    });

    const summary = {
      totalLines: lines.length,
      totalPresses: lines.reduce((s, l) => s + l.pressCount, 0),
      totalSlots: lines.reduce(
        (s, l) => s + l.presses.reduce((ps, p) => ps + p.slots.length, 0),
        0
      ),
      runningAssigned: lines.reduce(
        (s, l) =>
          s +
          l.presses.reduce(
            (ps, p) => ps + p.slots.filter((sl) => Boolean(sl.live.pid2)).length,
            0
          ),
        0
      ),
      changingAssigned: lines.reduce(
        (s, l) =>
          s +
          l.presses.reduce(
            (ps, p) =>
              ps + p.slots.filter((sl) => Boolean(sl.changing.pid2)).length,
            0
          ),
        0
      ),
      dayPlanTyres: lines.reduce((s, l) => s + l.dayPlanTyres, 0),
      nightPlanTyres: lines.reduce((s, l) => s + l.nightPlanTyres, 0),
      totalPlanTyres: lines.reduce((s, l) => s + l.totalPlanTyres, 0),
      dayPlanWeight: round2(
        lines.reduce((s, l) => s + l.dayPlanWeight, 0)
      ),
      nightPlanWeight: round2(
        lines.reduce((s, l) => s + l.nightPlanWeight, 0)
      ),
      totalPlanWeight: round2(
        lines.reduce((s, l) => s + l.totalPlanWeight, 0)
      ),
    };

    return NextResponse.json({
      summary,
      lines,
      catalog,
    });
  } catch (err) {
    console.error("Live Plan GET error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load Live Plan.",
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
    if (!session.permissions.canEditPlanning) {
      return NextResponse.json(
        { error: "Only Admin and Avishka (Planning) can edit LIVE PLAN." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();
    const db = await getDb();
    await ensureSeededLines(db);
    const col = db.collection<StoredPressLineDoc>("live_plan_lines");
    const now = new Date().toISOString();

    if (action === "add_line") {
      const name = String(body?.name || "").trim();
      if (!name) {
        return NextResponse.json(
          { error: "Press Line name is required." },
          { status: 400 }
        );
      }
      const last = await col.find({}).sort({ sortOrder: -1 }).limit(1).toArray();
      const nextSort = (last[0]?.sortOrder ?? 0) + 1;
      const lineId = String(body?.lineId || "").trim() || makeId("line");
      await col.insertOne({
        lineId,
        name,
        sortOrder: nextSort,
        presses: [],
        updatedBy: session.user.username,
        updatedAt: now,
      });
      return NextResponse.json({ ok: true, lineId });
    }

    if (action === "rename_line") {
      const lineId = String(body?.lineId || "").trim();
      const name = String(body?.name || "").trim();
      if (!lineId || !name) {
        return NextResponse.json(
          { error: "lineId and name are required." },
          { status: 400 }
        );
      }
      await col.updateOne(
        { lineId },
        { $set: { name, updatedBy: session.user.username, updatedAt: now } }
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "delete_line") {
      const lineId = String(body?.lineId || "").trim();
      if (!lineId) {
        return NextResponse.json(
          { error: "lineId is required." },
          { status: 400 }
        );
      }
      await col.deleteOne({ lineId });
      return NextResponse.json({ ok: true });
    }

    if (action === "add_press") {
      const lineId = String(body?.lineId || "").trim();
      const pressName = String(body?.pressName || "").trim();
      if (!lineId || !pressName) {
        return NextResponse.json(
          { error: "lineId and pressName are required." },
          { status: 400 }
        );
      }
      const pressId = String(body?.pressId || "").trim() || makeId("press");
      await col.updateOne(
        { lineId },
        {
          $push: {
            presses: {
              pressId,
              pressName,
              startTime: "",
              default4Applied: true,
              slots: buildDefaultSlots(pressId, 4),
            },
          },
          $set: { updatedBy: session.user.username, updatedAt: now },
        }
      );
      return NextResponse.json({ ok: true, pressId });
    }

    if (action === "delete_press") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      if (!lineId || !pressId) {
        return NextResponse.json(
          { error: "lineId and pressId are required." },
          { status: 400 }
        );
      }
      await col.updateOne(
        { lineId },
        {
          $pull: { presses: { pressId } },
          $set: { updatedBy: session.user.username, updatedAt: now },
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "update_press") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      if (!lineId || !pressId) {
        return NextResponse.json(
          { error: "lineId and pressId are required." },
          { status: 400 }
        );
      }
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }

      const updated: StoredPressDoc = {
        ...existingPress,
        slots: normalizePressSlots(existingPress),
      };
      if (body?.pressName !== undefined) {
        const pn = String(body.pressName).trim();
        if (!pn) {
          return NextResponse.json(
            { error: "Press name cannot be empty." },
            { status: 400 }
          );
        }
        updated.pressName = pn;
      }
      if (body?.startTime !== undefined) {
        updated.startTime = String(body.startTime).trim();
      }

      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$": updated,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "add_slot") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }
      const slots = normalizePressSlots(existingPress);
      const slotId = String(body?.slotId || "").trim() || makeId("slot");
      slots.push({
        slotId,
        livePid2: "",
        changingPid2: "",
        noOfTyres: 5,
      });

      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$.default4Applied": true,
            "presses.$.slots": slots,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true, slotId });
    }

    if (action === "remove_slot") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      const slotId = String(body?.slotId || "").trim();
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }
      const slots = normalizePressSlots(existingPress).filter(
        (s) => s.slotId !== slotId
      );
      if (slots.length === 0) {
        slots.push({
          slotId: makeId("slot"),
          livePid2: "",
          changingPid2: "",
          noOfTyres: 5,
        });
      }
      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$.default4Applied": true,
            "presses.$.slots": slots,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "update_slot") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      const slotId = String(body?.slotId || "").trim();
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }
      const slots = normalizePressSlots(existingPress);
      const slotIdx = slots.findIndex((s) => s.slotId === slotId);
      if (slotIdx === -1) {
        return NextResponse.json(
          { error: "Mould slot not found." },
          { status: 404 }
        );
      }

      const nextSlot = { ...slots[slotIdx] };
      if (body?.livePid2 !== undefined) {
        nextSlot.livePid2 = String(body.livePid2).trim();
      }
      if (body?.changingPid2 !== undefined) {
        nextSlot.changingPid2 = String(body.changingPid2).trim();
      }
      if (body?.noOfTyres !== undefined) {
        const n = Number(body.noOfTyres);
        if (!Number.isFinite(n) || n < 0) {
          return NextResponse.json(
            { error: "No of Tyre must be 0 or greater." },
            { status: 400 }
          );
        }
        nextSlot.noOfTyres = n;
      }
      slots[slotIdx] = nextSlot;

      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$.default4Applied": true,
            "presses.$.slots": slots,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true, slot: nextSlot });
    }

    if (action === "swap_slot_to_live") {
      const lineId = String(body?.lineId || "").trim();
      const pressId = String(body?.pressId || "").trim();
      const slotId = String(body?.slotId || "").trim();
      const lineDoc = await col.findOne({ lineId });
      const existingPress = lineDoc?.presses.find((p) => p.pressId === pressId);
      if (!existingPress) {
        return NextResponse.json({ error: "Press not found." }, { status: 404 });
      }
      const slots = normalizePressSlots(existingPress);
      const slotIdx = slots.findIndex((s) => s.slotId === slotId);
      if (slotIdx === -1) {
        return NextResponse.json(
          { error: "Mould slot not found." },
          { status: 404 }
        );
      }
      if (!slots[slotIdx].changingPid2) {
        return NextResponse.json(
          { error: "MOULD CHANGING PID2 is empty." },
          { status: 400 }
        );
      }
      slots[slotIdx] = {
        ...slots[slotIdx],
        livePid2: slots[slotIdx].changingPid2,
        changingPid2: "",
      };

      await col.updateOne(
        { lineId, "presses.pressId": pressId },
        {
          $set: {
            "presses.$.default4Applied": true,
            "presses.$.slots": slots,
            updatedBy: session.user.username,
            updatedAt: now,
          },
        }
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    console.error("Live Plan POST error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update Live Plan.",
      },
      { status: 500 }
    );
  }
}
