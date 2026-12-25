const demoProblem = {
  name: "Mini MILP Demo",
  resources: [
    { id: "machine", name: "Төхөөрөмж", capacity: 480 },
    { id: "labor", name: "Ажиллах хүч", capacity: 420 },
    { id: "material", name: "Материал", capacity: 260 },
  ],
  products: [
    {
      id: "cake",
      name: "Бялуу",
      demand: 40,
      unitProfit: 18000,
      usages: { machine: 10, labor: 8, material: 4 },
    },
    {
      id: "bread",
      name: "Талх",
      demand: 55,
      unitProfit: 12000,
      usages: { machine: 6, labor: 5, material: 3 },
    },
    {
      id: "cookie",
      name: "Жигнэмэг",
      demand: 70,
      unitProfit: 9000,
      usages: { machine: 4, labor: 3, material: 2 },
    },
  ],
};

const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString("en-US");
const formatMoney = (value) => `${formatNumber(value)} ₮`;

const cloneCapacities = (capacities) =>
  Object.fromEntries(Object.entries(capacities).map(([key, value]) => [key, Number(value)]));

const buildCapacityMap = (resources) =>
  Object.fromEntries(resources.map((resource) => [resource.id, Number(resource.capacity) || 0]));

const getMaxFeasibleQuantity = (product, capacities) => {
  let maxQuantity = Number(product.demand) || 0;

  Object.entries(product.usages).forEach(([resourceId, amount]) => {
    if (amount <= 0) return;

    const remaining = capacities[resourceId] ?? 0;
    maxQuantity = Math.min(maxQuantity, Math.floor(remaining / amount));
  });

  return Math.max(0, maxQuantity);
};

const consumeCapacities = (product, quantity, capacities) => {
  const next = cloneCapacities(capacities);

  Object.entries(product.usages).forEach(([resourceId, amount]) => {
    next[resourceId] = (next[resourceId] ?? 0) - amount * quantity;
  });

  return next;
};

const calculateOptimisticBound = (products, startIndex, capacities, currentProfit) => {
  let bound = currentProfit;

  for (let index = startIndex; index < products.length; index += 1) {
    const product = products[index];
    let fractionalMax = Number(product.demand) || 0;

    Object.entries(product.usages).forEach(([resourceId, amount]) => {
      if (amount <= 0) return;

      const remaining = capacities[resourceId] ?? 0;
      fractionalMax = Math.min(fractionalMax, remaining / amount);
    });

    bound += Math.max(0, fractionalMax) * product.unitProfit;
  }

  return bound;
};

const buildUsageSummary = (resources, products, quantities) =>
  resources.map((resource) => {
    const used = products.reduce((sum, product) => {
      const quantity = quantities[product.id] ?? 0;
      const amount = product.usages[resource.id] ?? 0;
      return sum + amount * quantity;
    }, 0);

    const left = resource.capacity - used;
    const percent = resource.capacity > 0 ? (used / resource.capacity) * 100 : 0;

    return {
      ...resource,
      used,
      left,
      percent,
    };
  });

const greedySolve = (problem) => {
  const products = [...problem.products].sort((a, b) => b.unitProfit - a.unitProfit);
  const capacities = buildCapacityMap(problem.resources);
  const quantities = {};
  let profit = 0;

  products.forEach((product) => {
    const quantity = getMaxFeasibleQuantity(product, capacities);
    quantities[product.id] = quantity;
    profit += quantity * product.unitProfit;

    Object.entries(product.usages).forEach(([resourceId, amount]) => {
      capacities[resourceId] -= amount * quantity;
    });
  });

  return {
    quantities,
    profit,
    usage: buildUsageSummary(problem.resources, problem.products, quantities),
  };
};

const branchAndBoundSolve = (problem) => {
  const products = [...problem.products].sort((a, b) => b.unitProfit - a.unitProfit);
  const capacities = buildCapacityMap(problem.resources);

  const state = {
    bestProfit: -Infinity,
    bestQuantities: {},
    visitedNodes: 0,
    prunedNodes: 0,
  };

  const search = (index, remainingCapacities, currentProfit, currentQuantities) => {
    state.visitedNodes += 1;

    const optimisticBound = calculateOptimisticBound(
      products,
      index,
      remainingCapacities,
      currentProfit
    );

    if (optimisticBound <= state.bestProfit) {
      state.prunedNodes += 1;
      return;
    }

    if (index >= products.length) {
      if (currentProfit > state.bestProfit) {
        state.bestProfit = currentProfit;
        state.bestQuantities = { ...currentQuantities };
      }
      return;
    }

    const product = products[index];
    const maxQuantity = getMaxFeasibleQuantity(product, remainingCapacities);

    for (let quantity = maxQuantity; quantity >= 0; quantity -= 1) {
      currentQuantities[product.id] = quantity;

      const nextProfit = currentProfit + quantity * product.unitProfit;
      const nextCapacities = consumeCapacities(product, quantity, remainingCapacities);

      search(index + 1, nextCapacities, nextProfit, currentQuantities);
    }

    delete currentQuantities[product.id];
  };

  search(0, capacities, 0, {});

  return {
    quantities: state.bestQuantities,
    profit: state.bestProfit,
    visitedNodes: state.visitedNodes,
    prunedNodes: state.prunedNodes,
    usage: buildUsageSummary(problem.resources, problem.products, state.bestQuantities),
  };
};

const printProblem = (problem) => {
  console.log(`\n${problem.name}`);
  console.log("=".repeat(problem.name.length));
  console.log("\nResources");
  problem.resources.forEach((resource) => {
    console.log(`- ${resource.name}: capacity ${formatNumber(resource.capacity)}`);
  });

  console.log("\nProducts");
  problem.products.forEach((product) => {
    const usages = Object.entries(product.usages)
      .map(([resourceId, amount]) => `${resourceId}=${amount}`)
      .join(", ");
    console.log(
      `- ${product.name}: demand ${formatNumber(product.demand)}, unitProfit ${formatMoney(
        product.unitProfit
      )}, usages [${usages}]`
    );
  });
};

const printResult = (title, problem, result) => {
  console.log(`\n${title}`);
  console.log("-".repeat(title.length));

  problem.products.forEach((product) => {
    console.log(
      `- ${product.name}: ${formatNumber(result.quantities[product.id] ?? 0)} ширхэг`
    );
  });

  console.log(`Нийт ашиг: ${formatMoney(result.profit)}`);

  if (result.visitedNodes !== undefined) {
    console.log(`Search nodes: ${formatNumber(result.visitedNodes)}`);
    console.log(`Pruned nodes: ${formatNumber(result.prunedNodes)}`);
  }

  console.log("Нөөц ашиглалт:");
  result.usage.forEach((resource) => {
    console.log(
      `- ${resource.name}: ${formatNumber(resource.used)} / ${formatNumber(
        resource.capacity
      )} (${Math.round(resource.percent)}%), үлдэгдэл ${formatNumber(resource.left)}`
    );
  });
};

const main = () => {
  printProblem(demoProblem);

  const greedy = greedySolve(demoProblem);
  const milpDemo = branchAndBoundSolve(demoProblem);

  printResult("Greedy Demo", demoProblem, greedy);
  printResult("Mini MILP Demo (Branch and Bound)", demoProblem, milpDemo);

  console.log("\nТайлбар");
  console.log("-------");
  console.log("- Энэ file нь educational demo болохоос production solver биш.");
  console.log("- LP simplex, cut generation, numeric stability зэрэг жинхэнэ solver-ийн бүх боломжийг агуулахгүй.");
  console.log("- Гэхдээ integer production planning яаж search хийж шийдэл олдогийг ойлгоход тохиромжтой.");
};

main();
