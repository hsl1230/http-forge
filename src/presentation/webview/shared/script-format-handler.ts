import * as vscode from 'vscode';
import { IMessageHandler, IWebviewMessenger } from '../shared-interfaces';

/**
 * Shared handler for Monaco "Format Document" requests from webviews.
 */
export class ScriptFormatHandler implements IMessageHandler {
    getSupportedCommands(): string[] {
        return ['formatScript'];
    }

    async handle(command: string, message: any, messenger: IWebviewMessenger): Promise<boolean> {
        if (command !== 'formatScript') return false;

        const code = String(message?.code ?? '');
        let formatted = code;
        try {
            const document = await vscode.workspace.openTextDocument({
                language: 'javascript',
                content: code,
            });
            const edits = await vscode.commands.executeCommand<vscode.TextEdit[]>(
                'vscode.executeFormatDocumentProvider',
                document.uri,
                { tabSize: 2, insertSpaces: true }
            );
            if (Array.isArray(edits) && edits.length > 0) {
                const workspaceEdit = new vscode.WorkspaceEdit();
                for (const edit of edits) {
                    workspaceEdit.replace(document.uri, edit.range, edit.newText);
                }
                await vscode.workspace.applyEdit(workspaceEdit);
            }
            formatted = document.getText();
        } catch (error: any) {
            console.error('[ScriptFormatHandler] Failed to format script:', error);
            formatted = code;
        }

        messenger.postMessage({
            type: 'formatResult',
            requestId: message?.requestId,
            formatted,
        });
        return true;
    }
}
