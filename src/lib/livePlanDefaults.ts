export interface DefaultPressLineSpec {
  lineId: string;
  name: string;
  presses: string[];
}

export const HANDLING_TIME_MINUTES = 20;
export const NEXT_DAY_CUTOFF_MINUTES = 31 * 60; // 07:00 AM next day (strictly before 07:00 AM)

export const DEFAULT_PRESS_LINES: DefaultPressLineSpec[] = [
  {
    lineId: "line-01",
    name: "Line 01",
    presses: [
      "CP 401-A",
      "CP 401-B",
      "CP 502-A",
      "CP 502-B",
      "CP 402-A",
      "CP 402-B",
      "CP 501-A",
      "CP 501-B",
      "CP 651-A",
      "CP 651-B",
      "CP 1001-A",
      "CP 1001-B",
      "CP 851-A",
      "CP 851-B",
    ],
  },
  {
    lineId: "line-02-pob",
    name: "Line 02-POB",
    presses: ["CP 102", "CP 103", "CP 104", "CP 105", "CP 106"],
  },
  {
    lineId: "line-02-srt",
    name: "Line 02-SRT",
    presses: [
      "CP 303-A",
      "CP 303-B",
      "CP 304-A",
      "CP 304-B",
      "CP 305-A",
      "CP 305-B",
    ],
  },
  {
    lineId: "line-03",
    name: "Line 03",
    presses: [
      "CP 151",
      "CP 152",
      "CP 153",
      "CP 154",
      "CP 155",
      "CP 156",
      "CP 157",
      "CP 158",
      "CP 159",
      "CP 160",
      "CP 161",
      "CP 162",
      "CP 107",
    ],
  },
  {
    lineId: "tlh-line",
    name: "TLH LINE",
    presses: [
      "BLU 1500-A",
      "BLU 1500-B",
      "BLU 1500-C",
      "BLU 1500-D",
      "BLU 1500-E",
      "BLU 1500-F",
      "CP 3000",
    ],
  },
];

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export function formatDurationHMM(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return "";
  const mins = Math.round(totalMinutes);
  const hh = Math.floor(mins / 60);
  const mm = mins % 60;
  return `${hh}:${String(mm).padStart(2, "0")}`;
}

export function formatClock12h(totalMinutesSinceMidnight: number): string {
  const norm = ((Math.round(totalMinutesSinceMidnight) % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const mm = norm % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${period}`;
}

export const START_TIME_OPTIONS: Array<{ value: string; label: string }> = (() => {
  const opts: Array<{ value: string; label: string }> = [];
  // 07:00 AM (420 min) through 12:00 PM (720 min) in 10-minute increments
  for (let m = 7 * 60; m <= 12 * 60; m += 10) {
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    opts.push({
      value: `${hh}:${mm}`,
      label: formatClock12h(m),
    });
  }
  return opts;
})();

export interface LoadingTimeItem {
  timeLabel: string;
  isNextDay: boolean;
  shift: "DAY" | "NIGHT";
  curingMinutes?: number;
  mouldChanged?: boolean;
}

export interface PressScheduleSlotInput {
  livePid2: string;
  liveCuringMinutes: number;
  liveTotalProdBalance: number | null;
  liveGreenWeight: number;
  changingPid2: string;
  changingCuringMinutes: number;
  changingGreenWeight: number;
}

export interface PressScheduleResult {
  initialMaxCuringMinutes: number;
  finalMaxCuringMinutes: number;
  transitionLoadingNumber: number | null;
  loadingTimes: LoadingTimeItem[];
  slotWeights: Array<{
    dayWeight: number;
    nightWeight: number;
    totalWeight: number;
  }>;
}

/**
 * Generates press loading times starting from Start Time + 20m handling time.
 * Normally steps by (liveMaxCuringMinutes + 20m).
 *
 * Mould-change step-up rule:
 * If any LIVE RUNNING slot has a MOULD CHANGING mould in front of it whose
 * curing time is strictly greater than the press's initial LIVE RUNNING max
 * curing time, and that LIVE RUNNING mould has a remaining production balance
 * (totalProdBalance < 0, e.g. -2 => 2 tyres left to cure), then:
 * - The first K loadings (1..K, where K = abs(totalProdBalance)) cure at the
 *   initial LIVE RUNNING max curing time.
 * - After those K tyres finish, starting at loading (K + 1), that slot runs
 *   the MOULD CHANGING mould and the press curing time increases to include the
 *   higher curing time for all subsequent loadings.
 */
export function computePressScheduleWithMouldChange(
  startTimeHHMM: string,
  slots: PressScheduleSlotInput[]
): PressScheduleResult {
  let initialMaxCuringMinutes = 0;
  for (const s of slots) {
    if (s.livePid2 && s.liveCuringMinutes > initialMaxCuringMinutes) {
      initialMaxCuringMinutes = s.liveCuringMinutes;
    }
  }

  const emptyWeights = () =>
    slots.map(() => ({ dayWeight: 0, nightWeight: 0, totalWeight: 0 }));

  if (
    !startTimeHHMM ||
    !/^\d{2}:\d{2}$/.test(startTimeHHMM) ||
    initialMaxCuringMinutes <= 0
  ) {
    return {
      initialMaxCuringMinutes,
      finalMaxCuringMinutes: initialMaxCuringMinutes,
      transitionLoadingNumber: null,
      loadingTimes: [],
      slotWeights: emptyWeights(),
    };
  }

  // Determine per-slot switch threshold (number of LIVE loadings before changing)
  const slotSwitchAfter = slots.map((s) => {
    if (
      s.livePid2 &&
      s.changingPid2 &&
      s.changingCuringMinutes > initialMaxCuringMinutes &&
      s.liveTotalProdBalance !== null &&
      s.liveTotalProdBalance < 0
    ) {
      const rem = Math.round(Math.abs(s.liveTotalProdBalance));
      if (rem > 0) return rem;
    }
    return Infinity;
  });

  const [hh, mm] = startTimeHHMM.split(":").map(Number);
  const startMin = hh * 60 + mm;
  const firstLoading = startMin + HANDLING_TIME_MINUTES;

  const loadingTimes: LoadingTimeItem[] = [];
  const slotWeights = emptyWeights();

  let currentTime = firstLoading;
  let loadingIndex = 0;
  let finalMaxCuringMinutes = initialMaxCuringMinutes;
  let transitionLoadingNumber: number | null = null;

  while (currentTime < NEXT_DAY_CUTOFF_MINUTES) {
    loadingIndex += 1;

    // Effective max curing time for THIS loading cycle
    let cycleMaxCuring = initialMaxCuringMinutes;
    let hasSwitched = false;

    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (!s.livePid2) continue;

      const switched = loadingIndex > slotSwitchAfter[i];
      if (switched) {
        hasSwitched = true;
        if (s.changingCuringMinutes > cycleMaxCuring) {
          cycleMaxCuring = s.changingCuringMinutes;
        }
      }
      const wt =
        switched && s.changingGreenWeight > 0
          ? s.changingGreenWeight
          : s.liveGreenWeight;
      if (currentTime < 19 * 60) {
        slotWeights[i].dayWeight += wt;
      } else {
        slotWeights[i].nightWeight += wt;
      }
      slotWeights[i].totalWeight += wt;
    }

    if (cycleMaxCuring > finalMaxCuringMinutes) {
      finalMaxCuringMinutes = cycleMaxCuring;
      if (transitionLoadingNumber === null) {
        transitionLoadingNumber = loadingIndex;
      }
    }

    loadingTimes.push({
      timeLabel: formatClock12h(currentTime),
      isNextDay: currentTime >= 1440,
      shift: currentTime < 19 * 60 ? "DAY" : "NIGHT",
      curingMinutes: cycleMaxCuring,
      mouldChanged: hasSwitched && cycleMaxCuring > initialMaxCuringMinutes,
    });

    const stepMin = cycleMaxCuring + HANDLING_TIME_MINUTES;
    if (stepMin <= 0) break;
    currentTime += stepMin;
  }

  return {
    initialMaxCuringMinutes,
    finalMaxCuringMinutes,
    transitionLoadingNumber,
    loadingTimes,
    slotWeights,
  };
}

/**
 * Generates press loading times starting from Start Time + 20m handling time,
 * stepping by (maxCuringMinutes + 20m handling time) until before 07:00 AM next day.
 * DAY: 07:00 AM to before 07:00 PM (420..1139 min)
 * NIGHT: 07:00 PM to before 07:00 AM next day (1140..1859 min)
 */
export function computeLoadingSchedule(
  startTimeHHMM: string,
  maxCuringMinutes: number
): LoadingTimeItem[] {
  if (!startTimeHHMM || !/^\d{2}:\d{2}$/.test(startTimeHHMM)) return [];
  if (!Number.isFinite(maxCuringMinutes) || maxCuringMinutes <= 0) return [];

  const [hh, mm] = startTimeHHMM.split(":").map(Number);
  const startMin = hh * 60 + mm;
  const stepMin = maxCuringMinutes + HANDLING_TIME_MINUTES;
  const firstLoading = startMin + HANDLING_TIME_MINUTES;

  const schedule: LoadingTimeItem[] = [];
  for (let t = firstLoading; t < NEXT_DAY_CUTOFF_MINUTES; t += stepMin) {
    schedule.push({
      timeLabel: formatClock12h(t),
      isNextDay: t >= 1440,
      shift: t < 19 * 60 ? "DAY" : "NIGHT",
    });
  }
  return schedule;
}
