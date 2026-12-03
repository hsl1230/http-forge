/**
 * Test Suite Panel Interfaces
 */

import { SuiteConfig } from '@http-forge/core';

/**
 * Configuration for a test suite run
 */
export interface SuiteRunConfiguration {
    /** Environment ID to use */
    environmentId?: string;
    /** Number of iterations */
    iterations: number;
    /** Delay between requests in ms */
    delay: number;
    /** Stop on first error */
    stopOnError: boolean;
    /** Data file for parameterized runs */
    dataFile?: {
        path: string;
        content: string;
    };
    /** @deprecated Use loadPersistedEnvironmentValues. */
    readFromSharedSession?: boolean;
    /** @deprecated Use usePersistentCookieJar. */
    writeToSharedSession?: boolean;
    /** Load persisted environment Current Values from previous runs */
    loadPersistedEnvironmentValues?: boolean;
    /** Use the persistent cookie jar across runs */
    usePersistentCookieJar?: boolean;
}

/**
 * Request result for display
 */
export interface SuiteRequestResult {
    /** Unique key: collectionId:requestId */
    key: string;
    /** Iteration number (1-based) */
    iteration: number;
    /** Sequence within iteration (1-based) */
    sequence: number;
    /** Request name */
    name: string;
    /** HTTP method */
    method: string;
    /** Folder path */
    folderPath: string;
    /** Collection name */
    collectionName: string;
    /** Display group path (block label or folder path) */
    groupPath?: string;
    /** Group source */
    groupType?: 'folder' | 'block';
    /** Whether request passed */
    passed: boolean;
    /** Whether request passed with warnings but no failures */
    warned?: boolean;
    /** Whether request was skipped */
    skipped: boolean;
    /** HTTP status code */
    status?: number;
    /** Status text */
    statusText?: string;
    /** Response duration in ms */
    duration: number;
    /** Error message if failed */
    error?: string;
    /** Test results */
    testResults?: Array<{
        name: string;
        passed: boolean;
        status?: 'passed' | 'failed' | 'warned' | 'skipped';
        error?: string;
    }>;
    /** Full response for detail view */
    response?: any;
    /** Request headers that were sent */
    requestHeaders?: Record<string, string>;
    /** Request body that was sent */
    requestBody?: any;
}

/**
 * Messages from webview to extension
 */
export type WebviewToExtensionMessage =
    | { type: 'ready' }
    | { type: 'run'; config: SuiteRunConfiguration; selectedRequests: string[] }
    | { type: 'stop' }
    | { type: 'saveSuite'; name?: string }
    | { type: 'addRequests'; requests: Array<{ collectionId: string; requestId: string; enabled: boolean }> }
    | { type: 'removeRequest'; requestKey: string }
    | { type: 'reorderRequests'; orderedKeys: string[] }
    | { type: 'updateConfig'; config: Partial<SuiteConfig> }
    | { type: 'browseDataFile' }
    | { type: 'clearDataFile' }
    | { type: 'exportJSON' }
    | { type: 'exportHTML' }
    | { type: 'getAvailableRequests' }
    | { type: 'getRunHistory' }
    | { type: 'loadHistoryRun'; runId: string }
    | { type: 'deleteHistoryRun'; runId: string }
    | { type: 'formatScript'; code: string; requestId?: string };

/**
 * Messages from extension to webview
 */
export type ExtensionToWebviewMessage =
    | { type: 'suiteData'; suite: any; environments: any[]; selectedEnvironment: string }
    | { type: 'availableRequests'; requests: Array<AvailableRequest> }
    | { type: 'runStarted'; totalRequests: number; iterations: number }
    | { type: 'requestResult'; result: SuiteRequestResult }
    | { type: 'runProgress'; current: number; total: number; passed: number; failed: number; warned: number; skipped: number }
    | { type: 'statisticsUpdate'; statistics: any }
    | { type: 'runComplete'; summary: any; reportPath?: string }
    | { type: 'runStopped' }
    | { type: 'dataFileLoaded'; path: string; content: string; rowCount: number }
    | { type: 'dataFileCleared' }
    | { type: 'suiteSaved'; suite: any }
    | { type: 'runHistory'; runs: RunHistoryEntry[] }
    | { type: 'historyRunLoaded'; manifest: any; summaries: any[] }
    | { type: 'historyRunDeleted'; runId: string }
    | { type: 'formatResult'; requestId?: string; formatted: string };

/**
 * Available request for Add Request modal
 */
export interface AvailableRequest {
    collectionId: string;
    collectionName: string;
    requestId: string;
    name: string;
    method: string;
    folderPath: string;
}

/**
 * Lightweight run history entry for list display
 */
export interface RunHistoryEntry {
    runId: string;
    startTime: string;
    endTime?: string;
    status: 'completed' | 'aborted' | 'error';
    environment: string;
    stats: {
        totalRequests: number;
        passed: number;
        warned?: number;
        failed: number;
        totalDuration: number;
    };
    config: {
        iterations: number;
    };
}
