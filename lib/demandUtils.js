export const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

export const getId = (value) =>
  value?._id?.toString?.() || value?.toString?.() || "";

const getLegacyRows = (demand = {}) => {
  if (!getId(demand.calendarId)) return [];

  return [
    {
      _id: demand._id,
      calendarId: demand.calendarId,
      quantity: toNumber(demand.quantity, 0),
    },
  ];
};

export const normalizeDemandRows = (demand = {}) => {
  const rows = Array.isArray(demand?.demandByCalendar)
    ? demand.demandByCalendar
    : getLegacyRows(demand);

  return rows
    .map((row) => ({
      _id: row?._id,
      calendarId: row?.calendarId || null,
      quantity: toNumber(row?.quantity, 0),
    }))
    .filter((row) => getId(row.calendarId) && row.quantity > 0);
};

export const groupDemandDocuments = (demandDocs = []) => {
  const groups = demandDocs.reduce((map, demandDoc) => {
    const productKey = getId(demandDoc?.productId);
    if (!productKey) return map;

    const existing = map.get(productKey) || {
      _id: getId(demandDoc),
      userId: demandDoc.userId,
      productId: demandDoc.productId,
      rows: new Map(),
    };

    normalizeDemandRows(demandDoc).forEach((row) => {
      const calendarKey = getId(row.calendarId);
      if (!calendarKey) return;

      const current = existing.rows.get(calendarKey);

      if (current) {
        current.quantity += row.quantity;

        if (!current._id && row._id) {
          current._id = row._id;
        }

        if (!current.calendarId?.name && row.calendarId?.name) {
          current.calendarId = row.calendarId;
        }

        return;
      }

      existing.rows.set(calendarKey, {
        _id: row._id,
        calendarId: row.calendarId,
        quantity: row.quantity,
      });
    });

    map.set(productKey, existing);
    return map;
  }, new Map());

  return [...groups.values()]
    .map((group) => {
      const demandByCalendar = [...group.rows.values()].sort((left, right) => {
        const leftStart = left?.calendarId?.startDate || "";
        const rightStart = right?.calendarId?.startDate || "";
        const dateOrder = leftStart.localeCompare(rightStart);

        if (dateOrder !== 0) return dateOrder;

        return (left?.calendarId?.name || "").localeCompare(
          right?.calendarId?.name || "",
          "mn"
        );
      });

      const totalQuantity = demandByCalendar.reduce(
        (sum, row) => sum + toNumber(row.quantity, 0),
        0
      );

      return {
        _id: group._id,
        userId: group.userId,
        productId: group.productId,
        demandByCalendar,
        totalQuantity,
        averageQuantity:
          demandByCalendar.length > 0 ? totalQuantity / demandByCalendar.length : 0,
      };
    })
    .sort((left, right) =>
      (left?.productId?.name || "").localeCompare(right?.productId?.name || "", "mn")
    );
};

export const flattenDemandDocuments = (demandDocs = [], calendarId = "") =>
  groupDemandDocuments(demandDocs).flatMap((group) =>
    (group.demandByCalendar || [])
      .filter((row) => !calendarId || getId(row.calendarId) === calendarId)
      .map((row) => ({
        _id: row._id,
        demandId: group._id,
        userId: group.userId,
        productId: group.productId,
        calendarId: row.calendarId,
        quantity: row.quantity,
      }))
  );

export const getDemandRowCount = (demandDocs = []) =>
  flattenDemandDocuments(demandDocs).length;
