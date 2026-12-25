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

const getProductionMinutes = (product) =>
  product.usages.reduce((sum, usage) => {
    const isTimeBased =
      usage.resourceId.startsWith("machine:") || usage.resourceId.startsWith("labor:");

    return isTimeBased ? sum + usage.amount : sum;
  }, 0);

export const quickestOptimize = (data) => {
  const model = data?.products && data?.resources ? data : createOptimizationModel(data || {});

  if (!model.products.length) {
    return emptyOptimizationResult("quickest");
  }

  const remaining = createRemainingCapacity(model.resources);
  const quantities = {};

  // Хамгийн бага үйлдвэрлэлийн хугацаатай бүтээгдэхүүнээс эхэлж дүүргэнэ.
  const sorted = [...model.products].sort((left, right) => {
    const leftMinutes = getProductionMinutes(left);
    const rightMinutes = getProductionMinutes(right);

    if (leftMinutes === rightMinutes) {
      return right.unitProfit - left.unitProfit;
    }

    return leftMinutes - rightMinutes;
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
    algorithm: "quickest",
  });
};
