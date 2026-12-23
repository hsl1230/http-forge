/**
 * Results view: result detail modal, exports, panel resizer, and the grouped
 * virtual-scroll rendering of the results list.
 */

import { VIRTUAL_SCROLL, editorState, elements, state, virtualScrollState, vscode } from './state.js';
import { escapeHtml, expandSummary } from './utils.js';

// ============================================
// Response Detail Modal
// ============================================

/**
 * Show result detail modal - requests full details from extension
 * @param {number} index - Index of the result in state.results
 */
export function showResultDetail(index) {
    const compactResult = state.results[index];
    if (!compactResult) return;
    
    // Expand compact summary
    const result = expandSummary(compactResult);
    
    state.selectedResultIndex = index;
    
    // Show modal immediately with summary info and loading state
    showModalWithSummary(result);
    
    // If we have a resultFile, request full details from extension
    if (result.resultFile && state.suiteId && state.currentRunId) {
        const runId = state.viewingHistoryRun || state.currentRunId;
        vscode.postMessage({
            type: 'getResultDetails',
            suiteId: state.suiteId,
            runId,
            resultFile: result.resultFile
        });
    } else {
        populateModalWithDetails(result);
    }
}

/**
 * Show modal with summary info
 * @param {Object} result
 */
export function showModalWithSummary(result) {
    if (elements.modalStatusIcon) {
        const warned = result.warned === true;
        elements.modalStatusIcon.textContent = !result.passed ? '✗' : (warned ? '⚠' : '✓');
        elements.modalStatusIcon.className = `modal-status-icon ${!result.passed ? 'failed' : (warned ? 'warned' : 'passed')}`;
    }
    if (elements.modalRequestName) {
        elements.modalRequestName.textContent = result.name;
    }
    if (elements.modalRequestMeta) {
        const displayDuration = result.httpDuration != null ? result.httpDuration : result.duration;
        elements.modalRequestMeta.textContent = `${result.method} ${result.status} • ${displayDuration}ms`;
    }
    
    // Reset tabs
    elements.modalTabs?.forEach(t => t.classList.remove('active'));
    elements.modalPanels?.forEach(p => p.classList.remove('active'));
    elements.modalTabs?.[0]?.classList.add('active');
    elements.modalPanels?.[0]?.classList.add('active');
    
    // Show loading state
    if (editorState.responseBodyMonacoEditor) {
        editorState.responseBodyMonacoEditor.setValue('Loading...');
    }
    
    elements.responseModal.classList.remove('hidden');
}

/**
 * Handle result details
 * @param {Object} details
 */
export function handleResultDetails(details) {
    if (details) {
        populateModalWithDetails(details);
    }
}

/**
 * Handle result details error
 * @param {string} error
 */
export function handleResultDetailsError(error) {
    if (editorState.responseBodyMonacoEditor) {
        editorState.responseBodyMonacoEditor.setValue(`Error loading details: ${error}`);
    }
}

/**
 * Populate modal with full result details
 * @param {Object} result
 */
export function populateModalWithDetails(result) {
    const responseBody = result.response?.body ?? result.responseBody;
    const responseHeaders = result.response?.headers ?? result.responseHeaders ?? {};
    const requestBody = result.request?.body ?? result.requestBody;
    const requestHeaders = result.request?.headers ?? result.requestHeaders ?? {};
    
    // Response body
    formatAndDisplayBody(responseBody);
    
    // Response headers
    if (elements.responseHeadersTable) {
        elements.responseHeadersTable.innerHTML = Object.entries(responseHeaders)
            .map(([key, value]) => `<tr><td>${escapeHtml(key)}</td><td>${escapeHtml(String(value))}</td></tr>`)
            .join('') || '<tr><td colspan="2">No headers</td></tr>';
    }
    
    // Request details
    if (elements.requestUrl) elements.requestUrl.textContent = result.url || '';
    if (elements.requestMethodDuration) {
        const methodText = result.method || '';
        const displayDuration = result.httpDuration != null ? result.httpDuration : result.duration;
        const durationText = displayDuration != null ? `${displayDuration}ms` : '';
        elements.requestMethodDuration.textContent = [methodText, durationText].filter(Boolean).join(' • ');
    }
    
    if (elements.requestHeadersTable) {
        elements.requestHeadersTable.innerHTML = Object.entries(requestHeaders)
            .map(([key, value]) => `<tr><td>${escapeHtml(key)}</td><td>${escapeHtml(String(value))}</td></tr>`)
            .join('') || '<tr><td colspan="2">No headers</td></tr>';
    }

    const normalizedRequestBody = normalizeRequestBody(requestBody);
    const hasRequestBody = normalizedRequestBody && normalizedRequestBody.type !== 'none';
    const bodyLabel = normalizedRequestBody?.type ? `Request Body (${normalizedRequestBody.type} ${normalizedRequestBody.format ? ' / ' + normalizedRequestBody.format : ''})` : 'Request Body';

    if (elements.requestBodyTab) {
        elements.requestBodyTab.classList.toggle('hidden', !hasRequestBody);
    }
    if (elements.requestBodyPanel) {
        elements.requestBodyPanel.classList.toggle('hidden', !hasRequestBody);
    }
    if (!hasRequestBody) {
        elements.requestHeadersTab?.classList.add('active');
        elements.requestBodyTab?.classList.remove('active');
        elements.requestHeadersPanel?.classList.add('active');
        elements.requestBodyPanel?.classList.remove('active');
    }

    if (elements.requestBodyHeading) {
        elements.requestBodyHeading.textContent = bodyLabel;
    }

    if (elements.requestBodyContent) {
        if (hasRequestBody) {
            const content = normalizedRequestBody?.content ?? '';
            elements.requestBodyContent.textContent = formatRequestBodyContent(content, normalizedRequestBody?.type);
        } else {
            elements.requestBodyContent.textContent = 'No body';
        }
    }

    // Test results
    populateTestResults(result.assertions || []);

    /**
     * Normalize request body shape into type and content.
     */
    function normalizeRequestBody(body) {
        if (body == null) return null;
        if (typeof body === 'string') {
            return { type: 'raw', content: body };
        }
        if (typeof body === 'object') {
            if ('type' in body) {
                const type = body.type || 'raw';
                const content = body.content != null ? body.content : '';
                return { type, content };
            }
            return { type: 'raw', content: body };
        }
        return { type: 'raw', content: String(body) };
    }

    /**
     * Format request body content for display.
     */
    function formatRequestBodyContent(content, type) {
        if (content == null) return '';
        if (typeof content === 'string') {
            if (type === 'raw' || type === 'graphql' || type === 'x-www-form-urlencoded' || type === 'binary') {
                try {
                    const parsed = JSON.parse(content);
                    return JSON.stringify(parsed, null, 2);
                } catch {
                    return content;
                }
            }
            try {
                const parsed = JSON.parse(content);
                return JSON.stringify(parsed, null, 2);
            } catch {
                return content;
            }
        }
        try {
            return JSON.stringify(content, null, 2);
        } catch {
            return String(content);
        }
    }
    
    // Test results
    populateTestResults(result.assertions || []);
}

/**
 * Initialize Monaco editor for response body
 */
export function initResponseBodyEditor() {
    if (!elements.responseBodyEditor) return;
    
    if (!editorState.responseBodyMonacoEditor && window.monaco) {
        editorState.responseBodyMonacoEditor = monaco.editor.create(elements.responseBodyEditor, {
            value: '// Response body will appear here',
            language: 'json',
            theme: 'vs-dark',
            readOnly: true,
            minimap: { enabled: false },
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            wordWrap: 'on',
            folding: true
        });
    }
}

/**
 * Format and display response body
 * @param {any} body
 */
export function formatAndDisplayBody(body) {
    const format = elements.bodyFormatSelect?.value || 'auto';
    
    let displayText = '';
    let language = 'json';
    
    if (body === undefined || body === null) {
        displayText = '// No response body';
    } else if (format === 'auto') {
        if (typeof body === 'object') {
            displayText = JSON.stringify(body, null, 2);
        } else if (typeof body === 'string') {
            try {
                const parsed = JSON.parse(body);
                displayText = JSON.stringify(parsed, null, 2);
            } catch {
                displayText = body;
                language = 'text';
            }
        } else {
            displayText = String(body);
            language = 'text';
        }
    } else if (format === 'json') {
        try {
            const parsed = typeof body === 'object' ? body : JSON.parse(body);
            displayText = JSON.stringify(parsed, null, 2);
        } catch {
            displayText = String(body);
        }
    } else {
        displayText = typeof body === 'object' ? JSON.stringify(body, null, 2) : String(body);
        language = format === 'xml' ? 'xml' : 'text';
    }
    
    // Try to initialize Monaco if not yet initialized
    if (!editorState.responseBodyMonacoEditor && window.monaco) {
        initResponseBodyEditor();
    }
    
    if (editorState.responseBodyMonacoEditor) {
        monaco.editor.setModelLanguage(editorState.responseBodyMonacoEditor.getModel(), language);
        editorState.responseBodyMonacoEditor.setValue(displayText);
    } else {
        console.warn('[formatAndDisplayBody] Monaco editor not available, body cannot be displayed');
        // Fallback: try to display in a plain text element if Monaco is not available
        if (elements.responseBodyEditor) {
            elements.responseBodyEditor.textContent = displayText;
        }
    }
}

/**
 * Populate test results
 * @param {Array} assertions
 */
export function populateTestResults(assertions) {
    if (!elements.testSummary || !elements.testList) return;
    
    const statusOf = test => test.status || (test.skipped ? 'skipped' : (test.passed ? 'passed' : 'failed'));
    const passed = assertions.filter(a => statusOf(a) === 'passed').length;
    const warned = assertions.filter(a => statusOf(a) === 'warned').length;
    const failed = assertions.filter(a => statusOf(a) === 'failed').length;
    const skipped = assertions.filter(a => statusOf(a) === 'skipped').length;
    
    elements.testSummary.innerHTML = `
        <div class="test-summary-item passed">✓ ${passed} passed</div>
        ${warned > 0 ? `<div class="test-summary-item warned">⚠ ${warned} warned</div>` : ''}
        <div class="test-summary-item failed">✗ ${failed} failed</div>
        ${skipped > 0 ? `<div class="test-summary-item skipped">⊘ ${skipped} skipped</div>` : ''}
    `;
    
    if (assertions.length === 0) {
        elements.testList.innerHTML = '<div class="test-item"><span class="test-content">No tests defined</span></div>';
        return;
    }
    
    elements.testList.innerHTML = assertions.map(test => {
        const status = statusOf(test);
        const icon = status === 'passed' ? '✓' : (status === 'warned' ? '⚠' : (status === 'skipped' ? '⊘' : '✗'));
        return `
        <div class="test-item ${status}">
            <span class="test-icon ${status}">${icon}</span>
            <div class="test-content">
                <div class="test-name">${escapeHtml(test.name)}</div>
                ${test.message ? `<div class="test-message">${escapeHtml(test.message)}</div>` : ''}
            </div>
        </div>
    `;
    }).join('');
}

/**
 * Close modal
 */
export function closeModal() {
    if (elements.responseModal) {
        elements.responseModal.classList.add('hidden');
    }
    state.selectedResultIndex = -1;
}

// ============================================
// Export Functions
// ============================================

/**
 * Export JUnit XML report
 */
export function exportJunitReport() {
    // Expand compact results to readable format for export
    const expandedResults = state.results.map(r => expandSummary(r));

    vscode.postMessage({
        type: 'exportReport',
        format: 'junit',
        data: {
            suite: state.suite,
            results: expandedResults,
            statistics: state.statistics
        }
    });
}

/**
 * Export HTML report — regenerates from stored run data if the file is missing.
 */
export function exportHtmlReport() {
    vscode.postMessage({
        type: 'exportReport',
        format: 'html',
        reportPath: state.reportPath || null,
        suiteId: state.suiteId || null,
        runId: state.currentRunId || null
    });
}

/**
 * Export statistics as an HTML report
 */
export function exportStatisticsReport() {
    vscode.postMessage({
        type: 'exportReport',
        format: 'statistics-html',
        data: {
            suite: state.suite,
            statistics: state.statistics
        }
    });
}

/** Request deterministic, value-safe diagnosis for the visible suite run. */
export function requestRunDiagnosis() {
    const runId = state.viewingHistoryRun || state.currentRunId;
    if (!runId || !state.suiteId) return;
    if (elements.runDiagnosisPanel) {
        elements.runDiagnosisPanel.classList.remove('hidden');
        elements.runDiagnosisPanel.textContent = 'Diagnosing failed requests…';
    }
    vscode.postMessage({
        type: 'diagnoseRun',
        suiteId: state.suiteId,
        runId
    });
}

/** Render bounded diagnosis clusters returned by the extension host. */
export function handleRunDiagnosisResult(message) {
    const panel = elements.runDiagnosisPanel;
    if (!panel) return;
    panel.classList.remove('hidden');
    if (message.error) {
        panel.textContent = `Could not diagnose this run: ${message.error}`;
        return;
    }

    const diagnosis = message.diagnosis;
    const evidenceById = new Map((diagnosis?.evidence || []).map(item => [item.evidenceId, item]));
    const clusters = diagnosis?.clusters || [];
    const results = (state.results || []).map(expandSummary);
    const findResultIndex = (request) => results.findIndex(result =>
        result.iteration === request.iteration &&
        (request.requestId
            ? result.requestId === request.requestId
            : result.name === request.requestName)
    );
    const header = `<div class="diagnosis-heading"><strong>Run diagnosis</strong><span>${diagnosis?.diagnosed ?? 0} failure(s) analyzed</span><button type="button" class="btn-link" data-close-diagnosis>Close</button></div>`;
    const truncated = diagnosis?.truncated
        ? `<p class="diagnosis-note">Showing ${diagnosis.diagnosed} of ${diagnosis.totalFailures} failures. Use the result list to inspect the remaining requests.</p>`
        : '';
    const clustersContent = clusters.length === 0
        ? '<p class="diagnosis-note">No failures were available to classify.</p>'
        : clusters.map(cluster => {
            const requests = (cluster.affectedRequests || []).map(request => {
                const linkedEvidence = request.evidenceIds.map(id => {
                    const item = evidenceById.get(id);
                    if (!item) return '';
                    const shapes = [
                        ...(item.response?.body?.fields || []).map(field => `response ${field.path}: ${field.type}`),
                        ...(item.failedAssertions?.names || []).map(name => `failed assertion: ${name}`),
                    ].slice(0, 8);
                    return `<div class="diagnosis-evidence"><span>${escapeHtml(id)}</span>${shapes.length ? `<small>${shapes.map(escapeHtml).join('<br>')}</small>` : ''}</div>`;
                }).join('');
                const resultIndex = findResultIndex(request);
                const requestLabel = `${escapeHtml(request.requestName)} · iteration ${request.iteration}`;
                const requestEntry = resultIndex >= 0
                    ? `<button type="button" class="diagnosis-request-link" data-result-index="${resultIndex}" title="Open request result">${requestLabel}</button>`
                    : `<span>${requestLabel}</span>`;
                return `<li>${requestEntry}${linkedEvidence}</li>`;
            }).join('');
            return `<article class="diagnosis-cluster"><div class="diagnosis-cluster-title"><strong>${escapeHtml(cluster.category)}</strong><span>${cluster.failureCount} failure(s) · ${escapeHtml(cluster.confidence)} confidence</span></div><code>${escapeHtml(cluster.reasonCode)}</code><p>${escapeHtml(cluster.nextAction)}</p><ul>${requests}</ul></article>`;
        }).join('');
    const cascadeGroups = diagnosis?.cascadeGroups || [];
    const memberLink = (member) => {
        const resultIndex = findResultIndex(member);
        const label = `${escapeHtml(member.requestName)} · iteration ${member.iteration} · ${escapeHtml(member.category)}`;
        return resultIndex >= 0
            ? `<li><button type="button" class="diagnosis-request-link" data-result-index="${resultIndex}" title="Open request result">${label}</button></li>`
            : `<li>${label}</li>`;
    };
    const cascadeContent = cascadeGroups.length === 0 ? '' : `<section class="diagnosis-cascade"><h4>Likely cascades</h4>${cascadeGroups.map(group => {
        const deps = (group.dependencies || []).map(dep => `${dep.fromRequestId} → ${dep.toRequestId} ({{${dep.variable}}})`).join(', ');
        const members = [group.root, ...(group.members || [])].filter(Boolean).map(memberLink).join('');
        return `<details class="cascade-group"><summary><strong>${escapeHtml(group.rootRequestName)}</strong> → ${group.originalFailureCount} failure(s) · ${escapeHtml(group.confidence)} confidence</summary><p>${escapeHtml(group.note || 'Downstream failures likely depend on this root cause.')}</p><ul>${members}</ul><small>Dependencies: ${escapeHtml(deps)}</small></details>`;
    }).join('')}</section>`;
    panel.innerHTML = `${header}${truncated}${clustersContent}${cascadeContent}`;
    panel.querySelector('[data-close-diagnosis]')?.addEventListener('click', () => panel.classList.add('hidden'));
    panel.querySelectorAll('[data-result-index]').forEach(button => {
        button.addEventListener('click', () => {
            const index = Number(button.dataset.resultIndex);
            if (Number.isInteger(index) && index >= 0) showResultDetail(index);
        });
    });
}

/**
 * Fix Errors — opens Copilot Chat with failed requests + suite file context
 * so Copilot can analyse root causes from a business perspective.
 */
export function fixErrors() {
    const allResults = state.results || [];
    if (!allResults.length) {
        vscode.postMessage({ type: 'fixErrors', noResults: true });
        return;
    }
    const failedResults = allResults.filter(r => !(r.p ?? r.passed));
    if (!failedResults.length) {
        vscode.postMessage({ type: 'fixErrors', allPassed: true });
        return;
    }
    vscode.postMessage({
        type: 'fixErrors',
        suiteId: state.suiteId || null,
        runId: state.currentRunId || null,
        suiteName: state.suite?.name || 'Test Suite',
        environment: state.selectedEnvironment || null,
        failedResults: failedResults.map(r => ({
            name: r.n || r.name || '',
            method: r.m !== undefined
                ? (['GET','POST','PUT','DELETE','PATCH','HEAD','OPTIONS','TRACE','CONNECT'][r.m] || String(r.m))
                : (r.method || ''),
            // URL is not stored in compact summaries; reconstruct from available fields
            url: r.url || r.u || '',
            status: r.s ?? r.status ?? 0,
            collectionName: r.cn || r.collectionName || '',
            folderPath: r.fp || r.folderPath || '',
            error: r.e || r.error || null,
            assertionsFailed: r.af ?? 0
        }))
    });
}

// ============================================
// Panel Resizer
// ============================================

/**
 * Initialize panel resizer
 */
export function initPanelResizer() {
    if (!elements.panelResizer) return;
    
    let isResizing = false;
    let startX = 0;
    let startWidth = 0;
    const leftPanel = document.querySelector('.runner-left-panel');
    const main = document.querySelector('.runner-main');
    const PANEL_RESIZER_WIDTH = 4;
    const LEFT_PANEL_MIN = 200;
    const RIGHT_PANEL_MIN = 200;

    const getMaxLeftWidth = () => {
        const containerWidth = main?.clientWidth || 0;
        return Math.max(LEFT_PANEL_MIN, containerWidth - RIGHT_PANEL_MIN - PANEL_RESIZER_WIDTH);
    };

    const applyLeftWidth = (requestedWidth) => {
        const maxLeft = getMaxLeftWidth();
        const leftWidth = Math.max(LEFT_PANEL_MIN, Math.min(maxLeft, requestedWidth));
        main.style.gridTemplateColumns = `${leftWidth}px ${PANEL_RESIZER_WIDTH}px 1fr`;
    };
    
    elements.panelResizer.addEventListener('mousedown', (e) => {
        isResizing = true;
        startX = e.clientX;
        startWidth = leftPanel.offsetWidth;
        elements.panelResizer.classList.add('resizing');
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    });
    
    document.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        
        const delta = e.clientX - startX;
        applyLeftWidth(startWidth + delta);
    });

    window.addEventListener('resize', () => {
        const currentLeft = leftPanel?.offsetWidth || LEFT_PANEL_MIN;
        applyLeftWidth(currentLeft);
    });
    
    document.addEventListener('mouseup', () => {
        if (isResizing) {
            isResizing = false;
            elements.panelResizer.classList.remove('resizing');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        }
    });
}

// ============================================
// Virtual Scrolling Functions
// ============================================

/**
 * Initialize virtual scroll for results list
 * Call this once when setting up the results section
 */
export function initVirtualScroll() {
    if (!elements.resultsList) return;

    // Add scroll listener for virtual scrolling
    elements.resultsList.addEventListener('scroll', onResultsScroll);

    // Create the spacer element for virtual scrolling
    let spacer = elements.resultsList.querySelector('.virtual-spacer');
    if (!spacer) {
        spacer = document.createElement('div');
        spacer.className = 'virtual-spacer';
        spacer.style.position = 'absolute';
        spacer.style.top = '0';
        spacer.style.left = '0';
        spacer.style.width = '1px';
        spacer.style.pointerEvents = 'none';
        elements.resultsList.appendChild(spacer);
    }

    // Create container for visible items
    let itemsContainer = elements.resultsList.querySelector('.virtual-items');
    if (!itemsContainer) {
        itemsContainer = document.createElement('div');
        itemsContainer.className = 'virtual-items';
        elements.resultsList.appendChild(itemsContainer);
    }
}

/**
 * Handle scroll event for virtual scrolling
 */
export function onResultsScroll() {
    if (!elements.resultsList) return;

    // Disable auto-scroll when user manually scrolls
    const scrollTop = elements.resultsList.scrollTop;
    const totalHeight = state.displayItems.length * VIRTUAL_SCROLL.itemHeight;
    const containerHeight = elements.resultsList.clientHeight || 400;
    const isAtBottom = scrollTop + containerHeight >= totalHeight - 50;

    // Only disable auto-scroll if user scrolled up (not at bottom)
    if (!isAtBottom && state.isRunning) {
        state.autoScroll = false;
    }

    // Re-enable auto-scroll if user scrolls to bottom during run
    if (isAtBottom && state.isRunning) {
        state.autoScroll = true;
    }

    virtualScrollState.scrollTop = scrollTop;
    renderVirtualResults();
}

/**
 * Render only visible results using virtual scrolling
 * This keeps DOM size constant regardless of total results count
 */
export function renderVirtualResults() {
    if (!elements.resultsList) return;

    const totalItems = state.displayItems.length;
    if (totalItems === 0) {
        const itemsContainer = elements.resultsList.querySelector('.virtual-items');
        if (itemsContainer) itemsContainer.innerHTML = '';
        return;
    }

    const scrollTop = elements.resultsList.scrollTop;
    const containerHeight = elements.resultsList.clientHeight || 400;
    const itemHeight = VIRTUAL_SCROLL.itemHeight;
    const buffer = VIRTUAL_SCROLL.bufferSize;

    // Calculate visible range with buffer
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - buffer);
    const visibleCount = Math.ceil(containerHeight / itemHeight) + buffer * 2;
    const endIndex = Math.min(totalItems, startIndex + visibleCount);
    
    // Update spacer to create scrollable area
    const spacer = elements.resultsList.querySelector('.virtual-spacer');
    if (spacer) {
        spacer.style.height = `${totalItems * itemHeight}px`;
    }

    // Get or create items container
    let itemsContainer = elements.resultsList.querySelector('.virtual-items');
    if (!itemsContainer) {
        itemsContainer = document.createElement('div');
        itemsContainer.className = 'virtual-items';
        elements.resultsList.appendChild(itemsContainer);
    }

    // Position the items container
    itemsContainer.style.position = 'absolute';
    itemsContainer.style.top = `${startIndex * itemHeight}px`;
    itemsContainer.style.left = '0';
    itemsContainer.style.right = '0';

    // Only re-render if visible range changed
    if (startIndex === virtualScrollState.startIndex &&
        endIndex === virtualScrollState.endIndex &&
        itemsContainer.children.length === endIndex - startIndex) {
        return;
    }

    virtualScrollState.startIndex = startIndex;
    virtualScrollState.endIndex = endIndex;

    // Render visible items
    const fragment = document.createDocumentFragment();
    for (let i = startIndex; i < endIndex; i++) {
        const di = state.displayItems[i];
        if (di) {
            fragment.appendChild(createDisplayRowElement(di));
        }
    }

    itemsContainer.innerHTML = '';
    itemsContainer.appendChild(fragment);
}

/**
 * Build a combined group header label like "01 - Auth/Login" or
 * "01 - My Block" depending on the grouping source. Mirrors the HTML
 * report's groupLabel(): strips a leading "NN - " numeric prefix from each
 * folder segment to avoid double numbering.
 * @param {string} fp - folder path (slash-separated)
 * @param {'folder'|'block'|undefined} gt - grouping source
 * @param {number} index - 1-based group index within the iteration
 * @returns {string}
 */
export function groupLabel(fp, gt, index) {
    const num = String(index).padStart(2, '0');
    let label = '';
    if (gt === 'block') {
        label = fp || '(unnamed block)';
    } else if (fp) {
        const folders = fp.split('/')
            .map(p => p.replace(/^\s*\d+\s*-\s*/, ''))
            .join('/');
        label = folders;
    }
    if (!label) label = '(root)';
    return `${num} - ${label}`;
}

/**
 * Resolve collection name + folder path for a result directly from result payload.
 * @param {Object} expanded - expanded result summary
 * @returns {{cn: string, fp: string}}
 */
export function resolveGroupKeyParts(expanded) {
    return {
        cn: expanded.collectionName || '',
        fp: expanded.groupPath || expanded.folderPath || '',
        gt: expanded.groupType || 'folder'
    };
}

/**
 * Build the flat display list (iteration headers, collection+folder group
 * headers, and result rows) from state.results. Stored in state.displayItems.
 * Grouping follows execution order, matching the HTML report.
 */
export function buildDisplayItems() {
    const items = [];
    const expandedList = state.results.map(expandSummary);

    const multiIter = true;

    let lastIter = null;
    let lastKey = null;
    let groupIndex = 0;
    let currentGroupKey = null;
    let currentCollapsed = false;
    let currentIterationCollapsed = false;

    for (let i = 0; i < expandedList.length; i++) {
        const e = expandedList[i];
        const { cn, fp, gt } = resolveGroupKeyParts(e);

        if (multiIter && e.iteration !== lastIter) {
            currentIterationCollapsed = state.collapsedIterations.has(e.iteration);
            items.push({ type: 'iter', iteration: e.iteration });
            lastIter = e.iteration;
            lastKey = null;
            groupIndex = 0;

            if (currentIterationCollapsed) {
                continue;
            }
        }

        if (currentIterationCollapsed) {
            continue;
        }

        const key = `${gt}\u0000${fp}`;
        if (key !== lastKey) {
            groupIndex++;
            // Group key is scoped to the iteration so the same collection+folder
            // collapses independently across iterations.
            currentGroupKey = `${e.iteration}\u0000${key}`;
            currentCollapsed = state.collapsedGroups.has(currentGroupKey);
            items.push({
                type: 'group',
                label: groupLabel(fp, gt, groupIndex),
                groupType: gt,
                groupKey: currentGroupKey,
                collapsed: currentCollapsed
            });
            lastKey = key;
        }

        // Skip result rows that belong to a collapsed group.
        if (!currentCollapsed) {
            items.push({ type: 'result', resultIndex: i, expanded: e });
        }
    }

    state.displayItems = items;
}

/**
 * Create an iteration header row element.
 * @param {number} iteration
 * @returns {HTMLElement}
 */
export function createIterHeaderElement(iteration) {
    const collapsed = state.collapsedIterations.has(iteration);
    const el = document.createElement('div');
    el.className = `result-iter-header${collapsed ? ' collapsed' : ''}`;
    el.style.height = `${VIRTUAL_SCROLL.itemHeight}px`;
    el.style.boxSizing = 'border-box';
    el.title = collapsed ? 'Click to expand' : 'Click to collapse';
    el.innerHTML = `
        <span class="iter-header-toggle">${collapsed ? '\u25B8' : '\u25BE'}</span>
        <span class="iter-header-label">Iteration ${iteration}</span>
    `;
    el.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleIterationCollapse(iteration);
    });
    return el;
}

/**
 * Toggle collapsed state of one iteration section.
 * @param {number} iteration
 */
export function toggleIterationCollapse(iteration) {
    if (state.collapsedIterations.has(iteration)) {
        state.collapsedIterations.delete(iteration);
    } else {
        state.collapsedIterations.add(iteration);
    }

    buildDisplayItems();

    const spacer = elements.resultsList?.querySelector('.virtual-spacer');
    if (spacer) {
        spacer.style.height = `${state.displayItems.length * VIRTUAL_SCROLL.itemHeight}px`;
    }

    virtualScrollState.startIndex = 0;
    virtualScrollState.endIndex = 0;
    renderVirtualResults();
}

/**
 * Create a collection+folder group header row element.
 * @param {string} label
 * @param {'folder'|'block'|undefined} [groupType]
 * @param {string} [groupKey] - stable key used to toggle collapse
 * @param {boolean} [collapsed] - whether the group is currently collapsed
 * @returns {HTMLElement}
 */
export function createGroupHeaderElement(label, groupType, groupKey, collapsed) {
    const el = document.createElement('div');
    el.className = `result-group-header${collapsed ? ' collapsed' : ''}`;
    el.style.height = `${VIRTUAL_SCROLL.itemHeight}px`;
    el.style.boxSizing = 'border-box';
    el.title = collapsed ? 'Click to expand' : 'Click to collapse';
    const icon = groupType === 'block' ? '\uD83E\uDDE9' : '\uD83D\uDCC1';
    el.innerHTML = `<span class="group-header-toggle">${collapsed ? '\u25B8' : '\u25BE'}</span><span class="group-header-icon">${icon}</span><span class="group-header-label" title="${escapeHtml(label)}">${escapeHtml(label)}</span>`;
    if (groupKey != null) {
        el.dataset.groupKey = groupKey;
        el.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            toggleGroupCollapse(groupKey);
        });
    }
    return el;
}

/**
 * Toggle the collapsed state of a results group and re-render the list.
 * @param {string} groupKey
 */
export function toggleGroupCollapse(groupKey) {
    if (state.collapsedGroups.has(groupKey)) {
        state.collapsedGroups.delete(groupKey);
    } else {
        state.collapsedGroups.add(groupKey);
    }

    // Rebuild the flat display list (hidden rows are excluded) and force a
    // full virtual-scroll re-render.
    buildDisplayItems();

    const spacer = elements.resultsList?.querySelector('.virtual-spacer');
    if (spacer) {
        spacer.style.height = `${state.displayItems.length * VIRTUAL_SCROLL.itemHeight}px`;
    }

    virtualScrollState.startIndex = 0;
    virtualScrollState.endIndex = 0;
    renderVirtualResults();
}

/**
 * Create a DOM element for a display row (header or result).
 * @param {Object} di - display item from state.displayItems
 * @returns {HTMLElement}
 */
export function createDisplayRowElement(di) {
    if (di.type === 'iter') return createIterHeaderElement(di.iteration);
    if (di.type === 'group') return createGroupHeaderElement(di.label, di.groupType, di.groupKey, di.collapsed);
    return createResultItemElement(state.results[di.resultIndex], di.resultIndex, di.expanded);
}

/**
 * Create a result item DOM element
 * @param {Object} compactResult - Compact ResultSummary
 * @param {number} index
 * @param {Object} [preExpanded] - pre-expanded summary (avoids re-expanding)
 * @returns {HTMLElement}
 */
export function createResultItemElement(compactResult, index, preExpanded) {
    // Expand compact summary for display
    const result = preExpanded || expandSummary(compactResult);

    // Rows are grouped under a collection+folder header, so the row itself
    // only needs to show the request name.
    const fullPath = result.name;

    const warned = result.warned === true;
    const item = document.createElement('div');
    item.className = `result-item ${!result.passed ? 'failed' : (warned ? 'warned' : 'passed')}`;
    item.dataset.resultIndex = index;
    item.dataset.resultFile = result.resultFile || '';
    item.title = 'Click to view details';
    item.style.height = `${VIRTUAL_SCROLL.itemHeight}px`;
    item.style.boxSizing = 'border-box';
    item.tabIndex = 0;

    // Status class for coloring (2xx=success, 3xx=redirect, 4xx/5xx=error)
    const statusClass = result.status >= 200 && result.status < 300 ? 'success' :
                        result.status >= 300 && result.status < 400 ? 'redirect' : 'error';

    // Resolve the suite-request slug for context-menu actions (edit / open original)
    // Match by requestId first, then fall back to name matching for legacy runs
    // where requestId may not be stored in the compact summary.
    let suiteReq = (state.requests || []).find(r => r.requestId === result.requestId);
    if (!suiteReq && result.name) {
        suiteReq = (state.requests || []).find(r => r.name === result.name);
    }
    const slug = suiteReq?.slug || suiteReq?.requestId || result.requestId || '';

    item.innerHTML = `
        <span class="result-icon ${!result.passed ? 'failed' : (warned ? 'warned' : 'passed')}">
            ${!result.passed ? '✗' : (warned ? '⚠' : '✓')}
        </span>
        <span class="result-method ${result.method}">${escapeHtml(result.method || 'GET')}</span>
        <div class="result-details">
            <div class="result-name" title="${escapeHtml(fullPath)}">${escapeHtml(fullPath)}</div>
            ${slug ? `
            <div class="request-actions-menu result-actions-menu" data-slug="${escapeHtml(slug)}">
                <button class="menu-trigger result-menu-trigger" title="Actions">⋯</button>
                <div class="menu-dropdown result-menu-dropdown">
                    <button class="menu-item result-action-btn" data-slug="${escapeHtml(slug)}" data-action="edit">✎ Edit</button>
                    <button class="menu-item result-action-btn" data-slug="${escapeHtml(slug)}" data-action="open-original">↗ Open Original</button>
                </div>
            </div>` : ''}
        </div>
        <span class="result-status ${statusClass}">${result.status || '-'}</span>
        <span class="result-duration">${(result.httpDuration != null ? result.httpDuration : result.duration)}ms</span>
    `;

    // Add click handler for viewing details
    item.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        state.autoScroll = false;
        showResultDetail(index);
    });

    // Context menu: visible only when row is focused; toggles dropdown
    const menuTrigger = item.querySelector('.result-menu-trigger');
    const menuDropdown = item.querySelector('.result-menu-dropdown');
    if (menuTrigger && menuDropdown) {
        menuTrigger.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const wasOpen = menuDropdown.classList.contains('open');
            document.querySelectorAll('.result-menu-dropdown.open').forEach(m => m.classList.remove('open', 'open-above'));
            if (!wasOpen) {
                menuDropdown.classList.add('open');
                // Flip the dropdown above the button when there is not enough
                // room below, so the menu stays visible for bottom rows.
                const rect = menuTrigger.getBoundingClientRect();
                if (window.innerHeight - rect.bottom < 90) {
                    menuDropdown.classList.add('open-above');
                }
            }
        });
    }

    // Wire action buttons
    item.querySelectorAll('.result-action-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const action = btn.dataset.action;
            const s = btn.dataset.slug;
            document.querySelectorAll('.result-menu-dropdown.open').forEach(m => m.classList.remove('open'));
            if (!s || !action) return;
            if (action === 'edit') {
                vscode.postMessage({ command: 'editSuiteRequest', slug: s, collectionId: suiteReq?.collectionId, collectionName: result.collectionName, requestId: result.requestId, name: result.name });
            } else if (action === 'open-original') {
                vscode.postMessage({ command: 'openOriginalRequest', slug: s, collectionId: suiteReq?.collectionId, collectionName: result.collectionName, requestId: result.requestId, name: result.name });
            }
        });
    });

    // Close menus when clicking elsewhere
    item.addEventListener('blur', () => {
        document.querySelectorAll('.result-menu-dropdown.open').forEach(m => m.classList.remove('open', 'open-above'));
    });

    return item;
}

/**
 * Re-render virtual scroll results (used when loading history)
 */
export function renderVirtualScrollResults() {
    if (!elements.resultsList) return;

    // Rebuild grouped display list from the loaded results
    buildDisplayItems();

    // Reset virtual scroll
    virtualScrollState.startIndex = 0;
    virtualScrollState.endIndex = 0;
    virtualScrollState.scrollTop = 0;

    // Update spacer height
    const spacer = elements.resultsList.querySelector('.virtual-spacer');
    if (spacer) {
        spacer.style.height = `${state.displayItems.length * VIRTUAL_SCROLL.itemHeight}px`;
    }

    // Remove empty state if present
    const emptyState = elements.resultsList.querySelector('.empty-state');
    if (emptyState) emptyState.remove();

    // Trigger re-render by dispatching scroll event
    elements.resultsList.scrollTop = 0;
    elements.resultsList.dispatchEvent(new Event('scroll'));
}
