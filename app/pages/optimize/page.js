"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { algorithmLabels } from "@/lib/algorithmLabels";

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const labelClass = "ml-2 text-xs text-gray-500";

const getUser = () => {
  if (typeof window === "undefined") return null;

  const raw = localStorage.getItem("user");
  return raw ? JSON.parse(raw) : null;
};

const getUserId = () => {
  const user = getUser();
  return user?.id || user?._id || "";
};

const getEntityId = (value) => value?._id?.toString?.() || value?.toString?.() || "";
const invalidResultStatuses = new Set(["capacity_warning", "empty", "error"]);

const buildCalendarDemandCounts = (demandGroups = []) =>
  demandGroups.reduce((counts, group) => {
    (group.demandByCalendar || []).forEach((row) => {
      const calendarId = getEntityId(row.calendarId);
      const quantity = Number(row.quantity) || 0;

      if (!calendarId || quantity <= 0) return;
      counts[calendarId] = (counts[calendarId] || 0) + quantity;
    });

    return counts;
  }, {});

const formatMoney = (value) => `${Math.round(Number(value) || 0).toLocaleString()} ₮`;
const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString();
const formatDecimal = (value, maximumFractionDigits = 2) =>
  (Number(value) || 0).toLocaleString("mn-MN", {
    maximumFractionDigits,
  });
const formatPercent = (value) => `${Math.round(Number(value) || 0)}%`;
const formatMinutes = (value) => `${formatDecimal(value)} мин`;
const visualColors = [
  { bg: "#dbeafe", border: "#60a5fa", text: "#1e3a8a" },
  { bg: "#ccfbf1", border: "#2dd4bf", text: "#134e4a" },
  { bg: "#dcfce7", border: "#4ade80", text: "#14532d" },
  { bg: "#fef3c7", border: "#f59e0b", text: "#78350f" },
  { bg: "#fae8ff", border: "#d946ef", text: "#701a75" },
  { bg: "#ffe4e6", border: "#fb7185", text: "#881337" },
];

const getVisualColor = (index) => visualColors[index % visualColors.length];

const toPercent = (value, total) => {
  const denominator = Math.max(Number(total) || 0, 0);

  if (denominator <= 0) return "0%";

  return `${Math.max(0, Math.min(100, ((Number(value) || 0) / denominator) * 100))}%`;
};

const getSheetPlacementStyle = (placement, sheet) => {
  return {
    left: toPercent(placement.x, sheet.lengthM),
    top: toPercent(placement.y, sheet.widthM),
    width: toPercent(placement.lengthM, sheet.lengthM),
    height: toPercent(placement.widthM, sheet.widthM),
  };
};

const formatDateTime = (value) => {
  if (!value) return "-";

  return new Date(value).toLocaleString("mn-MN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getPlanQuantities = (plan = []) =>
  Object.fromEntries(
    plan.map((item) => [
      item.productId,
      Math.max(0, Math.floor(Number(item.quantity) || 0)),
    ])
  );

const mergeScheduledOptimizationResult = (current, algorithm, nextResult) => {
  if (!current || !nextResult) return current;

  const nextComparison = current.comparison
    ? {
        ...current.comparison,
        ranked: (current.comparison.ranked || [])
          .map((row) =>
            row.algorithm === algorithm
              ? {
                  ...row,
                  status: nextResult.status,
                  totalProfit: nextResult.totalProfit,
                  valid: !invalidResultStatuses.has(nextResult.status),
                }
              : row
          )
          .sort((left, right) => {
            const leftValid = left.valid !== false;
            const rightValid = right.valid !== false;

            if (leftValid !== rightValid) return leftValid ? -1 : 1;
            if (left.algorithm === "milp" && right.algorithm !== "milp" && leftValid) return -1;
            if (right.algorithm === "milp" && left.algorithm !== "milp" && rightValid) return 1;

            return (right.totalProfit || 0) - (left.totalProfit || 0);
          }),
      }
    : current.comparison;

  return {
    ...current,
    comparison: nextComparison,
    [algorithm]: nextResult,
  };
};

const getBreakDurationMinutes = (calendar = {}) => {
  if (
    calendar.breakDurationMinutes === undefined ||
    calendar.breakDurationMinutes === null ||
    calendar.breakDurationMinutes === ""
  ) {
    return 60;
  }

  return Math.min(240, Math.max(0, Number(calendar.breakDurationMinutes) || 0));
};

const getShiftBreaks = (calendar = {}) => {
  const rows = Array.isArray(calendar.shiftBreaks) ? calendar.shiftBreaks : [];

  if (rows.length) {
    return rows
      .map((row) => (typeof row === "string" ? row : row?.startTime))
      .filter(Boolean);
  }

  return calendar.breakStartTime ? [calendar.breakStartTime] : [];
};

const getBreakAfterMinutes = (calendar = {}) => {
  if (
    calendar.breakAfterMinutes !== undefined &&
    calendar.breakAfterMinutes !== null &&
    calendar.breakAfterMinutes !== ""
  ) {
    return Math.min(720, Math.max(0, Number(calendar.breakAfterMinutes) || 0));
  }

  return 240;
};

const formatBreakLabel = (calendar = {}) => {
  const duration = getBreakDurationMinutes(calendar);
  const shiftBreaks = getShiftBreaks(calendar);

  if (duration <= 0) return "-";
  if (shiftBreaks.length) return `${shiftBreaks.join(", ")} / ${duration} мин`;

  return `${getBreakAfterMinutes(calendar)} мин дараа / ${duration} мин`;
};

const getTaskTime = (value) => {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
};

const getStartOfDay = (value) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

const addDays = (value, days) => {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
};

const formatDateKey = (value) => {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatMonthLabel = (value) =>
  new Date(value).toLocaleDateString("mn-MN", {
    year: "numeric",
    month: "long",
  });

const formatDayHeader = (value) =>
  new Date(value).toLocaleDateString("mn-MN", {
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });

const formatHourTick = (value) =>
  new Date(value).toLocaleTimeString("mn-MN", {
    hour: "2-digit",
    minute: "2-digit",
  });

const floorToHour = (value) => {
  const date = new Date(value);
  date.setMinutes(0, 0, 0);
  return date;
};

const ceilToHour = (value) => {
  const date = new Date(value);

  if (date.getMinutes() || date.getSeconds() || date.getMilliseconds()) {
    date.setHours(date.getHours() + 1);
  }

  date.setMinutes(0, 0, 0);
  return date;
};

const addHours = (value, hours) => {
  const date = new Date(value);
  date.setHours(date.getHours() + hours);
  return date;
};

const addMinutes = (value, minutes) => new Date(new Date(value).getTime() + minutes * 60_000);

const GANTT_SLOT_MINUTES = 30;
const GANTT_SLOT_MS = GANTT_SLOT_MINUTES * 60_000;
const GANTT_SLOT_WIDTH = 88;
const GANTT_BAR_HEIGHT = 30;
const GANTT_LANE_STEP = 38;

const floorToSlot = (value) => {
  const time = getTaskTime(value);
  const date = new Date(time - (time % GANTT_SLOT_MS));

  date.setSeconds(0, 0);
  return date;
};

const ceilToSlot = (value) => {
  const time = getTaskTime(value);
  const remainder = time % GANTT_SLOT_MS;
  const date = new Date(remainder ? time + GANTT_SLOT_MS - remainder : time);

  date.setSeconds(0, 0);
  return date;
};

const getTaskOverlapIntervals = (task, windows = []) =>
  windows
    .map((window) => {
      const startTime = Math.max(getTaskTime(task.startTime), window.start.getTime());
      const endTime = Math.min(getTaskTime(task.endTime), window.end.getTime());

      if (!startTime || !endTime || endTime <= startTime) return null;

      return { startTime, endTime };
    })
    .filter(Boolean);

const getMergedIntervalMinutes = (intervals = []) => {
  const sorted = [...intervals].sort((left, right) => left.startTime - right.startTime);
  const merged = [];

  sorted.forEach((interval) => {
    const last = merged[merged.length - 1];

    if (last && interval.startTime <= last.endTime) {
      last.endTime = Math.max(last.endTime, interval.endTime);
      return;
    }

    merged.push({ ...interval });
  });

  return merged.reduce(
    (sum, interval) => sum + Math.max(0, Math.ceil((interval.endTime - interval.startTime) / 60_000)),
    0
  );
};

const getScheduleWorkingWindowsByDay = (workingWindows = []) => {
  const map = new Map();

  workingWindows.forEach((window) => {
    const startTime = getTaskTime(window.startTime);
    const endTime = getTaskTime(window.endTime);

    if (!startTime || !endTime || endTime <= startTime) return;

    const start = new Date(startTime);
    const end = new Date(endTime);
    const key = formatDateKey(start);
    const list = map.get(key) || [];

    list.push({
      start,
      end,
      shiftNo: window.shiftNo,
    });
    map.set(key, list);
  });

  map.forEach((list) => {
    list.sort((left, right) => left.start - right.start);
  });

  return map;
};

const ganttColors = [
  { bg: "bg-sky-500", text: "text-sky-600", border: "border-sky-200" },
  { bg: "bg-emerald-500", text: "text-emerald-600", border: "border-emerald-200" },
  { bg: "bg-amber-500", text: "text-amber-600", border: "border-amber-200" },
  { bg: "bg-rose-500", text: "text-rose-600", border: "border-rose-200" },
  { bg: "bg-violet-500", text: "text-violet-600", border: "border-violet-200" },
  { bg: "bg-cyan-500", text: "text-cyan-600", border: "border-cyan-200" },
  { bg: "bg-lime-600", text: "text-lime-700", border: "border-lime-200" },
  { bg: "bg-fuchsia-500", text: "text-fuchsia-600", border: "border-fuchsia-200" },
];

const getGanttTooltipPosition = (event) => {
  if (typeof window === "undefined") {
    return { x: event.clientX + 14, y: event.clientY + 14 };
  }

  const tooltipWidth = 340;
  const tooltipHeight = 190;
  const padding = 16;
  const x = Math.min(event.clientX + 14, window.innerWidth - tooltipWidth - padding);
  const y = Math.min(event.clientY + 14, window.innerHeight - tooltipHeight - padding);

  return {
    x: Math.max(padding, x),
    y: Math.max(padding, y),
  };
};

const getGanttDayRange = (day) => {
  const tasks = day?.tasks || [];
  const dayStartTime = getTaskTime(day?.workStart || day?.start);
  const dayEndTime = getTaskTime(day?.workEnd || day?.end);
  const visibleSpans = tasks
    .map((task) => {
      const startTime = Math.max(getTaskTime(task.startTime), dayStartTime);
      const endTime = Math.min(getTaskTime(task.endTime), dayEndTime);

      if (!startTime || !endTime || endTime <= startTime) return null;
      return { startTime, endTime };
    })
    .filter(Boolean);

  if (!visibleSpans.length) {
    return {
      start: day?.start,
      end: day?.end,
    };
  }

  const firstStart = Math.min(...visibleSpans.map((span) => span.startTime));
  const lastEnd = Math.max(...visibleSpans.map((span) => span.endTime));
  const rangeStart = floorToSlot(firstStart);
  let rangeEnd = ceilToSlot(lastEnd);

  if (rangeEnd <= rangeStart) {
    rangeEnd = addHours(rangeStart, 1);
  }

  return {
    start: rangeStart,
    end: rangeEnd,
  };
};

const buildGanttTicks = (startTime, endTime) => {
  const ticks = [];
  let cursor = new Date(startTime);
  let index = 0;

  while (cursor.getTime() <= endTime + 1) {
    ticks.push({
      id: index,
      leftPx: index * GANTT_SLOT_WIDTH,
      label: formatHourTick(cursor),
      isHour: cursor.getMinutes() === 0,
    });
    cursor = addMinutes(cursor, GANTT_SLOT_MINUTES);
    index += 1;
  }

  return ticks;
};

const getTaskResourceLabel = (task = {}) =>
  task.machineName || task.laborName || "Нөөцгүй";

const getGanttBreakWindows = (day) => {
  const windows = [...(day?.workingWindows || [])].sort((left, right) => left.start - right.start);
  const breaks = [];

  for (let index = 0; index < windows.length - 1; index += 1) {
    const current = windows[index];
    const next = windows[index + 1];
    const startTime = getTaskTime(current.end);
    const endTime = getTaskTime(next.start);

    if (!startTime || !endTime || endTime <= startTime) continue;

    breaks.push({
      id: `${formatDateKey(current.end)}-${index}`,
      startTime,
      endTime,
    });
  }

  return breaks;
};

const buildGanttData = (tasks = [], options = {}) => {
  const rangeStartTime = options.rangeStart ? getTaskTime(options.rangeStart) : null;
  const rangeEndTime = options.rangeEnd ? getTaskTime(options.rangeEnd) : null;
  const breakWindows = options.breakWindows || [];
  const workingWindows = (options.workingWindows || [])
    .map((window) => ({
      startTime: getTaskTime(window.start),
      endTime: getTaskTime(window.end),
    }))
    .filter((window) => window.startTime && window.endTime > window.startTime)
    .sort((left, right) => left.startTime - right.startTime);
  const validTasks = tasks
    .map((task) => {
      const taskStartTime = getTaskTime(task.startTime);
      const taskEndTime = getTaskTime(task.endTime);

      if (!taskStartTime || !taskEndTime || taskEndTime <= taskStartTime) return null;
      if (rangeStartTime && rangeEndTime && (taskStartTime >= rangeEndTime || taskEndTime <= rangeStartTime)) {
        return null;
      }

      return {
        ...task,
        taskStartTime,
        taskEndTime,
        visibleStartTime: rangeStartTime ? Math.max(taskStartTime, rangeStartTime) : taskStartTime,
        visibleEndTime: rangeEndTime ? Math.min(taskEndTime, rangeEndTime) : taskEndTime,
      };
    })
    .filter(Boolean)
    .sort((left, right) => left.visibleStartTime - right.visibleStartTime);

  if (!validTasks.length) {
    return {
      rows: [],
      rowGroups: [],
      ticks: [],
      chartWidth: 0,
      slotWidth: GANTT_SLOT_WIDTH,
      barHeight: GANTT_BAR_HEIGHT,
      laneStep: GANTT_LANE_STEP,
      productLegend: [],
      breakBlocks: [],
      rangeLabel: "-",
      totalHours: 0,
    };
  }

  const startTime = rangeStartTime || Math.min(...validTasks.map((task) => task.visibleStartTime));
  const endTime = rangeEndTime || Math.max(...validTasks.map((task) => task.visibleEndTime));
  const span = Math.max(1, endTime - startTime);
  const slotCount = Math.max(1, Math.ceil(span / GANTT_SLOT_MS));
  const chartWidth = slotCount * GANTT_SLOT_WIDTH;
  const productColorMap = new Map();
  const rowMap = new Map();
  const breakBlocks = breakWindows
    .map((item, index) => {
      const blockStartTime = Math.max(startTime, item.startTime);
      const blockEndTime = Math.min(endTime, item.endTime);

      if (blockEndTime <= blockStartTime) return null;

      return {
        id: item.id || `break-${index}`,
        leftPx: ((blockStartTime - startTime) / GANTT_SLOT_MS) * GANTT_SLOT_WIDTH,
        widthPx: Math.max(
          14,
          ((blockEndTime - blockStartTime) / GANTT_SLOT_MS) * GANTT_SLOT_WIDTH - 4
        ),
        startTime: blockStartTime,
        endTime: blockEndTime,
        durationMinutes: Math.ceil((blockEndTime - blockStartTime) / 60_000),
      };
    })
    .filter(Boolean);

  validTasks.forEach((task) => {
    if (!productColorMap.has(task.productName)) {
      productColorMap.set(
        task.productName,
        ganttColors[productColorMap.size % ganttColors.length]
      );
    }

    const resourceLabel = getTaskResourceLabel(task);
    const processLabel = task.processName || "Процессгүй";
    const rowKey = `process:${task.order || 0}:${task.processId || processLabel}:${resourceLabel}`;
    const row = rowMap.get(rowKey) || {
      key: rowKey,
      processKey: `process:${task.order || 0}:${task.processId || processLabel}`,
      label: processLabel,
      resourceLabel,
      detailSet: new Set(),
      sortValue: Number(task.order) || 0,
      sortLabel: resourceLabel,
      tasks: [],
      taskCount: 0,
      totalMinutes: 0,
    };
    const setupStartTime = getTaskTime(task.setupStartTime) || task.taskStartTime;
    const setupEndTime = getTaskTime(task.setupEndTime) || setupStartTime;
    const runStartTime = getTaskTime(task.runStartTime) || setupEndTime;
    const getWorkingWindowsForInterval = (intervalStartTime, intervalEndTime) =>
      workingWindows.length
        ? workingWindows.filter(
            (window) => window.startTime < intervalEndTime && window.endTime > intervalStartTime
          )
        : [{ startTime: intervalStartTime, endTime: intervalEndTime }];
    const unitNo = Number(task.unitNo) || 0;
    let taskVisibleMinutes = 0;
    const pushBlock = ({ blockType, blockStartTime, blockEndTime }) => {
      if (blockEndTime <= blockStartTime) return;

      const blockMinutes = Math.max(1, Math.ceil((blockEndTime - blockStartTime) / 60_000));
      const leftPx = ((blockStartTime - startTime) / GANTT_SLOT_MS) * GANTT_SLOT_WIDTH;
      const widthPx = Math.max(
        14,
        ((blockEndTime - blockStartTime) / GANTT_SLOT_MS) * GANTT_SLOT_WIDTH - 4
      );

      row.tasks.push({
        blockKey: `${task.id}:${blockType}`,
        id: `${rowKey}:${task.id}:${blockType}:${blockStartTime}`,
        productName: task.productName,
        processName: task.processName,
        processId: task.processId,
        resourceLabel,
        laborLabel: task.laborName || "",
        blockType,
        isSetup: blockType === "setup",
        slotIndex: Math.max(0, Math.floor((blockStartTime - startTime) / GANTT_SLOT_MS)),
        visibleStartTime: blockStartTime,
        visibleEndTime: blockEndTime,
        leftPx,
        widthPx,
        slotStartTime: blockStartTime,
        slotEndTime: blockEndTime,
        actualStartTime: task.taskStartTime,
        actualEndTime: task.taskEndTime,
        taskCount: 1,
        quantity: Number(task.quantity) || 0,
        unitNumbers: new Set(unitNo ? [unitNo] : []),
        durationMinutes: blockMinutes,
        visibleMinutes: blockMinutes,
        color: productColorMap.get(task.productName),
      });
      taskVisibleMinutes += blockMinutes;
    };
    const pushWorkingInterval = (blockType, intervalStartTime, intervalEndTime) => {
      if (intervalEndTime <= intervalStartTime) return;

      getWorkingWindowsForInterval(intervalStartTime, intervalEndTime).forEach((window) => {
        const blockStartTime = Math.max(intervalStartTime, window.startTime, task.visibleStartTime);
        const blockEndTime = Math.min(intervalEndTime, window.endTime, task.visibleEndTime);

        pushBlock({
          blockType,
          blockStartTime,
          blockEndTime,
        });
      });
    };

    pushWorkingInterval("setup", setupStartTime, setupEndTime);
    pushWorkingInterval("run", runStartTime, task.taskEndTime);

    row.detailSet.add(resourceLabel);
    row.taskCount += 1;
    row.totalMinutes += taskVisibleMinutes;
    rowMap.set(rowKey, row);
  });

  const productLegend = [...productColorMap.entries()].map(([name, color]) => ({
    name,
    color,
  }));
  const rows = [...rowMap.values()]
    .map((row) => {
      const laneEnds = [];
      const tasksWithLanes = [...row.tasks]
        .sort((left, right) =>
          left.visibleStartTime - right.visibleStartTime ||
          left.productName.localeCompare(right.productName, "mn")
        )
        .map((task) => {
          const laneIndex = laneEnds.findIndex((endTime) => task.visibleStartTime >= endTime);
          const lane = laneIndex >= 0 ? laneIndex : laneEnds.length;

          laneEnds[lane] = task.visibleEndTime;

          return {
            ...task,
            lane,
            barLabel: "",
            unitLabel: task.unitNumbers.size
              ? [...task.unitNumbers].sort((a, b) => a - b).slice(0, 6).join(", ")
              : "-",
          };
        });

      return {
        ...row,
        tasks: tasksWithLanes,
        detail: [...row.detailSet].slice(0, 2).join(" / "),
        laneCount: Math.max(1, laneEnds.length),
        height: Math.max(58, Math.max(1, laneEnds.length) * GANTT_LANE_STEP + 18),
      };
    })
    .sort((left, right) =>
      left.sortValue - right.sortValue ||
      left.sortLabel.localeCompare(right.sortLabel, "mn")
    );
  const rowGroups = rows.reduce((groups, row) => {
    const lastGroup = groups[groups.length - 1];

    if (lastGroup?.key === row.processKey) {
      lastGroup.rows.push(row);
      lastGroup.height += row.height;
      lastGroup.taskCount += row.taskCount;
      lastGroup.totalMinutes += row.totalMinutes;
      return groups;
    }

    groups.push({
      key: row.processKey,
      label: row.label,
      rows: [row],
      height: row.height,
      taskCount: row.taskCount,
      totalMinutes: row.totalMinutes,
    });

    return groups;
  }, []);

  return {
    rows,
    rowGroups,
    ticks: buildGanttTicks(startTime, endTime),
    chartWidth,
    slotWidth: GANTT_SLOT_WIDTH,
    barHeight: GANTT_BAR_HEIGHT,
    laneStep: GANTT_LANE_STEP,
    productLegend,
    breakBlocks,
    rangeLabel: `${formatHourTick(startTime)} - ${formatHourTick(endTime)}`,
    totalHours: Math.ceil(span / 3_600_000),
  };
};

const buildScheduleCalendar = (tasks = [], workingWindows = []) => {
  const validTasks = tasks
    .filter((task) => getTaskTime(task.startTime) && getTaskTime(task.endTime))
    .sort((left, right) => getTaskTime(left.startTime) - getTaskTime(right.startTime));
  const windowsByDay = getScheduleWorkingWindowsByDay(workingWindows);

  if (!validTasks.length) {
    return {
      weeks: [],
      dayMap: new Map(),
      firstTaskDayKey: "",
      monthLabel: "-",
    };
  }

  const firstTaskStart = Math.min(...validTasks.map((task) => getTaskTime(task.startTime)));
  const lastTaskEnd = Math.max(...validTasks.map((task) => getTaskTime(task.endTime)));
  const firstDay = getStartOfDay(firstTaskStart);
  const lastDay = getStartOfDay(lastTaskEnd - 1);
  const calendarStart = addDays(firstDay, -firstDay.getDay());
  const calendarEnd = addDays(lastDay, 6 - lastDay.getDay());
  const dayMap = new Map();
  const weeks = [];
  let week = [];
  let cursor = new Date(calendarStart);

  while (cursor <= calendarEnd) {
    const dayStart = getStartOfDay(cursor);
    const dayEnd = addDays(dayStart, 1);
    const key = formatDateKey(dayStart);
    const dayWindows = windowsByDay.get(key) || [];
    const workStart = dayWindows.length ? dayWindows[0].start : dayStart;
    const workEnd = dayWindows.length ? dayWindows[dayWindows.length - 1].end : dayEnd;
    const dayTasks = dayWindows.length
      ? validTasks.filter(
          (task) =>
            getTaskTime(task.startTime) < workEnd.getTime() &&
            getTaskTime(task.endTime) > workStart.getTime()
        )
      : [];
    const workingMinutes = dayWindows.reduce(
      (sum, window) => sum + Math.max(0, (window.end - window.start) / 60_000),
      0
    );
    const loadWindows = dayWindows;
    const scheduledIntervals = dayTasks.flatMap((task) =>
      getTaskOverlapIntervals(task, loadWindows)
    );
    const scheduledMinutes = getMergedIntervalMinutes(scheduledIntervals);
    const products = new Set(dayTasks.map((task) => task.productName).filter(Boolean));
    const day = {
      key,
      date: new Date(dayStart),
      start: dayStart,
      end: dayEnd,
      workStart,
      workEnd,
      workingWindows: dayWindows,
      tasks: dayTasks,
      taskCount: dayTasks.length,
      productCount: products.size,
      hours: Math.ceil(workingMinutes / 60),
      loadHours: Math.ceil(scheduledMinutes / 60),
      inRange: dayStart >= firstDay && dayStart <= lastDay,
    };

    dayMap.set(key, day);
    week.push(day);

    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }

    cursor = addDays(cursor, 1);
  }

  const firstTaskDay = weeks.flat().find((day) => day.taskCount > 0);

  return {
    weeks,
    dayMap,
    firstTaskDayKey: firstTaskDay?.key || formatDateKey(firstDay),
    monthLabel: firstDay.getMonth() === lastDay.getMonth()
      ? formatMonthLabel(firstDay)
      : `${formatMonthLabel(firstDay)} - ${formatMonthLabel(lastDay)}`,
  };
};

const resourceTypeLabels = {
  machine: "Төхөөрөмж",
  labor: "Ажиллах хүч",
  material: "Материал",
};

const getBarColor = (percent) => {
  if (percent >= 95) return "bg-rose-500";
  if (percent >= 75) return "bg-amber-500";
  return "bg-emerald-500";
};

const getResourceValue = (resource, value) => {
  if (resource.type === "material") {
    const measure = `${Number(value || 0).toLocaleString()} ${resource.unit || ""}`;
    const multiplier = Number(resource.stockMultiplier) || 0;

    if (multiplier > 0) {
      const stockQuantity = (Number(value) || 0) / multiplier;
      return `${measure} (${stockQuantity.toLocaleString("mn-MN", {
        maximumFractionDigits: 2,
      })} ${resource.stockUnit || "ширхэг"})`;
    }

    return measure;
  }

  return `${Math.round((Number(value) || 0) / 60).toLocaleString()} цаг`;
};

const buildPlanRows = (algorithmResult) => {
  const rows = new Map();

  algorithmResult?.unmet?.forEach((item) => {
    rows.set(item.productId, {
      productId: item.productId,
      name: item.name,
      demand: item.demand,
      quantity: item.quantity,
      unmet: item.unmet,
      unitProfit: item.unmet > 0 ? item.lostProfit / item.unmet : 0,
      totalCost: 0,
      totalProfit: 0,
      status: item.quantity > 0 ? "partial" : "blocked",
    });
  });

  algorithmResult?.plan?.forEach((item) => {
    rows.set(item.productId, {
      productId: item.productId,
      name: item.name,
      demand: item.demand,
      quantity: item.quantity,
      unmet: item.unmet,
      unitProfit: item.unitProfit,
      totalCost: item.totalCost,
      totalProfit: item.totalProfit,
      status: item.unmet > 0 ? "partial" : "done",
    });
  });

  return [...rows.values()].sort((a, b) => b.totalProfit - a.totalProfit);
};

const statusLabels = {
  done: "Бүрэн",
  partial: "Дутуу",
  blocked: "Зогссон",
};

const statusClasses = {
  done: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  partial: "bg-amber-50 text-amber-700 ring-amber-100",
  blocked: "bg-rose-50 text-rose-700 ring-rose-100",
};

function ResourceUsage({ resources = [] }) {
  if (!resources.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        Нөөц ашиглалтын мэдээлэл алга байна.
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-3">
      {["machine", "labor", "material"].map((type) => {
        const items = resources.filter((resource) => resource.type === type);

        return (
          <div key={type} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-semibold text-slate-900">{resourceTypeLabels[type]}</h3>
            <div className="mt-4 space-y-4">
              {items.map((resource) => {
                const percent = Math.min(100, Number(resource.percent) || 0);

                return (
                  <div key={resource.id}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                      <span className="min-w-0 truncate font-medium text-slate-700">{resource.name}</span>
                      <span className="font-semibold text-slate-900">{formatPercent(resource.percent)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${getBarColor(resource.percent)}`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between gap-3 text-xs text-slate-500">
                      <span className="min-w-0 truncate">{getResourceValue(resource, resource.used)}</span>
                      <span className="shrink-0">{getResourceValue(resource, resource.capacity)}</span>
                    </div>
                  </div>
                );
              })}
              {!items.length && <p className="text-sm text-slate-400">Мэдээлэл алга</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ResultExplanation({ result, algorithm }) {
  if (!result) return null;

  const bottleneck = result.bottleneck;
  const unmet = result.unmet || [];
  const topResources = [...(result.resourceUsage || [])]
    .filter((resource) => Number(resource.capacity) > 0)
    .sort((left, right) => (Number(right.percent) || 0) - (Number(left.percent) || 0))
    .slice(0, 3);
  const demandedUnits = Number(result.demandedUnits) || 0;
  const producedUnits = Number(result.producedUnits) || 0;
  const fulfilledPercent = demandedUnits > 0 ? (producedUnits / demandedUnits) * 100 : 0;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-base font-semibold text-slate-950">Үр дүнгийн тайлбар</h3>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Шийдлийн утга</p>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            {algorithmLabels[algorithm]} арга нь {formatNumber(demandedUnits)} ширхэг эрэлтээс{" "}
            <span className="font-semibold text-slate-950">{formatNumber(producedUnits)}</span>{" "}
            ширхэгийг үйлдвэрлэхээр санал болгосон. Эрэлтийн хангалт{" "}
            <span className="font-semibold text-slate-950">{formatPercent(fulfilledPercent)}</span>.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Хязгаарлагч нөөц</p>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Хамгийн өндөр ашиглалттай нөөц нь{" "}
            <span className="font-semibold text-slate-950">{bottleneck?.name || "-"}</span>
            {bottleneck
              ? ` бөгөөд ${formatPercent(bottleneck.percent)} ашиглагдсан.`
              : "."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Дутуу үйлдвэрлэл</p>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            {unmet.length
              ? `${unmet.length} бүтээгдэхүүн бүрэн хангагдаагүй. Гол шалтгаан нь өндөр ашиглалттай нөөцийн хязгаарлалт байна.`
              : "Бүх бүртгэлтэй эрэлт бүрэн хангагдсан байна."}
          </p>
        </div>
      </div>

      {topResources.length > 0 && (
        <div className="mt-4 rounded-xl border border-slate-200">
          <div className="grid grid-cols-[1fr_120px_120px] border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500">
            <span>Өндөр ашиглалттай нөөц</span>
            <span className="text-right">Ашиглалт</span>
            <span className="text-right">Үлдэгдэл</span>
          </div>
          {topResources.map((resource) => (
            <div
              key={resource.id}
              className="grid grid-cols-[1fr_120px_120px] border-b border-slate-100 px-4 py-2 text-sm last:border-b-0"
            >
              <span className="truncate font-medium text-slate-800">{resource.name}</span>
              <span className="text-right font-semibold text-slate-950">
                {formatPercent(resource.percent)}
              </span>
              <span className="text-right text-slate-500">
                {getResourceValue(resource, resource.left)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function CapacityWarnings({ warnings = [] }) {
  if (!warnings.length) return null;

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
      <p className="font-semibold">Бодит нөөцийн хэтрэлт илэрлээ.</p>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {warnings.map((warning) => (
          <div
            key={warning.resourceId}
            className="rounded-xl border border-amber-200 bg-white/70 px-4 py-3"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium text-slate-900">{warning.name}</span>
              <span className="font-semibold text-amber-700">
                {formatPercent(warning.percent)}
              </span>
            </div>
            <p className="mt-1 text-xs text-amber-700">
              {formatDecimal(warning.over)} {warning.unit || ""} илүү ашигласан
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

const roundLayoutValue = (value) => Math.round((Number(value) || 0) * 10000) / 10000;

const getSheetLayoutSignature = (sheet) => {
  const normalizeRows = (rows = [], fields = []) =>
    rows
      .map((row) =>
        fields.map((field) => {
          const value = row[field];

          return typeof value === "number" ? roundLayoutValue(value) : value || "";
        })
      )
      .sort((left, right) => left.join("|").localeCompare(right.join("|")));

  return JSON.stringify({
    materialName: sheet.materialName,
    lengthM: roundLayoutValue(sheet.lengthM),
    widthM: roundLayoutValue(sheet.widthM),
    placements: normalizeRows(sheet.placements, [
      "productName",
      "itemName",
      "x",
      "y",
      "lengthM",
      "widthM",
      "rotated",
    ]),
  });
};

const groupSimilarSheets = (sheets = []) => {
  const groups = new Map();

  sheets.forEach((sheet) => {
    const signature = getSheetLayoutSignature(sheet);
    const existing = groups.get(signature);

    if (existing) {
      existing.layoutCount += 1;
      existing.indexes.push(sheet.index);
      return;
    }

    groups.set(signature, {
      ...sheet,
      signature,
      layoutCount: 1,
      indexes: [sheet.index],
    });
  });

  return [...groups.values()];
};

function SheetUsageLayouts({ materials = [] }) {
  const [showAllSheets, setShowAllSheets] = useState(false);
  const sheets = materials.flatMap((material) =>
    (material.sheets || []).map((sheet) => ({
      ...sheet,
      materialName: material.materialName,
      sheetArea: (Number(sheet.lengthM) || 0) * (Number(sheet.widthM) || 0),
    }))
  );
  const groupedSheets = groupSimilarSheets(sheets);
  const productNames = [
    ...new Set(
      sheets.flatMap((sheet) =>
        (sheet.placements || []).map((placement) => placement.productName).filter(Boolean)
      )
    ),
  ];
  const colorByProduct = new Map(
    productNames.map((name, index) => [name, getVisualColor(index)])
  );

  if (!sheets.length) return null;

  const visibleSheets = showAllSheets ? groupedSheets : groupedSheets.slice(0, 4);
  const hiddenSheetCount = Math.max(0, groupedSheets.length - visibleSheets.length);

  return (
    <div className="border-t border-slate-200 bg-slate-50/70 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-950">Хавтан ашиглалтын зураглал</h4>
        </div>
        <div className="flex flex-wrap gap-2">
          {productNames.map((name) => (
            <span
              key={name}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs text-slate-600 ring-1 ring-slate-200"
            >
              <span
                className="h-2.5 w-2.5 rounded-sm border"
                style={{
                  backgroundColor: colorByProduct.get(name)?.bg,
                  borderColor: colorByProduct.get(name)?.border,
                }}
              />
              {name}
            </span>
          ))}
        </div>
      </div>

      <div className="grid overflow-visible gap-4 lg:grid-cols-2">
        {visibleSheets.map((sheet) => {
          const usedArea = (sheet.placements || []).reduce(
            (sum, placement) => sum + (Number(placement.area) || 0),
            0
          );
          const wasteArea = Math.max(0, sheet.sheetArea - usedArea);
          const usagePercent = sheet.sheetArea > 0 ? (usedArea / sheet.sheetArea) * 100 : 0;

          return (
            <div
              key={sheet.signature}
              className="overflow-visible rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
            >
              <div className="mb-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {sheet.materialName} {sheet.indexes.join(", ")}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {sheet.layoutCount > 1 && (
                      <span className="rounded-full bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700">
                        x{formatNumber(sheet.layoutCount)}
                      </span>
                    )}
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">
                      {formatDecimal(usagePercent, 0)}%
                    </span>
                  </div>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-500"
                    style={{ width: toPercent(usedArea, sheet.sheetArea) }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-slate-500">
                  <span>{formatDecimal(usedArea)} м² ашигласан</span>
                  <span>{formatDecimal(wasteArea)} м² хаягдал</span>
                </div>
              </div>

              <div
                className="relative z-0 w-full overflow-visible rounded-lg border border-slate-300 bg-slate-100 shadow-inner"
                style={{
                  aspectRatio: `${Math.max(Number(sheet.lengthM) || 1, 0.1)} / ${Math.max(
                    Number(sheet.widthM) || 1,
                    0.1
                  )}`,
                  minHeight: "180px",
                  backgroundImage:
                    "linear-gradient(#e2e8f0 1px, transparent 1px), linear-gradient(90deg, #e2e8f0 1px, transparent 1px)",
                  backgroundSize: "18px 18px",
                }}
              >
                {(sheet.placements || []).map((placement, index) => {
                  const color =
                    colorByProduct.get(placement.productName) || getVisualColor(index);

                  return (
                    <div
                      key={`placement-${placement.index}-${placement.x}-${placement.y}`}
                      className="group absolute z-10 cursor-pointer hover:z-[999]"
                      style={getSheetPlacementStyle(placement, sheet)}
                    >
                      <div
                        className="h-full w-full rounded border shadow-sm ring-1 ring-white/60 transition group-hover:shadow-md"
                        style={{
                          backgroundColor: color.bg,
                          borderColor: color.border,
                          color: color.text,
                        }}
                      />
                      <div className="pointer-events-none absolute left-1 top-1 z-[1000] hidden min-w-44 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left text-[11px] font-medium leading-snug text-slate-700 shadow-xl group-hover:block">
                        <p className="font-semibold text-slate-950">
                          {placement.productName || "Бүтээгдэхүүн"}
                        </p>
                        <p>{placement.itemName || "Эд анги"}</p>
                        <p>
                          {formatDecimal(placement.lengthM)}м x {formatDecimal(placement.widthM)}м
                        </p>
                        <p>{formatDecimal(placement.area)} м²</p>
                        {placement.rotated && <p className="text-slate-500">Эргүүлсэн</p>}
                      </div>
                    </div>
                  );
                })}

              </div>

              {productNames.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-2">
                  {productNames.slice(0, 6).map((name) => {
                    const color = colorByProduct.get(name) || getVisualColor(0);

                    return (
                      <div
                        key={`${sheet.index}-${name}`}
                        className="flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm border"
                          style={{
                            backgroundColor: color.bg,
                            borderColor: color.border,
                          }}
                        />
                        <span className="max-w-32 truncate">{name}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {groupedSheets.length > 4 && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setShowAllSheets((value) => !value)}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            {showAllSheets ? "Хураах" : `Үлдсэн ${formatNumber(hiddenSheetCount)} зураг харах`}
          </button>
        </div>
      )}
    </div>
  );
}

function CuttingReportPanel({ report }) {
  const rows =
    report?.mode === "global"
      ? (report?.materials || []).map((material) => ({
          ...material,
          productName: "Бүх бүтээгдэхүүн",
        }))
      : (report?.products || []).flatMap((product) =>
          (product.materials || []).map((material) => ({
            ...material,
            productName: product.productName,
          }))
        );
  const summary = report?.summary || {};

  if (!rows.length) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="grid gap-4 border-b border-slate-200 bg-slate-50 p-5 lg:grid-cols-[1fr_640px] lg:items-center">
        <div>
          <h3 className="text-lg font-semibold text-slate-950">Хавтан зүсэлтийн тооцоо</h3>
        </div>
        <div className="grid grid-cols-2 gap-3 text-left lg:text-right">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Шинэ хавтан</p>
            <p className="text-lg font-semibold text-slate-950">
              {formatNumber(summary.newSheetCount)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Хаягдал</p>
            <p className="text-lg font-semibold text-rose-700">
              {formatDecimal(summary.totalWasteArea)} м²
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-full overflow-x-auto">
        <table className="w-full min-w-[720px] table-fixed text-sm">
          <colgroup>
            <col className="w-[30%]" />
            <col className="w-[28%]" />
            <col className="w-[22%]" />
            <col className="w-[20%]" />
          </colgroup>
          <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
            <tr>
              <th className="px-5 py-3">Бүтээгдэхүүн</th>
              <th className="px-5 py-3">Материал</th>
              <th className="px-5 py-3">Шинэ хавтан</th>
              <th className="px-5 py-3">Хаягдал</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={`${row.productId}-${row.materialId}`}
                className="border-t border-slate-200 transition hover:bg-slate-50"
              >
                <td className="px-5 py-4">
                  <p className="truncate font-medium text-slate-900">{row.productName}</p>
                  <p className="text-xs text-slate-400">{formatNumber(row.partCount)} эд анги</p>
                </td>
                <td className="px-5 py-4 text-slate-700">
                  <p className="truncate font-medium text-slate-900">{row.materialName}</p>
                  <p className="text-xs text-slate-400">
                    {formatDecimal(row.sheetLengthM)}м × {formatDecimal(row.sheetWidthM)}м
                  </p>
                </td>
                <td className="px-5 py-4 font-semibold tabular-nums text-slate-900">
                  {formatNumber(row.newSheetCount)} ш
                  <p className="text-xs font-normal text-slate-400">
                    {formatDecimal(row.newSheetArea)} м²
                  </p>
                </td>
                <td className="px-5 py-4 font-semibold tabular-nums text-rose-600">
                  {formatDecimal(row.wasteArea)} м²
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SheetUsageLayouts materials={report?.materials || []} />
    </section>
  );
}

function SchedulePanel({ schedule, loading = false }) {
  const tasks = useMemo(() => schedule?.tasks || [], [schedule?.tasks]);
  const warnings = useMemo(() => schedule?.warnings || [], [schedule?.warnings]);
  const [hoveredTask, setHoveredTask] = useState(null);
  const workingWindows = useMemo(
    () => schedule?.workingWindows || [],
    [schedule?.workingWindows]
  );
  const calendar = useMemo(
    () => buildScheduleCalendar(tasks, workingWindows),
    [tasks, workingWindows]
  );
  const [selectedDayKey, setSelectedDayKey] = useState("");
  const activeDayKey = selectedDayKey && calendar.dayMap.has(selectedDayKey)
    ? selectedDayKey
    : calendar.firstTaskDayKey;
  const selectedDay = activeDayKey ? calendar.dayMap.get(activeDayKey) : null;
  const selectedTasks = useMemo(() => selectedDay?.tasks || [], [selectedDay]);
  const ganttRange = useMemo(() => getGanttDayRange(selectedDay), [selectedDay]);
  const ganttBreakWindows = useMemo(() => getGanttBreakWindows(selectedDay), [selectedDay]);
  const gantt = useMemo(
    () =>
          selectedDay
        ? buildGanttData(selectedTasks, {
            rangeStart: ganttRange.start,
            rangeEnd: ganttRange.end,
            breakWindows: ganttBreakWindows,
            workingWindows: selectedDay.workingWindows,
          })
        : buildGanttData([]),
    [ganttBreakWindows, ganttRange.end, ganttRange.start, selectedDay, selectedTasks]
  );
  const showTaskTooltip = useCallback((task, event) => {
    const position = getGanttTooltipPosition(event);

    setHoveredTask({
      task,
      ...position,
    });
  }, []);
  const moveTaskTooltip = useCallback((event) => {
    setHoveredTask((current) => {
      if (!current) return current;

      return {
        ...current,
        ...getGanttTooltipPosition(event),
      };
    });
  }, []);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-slate-50 p-5">
        <div>
          <h3 className="text-lg font-semibold text-slate-950">Цагийн хуваарь</h3>
          <p className="text-sm text-slate-500">
            {formatDateTime(schedule?.startTime)} - {formatDateTime(schedule?.endTime)}
          </p>
        </div>
      </div>

      {loading && (
        <div className="border-b border-slate-200 bg-white px-5 py-4 text-sm text-slate-500">
          Gantt chart бэлтгэж байна...
        </div>
      )}

      {warnings.length > 0 && (
        <div className="border-b border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
          {warnings.slice(0, 3).join(" • ")}
        </div>
      )}

      <div className="border-b border-slate-200 bg-white p-5">
        <div className="mb-4 grid gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">Календарь</p>
            <p className="mt-1 truncate text-base font-semibold text-slate-950">
              {calendar.monthLabel}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">Сонгосон өдөр</p>
            <p className="mt-1 text-base font-semibold text-slate-950">
              {selectedDay ? formatDayHeader(selectedDay.date) : "-"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">Ажлын цаг</p>
            <p className="mt-1 text-base font-semibold text-slate-950">
              {formatNumber(selectedDay?.hours)} цаг
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">Өдрийн блок</p>
            <p className="mt-1 text-base font-semibold text-slate-950">
              {formatNumber(selectedDay?.taskCount)}
            </p>
          </div>
        </div>

        <div className="mb-5 overflow-hidden rounded-xl border border-slate-200">
          <div className="grid grid-cols-7 bg-slate-50 text-center text-xs font-semibold text-slate-500">
            {["Ня", "Да", "Мя", "Лх", "Пү", "Ба", "Бя"].map((day) => (
              <div key={day} className="border-r border-slate-200 px-2 py-2 last:border-r-0">
                {day}
              </div>
            ))}
          </div>

          {calendar.weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="grid grid-cols-7 border-t border-slate-200">
              {week.map((day) => {
                const isSelected = day.key === activeDayKey;
                const hasTasks = day.taskCount > 0;

                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => setSelectedDayKey(day.key)}
                    className={`min-h-24 border-r border-slate-100 p-3 text-left transition last:border-r-0 ${
                      isSelected
                        ? "bg-slate-900 text-white"
                        : hasTasks
                          ? "bg-white hover:bg-slate-50"
                          : "bg-slate-50 text-slate-400 hover:bg-slate-100"
                    } ${!day.inRange ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-sm font-semibold ${isSelected ? "text-white" : "text-slate-900"}`}>
                        {day.date.getDate()}
                      </span>
                      {hasTasks && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isSelected ? "bg-white/15 text-white" : "bg-slate-900 text-white"
                          }`}
                        >
                          {formatNumber(day.taskCount)}
                        </span>
                      )}
                    </div>
                    <div className={`mt-4 text-xs ${isSelected ? "text-slate-200" : "text-slate-500"}`}>
                      {hasTasks
                        ? `${formatNumber(day.hours)} цаг`
                        : "-"}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}

          {!calendar.weeks.length && (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              Календарь харуулах schedule block алга байна.
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">Gantt</p>
              <p className="text-xs text-slate-500">
                {gantt.rangeLabel} · {formatNumber(gantt.totalHours)} цаг
              </p>
            </div>
            <div className="flex max-w-full flex-wrap items-center justify-end gap-3">
              <div className="flex max-w-full flex-wrap gap-3">
                {gantt.productLegend.slice(0, 8).map((item) => (
                  <div
                    key={item.name}
                    className={`flex items-center gap-2 rounded-full border bg-white px-2.5 py-1 text-xs text-slate-600 ${item.color.border}`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-sm ${item.color.bg}`} />
                    <span className="max-w-32 truncate">{item.name}</span>
                  </div>
                ))}
                {gantt.productLegend.length > 8 && (
                  <span className="text-xs font-medium text-slate-400">
                    +{formatNumber(gantt.productLegend.length - 8)}
                  </span>
                )}
                <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600">
                  <span className="h-2.5 w-5 rounded-sm bg-[repeating-linear-gradient(135deg,rgba(15,23,42,0.18)_0,rgba(15,23,42,0.18)_3px,rgba(255,255,255,0.9)_3px,rgba(255,255,255,0.9)_6px)]" />
                  <span>Тохиргоо</span>
                </div>
                <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600">
                  <span className="h-2.5 w-5 rounded-sm bg-slate-200" />
                  <span>Цайны цаг</span>
                </div>
              </div>
            </div>
          </div>

          <div className="max-w-full overflow-x-auto">
            <div
              className="min-w-[960px]"
              style={{ width: `${Math.max(960, gantt.chartWidth + 360)}px` }}
            >
            <div className="grid grid-cols-[170px_190px_1fr] border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <div className="px-4 py-3">Процесс</div>
              <div className="border-l border-slate-200 px-4 py-3">Төхөөрөмж</div>
              <div className="relative h-10" style={{ width: `${gantt.chartWidth}px` }}>
                {gantt.ticks.map((tick) => (
                  <div
                    key={tick.id}
                    className={`absolute top-0 h-full border-l px-2 py-3 ${
                      tick.isHour ? "border-slate-300 text-slate-600" : "border-slate-200 text-slate-400"
                    }`}
                    style={{ left: `${tick.leftPx}px` }}
                  >
                    {tick.label}
                  </div>
                ))}
              </div>
            </div>

            {gantt.rowGroups.slice(0, 24).map((group) => (
              <div key={group.key} className="grid grid-cols-[170px_1fr] border-b border-slate-100 last:border-b-0">
                <div
                  className="flex items-center border-r border-slate-100 bg-white px-4 text-sm font-medium text-slate-700"
                  style={{ height: `${group.height}px` }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-slate-900">{group.label}</p>
                    <p className="text-xs font-normal text-slate-400">
                      {formatNumber(group.taskCount)} блок · {formatMinutes(group.totalMinutes)}
                    </p>
                  </div>
                </div>
                <div>
                  {group.rows.map((row) => (
                    <div key={row.key} className="grid grid-cols-[190px_1fr] border-b border-slate-100 last:border-b-0">
                      <div
                        className="flex items-center border-r border-slate-100 px-4 text-xs font-medium text-slate-500"
                        style={{ height: `${row.height}px` }}
                      >
                        <span className="truncate">{row.resourceLabel}</span>
                      </div>
                      <div
                        className="relative bg-white"
                        style={{
                          height: `${row.height}px`,
                          width: `${gantt.chartWidth}px`,
                        }}
                      >
                        <div
                          className="absolute inset-y-0 left-0 right-0 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px)]"
                          style={{ backgroundSize: `${gantt.slotWidth}px 100%` }}
                        />
                        {gantt.breakBlocks.map((breakBlock) => (
                          <div
                            key={`${row.key}-${breakBlock.id}`}
                            className="absolute inset-y-2 z-[1] flex items-center justify-center rounded-md border border-slate-200 bg-slate-100/90 px-2 text-[11px] font-semibold text-slate-500"
                            title={`Цайны цаг ${formatHourTick(breakBlock.startTime)} - ${formatHourTick(breakBlock.endTime)}`}
                            style={{
                              left: `${breakBlock.leftPx}px`,
                              width: `${breakBlock.widthPx}px`,
                            }}
                          >
                            <span className="truncate">Цайны цаг</span>
                          </div>
                        ))}
                        {row.tasks.map((task) => (
                          <div
                            key={task.id}
                            onMouseEnter={(event) => showTaskTooltip(task, event)}
                            onMouseMove={moveTaskTooltip}
                            onMouseLeave={() => setHoveredTask(null)}
                            className={`absolute z-10 flex cursor-pointer items-center overflow-hidden rounded-md px-2 text-xs font-semibold text-white shadow-sm ring-1 ring-white/40 transition hover:z-30 hover:brightness-95 ${
                              task.isSetup
                                ? "bg-slate-400 bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.55)_0,rgba(255,255,255,0.55)_3px,rgba(15,23,42,0.14)_3px,rgba(15,23,42,0.14)_6px)]"
                                : task.color.bg
                            }`}
                            style={{
                              left: `${task.leftPx}px`,
                              top: `${10 + task.lane * gantt.laneStep}px`,
                              width: `${task.widthPx}px`,
                              height: `${gantt.barHeight}px`,
                            }}
                          >
                            {task.barLabel && (
                              <span className="relative z-10 mx-auto rounded bg-black/10 px-1.5 text-[11px] leading-5">
                                {task.barLabel}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {!gantt.rows.length && (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                Энэ өдөр Gantt харуулах schedule block алга байна.
              </div>
            )}
            </div>
          </div>
        </div>
      </div>
      {hoveredTask && (
        <div
          className="pointer-events-none fixed z-[9999] w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 text-left text-xs text-slate-700 shadow-2xl"
          style={{
            left: `${hoveredTask.x}px`,
            top: `${hoveredTask.y}px`,
          }}
        >
          <div className="flex items-start gap-2">
            <span
              className={`mt-1 h-3 w-3 shrink-0 rounded-sm ${
                hoveredTask.task.isSetup ? "bg-slate-400" : hoveredTask.task.color.bg
              }`}
            />
            <div className="flex min-w-0 items-center gap-2">
              <p className="truncate text-sm font-semibold text-slate-950">
                {hoveredTask.task.productName}
              </p>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                Номер #{hoveredTask.task.unitLabel}
              </span>
            </div>
          </div>
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-[11px] text-slate-400">Цаг</p>
            <p className="mt-0.5 text-base font-semibold text-slate-950">
              {formatHourTick(hoveredTask.task.slotStartTime)} - {formatHourTick(hoveredTask.task.slotEndTime)}
            </p>
          </div>
          <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2">
            <p className="text-[11px] text-slate-400">Хугацаа</p>
            <p className="mt-0.5 font-semibold text-slate-800">
              {formatMinutes(hoveredTask.task.durationMinutes)}
            </p>
          </div>
          <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2">
            <p className="text-[11px] text-slate-400">Ажиллах баг</p>
            <p className="truncate font-semibold text-slate-800">
              {hoveredTask.task.laborLabel || hoveredTask.task.resourceLabel}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

function SavedPlansPanel({ plans = [], onDelete }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-slate-50 p-5">
        <h3 className="text-lg font-semibold text-slate-950">Хадгалсан үйлдвэрлэлийн төлөвлөгөө</h3>
      </div>
      <div className="max-w-full overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
          <tr>
            <th className="px-5 py-3">Нэр</th>
            <th className="px-5 py-3">Календар</th>
            <th className="px-5 py-3">Арга</th>
            <th className="px-5 py-3">Ашиг</th>
            <th className="px-5 py-3">Үйлдвэрлэх</th>
            <th className="px-5 py-3">Огноо</th>
            <th className="px-5 py-3">Үйлдэл</th>
          </tr>
        </thead>
        <tbody>
          {plans.map((plan) => (
            <tr key={plan._id} className="border-t border-slate-100">
              <td className="px-5 py-4 font-medium text-slate-900">{plan.name}</td>
              <td className="px-5 py-4 text-slate-600">{plan.calendarName || "-"}</td>
              <td className="px-5 py-4 font-semibold">{algorithmLabels[plan.algorithm]}</td>
              <td className="px-5 py-4 font-semibold tabular-nums text-emerald-700">{formatMoney(plan.totalProfit)}</td>
              <td className="px-5 py-4 font-semibold tabular-nums text-slate-700">{formatNumber(plan.producedUnits)} ш</td>
              <td className="px-5 py-4 text-slate-500">{formatDateTime(plan.createdAt)}</td>
              <td className="px-5 py-4">
                <button
                  type="button"
                  onClick={() => onDelete(plan._id)}
                  className="cursor-pointer rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                >
                  Устгах
                </button>
              </td>
            </tr>
          ))}
          {!plans.length && (
            <tr>
              <td colSpan="7" className="px-5 py-10 text-center text-slate-500">
                Хадгалсан төлөвлөгөө одоогоор алга байна.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      </div>
    </section>
  );
}

export default function OptimizePage() {
  const [calendars, setCalendars] = useState([]);
  const [calendarDemandCounts, setCalendarDemandCounts] = useState({});
  const [selectedCalendarId, setSelectedCalendarId] = useState("");
  const [selectedAlgorithm, setSelectedAlgorithm] = useState("milp");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedPlans, setSavedPlans] = useState([]);
  const [error, setError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");

  const selectedCalendar = useMemo(
    () => calendars.find((calendar) => calendar._id === selectedCalendarId),
    [calendars, selectedCalendarId]
  );
  const activeResult = result?.[selectedAlgorithm];
  const planRows = useMemo(() => buildPlanRows(activeResult), [activeResult]);

  const fetchSavedPlans = useCallback(async () => {
    const userId = getUserId();

    if (!userId) return;

    try {
      const response = await fetch(`/api/production-plan?userId=${userId}`);
      const data = await response.json();

      setSavedPlans(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Хадгалсан төлөвлөгөө авахад алдаа гарлаа");
    }
  }, []);

  const runOptimize = useCallback(async (calendarId) => {
    const userId = getUserId();

    if (!userId || !calendarId) return;

    setLoading(true);
    setScheduleLoading(false);
    setError("");

    try {
      const response = await fetch("/api/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, calendarId, includeSchedule: false }),
      });
      const data = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(data.message || "Optimize хийхэд алдаа гарлаа");
      }

      const recommendedAlgorithm = data.comparison?.recommended || "milp";

      setResult(data);
      setSelectedAlgorithm(recommendedAlgorithm);

      const recommendedResult = data[recommendedAlgorithm];

      if (recommendedResult?.plan?.length) {
        setScheduleLoading(true);

        fetch("/api/optimize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId,
            calendarId,
            mode: "schedule",
            algorithm: recommendedAlgorithm,
            quantities: getPlanQuantities(recommendedResult.plan),
          }),
        })
          .then(async (scheduleResponse) => {
            const scheduleData = await scheduleResponse.json();

            if (!scheduleResponse.ok || !scheduleData.ok) {
              throw new Error(scheduleData.message || "Gantt chart үүсгэхэд алдаа гарлаа");
            }

            setResult((current) =>
              mergeScheduledOptimizationResult(
                current,
                scheduleData.algorithm || recommendedAlgorithm,
                scheduleData.result
              )
            );
          })
          .catch((err) => {
            setError(err.message || "Gantt chart үүсгэхэд алдаа гарлаа");
          })
          .finally(() => {
            setScheduleLoading(false);
          });
      }
    } catch (err) {
      setError(err.message || "Optimize хийхэд алдаа гарлаа");
    } finally {
      setLoading(false);
    }
  }, []);

  const saveActivePlan = async () => {
    const userId = getUserId();

    if (!userId || !selectedCalendarId || !activeResult) return;

    setSaving(true);
    setSaveMessage("");
    setError("");

    try {
      const now = new Date();
      const response = await fetch("/api/production-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          calendarId: selectedCalendarId,
          calendarName: selectedCalendar?.name,
          name: `${selectedCalendar?.name || "Календар"} - ${algorithmLabels[selectedAlgorithm]} - ${formatDateTime(now)}`,
          algorithm: selectedAlgorithm,
          totalRevenue: activeResult.totalRevenue,
          totalCost: activeResult.totalCost,
          totalProfit: activeResult.totalProfit,
          lostProfit: activeResult.lostProfit,
          producedUnits: activeResult.producedUnits,
          demandedUnits: activeResult.demandedUnits,
          bottleneck: activeResult.bottleneck,
          status: activeResult.status,
          capacityWarnings: activeResult.capacityWarnings,
          plan: activeResult.plan,
          unmet: activeResult.unmet,
          resourceUsage: activeResult.resourceUsage,
          cuttingReport: activeResult.cuttingReport,
          schedule: activeResult.schedule,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Төлөвлөгөө хадгалахад алдаа гарлаа");
      }

      setSaveMessage("Төлөвлөгөө хадгалагдлаа.");
      await fetchSavedPlans();
    } catch (err) {
      setError(err.message || "Төлөвлөгөө хадгалахад алдаа гарлаа");
    } finally {
      setSaving(false);
    }
  };

  const deleteSavedPlan = async (id) => {
    const userId = getUserId();

    if (!id || !userId) return;

    try {
      const response = await fetch(`/api/production-plan?id=${id}&userId=${userId}`, {
        method: "DELETE",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Төлөвлөгөө устгахад алдаа гарлаа");
      }

      await fetchSavedPlans();
    } catch (err) {
      setError(err.message || "Төлөвлөгөө устгахад алдаа гарлаа");
    }
  };

  useEffect(() => {
    const fetchCalendars = async () => {
      const userId = getUserId();
      if (!userId) return;

      try {
        const [calendarResponse, demandResponse] = await Promise.all([
          fetch(`/api/calendar?userId=${userId}`),
          fetch(`/api/demand?userId=${userId}`),
        ]);
        const [calendarData, demandData] = await Promise.all([
          calendarResponse.json(),
          demandResponse.json(),
        ]);
        const list = Array.isArray(calendarData) ? calendarData : [];
        const demandCounts = buildCalendarDemandCounts(
          Array.isArray(demandData) ? demandData : []
        );
        const firstCalendar =
          list.find((calendar) => (Number(demandCounts[calendar._id]) || 0) > 0) || list[0];

        setCalendars(list);
        setCalendarDemandCounts(demandCounts);

        if (firstCalendar?._id) {
          setSelectedCalendarId(firstCalendar._id);
          runOptimize(firstCalendar._id);
        }
      } catch (err) {
        setError(err.message || "Календар авахад алдаа гарлаа");
      }
    };

    fetchCalendars();
    fetchSavedPlans();
  }, [fetchSavedPlans, runOptimize]);

  return (
    <DashboardShell title="Оновчлол">
      <div className="min-w-0 space-y-6">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-slate-50 p-6">
            <h2 className="text-lg font-semibold text-slate-900">Тохиргоо</h2>
          </div>

          <div className="p-6">
          <div className="flex min-w-0 flex-col gap-5 xl:flex-row xl:items-stretch xl:justify-between">
            <div className="grid min-w-0 flex-1 gap-4 md:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(120px,1fr))]">
              <div>
                <label className={labelClass}>Календар</label>
                <select
                  value={selectedCalendarId}
                  onChange={(event) => {
                    const nextCalendarId = event.target.value;

                    setSelectedCalendarId(nextCalendarId);
                    setResult(null);
                    setSaveMessage("");
                    runOptimize(nextCalendarId);
                  }}
                  className={`${inputClass} cursor-pointer`}
                >
                  {calendars.map((calendar) => {
                    const demandCount = calendarDemandCounts[calendar._id] || 0;

                    return (
                      <option key={calendar._id} value={calendar._id}>
                        {calendar.name}
                        {demandCount > 0
                          ? ` · Эрэлт ${formatNumber(demandCount)}ш`
                          : " · Эрэлтгүй"}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className={labelClass}>Ажлын өдөр</label>
                <div className="flex h-12 items-center rounded-xl border border-slate-200 bg-slate-50 px-4">
                  <p className="text-base font-semibold tabular-nums text-slate-950">
                    {selectedCalendar?.workingDays || 0}
                  </p>
                </div>
              </div>
              <div>
                <label className={labelClass}>Ээлж</label>
                <div className="flex h-12 items-center rounded-xl border border-slate-200 bg-slate-50 px-4">
                  <p className="text-base font-semibold tabular-nums text-slate-950">
                    {selectedCalendar?.shiftCount || 0}
                  </p>
                </div>
              </div>
              <div>
                <label className={labelClass}>Цаг/ээлж</label>
                <div className="flex h-12 items-center rounded-xl border border-slate-200 bg-slate-50 px-4">
                  <p className="text-base font-semibold tabular-nums text-slate-950">
                    {selectedCalendar?.shiftHours || 0}
                  </p>
                </div>
              </div>
              <div>
                <label className={labelClass}>Цайны цаг</label>
                <div className="flex h-12 items-center rounded-xl border border-slate-200 bg-slate-50 px-4">
                  <p className="truncate text-base font-semibold tabular-nums text-slate-950">
                    {formatBreakLabel(selectedCalendar)}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => runOptimize(selectedCalendarId)}
              disabled={loading || !selectedCalendarId}
              className="flex h-12 min-w-32 self-start cursor-pointer items-center justify-center rounded-xl border bg-slate-800 px-6 text-sm font-medium text-white transition hover:border-slate-900 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60 xl:min-w-40 xl:self-end"
            >
              {loading ? "Бодож байна..." : "Оновчлох"}
            </button>
          </div>
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {saveMessage && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
            {saveMessage}
          </div>
        )}

        {result && (
          <>
            <CapacityWarnings warnings={activeResult?.capacityWarnings || []} />

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 p-5">
                <div>
                  <h3 className="text-lg font-semibold text-slate-950">Үйлдвэрлэлийн төлөвлөгөө</h3>
                </div>

                <div className="min-w-0 max-w-full overflow-x-auto">
                  <div className="flex w-max rounded-full bg-white p-1 ring-1 ring-slate-200">
                    {["greedy", "soft", "fastest", "quickest", "milp"].map((algorithm) => (
                      <button
                        key={algorithm}
                        type="button"
                        onClick={() => setSelectedAlgorithm(algorithm)}
                        className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${
                          selectedAlgorithm === algorithm
                            ? "bg-slate-950 text-white"
                            : "text-slate-500 hover:text-slate-950"
                        }`}
                      >
                        {algorithmLabels[algorithm]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="max-w-full overflow-x-auto">
                <table className="w-full min-w-[760px] table-fixed text-sm">
                  <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Бүтээгдэхүүн</th>
                      <th className="px-5 py-3">Эрэлт</th>
                      <th className="px-5 py-3">Үйлдвэрлэх</th>
                      <th className="px-5 py-3">Дутуу</th>
                      <th className="px-5 py-3">Зардал</th>
                      <th className="px-5 py-3">Нийт ашиг</th>
                      <th className="px-5 py-3">Төлөв</th>
                    </tr>
                  </thead>
                  <tbody>
                    {planRows.map((row) => (
                      <tr key={row.productId} className="border-t border-slate-200 transition hover:bg-slate-50">
                        <td className="px-5 py-4">
                          <p className="truncate font-medium text-slate-900">{row.name}</p>
                        </td>
                        <td className="px-5 py-4 font-semibold tabular-nums text-slate-700">{formatNumber(row.demand)}</td>
                        <td className="px-5 py-4 font-semibold tabular-nums text-slate-950">{formatNumber(row.quantity)}</td>
                        <td className={`px-5 py-4 font-semibold tabular-nums ${row.unmet > 0 ? "text-rose-600" : "text-slate-400"}`}>
                          {formatNumber(row.unmet)}
                        </td>
                        <td className="px-5 py-4 font-semibold tabular-nums text-rose-600">{formatMoney(row.totalCost)}</td>
                        <td className="px-5 py-4 font-semibold tabular-nums text-emerald-700">{formatMoney(row.totalProfit)}</td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ${statusClasses[row.status]}`}>
                            {statusLabels[row.status]}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {!planRows.length && (
                      <tr>
                        <td colSpan="7" className="px-5 py-10 text-center text-slate-500">
                          Энэ календарь дээр эрэлт эсвэл ашигтай бүтээгдэхүүн алга байна.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-950">
                      <td className="px-5 py-4">Нийт</td>
                      <td className="px-5 py-4 font-semibold tabular-nums">{formatNumber(activeResult?.demandedUnits)} ш</td>
                      <td className="px-5 py-4 font-semibold tabular-nums">{formatNumber(activeResult?.producedUnits)} ш</td>
                      <td className="px-5 py-4 font-semibold tabular-nums">{formatNumber(activeResult?.demandedUnits - activeResult?.producedUnits)} ш</td>
                      <td className="px-5 py-4 font-semibold tabular-nums text-rose-600">{formatMoney(activeResult?.totalCost)}</td>
                      <td className="px-5 py-4 font-semibold tabular-nums text-emerald-700">{formatMoney(activeResult?.totalProfit)}</td>
                      <td className="px-5 py-4">-</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="flex justify-end border-t border-slate-200 bg-white p-5">
                <button
                  type="button"
                  onClick={saveActivePlan}
                  disabled={saving || !activeResult}
                  className="flex h-11 cursor-pointer items-center justify-center rounded-xl border bg-slate-800 px-4 text-sm font-medium text-white transition hover:border-slate-900 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? "Хадгалж байна..." : "Хадгалах"}
                </button>
              </div>
            </section>

            <SchedulePanel
              schedule={activeResult?.schedule}
              loading={scheduleLoading && selectedAlgorithm === result?.comparison?.recommended}
            />

            <CuttingReportPanel report={activeResult?.cuttingReport} />

            <section className="space-y-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-950">Нөөц ашиглалт</h3>
                <p className="text-sm text-slate-500">
                  {algorithmLabels[selectedAlgorithm]} шийдлийн саатлын цэг: {activeResult?.bottleneck?.name || "-"}
                </p>
              </div>

              <ResourceUsage resources={activeResult?.resourceUsage || []} />
              <ResultExplanation result={activeResult} algorithm={selectedAlgorithm} />
            </section>

            <SavedPlansPanel plans={savedPlans} onDelete={deleteSavedPlan} />
          </>
        )}
      </div>
    </DashboardShell>
  );
}
