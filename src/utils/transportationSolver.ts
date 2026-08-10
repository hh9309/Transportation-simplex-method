/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Transportation Problem Solver (表上作业法求解器)
 * Supports Northwest Corner and Vogel's Approximation Method for initial solution
 * Supports Closed Path (闭回路法 / 位势法) for optimal solution verification
 * Handles balanced and unbalanced cases by adding dummy source/destination
 */

export interface SolverCell {
  row: number;
  col: number;
  cost: number;
  allocated: number;
  isBasic: boolean;
  isDummy: boolean;
}

export interface InitialAllocationStep {
  type: '西北角' | '伏格尔' | '最小元素';
  description: string;
  grid: number[][]; // current allocations
  remainingSupply: number[];
  remainingDemand: number[];
  activeRows: boolean[];
  activeCols: boolean[];
}

export interface IterationDetail {
  iterationIndex: number;
  allocation: number[][];
  u: (number | null)[]; // row multipliers
  v: (number | null)[]; // col multipliers
  opportunityCosts: number[][]; // sigma_ij values
  isOptimal: boolean;
  enteringCell: { row: number; col: number } | null;
  loop: { row: number; col: number }[] | null;
  theta: number | null;
  leavingCell: { row: number; col: number } | null;
  message: string;
}

export interface SolverResult {
  originalSupply: number[];
  originalDemand: number[];
  originalCosts: number[][];
  
  supplyNames: string[];
  demandNames: string[];
  
  balancedSupply: number[];
  balancedDemand: number[];
  balancedCosts: number[][];
  balancedSupplyNames: string[];
  balancedDemandNames: string[];
  
  dummySourceAdded: boolean;
  dummyDestinationAdded: boolean;
  
  initialMethod: 'northwest' | 'vogel' | 'min_element';
  initialAllocation: number[][];
  initialSteps: InitialAllocationStep[];
  
  iterations: IterationDetail[];
  optimalAllocation: number[][];
  optimalCost: number;
  initialCost: number;
}

// Helper to calculate total cost
export function calculateTotalCost(allocation: number[][], costs: number[][]): number {
  let total = 0;
  for (let r = 0; r < allocation.length; r++) {
    for (let c = 0; c < allocation[r].length; c++) {
      if (allocation[r][c] > 0) {
        total += allocation[r][c] * costs[r][c];
      }
    }
  }
  return total;
}

export function solveTransportationProblem(
  supply: number[],
  demand: number[],
  costs: number[][],
  supplyNames: string[],
  demandNames: string[],
  initialMethod: 'northwest' | 'vogel' | 'min_element' = 'vogel',
  prohibitedGrid?: boolean[][]
): SolverResult {
  const m = supply.length;
  const n = demand.length;
  
  const sumSupply = supply.reduce((a, b) => a + b, 0);
  const sumDemand = demand.reduce((a, b) => a + b, 0);
  
  let balancedSupply = [...supply];
  let balancedDemand = [...demand];
  let balancedCosts = costs.map((row, r) => 
    row.map((c, colIdx) => (prohibitedGrid && prohibitedGrid[r]?.[colIdx] ? 999999 : c))
  );
  let balancedSupplyNames = [...supplyNames];
  let balancedDemandNames = [...demandNames];
  
  let dummySourceAdded = false;
  let dummyDestinationAdded = false;
  
  // Balance the problem if necessary
  if (sumSupply > sumDemand) {
    // Supply exceeds demand, add dummy destination
    dummyDestinationAdded = true;
    balancedDemand.push(sumSupply - sumDemand);
    balancedDemandNames.push('虚拟销地');
    for (let r = 0; r < m; r++) {
      balancedCosts[r].push(0); // Dummy cost is 0
    }
  } else if (sumDemand > sumSupply) {
    // Demand exceeds supply, add dummy source
    dummySourceAdded = true;
    balancedSupply.push(sumDemand - sumSupply);
    balancedSupplyNames.push('虚拟产地');
    balancedCosts.push(new Array(n).fill(0)); // Dummy cost is 0
  }
  
  const numRows = balancedSupply.length;
  const numCols = balancedDemand.length;
  
  // Initial allocation grid
  let initialGrid = Array.from({ length: numRows }, () => new Array(numCols).fill(0));
  const initialSteps: InitialAllocationStep[] = [];
  
  // Track basic cells (including degenerate zero allocations)
  let basicCellsGrid = Array.from({ length: numRows }, () => new Array(numCols).fill(false));
  
  if (initialMethod === 'northwest') {
    // Northwest Corner Rule
    const remSupply = [...balancedSupply];
    const remDemand = [...balancedDemand];
    let r = 0;
    let c = 0;
    
    initialSteps.push({
      type: '西北角',
      description: '开始西北角法分配：从左上角 (第一行、第一列) 开始。',
      grid: initialGrid.map(row => [...row]),
      remainingSupply: [...remSupply],
      remainingDemand: [...remDemand],
      activeRows: new Array(numRows).fill(true),
      activeCols: new Array(numCols).fill(true)
    });
    
    while (r < numRows && c < numCols) {
      const activeRows = Array.from({ length: numRows }, (_, idx) => idx >= r);
      const activeCols = Array.from({ length: numCols }, (_, idx) => idx >= c);
      
      const qty = Math.min(remSupply[r], remDemand[c]);
      initialGrid[r][c] = qty;
      basicCellsGrid[r][c] = true;
      
      remSupply[r] -= qty;
      remDemand[c] -= qty;
      
      initialSteps.push({
        type: '西北角',
        description: `在单元格 [${balancedSupplyNames[r]} -> ${balancedDemandNames[c]}] 分配最小量 min(${remSupply[r] + qty}, ${remDemand[c] + qty}) = ${qty}。`,
        grid: initialGrid.map(row => [...row]),
        remainingSupply: [...remSupply],
        remainingDemand: [...remDemand],
        activeRows,
        activeCols
      });
      
      if (remSupply[r] === 0 && remDemand[c] > 0) {
        r++;
      } else if (remDemand[c] === 0 && remSupply[r] > 0) {
        c++;
      } else {
        // Both are zero
        if (c + 1 < numCols) {
          // Add a basic cell with 0 allocation to avoid degeneracy
          basicCellsGrid[r][c + 1] = true; 
        }
        r++;
        c++;
      }
    }
  } else if (initialMethod === 'min_element') {
    // Minimum Element Method
    const remSupply = [...balancedSupply];
    const remDemand = [...balancedDemand];
    const activeRows = new Array(numRows).fill(true);
    const activeCols = new Array(numCols).fill(true);
    
    initialSteps.push({
      type: '最小元素',
      description: '开始最小元素法(最低成本法)分配：在未完成分配的行列交叉区域中，寻找单位运价最低的单元格进行最大量分配。',
      grid: initialGrid.map(row => [...row]),
      remainingSupply: [...remSupply],
      remainingDemand: [...remDemand],
      activeRows: [...activeRows],
      activeCols: [...activeCols]
    });
    
    while (activeRows.some(Boolean) && activeCols.some(Boolean)) {
      // Find the active cell with the absolute minimum cost
      let minCost = Infinity;
      let minR = -1;
      let minC = -1;
      
      for (let r = 0; r < numRows; r++) {
        if (!activeRows[r]) continue;
        for (let c = 0; c < numCols; c++) {
          if (!activeCols[c]) continue;
          if (balancedCosts[r][c] < minCost) {
            minCost = balancedCosts[r][c];
            minR = r;
            minC = c;
          }
        }
      }
      
      if (minR === -1 || minC === -1) break;
      
      const qty = Math.min(remSupply[minR], remDemand[minC]);
      initialGrid[minR][minC] = qty;
      basicCellsGrid[minR][minC] = true;
      
      remSupply[minR] -= qty;
      remDemand[minC] -= qty;
      
      initialSteps.push({
        type: '最小元素',
        description: `定位到当前未分配网格中运价最低的格子 [${balancedSupplyNames[minR]} -> ${balancedDemandNames[minC]}] (运价为 ¥${minCost})。分配数量为 min(${remSupply[minR] + qty}, ${remDemand[minC] + qty}) = ${qty}。`,
        grid: initialGrid.map(row => [...row]),
        remainingSupply: [...remSupply],
        remainingDemand: [...remDemand],
        activeRows: [...activeRows],
        activeCols: [...activeCols]
      });
      
      if (remSupply[minR] === 0 && remDemand[minC] === 0) {
        activeRows[minR] = false;
        if (activeRows.some(Boolean)) {
          // Keep activeCols[minC] active to allow 0 allocation (prevents over-deactivating)
        } else {
          activeCols[minC] = false;
        }
      } else {
        if (remSupply[minR] === 0) {
          activeRows[minR] = false;
        }
        if (remDemand[minC] === 0) {
          activeCols[minC] = false;
        }
      }
    }
  } else {
    // Vogel's Approximation Method
    const remSupply = [...balancedSupply];
    const remDemand = [...balancedDemand];
    const activeRows = new Array(numRows).fill(true);
    const activeCols = new Array(numCols).fill(true);
    
    initialSteps.push({
      type: '伏格尔',
      description: '开始伏格尔法分配：计算每一行与每一列中最小和次小运价之差(罚金)。',
      grid: initialGrid.map(row => [...row]),
      remainingSupply: [...remSupply],
      remainingDemand: [...remDemand],
      activeRows: [...activeRows],
      activeCols: [...activeCols]
    });
    
    while (activeRows.filter(Boolean).length > 0 && activeCols.filter(Boolean).length > 0) {
      // 1. Calculate row differences (penalties)
      const rowPenalties = activeRows.map((active, r) => {
        if (!active) return -1;
        // Find costs for active columns in this row
        const rowCosts = balancedCosts[r]
          .map((cost, c) => ({ cost, col: c, active: activeCols[c] }))
          .filter(item => item.active)
          .map(item => item.cost)
          .sort((a, b) => a - b);
        
        if (rowCosts.length === 0) return 0;
        if (rowCosts.length === 1) return rowCosts[0];
        return rowCosts[1] - rowCosts[0];
      });
      
      // 2. Calculate column differences (penalties)
      const colPenalties = activeCols.map((active, c) => {
        if (!active) return -1;
        const colCosts = balancedCosts
          .map((row, r) => ({ cost: row[c], row: r, active: activeRows[r] }))
          .filter(item => item.active)
          .map(item => item.cost)
          .sort((a, b) => a - b);
        
        if (colCosts.length === 0) return 0;
        if (colCosts.length === 1) return colCosts[0];
        return colCosts[1] - colCosts[0];
      });
      
      // Find the maximum penalty
      let maxPenalty = -1;
      let targetType: 'row' | 'col' = 'row';
      let targetIndex = -1;
      
      for (let r = 0; r < numRows; r++) {
        if (activeRows[r] && rowPenalties[r] > maxPenalty) {
          maxPenalty = rowPenalties[r];
          targetType = 'row';
          targetIndex = r;
        }
      }
      for (let c = 0; c < numCols; c++) {
        if (activeCols[c] && colPenalties[c] > maxPenalty) {
          maxPenalty = colPenalties[c];
          targetType = 'col';
          targetIndex = c;
        }
      }
      
      if (targetIndex === -1) break; // done
      
      // Find the minimum cost cell in the chosen row or column
      let minCost = Infinity;
      let rAlloc = -1;
      let cAlloc = -1;
      
      if (targetType === 'row') {
        const r = targetIndex;
        for (let c = 0; c < numCols; c++) {
          if (activeCols[c] && balancedCosts[r][c] < minCost) {
            minCost = balancedCosts[r][c];
            rAlloc = r;
            cAlloc = c;
          }
        }
      } else {
        const c = targetIndex;
        for (let r = 0; r < numRows; r++) {
          if (activeRows[r] && balancedCosts[r][c] < minCost) {
            minCost = balancedCosts[r][c];
            rAlloc = r;
            cAlloc = c;
          }
        }
      }
      
      // Allocate as much as possible
      const qty = Math.min(remSupply[rAlloc], remDemand[cAlloc]);
      initialGrid[rAlloc][cAlloc] = qty;
      basicCellsGrid[rAlloc][cAlloc] = true;
      
      remSupply[rAlloc] -= qty;
      remDemand[cAlloc] -= qty;
      
      const penaltyDesc = targetType === 'row' 
        ? `第 ${targetIndex + 1} 行 [${balancedSupplyNames[targetIndex]}] 的最大行罚金为 ${maxPenalty}。` 
        : `第 ${targetIndex + 1} 列 [${balancedDemandNames[targetIndex]}] 的最大列罚金为 ${maxPenalty}。`;
        
      initialSteps.push({
        type: '伏格尔',
        description: `${penaltyDesc}选择该${targetType === 'row' ? '行' : '列'}中运价最低的单元格 [${balancedSupplyNames[rAlloc]} -> ${balancedDemandNames[cAlloc]}] (运价: ${minCost})，分配数量 min(${remSupply[rAlloc] + qty}, ${remDemand[cAlloc] + qty}) = ${qty}。`,
        grid: initialGrid.map(row => [...row]),
        remainingSupply: [...remSupply],
        remainingDemand: [...remDemand],
        activeRows: [...activeRows],
        activeCols: [...activeCols]
      });
      
      if (remSupply[rAlloc] === 0) {
        activeRows[rAlloc] = false;
      }
      if (remDemand[cAlloc] === 0) {
        activeCols[cAlloc] = false;
      }
    }
  }
  
  // Ensure we have exactly m + n - 1 basic variables (Degeneracy check)
  // If not, identify and insert dummy basic variables (with allocation 0)
  const countBasic = () => {
    let cnt = 0;
    for (let r = 0; r < numRows; r++) {
      for (let c = 0; c < numCols; c++) {
        if (basicCellsGrid[r][c]) cnt++;
      }
    }
    return cnt;
  };
  
  const requiredBasic = numRows + numCols - 1;
  while (countBasic() < requiredBasic) {
    // Find a non-basic cell that does not form a loop with existing basic cells and make it basic
    let added = false;
    for (let r = 0; r < numRows && !added; r++) {
      for (let c = 0; c < numCols && !added; c++) {
        if (!basicCellsGrid[r][c]) {
          // Check if making this basic forms a loop. If it doesn't, we can add it as basic with 0 allocation
          // To simplify, we just find a cell and verify if it's independent
          // A simple heuristic: find any cell that helps connect rows/cols
          basicCellsGrid[r][c] = true;
          // Check if u/v are solvable with this cell added
          const { u, v } = computeMultipliers(basicCellsGrid, balancedCosts);
          const solvedCount = u.filter(val => val !== null).length + v.filter(val => val !== null).length;
          if (solvedCount > 0) {
            added = true;
          } else {
            basicCellsGrid[r][c] = false; // undo
          }
        }
      }
    }
    if (!added) {
      // fallback: just pick first non-basic cell
      for (let r = 0; r < numRows && !added; r++) {
        for (let c = 0; c < numCols && !added; c++) {
          if (!basicCellsGrid[r][c]) {
            basicCellsGrid[r][c] = true;
            added = true;
          }
        }
      }
    }
  }
  
  // Step-by-step optimization loop (MODI / Closed Loop Method)
  const iterations: IterationDetail[] = [];
  let currentAllocation = initialGrid.map(row => [...row]);
  let iterCount = 0;
  const maxIterations = 20; // safety ceiling
  
  const initialCost = calculateTotalCost(currentAllocation, balancedCosts);
  
  while (iterCount < maxIterations) {
    iterCount++;
    
    // 1. Compute multipliers u_i and v_j
    const { u, v } = computeMultipliers(basicCellsGrid, balancedCosts);
    
    // 2. Compute opportunity costs (检验数 sigma_ij) for non-basic cells
    // sigma_ij = cost_ij - (u_i + v_j)
    const opportunityCosts = Array.from({ length: numRows }, () => new Array(numCols).fill(0));
    let minSigma = 0;
    let enteringRow = -1;
    let enteringCol = -1;
    
    for (let r = 0; r < numRows; r++) {
      for (let c = 0; c < numCols; c++) {
        if (!basicCellsGrid[r][c]) {
          const ur = u[r] ?? 0;
          const vc = v[c] ?? 0;
          const sigma = balancedCosts[r][c] - (ur + vc);
          opportunityCosts[r][c] = sigma;
          if (sigma < minSigma) {
            minSigma = sigma;
            enteringRow = r;
            enteringCol = c;
          }
        } else {
          opportunityCosts[r][c] = 0; // Basic cells have 0 reduced cost
        }
      }
    }
    
    // Check optimality
    if (minSigma >= -1e-9) {
      // Optimal solution found!
      iterations.push({
        iterationIndex: iterCount,
        allocation: currentAllocation.map(row => [...row]),
        u: [...u],
        v: [...v],
        opportunityCosts: opportunityCosts.map(row => [...row]),
        isOptimal: true,
        enteringCell: null,
        loop: null,
        theta: null,
        leavingCell: null,
        message: `所有非基变量的检验数均非负（最小检验数为 ${minSigma.toFixed(2)} $\\ge 0$），已达到最优解！当前总运输成本：${calculateTotalCost(currentAllocation, balancedCosts)}。`
      });
      break;
    }
    
    // We have an entering variable at (enteringRow, enteringCol)
    const enteringCell = { row: enteringRow, col: enteringCol };
    
    // 3. Find Closed Loop (闭回路) starting from entering cell and using only basic cells
    const loop = findClosedLoop(basicCellsGrid, enteringRow, enteringCol);
    
    if (!loop || loop.length === 0) {
      // Fail safe - if loop cannot be found, abort
      iterations.push({
        iterationIndex: iterCount,
        allocation: currentAllocation.map(row => [...row]),
        u: [...u],
        v: [...v],
        opportunityCosts: opportunityCosts.map(row => [...row]),
        isOptimal: true,
        enteringCell: null,
        loop: null,
        theta: null,
        leavingCell: null,
        message: `优化警告：未检测到完整闭回路，迭代提前结束。当前分配被视作近似最优。`
      });
      break;
    }
    
    // 4. Determine theta (maximum shifting quantity)
    // The loop alternatingly adds and subtracts:
    // loop[0] (entering cell) is +theta
    // loop[1] is -theta
    // loop[2] is +theta
    // loop[3] is -theta ... and so on
    let theta = Infinity;
    let leavingRow = -1;
    let leavingCol = -1;
    
    for (let i = 1; i < loop.length; i += 2) {
      const cell = loop[i];
      const allocVal = currentAllocation[cell.row][cell.col];
      if (allocVal < theta) {
        theta = allocVal;
        leavingRow = cell.row;
        leavingCol = cell.col;
      } else if (allocVal === theta && leavingRow !== -1) {
        // Degeneracy tie-breaker: prefer higher cost cell or just keep the first
        if (balancedCosts[cell.row][cell.col] > balancedCosts[leavingRow][leavingCol]) {
          leavingRow = cell.row;
          leavingCol = cell.col;
        }
      }
    }
    
    const leavingCell = { row: leavingRow, col: leavingCol };
    
    // 5. Update allocations and basis
    const nextAllocation = currentAllocation.map(row => [...row]);
    
    // Apply loop adjustment
    for (let i = 0; i < loop.length; i++) {
      const cell = loop[i];
      if (i % 2 === 0) {
        nextAllocation[cell.row][cell.col] += theta;
      } else {
        nextAllocation[cell.row][cell.col] -= theta;
      }
    }
    
    // Update basic variables
    basicCellsGrid[enteringRow][enteringCol] = true;
    basicCellsGrid[leavingRow][leavingCol] = false;
    
    const loopStr = loop.map(c => `(${balancedSupplyNames[c.row]} -> ${balancedDemandNames[c.col]})`).join(' ➔ ');
    const msg = `第 ${iterCount} 次迭代：变量 [${balancedSupplyNames[enteringRow]} -> ${balancedDemandNames[enteringCol]}] 的检验数为 ${minSigma.toFixed(2)}（负值最大），选为入基变量。
发现闭回路：${loopStr}。
在此闭回路负号节点中，可调整的最大流量 $\\theta = \\min(${loop.filter((_, i) => i % 2 === 1).map(c => currentAllocation[c.row][c.col]).join(', ')}) = ${theta}$。
出基变量为 [${balancedSupplyNames[leavingRow]} -> ${balancedDemandNames[leavingCol]}]。`;

    iterations.push({
      iterationIndex: iterCount,
      allocation: currentAllocation.map(row => [...row]),
      u: [...u],
      v: [...v],
      opportunityCosts: opportunityCosts.map(row => [...row]),
      isOptimal: false,
      enteringCell,
      loop,
      theta,
      leavingCell,
      message: msg
    });
    
    currentAllocation = nextAllocation;
  }
  
  const optimalCost = calculateTotalCost(currentAllocation, balancedCosts);
  
  return {
    originalSupply: supply,
    originalDemand: demand,
    originalCosts: costs,
    
    supplyNames,
    demandNames,
    
    balancedSupply,
    balancedDemand,
    balancedCosts,
    balancedSupplyNames,
    balancedDemandNames,
    
    dummySourceAdded,
    dummyDestinationAdded,
    
    initialMethod,
    initialAllocation: initialGrid,
    initialSteps,
    
    iterations,
    optimalAllocation: currentAllocation,
    optimalCost,
    initialCost
  };
}

// Compute u_i and v_j multipliers using u_0 = 0 as base
function computeMultipliers(basicCellsGrid: boolean[][], costs: number[][]): { u: (number | null)[], v: (number | null)[] } {
  const numRows = basicCellsGrid.length;
  const numCols = basicCellsGrid[0].length;
  
  const u: (number | null)[] = new Array(numRows).fill(null);
  const v: (number | null)[] = new Array(numCols).fill(null);
  
  // Set the first row's multiplier to 0
  u[0] = 0;
  
  let changed = true;
  let iterations = 0;
  const maxIter = numRows + numCols;
  
  while (changed && iterations < maxIter) {
    changed = false;
    iterations++;
    
    for (let r = 0; r < numRows; r++) {
      for (let c = 0; c < numCols; c++) {
        if (basicCellsGrid[r][c]) {
          if (u[r] !== null && v[c] === null) {
            v[c] = costs[r][c] - u[r]!;
            changed = true;
          } else if (v[c] !== null && u[r] === null) {
            u[r] = costs[r][c] - v[c]!;
            changed = true;
          }
        }
      }
    }
  }
  
  // Fill any remaining isolated multipliers to 0 to prevent null errors in calculation
  for (let r = 0; r < numRows; r++) {
    if (u[r] === null) u[r] = 0;
  }
  for (let c = 0; c < numCols; c++) {
    if (v[c] === null) v[c] = 0;
  }
  
  return { u, v };
}

// Find a closed loop starting at (startRow, startCol) using DFS
function findClosedLoop(basicGrid: boolean[][], startRow: number, startCol: number): { row: number; col: number }[] | null {
  const numRows = basicGrid.length;
  const numCols = basicGrid[0].length;
  
  // We look for a path of cells starting at (startRow, startCol)
  // alternating horizontal and vertical moves, returning to (startRow, startCol).
  // All cells except the starting cell must be basic variables.
  
  const path: { row: number; col: number }[] = [];
  
  function dfs(currRow: number, currCol: number, searchHorizontal: boolean): boolean {
    if (path.length >= 4 && currRow === startRow && currCol === startCol) {
      return true; // Loop completed successfully!
    }
    
    if (searchHorizontal) {
      // Search horizontally in the same row
      for (let c = 0; c < numCols; c++) {
        if (c !== currCol) {
          // Can return to start, or must be basic cell
          const isStart = (currRow === startRow && c === startCol);
          if (isStart || basicGrid[currRow][c]) {
            // Avoid duplicate intermediate nodes
            if (!path.some(cell => cell.row === currRow && cell.col === c) || (isStart && path.length >= 3)) {
              path.push({ row: currRow, col: c });
              if (dfs(currRow, c, false)) return true;
              path.pop(); // backtracking
            }
          }
        }
      }
    } else {
      // Search vertically in the same column
      for (let r = 0; r < numRows; r++) {
        if (r !== currRow) {
          const isStart = (r === startRow && currCol === startCol);
          if (isStart || basicGrid[r][currCol]) {
            if (!path.some(cell => cell.row === r && cell.col === currCol) || (isStart && path.length >= 3)) {
              path.push({ row: r, col: currCol });
              if (dfs(r, currCol, true)) return true;
              path.pop(); // backtracking
            }
          }
        }
      }
    }
    
    return false;
  }
  
  // Start DFS by moving horizontally or vertically
  path.push({ row: startRow, col: startCol });
  
  // Typically, stepping stone loops alternate: Horizontal first then Vertical
  if (dfs(startRow, startCol, true)) {
    return path;
  }
  
  // Try Vertical first if horizontal failed
  path.length = 0;
  path.push({ row: startRow, col: startCol });
  if (dfs(startRow, startCol, false)) {
    return path;
  }
  
  return null;
}
