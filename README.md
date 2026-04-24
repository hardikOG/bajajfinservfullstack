# SRM Full Stack Challenge — Graph/Tree Processor

A full-stack application that processes directed graph relationships, builds tree structures, and detects graph properties like cycles, duplicate edges, multi-parent nodes, and invalid entries.

## Tech Stack

- **Backend:** Node.js + Express
- **Frontend:** HTML + CSS + JavaScript (vanilla)
- **No database required** — stateless API

## Project Structure

```
srm-fullstack-challenge/
├── backend/
│   ├── package.json          # Dependencies
│   ├── server.js             # Express server + routes
│   └── graphProcessor.js     # Core graph logic
├── frontend/
│   ├── index.html            # UI markup
│   ├── style.css             # Styling
│   └── script.js             # Client-side logic
└── README.md
```

## Quick Start (Local)

### Prerequisites
- Node.js ≥ 16.x
- npm

### Steps

```bash
# 1. Clone / navigate to the project
cd srm-fullstack-challenge

# 2. Install backend dependencies
cd backend
npm install

# 3. Start the server
npm start
```

The server starts on **http://localhost:3000** and serves both the API and the frontend.

Open **http://localhost:3000** in your browser to use the UI.

## API Reference

### `POST /api/process`

Processes an array of directed edge strings and returns a structured analysis.

#### Request Body

```json
{
  "data": ["A->B", "B->C", "C->D"]
}
```

#### Response

```json
{
  "root": "A",
  "tree": {
    "A": ["B"],
    "B": ["C"],
    "C": ["D"],
    "D": []
  },
  "depth": 3,
  "duplicate_edges": [],
  "invalid_entries": [],
  "cycles_detected": false,
  "multiple_parents": []
}
```

#### Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `root` | `string \| null` | Lexicographically smallest root node |
| `tree` | `object` | Adjacency map — each node maps to sorted array of children |
| `depth` | `number` | Longest root-to-leaf path (in edges) |
| `duplicate_edges` | `string[]` | Edges that appeared more than once (reported once each, sorted) |
| `invalid_entries` | `array` | Entries that failed validation (preserved in input order) |
| `cycles_detected` | `boolean` | Whether the original graph contains any directed cycle |
| `multiple_parents` | `string[]` | Nodes assigned more than one parent (sorted) |

### `GET /api/health`

Returns server health status.

## Edge Cases Handled

- **Empty / missing input** — Returns default empty result
- **Non-array data** — Returns default empty result
- **Non-string array values** — Captured in `invalid_entries`
- **Malformed edges** (e.g., `"hello"`, `"A->"`, `"->B"`, `""`) — Captured in `invalid_entries`
- **Whitespace** (e.g., `" A -> B "`) — Trimmed and processed correctly
- **Duplicate edges** — Detected, reported, deduplicated for processing
- **Self-loops** (e.g., `"A->A"`) — Detected as cycle, excluded from tree
- **Multi-parent nodes** — First parent kept, subsequent ignored, node reported
- **Pure cycles** (no natural root) — Lexicographically smallest node chosen as root, cycle broken
- **Multiple disconnected cycles** — Each broken independently
- **Disconnected components** — All components processed, each gets a root
- **Mixed valid/invalid/duplicate entries** — Each handled independently

## Deployment

### Render / Railway / Fly.io

1. Set the **root directory** to `backend/`
2. Set **build command**: `npm install`
3. Set **start command**: `npm start`
4. Set environment variable `PORT` (usually auto-set)

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |

## Algorithm Summary

1. **Parse & validate** each entry in the input array
2. **Deduplicate** edges (track duplicates)
3. **Detect cycles** on the full directed graph (DFS 3-color)
4. **Build tree** with first-parent-only rule (multi-parent → keep first)
5. **Find roots** (nodes with no parent)
6. **Break remaining cycles** for orphaned cyclic components (pick lex-smallest as root)
7. **BFS** from all roots to compute depth and final tree structure
8. **Return** deterministic, sorted result
