const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

async function main() {
  // Build main extension
  const extensionCtx = await esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    format: 'cjs',
    minify: production,
    minifyWhitespace: production,
    minifyIdentifiers: production,
    minifySyntax: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: 'node',
    target: ['node18'],
    legalComments: 'none',
    drop: production ? ['debugger'] : [],
    treeShaking: true,
    outfile: 'out/extension.js',
    // mark a few optional runtime libraries external so esbuild
    // doesn't try to resolve them during the build.  they are loaded
    // dynamically by ModuleLoader and may not be present in the root
    // package.json.  the cloud secret SDKs are resolved at runtime from
    // the user's project (scripts.modulePaths) rather than bundled.
    external: [
      'vscode', 'moment', 'tv4', 'ajv',
      '@aws-sdk/client-secrets-manager', '@azure/keyvault-secrets',
      '@azure/identity', '@google-cloud/secret-manager',
      'crypto-js',
    ],
    logLevel: 'info',
  });

  // Build request-tester webview bundle
  // Source maps are checked in with the minified bundles. Emit them in every
  // build mode so the map always matches the artifact users actually load.
  const requestTesterCtx = await esbuild.context({
    entryPoints: ['resources/features/request-tester/modules/main.js'],
    bundle: true,
    format: 'iife',
    minify: production,
    minifyWhitespace: production,
    minifyIdentifiers: production,
    minifySyntax: production,
    sourcemap: true,
    platform: 'browser',
    target: ['es2020'],
    legalComments: 'none',
    drop: production ? ['console', 'debugger'] : [],
    outfile: 'resources/features/request-tester/bundle.js',
    logLevel: 'info',
  });

  // Build test-suite webview bundle
  const testSuiteCtx = await esbuild.context({
    entryPoints: ['resources/features/test-suite/modules/main.js'],
    bundle: true,
    format: 'iife',
    minify: production,
    minifyWhitespace: production,
    minifyIdentifiers: production,
    minifySyntax: production,
    sourcemap: true,
    platform: 'browser',
    target: ['es2020'],
    legalComments: 'none',
    drop: production ? ['console', 'debugger'] : [],
    outfile: 'resources/features/test-suite/bundle.js',
    logLevel: 'info',
  });

  if (watch) {
    await Promise.all([
      extensionCtx.watch(), 
      requestTesterCtx.watch(),
      testSuiteCtx.watch()
    ]);
    console.log('[HTTP Forge] Watching for changes...');
  } else {
    await Promise.all([
      extensionCtx.rebuild(), 
      requestTesterCtx.rebuild(),
      testSuiteCtx.rebuild()
    ]);
    await Promise.all([
      extensionCtx.dispose(), 
      requestTesterCtx.dispose(),
      testSuiteCtx.dispose()
    ]);

    // Core templates are read at runtime via `__dirname/templates` after the
    // core is bundled into out/extension.js. Ship them beside the bundle so
    // `.http-forge/AGENTS.md` generation and script globals keep working in
    // packaged installs.
    const coreTemplates = path.join(__dirname, 'node_modules', '@http-forge', 'core', 'dist', 'templates');
    const outTemplates = path.join(__dirname, 'out', 'templates');
    if (fs.existsSync(coreTemplates)) {
      fs.rmSync(outTemplates, { recursive: true, force: true });
      fs.cpSync(coreTemplates, outTemplates, { recursive: true });
    }

    console.log('[HTTP Forge] Build complete');
  }
}

main().catch(e => {
  console.error('[HTTP Forge] Build failed:', e);
  process.exit(1);
});
