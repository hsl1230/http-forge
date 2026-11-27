# HTTP Forge — Test Suite Inline/External Storage Requirements

> **Purpose:** Complete requirements for inline/external storage of scripts and blocks in test suites.
> **Status:** Implemented (core, extension host, and webview).

---

## Overview

Test suite script nodes and block nodes support two storage modes:

- **Inline** (default): Content stored directly in `.suite.json`
- **External**: Content stored in separate files under the suite directory

Users can toggle between modes in the test suite panel. The runtime behavior is identical regardless of storage mode.

---

## 1. Script Nodes

### 1.1 Storage Modes

| Mode | JSON Field | File Location | Description |
|---|---|---|---|
| Inline (default) | `script: "code"` | None | Script code stored as string in suite JSON |
| External | `scriptRef: "setup"` | `scripts/setup.js` | Script code stored in external `.js` file |

### 1.2 Script Node Schema

```typescript
export interface SuiteScriptNode extends SuiteFlowNodeBase {
    type: 'script';
    /** Inline script source (only when storage === 'inline') */
    script?: string | string[];
    /** Script reference — key (inline) or file name (external) */
    scriptRef?: string;
    /** Storage mode. Default: 'inline'. */
    storage?: 'inline' | 'external';
    /** Optional phase hint. Defaults to 'pre'. */
    phase?: 'pre' | 'post';
}
```

### 1.3 Script Ref Format

- `scriptRef` is always relative to the `scripts/` directory
- Accepted formats: `setup`, `setup.js`, `scripts/setup.js` — all resolve to `scripts/setup.js`
- The system appends `.js` if missing
- If `script` is defined, it takes precedence (inline mode)

### 1.4 UI: Script Node Editor

```
┌─ Script Node: "Setup" ──────────────────────────────┐
│  Name: [Setup                    ]                  │
│  Phase: [pre-request ▼]                             │
│  Storage: [Inline ▼]                                │
│                                                     │
│  ┌─ Inline Mode (storage === 'inline') ──────────┐  │
│  │  Inline Script:                                │  │
│  │  ┌─────────────────────────────────────────┐   │  │
│  │  │ pm.variables.set('testId', '123');       │   │  │
│  │  │ pm.environment.set('token', 'abc');      │   │  │
│  │  └─────────────────────────────────────────┘   │  │
│  │  (Monaco editor with IntelliSense + AI)        │  │
│  └───────────────────────────────────────────────┘  │
│                                                     │
│  ┌─ External Mode (storage === 'external') ──────┐  │
│  │  Script Ref: [setup          ▼] [New/Open]     │  │
│  │  (dropdown lists existing scripts)             │  │
│  │  (type new name to create new file)            │  │
│  └───────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────┘
```

#### Storage Toggle Behavior
- **Inline → External:**
  1. Move `node.script` content to `node.scriptRef` (generate filename from node name if empty)
  2. Delete `node.script` (content will be written to file on save)
  3. Show Script Ref input, hide Monaco editor
  4. Button shows "New" (file doesn't exist yet) or "Open" (file exists)

- **External → Inline:**
  1. Read script content from file (via `scriptRef`)
  2. Set `node.script` to the file content
  3. Delete `node.scriptRef` and set `storage: 'inline'`
  4. Show Monaco editor with loaded content, hide Script Ref input
  5. External file will be deleted on save

#### New/Open Button Behavior
- **"New"**: File doesn't exist. Clicking creates an empty `.js` file via extension host. Button changes to "Open".
- **"Open"**: File exists. Clicking opens the file in VS Code editor (or loads into Monaco if inline).

#### Save Behavior (Script Node)
- **Inline mode:** `node.script` is saved in JSON as-is
- **External mode:** `node.script` content is written to `scripts/{name}.js`, then `node.script` is cleared from JSON. Only `scriptRef` remains.

### 1.5 Loading

| Mode | On Load | On Execution | On Edit |
|---|---|---|---|
| Inline | `node.script` from JSON | Use inline | Monaco shows `node.script` |
| External | `scriptRef` stored, no file read | Read from `scripts/{name}.js` on demand | Monaco loads from file on demand |

### 1.6 Save Flow (Script)

```
Save Suite clicked
  → For each script node:
    → If storage === 'external':
      → Get content from node.script (Monaco) or suite.scripts[key]
      → Write to suiteDir/scripts/{name}.js
      → Clear node.script from JSON
      → Keep scriptRef in JSON
    → If storage === 'inline':
      → If scriptRef was previously external:
        → Read content from file
        → Set node.script to file content
        → Delete external file
        → Clear scriptRef
      → Keep node.script in JSON
  → Write suite.json
```

---

## 2. Block Nodes

### 2.1 Storage Modes

| Mode | JSON Field | File Location | Description |
|---|---|---|---|
| Inline (default) | `nodes: [...]` | None | Child nodes stored in suite JSON |
| External | `storage: 'external'`, `blockRef: 'blocks/auth-flow.block.json'` | `blocks/auth-flow.block.json` | Child nodes stored in external file |

### 2.2 Block Node Schema

```typescript
export interface SuiteBlockNode extends SuiteFlowNodeBase {
    type: 'block';
    name: string;
    /** Child nodes (only when storage === 'inline') */
    nodes: SuiteFlowNode[];
    /** Storage mode. Default: 'inline'. */
    storage?: 'inline' | 'external';
    /** External file reference (only when storage === 'external') */
    blockRef?: string;
}
```

### 2.3 UI: Block Node Editor

```
┌─ Block Node: "Auth Flow" ───────────────────────────┐
│  Name: [Auth Flow                ]                  │
│  Storage: [Inline ▼]                                │
│                                                     │
│  ┌─ Inline Mode (storage === 'inline') ──────────┐  │
│  │  Child Nodes:                                  │  │
│  │  ┌─ Request: Login ────────────────────────┐   │  │
│  │  │  ...                                    │   │  │
│  │  └─────────────────────────────────────────┘   │  │
│  │  ┌─ Request: Get Profile ────────────────┐    │  │
│  │  │  ...                                    │   │  │
│  │  └─────────────────────────────────────────┘   │  │
│  │  [+ Add Child Node]                            │  │
│  └───────────────────────────────────────────────┘  │
│                                                     │
│  ┌─ External Mode (storage === 'external') ──────┐  │
│  │  Block Ref: [auth-flow.block.json ▼] [New/Open]│  │
│  │  (dropdown lists existing .block.json files)    │  │
│  │                                                │  │
│  │  Child Nodes (loaded on expand):                │  │
│  │  ┌─ Request: Login ────────────────────────┐   │  │
│  │  │  ...                                    │   │  │
│  │  └─────────────────────────────────────────┘   │  │
│  │  [+ Add Child Node]                            │  │
│  └───────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────┘
```

#### Storage Toggle Behavior

**Inline → External:**
1. Set `storage: 'external'`
2. Generate `blockRef` from block name: `blocks/{name}.block.json`
3. Move `node.nodes` to the external file (written on save)
4. Clear `node.nodes` in memory (resolved on load)
5. Show Block Ref input, hide inline nodes editor
6. Button shows "New" (file doesn't exist yet)

**External → Inline:**
1. Read child nodes from the external file (on toggle, or on save if not already loaded)
2. Set `node.nodes` to the loaded nodes
3. Set `storage: 'inline'`
4. The core removes `blockRef` after the file content is moved back on save
5. Show inline nodes editor, hide Block Ref input
6. External file is deleted on save

#### New/Open Button Behavior
- **"New"**: File doesn't exist. Clicking creates an empty `.block.json` file. Button changes to "Open".
- **"Open"**: File exists. Clicking opens the block file in a new Test Suite panel for independent editing; saving that panel writes back to the same `.block.json` file.

#### Save Behavior (Block Node)
- **Inline mode:** `node.nodes` saved in JSON as-is. External file deleted if it exists.
- **External mode:** `node.nodes` written to `blocks/{name}.block.json`. `node.nodes` cleared from JSON (resolved on load).

### 2.4 Loading

| Mode | On Load | On Expand | Memory |
|---|---|---|---|
| Inline | `node.nodes` from JSON | N/A | Always in memory |
| External | `storage` + `blockRef` stored, `nodes` empty | Read from disk on expand | Retained in memory after load |

### 2.5 Save Flow (Block)

```
Save Suite clicked
  → For each block node:
    → If storage === 'external':
      → Get nodes from node.nodes (in memory)
      → Write to suiteDir/blocks/{name}.block.json
      → Clear node.nodes from JSON (resolved on load)
      → Keep storage: 'external' + blockRef in JSON
    → If storage === 'inline':
      → If blockRef was previously external:
        → Read nodes from file
        → Set node.nodes to loaded nodes
        → Delete external file
        → Clear blockRef, set storage: 'inline'
      → Keep node.nodes in JSON
  → Write suite.json
```

---

## 3. Switching Behavior Summary

### Inline → External

| Step | Action |
|---|---|
| 1 | User changes Storage dropdown to "External" |
| 2 | Block Ref field appears with auto-generated path |
| 3 | User can edit the path or click "New" to create file |
| 4 | Inline nodes are kept in memory |
| 5 | On Save: nodes written to external file, cleared from JSON |
| 6 | JSON stores `storage: 'external'` + `blockRef` |

### External → Inline

| Step | Action |
|---|---|
| 1 | User changes Storage dropdown to "Inline" |
| 2 | Block Ref field hides |
| 3 | If nodes were loaded (expanded), they stay in memory |
| 4 | If nodes were NOT loaded, load from file on toggle |
| 5 | On Save: nodes written to JSON, external file deleted |
| 6 | JSON stores `storage: 'inline'`, no `blockRef` |

---

## 4. Lazy Loading

External scripts and blocks are **not loaded on startup** (the Test Suites tree
only reads suite metadata). They are loaded on demand:
- **Scripts**: Read from disk when the node executes, the user opens the node for editing, or switches it to inline
- **Blocks**: Read from disk when the suite panel opens (for display), when expanded in the flow tree, or when executed
- **Cache**: No persistent content cache — files are read fresh on demand, so edits are always reflected. The suite file itself is reloaded when its directory changes (`fs.watch`).

### Scripts
- **On load**: `scriptRef` stored as a file reference — no file reads
- **On execution**: Read from disk on each access
- **On edit**: Load from disk on demand via `loadSuiteScript`
- **On inline switch**: Load from disk, keep the ref until save moves the content back and deletes the file

### Blocks
- **On load**: `storage` + `blockRef` stored, `nodes` empty — no file reads
- **On expand**: Read from disk via `loadSuiteBlock` (each expand reads fresh)
- **On collapse**: Keep loaded nodes in memory (no re-read)
- **On save**: If the block was never expanded, the existing file is preserved rather than truncated

### Flow Tree Behavior

```
Collapsed (external) → no disk read → shows name + [external] badge
Expanded (external)  → disk read → shows child nodes
Collapsed again      → no disk read → nodes retained in memory
File changed         → re-read on next expand / execution
```

---

## 5. File System Layout

### New Format (default for new suites)
```
assets/suites/
└── {suite-id}/                        ← suite directory
    ├── suite.json                     ← suite definition
    ├── scripts/
    │   ├── setup.js                   ← external script
    │   └── validate.js
    ├── blocks/
    │   └── auth-flow.block.json       ← external block
    └── {slug}/                        ← embedded request (if customized)
        ├── request.json
        └── scripts/
            ├── pre-request.js
            └── post-response.js
```

### Legacy Format (backward compatible, auto-migrated on save)
```
assets/suites/
├── {suite-id}.suite.json              ← suite definition (flat)
└── {suite-id}/                        ← suite directory
    ├── scripts/
    │   └── setup.js
    ├── blocks/
    │   └── auth-flow.block.json
    └── {slug}/
        ├── request.json
        └── scripts/
```

### Migration
- On load: both formats are supported (`suite.json` in directory, or flat `.suite.json`)
- On save: always saves as new format (`{suite-id}/suite.json`)
- Old flat `.suite.json` files are automatically deleted on save
- Directories containing `suite.json` are NOT treated as folders in the treeview

---

## 6. New/Open Button Behavior

### Script Ref Field
- **"New" button**: Creates an empty `.js` file in `scripts/` directory. Button changes to "Open".
- **"Open" button**: Opens the `.js` file in VS Code's editor for independent editing with full IntelliSense.

### Block Ref Field
- **"New" button**: Creates an empty `.block.json` file in `blocks/` directory. Button changes to "Open".
- **"Open" button**: Opens the block in a new Test Suite panel for independent editing. Saving that panel writes `{ id, name, nodes }` back to the same `.block.json` file.

Button state is derived from the actual files in the suite's `scripts/` and `blocks/` directories, not from the inline script library.

## 7. Webview ↔ Extension Host Communication

| Message | Direction | Purpose |
|---|---|---|
| `aiCompleteScript` | Webview → Host | Request AI completion for script |
| `aiScriptCompletion` | Host → Webview | Return AI completion text |
| `createSuiteBlock` | Webview → Host | Create new `.block.json` file |
| `suiteBlockCreated` | Host → Webview | Confirm file created |
| `loadSuiteBlock` | Webview → Host | Load block nodes from file |
| `suiteBlockLoaded` | Host → Webview | Return loaded block nodes |
| `createSuiteScript` | Webview → Host | Create new `.js` file |
| `suiteScriptCreated` | Host → Webview | Confirm file created |
| `loadSuiteScript` | Webview → Host | Load script content from file |
| `suiteScriptLoaded` | Host → Webview | Return loaded script content |
| `openSuiteScript` | Webview → Host | Open script file in VS Code editor |
| `openSuiteBlock` | Webview → Host | Open block file in new Test Suite panel |

Webview → host requests use `{ command: ... }`. Host → webview responses use
`{ type: ... }` (the webview dispatches on `message.type`), so response messages
must not be sent with a `command` field.

---

## 8. Backward Compatibility

- `storage` defaults to `'inline'` — existing suites work as-is
- `blockRef` only set when `storage === 'external'`
- Inline `script` field still works (existing behavior)
- `scriptRef` keys (not file paths) still resolve from `suite.scripts`
- Mixed inline/external in the same suite
- No migration needed — old and new formats coexist

---

## 9. Key Design Principles

1. **One file per logical unit** (consistent with collections)
2. **Scripts as real files** (syntax highlighting, linting, debugging)
3. **Git-friendly** (surgical diffs, minimal merge conflicts)
4. **Backward compatible** (existing suites keep working)
5. **Progressive enhancement** (opt-in to external files)
6. **Runtime never sees the difference** (external content is materialized inline at execution time)
7. **Load metadata eagerly, load content lazily** (same as collections)
8. **Simple file paths** — just `setup` or `setup.js`, system resolves to `scripts/setup.js`
