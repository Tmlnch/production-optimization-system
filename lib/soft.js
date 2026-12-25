import {
  buildFeasibleOptimizationResult,
  createOptimizationModel,
  emptyOptimizationResult,
} from "./optimizerCore.js";
import {
  applyUsages,
  createRemainingCapacity,
  getFeasibleIncrementUsages,
} from "./heuristicUtils.js";

export const softOptimize = (data) => {
  const model = data?.products && data?.resources ? data : createOptimizationModel(data || {});

  if (!model.products.length) {
    return emptyOptimizationResult("soft");
  }

  const remaining = createRemainingCapacity(model.resources);
  const quantities = Object.fromEntries(model.products.map((product) => [product.id, 0]));

  // Бүх бүтээгдэхүүнээр ээлжилж 1, 1-ээр нэмсээр нөөц дуусах хүртэл явна.
  let progress = true;

  while (progress) {
    progress = false;

    model.products.forEach((product) => {
      const current = quantities[product.id] ?? 0;

      if (current >= product.demand) return;
      const usages = getFeasibleIncrementUsages(product, remaining, current, 1);

      if (!usages) return;

      quantities[product.id] = current + 1;
      applyUsages(usages, remaining);
      progress = true;
    });
  }

  return buildFeasibleOptimizationResult({
    model,
    quantities,
    algorithm: "soft",
  });
};
