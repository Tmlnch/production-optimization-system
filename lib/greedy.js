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

export const greedyOptimize = (data) => {
  // Raw өгөгдөл ирсэн үед optimization-д ашиглах нэгдсэн model болгон хөрвүүлнэ.
  const model = data?.products && data?.resources ? data : createOptimizationModel(data || {});

  if (!model.products.length) {
    return emptyOptimizationResult("greedy");
  }

  // Resource бүрийн үлдсэн capacity-г алхам бүрт шинэчилж хөтөлнө.
  const remaining = createRemainingCapacity(model.resources);
  const quantities = {};

  // Greedy арга нь нэгж ашиг хамгийн өндөр бүтээгдэхүүнээс эхэлж дүүргэдэг.
  const sorted = [...model.products].sort((a, b) => b.unitProfit - a.unitProfit);

  sorted.forEach((product) => {
    const quantity = getMaxFeasibleQuantity(product, remaining);
    quantities[product.id] = quantity;

    if (quantity <= 0) return;

    // Сонгосон тоо хэмжээгээр бодит setup, process, cutting stock хэрэглээг хорогдуулна.
    applyProductQuantity(product, remaining, quantity);
  });

  return buildFeasibleOptimizationResult({
    model,
    quantities,
    algorithm: "greedy",
  });
};

export const simulateWhatIf = ({ baseData, resource, type, percent = 10 }) => {
  // Анхны өгөгдлийг эвдэхгүйгээр resource нэмэгдсэн хувилбар дээр туршина.
  const clone = JSON.parse(JSON.stringify(baseData));

  if (type === "machine") {
    clone.machines = clone.machines.map((machine) =>
      machine._id?.toString?.() === resource._id?.toString?.()
        ? { ...machine, availableTime: machine.availableTime * (1 + percent / 100) }
        : machine
    );
  }

  if (type === "labor") {
    clone.labors = clone.labors.map((labor) =>
      labor._id?.toString?.() === resource._id?.toString?.()
        ? { ...labor, availableTime: labor.availableTime * (1 + percent / 100) }
        : labor
    );
  }

  if (type === "material") {
    clone.materials = clone.materials.map((material) =>
      material._id?.toString?.() === resource._id?.toString?.()
        ? { ...material, stock: material.stock * (1 + percent / 100) }
        : material
    );
  }

  // Capacity/stock өссөн нөхцөлд greedy дахин ажиллуулаад нөлөөг буцаана.
  return greedyOptimize(clone);
};
