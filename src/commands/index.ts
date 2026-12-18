/**
 * Command registration facade.
 *
 * Single Responsibility: aggregate every domain command registrar. The
 * composition root calls exactly one function to wire all commands, keeping
 * extension.ts free of registration detail.
 */

import { registerAgentsMdCommands } from './agentsMdCommands';
import { registerAiCommands } from './aiCommands';
import { registerAiProviderCommands } from './aiProviderCommands';
import { registerArchitectCommands } from './architectCommands';
import { registerAssertionRepairCommands } from './assertionRepairCommands';
import { registerCollectionCommands } from './collectionCommands';
import { registerConsoleCommands } from './consoleCommands';
import { registerDiscoveryActionCommands } from './discoveryActionsCommands';
import { registerDiscoveryCommands } from './discoveryCommands';
import { registerEnvironmentCommands } from './environmentCommands';
import { registerGitHistoryCommands } from './gitHistoryCommands';
import { registerHarCommands } from './harCommands';
import { registerOpenApiCommands } from './openApiCommands';
import { registerQaCommands } from './qaCommands';
import { registerRequestCommands } from './requestCommands';
import { registerSkillsCommands } from './skillsCommands';
import { registerMockServerCommands } from './mockServerCommands';
import { registerTestSuiteCommands } from './testSuiteCommands';
import { registerSuiteDriftCommands } from './suiteDriftCommands';
import type { CommandContext } from './command-context';

/**
 * Register every HTTP Forge command. Call once from activate().
 */
export function registerAllCommands(ctx: CommandContext): void {
  registerCollectionCommands(ctx);
  registerRequestCommands(ctx);
  registerEnvironmentCommands(ctx);
  registerTestSuiteCommands(ctx);
  registerSuiteDriftCommands(ctx);
  registerAssertionRepairCommands(ctx);
  registerConsoleCommands(ctx);
  registerOpenApiCommands(ctx);
  registerHarCommands(ctx);
  registerGitHistoryCommands(ctx);
  registerAiCommands(ctx);
  registerAiProviderCommands(ctx);
  registerDiscoveryCommands(ctx);
  registerDiscoveryActionCommands(ctx);
  registerArchitectCommands(ctx);
  registerQaCommands(ctx);
  registerAgentsMdCommands(ctx);
  registerSkillsCommands(ctx);
  registerMockServerCommands(ctx);
}
