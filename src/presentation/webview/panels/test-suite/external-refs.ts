/**
 * Helpers for resolving a test suite's directory and the external
 * script/block files that live beside it.
 *
 * External references are returned in canonical suite-relative form
 * (`scripts/setup.js`, `blocks/auth.block.json`) so the webview can compare
 * them with normalized user input.
 */

import * as fs from 'fs';
import * as path from 'path';

export interface ExternalRefs {
    scripts: string[];
    blocks: string[];
}

/** Drop `.`/`..` segments so a ref can never escape its `scripts/`/`blocks/` root. */
function sanitizeRefSegments(name: string): string {
    return name.split('/').filter(part => part && part !== '.' && part !== '..').join('/');
}

/** Normalize a block ref to `blocks/{name}.block.json`. */
export function normalizeBlockRef(ref: string): string {
    const raw = String(ref || '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
    const name = raw.startsWith('blocks/') ? raw.slice('blocks/'.length) : raw;
    return `blocks/${sanitizeRefSegments(name.replace(/\.block\.json$/, ''))}.block.json`;
}

/** Normalize a script ref to a `scripts/{name}.js` file name. */
export function normalizeScriptName(ref: string): string {
    const name = sanitizeRefSegments(
        String(ref || '').trim().replace(/\\/g, '/').replace(/^\.\//, '')
            .replace(/^scripts\//, '').replace(/\.js$/, '')
    );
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
