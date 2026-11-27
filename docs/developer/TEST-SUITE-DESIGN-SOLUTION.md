# HTTP Forge — Test Suite Design Solution

> **Purpose:** Design solution for improving test suite readability and maintainability.
> **Status:** Historical design. The shipped format is `{suite-id}/suite.json` with
> optional `scripts/` and `blocks/` directories; see
> [TEST-SUITE-INLINE-EXTERNAL-REQUIREMENTS.md](TEST-SUITE-INLINE-EXTERNAL-REQUIREMENTS.md)
> for the current contract.

---

## Problem 1: Scripts Are Unreadable

### Current State
Scripts are escaped JSON strings inside `.suite.json`:
```json
"script": "pm.test('Status 200', () => {\n    pm.response.to.have.status(200);\n});"
```

### Solution: Extend `scriptRef` to Support External Files

The `scriptRef` field already exists on `SuiteScriptNode`. Currently it only resolves from the inline `suite.scripts` record. We extend it to also resolve from external `.js` files.

**On disk:**
```
assets/suites/{suite-id}/
├── {suite-id}.suite.json          ← structure only
└── scripts/
    ├── setup.js                   ← real .js file
    ├── validate-response.js
    └── cleanup.js
```

**suite.json:**
```json
{
  "id": "my-suite",
  "name": "My Suite",
  "scripts": {},                    // empty — scripts are external
  "nodes": [
    {
      "type": "script",
      "name": "Setup",
      "scriptRef": "scripts/setup.js",
      "phase": "pre"
    },
    {
      "type": "script",
      "name": "Validate response",
      "scriptRef": "scripts/validate-response.js",
      "phase": "post"
    }
  ]
}
```

**scripts/setup.js:**
```javascript
pm.variables.set('testId', '123');
pm.environment.set('auth_token', 'Bearer abc');
```

### How `scriptRef` Resolves (Extended)

```
1. If node.script is defined → use inline script (existing)
2. If node.scriptRef is a string:
   a. If contains '/' or ends with '.js' → read from file (NEW)
   b. Otherwise → look up suite.scripts[key] (existing)
3. Otherwise → undefined
```

### On Load
- If `scriptRef` is a file path → read from `suiteDir/{path}`
- If file doesn't exist → fall back to `suite.scripts[key]` (backward compat)

### On Save
- If `scriptRef` is a file path → ensure `scripts/` dir exists, write file
- If `scriptRef` is a key → write inline to `suite.scripts` (existing behavior)

### Backward Compatibility
- Existing suites with inline `script` still work
- Existing `scriptRef` keys still resolve from `suite.scripts`
- New suites can use file paths via `scriptRef`
- Mixed formats coexist (some inline, some external)

### Benefits
- Scripts become real `.js` files with syntax highlighting and linting
- Git diffs are surgical — only changed scripts show up
- Merge conflicts are rare (different files)
- Consistent with collection design (scripts as separate files)
- No migration needed — opt-in to external files

---

## Problem 2: Request Override — Keep As-Is

**Decision:** The request override feature is valuable and stays. The storage mechanism (embedded request files in `suiteDir/{slug}/`) is acceptable.

**Rationale:**
- Overrides enable data-driven testing and edge case testing
- The `resolveRequestEntry()` hydration + `resyncFromCollection()` sync already works well
- "Reset to Collection" provides easy revert
- "Open Original" provides visibility into the source request

No changes needed.

---

## Problem 3: Node Structure Is Hard to Read

### Solution: External Blocks with `storage` Flag

Add a `storage` field to `SuiteBlockNode`:

```typescript
export interface SuiteBlockNode extends SuiteFlowNodeBase {
    type: 'block';
    name: string;
    nodes: SuiteFlowNode[];
    /** Storage mode. Default: 'inline'. */
    storage?: 'inline' | 'external';
    /** External file reference (only when storage === 'external'). */
    blockRef?: string;
}
```

### On Disk

```
assets/suites/
├── main-suite.suite.json              ← parent suite
└── main-suite/
    ├── blocks/
    │   ├── auth-flow.block.json       ← external block
    │   └── checkout.block.json         ← external block
    └── scripts/
        └── setup.js
```

**main-suite.suite.json (external blocks):**
```json
{
  "id": "main-suite",
  "name": "Main Suite",
  "nodes": [
    {
      "type": "block",
      "name": "Auth Flow",
      "storage": "external",
      "blockRef": "blocks/auth-flow.block.json",
      "enabled": true
    },
    {
      "type": "block",
      "name": "Checkout",
      "storage": "external",
      "blockRef": "blocks/checkout.block.json",
      "enabled": true
    }
  ]
}
```

**auth-flow.block.json:**
```json
{
  "id": "auth-flow",
  "name": "Auth Flow",
  "nodes": [
    { "type": "request", "name": "Login", ... },
    { "type": "request", "name": "Get Profile", ... }
  ]
}
```

**main-suite.suite.json (inline blocks — default):**
```json
{
  "id": "main-suite",
  "name": "Main Suite",
  "nodes": [
    {
      "type": "block",
      "name": "Auth Flow",
      "storage": "inline",
      "nodes": [
        { "type": "request", "name": "Login", ... },
        { "type": "request", "name": "Get Profile", ... }
      ],
      "enabled": true
    }
  ]
}
```

### On Load

`loadSuites()` resolves external blocks and inlines them:

```typescript
const suite: TestSuite = {
    ...
    nodes: raw.nodes.map(node => {
        if (node.type === 'block' && node.storage === 'external' && node.blockRef) {
            const blockFile = path.join(suiteDir, node.blockRef);
            const blockData = JSON.parse(fs.readFileSync(blockFile, 'utf-8'));
            return { ...node, nodes: blockData.nodes };
        }
        return node;
    }),
    ...
};
```

**Result in memory:** Block node with inline nodes. The runtime sees the same structure either way.

### On Save

`saveSuiteToDisk()` handles the storage flag:

```typescript
for (const node of suite.nodes) {
    if (node.type === 'block') {
        if (node.storage === 'external') {
            // Write block to external file
            const blockFile = path.join(suiteDir, node.blockRef);
            fs.mkdirSync(path.dirname(blockFile), { recursive: true });
            fs.writeFileSync(blockFile, JSON.stringify({ id: node.name, name: node.name, nodes: node.nodes }, null, 2));
            node.nodes = [];  // Clear inline (resolved on load)
        } else {
            // Ensure inline (remove external file if switching from external)
            if (node.blockRef) {
                const blockFile = path.join(suiteDir, node.blockRef);
                if (fs.existsSync(blockFile)) fs.unlinkSync(blockFile);
                node.blockRef = undefined;
            }
            // nodes stays inline
        }
    }
}
```

### Toggle in Test Suite Panel

In the flow editor, each block node has a storage toggle:

```
┌─ Block: Auth Flow ──────────────────────┐
│  Storage: [Inline ▼] [External]          │
│  ┌─ Request: Login ──────────────────┐  │
│  │  ...                              │  │
│  └───────────────────────────────────┘  │
│  ┌─ Request: Get Profile ────────────┐  │
│  │  ...                              │  │
│  └───────────────────────────────────┘  │
└─────────────────────────────────────────┘
```

When toggled:
1. Update `node.storage` and `node.blockRef`
2. Call `updateSuite()` → `saveSuiteToDisk()` handles file creation/deletion
3. Tree view refreshes

### Backward Compatibility
- `storage` defaults to `'inline'` — existing suites work as-is
- `blockRef` is only set when `storage === 'external'`
- On load, external blocks are resolved and inlined
- No migration needed — old and new formats coexist

---

## Implementation Priority

| Phase | Change | Effort | Impact |
|---|---|---|---|
| 1 | Extend `scriptRef` to support file paths | Low | High |
| 2 | Write suite scripts to `suiteDir/scripts/` on save | Low | High |
| 3 | Read suite scripts from files on load | Low | High |
| 4 | Add `storage` flag to `SuiteBlockNode` | Low | Medium |
| 5 | Load/save external blocks in `loadSuites`/`saveSuiteToDisk` | Medium | Medium |
| 6 | Toggle UI in test suite panel | Medium | Medium |
| 7 | Auto-create `scripts/` and `blocks/` dirs on suite creation | Low | Low |

### Key Design Principles

1. **One file per logical unit** (consistent with collections)
2. **Scripts as real files** (syntax highlighting, linting, debugging)
3. **Git-friendly** (surgical diffs, minimal merge conflicts)
4. **Backward compatible** (existing suites keep working)
5. **Progressive enhancement** (opt-in to external files)
6. **Runtime never sees the difference** (always inline on load)

### What Stays the Same

- MCP tools (`run_suite`, `get_suite`, etc.) — no API changes
- CLI commands (`http-forge run suite`) — no changes
- Webview panel — loads suite from file, resolves refs
- Test execution — scripts/blocks loaded from file or inline (same runtime)
- `phase` field — still needed for pre/post distinction
- Request override feature — unchanged

---

## Problem 4: Lazy Loading for Scripts and Blocks

### Decision: Load Metadata Eagerly, Content Lazily

Following the collection optimization pattern, external scripts and blocks are **not loaded on startup**. They are loaded on demand.

### Scripts

| Aspect | Strategy |
|---|---|
| **On load** | Store `scriptRef` as file path — no file reads |
| **On execution** | Read from disk on first access (with cache) |
| **On edit** | Load from disk on demand via message |
| **Cache** | Read-once, invalidated by `fs.watch` |
| **Memory** | Only executed scripts consume memory |

### Blocks

| Aspect | Strategy |
|---|---|
| **On load** | Store `storage`/`blockRef` — no file reads, `nodes` empty |
| **On expand** | Read from disk on first expand (with cache) |
| **On collapse** | Keep in memory (no re-read) |
| **On file change** | Cache invalidated, re-loads on next expand |
| **Memory** | Only expanded blocks consume memory |

### Tree View Behavior

```
Collapsed (external) → no disk read → shows name + [external] badge
Expanded (external)  → disk read (once) → shows child nodes
Collapsed again      → no disk read → nodes retained in memory
File changed         → cache invalidated → re-loads on next expand
```

### Design Principle

> **Load metadata eagerly, load content lazily.**

This is the same principle already used for:
- Request bodies (`body.json` loaded on demand)
- Request scripts (`findRequest` re-reads from disk)
- Collection cache (metadata only, scripts not cached)
- Suite request hydration (`resolveRequestEntry` loads on demand)

### Backward Compatibility
- Inline blocks/scripts: loaded as before (no lazy loading needed)
- External blocks/scripts: loaded lazily on expand/execution
- Old suites: all inline, no lazy loading
- Mixed: each block/script handled independently
