/**
 * Graph Processor Module
 * Parses directed edge relationships, builds a nested tree, and detects graph properties.
 *
 * Response schema rules:
 *   - root: string | null
 *   - tree: nested object { root: { child: { ... }, ... } }
 *   - depth: number (ONLY included when NO cycle detected)
 *   - has_cycle: true (ONLY included when cycle IS detected)
 *   - duplicate_edges: string[] (each duplicate listed once, sorted)
 *   - invalid_entries: any[] (preserved in input order)
 */

function processGraph(data) {
  const result = {};

  // ─── Guard: missing or non-array data ──────────────────────────────
  if (!data || !Array.isArray(data)) {
    result.root = null;
    result.tree = {};
    result.depth = 0;
    result.duplicate_edges = [];
    result.invalid_entries = [];
    return result;
  }

  if (data.length === 0) {
    result.root = null;
    result.tree = {};
    result.depth = 0;
    result.duplicate_edges = [];
    result.invalid_entries = [];
    return result;
  }

  // ─── Phase 1: Parse and Validate Each Entry ────────────────────────
  const parsedEdges = [];
  const invalidEntries = [];

  for (const entry of data) {
    if (typeof entry !== 'string') {
      invalidEntries.push(entry);
      continue;
    }

    const arrowIdx = entry.indexOf('->');
    if (arrowIdx === -1) {
      invalidEntries.push(entry);
      continue;
    }

    const parent = entry.substring(0, arrowIdx).trim();
    const child = entry.substring(arrowIdx + 2).trim();

    if (!parent || !child) {
      invalidEntries.push(entry);
      continue;
    }

    parsedEdges.push({
      parent,
      child,
      normalized: `${parent}->${child}`
    });
  }

  // If no valid edges, return early
  if (parsedEdges.length === 0) {
    result.root = null;
    result.tree = {};
    result.depth = 0;
    result.duplicate_edges = [];
    result.invalid_entries = invalidEntries;
    return result;
  }

  // ─── Phase 2: Deduplicate Edges ────────────────────────────────────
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

  const duplicateEdges = [...duplicateSet].sort();

  // ─── Phase 3: Collect All Nodes & Detect Cycles ────────────────────
  const allNodes = new Set();
  const fullAdj = {};

  for (const { parent, child } of uniqueEdges) {
    allNodes.add(parent);
    allNodes.add(child);
    if (!fullAdj[parent]) fullAdj[parent] = [];
    fullAdj[parent].push(child);
  }

  const sortedNodes = [...allNodes].sort();

  // DFS 3-color cycle detection on the full directed graph
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = {};
  sortedNodes.forEach(n => (color[n] = WHITE));
  let hasCycle = false;

  function dfsDetectCycle(node) {
    color[node] = GRAY;
    for (const next of (fullAdj[node] || [])) {
      if (color[next] === GRAY) { hasCycle = true; return; }
      if (color[next] === WHITE) { dfsDetectCycle(next); if (hasCycle) return; }
    }
    color[node] = BLACK;
  }

  for (const node of sortedNodes) {
    if (color[node] === WHITE) dfsDetectCycle(node);
    if (hasCycle) break;
  }

  // ─── Phase 4: Build Tree with First-Parent-Only Rule ───────────────
  const childToParent = {};
  const treeAdj = {};
  sortedNodes.forEach(n => (treeAdj[n] = []));

  for (const { parent, child } of uniqueEdges) {
    if (parent === child) continue;       // self-loop — skip for tree
    if (child in childToParent) continue; // multi-parent — first wins
    childToParent[child] = parent;
    treeAdj[parent].push(child);
  }

  // ─── Phase 5: Find Roots & Break Remaining Cycles ─────────────────
  const roots = [];
  for (const node of sortedNodes) {
    if (!(node in childToParent)) roots.push(node);
  }

  // Pure cycle: no natural root → pick lex-smallest, break its parent edge
  if (roots.length === 0 && allNodes.size > 0) {
    const chosenRoot = sortedNodes[0];
    const oldParent = childToParent[chosenRoot];
    if (oldParent !== undefined) {
      treeAdj[oldParent] = treeAdj[oldParent].filter(c => c !== chosenRoot);
      delete childToParent[chosenRoot];
    }
    roots.push(chosenRoot);
  }

  // BFS reachability check — break cycles in any remaining disconnected components
  const reachable = new Set();
  function markReachable(startNodes) {
    const queue = [];
    for (const n of startNodes) {
      if (!reachable.has(n)) {
        reachable.add(n);
        queue.push(n);
      }
    }
    let qi = 0;
    while (qi < queue.length) {
      const node = queue[qi++];
      for (const child of (treeAdj[node] || [])) {
        if (!reachable.has(child)) {
          reachable.add(child);
          queue.push(child);
        }
      }
    }
  }

  markReachable(roots);

  for (const node of sortedNodes) {
    if (!reachable.has(node)) {
      const oldParent = childToParent[node];
      if (oldParent !== undefined) {
        treeAdj[oldParent] = treeAdj[oldParent].filter(c => c !== node);
        delete childToParent[node];
      }
      roots.push(node);
      markReachable([node]);
    }
  }

  // ─── Phase 6: Select Root (deepest tree first, lex-smallest on tie) ─

  function computeDepth(root) {
    const queue = [{ node: root, depth: 0 }];
    const vis = new Set([root]);
    let maxD = 0;
    let qi = 0;
    while (qi < queue.length) {
      const { node, depth } = queue[qi++];
      if (depth > maxD) maxD = depth;
      for (const child of (treeAdj[node] || [])) {
        if (!vis.has(child)) {
          vis.add(child);
          queue.push({ node: child, depth: depth + 1 });
        }
      }
    }
    return maxD;
  }

  let selectedRoot = roots[0];
  let selectedDepth = computeDepth(roots[0]);

  for (let i = 1; i < roots.length; i++) {
    const d = computeDepth(roots[i]);
    if (d > selectedDepth || (d === selectedDepth && roots[i] < selectedRoot)) {
      selectedRoot = roots[i];
      selectedDepth = d;
    }
  }

  // ─── Phase 7: Build Nested Tree from Selected Root ─────────────────

  function buildNested(node, visited) {
    visited.add(node);
    const children = (treeAdj[node] || []).slice().sort();
    const subtree = {};
    for (const child of children) {
      if (!visited.has(child)) {
        subtree[child] = buildNested(child, visited);
      }
    }
    return subtree;
  }

  const nestedTree = {};
  nestedTree[selectedRoot] = buildNested(selectedRoot, new Set());

  // ─── Phase 8: Assemble Response ────────────────────────────────────

  result.root = selectedRoot;
  result.tree = nestedTree;

  // depth: ONLY for non-cyclic graphs
  if (!hasCycle) {
    result.depth = selectedDepth;
  }

  // has_cycle: ONLY when true
  if (hasCycle) {
    result.has_cycle = true;
  }

  result.duplicate_edges = duplicateEdges;
  result.invalid_entries = invalidEntries;

  return result;
}

module.exports = { processGraph };
