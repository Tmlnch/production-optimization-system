import GLPK from "glpk.js/node";

import {
  buildFeasibleOptimizationResult,
  createOptimizationModel,
  emptyOptimizationResult,
} from "./optimizerCore.js";

let glpkInstancePromise;

const getGlpk = () => {
  // GLPK solver-ийг нэг удаа initialize хийгээд дараагийн дуудлагад reuse хийнэ.
  glpkInstancePromise ||= GLPK();
  return glpkInstancePromise;
};

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const safeName = (value) => value.replace(/[^a-zA-Z0-9_]/g, "_");
const getResourceCost = (resource, amount) => {
  const costRate = toNumber(resource?.costRate, 0);
  const usageAmount = toNumber(amount, 0);

  if (resource?.type === "machine" || resource?.type === "labor") {
    return (costRate / 60) * usageAmount;
  }

  return costRate * usageAmount;
};

const getProductResourceAmount = (product, resourceId) =>
  product.usages
    .filter((usage) => usage.resourceId === resourceId)
    .reduce((sum, usage) => {
      if (usage.source === "cuttingStock") return sum;

      return sum + toNumber(usage.amount, 0);
    }, 0);

const getProductUnitProfitWithoutSetup = (product, resourceMap) => {
  const usageCost = product.usages.reduce((sum, usage) => {
    if (usage.source === "cuttingStock") return sum;

    const resource = resourceMap.get(usage.resourceId);
    const amount = toNumber(usage.amount, 0);

    return sum + getResourceCost(resource, amount);
  }, 0);

  return toNumber(product.price, 0) - usageCost;
};

const getStepResourceIds = (step = {}) =>
  [
    step.machineId ? `machine:${step.machineId}` : "",
    step.laborId ? `labor:${step.laborId}` : "",
  ].filter(Boolean);

const getStepSetupDuration = (step) => toNumber(step.setupTime, 0);

const getStepSetupCost = (step, resourceMap) =>
  getStepResourceIds(step).reduce((sum, resourceId) => {
    const resource = resourceMap.get(resourceId);
    return sum + getResourceCost(resource, getStepSetupDuration(step));
  }, 0);

export const milpOptimize = async (data) => {
  // Raw өгөгдөл ирсэн бол MILP solver-д өгөх model болгон бэлдэнэ.
  const model = data?.products && data?.resources ? data : createOptimizationModel(data || {});

  if (!model.products.length) {
    return emptyOptimizationResult("milp");
  }

  const glpk = await getGlpk();
  const resourceMap = new Map(
    model.resources.map((resource) => [resource.id, resource])
  );
  const cuttingSheetVars = model.products.flatMap((product) =>
    product.usages
      .filter(
        (usage) =>
          usage.source === "cuttingStock" &&
          usage.sheetArea > 0 &&
          usage.sheetCount > 0 &&
          usage.demandQuantity > 0
      )
      .map((usage, index) => ({
        name: safeName(`sheet_${product.variable}_${index}`),
        product,
        usage,
      }))
  );
  const setupVars = model.products.flatMap((product) =>
    (product.steps || [])
      .filter((step) => getStepSetupDuration(step) > 0 && getStepResourceIds(step).length > 0)
      .map((step, index) => ({
        name: safeName(`setup_${product.variable}_${index}_${step.order || index + 1}`),
        product,
        step,
      }))
  );

  // Objective function:
  // max Σ(unitProfit_i * x_i) - зүсэх хавтангийн өртөг - process setup-ийн өртөг
  const objectiveVars = [
    ...model.products.map((product) => ({
      name: product.variable,
      coef: getProductUnitProfitWithoutSetup(product, resourceMap),
    })),
    ...cuttingSheetVars.map((item) => ({
      name: item.name,
      coef: -getResourceCost(resourceMap.get(item.usage.resourceId), item.usage.sheetArea),
    })),
    ...setupVars.map((item) => ({
      name: item.name,
      coef: -getStepSetupCost(item.step, resourceMap),
    })),
  ];

  // Resource constraint бүрийг тусдаа тэгшитгэл болгон үүсгэнэ.
  // Жишээ: Σ(durationPerPiece_i * x_i) + Σ(setupTime_i * y_i) <= capacity
  const subjectTo = model.resources.map((resource) => ({
    name: safeName(resource.id),
    vars: [
      ...model.products.map((product) => ({
        name: product.variable,
        coef: getProductResourceAmount(product, resource.id),
      })),
      ...cuttingSheetVars
        .filter((item) => item.usage.resourceId === resource.id)
        .map((item) => ({
          name: item.name,
          coef: item.usage.sheetArea,
        })),
      ...setupVars
        .filter((item) => getStepResourceIds(item.step).includes(resource.id))
        .map((item) => ({
          name: item.name,
          coef: getStepSetupDuration(item.step),
        })),
    ].filter((item) => item.coef !== 0),
    // Энэ resource-ийн ашиглалт capacity-гаас хэтэрч болохгүй.
    bnds: { type: glpk.GLP_UP, ub: resource.capacity, lb: 0 },
  }));
  const cuttingUnitConstraints = cuttingSheetVars.map((item) => ({
    name: `unit_${item.name}`,
    vars: [
      { name: item.product.variable, coef: 1 },
      { name: item.name, coef: -Math.max(1, item.usage.unitsPerSheet || 1) },
    ],
    bnds: { type: glpk.GLP_UP, ub: 0, lb: 0 },
  }));
  const setupActivationConstraints = setupVars.map((item) => ({
    name: `unit_${item.name}`,
    vars: [
      { name: item.product.variable, coef: 1 },
      { name: item.name, coef: -Math.max(1, item.product.demand) },
    ],
    bnds: { type: glpk.GLP_UP, ub: 0, lb: 0 },
  }));

  const lp = {
    name: "production_plan",
    objective: {
      direction: glpk.GLP_MAX,
      name: "profit",
      vars: objectiveVars,
    },
    subjectTo: [...subjectTo, ...cuttingUnitConstraints, ...setupActivationConstraints],
    // Product бүр 0-ээс багагүй, demand-аас ихгүй байна.
    bounds: [
      ...model.products.map((product) => ({
        name: product.variable,
        type: glpk.GLP_DB,
        lb: 0,
        ub: product.demand,
      })),
      ...cuttingSheetVars.map((item) => ({
        name: item.name,
        type: glpk.GLP_DB,
        lb: 0,
        ub: item.usage.sheetCount,
      })),
      ...setupVars.map((item) => ({
        name: item.name,
        type: glpk.GLP_DB,
        lb: 0,
        ub: 1,
      })),
    ],
    // x_i нь бүхэл тоо байх ёстой тул integer decision variable гэж зааж өгнө.
    generals: [
      ...model.products.map((product) => product.variable),
      ...cuttingSheetVars.map((item) => item.name),
      ...setupVars.map((item) => item.name),
    ],
  };

  // GLPK solver-оор хамгийн өндөр ашигтай production mix-ийг олно.
  const solution = glpk.solve(lp, {
    msglev: glpk.GLP_MSG_OFF,
    presol: true,
  });

  const optimalStatuses = new Set([glpk.GLP_OPT, glpk.GLP_FEAS]);
  const status = solution?.result?.status;

  if (!optimalStatuses.has(status)) {
    return emptyOptimizationResult("milp", "MILP шийдэл олдсонгүй");
  }

  const quantities = {};

  model.products.forEach((product) => {
    // Solver-оос product тус бүрийн оновчтой үйлдвэрлэх хэмжээг уншина.
    quantities[product.id] = solution.result.vars?.[product.variable] || 0;
  });

  return buildFeasibleOptimizationResult({
    model,
    quantities,
    algorithm: "milp",
    status: status === glpk.GLP_OPT ? "optimal" : "feasible",
  });
};
