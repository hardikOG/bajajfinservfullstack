/**
 * Graph Processor Module
 * Parses directed edge relationships, builds independent trees, and detects graph properties
 * STRICTLY according to the Spec Truths.
 */

function processGraph(data) {
  const result = {
    hierarchies: [],
    summary: {
      total_trees: 0,
      total_cycles: 0,
      largest_tree_root: null
    },
    duplicate_edges: [],
    invalid_entries: []
  };

  if (!data || !Array.isArray(data) || data.length === 0) {
    return result;
  }

  // 1. Parse and Validate
  const invalidEntries = [];
  const parsedEdges = [];

  for (const entry of data) {
    if (typeof entry !== 'string') {
      invalidEntries.push(entry);
      continue;
    }

    const trimmed = entry.trim();
    const arrowIdx = trimmed.indexOf('->');
    
    if (arrowIdx === -1) {
      invalidEntries.push(entry);
      continue;
    }

    const parent = trimmed.substring(0, arrowIdx).trim();
    const child = trimmed.substring(arrowIdx + 2).trim();

    if (!parent || !child) {
      invalidEntries.push(entry);
      continue;
    }

    parsedEdges.push({
      parent,
      child,
      normalized: `${parent}->${child}`,
      original: entry // Keep original to record accurate duplicates if needed, though usually normalized is fine
    });
  }

  result.invalid_entries = invalidEntries;

  if (parsedEdges.length === 0) {
    return result;
  }

  // 2. Deduplicate
  const seenEdges = new Set();
  const duplicateSet = new Set();
  const uniqueEdges = [];

  for (const edge of parsedEdges) {
    if (seenEdges.has(edge.normalized)) {
      duplicateSet.add(edge.normalized);
    } else {
      seenEdges.add(edge.normalized);
      uniqueEdges.push(edge);
    }
  }

  result.duplicate_edges = [...duplicateSet].sort();

  // 3. First-Parent Filter & Node Collection
  const allNodes = new Set();
  const filteredEdges = [];
  const childToParent = {};

  for (const { parent, child, normalized } of uniqueEdges) {
    allNodes.add(parent);
    allNodes.add(child);
    
    // First-encountered parent wins. Subsequent dropped silently.
    if (child in childToParent) {
      continue;
    }
    
    childToParent[child] = parent;
    filteredEdges.push({ parent, child, normalized });
  }

  const sortedNodes = [...allNodes].sort();

  // 4. Find Groups (Weakly Connected Components on Filtered Edges + Isolated Nodes)
  const adjUndirected = {};
  sortedNodes.forEach(n => adjUndirected[n] = []);
  
  for (const { parent, child } of filteredEdges) {
    adjUndirected[parent].push(child);
    adjUndirected[child].push(parent);
  }

  const wccs = [];
  const visitedGlobal = new Set();
  
  for (const node of sortedNodes) {
    if (!visitedGlobal.has(node)) {
      const comp = new Set();
      const q = [node];
      visitedGlobal.add(node);
      comp.add(node);
      
      let qi = 0;
      while (qi < q.length) {
        const curr = q[qi++];
        for (const nxt of adjUndirected[curr]) {
          if (!visitedGlobal.has(nxt)) {
            visitedGlobal.add(nxt);
            comp.add(nxt);
            q.push(nxt);
          }
        }
      }
      wccs.push([...comp].sort());
    }
  }

  // Structures for adjacency
  const origAdjDirected = {};
  sortedNodes.forEach(n => origAdjDirected[n] = []);
  for (const { parent, child } of uniqueEdges) {
    origAdjDirected[parent].push(child);
  }

  const filteredAdjDirected = {};
  sortedNodes.forEach(n => filteredAdjDirected[n] = []);
  for (const { parent, child } of filteredEdges) {
    filteredAdjDirected[parent].push(child);
  }

  // 5. Process Each Group (Hierarchy)
  const hierarchies = [];

  for (const compNodes of wccs) {
    const compSet = new Set(compNodes);

    // a. Cycle detection using original unique edges restricted to this WCC
    let hasCycle = false;
    const WHITE = 0, GRAY = 1, BLACK = 2;
    const color = {};
    compNodes.forEach(n => color[n] = WHITE);

    function dfsCycle(n) {
      color[n] = GRAY;
      for (const nxt of origAdjDirected[n]) {
        if (compSet.has(nxt)) {
          if (color[nxt] === GRAY) {
            hasCycle = true;
            return;
          }
          if (color[nxt] === WHITE) {
            dfsCycle(nxt);
            if (hasCycle) return;
          }
        }
      }
      color[n] = BLACK;
    }

    for (const n of compNodes) {
      if (color[n] === WHITE) dfsCycle(n);
      if (hasCycle) break;
    }

    // b. Determine Root
    let inDegrees = {};
    compNodes.forEach(n => inDegrees[n] = 0);
    for (const { parent, child } of filteredEdges) {
      if (compSet.has(parent) && compSet.has(child)) {
        inDegrees[child]++;
      }
    }

    const rootsInComp = compNodes.filter(n => inDegrees[n] === 0);
    
    let groupRoot;
    if (rootsInComp.length > 0) {
      groupRoot = rootsInComp[0]; // Exactly 1 root possible due to max in-degree 1
    } else {
      // Pure cycle condition (0 roots) -> fallback to lex smallest which is compNodes[0]
      groupRoot = compNodes[0]; 
    }

    const hierarchy = { root: groupRoot };

    // c. Build Hierarchy output
    if (hasCycle) {
      hierarchy.tree = {};
      hierarchy.has_cycle = true;
      // Note: depth omitted completely
    } else {
      // Build nested tree AND compute depth (number of nodes!)
      let maxNodeDepth = 0;

      function buildNested(currNode, currDepth) {
        if (currDepth > maxNodeDepth) maxNodeDepth = currDepth;
        const children = filteredAdjDirected[currNode].filter(c => compSet.has(c)).sort();
        const st = {};
        for (const child of children) {
          st[child] = buildNested(child, currDepth + 1);
        }
        return st;
      }

      const t = {};
      t[groupRoot] = buildNested(groupRoot, 1);
      
      hierarchy.tree = t;
      hierarchy.depth = maxNodeDepth;
    }

    hierarchies.push(hierarchy);
  }

  // Deterministic sorting of hierarchies by root
  hierarchies.sort((a, b) => a.root.localeCompare(b.root));
  result.hierarchies = hierarchies;

  // 6. Summary Calculation
  let totalTrees = 0;
  let totalCycles = 0;
  let largestTreeRoot = null;
  let maxTreeDepth = -1;

  for (const h of hierarchies) {
    if (h.has_cycle) {
      totalCycles++;
    } else {
      totalTrees++;
      if (h.depth > maxTreeDepth || (h.depth === maxTreeDepth && h.root < largestTreeRoot)) {
        maxTreeDepth = h.depth;
        largestTreeRoot = h.root;
      }
    }
  }

  result.summary.total_trees = totalTrees;
  result.summary.total_cycles = totalCycles;
  result.summary.largest_tree_root = largestTreeRoot;

  return result;
}

module.exports = { processGraph };
