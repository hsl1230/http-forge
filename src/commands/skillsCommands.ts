/**
 * Skills commands.
 *
 * Single Responsibility: register the "HTTP Forge: Skills" command that lists
 * the workspace skills under `.http-forge/skills/`, opens one, or scaffolds a
 * new skill file. Skill parsing lives in @http-forge/core (`listWorkspaceSkills`).
 */

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { listWorkspaceSkills, workspaceSkillsDir } from '@http-forge/core';
import { COMMAND_IDS } from '../shared/constants';
import type { CommandContext } from './command-context';

export function registerSkillsCommands(ctx: CommandContext): void {
  const { context, workspaceFolder } = ctx;

  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.skills, async () => {
      const skillsDir = workspaceSkillsDir(workspaceFolder);
      const skills = listWorkspaceSkills(workspaceFolder);

      type SkillPick = vscode.QuickPickItem & { action: 'open' | 'create'; skillPath?: string };
      const items: SkillPick[] = [
        ...skills.map((skill) => ({
          label: skill.name,
          description: skill.path,
          detail: skill.description || undefined,
          action: 'open' as const,
          skillPath: skill.path,
        })),
        { label: '$(add) Create new skill…', action: 'create' as const },
      ];

      const picked = await vscode.window.showQuickPick(items, {
        placeHolder: skills.length
          ? `Select a skill (${skills.length} available)`
          : 'No skills yet — create one under .http-forge/skills/',
        matchOnDescription: true,
        matchOnDetail: true,
      });
      if (!picked) return;

      if (picked.action === 'create') {
        await createSkill(skillsDir);
        return;
      }

      if (picked.skillPath) {
        const file = vscode.Uri.file(path.join(skillsDir, picked.skillPath));
        await vscode.window.showTextDocument(file, { preview: false });
      }
    })
  );
}

async function createSkill(skillsDir: string): Promise<void> {
  const name = await vscode.window.showInputBox({
    prompt: 'Skill name',
    placeHolder: 'e.g. Auth token flow',
    validateInput: (value) => (value.trim() ? undefined : 'Name is required'),
  });
  if (!name) return;

  const fileName = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'skill'}.md`;
  const filePath = path.join(skillsDir, fileName);
  if (fs.existsSync(filePath)) {
    const open = await vscode.window.showWarningMessage(
      `Skill "${fileName}" already exists.`,
      'Open'
    );
    if (open === 'Open') {
      await vscode.window.showTextDocument(vscode.Uri.file(filePath), { preview: false });
    }
    return;
  }

  const description = await vscode.window.showInputBox({
    prompt: 'Short description (optional)',
    placeHolder: 'When should the AI apply this skill?',
  });

  const content = `---\nname: ${name.trim()}\ndescription: ${(description ?? '').trim()}\n---\n\n# ${name.trim()}\n\nDescribe the workflow, conventions, or checks the AI should follow.\n`;
  fs.mkdirSync(skillsDir, { recursive: true });
  fs.writeFileSync(filePath, content, 'utf-8');
  await vscode.window.showTextDocument(vscode.Uri.file(filePath), { preview: false });
  vscode.window.showInformationMessage(`Created skill "${name.trim()}".`);
}
