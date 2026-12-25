const EPSILON = 1e-9;
const MIN_REUSABLE_OFFCUT_AREA = 0.05;
const MIN_REUSABLE_OFFCUT_SIDE_M = 0.1;

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const getUsageType = (material = {}) => {
  if (material.usageType === "volume") {
    return material.unit === "м³" ? "solid" : "liquid";
  }

  return material.usageType || "piece";
};

const getSheetLengthM = (material = {}) =>
  Math.max(0, toNumber(material.sheetLengthM ?? material.sheetLengthMm, 0));

const getSheetWidthM = (material = {}) =>
  Math.max(0, toNumber(material.sheetWidthM ?? material.sheetWidthMm, 0));

const getLinearStockLengthM = (material = {}) =>
  Math.max(0, toNumber(material.rollLengthM || material.dimensionLengthM, 0));

const getSolidStockLengthM = (material = {}) =>
  Math.max(0, toNumber(material.dimensionLengthM || material.rollLengthM, 0));

const getSolidStockWidthM = (material = {}) =>
  Math.max(0, toNumber(material.dimensionWidthM, 0));

const getSolidStockThicknessM = (material = {}) =>
  Math.max(0, toNumber(material.dimensionThicknessM, 0));

const getOrientations = (part) => {
  const orientations = [
    {
      width: part.lengthM,
      height: part.widthM,
      rotated: false,
    },
  ];

  if (Math.abs(part.lengthM - part.widthM) > EPSILON) {
    orientations.push({
      width: part.widthM,
      height: part.lengthM,
      rotated: true,
    });
  }

  return orientations;
};

const createSheet = (index, sheetLengthM, sheetWidthM) => ({
  index,
  lengthM: sheetLengthM,
  widthM: sheetWidthM,
  freeRectangles: [
    {
      x: 0,
      y: 0,
      width: sheetLengthM,
      height: sheetWidthM,
    },
  ],
  placements: [],
});

const addPlacement = (sheet, part, orientation, x, y) => {
  sheet.placements.push({
    ...part,
    x,
    y,
    placedLengthM: orientation.width,
    placedWidthM: orientation.height,
    rotated: orientation.rotated,
  });
};

const intersectsRect = (left, right) =>
  left.x < right.x + right.width - EPSILON &&
  left.x + left.width > right.x + EPSILON &&
  left.y < right.y + right.height - EPSILON &&
  left.y + left.height > right.y + EPSILON;

const containsRect = (outer, inner) =>
  inner.x >= outer.x - EPSILON &&
  inner.y >= outer.y - EPSILON &&
  inner.x + inner.width <= outer.x + outer.width + EPSILON &&
  inner.y + inner.height <= outer.y + outer.height + EPSILON;

const splitFreeRectangle = (freeRect, usedRect) => {
  if (!intersectsRect(freeRect, usedRect)) return [freeRect];

  const splitRects = [];
  const freeRight = freeRect.x + freeRect.width;
  const freeBottom = freeRect.y + freeRect.height;
  const usedRight = usedRect.x + usedRect.width;
  const usedBottom = usedRect.y + usedRect.height;

  if (usedRect.x > freeRect.x + EPSILON) {
    splitRects.push({
      x: freeRect.x,
      y: freeRect.y,
      width: usedRect.x - freeRect.x,
      height: freeRect.height,
    });
  }

  if (usedRight < freeRight - EPSILON) {
    splitRects.push({
      x: usedRight,
      y: freeRect.y,
      width: freeRight - usedRight,
      height: freeRect.height,
    });
  }

  if (usedRect.y > freeRect.y + EPSILON) {
    splitRects.push({
      x: freeRect.x,
      y: freeRect.y,
      width: freeRect.width,
      height: usedRect.y - freeRect.y,
    });
  }

  if (usedBottom < freeBottom - EPSILON) {
    splitRects.push({
      x: freeRect.x,
      y: usedBottom,
      width: freeRect.width,
      height: freeBottom - usedBottom,
    });
  }

  return splitRects.filter(
    (rect) => rect.width > EPSILON && rect.height > EPSILON
  );
};

const pruneFreeRectangles = (freeRectangles) => {
  const validRects = freeRectangles.filter(
    (rect) => rect.width > EPSILON && rect.height > EPSILON
  );

  return validRects.filter(
    (rect, index) =>
      !validRects.some(
        (other, otherIndex) =>
          index !== otherIndex &&
          containsRect(other, rect) &&
          (!containsRect(rect, other) || otherIndex < index)
      )
  );
};

const isBetterPlacement = (candidate, best) => {
  if (!best) return true;
  if (candidate.areaFit < best.areaFit - EPSILON) return true;
  if (candidate.areaFit > best.areaFit + EPSILON) return false;
  if (candidate.shortSideFit < best.shortSideFit - EPSILON) return true;
  if (candidate.shortSideFit > best.shortSideFit + EPSILON) return false;
  if (candidate.longSideFit < best.longSideFit - EPSILON) return true;
  if (candidate.longSideFit > best.longSideFit + EPSILON) return false;

  return candidate.sheet.index < best.sheet.index;
};

const findBestPlacementOnSheet = (sheet, part) => {
  const orientations = getOrientations(part);
  let bestPlacement = null;

  for (const orientation of orientations) {
    for (const freeRect of sheet.freeRectangles) {
      const fits =
        orientation.width <= freeRect.width + EPSILON &&
        orientation.height <= freeRect.height + EPSILON;

      if (!fits) continue;

      const leftoverWidth = freeRect.width - orientation.width;
      const leftoverHeight = freeRect.height - orientation.height;
      const candidate = {
        sheet,
        freeRect,
        orientation,
        x: freeRect.x,
        y: freeRect.y,
        areaFit: freeRect.width * freeRect.height - orientation.width * orientation.height,
        shortSideFit: Math.min(leftoverWidth, leftoverHeight),
        longSideFit: Math.max(leftoverWidth, leftoverHeight),
      };

      if (isBetterPlacement(candidate, bestPlacement)) {
        bestPlacement = candidate;
      }
    }
  }

  return bestPlacement;
};

const findBestPlacement = (sheets, part) =>
  sheets.reduce((best, sheet) => {
    const candidate = findBestPlacementOnSheet(sheet, part);

    return candidate && isBetterPlacement(candidate, best) ? candidate : best;
  }, null);

const placePartOnSheet = (sheet, part, placement) => {
  const usedRect = {
    x: placement.x,
    y: placement.y,
    width: placement.orientation.width,
    height: placement.orientation.height,
  };

  addPlacement(sheet, part, placement.orientation, placement.x, placement.y);
  sheet.freeRectangles = pruneFreeRectangles(
    sheet.freeRectangles.flatMap((freeRect) =>
      splitFreeRectangle(freeRect, usedRect)
    )
  );
};

const getSortedPartsByArea = (parts) =>
  [...parts].sort((left, right) => {
    const areaDiff = right.area - left.area;
    if (Math.abs(areaDiff) > EPSILON) return areaDiff;

    return Math.max(right.lengthM, right.widthM) - Math.max(left.lengthM, left.widthM);
  });

const getSortedPartsByMaxSide = (parts) =>
  [...parts].sort((left, right) => {
    const sideDiff =
      Math.max(right.lengthM, right.widthM) - Math.max(left.lengthM, left.widthM);
    if (Math.abs(sideDiff) > EPSILON) return sideDiff;

    return right.area - left.area;
  });

const getSortedPartsByLength = (parts) =>
  [...parts].sort((left, right) => {
    const lengthDiff = right.lengthM - left.lengthM;
    if (Math.abs(lengthDiff) > EPSILON) return lengthDiff;

    return right.widthM - left.widthM;
  });

const getSortedPartsByWidth = (parts) =>
  [...parts].sort((left, right) => {
    const widthDiff = right.widthM - left.widthM;
    if (Math.abs(widthDiff) > EPSILON) return widthDiff;

    return right.lengthM - left.lengthM;
  });

const buildPackingResult = ({ sheets, unplaced, sheetLengthM, sheetWidthM }) => {
  const sheetsWithOffcuts = sheets.map((sheet) => ({
    ...sheet,
    offcuts: [],
  }));
  const sheetArea = sheetLengthM * sheetWidthM;
  const usedArea = sheetsWithOffcuts.reduce(
    (sum, sheet) =>
      sum + sheet.placements.reduce((sheetSum, part) => sheetSum + part.area, 0),
    0
  );
  const unusedArea = Math.max(0, sheetsWithOffcuts.length * sheetArea - usedArea);
  const offcuts = [];
  const offcutArea = 0;
  const reusableArea = 0;
  const wasteArea = unusedArea;
  const reusablePercent = 0;
  const wastePercent =
    sheetsWithOffcuts.length > 0 && sheetArea > 0
      ? (wasteArea / (sheetsWithOffcuts.length * sheetArea)) * 100
      : 0;

  return {
    sheets: sheetsWithOffcuts,
    unplaced,
    sheetCount: sheetsWithOffcuts.length,
    sheetArea,
    usedArea,
    reusableArea,
    reusablePercent,
    offcuts,
    offcutArea,
    wasteArea,
    wastePercent,
  };
};

const isBetterPackingResult = (candidate, best) => {
  if (!best) return true;
  if (candidate.unplaced.length !== best.unplaced.length) {
    return candidate.unplaced.length < best.unplaced.length;
  }
  if (candidate.sheetCount !== best.sheetCount) {
    return candidate.sheetCount < best.sheetCount;
  }

  if (candidate.wasteArea < best.wasteArea - EPSILON) return true;
  if (candidate.wasteArea > best.wasteArea + EPSILON) return false;

  return candidate.reusableArea > best.reusableArea + EPSILON;
};

const addUniqueCoordinate = (coordinates, value, limit) => {
  const number = Math.min(limit, Math.max(0, toNumber(value, 0)));

  if (!coordinates.some((coordinate) => Math.abs(coordinate - number) <= EPSILON)) {
    coordinates.push(number);
  }
};

const getPlacementRect = (placement) => ({
  x: toNumber(placement.x, 0),
  y: toNumber(placement.y, 0),
  width: toNumber(placement.placedLengthM ?? placement.lengthM, 0),
  height: toNumber(placement.placedWidthM ?? placement.widthM, 0),
});

const getDisjointFreeRectangles = (sheet) => {
  const sheetLengthM = Math.max(0, toNumber(sheet.lengthM, 0));
  const sheetWidthM = Math.max(0, toNumber(sheet.widthM, 0));
  const placements = (sheet.placements || []).map(getPlacementRect);

  if (!sheetLengthM || !sheetWidthM) {
    return (sheet.freeRectangles || []).map((rect) => ({
      ...rect,
      lengthM: rect.width,
      widthM: rect.height,
      area: rect.width * rect.height,
    }));
  }

  const xCoordinates = [0, sheetLengthM];
  const yCoordinates = [0, sheetWidthM];

  placements.forEach((placement) => {
    addUniqueCoordinate(xCoordinates, placement.x, sheetLengthM);
    addUniqueCoordinate(xCoordinates, placement.x + placement.width, sheetLengthM);
    addUniqueCoordinate(yCoordinates, placement.y, sheetWidthM);
    addUniqueCoordinate(yCoordinates, placement.y + placement.height, sheetWidthM);
  });

  xCoordinates.sort((left, right) => left - right);
  yCoordinates.sort((left, right) => left - right);

  const columnCount = Math.max(0, xCoordinates.length - 1);
  const rowCount = Math.max(0, yCoordinates.length - 1);
  const freeGrid = Array.from({ length: rowCount }, (_, rowIndex) =>
    Array.from({ length: columnCount }, (_, columnIndex) => {
      const rect = {
        x: xCoordinates[columnIndex],
        y: yCoordinates[rowIndex],
        width: xCoordinates[columnIndex + 1] - xCoordinates[columnIndex],
        height: yCoordinates[rowIndex + 1] - yCoordinates[rowIndex],
      };

      return (
        rect.width > EPSILON &&
        rect.height > EPSILON &&
        !placements.some((placement) => intersectsRect(rect, placement))
      );
    })
  );
  const visited = Array.from({ length: rowCount }, () =>
    Array.from({ length: columnCount }, () => false)
  );
  const rectangles = [];

  for (let row = 0; row < rowCount; row += 1) {
    for (let column = 0; column < columnCount; column += 1) {
      if (!freeGrid[row][column] || visited[row][column]) continue;

      let columnSpan = 1;
      while (
        column + columnSpan < columnCount &&
        freeGrid[row][column + columnSpan] &&
        !visited[row][column + columnSpan]
      ) {
        columnSpan += 1;
      }

      let rowSpan = 1;
      let canExpandDown = true;

      while (row + rowSpan < rowCount && canExpandDown) {
        for (let offset = 0; offset < columnSpan; offset += 1) {
          if (
            !freeGrid[row + rowSpan][column + offset] ||
            visited[row + rowSpan][column + offset]
          ) {
            canExpandDown = false;
            break;
          }
        }

        if (canExpandDown) rowSpan += 1;
      }

      for (let rowOffset = 0; rowOffset < rowSpan; rowOffset += 1) {
        for (let columnOffset = 0; columnOffset < columnSpan; columnOffset += 1) {
          visited[row + rowOffset][column + columnOffset] = true;
        }
      }

      const rect = {
        x: xCoordinates[column],
        y: yCoordinates[row],
        lengthM: xCoordinates[column + columnSpan] - xCoordinates[column],
        widthM: yCoordinates[row + rowSpan] - yCoordinates[row],
      };

      rectangles.push({
        ...rect,
        width: rect.lengthM,
        height: rect.widthM,
        area: rect.lengthM * rect.widthM,
      });
    }
  }

  return rectangles;
};

const getReusableOffcuts = (sheet) => {
  const reusableRects = getDisjointFreeRectangles(sheet)
    .filter(
      (rect) =>
        rect.area >= MIN_REUSABLE_OFFCUT_AREA &&
        rect.lengthM >= MIN_REUSABLE_OFFCUT_SIDE_M &&
        rect.widthM >= MIN_REUSABLE_OFFCUT_SIDE_M
    )
    .sort((left, right) => {
      const areaDiff = right.area - left.area;
      if (Math.abs(areaDiff) > EPSILON) return areaDiff;

      return Math.max(right.lengthM, right.widthM) - Math.max(left.lengthM, left.widthM);
    });

  return reusableRects.map((rect, index) => ({
    ...rect,
    index: index + 1,
    sheetIndex: sheet.index,
  }));
};

const cloneSheet = (sheet) => ({
  ...sheet,
  freeRectangles: (sheet.freeRectangles || []).map((rect) => ({ ...rect })),
  placements: (sheet.placements || []).map((placement) => ({ ...placement })),
  offcuts: (sheet.offcuts || []).map((offcut) => ({ ...offcut })),
});

const normalizeOffcutIndexes = (sheets) =>
  sheets.map((sheet) => ({
    ...sheet,
    offcuts: (sheet.offcuts || []).map((offcut, index) => ({
      ...offcut,
      index: index + 1,
      sheetIndex: sheet.index,
    })),
  }));

const canKeepOffcut = (offcut) =>
  offcut.area >= MIN_REUSABLE_OFFCUT_AREA &&
  offcut.lengthM >= MIN_REUSABLE_OFFCUT_SIDE_M &&
  offcut.widthM >= MIN_REUSABLE_OFFCUT_SIDE_M;

const shrinkOffcutByArea = (offcut, areaLoss) => {
  const nextArea = Math.max(0, toNumber(offcut.area, 0) - areaLoss);

  if (nextArea < MIN_REUSABLE_OFFCUT_AREA) return null;

  if (offcut.lengthM >= offcut.widthM) {
    const nextLength = nextArea / Math.max(EPSILON, offcut.widthM);

    if (nextLength < MIN_REUSABLE_OFFCUT_SIDE_M) return null;

    return {
      ...offcut,
      lengthM: nextLength,
      width: nextLength,
      area: nextArea,
    };
  }

  const nextWidth = nextArea / Math.max(EPSILON, offcut.lengthM);

  if (nextWidth < MIN_REUSABLE_OFFCUT_SIDE_M) return null;

  return {
    ...offcut,
    widthM: nextWidth,
    height: nextWidth,
    area: nextArea,
  };
};

const consumeWasteAllowance = (sheets, wasteAllowanceArea) => {
  let remaining = Math.max(0, toNumber(wasteAllowanceArea, 0));
  const nextSheets = sheets.map(cloneSheet);
  const offcutRefs = nextSheets
    .flatMap((sheet, sheetIndex) =>
      (sheet.offcuts || []).map((offcut, offcutIndex) => ({
        sheetIndex,
        offcutIndex,
        area: offcut.area,
      }))
    )
    .sort((left, right) => left.area - right.area);
  const removedKeys = new Set();

  for (const ref of offcutRefs) {
    if (remaining <= EPSILON) break;

    const key = `${ref.sheetIndex}:${ref.offcutIndex}`;
    const offcut = nextSheets[ref.sheetIndex]?.offcuts?.[ref.offcutIndex];

    if (!offcut || removedKeys.has(key)) continue;

    const area = toNumber(offcut.area, 0);
    const shouldRemove =
      remaining >= area - MIN_REUSABLE_OFFCUT_AREA ||
      area - remaining < MIN_REUSABLE_OFFCUT_AREA;

    if (shouldRemove) {
      remaining -= area;
      removedKeys.add(key);
      continue;
    }

    const shrunk = shrinkOffcutByArea(offcut, remaining);

    if (!shrunk || !canKeepOffcut(shrunk)) {
      remaining -= area;
      removedKeys.add(key);
      continue;
    }

    nextSheets[ref.sheetIndex].offcuts[ref.offcutIndex] = shrunk;
    remaining = 0;
  }

  return normalizeOffcutIndexes(
    nextSheets.map((sheet, sheetIndex) => ({
      ...sheet,
      offcuts: (sheet.offcuts || []).filter(
        (offcut, offcutIndex) =>
          !removedKeys.has(`${sheetIndex}:${offcutIndex}`) && canKeepOffcut(offcut)
      ),
    }))
  );
};

const applyWasteAllowanceToPackingResult = ({
  result,
  wasteAllowanceArea,
  sheetLengthM,
  sheetWidthM,
}) => {
  const allowanceArea = Math.max(0, toNumber(wasteAllowanceArea, 0));
  const sheetArea = sheetLengthM * sheetWidthM;
  const partArea = toNumber(result.usedArea, 0);
  const requiredArea = partArea + allowanceArea;
  const sheets = (result.sheets || []).map(cloneSheet);

  while (sheetArea > 0 && sheets.length * sheetArea + EPSILON < requiredArea) {
    sheets.push(createSheet(sheets.length + 1, sheetLengthM, sheetWidthM));
  }

  const rebuiltResult = buildPackingResult({
    sheets,
    unplaced: result.unplaced || [],
    sheetLengthM,
    sheetWidthM,
  });
  const adjustedSheets = consumeWasteAllowance(
    rebuiltResult.sheets,
    allowanceArea
  );
  const totalSheetArea = adjustedSheets.length * sheetArea;
  const sheetsWithoutOffcuts = adjustedSheets.map((sheet) => ({
    ...sheet,
    offcuts: [],
  }));
  const offcuts = [];
  const offcutArea = 0;
  const usedArea = partArea + allowanceArea;
  const reusableArea = 0;
  const wasteArea = Math.max(0, totalSheetArea - partArea);
  const reusablePercent = 0;
  const wastePercent =
    totalSheetArea > 0 ? (wasteArea / totalSheetArea) * 100 : 0;

  return {
    ...rebuiltResult,
    sheets: sheetsWithoutOffcuts,
    sheetCount: sheetsWithoutOffcuts.length,
    usedArea,
    partArea,
    wasteAllowanceArea: allowanceArea,
    reusableArea,
    reusablePercent,
    offcuts,
    offcutArea,
    wasteArea,
    wastePercent,
  };
};

const packExistingSheets = ({ sheets, parts }) => {
  const unplaced = [];

  getSortedPartsByArea(parts).forEach((part) => {
    const placement = findBestPlacement(sheets, part);

    if (!placement) {
      unplaced.push(part);
      return;
    }

    placePartOnSheet(placement.sheet, part, placement);
  });

  return {
    sheets,
    unplaced,
  };
};

const packRectanglesInOrder = ({ sheetLengthM, sheetWidthM, parts }) => {
  const sheets = [];
  const unplaced = [];

  parts.forEach((part) => {
    const placement = findBestPlacement(sheets, part);

    if (placement) {
      placePartOnSheet(placement.sheet, part, placement);
      return;
    }

    const sheet = createSheet(sheets.length + 1, sheetLengthM, sheetWidthM);
    const newSheetPlacement = findBestPlacementOnSheet(sheet, part);

    if (newSheetPlacement) {
      placePartOnSheet(sheet, part, newSheetPlacement);
      sheets.push(sheet);
      return;
    }

    unplaced.push(part);
  });

  return buildPackingResult({
    sheets,
    unplaced,
    sheetLengthM,
    sheetWidthM,
  });
};

export const packRectangles = ({ sheetLengthM, sheetWidthM, parts }) => {
  const validParts = [...parts].filter(
    (part) => toNumber(part.lengthM, 0) > 0 && toNumber(part.widthM, 0) > 0
  );
  const packingStrategies = [
    getSortedPartsByArea(validParts),
    getSortedPartsByMaxSide(validParts),
    getSortedPartsByLength(validParts),
    getSortedPartsByWidth(validParts),
  ];

  return packingStrategies
    .map((sortedParts) =>
      packRectanglesInOrder({
        sheetLengthM,
        sheetWidthM,
        parts: sortedParts,
      })
    )
    .reduce(
      (best, candidate) =>
        isBetterPackingResult(candidate, best) ? candidate : best,
      null
    );
};

const createLinearStock = (index) => ({
  index,
  usedLength: 0,
  placements: [],
});

const tryPlaceOnLinearStock = (stock, part, stockLengthM) => {
  const startM = stock.usedLength;
  const endM = startM + part.lengthM;

  if (endM > stockLengthM + EPSILON) return false;

  stock.placements.push({
    ...part,
    startM,
    endM,
  });
  stock.usedLength = endM;
  return true;
};

export const packLinearSegments = ({ stockLengthM, parts }) => {
  const stocks = [];
  const unplaced = [];
  const sortedParts = [...parts].sort((left, right) => {
    const lengthDiff = right.lengthM - left.lengthM;
    if (Math.abs(lengthDiff) > EPSILON) return lengthDiff;

    return (right.widthM || 0) - (left.widthM || 0);
  });

  sortedParts.forEach((part) => {
    if (
      part.fitsStock === false ||
      part.lengthM <= EPSILON ||
      part.lengthM > stockLengthM + EPSILON
    ) {
      unplaced.push(part);
      return;
    }

    const placed = stocks.some((stock) =>
      tryPlaceOnLinearStock(stock, part, stockLengthM)
    );

    if (placed) return;

    const stock = createLinearStock(stocks.length + 1);

    if (tryPlaceOnLinearStock(stock, part, stockLengthM)) {
      stocks.push(stock);
      return;
    }

    unplaced.push(part);
  });

  const normalizedStocks = stocks.map((stock) => ({
    ...stock,
    remainingLength: Math.max(0, stockLengthM - stock.usedLength),
  }));
  const usedLength = normalizedStocks.reduce(
    (sum, stock) => sum + stock.usedLength,
    0
  );
  const reusableLength = Math.max(0, normalizedStocks.length * stockLengthM - usedLength);
  const reusablePercent =
    normalizedStocks.length > 0 && stockLengthM > 0
      ? (reusableLength / (normalizedStocks.length * stockLengthM)) * 100
      : 0;

  return {
    stocks: normalizedStocks,
    unplaced,
    stockCount: normalizedStocks.length,
    stockLengthM,
    usedLength,
    reusableLength,
    reusablePercent,
    wasteLength: reusableLength,
    wastePercent: reusablePercent,
  };
};

const buildAreaPartGroups = (materialRows = [], productQuantity = 1) => {
  const groups = new Map();
  const quantityMultiplier = Math.max(1, Math.floor(toNumber(productQuantity, 1)));

  materialRows.forEach((row) => {
    const material = row.materialId?.name ? row.materialId : row.material;

    if (!material || getUsageType(material) !== "area") return;

    const materialId = getId(material);
    const lengthM = Math.max(0, toNumber(row.lengthM, 0));
    const widthM = Math.max(0, toNumber(row.widthM, 0));
    const pieceCount = Math.max(0, Math.floor(toNumber(row.pieceCount, 0)));
    const wasteRate = Math.min(100, Math.max(0, toNumber(row.wastePercent, 0))) / 100;
    const dimensionWasteRate = wasteRate / 2;
    const totalCount = pieceCount * quantityMultiplier;
    const cuttingLengthM = lengthM * (1 + dimensionWasteRate);
    const cuttingWidthM = widthM * (1 + dimensionWasteRate);
    const rowActualPartArea = lengthM * widthM * totalCount;
    const rowPartArea = cuttingLengthM * cuttingWidthM * totalCount;
    const rowWasteAllowanceArea = Math.max(0, rowPartArea - rowActualPartArea);
    const sheetLengthM = getSheetLengthM(material);
    const sheetWidthM = getSheetWidthM(material);

    if (!materialId || !cuttingLengthM || !cuttingWidthM || !totalCount || !sheetLengthM || !sheetWidthM) {
      return;
    }

    if (!groups.has(materialId)) {
      groups.set(materialId, {
        materialId,
        materialName: material.name || "Материал",
        sheetLengthM,
        sheetWidthM,
        partArea: 0,
        actualPartArea: 0,
        wasteAllowanceArea: 0,
        parts: [],
      });
    }

    const group = groups.get(materialId);
    group.partArea += rowPartArea;
    group.actualPartArea += rowActualPartArea;
    group.wasteAllowanceArea += rowWasteAllowanceArea;

    for (let index = 0; index < totalCount; index += 1) {
      group.parts.push({
        itemName: row.itemName || material.name || "Эд анги",
        lengthM: cuttingLengthM,
        widthM: cuttingWidthM,
        area: cuttingLengthM * cuttingWidthM,
        actualLengthM: lengthM,
        actualWidthM: widthM,
        actualArea: lengthM * widthM,
        wasteAllowanceArea: cuttingLengthM * cuttingWidthM - lengthM * widthM,
      });
    }
  });

  return [...groups.values()];
};

export const buildCuttingPlans = (materialRows = [], productQuantity = 1) => {
  return buildAreaPartGroups(materialRows, productQuantity).map((group) => {
    const result = packRectangles({
      sheetLengthM: group.sheetLengthM,
      sheetWidthM: group.sheetWidthM,
      parts: group.parts,
    });
    const adjustedResult = applyWasteAllowanceToPackingResult({
      result,
      wasteAllowanceArea: 0,
      sheetLengthM: group.sheetLengthM,
      sheetWidthM: group.sheetWidthM,
    });

    return {
      ...group,
      ...adjustedResult,
      planType: "area",
      partArea: group.partArea,
      actualPartArea: group.actualPartArea,
      wasteAllowanceArea: group.wasteAllowanceArea,
      requiredArea: group.partArea,
    };
  });
};

const getPlanQuantity = (quantities, productId) => {
  if (quantities?.get) return toNumber(quantities.get(productId), 0);

  return toNumber(quantities?.[productId], 0);
};

const createOffcutSheet = (offcut, index) => ({
  index,
  offcutId: offcut.id,
  originalArea: offcut.area,
  sourceProductId: offcut.sourceProductId,
  sourceProductName: offcut.sourceProductName,
  lengthM: offcut.lengthM,
  widthM: offcut.widthM,
  freeRectangles: [
    {
      x: 0,
      y: 0,
      width: offcut.lengthM,
      height: offcut.widthM,
    },
  ],
  placements: [],
});

const getPlacementArea = (sheet) =>
  (sheet.placements || []).reduce((sum, placement) => sum + placement.area, 0);

const createEmptyPackingResult = () => ({
  sheets: [],
  unplaced: [],
  sheetCount: 0,
  sheetArea: 0,
  usedArea: 0,
  reusableArea: 0,
  reusablePercent: 0,
  offcuts: [],
  offcutArea: 0,
  wasteArea: 0,
  wastePercent: 0,
});

export const buildCuttingReuseReport = ({ products = [], quantities = {} } = {}) => {
  let offcutSequence = 1;
  let offcutPool = [];
  const productReports = [];
  const materialTotals = new Map();
  const summary = {
    newSheetCount: 0,
    newSheetArea: 0,
    reusedOffcutCount: 0,
    reusedOffcutArea: 0,
    reusedPartArea: 0,
    createdOffcutCount: 0,
    createdOffcutArea: 0,
    immediateWasteArea: 0,
    remainingOffcutArea: 0,
    totalWasteArea: 0,
    unplacedPartCount: 0,
  };

  const addMaterialTotal = (materialReport) => {
    const existing = materialTotals.get(materialReport.materialId) || {
      materialId: materialReport.materialId,
      materialName: materialReport.materialName,
      newSheetCount: 0,
      newSheetArea: 0,
      reusedOffcutCount: 0,
      reusedOffcutArea: 0,
      reusedPartArea: 0,
      createdOffcutCount: 0,
      createdOffcutArea: 0,
      wasteArea: 0,
      unplacedPartCount: 0,
    };

    [
      "newSheetCount",
      "newSheetArea",
      "reusedOffcutCount",
      "reusedOffcutArea",
      "reusedPartArea",
      "createdOffcutCount",
      "createdOffcutArea",
      "wasteArea",
      "unplacedPartCount",
    ].forEach((key) => {
      existing[key] += toNumber(materialReport[key], 0);
    });

    materialTotals.set(materialReport.materialId, existing);
  };

  products.forEach((product) => {
    const productId = product.id || getId(product);
    const quantity = Math.max(0, Math.floor(getPlanQuantity(quantities, productId)));

    if (!productId || quantity <= 0) return;

    const materialReports = buildAreaPartGroups(product.materials || [], quantity).map(
      (group) => {
        const availableOffcuts = offcutPool.filter(
          (offcut) => offcut.materialId === group.materialId
        );
        const offcutSheets = availableOffcuts.map(createOffcutSheet);
        const offcutPacking = packExistingSheets({
          sheets: offcutSheets,
          parts: group.parts,
        });
        const usedOffcutSheets = offcutPacking.sheets.filter(
          (sheet) => sheet.placements.length > 0
        );
        const usedOffcutIds = new Set(
          usedOffcutSheets.map((sheet) => sheet.offcutId)
        );
        const reusedPartArea = usedOffcutSheets.reduce(
          (sum, sheet) => sum + getPlacementArea(sheet),
          0
        );
        const reusedOffcutArea = usedOffcutSheets.reduce(
          (sum, sheet) => sum + toNumber(sheet.originalArea, 0),
          0
        );
        const offcutWasteArea = Math.max(0, reusedOffcutArea - reusedPartArea);
        offcutPool = offcutPool.filter((offcut) => !usedOffcutIds.has(offcut.id));

        const rawWholeSheetResult = offcutPacking.unplaced.length
          ? packRectangles({
              sheetLengthM: group.sheetLengthM,
              sheetWidthM: group.sheetWidthM,
              parts: offcutPacking.unplaced,
            })
          : createEmptyPackingResult();
        const wholeSheetResult = applyWasteAllowanceToPackingResult({
          result: rawWholeSheetResult,
          wasteAllowanceArea: 0,
          sheetLengthM: group.sheetLengthM,
          sheetWidthM: group.sheetWidthM,
        });
        const createdOffcuts = (wholeSheetResult.offcuts || []).map((offcut) => ({
          id: `offcut-${offcutSequence++}`,
          materialId: group.materialId,
          materialName: group.materialName,
          sourceProductId: productId,
          sourceProductName: product.name || "Бүтээгдэхүүн",
          sheetIndex: offcut.sheetIndex,
          lengthM: offcut.lengthM,
          widthM: offcut.widthM,
          area: offcut.area,
        }));
        const createdOffcutArea = createdOffcuts.reduce(
          (sum, offcut) => sum + offcut.area,
          0
        );
        const wholeSheetWasteArea = toNumber(wholeSheetResult.wasteArea, 0);
        const unplacedPartCount = (wholeSheetResult.unplaced || []).length;
        const materialReport = {
          productId,
          productName: product.name || "Бүтээгдэхүүн",
          materialId: group.materialId,
          materialName: group.materialName,
          resourceId: `material:${group.materialId}`,
          quantity,
          partCount: group.parts.length,
          sheetLengthM: group.sheetLengthM,
          sheetWidthM: group.sheetWidthM,
          requiredArea: group.partArea,
          partArea: group.partArea,
          actualPartArea: group.actualPartArea,
          wasteAllowanceArea: group.wasteAllowanceArea,
          newSheetCount: wholeSheetResult.sheetCount,
          newSheetArea: wholeSheetResult.sheetCount * wholeSheetResult.sheetArea,
          reusedOffcutCount: usedOffcutSheets.length,
          reusedOffcutArea,
          reusedPartArea,
          createdOffcutCount: createdOffcuts.length,
          createdOffcutArea,
          wasteArea: group.wasteAllowanceArea + offcutWasteArea + wholeSheetWasteArea,
          unplacedPartCount,
        };

        offcutPool.push(...createdOffcuts);
        addMaterialTotal(materialReport);

        summary.newSheetCount += materialReport.newSheetCount;
        summary.newSheetArea += materialReport.newSheetArea;
        summary.reusedOffcutCount += materialReport.reusedOffcutCount;
        summary.reusedOffcutArea += materialReport.reusedOffcutArea;
        summary.reusedPartArea += materialReport.reusedPartArea;
        summary.createdOffcutCount += materialReport.createdOffcutCount;
        summary.createdOffcutArea += materialReport.createdOffcutArea;
        summary.immediateWasteArea += materialReport.wasteArea;
        summary.unplacedPartCount += unplacedPartCount;

        return materialReport;
      }
    );

    if (!materialReports.length) return;

    productReports.push({
      productId,
      productName: product.name || "Бүтээгдэхүүн",
      quantity,
      materials: materialReports,
      newSheetCount: materialReports.reduce((sum, row) => sum + row.newSheetCount, 0),
      reusedOffcutCount: materialReports.reduce((sum, row) => sum + row.reusedOffcutCount, 0),
      createdOffcutCount: materialReports.reduce((sum, row) => sum + row.createdOffcutCount, 0),
      wasteArea: materialReports.reduce((sum, row) => sum + row.wasteArea, 0),
    });
  });

  summary.remainingOffcutArea = offcutPool.reduce((sum, offcut) => sum + offcut.area, 0);
  summary.totalWasteArea = summary.immediateWasteArea + summary.remainingOffcutArea;

  return {
    summary,
    products: productReports,
    materials: [...materialTotals.values()],
    remainingOffcuts: offcutPool,
  };
};

export const buildGlobalCuttingReport = ({ products = [], quantities = {} } = {}) => {
  const groups = new Map();
  const productReports = new Map();
  const materialTotals = [];
  const remainingOffcuts = [];
  const summary = {
    newSheetCount: 0,
    newSheetArea: 0,
    reusedOffcutCount: 0,
    reusedOffcutArea: 0,
    reusedPartArea: 0,
    createdOffcutCount: 0,
    createdOffcutArea: 0,
    immediateWasteArea: 0,
    remainingOffcutArea: 0,
    totalWasteArea: 0,
    unplacedPartCount: 0,
  };

  const getProductReport = (product, quantity) => {
    const productId = product.id || getId(product);

    if (!productReports.has(productId)) {
      productReports.set(productId, {
        productId,
        productName: product.name || "Бүтээгдэхүүн",
        quantity,
        materials: [],
        newSheetCount: 0,
        reusedOffcutCount: 0,
        createdOffcutCount: 0,
        wasteArea: 0,
      });
    }

    return productReports.get(productId);
  };

  products.forEach((product) => {
    const productId = product.id || getId(product);
    const quantity = Math.max(0, Math.floor(getPlanQuantity(quantities, productId)));

    if (!productId || quantity <= 0) return;

    buildAreaPartGroups(product.materials || [], quantity).forEach((group) => {
      const key = group.materialId;
      const existing = groups.get(key) || {
        ...group,
        partArea: 0,
        actualPartArea: 0,
        wasteAllowanceArea: 0,
        parts: [],
        productRows: [],
      };

      existing.partArea += group.partArea;
      existing.actualPartArea += group.actualPartArea;
      existing.wasteAllowanceArea += group.wasteAllowanceArea;
      existing.parts.push(
        ...group.parts.map((part) => ({
          ...part,
          productId,
          productName: product.name || "Бүтээгдэхүүн",
        }))
      );

      const productReport = getProductReport(product, quantity);
      const productMaterialReport = {
        productId,
        productName: product.name || "Бүтээгдэхүүн",
        materialId: group.materialId,
        materialName: group.materialName,
        resourceId: `material:${group.materialId}`,
        quantity,
        partCount: group.parts.length,
        sheetLengthM: group.sheetLengthM,
        sheetWidthM: group.sheetWidthM,
        requiredArea: group.partArea,
        partArea: group.partArea,
        actualPartArea: group.actualPartArea,
        wasteAllowanceArea: group.wasteAllowanceArea,
        newSheetCount: 0,
        newSheetArea: 0,
        reusedOffcutCount: 0,
        reusedOffcutArea: 0,
        reusedPartArea: 0,
        createdOffcutCount: 0,
        createdOffcutArea: 0,
        wasteArea: 0,
        unplacedPartCount: 0,
      };

      productReport.materials.push(productMaterialReport);
      existing.productRows.push(productMaterialReport);
      groups.set(key, existing);
    });
  });

  groups.forEach((group) => {
    const rawResult = packRectangles({
      sheetLengthM: group.sheetLengthM,
      sheetWidthM: group.sheetWidthM,
      parts: group.parts,
    });
    const result = applyWasteAllowanceToPackingResult({
      result: rawResult,
      wasteAllowanceArea: 0,
      sheetLengthM: group.sheetLengthM,
      sheetWidthM: group.sheetWidthM,
    });
    const newSheetArea = result.sheetCount * result.sheetArea;
    const packingWasteArea = Math.max(0, newSheetArea - group.partArea);
    const wasteArea = group.wasteAllowanceArea + packingWasteArea;
    const unplacedPartCount = (result.unplaced || []).length;
    const materialReport = {
      materialId: group.materialId,
      materialName: group.materialName,
      resourceId: `material:${group.materialId}`,
      partCount: group.parts.length,
      sheetLengthM: group.sheetLengthM,
      sheetWidthM: group.sheetWidthM,
      sheets: (result.sheets || []).map((sheet) => ({
        index: sheet.index,
        lengthM: sheet.lengthM,
        widthM: sheet.widthM,
        placements: (sheet.placements || []).map((placement, placementIndex) => ({
          index: placementIndex + 1,
          productId: placement.productId,
          productName: placement.productName,
          itemName: placement.itemName,
          x: placement.x,
          y: placement.y,
          lengthM: placement.placedLengthM ?? placement.lengthM,
          widthM: placement.placedWidthM ?? placement.widthM,
          actualLengthM: placement.actualLengthM ?? placement.lengthM,
          actualWidthM: placement.actualWidthM ?? placement.widthM,
          area: placement.area,
          actualArea: placement.actualArea,
          rotated: placement.rotated,
        })),
        offcuts: [],
      })),
      requiredArea: group.partArea,
      partArea: group.partArea,
      actualPartArea: group.actualPartArea,
      wasteAllowanceArea: group.wasteAllowanceArea,
      newSheetCount: result.sheetCount,
      newSheetArea,
      reusedOffcutCount: 0,
      reusedOffcutArea: 0,
      reusedPartArea: 0,
      createdOffcutCount: 0,
      createdOffcutArea: 0,
      wasteArea,
      unplacedPartCount,
    };
    const totalRequiredArea = Math.max(EPSILON, group.partArea);

    group.productRows.forEach((row) => {
      const ratio = row.requiredArea / totalRequiredArea;

      row.newSheetCount = materialReport.newSheetCount * ratio;
      row.newSheetArea = materialReport.newSheetArea * ratio;
      row.createdOffcutCount = materialReport.createdOffcutCount * ratio;
      row.createdOffcutArea = materialReport.createdOffcutArea * ratio;
      row.wasteArea = materialReport.wasteArea * ratio;
      row.unplacedPartCount = materialReport.unplacedPartCount;
    });

    materialTotals.push(materialReport);
    summary.newSheetCount += materialReport.newSheetCount;
    summary.newSheetArea += materialReport.newSheetArea;
    summary.createdOffcutCount += materialReport.createdOffcutCount;
    summary.createdOffcutArea += materialReport.createdOffcutArea;
    summary.immediateWasteArea += materialReport.wasteArea;
    summary.unplacedPartCount += materialReport.unplacedPartCount;
  });

  productReports.forEach((productReport) => {
    productReport.newSheetCount = productReport.materials.reduce(
      (sum, row) => sum + row.newSheetCount,
      0
    );
    productReport.createdOffcutCount = productReport.materials.reduce(
      (sum, row) => sum + row.createdOffcutCount,
      0
    );
    productReport.wasteArea = productReport.materials.reduce(
      (sum, row) => sum + row.wasteArea,
      0
    );
  });

  summary.remainingOffcutArea = 0;
  summary.totalWasteArea = summary.immediateWasteArea;

  return {
    mode: "global",
    summary,
    products: [...productReports.values()].filter((product) => product.materials.length > 0),
    materials: materialTotals,
    remainingOffcuts,
  };
};

export const buildLinearCuttingPlans = (materialRows = [], productQuantity = 1) => {
  const groups = new Map();
  const quantityMultiplier = Math.max(1, Math.floor(toNumber(productQuantity, 1)));

  materialRows.forEach((row) => {
    const material = row.materialId?.name ? row.materialId : row.material;
    const usageType = getUsageType(material);

    if (!material || (usageType !== "length" && usageType !== "solid")) return;

    const materialId = getId(material);
    const lengthM = Math.max(0, toNumber(row.lengthM, 0));
    const widthM = Math.max(0, toNumber(row.widthM, 0));
    const thicknessM = Math.max(0, toNumber(row.thicknessM, 0));
    const pieceCount = Math.max(0, Math.floor(toNumber(row.pieceCount, 0)));
    const wasteRate = Math.min(100, Math.max(0, toNumber(row.wastePercent, 0))) / 100;
    const totalCount = Math.ceil(pieceCount * quantityMultiplier * (1 + wasteRate));
    const stockLengthM =
      usageType === "solid"
        ? getSolidStockLengthM(material)
        : getLinearStockLengthM(material);
    const stockWidthM = getSolidStockWidthM(material);
    const stockThicknessM = getSolidStockThicknessM(material);

    if (!materialId || !lengthM || !totalCount || !stockLengthM) return;

    const key = `${materialId}:${usageType}`;

    if (!groups.has(key)) {
      groups.set(key, {
        materialId,
        materialName: material.name || "Материал",
        planType: usageType,
        stockLengthM,
        stockWidthM,
        stockThicknessM,
        parts: [],
      });
    }

    const group = groups.get(key);
    const fitsCrossSection =
      usageType !== "solid" ||
      ((!stockWidthM || !widthM || widthM <= stockWidthM + EPSILON) &&
        (!stockThicknessM ||
          !thicknessM ||
          thicknessM <= stockThicknessM + EPSILON));

    for (let index = 0; index < totalCount; index += 1) {
      group.parts.push({
        itemName: row.itemName || material.name || "Эд анги",
        lengthM,
        widthM,
        thicknessM,
        fitsStock: fitsCrossSection,
      });
    }
  });

  return [...groups.values()].map((group) => {
    const result = packLinearSegments({
      stockLengthM: group.stockLengthM,
      parts: group.parts,
    });

    return {
      ...group,
      ...result,
      requiredLength: group.parts.reduce((sum, part) => sum + part.lengthM, 0),
    };
  });
};

export const buildPreparationPlans = (materialRows = [], productQuantity = 1) => [
  ...buildCuttingPlans(materialRows, productQuantity),
  ...buildLinearCuttingPlans(materialRows, productQuantity),
];
