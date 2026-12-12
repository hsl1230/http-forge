import { type ConsoleOutputSource, type ExecutionRequest, type IAsyncCookieService, IEnvironmentConfigService, type IHttpRequestService, type IRequestHistoryService, IRequestPreparer, type IScriptExecutor, type PreparedRequest, type RequestAuth, getSecretValues } from '@http-forge/core';
import * as vscode from 'vscode';
import { getServiceContainer } from '../../../../../infrastructure/services/service-container';
import { trackRequestAndPromptReview } from '../../../../../commands/notices';
import { RequestContext } from '../../../../../shared/utils';
import { IMessageHandler, IWebviewMessenger } from '../../../shared-interfaces';
import { resolveInheritedAuth } from '../../../shared/auth-resolution';
import { HistoryUIEntry, IPanelContextProvider, UIRequest } from '../interfaces';
import { EnvironmentSelectionHandler } from './environment-handler';
import { confirmProductionRequest } from './production-guard';
import { findRequestInCollection, resolveParamsToStrings } from './request-context-utils';

/**
 * Handles HTTP request execution
 * Single Responsibility: Only manages sending requests and processing responses
 * Dependency Inversion: Uses IRequestPreparer for request preparation, IScriptExecutor for scripts
 */
export class RequestExecutionHandler implements IMessageHandler {
  private currentAbortController?: AbortController;
  private readonly scriptExecutor: IScriptExecutor;
  private readonly requestPreparer: IRequestPreparer;
  /**
   * Session-scoped variables written by scripts (`pm.variables.set`) in this
   * panel. Kept host-side so a value set by one request survives the panel
   * re-initializing for the next request (the webview's own copy is reset when
   * a different request is opened).
   */
  private sessionVariables: Record<string, string> = {};

  constructor(
    private envConfigService: IEnvironmentConfigService,
    private httpService: IHttpRequestService,
    private historyService: IRequestHistoryService,
    private cookieService: IAsyncCookieService,
    private contextProvider: IPanelContextProvider,
    private environmentHandler: EnvironmentSelectionHandler,
    scriptExecutorInstance?: IScriptExecutor,
    requestPreparerInstance?: IRequestPreparer
  ) {
    // Dependency Injection: get from container or use provided instance (for testing)
    this.scriptExecutor = scriptExecutorInstance ?? getServiceContainer().scriptExecutor;
    this.requestPreparer = requestPreparerInstance ?? getServiceContainer().requestPreparer;
  }

  getSupportedCommands(): string[] {
    return ['sendRequest', 'cancelRequest', 'sendHttpRequest'];
  }

  async handle(command: string, message: any, messenger: IWebviewMessenger): Promise<boolean> {
    switch (command) {
      case 'sendRequest':
        await this.handleSendRequest(
          message.request,
          messenger,
          (message.sessionVariables && typeof message.sessionVariables === 'object')
            ? message.sessionVariables as Record<string, string>
            : {}
        );
        return true;

      case 'cancelRequest':
        this.handleCancelRequest();
        return true;

      case 'sendHttpRequest':
        await this.handleSendHttpRequest(message.requestId, message.options, messenger);
        return true;

      default:
        return false;
    }
  }

  private async handleSendRequest(
    request: UIRequest,
    messenger: IWebviewMessenger,
    sessionVariables: Record<string, string> = {}
  ): Promise<void> {
    if (request.requestType === 'websocket') {
      messenger.postMessage({
        command: 'requestError',
        error: 'WebSocket requests must be executed through the WebSocket client'
      });
      return;
    }

    const environment = this.envConfigService.getSelectedEnvironment();
    const resolvedEnv = this.envConfigService.getResolvedEnvironment(environment);
    const context = this.contextProvider.getCurrentContext();

    if (!resolvedEnv) {
      messenger.postMessage({ command: 'requestError', error: 'No environment configured' });
      return;
    }

    if (!(await confirmProductionRequest(environment, resolvedEnv))) {
      return;
    }

    // Host-side session store wins over the webview copy, which is reset when
    // the panel switches to another request.
    const effectiveSessionVariables = { ...this.sessionVariables, ...sessionVariables };

    this.scriptExecutor?.beginRun?.();
    try {
      await this.executeWithCollectionContext(request, context!, environment, messenger, effectiveSessionVariables);
    } catch (error: any) {
      this.handleRequestError(error, messenger);
    } finally {
      this.scriptExecutor?.endRun?.();
      this.currentAbortController = undefined;
    }

    // Track executions outside the main try/catch so a tracking failure
    // never triggers handleRequestError or affects the request result.
    try {
      const extensionCtx = getServiceContainer().resolve<vscode.ExtensionContext>(Symbol.for('ExtensionContext'));
      const consoleService = getServiceContainer().console;
      void trackRequestAndPromptReview(extensionCtx.globalState, msg => consoleService.info(msg, 'HTTP Forge'));
    } catch {
      // Non-critical — ignore silently
    }
  }

  /**
   * Execute request with collection context - runs collection/folder/request scripts
   * Matches Postman behavior where all scripts in the hierarchy are executed
   */
  private async executeWithCollectionContext(
    uiRequest: UIRequest,
    context: RequestContext,
    environment: string,
    messenger: IWebviewMessenger,
    sessionVariables: Record<string, string> = {}
  ): Promise<void> {

    const collectionService = getServiceContainer().collection;
    const collection = collectionService.getCollection(context.collectionId!);

    // Lazy-loaded collections keep body.json (and other heavy fields) off the
    // initial tree. Hydrate the request before execution so a body stored in
    // body.json is actually sent even if the open panel still holds a light
    // cached copy.
    const hydratedRequest = context?.requestId && collection
      ? collectionService.findRequest(collection.id, context.requestId)
      : undefined;
    if (hydratedRequest && context?.request) {
      context.request = { ...context.request, body: hydratedRequest.body ?? context.request.body };
    }

    // Find the request in the collection to get folder scripts chain
    const requestData = findRequestInCollection(collection, context.requestId!);
    const folderScriptsChain = requestData?.folderScriptsChain || [];
    const folderAuthChain = requestData?.folderAuthChain || [];
    const collectionScripts = collection?.scripts;
    const collectionAuth = collection?.auth;

    // Create cookie jar adapter
    const cookieJar = getServiceContainer().persistentCookieJar;

    // Create callback to log console output to VS Code output channel
    const consoleService = getServiceContainer().console;
    const onConsoleOutput = (output: string[], source: ConsoleOutputSource) => {
      consoleService.logRawLines(output, `${source.requestName} [${source.phase}]`);
    };

    // Provide collection name so scripts can access pm.info.collectionName
    // (collection object was available earlier in this scope)
    const executorWithCollectionName = getServiceContainer().collectionRequestExecutorFactory.create({
      environment,
      collectionScripts,
      folderScriptsChain,
      onConsoleOutput,
      collectionName: collection?.name || context.collectionName || 'standalone',
      collectionAuth,
      cookieJar,
    });

    if (collection) {
      executorWithCollectionName.setCollectionVariables({
        ...(collection.variables || {}),
        ...collectionService.getCollectionVariableLocals(collection.id)
      });
    }

    this.currentAbortController = new AbortController();

    // Build ExecutionRequest format expected by executor
    // Normalize authType to the allowed union so it matches the CollectionRequest type
    const allowedAuthTypes = ['none', 'inherit', 'basic', 'bearer', 'apikey', 'oauth2'] as const;
    const authType = (uiRequest.auth?.type && (allowedAuthTypes as readonly string[]).includes(uiRequest.auth.type))
      ? (uiRequest.auth.type as 'none' | 'inherit' | 'basic' | 'bearer' | 'apikey' | 'oauth2')
      : undefined;

    const effectiveAuth = resolveInheritedAuth(
      authType
        ? {
          type: authType,
          bearerToken: uiRequest.auth?.bearerToken,
          basicAuth: uiRequest.auth?.basicAuth,
          apikey: uiRequest.auth?.apikey,
          oauth2: uiRequest.auth?.oauth2
        }
        : uiRequest.auth,
      folderAuthChain,
      collectionAuth
    );

    const request: ExecutionRequest = {
      id: uiRequest.id || context?.requestId || 'standalone',
      name: uiRequest.name || context?.request?.name || 'Request',
      requestType: uiRequest.requestType ?? context?.request?.requestType ?? 'http',
      method: uiRequest.method || context?.request?.method || 'GET',
      url: uiRequest.path || context?.request?.url || '',
      // Execution path always receives Record<string, string> from webview's request-builder.js
      headers: uiRequest.headers as Record<string, string> | undefined,
      query: uiRequest.query as Record<string, string> | undefined,
      params: (uiRequest.params as Record<string, string> | undefined) || resolveParamsToStrings(context?.request?.params),
      body: uiRequest.body !== null && uiRequest.body !== undefined ? uiRequest.body : (hydratedRequest?.body ?? context?.request?.body),
      scripts: uiRequest.scripts || context?.request?.scripts,
      settings: uiRequest.settings || context?.request?.settings,
      // include authorization info so CollectionRequestExecutor can apply auth
      auth: effectiveAuth
    };

    // Execute the request, forwarding session variables (e.g. values written by
    // a previous request's post-response script via pm.variables.set) so that
    // {{variable}} tokens in the URL/headers/body resolve the same way they do
    // in the URL preview and in the CLI runner.
    const result = await executorWithCollectionName.execute(
      request,
      sessionVariables,
      this.currentAbortController.signal
    );

    this.syncCollectionVariables(result.modifiedCollectionVariables, collection?.id);
    // Persist script-written session variables host-side so the next request in
    // this panel session can resolve them (e.g. {{actionURL}} from a login
    // request's post-response script).
    if (result.requestLocalWrites && typeof result.requestLocalWrites === 'object') {
      this.sessionVariables = { ...this.sessionVariables, ...result.requestLocalWrites };
    }

    this.postVariablesUpdated(result, environment, collection?.id, messenger);

    // Extract cookies from response headers (only if headers exist)
    const domain = this.extractDomain(result.executedRequest.url);
    const responseCookies = result.response.headers
      ? this.cookieService.parseCookieHeaders(
        result.response.headers,
        domain
      )
      : [];

    // Process the result - build response format for webview
    const response = {
      status: result.response.status,
      statusText: result.response.statusText,
      headers: result.response.headers,
      body: result.response.body,
      time: result.duration,
      cookies: responseCookies
    };

    // Collect console output from assertions
    const consoleOutput: string[] = [];
    const testResults = result.assertions || [];

    // Store cookies and notify webview
    if (responseCookies.length > 0) {
      await this.cookieService.setFromResponse(responseCookies);
      messenger.postMessage({
        command: 'cookiesLoaded',
        cookies: this.cookieService.getAll()
      });
    }

    const sentRequest = result.executedRequest;

    // Save to history
    const history = await this.saveToHistory(request, response, environment, sentRequest, context, uiRequest.saveResponse || false);

    // Flush all pending cookie operations before sending final response
    if (cookieJar.flush) {
      await cookieJar.flush();
    }

    messenger.postMessage({
      command: 'requestComplete',
      data: {
        response,
        history,
        sentRequest,
        scriptResults: {
          consoleOutput,
          testResults,
          visualizerData: result.visualizerData
        }
      }
    });
  }

  /**
   * Persist collection variables written by collection/folder/request scripts.
   *
   * `modifiedCollectionVariables` is the full live collection scope, so values
   * removed with pm.collectionVariables.unset() are deleted from the local store
   * as well. Collection file values themselves are never mutated.
   */
  private syncCollectionVariables(
    modifiedCollectionVariables: Record<string, string> | undefined,
    collectionId: string | undefined
  ): void {
    if (!modifiedCollectionVariables || !collectionId) {
      return;
    }

    const collectionService = getServiceContainer().collection;
    const existingLocals = collectionService.getCollectionVariableLocals(collectionId);
    const fileVariables = collectionService.getCollectionVariables(collectionId);

    for (const key of Object.keys(existingLocals)) {
      if (!(key in modifiedCollectionVariables)) {
        collectionService.deleteCollectionVariable(collectionId, key);
      }
    }

    for (const [key, value] of Object.entries(modifiedCollectionVariables)) {
      // Do not shadow an unchanged collection-file value with a duplicate local.
      // That way editing the collection file still wins on the next preview.
      if (key in fileVariables && fileVariables[key] === value) {
        collectionService.deleteCollectionVariable(collectionId, key);
      } else {
        collectionService.setCollectionVariable(collectionId, key, value);
      }
    }
  }

  /**
   * Refresh the webview's variable scopes after scripts mutate them so hover
   * tooltips and template completion see the values that were just written.
   */
  private postVariablesUpdated(
    result: { requestLocalWrites?: Record<string, string> },
    environment: string,
    collectionId: string | undefined,
    messenger: IWebviewMessenger
  ): void {
    const collectionService = getServiceContainer().collection;
    const collectionVariables = collectionId
      ? {
        ...collectionService.getCollectionVariables(collectionId),
        ...collectionService.getCollectionVariableLocals(collectionId)
      }
      : {};

    messenger.postMessage({
      command: 'variablesUpdated',
      environmentVariables: this.envConfigService.getResolvedEnvironment(environment)?.variables || {},
      collectionVariables,
      globalVariables: this.envConfigService.getGlobalVariables(),
      // Post the merged host-side store, not just this run's writes, so the
      // webview refills a panel that was re-initialized for another request.
      sessionVariables: { ...this.sessionVariables }
    });
  }

  /**
   * Convert headers/query object to key-value array format
   */
  private convertToKeyValueArray(obj: Record<string, string> | undefined): Array<{ key: string; value: string; enabled: boolean }> {
    if (!obj) return [];
    return Object.entries(obj).map(([key, value]) => ({
      key,
      value: String(value),
      enabled: true
    }));
  }

  private async handleResponseCookies(
    headers: Record<string, string | string[]>,
    domain: string,
    messenger: IWebviewMessenger
  ): Promise<void> {
    const responseCookies = this.cookieService.parseCookieHeaders(headers, domain);
    if (responseCookies.length > 0) {
      await this.cookieService.setFromResponse(responseCookies);
      messenger.postMessage({
        command: 'cookiesLoaded',
        cookies: this.cookieService.getAll()
      });
    }
  }

  private async saveToHistory(
    request: ExecutionRequest,
    response: any,
    environment: string,
    sentRequest: PreparedRequest,
    // originalBody: RequestBody | null,
    context: RequestContext | undefined,
    saveResponse: boolean
  ): Promise<HistoryUIEntry[]> {
    const historyPath = this.contextProvider.getHistoryStoragePath();
    if (!historyPath || !context) {
      return [];
    }

    const ticket = context.group?.ticket || null;
    const branch = context.group?.branch || 'unknown';

    const historyEntry = this.historyService.addEntry(
      historyPath.environment,
      historyPath.requestPath,
      historyPath.requestId,
      sentRequest.method,
      {
        ticket,
        branch,
        environment,
        // Actual HTTP request sent (what http/https module received)
        sentRequest,
        // Original UI configuration (for reference) - uses combined body format
        originalConfig: {
          method: sentRequest.method || context?.request?.method || 'GET',
          path: request.url || context?.request?.url || '',
          params: request.params || {},
          query: request.query || {},
          headers: request.headers || {},
          body: request.body || null
        },
        settings: request.settings,
        scripts: request.scripts,
        response: {
          status: response.status,
          statusText: response.statusText,
          time: response.time
        }
      }
    );

    if (saveResponse) {
      this.historyService.saveFullResponse(
        historyPath.environment,
        historyPath.requestPath,
        historyPath.requestId,
        historyEntry.id,
        {
          timestamp: Date.now(),
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
          cookies: response.cookies,
          body: response.body,
          time: response.time
        },
        getSecretValues(sentRequest)
      );
    }

    return this.environmentHandler.getHistoryForUI(
      historyPath.environment,
      historyPath.requestPath,
      historyPath.requestId
    );
  }

  private handleCancelRequest(): void {
    if (this.currentAbortController) {
      this.currentAbortController.abort();
      this.currentAbortController = undefined;
    }
  }

  private handleRequestError(error: any, messenger: IWebviewMessenger): void {
    if (error.name === 'AbortError' || error.message === 'Request cancelled') {
      messenger.postMessage({ command: 'requestCancelled' });
    } else {
      messenger.postMessage({
        command: 'requestError',
        error: error.message || 'Request failed'
      });
    }
  }

  private async handleSendHttpRequest(
    requestId: string,
    options: { url: string; method?: string; headers?: Record<string, string>; body?: any },
    messenger: IWebviewMessenger
  ): Promise<void> {
    try {
      const response = await this.httpService.execute({
        method: (options.method || 'GET') as any,
        url: options.url,
        headers: options.headers || {},
        body: options.body
      });

      messenger.postMessage({
        command: 'sendRequestResponse',
        requestId,
        response: {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
          body: response.body,
          time: response.time
        }
      });
    } catch (error) {
      messenger.postMessage({
        command: 'sendRequestResponse',
        requestId,
        error: error instanceof Error ? error.message : 'Request failed'
      });
    }
  }

  private extractDomain(url: string): string {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  }
}
