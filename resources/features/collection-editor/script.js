/**
 * Collection Editor Script
 * 
 * Handles UI interactions for the collection editor webview.
 */

const vscode = acquireVsCodeApi();
let collection = null;
let collectionVariables = {};
let collectionRuntimeVariables = {};
// Live state object shared with the template completion provider so variables
// loaded after the editor is created are reflected in suggestions.
const completionState = { resolvedEnvironment: null, globalVariables: {}, collectionVariables: {} };
let preRequestEditor = null;
let postResponseEditor = null;
let isDirty = false;
let monacoReady = false;
let completionsRegistered = false;

// Determine VS Code theme
function getMonacoTheme() {
    const body = document.body;
    if (body.getAttribute('data-vscode-theme-kind') === 'vscode-light') {
        return 'vs';
    }
    return 'vs-dark';
}

// Set up tab switching immediately (doesn't depend on Monaco)
function setupTabs() {
    // Main tabs switching
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
            const tabName = tab.dataset.tab;
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById('tab-' + tabName).classList.add('active');

            // Trigger layout refresh for editors when Scripts tab becomes visible
            if (tabName === 'scripts') {
                setTimeout(() => {
                    if (preRequestEditor) preRequestEditor.layout();
                    if (postResponseEditor) postResponseEditor.layout();
                }, 50);
            }
        });
    });

    // Script tabs switching
    document.querySelectorAll('.script-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            const scriptTab = tab.dataset.scriptTab;
            document.querySelectorAll('.script-tab').forEach(t => {
                t.classList.remove('active');
                t.setAttribute('aria-selected', 'false');
            });
            document.querySelectorAll('.script-tab-panel').forEach(p => p.classList.remove('active'));
            tab.classList.add('active');
            tab.setAttribute('aria-selected', 'true');
            document.getElementById(scriptTab + '-script-panel').classList.add('active');

            // Trigger layout refresh for visible editor
            setTimeout(() => {
                if (scriptTab === 'pre-request' && preRequestEditor) {
                    preRequestEditor.layout();
                } else if (scriptTab === 'post-response' && postResponseEditor) {
                    postResponseEditor.layout();
                }
            }, 50);
        });
    });
}

// Set up other event listeners
function setupEventListeners() {
    document.getElementById('add-variable-btn')?.addEventListener('click', () => {
        addVariableRow();
        markDirty();
    });

    document.querySelectorAll('.auth-type-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const authType = btn.dataset.auth;
            document.querySelectorAll('.auth-type-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderAuthConfig(authType);
            markDirty();
        });
    });

    // Save
    document.getElementById('btn-save')?.addEventListener('click', () => {
        const data = collectFormData();
        vscode.postMessage({ type: 'save', collection: data });
    });

    // Reset
    document.getElementById('btn-reset')?.addEventListener('click', () => {
        if (isDirty && !confirm('Discard unsaved changes?')) return;
        vscode.postMessage({ type: 'ready' }); // Re-fetch data
    });

    // Close button with unsaved-changes confirmation
    document.getElementById('btn-close')?.addEventListener('click', () => {
        if (!isDirty) {
            vscode.postMessage({ type: 'close' });
            return;
        }
        document.getElementById('unsaved-modal')?.classList.remove('hidden');
    });

    // Modal: Save
    document.getElementById('modal-save')?.addEventListener('click', () => {
        const data = collectFormData();
        vscode.postMessage({ type: 'save', collection: data });
        // Close after save completes (handled by saveSuccess)
        const handler = (event) => {
            if (event.data?.type === 'saveSuccess') {
                window.removeEventListener('message', handler);
                vscode.postMessage({ type: 'close' });
            }
        };
        window.addEventListener('message', handler);
        document.getElementById('unsaved-modal')?.classList.add('hidden');
    });

    // Modal: Discard
    document.getElementById('modal-discard')?.addEventListener('click', () => {
        document.getElementById('unsaved-modal')?.classList.add('hidden');
        vscode.postMessage({ type: 'close' });
    });

    // Modal: Cancel
    document.getElementById('modal-cancel')?.addEventListener('click', () => {
        document.getElementById('unsaved-modal')?.classList.add('hidden');
    });

    // Prevent accidental data loss on window close (X button)
    window.addEventListener('beforeunload', (e) => {
        if (isDirty) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    // Name change handler
    document.getElementById('collection-name')?.addEventListener('input', markDirty);
    document.getElementById('collection-description')?.addEventListener('input', markDirty);

    // Env suggest overlay
    document.getElementById('env-suggest-btn')?.addEventListener('click', openEnvSuggestOverlay);
    document.getElementById('env-suggest-close')?.addEventListener('click', closeEnvSuggestOverlay);
    document.getElementById('env-suggest-cancel')?.addEventListener('click', closeEnvSuggestOverlay);
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    setupTabs();
    setupEventListeners();
    
    // Initialize Monaco using shared monaco-viewer.js
    if (typeof MonacoViewer !== 'undefined') {
        MonacoViewer.loadMonaco().then(() => {
            monacoReady = true;
            initEditors();
            // Request initial data from extension
            vscode.postMessage({ type: 'ready' });
        }).catch(err => {
            console.error('Monaco editor failed to load:', err);
            // Still request data even if Monaco fails
            vscode.postMessage({ type: 'ready' });
        });
    } else {
        console.warn('MonacoViewer not available');
        vscode.postMessage({ type: 'ready' });
    }
});

function initEditors() {
    const editorOptions = {
        language: 'javascript',
        theme: getMonacoTheme(),
        minimap: { enabled: false },
        lineNumbers: 'on',
        scrollBeyondLastLine: false,
        automaticLayout: true,
        fontSize: 13,
        tabSize: 2,
        wordWrap: 'on',
        fixedOverflowWidgets: true
    };

    const preRequestContainer = document.getElementById('pre-request-editor');
    const postResponseContainer = document.getElementById('post-response-editor');

    // Get initial values from collection if already loaded
    const preScript = collection?.scripts?.preRequest || '// Pre-request script runs before every request\n';
    const postScript = collection?.scripts?.postResponse || '// Post-response script runs after every request\n';

    if (preRequestContainer && typeof monaco !== 'undefined') {
        preRequestEditor = monaco.editor.create(preRequestContainer, {
            ...editorOptions,
            value: preScript
        });
        preRequestEditor.onDidChangeModelContent(() => markDirty());
    }

    if (postResponseContainer && typeof monaco !== 'undefined') {
        postResponseEditor = monaco.editor.create(postResponseContainer, {
            ...editorOptions,
            value: postScript
        });
        postResponseEditor.onDidChangeModelContent(() => markDirty());
    }

    if (!window.__httpForgeJsFormatterRegistered && typeof monaco !== 'undefined' && monaco.languages?.registerDocumentFormattingEditProvider) {
        window.__httpForgeJsFormatterRegistered = true;
        monaco.languages.registerDocumentFormattingEditProvider('javascript', {
            async provideDocumentFormattingEdits(model) {
                const requestId = `fmt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
                const code = model.getValue();
                return new Promise((resolve) => {
                    const timeout = setTimeout(() => resolve([]), 5000);
                    const handler = (event) => {
                        if (event.data?.type === 'formatResult' && event.data.requestId === requestId) {
                            clearTimeout(timeout);
                            window.removeEventListener('message', handler);
                            if (typeof event.data.formatted === 'string') {
                                resolve([{ range: model.getFullModelRange(), text: event.data.formatted }]);
                            } else {
                                resolve([]);
                            }
                        }
                    };
                    window.addEventListener('message', handler);
                    vscode.postMessage({ type: 'formatScript', requestId, code });
                });
            },
        });
    }

    setTimeout(registerCompletions, 0);
}

function registerCompletions() {
    if (completionsRegistered || typeof monaco === 'undefined') return;
    let registered = false;
    if (typeof window.registerHttpForgeScriptCompletions === 'function') {
        window.registerHttpForgeScriptCompletions();
        registered = true;
    }
    if (typeof window.registerHttpForgeTemplateCompletionProviders === 'function') {
        window.registerHttpForgeTemplateCompletionProviders(completionState);
        registered = true;
    }
    if (registered) completionsRegistered = true;
}

function markDirty() {
    isDirty = true;
}

// Message handler
window.addEventListener('message', event => {
    const message = event.data;
    switch (message.type) {
        case 'init':
            collection = message.collection;
            collectionVariables = collection?.variables || {};
            completionState.collectionVariables = collectionVariables;
            completionState.resolvedEnvironment = message.resolvedEnvironment || null;
            completionState.globalVariables = message.globalVariables || {};
            collectionRuntimeVariables = message.runtimeVariables || {};
            registerCompletions();
            renderCollection();
            break;
        case 'saveSuccess':
            showStatus('Collection saved successfully', 'success');
            isDirty = false;
            break;
        case 'saveError':
            showStatus('Failed to save: ' + message.error, 'error');
            break;
        case 'envScanResult':
            handleEnvScanResult(message);
            break;
        case 'envApplyResult':
            handleEnvApplyResult(message);
            break;
    }
});

function renderCollection() {
    if (!collection) {
        console.error('No collection data to render');
        return;
    }

    // Name
    const nameInput = document.getElementById('collection-name');
    if (nameInput) {
        nameInput.value = collection.name || '';
    }

    // Description
    const descInput = document.getElementById('collection-description');
    if (descInput) {
        descInput.value = collection.description || '';
    }

    // Stats
    const stats = countItems(collection.items || []);
    const statRequests = document.getElementById('stat-requests');
    const statFolders = document.getElementById('stat-folders');
    const statVariables = document.getElementById('stat-variables');
    
    if (statRequests) statRequests.textContent = stats.requests;
    if (statFolders) statFolders.textContent = stats.folders;
    if (statVariables) statVariables.textContent = Object.keys(collection.variables || {}).length;

    // Variables
    renderVariables();

    // Auth
    renderAuth();

    // Scripts - only update if editors exist and have different content
    if (preRequestEditor) {
        const preScript = collection.scripts?.preRequest || '';
        if (preRequestEditor.getValue() !== preScript) {
            preRequestEditor.setValue(preScript);
        }
    }
    if (postResponseEditor) {
        const postScript = collection.scripts?.postResponse || '';
        if (postResponseEditor.getValue() !== postScript) {
            postResponseEditor.setValue(postScript);
        }
    }

    isDirty = false;
}

function countItems(items) {
    let requests = 0;
    let folders = 0;
    for (const item of items) {
        if (item.type === 'folder') {
            folders++;
            const sub = countItems(item.items || []);
            requests += sub.requests;
            folders += sub.folders;
        } else if (item.type === 'request') {
            requests++;
        }
    }
    return { requests, folders };
}

function renderVariables() {
    const tbody = document.getElementById('variables-body');
    if (!tbody) return;
    
    tbody.innerHTML = '';

    const variables = collection.variables || {};
    const runtimeValues = collectionRuntimeVariables || {};
    for (const [key, value] of Object.entries(variables)) {
        addVariableRow(key, String(value), runtimeValues[key] ? String(runtimeValues[key]) : '');
    }
    // Runtime-only collection variables (script-added)
    for (const [key, value] of Object.entries(runtimeValues)) {
        if (!Object.prototype.hasOwnProperty.call(variables, key)) {
            addVariableRow(key, '', String(value));
        }
    }
}

function addVariableRow(key = '', value = '', runtimeValue = '') {
    const tbody = document.getElementById('variables-body');
    if (!tbody) return;
    
    const tr = document.createElement('tr');
    tr.innerHTML = 
        '<td><input type="text" class="var-key" value="' + escapeHtml(key) + '" placeholder="Variable name"></td>' +
        '<td><input type="text" class="var-value" value="' + escapeHtml(value) + '" placeholder="Initial value"></td>' +
        '<td><input type="text" class="var-runtime" value="' + escapeHtml(runtimeValue) + '" placeholder="Current value"></td>' +
        '<td class="actions">' +
            '<button class="btn-icon btn-danger delete-var-btn" title="Delete">×</button>' +
        '</td>';
    
    tr.querySelector('.delete-var-btn').addEventListener('click', () => {
        tr.remove();
        markDirty();
    });
    tr.querySelectorAll('input').forEach(input => {
        input.addEventListener('input', markDirty);
    });
    tbody.appendChild(tr);
}

// Auth rendering
function renderAuth() {
    const authType = collection.auth?.type || 'none';
    document.querySelectorAll('.auth-type-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.auth === authType);
    });
    renderAuthConfig(authType);
}

function renderAuthConfig(authType) {
    const container = document.getElementById('auth-config');
    if (!container) return;
    
    const auth = collection?.auth || {};

    switch (authType) {
        case 'none':
            container.innerHTML = '<p style="color: var(--text-secondary);">No authentication will be used for requests in this collection.</p>';
            break;
        case 'inherit':
            container.innerHTML = '<p style="color: var(--text-secondary);">Requests will inherit authentication from the parent.</p>';
            break;
        case 'bearer':
            container.innerHTML = 
                '<div class="form-group">' +
                    '<label>Token</label>' +
                    '<input type="text" id="auth-bearer-token" value="' + escapeHtml(auth.token || '') + '" placeholder="Enter bearer token or {{variable}}">' +
                '</div>';
            document.getElementById('auth-bearer-token')?.addEventListener('input', markDirty);
            break;
        case 'basic':
            container.innerHTML = 
                '<div class="form-group">' +
                    '<label>Username</label>' +
                    '<input type="text" id="auth-basic-username" value="' + escapeHtml(auth.username || '') + '" placeholder="Username">' +
                '</div>' +
                '<div class="form-group">' +
                    '<label>Password</label>' +
                    '<input type="password" id="auth-basic-password" value="' + escapeHtml(auth.password || '') + '" placeholder="Password">' +
                '</div>';
            document.getElementById('auth-basic-username')?.addEventListener('input', markDirty);
            document.getElementById('auth-basic-password')?.addEventListener('input', markDirty);
            break;
        case 'apikey':
            container.innerHTML = 
                '<div class="form-group">' +
                    '<label>Key</label>' +
                    '<input type="text" id="auth-apikey-key" value="' + escapeHtml(auth.key || '') + '" placeholder="Header name (e.g., X-API-Key)">' +
                '</div>' +
                '<div class="form-group">' +
                    '<label>Value</label>' +
                    '<input type="text" id="auth-apikey-value" value="' + escapeHtml(auth.value || '') + '" placeholder="API key value">' +
                '</div>' +
                '<div class="form-group">' +
                    '<label>Add to</label>' +
                    '<select id="auth-apikey-in">' +
                        '<option value="header"' + (auth.in === 'header' ? ' selected' : '') + '>Header</option>' +
                        '<option value="query"' + (auth.in === 'query' ? ' selected' : '') + '>Query Params</option>' +
                    '</select>' +
                '</div>';
            document.getElementById('auth-apikey-key')?.addEventListener('input', markDirty);
            document.getElementById('auth-apikey-value')?.addEventListener('input', markDirty);
            document.getElementById('auth-apikey-in')?.addEventListener('change', markDirty);
            break;
    }
}

// Collect form data
function collectFormData() {
    // Variables
    const variables = {};
    const runtimeVariables = {};
    document.querySelectorAll('#variables-body tr').forEach(row => {
        const key = row.querySelector('.var-key')?.value?.trim();
        const value = row.querySelector('.var-value')?.value || '';
        const runtimeValue = row.querySelector('.var-runtime')?.value || '';
        if (key) {
            variables[key] = value;
            if (runtimeValue !== '') runtimeVariables[key] = runtimeValue;
        }
    });

    // Auth
    const activeAuthBtn = document.querySelector('.auth-type-btn.active');
    const authType = activeAuthBtn?.dataset.auth || 'none';
    let auth = { type: authType };

    switch (authType) {
        case 'bearer':
            auth.token = document.getElementById('auth-bearer-token')?.value || '';
            break;
        case 'basic':
            auth.username = document.getElementById('auth-basic-username')?.value || '';
            auth.password = document.getElementById('auth-basic-password')?.value || '';
            break;
        case 'apikey':
            auth.key = document.getElementById('auth-apikey-key')?.value || '';
            auth.value = document.getElementById('auth-apikey-value')?.value || '';
            auth.in = document.getElementById('auth-apikey-in')?.value || 'header';
            break;
    }

    // Scripts
    const scripts = {
        preRequest: preRequestEditor?.getValue() || '',
        postResponse: postResponseEditor?.getValue() || ''
    };

    return {
        name: document.getElementById('collection-name')?.value?.trim() || '',
        description: document.getElementById('collection-description')?.value?.trim() || '',
        variables,
        runtimeVariables,
        auth,
        scripts
    };
}

function showStatus(message, type) {
    const el = document.getElementById('status-message');
    if (!el) return;
    
    el.textContent = message;
    el.className = 'status-message ' + type;
    setTimeout(() => {
        el.className = 'status-message';
    }, 3000);
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// ── Env Suggest Overlay ────────────────────────────────────────────────────

let _envSuggestions = [];

function closeEnvSuggestOverlay() {
    document.getElementById('env-suggest-overlay')?.classList.add('hidden');
}

function openEnvSuggestOverlay() {
    const loading  = document.getElementById('env-suggest-loading');
    const list     = document.getElementById('env-suggest-list');
    const empty    = document.getElementById('env-suggest-empty');
    const errEl    = document.getElementById('env-suggest-error');
    const footer   = document.getElementById('env-suggest-footer');
    const collName = document.getElementById('env-suggest-collection-name');

    if (loading) loading.classList.remove('hidden');
    if (list)    { list.innerHTML = ''; list.classList.add('hidden'); }
    if (empty)   empty.classList.add('hidden');
    if (errEl)   { errEl.textContent = ''; errEl.classList.add('hidden'); }
    if (footer)  footer.classList.add('hidden');
    if (collName) collName.textContent = '';
    _envSuggestions = [];

    document.getElementById('env-suggest-overlay')?.classList.remove('hidden');
    vscode.postMessage({ type: 'scanCollectionForEnv' });
}

function handleEnvScanResult(msg) {
    const loading  = document.getElementById('env-suggest-loading');
    const list     = document.getElementById('env-suggest-list');
    const empty    = document.getElementById('env-suggest-empty');
    const errEl    = document.getElementById('env-suggest-error');
    const footer   = document.getElementById('env-suggest-footer');
    const collName = document.getElementById('env-suggest-collection-name');

    if (loading) loading.classList.add('hidden');
    if (msg.collectionName && collName) collName.textContent = msg.collectionName;

    if (msg.error) {
        if (errEl) { errEl.textContent = `⚠ ${msg.error}`; errEl.classList.remove('hidden'); }
        return;
    }

    const suggestions = msg.suggestions || [];
    if (suggestions.length === 0) {
        if (empty) empty.classList.remove('hidden');
        return;
    }

    if (list) {
        list.innerHTML = suggestions.map((s, i) => {
            const occ = s.occurrences || [];
            const occSummary = occ.length === 1
                ? `1 occurrence: ${escapeHtml(occ[0].requestName)} (${escapeHtml(occ[0].field)})`
                : `${occ.length} occurrences: ` + occ.slice(0, 3).map(o => escapeHtml(o.requestName)).join(', ') + (occ.length > 3 ? '…' : '');
            return `<div class="env-suggest-item" data-index="${i}">
                <label class="env-suggest-check">
                    <input type="checkbox" data-index="${i}" checked>
                    <div class="env-suggest-info">
                        <div class="env-suggest-value-row">
                            <code class="env-suggest-hardcoded">${escapeHtml(s.value)}</code>
                            <span class="env-suggest-arrow">→</span>
                            <span class="env-suggest-brace">{{</span><input
                                class="env-suggest-name-input"
                                type="text"
                                data-index="${i}"
                                value="${escapeHtml(s.varName)}"
                                spellcheck="false"
                            ><span class="env-suggest-brace">}}</span>
                        </div>
                        <div class="env-suggest-occurrences">${occSummary}</div>
                        <div class="env-suggest-reason">${escapeHtml(s.reason || '')}</div>
                    </div>
                </label>
            </div>`;
        }).join('');
        list.classList.remove('hidden');
    }

    if (footer) footer.classList.remove('hidden');
    _envSuggestions = suggestions;

    document.getElementById('env-suggest-select-all')?.addEventListener('click', () => {
        list?.querySelectorAll('input[type=checkbox]').forEach(cb => (cb.checked = true));
    });
    document.getElementById('env-suggest-deselect-all')?.addEventListener('click', () => {
        list?.querySelectorAll('input[type=checkbox]').forEach(cb => (cb.checked = false));
    });

    const applyBtn = document.getElementById('env-suggest-apply');
    if (applyBtn) {
        applyBtn.onclick = () => {
            const selected = [];
            list?.querySelectorAll('input[type=checkbox]').forEach(cb => {
                if (cb.checked) {
                    const idx = parseInt(cb.dataset.index);
                    const sugg = _envSuggestions[idx];
                    const nameInput = list.querySelector(`.env-suggest-name-input[data-index="${idx}"]`);
                    const varName = nameInput?.value?.trim() || sugg.varName;
                    selected.push({ value: sugg.value, varName });
                }
            });
            if (selected.length === 0) return;
            applyBtn.disabled = true;
            applyBtn.textContent = '⏳ Applying…';
            vscode.postMessage({ type: 'applyEnvSuggestions', selected });
        };
    }
}

function handleEnvApplyResult(msg) {
    const applyBtn = document.getElementById('env-suggest-apply');
    if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = '✓ Apply Selected'; }
    if (msg.error) {
        showStatus(msg.error, 'error');
        return;
    }
    closeEnvSuggestOverlay();
}
