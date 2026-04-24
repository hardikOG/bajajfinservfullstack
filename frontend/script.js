/* ═══════════════════════════════════════════════════════════════
   SRM Full Stack Challenge — Frontend Logic
   Handles: nested tree format, conditional has_cycle / depth fields
   ═══════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  // ─── DOM References ───────────────────────────────────────────

  const $input        = document.getElementById('edges-input');
  const $btnProcess   = document.getElementById('btn-process');
  const $placeholder  = document.getElementById('results-placeholder');
  const $loading      = document.getElementById('results-loading');
  const $content      = document.getElementById('results-content');

  const $valRoot      = document.getElementById('val-root');
  const $valDepth     = document.getElementById('val-depth');
  const $valCycles    = document.getElementById('val-cycles');

  const $treeOutput   = document.getElementById('tree-output');
  const $duplicateList = document.getElementById('duplicate-list');
  const $invalidList  = document.getElementById('invalid-list');
  const $rawJson      = document.getElementById('raw-json');

  // ─── Example Data ─────────────────────────────────────────────

  const EXAMPLES = {
    simple: [
      'A->B',
      'A->C',
      'B->D',
      'B->E',
      'C->F'
    ],
    cycle: [
      'A->B',
      'B->C',
      'C->A'
    ],
    duplicate: [
      'A->B',
      'A->B',
      'A->B',
      'B->C',
      'C->D',
      'C->D'
    ],
    multiparent: [
      'A->B',
      'C->B',
      'A->D',
      'E->D'
    ],
    complex: [
      'A->B',
      'A->C',
      'B->D',
      'C->D',
      'D->E',
      'E->F',
      'F->D',
      'G->H',
      'H->I',
      'X->Y',
      'X->Y',
      'hello',
      'A->'
    ],
    invalid: [
      'hello',
      '1->2',
      'A->',
      '->B',
      '',
      ' A -> B ',
      'X->X',
      'valid->edge'
    ]
  };

  // ─── Example Button Handlers ──────────────────────────────────

  document.querySelectorAll('.example-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.example;
      if (EXAMPLES[key]) {
        $input.value = EXAMPLES[key].map(e => String(e)).join('\n');
        $input.focus();
      }
    });
  });

  // ─── Process Button Handler ───────────────────────────────────

  $btnProcess.addEventListener('click', async () => {
    const raw = $input.value.trim();
    const lines = raw
      .split('\n')
      .map(line => line)
      .filter(line => line !== '');

    await processGraph(lines);
  });

  // Ctrl+Enter to submit
  $input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      $btnProcess.click();
    }
  });

  // ─── API Call ─────────────────────────────────────────────────

  async function processGraph(data) {
    showLoading();

    try {
      const res = await fetch('/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data })
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }

      const result = await res.json();
      renderResults(result);
    } catch (err) {
      showPlaceholder(`Error: ${err.message}`);
    }
  }

  // ─── UI State Helpers ─────────────────────────────────────────

  function showLoading() {
    $placeholder.classList.add('hidden');
    $content.classList.add('hidden');
    $loading.classList.remove('hidden');
  }

  function showPlaceholder(msg) {
    $loading.classList.add('hidden');
    $content.classList.add('hidden');
    $placeholder.classList.remove('hidden');
    if (msg) {
      $placeholder.querySelector('p').innerHTML = msg;
    }
  }

  function showResults() {
    $placeholder.classList.add('hidden');
    $loading.classList.add('hidden');
    $content.classList.remove('hidden');
  }

  // ─── Render Results ───────────────────────────────────────────

  function renderResults(result) {
    // Root
    $valRoot.textContent = result.root !== null && result.root !== undefined ? result.root : '—';

    // Depth (conditional — may not exist for cyclic graphs)
    if (result.depth !== undefined) {
      $valDepth.textContent = result.depth;
    } else {
      $valDepth.textContent = '—';
    }

    // Cycles (has_cycle is only present when true)
    const hasCycle = result.has_cycle === true;
    $valCycles.textContent = hasCycle ? 'Yes' : 'No';
    $valCycles.className = 'card-value ' + (hasCycle ? 'cycle-yes' : 'cycle-no');

    // Tree structure (nested object format)
    $treeOutput.textContent = formatNestedTree(result.tree, result.root);

    // Duplicate edges
    renderTagList($duplicateList, result.duplicate_edges, 'duplicate');

    // Invalid entries
    renderTagList($invalidList, result.invalid_entries, 'invalid');

    // Raw JSON
    $rawJson.textContent = JSON.stringify(result, null, 2);

    showResults();
  }

  // ─── Tag List Renderer ────────────────────────────────────────

  function renderTagList(container, items, type) {
    container.innerHTML = '';

    if (!items || items.length === 0) {
      const tag = document.createElement('span');
      tag.className = 'tag tag--none';
      tag.textContent = 'None';
      container.appendChild(tag);
      return;
    }

    items.forEach(item => {
      const tag = document.createElement('span');
      tag.className = `tag tag--${type}`;
      tag.textContent = String(item);
      container.appendChild(tag);
    });
  }

  // ─── Nested Tree Formatter ────────────────────────────────────
  // Renders a nested object tree as an ASCII tree:
  //   { "A": { "B": { "D": {} }, "C": {} } }
  // becomes:
  //   A
  //   ├── B
  //   │   └── D
  //   └── C

  function formatNestedTree(tree, root) {
    if (!tree || Object.keys(tree).length === 0) {
      return '(empty tree)';
    }

    const lines = [];

    function render(subtree, prefix, isRoot) {
      const keys = Object.keys(subtree).sort();
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const isLast = i === keys.length - 1;

        if (isRoot && keys.length === 1) {
          // Top-level root — no connector
          lines.push(key);
          const children = subtree[key];
          if (children && typeof children === 'object') {
            render(children, '', false);
          }
        } else if (isRoot) {
          lines.push(key);
          const children = subtree[key];
          if (children && typeof children === 'object') {
            render(children, '', false);
          }
        } else {
          const connector = isLast ? '└── ' : '├── ';
          const nextPrefix = prefix + (isLast ? '    ' : '│   ');
          lines.push(prefix + connector + key);
          const children = subtree[key];
          if (children && typeof children === 'object') {
            render(children, nextPrefix, false);
          }
        }
      }
    }

    render(tree, '', true);
    return lines.join('\n') || '(empty tree)';
  }

})();
