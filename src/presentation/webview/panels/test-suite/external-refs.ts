/**
 * Helpers for resolving a test suite's directory and the external
 * script/block files that live beside it.
 *
 * External references are returned in canonical suite-relative form
 * (`scripts/setup.js`, `blocks/auth.block.json`) so the webview can compare
 * them with normalized user input.
 */

import { materializeExternalContent, resolveSuiteDirectory, type TestSuite } from '@http-forge/core';
import * as fs from 'fs';
import * as path from 'path';

export interface ExternalRefs {
    scripts: string[];
    blocks: string[];
}

/** Normalize a block ref to `blocks/{name}.block.json`. */
export function normalizeBlockRef(ref: string): string {
    const raw = String(ref || '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
    const name = raw.startsWith('blocks/') ? raw.slice('blocks/'.length) : raw;
    return `blocks/${name.replace(/\.block\.json$/, '')}.block.json`;
}

/** Normalize a script ref to a `scripts/{name}.js` file name. */
export function normalizeScriptName(ref: string): string {
    const name = String(ref || '').trim().replace(/\\/g, '/').replace(/^\.\//, '')
        .replace(/^scripts\//, '').replace(/\.js$/, '');
    return name ? `${name}.js` : '';
}

export function getSuiteDir(
    suitesDir: string,
    suite: { id: string; folderPath?: string }
): string {
    return suite.folderPath
        ? path.join(suitesDir, ...suite.folderPath.split('/'), suite.id)
        : path.join(suitesDir, suite.id);
}

/**
 * Build the suite object sent to the webview for display. External blocks are
 * resolved so the flow tree has their children as soon as the panel opens;
 * external scripts are deliberately left unresolved so saving the suite cannot
 * overwrite an externally edited script with stale content.
 */
export function buildDisplaySuite(suite: TestSuite, suitesDir: string): TestSuite {
    const suiteDir = suite.suiteDirOverride || resolveSuiteDirectory(suitesDir, suite);
    if (!suiteDir) return suite;
    return {
        ...suite,
        nodes: materializeExternalContent(
            (suite.nodes ?? []) as any[],
            suiteDir,
            suite.scripts,
            false
        ),
    };
}

export function listExternalRefs(suiteDir: string): ExternalRefs {
    const scripts: string[] = [];
    const blocks: string[] = [];

    try {
        for (const entry of fs.readdirSync(path.join(suiteDir, 'scripts'), { withFileTypes: true })) {
            if (entry.isFile() && entry.name.endsWith('.js')) {
                scripts.push(`scripts/${entry.name}`);
            }
        }
    } catch {
        // scripts directory does not exist yet
    }

    try {
        for (const entry of fs.readdirSync(path.join(suiteDir, 'blocks'), { withFileTypes: true })) {
            if (entry.isFile() && entry.name.endsWith('.block.json')) {
                blocks.push(`blocks/${entry.name}`);
            }
        }
    } catch {
        // blocks directory does not exist yet
    }

    scripts.sort();
    blocks.sort();
    return { scripts, blocks };
}
