import {
  buildFeasibleOptimizationResult,
  createOptimizationModel,
  emptyOptimizationResult,
} from "./optimizerCore.js";
import {
  applyProductQuantity,
  createRemainingCapacity,
  getMaxFeasibleQuantity,
} from "./heuristicUtils.js";

const getResourceBurden = (product, resourceMap) =>
  product.usages.reduce((sum, usage) => {
    const capacity = Number(resourceMap.get(usage.resourceId)?.capacity) || 0;

    if (capacity <= 0) return sum;

    return sum + usage.amount / capacity;
  }, 0);

export const fastestOptimize = (data) => {
  const model = data?.products && data?.resources ? data : createOptimizationModel(data || {});

  if (!model.products.length) {
    return emptyOptimizationResult("fastest");
  }

  const resourceMap = new Map(
    model.resources.map((resource) => [resource.id, resource])
  );
  const remaining = createRemainingCapacity(model.resources);
  const quantities = {};

  // Capacity-аас хамгийн бага хувь иддэг бүтээгдэхүүнээс эхэлж дүүргэнэ.
  const sorted = [...model.products].sort((left, right) => {
    const leftBurden = getResourceBurden(left, resourceMap);
    const rightBurden = getResourceBurden(right, resourceMap);

    if (leftBurden === rightBurden) {
      return right.unitProfit - left.unitProfit;
    }

    return leftBurden - rightBurden;
  });

  sorted.forEach((product) => {
    const quantity = getMaxFeasibleQuantity(product, remaining);
    quantities[product.id] = quantity;

    if (quantity <= 0) return;

    applyProductQuantity(product, remaining, quantity);
  });

  return buildFeasibleOptimizationResult({
    model,
    quantities,
    algorithm: "fastest",
  });
};
