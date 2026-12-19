// Minimal vscode mock for jest tests
export const window = {
  showInformationMessage: () => {}
};

export const workspace = {
  getConfiguration: () => ({})
};

export const commands = {
  registerCommand: () => ({})
};

export const extensions = {
  getExtension: () => ({})
};

export default {
  window,
  workspace,
  commands,
  extensions
};
