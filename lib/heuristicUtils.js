import {
  getProductIncrementalResourceUsages,
  getProductResourceUsages,
} from "./optimizerCore.js";

const EPSILON = 0.000001;

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

export const createRemainingCapacity = (resources = []) =>
  new Map(resources.map((resource) => [resource.id, toNumber(resource.capacity, 0)]));

export const canApplyUsages = (usages = [], remaining = new Map()) =>
  usages.every((usage) => {
    const available = toNumber(remaining.get(usage.resourceId), 0);

    return available + EPSILON >= toNumber(usage.amount, 0);
  });

export const applyUsages = (usages = [], remaining = new Map()) => {
  usages.forEach((usage) => {
    remaining.set(
      usage.resourceId,
      toNumber(remaining.get(usage.resourceId), 0) - toNumber(usage.amount, 0)
    );
  });
};

export const getMaxFeasibleQuantity = (product, remaining) => {
  let low = 0;
  let high = Math.max(0, Math.floor(toNumber(product?.demand, 0)));

  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const usages = getProductResourceUsages(product, mid);

    if (canApplyUsages(usages, remaining)) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }

  return low;
};

export const applyProductQuantity = (product, remaining, quantity) => {
  applyUsages(getProductResourceUsages(product, quantity), remaining);
};

export const getFeasibleIncrementUsages = (
  product,
  remaining,
  currentQuantity,
  increment = 1
) => {
  const current = Math.max(0, Math.floor(toNumber(currentQuantity, 0)));
  const next = Math.min(
    Math.max(0, Math.floor(toNumber(product?.demand, 0))),
    current + Math.max(1, Math.floor(toNumber(increment, 1)))
  );

  if (next <= current) return null;

  const usages = getProductIncrementalResourceUsages(product, current, next);

  return canApplyUsages(usages, remaining) ? usages : null;
};
