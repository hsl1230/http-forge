/**
 * HTTP Forge Constants
 */

/**
 * Extension identifier
 */
export const EXTENSION_ID = 'http-forge';

/**
 * Extension display name
 */
export const EXTENSION_NAME = 'HTTP Forge';

/**
 * Default request settings
 */
export const DEFAULT_REQUEST_SETTINGS = {
    timeout: 30000,
    followRedirects: true,
    followOriginalMethod: false,
    followAuthHeader: false,
    maxRedirects: 10,
    strictSSL: true,
    decompress: true,
    includeCookies: false
};

/**
 * HTTP Methods
 */
export const HTTP_METHODS = [
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS',
    'HEAD'
] as const;

export type HttpMethod = typeof HTTP_METHODS[number];

/**
 * Content Types
 */
export const CONTENT_TYPES = {
    JSON: 'application/json',
    XML: 'application/xml',
    TEXT: 'text/plain',
    HTML: 'text/html',
    FORM_URLENCODED: 'application/x-www-form-urlencoded',
    FORM_DATA: 'multipart/form-data'
};

/**
 * View IDs
 */
export const VIEW_IDS = {
    collections: 'httpForge.collections',
    testSuites: 'httpForge.testSuites',
    environments: 'httpForge.environments',
    requestHistory: 'httpForge.requestHistory',
};

/**
 * Command IDs
 */
export const COMMAND_IDS = {
    newRequest: 'httpForge.newRequest',
    newWebSocketRequest: 'httpForge.newWebSocketRequest',
    newSocketIoRequest: 'httpForge.newSocketIoRequest',
    openRequest: 'httpForge.openRequest',
    openRequestInNewPanel: 'httpForge.openRequestInNewPanel',
    newFolder: 'httpForge.newFolder',
    editFolder: 'httpForge.editFolder',
    newCollection: 'httpForge.newCollection',
    deleteCollection: 'httpForge.deleteCollection',
    deleteFolder: 'httpForge.deleteFolder',
    deleteRequest: 'httpForge.deleteRequest',
    deleteItem: 'httpForge.deleteItem',
    duplicateRequest: 'httpForge.duplicateRequest',
    duplicateCollection: 'httpForge.duplicateCollection',
    duplicateFolder: 'httpForge.duplicateFolder',
    renameItem: 'httpForge.renameItem',
    runCollection: 'httpForge.runCollection',
    runFolder: 'httpForge.runFolder',
    editCollection: 'httpForge.editCollection',
    selectEnvironment: 'httpForge.selectEnvironment',
    editEnvironment: 'httpForge.editEnvironment',
    editEnvironments: 'httpForge.editEnvironments',
    resetEnvironmentOverrides: 'httpForge.resetEnvironmentOverrides',
    clearRuntimeVariables: 'httpForge.clearRuntimeVariables',
    refreshCollections: 'httpForge.refreshCollections',
    refreshEnvironments: 'httpForge.refreshEnvironments',
    importCollection: 'httpForge.importCollection',
    importPostmanEnvironment: 'httpForge.importPostmanEnvironment',
    exportCollection: 'httpForge.exportCollection',
    exportCollectionToRestClientFolder: 'httpForge.exportCollectionToRestClientFolder',
    createRequest: 'httpForge.createRequest',
    createRequestWithData: 'httpForge.createRequestWithData',
    saveRequestToCollection: 'httpForge.saveRequestToCollection',
    updateRequest: 'httpForge.updateRequest',
    closeAllRequestPanels: 'httpForge.closeAllRequestPanels',
    newEnvironment: 'httpForge.newEnvironment',
    deleteEnvironment: 'httpForge.deleteEnvironment',
    duplicateEnvironment: 'httpForge.duplicateEnvironment',
    renameEnvironment: 'httpForge.renameEnvironment',
    // Test Suite commands
    newTestSuite: 'httpForge.newTestSuite',
    openTestSuite: 'httpForge.openTestSuite',
    deleteTestSuite: 'httpForge.deleteTestSuite',
    renameTestSuite: 'httpForge.renameTestSuite',
    runTestSuite: 'httpForge.runTestSuite',
    duplicateTestSuite: 'httpForge.duplicateTestSuite',
    refreshTestSuites: 'httpForge.refreshTestSuites',
    checkSuiteDrift: 'httpForge.checkSuiteDrift',
    proposeSuiteUpdates: 'httpForge.proposeSuiteUpdates',
    healSuiteAssertions: 'httpForge.healSuiteAssertions',
    showCoverageReport: 'httpForge.showCoverageReport',
    newTestSuiteFolder: 'httpForge.newTestSuiteFolder',
    renameTestSuiteFolder: 'httpForge.renameTestSuiteFolder',
    deleteTestSuiteFolder: 'httpForge.deleteTestSuiteFolder',
    // Console commands
    showConsole: 'httpForge.showConsole',
    configureAiProvider: 'httpForge.configureAiProvider',
    testAiProvider: 'httpForge.testAiProvider',
    clearConsole: 'httpForge.clearConsole',
    // Reorder commands
    moveItemUp: 'httpForge.moveItemUp',
    moveItemDown: 'httpForge.moveItemDown',
    // OpenAPI commands
    exportOpenApi: 'httpForge.exportOpenApi',
    importOpenApi: 'httpForge.importOpenApi',
    importHar: 'httpForge.importHar',
    inferResponseSchema: 'httpForge.inferResponseSchema',
    inferAllResponseSchemas: 'httpForge.inferAllResponseSchemas',
    // MCP Server commands
    mcpStartServer: 'httpForge.mcpStartServer',
    mcpStopServer: 'httpForge.mcpStopServer',
    mcpToggleServer: 'httpForge.mcpToggleServer',
    runPerformanceTest: 'httpForge.runPerformanceTest',
    // Git history commands
    showRequestGitHistory: 'httpForge.showRequestGitHistory',
    showGitHistoryForSelectedRequest: 'httpForge.showGitHistoryForSelectedRequest',
    viewRequestGitDiff: 'httpForge.viewRequestGitDiff',
    revertRequestToCommit: 'httpForge.revertRequestToCommit',
    // AI commands
    suggestEnvVariables: 'httpForge.suggestEnvVariables',
    generateCollectionFromCurl: 'httpForge.generateCollectionFromCurl',
    // API discovery
    discoverApis: 'httpForge.discoverApis',
    filterDiscoveredApisBySource: 'httpForge.filterDiscoveredApisBySource',
    // AI agent guide
    refreshAgentsMd: 'httpForge.refreshAgentsMd',
    // Discovered APIs actions (discover → generate → keep in sync)
    discoverRequestFromEndpoint: 'httpForge.discoverRequestFromEndpoint',
    generateSuiteFromDiscovered: 'httpForge.generateSuiteFromDiscovered',
    checkDiscoveryDrift: 'httpForge.checkDiscoveryDrift',
    // API Architect (Phase 4 / Layer 8)
    architect: 'httpForge.architect',
    // QA Check (discover → generate → run → report)
    qaCheck: 'httpForge.qaCheck',
    // Agent skills + mock server
    skills: 'httpForge.skills',
    startMockServer: 'httpForge.startMockServer',
    stopMockServer: 'httpForge.stopMockServer',
};

/**
 * Storage state keys (for workspaceState/globalState)
 */
export const STATE_KEYS = {
    SELECTED_ENVIRONMENT: 'httpForge.selectedEnvironment',
    COOKIES: 'httpForge.cookies',
    SESSION_PREFIX: 'httpForge.session.'
};
