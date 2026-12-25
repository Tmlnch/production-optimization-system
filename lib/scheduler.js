const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const parseDateString = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
};

const padDatePart = (value) => String(value).padStart(2, "0");

const formatDate = (date) => [
  date.getFullYear(),
  padDatePart(date.getMonth() + 1),
  padDatePart(date.getDate()),
].join("-");

const parseTimeString = (value = "09:00") => {
  const [hour, minute] = String(value || "09:00").split(":").map(Number);

  return {
    hour: Number.isInteger(hour) ? hour : 9,
    minute: Number.isInteger(minute) ? minute : 0,
  };
};

const isValidTimeString = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || "");

const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60_000);

const getBreakAfterMinutes = (calendar = {}) => {
  if (
    calendar.breakAfterMinutes !== undefined &&
    calendar.breakAfterMinutes !== null &&
    calendar.breakAfterMinutes !== ""
  ) {
    return Math.min(720, Math.max(0, toNumber(calendar.breakAfterMinutes, 240)));
  }

  if (calendar.breakStartTime) {
    const shiftStart = parseTimeString(calendar.shiftStartTime || "09:00");
    const breakStart = parseTimeString(calendar.breakStartTime || "13:00");
    const shiftStartMinutes = shiftStart.hour * 60 + shiftStart.minute;
    const breakStartMinutes = breakStart.hour * 60 + breakStart.minute;
    const offset = breakStartMinutes >= shiftStartMinutes
      ? breakStartMinutes - shiftStartMinutes
      : breakStartMinutes + 1440 - shiftStartMinutes;

    return Math.min(720, Math.max(0, offset));
  }

  return 240;
};

const getBreakDurationMinutes = (calendar = {}) => {
  if (
    calendar.breakDurationMinutes === undefined ||
    calendar.breakDurationMinutes === null ||
    calendar.breakDurationMinutes === ""
  ) {
    return 60;
  }

  return Math.min(240, Math.max(0, toNumber(calendar.breakDurationMinutes, 0)));
};

const getShiftBreakStart = (calendar = {}, shiftIndex = 0, shiftStart) => {
  const row = Array.isArray(calendar.shiftBreaks)
    ? calendar.shiftBreaks[shiftIndex]
    : null;
  const startTime = typeof row === "string" ? row : row?.startTime;

  if (isValidTimeString(startTime)) {
    const { hour, minute } = parseTimeString(startTime);
    const breakStart = new Date(shiftStart);

    breakStart.setHours(hour, minute, 0, 0);

    while (breakStart < shiftStart) {
      breakStart.setDate(breakStart.getDate() + 1);
    }

    return breakStart;
  }

  return addMinutes(shiftStart, getBreakAfterMinutes(calendar));
};

const buildWorkingDays = (calendar = {}) => {
  const startDate = parseDateString(calendar.startDate);
  const endDate = parseDateString(calendar.endDate);
  const weekendDays = new Set(
    Array.isArray(calendar.weekendDays) ? calendar.weekendDays.map(Number) : [0, 6]
  );
  const customHolidays = new Set(
    Array.isArray(calendar.customHolidays)
      ? calendar.customHolidays.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date || ""))
      : []
  );
  const workingDayLimit = Math.max(0, Math.floor(toNumber(calendar.workingDays, 0)));

  if (!startDate || !endDate || startDate > endDate || workingDayLimit <= 0) {
    return [];
  }

  const days = [];
  const cursor = new Date(startDate);

  while (cursor <= endDate && days.length < workingDayLimit) {
    if (!weekendDays.has(cursor.getDay()) && !customHolidays.has(formatDate(cursor))) {
      days.push(new Date(cursor));
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  return days;
};

const buildShiftWindows = (calendar = {}) => {
  const days = buildWorkingDays(calendar);
  const shiftHours = Math.max(1, toNumber(calendar.shiftHours, 8));
  const shiftCount = Math.max(1, Math.floor(toNumber(calendar.shiftCount, 1)));
  const { hour, minute } = parseTimeString(calendar.shiftStartTime || "09:00");
  const breakDuration = getBreakDurationMinutes(calendar);
  const windows = [];

  days.forEach((day) => {
    for (let shiftIndex = 0; shiftIndex < shiftCount; shiftIndex += 1) {
      const start = new Date(day);
      start.setHours(hour, minute, 0, 0);

      const shiftStart = addMinutes(start, shiftIndex * shiftHours * 60);
      const shiftEnd = addMinutes(shiftStart, shiftHours * 60);
      const breakStart = getShiftBreakStart(calendar, shiftIndex, shiftStart);
      const breakEnd = addMinutes(breakStart, breakDuration);

      const pushWindow = (startTime, endTime) => {
        if (endTime <= startTime) return;

        windows.push({
          start: startTime,
          end: endTime,
          shiftNo: shiftIndex + 1,
        });
      };

      if (breakDuration <= 0 || breakEnd <= shiftStart || breakStart >= shiftEnd) {
        pushWindow(shiftStart, shiftEnd);
        continue;
      }

      pushWindow(shiftStart, new Date(Math.min(shiftEnd, breakStart)));
      pushWindow(new Date(Math.max(shiftStart, breakEnd)), shiftEnd);
    }
  });

  return windows.sort((left, right) => left.start - right.start);
};

const alignToWorkingTime = (date, windows) => {
  for (const window of windows) {
    if (date >= window.start && date < window.end) return new Date(date);
    if (date < window.start) return new Date(window.start);
  }

  return null;
};

const alignToPreviousWorkingTime = (date, windows) => {
  for (let index = windows.length - 1; index >= 0; index -= 1) {
    const window = windows[index];

    if (date > window.start && date <= window.end) return new Date(date);
    if (date > window.end) return new Date(window.end);
  }

  return null;
};

const addWorkingMinutes = (start, durationMinutes, windows) => {
  let remaining = Math.max(0, Math.ceil(durationMinutes));
  let cursor = alignToWorkingTime(start, windows);

  if (!cursor) return null;

  while (remaining > 0) {
    const window = windows.find((item) => cursor >= item.start && cursor < item.end);

    if (!window) {
      cursor = alignToWorkingTime(cursor, windows);
      if (!cursor) return null;
      continue;
    }

    const availableMinutes = Math.floor((window.end - cursor) / 60_000);
    const consumed = Math.min(remaining, availableMinutes);

    cursor = addMinutes(cursor, consumed);
    remaining -= consumed;

    if (remaining > 0) {
      cursor = alignToWorkingTime(window.end, windows);
      if (!cursor) return null;
    }
  }

  return cursor;
};

const subtractWorkingMinutes = (end, durationMinutes, windows) => {
  let remaining = Math.max(0, Math.ceil(durationMinutes));
  let cursor = alignToPreviousWorkingTime(end, windows);

  if (!cursor) return null;

  while (remaining > 0) {
    const window = windows.find((item) => cursor > item.start && cursor <= item.end);

    if (!window) {
      cursor = alignToPreviousWorkingTime(cursor, windows);
      if (!cursor) return null;
      continue;
    }

    const availableMinutes = Math.floor((cursor - window.start) / 60_000);
    const consumed = Math.min(remaining, availableMinutes);

    cursor = addMinutes(cursor, -consumed);
    remaining -= consumed;

    if (remaining > 0) {
      cursor = alignToPreviousWorkingTime(window.start, windows);
      if (!cursor) return null;
    }
  }

  return cursor;
};

const createMachineUnits = (resources = []) => {
  const units = new Map();

  resources
    .filter((resource) => resource.type === "machine")
    .forEach((resource) => {
      const count = Math.max(1, Math.floor(toNumber(resource.parallelUnits, 1)));

      units.set(
        resource.rawId,
        Array.from({ length: count }, (_, index) => ({
          key: `${resource.rawId}:${index + 1}`,
          unitNo: index + 1,
          name: count > 1 ? `${resource.name} #${index + 1}` : resource.name,
          availableAt: null,
          scheduledCount: 0,
          scheduledMinutes: 0,
        }))
      );
    });

  return units;
};

const getTotalWindowMinutes = (windows = []) =>
  windows.reduce((sum, window) => sum + Math.max(0, (window.end - window.start) / 60_000), 0);

const createLaborUnits = (resources = [], windows = []) => {
  const units = new Map();
  const totalWindowMinutes = Math.max(1, getTotalWindowMinutes(windows));

  resources
    .filter((resource) => resource.type === "labor")
    .forEach((resource) => {
      const count = Math.max(1, Math.ceil(toNumber(resource.capacity, 0) / totalWindowMinutes));

      units.set(
        resource.rawId,
        Array.from({ length: count }, (_, index) => ({
          key: `${resource.rawId}:${index + 1}`,
          unitNo: index + 1,
          name: count > 1 ? `${resource.name} #${index + 1}` : resource.name,
          availableAt: null,
          scheduledCount: 0,
          scheduledMinutes: 0,
        }))
      );
    });

  return units;
};

const getProductUnits = (quantity) => {
  const amount = Math.max(0, Math.floor(toNumber(quantity, 0)));

  return Array.from({ length: amount }, (_, index) => ({
    unitNo: index + 1,
    quantity: 1,
  }));
};

const getStepTiming = (step, quantity = 1, includeSetup = true) => {
  const setupTime = Math.max(0, toNumber(step.setupTime, 0));
  const unitDuration = Math.max(0, toNumber(step.duration, 0));
  const amount = Math.max(1, Math.floor(toNumber(quantity, 1)));
  const setupDuration = includeSetup ? setupTime : 0;
  const runDuration = unitDuration * amount;

  return {
    setupTime,
    unitDuration,
    setupDuration,
    runDuration,
    totalDuration: setupDuration + runDuration,
  };
};

const getSchedulePlanItems = (plan = []) =>
  [...plan].sort((left, right) => {
    const leftUnmet = Math.max(0, toNumber(left.unmet, 0));
    const rightUnmet = Math.max(0, toNumber(right.unmet, 0));
    const leftDone = leftUnmet <= 0 ? 1 : 0;
    const rightDone = rightUnmet <= 0 ? 1 : 0;

    if (leftDone !== rightDone) return rightDone - leftDone;

    return toNumber(right.totalProfit, 0) - toNumber(left.totalProfit, 0);
  });

const createScheduleUnits = (planItems = [], productMap = new Map(), calendarStart) => {
  const units = [];
  const warnings = [];

  planItems.forEach((planItem, planIndex) => {
    const product = productMap.get(getId(planItem.productId));

    if (!product) {
      warnings.push(`${planItem.name || "Бүтээгдэхүүн"} schedule model-оос олдсонгүй`);
      return;
    }

    if (!product.steps?.length) {
      warnings.push(`${product.name} routing process байхгүй`);
      return;
    }

    getProductUnits(planItem.quantity).forEach((unit) => {
      units.push({
        product,
        planItem,
        planIndex,
        unitNo: unit.unitNo,
        quantity: unit.quantity,
        stepIndex: 0,
        readyAt: calendarStart,
        failed: false,
      });
    });
  });

  return { units, warnings };
};

const compareScheduleCandidates = (left, right) => {
  if (!right) return -1;
  if (left.resourcePlan.start < right.resourcePlan.start) return -1;
  if (left.resourcePlan.start > right.resourcePlan.start) return 1;
  if (left.unit.planIndex !== right.unit.planIndex) {
    return left.unit.planIndex - right.unit.planIndex;
  }
  if (left.unit.unitNo !== right.unit.unitNo) return left.unit.unitNo - right.unit.unitNo;
  if (left.resourcePlan.end < right.resourcePlan.end) return -1;
  if (left.resourcePlan.end > right.resourcePlan.end) return 1;

  return toNumber(left.step.order, 0) - toNumber(right.step.order, 0);
};

const compareResourcePlans = (candidate, best) => {
  if (!best) return -1;
  if (candidate.end < best.end) return -1;
  if (candidate.end > best.end) return 1;
  if (candidate.start < best.start) return -1;
  if (candidate.start > best.start) return 1;

  const candidateMachineMinutes = toNumber(candidate.machine?.scheduledMinutes, 0);
  const bestMachineMinutes = toNumber(best.machine?.scheduledMinutes, 0);
  if (candidateMachineMinutes !== bestMachineMinutes) {
    return candidateMachineMinutes - bestMachineMinutes;
  }

  const candidateMachineCount = toNumber(candidate.machine?.scheduledCount, 0);
  const bestMachineCount = toNumber(best.machine?.scheduledCount, 0);
  if (candidateMachineCount !== bestMachineCount) {
    return candidateMachineCount - bestMachineCount;
  }

  const candidateLaborMinutes = toNumber(candidate.labor?.scheduledMinutes, 0);
  const bestLaborMinutes = toNumber(best.labor?.scheduledMinutes, 0);
  if (candidateLaborMinutes !== bestLaborMinutes) {
    return candidateLaborMinutes - bestLaborMinutes;
  }

  const candidateLaborCount = toNumber(candidate.labor?.scheduledCount, 0);
  const bestLaborCount = toNumber(best.labor?.scheduledCount, 0);
  if (candidateLaborCount !== bestLaborCount) {
    return candidateLaborCount - bestLaborCount;
  }

  const candidateMachineNo = toNumber(candidate.machine?.unitNo, 0);
  const bestMachineNo = toNumber(best.machine?.unitNo, 0);
  if (candidateMachineNo !== bestMachineNo) {
    return candidateMachineNo - bestMachineNo;
  }

  return toNumber(candidate.labor?.unitNo, 0) - toNumber(best.labor?.unitNo, 0);
};

const getEarliestResourcePlan = ({
  step,
  productId,
  earliestStart,
  machineUnits,
  laborUnits,
  setupState,
  windows,
}) => {
  const machines = step.machineId ? machineUnits.get(step.machineId) || [] : [null];
  const labors = step.laborId ? laborUnits.get(step.laborId) || [] : [null];
  let bestPlan = null;

  if (step.machineId && machines.length === 0) return null;
  if (step.laborId && labors.length === 0) return null;

  machines.forEach((machine) => {
    labors.forEach((labor) => {
      const setupResourceKey = [
        step.processId || step.processName || step.order || "process",
        machine?.key || step.machineId || "no-machine",
        labor?.key || step.laborId || "no-labor",
      ].join(":");
      const previousProductId = setupState.get(setupResourceKey);
      const includeSetup = !previousProductId || previousProductId !== productId;
      const timing = getStepTiming(step, 1, includeSetup);
      const setupDuration = timing.setupDuration;
      const runDuration = timing.runDuration;
      const duration = setupDuration + runDuration;

      if (duration <= 0) return;

      const calendarStart = windows[0]?.start || earliestStart;
      const machineAvailableAt = machine?.availableAt || calendarStart;
      const laborAvailableAt = labor?.availableAt || calendarStart;
      const resourceAvailableAt = new Date(
        Math.max(machineAvailableAt.getTime(), laborAvailableAt.getTime())
      );
      let start = null;
      let setupEnd = null;
      let runStart = null;
      let end = null;

      if (setupDuration > 0) {
        const justInTimeSetupStart =
          subtractWorkingMinutes(earliestStart, setupDuration, windows) || earliestStart;
        const setupRawStart = new Date(
          Math.max(resourceAvailableAt.getTime(), justInTimeSetupStart.getTime())
        );

        start = alignToWorkingTime(setupRawStart, windows);
        if (!start) return;

        setupEnd = addWorkingMinutes(start, setupDuration, windows);
        if (!setupEnd) return;

        runStart = alignToWorkingTime(
          new Date(Math.max(setupEnd.getTime(), earliestStart.getTime())),
          windows
        );
      } else {
        runStart = alignToWorkingTime(
          new Date(Math.max(resourceAvailableAt.getTime(), earliestStart.getTime())),
          windows
        );
        start = runStart;
        setupEnd = runStart;
      }

      if (!runStart) return;

      end = addWorkingMinutes(runStart, runDuration, windows);
      if (!end) return;

      const candidatePlan = {
        start,
        end,
        machine,
        labor,
        timing,
        duration,
        setupEnd,
        runStart,
        setupResourceKey,
      };

      if (compareResourcePlans(candidatePlan, bestPlan) < 0) {
        bestPlan = {
          ...candidatePlan,
        };
      }
    });
  });

  return bestPlan;
};

export const createSchedule = ({ model, result }) => {
  const warnings = [];
  const failedUnits = [];
  const tasks = [];
  const windows = buildShiftWindows(model?.calendar || {});
  const workingWindows = windows.map((window) => ({
    startTime: window.start.toISOString(),
    endTime: window.end.toISOString(),
    shiftNo: window.shiftNo,
  }));

  if (!result?.plan?.length) {
    return {
      status: "empty",
      tasks,
      workingWindows,
      warnings,
      failedUnits,
      totalTasks: 0,
      startTime: null,
      endTime: null,
    };
  }

  if (!windows.length) {
    return {
      status: "error",
      tasks,
      workingWindows,
      warnings: ["Календарын ажлын цаг олдсонгүй"],
      failedUnits,
      totalTasks: 0,
      startTime: null,
      endTime: null,
    };
  }

  const productMap = new Map((model.products || []).map((product) => [product.id, product]));
  const machineUnits = createMachineUnits(model.resources || []);
  const laborUnits = createLaborUnits(model.resources || [], windows);
  const calendarStart = windows[0].start;
  const setupState = new Map();
  const scheduleUnitsResult = createScheduleUnits(
    getSchedulePlanItems(result.plan),
    productMap,
    calendarStart
  );
  const scheduleUnits = scheduleUnitsResult.units;

  warnings.push(...scheduleUnitsResult.warnings);

  while (scheduleUnits.some((unit) => !unit.failed && unit.stepIndex < unit.product.steps.length)) {
    let bestCandidate = null;

    scheduleUnits.forEach((unit) => {
      if (unit.failed || unit.stepIndex >= unit.product.steps.length) return;

      const step = unit.product.steps[unit.stepIndex];
      const resourcePlan = getEarliestResourcePlan({
        step,
        productId: unit.product.id,
        earliestStart: unit.readyAt,
        machineUnits,
        laborUnits,
        setupState,
        windows,
      });

      if (!resourcePlan) return;

      const candidate = {
        unit,
        step,
        resourcePlan,
      };

      if (compareScheduleCandidates(candidate, bestCandidate) < 0) {
        bestCandidate = candidate;
      }
    });

    if (!bestCandidate) {
      const unscheduledUnits = scheduleUnits.filter(
        (unit) => !unit.failed && unit.stepIndex < unit.product.steps.length
      );

      unscheduledUnits.forEach((unit) => {
        const step = unit.product.steps[unit.stepIndex];
        const warning = `${unit.product.name} - ${step?.processName || "Процесс"} schedule хийх боломжгүй`;

        warnings.push(warning);
        failedUnits.push({
          productId: unit.product.id,
          productName: unit.product.name,
          unitNo: unit.unitNo,
          processId: step?.processId || "",
          processName: step?.processName || "Процесс",
          order: step?.order || unit.stepIndex + 1,
          message: warning,
        });
        unit.failed = true;
      });
      break;
    }

    const { unit, step, resourcePlan } = bestCandidate;
    const { timing, duration } = resourcePlan;

    if (resourcePlan.machine) {
      resourcePlan.machine.availableAt = resourcePlan.end;
      resourcePlan.machine.scheduledCount += 1;
      resourcePlan.machine.scheduledMinutes += duration;
    }

    if (resourcePlan.labor) {
      resourcePlan.labor.availableAt = resourcePlan.end;
      resourcePlan.labor.scheduledCount += 1;
      resourcePlan.labor.scheduledMinutes += duration;
    }

    setupState.set(resourcePlan.setupResourceKey, unit.product.id);

    tasks.push({
      id: `${unit.product.id}-${unit.unitNo}-${step.order}`,
      productId: unit.product.id,
      productName: unit.product.name,
      unitNo: unit.unitNo,
      lotNo: unit.unitNo,
      quantity: unit.quantity,
      processId: step.processId,
      processName: step.processName,
      order: step.order,
      setupTime: timing.setupTime,
      unitDuration: timing.unitDuration,
      setupDuration: Math.ceil(timing.setupDuration),
      runDuration: Math.ceil(timing.runDuration),
      setupStartTime: resourcePlan.start.toISOString(),
      setupEndTime: resourcePlan.setupEnd?.toISOString?.() || resourcePlan.start.toISOString(),
      runStartTime: resourcePlan.runStart?.toISOString?.() || resourcePlan.start.toISOString(),
      machineId: step.machineId,
      machineName: resourcePlan.machine?.name || step.machineName || "",
      machineUnitNo: resourcePlan.machine?.unitNo || null,
      laborId: step.laborId,
      laborName: resourcePlan.labor?.name || step.laborName || "",
      startTime: resourcePlan.start.toISOString(),
      endTime: resourcePlan.end.toISOString(),
      durationMinutes: Math.ceil(duration),
    });

    unit.readyAt = resourcePlan.end;
    unit.stepIndex += 1;
  }

  const startTime = tasks.reduce((min, task) => {
    if (!min || task.startTime < min) return task.startTime;
    return min;
  }, null);
  const endTime = tasks.reduce((max, task) => {
    if (!max || task.endTime > max) return task.endTime;
    return max;
  }, null);
  const totalSetupMinutes = tasks.reduce(
    (sum, task) => sum + Math.max(0, toNumber(task.setupDuration, 0)),
    0
  );
  const totalRunMinutes = tasks.reduce(
    (sum, task) => sum + Math.max(0, toNumber(task.runDuration, 0)),
    0
  );

  return {
    status: warnings.length ? "warning" : "ok",
    tasks,
    workingWindows,
    warnings,
    failedUnits,
    totalTasks: tasks.length,
    totalSetupMinutes,
    totalRunMinutes,
    totalDurationMinutes: totalSetupMinutes + totalRunMinutes,
    startTime,
    endTime,
  };
};
