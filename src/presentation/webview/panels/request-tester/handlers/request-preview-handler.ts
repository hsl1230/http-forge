import {
  createScopedResolver,
  createVariableScope,
  resolveCollectionVariables,
  type ICollectionService,
  type IEnvironmentConfigService,
  type IHttpRequestService
} from '@http-forge/core';
import { IMessageHandler, IWebviewMessenger } from '../../../shared-interfaces';
import { IPanelContextProvider } from '../interfaces';

/**
 * Handles URL preview resolution for the Request Tester panel.
 * Uses backend environment resolution and URL construction so preview matches execution.
 *
 * Collection variables (including values written by pre-request scripts) participate in
 * the Postman variable cascade below environment variables and above globals.
 */
export class RequestPreviewHandler implements IMessageHandler {
  constructor(
    private envConfigService: IEnvironmentConfigService,
    private httpService: IHttpRequestService,
    private collectionService: ICollectionService,
    private contextProvider: IPanelContextProvider
  ) {}

  getSupportedCommands(): string[] {
    return ['resolveUrlPreview'];
  }

  async handle(command: string, message: any, messenger: IWebviewMessenger): Promise<boolean> {
    if (command !== 'resolveUrlPreview') {
      return false;
    }

    await this.handleResolveUrlPreview(
      message.request,
      message.sequence,
      message.sessionVariables || {},
      messenger
    );
    return true;
  }

  private async handleResolveUrlPreview(
    request: any,
    sequence: number,
    sessionVariables: Record<string, string>,
    messenger: IWebviewMessenger
  ): Promise<void> {
    const environment = this.envConfigService.getSelectedEnvironment();
    const resolvedEnv = this.envConfigService.getResolvedEnvironment(environment);

    if (!resolvedEnv) {
      messenger.postMessage({
        command: 'resolvedUrlPreview',
        sequence,
        url: '',
        error: 'No environment configured'
      });
      return;
    }

    try {
      const scope = createVariableScope(this.envConfigService, {
        environment: resolvedEnv.variables || {},
        collectionVariables: resolveCollectionVariables(
          this.collectionService,
          this.contextProvider.getCollectionId() ?? undefined
        ),
        localVariables: sessionVariables
      });
      const resolver = createScopedResolver(scope);
      const endpointUri = request?.path || request?.url || '';
      const resolvedEndpointUri = resolver.resolveString(endpointUri, true);
      const resolvedParams = resolver.resolveObject(request?.params || {}, true);
      let resolvedQuery = resolver.resolveObject(request?.query || {}, true);

      if (request?.auth?.type === 'apikey' && request.auth.apikey) {
        const keyName = resolver.resolveString(request.auth.apikey.key || '', true);
        const keyValue = resolver.resolveString(request.auth.apikey.value || '', true);

        if (request.auth.apikey.in === 'query') {
          resolvedQuery = { ...resolvedQuery, [keyName]: keyValue };
        }
      }

      const resolvedUrl = this.httpService.buildUrl(resolvedEndpointUri, resolvedParams, resolvedQuery);

      messenger.postMessage({
        command: 'resolvedUrlPreview',
        sequence,
        url: resolvedUrl
      });
    } catch (error: any) {
      messenger.postMessage({
        command: 'resolvedUrlPreview',
        sequence,
        url: '',
        error: error?.message || String(error)
      });
    }
  }
}
