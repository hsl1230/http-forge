/**
 * Monaco Editors Manager Module
 * Single Responsibility: Initialize and manage Monaco editor instances
 * 
 * Follows:
 * - SRP: Only handles Monaco editor lifecycle
 * - OCP: Editor configurations can be extended via options
 * - DIP: Uses callback pattern for state updates
 */

import { registerGraphQLLanguage } from '../../../shared/graphql-language.js';
import { registerScriptCompletionProviders } from './script-completion-provider.js';
import { registerTemplateCompletionProviders } from './template-completion-provider.js';

// ─── AI inline completion (ghost text) ────────────────────────────────────────
// The extension host answers `aiCompleteScript` auto requests with an
// `aiInlineCompletion` message carrying the same requestId. One window-level
// listener resolves the pending provider promise.
let _aiCompletionSettings = { enabled: false, triggerMode: 'debounced' };
const _pendingInlineCompletions = new Map();
let _inlineCompletionListenerAttached = false;

function _attachInlineCompletionListener() {
    if (_inlineCompletionListenerAttached || typeof window === 'undefined') return;
    _inlineCompletionListenerAttached = true;
    window.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || msg.type !== 'aiInlineCompletion') return;
        const resolve = _pendingInlineCompletions.get(msg.requestId);
        if (!resolve) return;
        _pendingInlineCompletions.delete(msg.requestId);
        resolve(typeof msg.completion === 'string' ? msg.completion : '');
    });
}

/**
 * Default editor configuration
 */
const DEFAULT_EDITOR_CONFIG = {
    theme: 'vs-dark',
    minimap: { enabled: false },
    automaticLayout: true,
    scrollBeyondLastLine: false,
    lineNumbers: 'on',
    fontSize: 13
};

/**
 * Safely set editor value with type coercion
 * Monaco's setValue() strictly requires a string - passing undefined/null/objects will crash
 * This is exported so other modules can use it
 * @param {Object} editor - Monaco editor instance
 * @param {string} value - Value to set
 */
function safeSetEditorValue(editor, value) {
    if (!editor) return;

    // Monaco setValue() requires a string - coerce any value to string
    const stringValue = value == null ? '' : String(value);
    editor.setValue(stringValue);
}

/**
 * Create a Monaco editors manager instance
 * @param {Object} options
 * @param {Object} options.elements - DOM elements containing editor containers
 * @param {Object} options.state - Application state
 * @param {Function} options.onBodyChange - Callback when body content changes
 * @param {Function} options.onScriptChange - Callback when script content changes
 * @param {Function} options.getDefaultPreRequestScript - Function to get default pre-request script
 * @param {Function} options.getDefaultPostResponseScript - Function to get default post-response script
 * @returns {Object} Editors manager interface
 */
function createMonacoEditorsManager({
    elements,
    state,
    onBodyChange,
    onScriptChange,
    onWsMessageChange,
    onOpenModule,
    onAiComplete,
    getDefaultPreRequestScript,
    getDefaultPostResponseScript,
    globalsTypes
}) {
    // Store globals types for Monaco IntelliSense (may be set later via setGlobalsTypes)
    let _globalsTypes = globalsTypes || '';
    // Editor instances
    let requestBodyEditor = null;
    let wsMessageEditor = null;
    let responseBodyEditor = null;
    let preRequestScriptEditor = null;
    let postResponseScriptEditor = null;
    let graphqlQueryEditor = null;
    let graphqlVariablesEditor = null;

    // Pending data to apply once editors are ready
    let pendingBodyData = null;
    let pendingScripts = null;

    // Ready state
    let isReady = false;
    let onReadyCallbacks = [];

    // AI inline completion state (per manager instance)
    let inlineProviderRegistered = false;

    /**
     * Register the Monaco inline completion provider once the script editors
     * exist and the setting is enabled. No-op otherwise.
     */
    function registerInlineCompletionProviderIfEnabled() {
        if (inlineProviderRegistered || !_aiCompletionSettings.enabled) return;
        if (!preRequestScriptEditor || !postResponseScriptEditor) return;
        if (typeof monaco === 'undefined' || !monaco.languages?.registerInlineCompletionsProvider) return;

        inlineProviderRegistered = true;
        _attachInlineCompletionListener();

        monaco.languages.registerInlineCompletionsProvider('javascript', {
            provideInlineCompletionItems(model, position, context, token) {
                const settings = _aiCompletionSettings;
                if (!settings || !settings.enabled) return { items: [] };
                const isPre = preRequestScriptEditor && model === preRequestScriptEditor.getModel();
                const isPost = postResponseScriptEditor && model === postResponseScriptEditor.getModel();
                if (!isPre && !isPost) return { items: [] };
                // Manual mode relies on the explicit "AI Complete" action.
                if (settings.triggerMode === 'manual') return { items: [] };

                const scriptType = isPre ? 'preRequest' : 'postResponse';
                const content = model.getValue();
                const cursorLine = position.lineNumber;
                const requestId = `inline-${Date.now()}-${Math.random().toString(36).slice(2)}`;
                const delay = settings.triggerMode === 'aggressive' ? 0 : 300;

                return new Promise((resolve) => {
                    const finishEmpty = () => resolve({ items: [] });
                    const timer = setTimeout(() => {
                        if (token && token.isCancellationRequested) return finishEmpty();
                        _pendingInlineCompletions.set(requestId, (text) => {
                            if ((token && token.isCancellationRequested) || !text) return finishEmpty();
                            resolve({
                                items: [{
                                    insertText: text,
                                    range: new monaco.Range(
                                        position.lineNumber,
                                        position.column,
                                        position.lineNumber,
                                        position.column,
                                    ),
                                }],
                            });
                        });
                        if (typeof window.vscode?.postMessage === 'function') {
                            window.vscode.postMessage({
                                command: 'aiCompleteScript',
                                scriptType,
                                content,
                                cursorLine,
                                auto: true,
                                requestId,
                            });
                        } else {
                            _pendingInlineCompletions.delete(requestId);
                            return finishEmpty();
                        }
                        setTimeout(() => {
                            if (_pendingInlineCompletions.has(requestId)) {
                                _pendingInlineCompletions.delete(requestId);
                                finishEmpty();
                            }
                        }, 8000);
                    }, delay);

                    if (token && typeof token.onCancellationRequested === 'function') {
                        token.onCancellationRequested(() => {
                            clearTimeout(timer);
                            _pendingInlineCompletions.delete(requestId);
                            finishEmpty();
                        });
                    }
                });
            },
        });
    }

    /** Apply the host-provided auto-complete settings; registers on first enable. */
    function setAiCompletionSettings(settings) {
        if (!settings || typeof settings !== 'object') return;
        _aiCompletionSettings = {
            enabled: settings.enabled === true,
            triggerMode: typeof settings.triggerMode === 'string' ? settings.triggerMode : 'debounced',
        };
        registerInlineCompletionProviderIfEnabled();
    }

    /**
     * Wait for Monaco to be available and create editors
     */
    function initialize() {
        const isMonacoReady = () => {
            return typeof monaco !== 'undefined' &&
                monaco.editor &&
                typeof monaco.editor.create === 'function';
        };

        const MAX_RETRIES = 50;  // 5 seconds max wait
        let retryCount = 0;

        const waitForMonaco = () => {
            if (isMonacoReady()) {
                createEditors();
            } else if (retryCount++ < MAX_RETRIES) {
                setTimeout(waitForMonaco, 100);
            } else {
                console.error('[MonacoEditorsManager] Monaco failed to load after 5 seconds');
            }
        };

        if (typeof MonacoViewer !== 'undefined' && MonacoViewer.whenMonacoReady) {
            // MonacoViewer.whenMonacoReady should guarantee Monaco is ready,
            // but add a safety check just in case
            MonacoViewer.whenMonacoReady(() => {
                if (isMonacoReady()) {
                    createEditors();
                } else {
                    // Monaco not fully ready yet, poll for it
                    waitForMonaco();
                }
            });
        } else {
            waitForMonaco();
        }
    }

    let createEditorRetries = 0;
    const MAX_CREATE_RETRIES = 10;

    // Mustache decorations state
    const mustacheDecorationIdsByModel = new Map();
    const modelsWithDisposeAttached = new WeakSet();

    function ensureMustacheStyles() {
        if (typeof document === 'undefined') return;
        if (document.getElementById('hf-mustache-styles')) return;
        const style = document.createElement('style');
        style.id = 'hf-mustache-styles';
        style.textContent = `
            .hf-mustache-variable { color: #d19a66 !important; font-weight: 600; }
            .hf-mustache-section { color: #61afef !important; font-weight: 700; }
            .hf-mustache-section-end { color: #61afef !important; font-weight: 700; opacity: 0.9; }
            .hf-mustache-inverse { color: #61afef !important; font-weight: 700; }
            .hf-mustache-comment { color: #5c6370 !important; font-style: italic; }
            .hf-mustache-partial { color: #98c379 !important; }
            .hf-mustache-unescaped { color: #e06c75 !important; font-weight: 600; }
        `;
        document.head.appendChild(style);
    }

    function applyMustacheDecorations(editor) {
        if (!editor) return;
        ensureMustacheStyles();
        const model = editor.getModel();
        if (!model) return;

        const text = model.getValue();
        const newDecorations = [];
        // Match Mustache expressions including triple-stache {{{ }}} and normal {{ }} (non-greedy)
        const regex = /{{{[\s\S]*?}}}|{{[\s\S]*?}}/g;
        let match;
        while ((match = regex.exec(text)) !== null) {
            const matched = match[0];
            const startIndex = match.index;
            const endIndex = startIndex + matched.length;
            const startPos = model.getPositionAt(startIndex);
            const endPos = model.getPositionAt(endIndex);

            // Classify Mustache expression type and select a CSS class
            const inner = matched.replace(/^{{{?\s?/, '').replace(/\s?}}}?$/, '').trim();
            let cls = 'hf-mustache-variable';
            if (/^#/.test(inner)) cls = 'hf-mustache-section';
            else if (/^\//.test(inner)) cls = 'hf-mustache-section-end';
            else if (/^\^/.test(inner)) cls = 'hf-mustache-inverse';
            else if (/^!/.test(inner)) cls = 'hf-mustache-comment';
            else if (/^>/.test(inner)) cls = 'hf-mustache-partial';
            else if (/^&/.test(inner) || /^\{/.test(matched)) cls = 'hf-mustache-unescaped';

            newDecorations.push({
                range: new monaco.Range(startPos.lineNumber, startPos.column, endPos.lineNumber, endPos.column),
                options: { inlineClassName: cls }
            });
        }

        const key = model.uri.toString();
        const oldIds = mustacheDecorationIdsByModel.get(key) || [];
        const newIds = editor.deltaDecorations(oldIds, newDecorations);
        mustacheDecorationIdsByModel.set(key, newIds);

        if (!modelsWithDisposeAttached.has(model)) {
            modelsWithDisposeAttached.add(model);
            model.onWillDispose(() => {
                mustacheDecorationIdsByModel.delete(key);
            });
        }
    }

    /**
     * Create all Monaco editor instances
     */
    function createEditors() {
        try {
            // Disable semantic module resolution for script editors. Monaco's
            // JavaScript/TypeScript language service can otherwise try to open
            // relative require() targets as files in the webview, which fails
            // with "The editor could not be opened because the file was not
            // found".
            if (monaco?.languages?.typescript?.javascriptDefaults) {
                monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
                    noSemanticValidation: true,
                    noSyntaxValidation: false,
                    noSuggestionDiagnostics: true
                });
                // Keep HTTP Forge's own completion provider as the source of truth for
                // pm/hf/ctx. Avoid Monaco's default JavaScript library suggestions,
                // which can include members that do not exist on HTTP Forge's runtime
                // response object.
                monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
                    target: monaco.languages.typescript.ScriptTarget.ES2020,
                    module: monaco.languages.typescript.ModuleKind.CommonJS,
                    allowJs: true,
                    noLib: false,
                    strict: false
                });

                // Register HTTP Forge script globals (_ , moment, CryptoJS, etc.)
                // so the Monaco editor provides IntelliSense for them.
                if (_globalsTypes) {
                    try {
                        monaco.languages.typescript.javascriptDefaults.addExtraLib(
                            _globalsTypes,
                            'http-forge-globals.d.ts'
                        );
                    } catch (e) {
                        console.warn('[MonacoEditorsManager] Could not register globals types:', e && e.message);
                    }
                }
            }

            // Double-check Monaco is fully available
            if (typeof monaco === 'undefined' || !monaco.editor || typeof monaco.editor.create !== 'function') {
                console.error('[MonacoEditorsManager] Monaco editor not fully loaded. monaco:', typeof monaco,
                    'monaco.editor:', typeof monaco?.editor,
                    'monaco.editor.create:', typeof monaco?.editor?.create);
                // Retry with limit
                if (createEditorRetries++ < MAX_CREATE_RETRIES) {
                    setTimeout(createEditors, 200);
                } else {
                    console.error('[MonacoEditorsManager] Failed to create editors after max retries');
                }
                return;
            }

            function getRequiredModuleAtPosition(model, position) {
                if (!model || !position) return null;
                const line = model.getLineContent(position.lineNumber);
                const regex = /require\\s*\\(\\s*['\"]([^'\"]+)['\"]\\s*\\)/g;
                let match;
                while ((match = regex.exec(line)) !== null) {
                    const moduleName = match[1];
                    const moduleIndex = line.indexOf(moduleName, match.index);
                    const quoteStart = moduleIndex - 1;
                    const quoteEnd = moduleIndex + moduleName.length + 1;
                    const column = position.column - 1;
                    if (column >= quoteStart && column < quoteEnd) {
                        return moduleName;
                    }
                }
                return null;
            }

            function attachModuleOpener(editor, phase) {
                if (!editor || typeof editor.onMouseDown !== 'function') return;
                editor.onMouseDown((event) => {
                    const moduleName = getRequiredModuleAtPosition(editor.getModel(), event.target?.position);
                    if (!moduleName) return;
                    if (event.event?.preventDefault) event.event.preventDefault();
                    if (event.event?.stopPropagation) event.event.stopPropagation();
                    if (typeof onOpenModule === 'function') {
                        onOpenModule(moduleName, phase);
                    }
                });
            }

            // Request body editor (raw body)
            if (elements.bodyEditor) {
                requestBodyEditor = monaco.editor.create(elements.bodyEditor, {
                    ...DEFAULT_EDITOR_CONFIG,
                    value: '{}',
                    language: 'json'
                });

                requestBodyEditor.onDidChangeModelContent(() => {
                    state.body = requestBodyEditor.getValue();
                    if (onBodyChange) onBodyChange();
                });
                // Update mustache decorations when content or model changes
                requestBodyEditor.onDidChangeModelContent(() => applyMustacheDecorations(requestBodyEditor));
                requestBodyEditor.onDidChangeModel(() => applyMustacheDecorations(requestBodyEditor));
                applyMustacheDecorations(requestBodyEditor);
                // Note: pendingBodyData will be applied after isReady is set
            }

            // GraphQL Query editor
            if (elements.graphqlQueryEditor) {
                graphqlQueryEditor = monaco.editor.create(elements.graphqlQueryEditor, {
                    ...DEFAULT_EDITOR_CONFIG,
                    value: '',
                    language: 'graphql'
                });

                graphqlQueryEditor.onDidChangeModelContent(() => {
                    state.graphql.query = graphqlQueryEditor.getValue();
                    if (onBodyChange) onBodyChange();
                });
            }

            // GraphQL Variables editor
            if (elements.graphqlVariablesEditor) {
                graphqlVariablesEditor = monaco.editor.create(elements.graphqlVariablesEditor, {
                    ...DEFAULT_EDITOR_CONFIG,
                    value: '{\n  \n}',
                    language: 'json'
                });

                graphqlVariablesEditor.onDidChangeModelContent(() => {
                    state.graphql.variables = graphqlVariablesEditor.getValue();
                    if (onBodyChange) onBodyChange();
                });
                graphqlVariablesEditor.onDidChangeModelContent(() => applyMustacheDecorations(graphqlVariablesEditor));
                graphqlVariablesEditor.onDidChangeModel(() => applyMustacheDecorations(graphqlVariablesEditor));
                applyMustacheDecorations(graphqlVariablesEditor);
            }

            // WebSocket message composer editor
            if (elements.wsMessageEditor) {
                wsMessageEditor = monaco.editor.create(elements.wsMessageEditor, {
                    ...DEFAULT_EDITOR_CONFIG,
                    value: elements.wsMessageInput?.value || '',
                    language: 'plaintext',
                    lineNumbers: 'off',
                    minimap: { enabled: false }
                });

                wsMessageEditor.onDidChangeModelContent(() => {
                    if (elements.wsMessageInput) {
                        elements.wsMessageInput.value = wsMessageEditor.getValue();
                    }
                    if (typeof onWsMessageChange === 'function') {
                        onWsMessageChange();
                    }
                });
            }

            // Response body editor
            if (elements.responseBodyEditor) {
                responseBodyEditor = monaco.editor.create(elements.responseBodyEditor, {
                    ...DEFAULT_EDITOR_CONFIG,
                    value: '',
                    language: 'json',
                    readOnly: true
                });
            }

            // Pre-request script editor
            // Start with empty - scripts will be loaded from request data via onReady callbacks
            // Default templates are only shown when user clicks "reset to default" or for new requests
            if (elements.preRequestScriptEditor) {
                preRequestScriptEditor = monaco.editor.create(elements.preRequestScriptEditor, {
                    ...DEFAULT_EDITOR_CONFIG,
                    value: '',
                    language: 'javascript',
                    multiCursorModifier: 'ctrlCmd'
                });

                preRequestScriptEditor.onDidChangeModelContent(() => {
                    state.scripts.preRequest = preRequestScriptEditor.getValue();
                    if (onScriptChange) onScriptChange('preRequest');
                });
                attachModuleOpener(preRequestScriptEditor, 'pre-request');

                if (onAiComplete) {
                    preRequestScriptEditor.addAction({
                        id: 'httpforge.aiComplete',
                        label: 'AI Complete Script',
                        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Space],
                        run: (editor) => {
                            const content = editor.getValue();
                            const position = editor.getPosition();
                            const line = position ? position.lineNumber : 1;
                            onAiComplete('preRequest', content, line);
                        }
                    });
                }
            }

            // Post-response script editor
            // Start with empty - scripts will be loaded from request data via onReady callbacks
            if (elements.postResponseScriptEditor) {
                postResponseScriptEditor = monaco.editor.create(elements.postResponseScriptEditor, {
                    ...DEFAULT_EDITOR_CONFIG,
                    value: '',
                    language: 'javascript',
                    multiCursorModifier: 'ctrlCmd'
                });

                postResponseScriptEditor.onDidChangeModelContent(() => {
                    state.scripts.postResponse = postResponseScriptEditor.getValue();
                    if (onScriptChange) onScriptChange('postResponse');
                });
                attachModuleOpener(postResponseScriptEditor, 'post-response');

                if (onAiComplete) {
                    postResponseScriptEditor.addAction({
                        id: 'httpforge.aiComplete',
                        label: 'AI Complete Script',
                        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Space],
                        run: (editor) => {
                            const content = editor.getValue();
                            const position = editor.getPosition();
                            const line = position ? position.lineNumber : 1;
                            onAiComplete('postResponse', content, line);
                        }
                    });
                }
            }

            // Register a JavaScript formatter so Monaco's "Format Document"
            // command works in inline script editors.
            if (!window.__httpForgeJsFormatterRegistered && monaco?.languages?.registerDocumentFormattingEditProvider) {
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
                                        resolve([{
                                            range: model.getFullModelRange(),
                                            text: event.data.formatted,
                                        }]);
                                    } else {
                                        resolve([]);
                                    }
                                }
                            };
                            window.addEventListener('message', handler);
                            if (window.vscode) {
                                window.vscode.postMessage({ type: 'formatScript', requestId, code });
                            } else {
                                resolve([]);
                            }
                        });
                    },
                });
            }

            // Register GraphQL language (syntax highlighting, brackets, etc.)
            registerGraphQLLanguage(monaco);

            // Register completion providers (IntelliSense for {{ }} templates + hf/pm/ctx script API)
            registerTemplateCompletionProviders(state);
            if (typeof registerTemplateHoverProviders === 'function') {
                registerTemplateHoverProviders(state);
            }
            registerScriptCompletionProviders();

            // AI ghost-text completion (registered only when enabled in settings)
            registerInlineCompletionProviderIfEnabled();

            // Mark as ready after Monaco finishes internal setup
            requestAnimationFrame(() => {
                isReady = true;

                // Apply any pending body data
                if (pendingBodyData) {
                    applyPendingBodyData();
                }

                // Apply any pending scripts
                if (pendingScripts) {
                    applyPendingScripts();
                }

                onReadyCallbacks.forEach(cb => cb());
                onReadyCallbacks = [];
            });
        } catch (error) {
            console.error('[MonacoEditorsManager] Failed to create editors:', error);
            console.error('[MonacoEditorsManager] Monaco state - monaco:', typeof monaco,
                'editor:', typeof monaco?.editor,
                'create:', typeof monaco?.editor?.create);
            // Don't mark as ready - editors failed to initialize
            throw error;
        }
    }

    /**
     * Apply pending body data after editor is ready
     */
    function applyPendingBodyData() {
        if (!pendingBodyData || !requestBodyEditor) return;

        if (pendingBodyData.bodyContent !== undefined) {
            safeSetEditorValue(requestBodyEditor, pendingBodyData.bodyContent);
            state.body = pendingBodyData.bodyContent;
        }

        pendingBodyData = null;
    }

    /**
     * Apply pending scripts after editors are ready
     */
    function applyPendingScripts() {
        if (!pendingScripts) return;

        if (pendingScripts.preRequest !== undefined && preRequestScriptEditor) {
            safeSetEditorValue(preRequestScriptEditor, pendingScripts.preRequest);
            state.scripts.preRequest = pendingScripts.preRequest;
        }

        if (pendingScripts.postResponse !== undefined && postResponseScriptEditor) {
            safeSetEditorValue(postResponseScriptEditor, pendingScripts.postResponse);
            state.scripts.postResponse = pendingScripts.postResponse;
        }

        pendingScripts = null;
    }

    /**
     * Set pending body data (used when editor not ready)
     * @param {Object} data - Body data to apply
     */
    function setPendingBodyData(data) {
        if (isReady && requestBodyEditor) {
            if (data.bodyContent !== undefined) {
                safeSetEditorValue(requestBodyEditor, data.bodyContent);
                state.body = data.bodyContent;
            }
        } else {
            pendingBodyData = data;
        }
    }

    /**
     * Register callback for when editors are ready
     * @param {Function} callback
     */
    function onReady(callback) {
        if (isReady) {
            callback();
        } else {
            onReadyCallbacks.push(callback);
        }
    }

    /**
     * Get request body editor
     * @returns {Object|null} Monaco editor instance
     */
    function getRequestBodyEditor() {
        return requestBodyEditor;
    }

    /**
     * Get response body editor
     * @returns {Object|null} Monaco editor instance
     */
    function getResponseBodyEditor() {
        return responseBodyEditor;
    }

    /**
     * Get pre-request script editor
     * @returns {Object|null} Monaco editor instance
     */
    function getPreRequestScriptEditor() {
        return preRequestScriptEditor;
    }

    /**
     * Get post-response script editor
     * @returns {Object|null} Monaco editor instance
     */
    function getPostResponseScriptEditor() {
        return postResponseScriptEditor;
    }

    /**
     * Get GraphQL query editor
     * @returns {Object|null} Monaco editor instance
     */
    function getGraphqlQueryEditor() {
        return graphqlQueryEditor;
    }

    /**
     * Get GraphQL variables editor
     * @returns {Object|null} Monaco editor instance
     */
    function getGraphqlVariablesEditor() {
        return graphqlVariablesEditor;
    }

    /**
     * Set body editor value
     * @param {string} value - Content to set
     */
    function setBodyValue(value) {
        if (requestBodyEditor) {
            safeSetEditorValue(requestBodyEditor, value || '');
            state.body = value || '';
        } else {
            setPendingBodyData({ bodyContent: value });
        }
    }

    /**
     * Get body editor value
     * @returns {string} Current body content
     */
    function getBodyValue() {
        return requestBodyEditor?.getValue() || state.body || '';
    }

    /**
     * Set response body value
     * @param {string} value - Content to set
     * @param {string} language - Monaco language mode
     */
    function setResponseValue(value, language = 'json') {
        if (responseBodyEditor) {
            const model = responseBodyEditor.getModel();
            if (model) {
                monaco.editor.setModelLanguage(model, language);
            }
            safeSetEditorValue(responseBodyEditor, value || '');
        }
    }

    /**
     * Clear response body
     */
    function clearResponse() {
        if (responseBodyEditor) {
            safeSetEditorValue(responseBodyEditor, '');
        }
    }

    /**
     * Set pre-request script value
     * @param {string} value - Script content
     */
    function setPreRequestScript(value) {
        const scriptValue = value || '';
        if (isReady && preRequestScriptEditor) {
            safeSetEditorValue(preRequestScriptEditor, scriptValue);
            state.scripts.preRequest = scriptValue;
        } else {
            // Store pending - will be applied when editors are ready
            if (!pendingScripts) pendingScripts = {};
            pendingScripts.preRequest = scriptValue;
            state.scripts.preRequest = scriptValue;
        }
    }

    /**
     * Set post-response script value
     * @param {string} value - Script content
     */
    function setPostResponseScript(value) {
        const scriptValue = value || '';
        if (isReady && postResponseScriptEditor) {
            safeSetEditorValue(postResponseScriptEditor, scriptValue);
            state.scripts.postResponse = scriptValue;
        } else {
            // Store pending - will be applied when editors are ready
            if (!pendingScripts) pendingScripts = {};
            pendingScripts.postResponse = scriptValue;
            state.scripts.postResponse = scriptValue;
        }
    }

    function getWsMessageEditor() {
        return wsMessageEditor;
    }

    function setWsMessageValue(value) {
        if (wsMessageEditor) {
            safeSetEditorValue(wsMessageEditor, value);
        }
        if (elements.wsMessageInput) {
            elements.wsMessageInput.value = value == null ? '' : String(value);
        }
    }

    function setWsMessageLanguage(format) {
        if (!wsMessageEditor) return;
        const languageMap = {
            json: 'json',
            xml: 'xml',
            html: 'html',
            text: 'plaintext',
            binary: 'plaintext'
        };
        const language = languageMap[format] || 'plaintext';
        const model = wsMessageEditor.getModel();
        if (model && monaco?.editor?.setModelLanguage) {
            monaco.editor.setModelLanguage(model, language);
        }
    }

    /**
     * Set GraphQL query value
     * @param {string} value - Query content
     */
    function setGraphqlQuery(value) {
        if (graphqlQueryEditor) {
            safeSetEditorValue(graphqlQueryEditor, value || '');
            state.graphql.query = value || '';
        }
    }

    /**
     * Set GraphQL variables value
     * @param {string} value - Variables JSON content
     */
    function setGraphqlVariables(value) {
        if (graphqlVariablesEditor) {
            safeSetEditorValue(graphqlVariablesEditor, value || '');
            state.graphql.variables = value || '';
        }
    }

    /**
     * Update raw body editor language
     * @param {string} format - Raw format (json, text, xml, html, javascript)
     */
    function updateRawEditorLanguage(format) {
        if (!requestBodyEditor) return;

        const languageMap = {
            'json': 'json',
            'text': 'plaintext',
            'xml': 'xml',
            'html': 'html',
            'javascript': 'javascript'
        };

        const model = requestBodyEditor.getModel();
        if (model) {
            monaco.editor.setModelLanguage(model, languageMap[format] || 'plaintext');
            // Re-apply decorations after language change
            applyMustacheDecorations(requestBodyEditor);
        }
    }

    /**
     * Layout all editors (call after resize)
     */
    function layoutAll() {
        requestBodyEditor?.layout();
        responseBodyEditor?.layout();
        preRequestScriptEditor?.layout();
        postResponseScriptEditor?.layout();
        graphqlQueryEditor?.layout();
        graphqlVariablesEditor?.layout();
    }

    /**
     * Layout specific editor
     * @param {string} editorName - Name of editor to layout
     */
    function layout(editorName) {
        switch (editorName) {
            case 'body':
                requestBodyEditor?.layout();
                break;
            case 'response':
                responseBodyEditor?.layout();
                break;
            case 'preRequest':
                preRequestScriptEditor?.layout();
                break;
            case 'postResponse':
                postResponseScriptEditor?.layout();
                break;
            case 'graphqlQuery':
                graphqlQueryEditor?.layout();
                break;
            case 'graphqlVariables':
                graphqlVariablesEditor?.layout();
                break;
        }
    }

    /**
     * Clear all editors to default state
     */
    function clearAll() {
        if (requestBodyEditor) safeSetEditorValue(requestBodyEditor, '');
        if (graphqlQueryEditor) safeSetEditorValue(graphqlQueryEditor, '');
        if (graphqlVariablesEditor) safeSetEditorValue(graphqlVariablesEditor, '');
        if (responseBodyEditor) safeSetEditorValue(responseBodyEditor, '');
    }

    /**
     * Register HTTP Forge script globals type definitions for Monaco IntelliSense.
     * Can be called before or after editors are created.
     */
    function setGlobalsTypes(content) {
        _globalsTypes = content || '';
        if (monaco?.languages?.typescript?.javascriptDefaults && _globalsTypes) {
            try {
                monaco.languages.typescript.javascriptDefaults.addExtraLib(
                    _globalsTypes,
                    'http-forge-globals.d.ts'
                );
            } catch (e) {
                console.warn('[MonacoEditorsManager] Could not register globals types:', e && e.message);
            }
        }
    }

    return {
        setGlobalsTypes,
        setAiCompletionSettings,
        initialize,
        onReady,
        isReady: () => isReady,
        setPendingBodyData,

        // Editor getters
        getRequestBodyEditor,
        getResponseBodyEditor,
        getPreRequestScriptEditor,
        getPostResponseScriptEditor,
        insertAiCompletion: (scriptType, completion) => {
            const editor = scriptType === 'preRequest' ? preRequestScriptEditor : postResponseScriptEditor;
            if (!editor || !completion) return;
            const position = editor.getPosition();
            if (position) {
                editor.executeEdits('ai-complete', [{
                    range: new monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column),
                    text: completion,
                }]);
            }
        },
        getWsMessageEditor,
        getGraphqlQueryEditor,
        getGraphqlVariablesEditor,

        // Value setters/getters
        setBodyValue,
        getBodyValue,
        setResponseValue,
        clearResponse,
        setPreRequestScript,
        setPostResponseScript,
        setWsMessageValue,
        setWsMessageLanguage,
        setGraphqlQuery,
        setGraphqlVariables,
        updateRawEditorLanguage,

        // Layout
        layoutAll,
        layout,
        clearAll
    };
}

export { createMonacoEditorsManager, DEFAULT_EDITOR_CONFIG, safeSetEditorValue };

