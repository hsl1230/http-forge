/**
 * Script Completion Provider Module
 * Single Responsibility: Provide IntelliSense for the HTTP Forge script surface
 *
 * The single source of truth is `.http-forge/assets/http-forge-globals.d.ts`.
 * Monaco's TypeScript worker cannot run in the webview (CSP blocks the blob
 * worker), so `addExtraLib` yields no completions on its own. This catalog must
 * therefore cover every global declared in that `.d.ts`:
 *
 * - API aliases: pm, ctx, hf (shared surface)
 * - Legacy/global helpers: postman, request, response, responseBody,
 *   responseCode, responseHeaders, responseTime, responseCookies, tests,
 *   environment, globals, data, iteration, jsonStringify, jsonParse, xml2Json
 * - Libraries: CryptoJS, _ (lodash), moment, querystring, tv4
 * - Variable scopes, request/response, test/assertion, cookies, execution,
 *   visualizer, info and vault members
 */

// ─── API Catalog ─────────────────────────────────────────────────────────────
// Each entry: { label, insertText, detail, documentation, kind? }
// kind defaults to Method; override with 'Property', 'Function', 'Snippet', 'Variable'

/**
 * Top-level members on hf / pm / ctx
 */
const ROOT_MEMBERS = [
    // Variable scopes
    { label: 'variables', detail: 'Merged variable scope (cascading lookup)', kind: 'Module', doc: 'Cascading variable access: environment → collection → global → session.\nMethods: `get(key)`, `set(key, value)`, `has(key)`, `unset(key)`, `clear()`, `toObject()`, `replaceIn(str)`' },
    { label: 'environment', detail: 'Environment variables', kind: 'Module', doc: 'Current environment variables.\nMethods: `get(key)`, `set(key, value)`, `has(key)`, `unset(key)`, `clear()`, `toObject()`\nProperty: `name`' },
    { label: 'session', detail: 'Session variables (persisted across requests)', kind: 'Module', doc: 'Session variables persisted in workspace state.\nMethods: `get(key)`, `set(key, value)`, `has(key)`, `unset(key)`, `clear()`, `toObject()`' },
    { label: 'globals', detail: 'Global variables', kind: 'Module', doc: 'Global variables from environments.json.\nMethods: `get(key)`, `set(key, value)`, `has(key)`, `unset(key)`, `clear()`, `toObject()`' },
    { label: 'collectionVariables', detail: 'Collection-scoped variables', kind: 'Module', doc: 'Variables scoped to the current collection.\nMethods: `get(key)`, `set(key, value)`, `has(key)`, `unset(key)`, `clear()`, `toObject()`' },
    { label: 'iterationData', detail: 'Data for the current iteration', kind: 'Module', doc: 'Iteration data row (CSV/JSON).\nMethods: `get(key)`, `has(key)`, `toObject()`, `toJSON()`' },
    { label: 'request', detail: 'Request object (modifiable in pre-request)', kind: 'Module', doc: 'The HTTP request being sent.\nProperties: `url`, `method`, `headers`, `body`\nModifiable in pre-request scripts.' },
    { label: 'response', detail: 'Response object (available in post-response)', kind: 'Module', doc: 'The HTTP response received.\nProperties: `status`, `code`, `statusText`, `headers`, `body`, `cookies`, `responseTime`, `responseSize`\nMethods: `json()`, `text()`, `reason()`, `getHeader(name)`, `getCookie(name)`' },
    { label: 'cookies', detail: 'Cookie management', kind: 'Module', doc: 'Domain-aware cookie operations.\nMethods: `get(name)`, `set(name, value)`, `has(name)`, `list()`, `jar()`, `remove(name)`, `clear()`' },
    { label: 'test', detail: 'Define a test assertion', kind: 'Function', insertText: 'test(\'${1:Test name}\', () => {\n    ${2:// assertions}\n});', snippet: true, doc: 'Define a named test:\n```js\nhf.test(\'Status is 200\', () => {\n    hf.expect(hf.response.status).to.equal(200);\n});\n```' },
    { label: 'expect', detail: 'Chai-style expect assertion', kind: 'Function', insertText: 'expect(${1:value})', snippet: true, doc: 'Chai-style assertion chain:\n```js\nhf.expect(value).to.equal(expected);\nhf.expect(arr).to.include(item);\nhf.expect(obj).to.have.property(\'key\');\n```' },
    { label: 'sendRequest', detail: 'Send an HTTP request from script', kind: 'Function', insertText: 'sendRequest(${1:urlOrOptions})', snippet: true, doc: 'Send an HTTP request:\n```js\nhf.sendRequest(\'https://api.example.com/data\', (err, res) => {\n    console.log(res.json());\n});\n// or with options:\nhf.sendRequest({ url, method: \'POST\', headers: {}, body: {} });\n```' },
    { label: 'info', detail: 'Request execution info', kind: 'Module', doc: 'Execution metadata.\nProperties: `eventName`, `requestName`, `requestId`, `iteration`, `iterationCount`' },
    { label: 'execution', detail: 'Suite flow control', kind: 'Module', doc: 'Flow control for suite runs.\nMethods: `setNextRequest(name|null)`, `skipRequest()`, `runRequest(target, cb?)`\nProperty: `location`' },
    { label: 'visualizer', detail: 'Render visual output', kind: 'Module', doc: 'Visualizer output shown in the run report.\nMethods: `set(template, data?)`, `clear()`' },
    { label: 'setNextRequest', detail: 'Jump to a named request (top-level alias)', kind: 'Function', insertText: 'setNextRequest(\'${1:request name}\')', snippet: true, doc: 'Top-level alias for `pm.execution.setNextRequest(name)`. Pass `null` to stop.' },
    { label: 'vault', detail: 'Secret provider access', kind: 'Module', doc: 'Read-only access to configured secret providers.\nMethod: `get(key)` returns a Promise<string | undefined>.\nExample:\n```js\nconst password = await pm.vault.get(\'gcp/http-forge-bundle.sit.CI_PP_SQD05_T012_PASSWORD\');\npm.variables.set(\'resolvedPassword\', password);\n```' },
];

const LODASH_MEMBERS = [
    { label: 'add', detail: 'Lodash add', kind: 'Method', insertText: 'add(${1})', snippet: true },
    { label: 'assign', detail: 'Lodash assign', kind: 'Method', insertText: 'assign(${1})', snippet: true },
    { label: 'assignIn', detail: 'Lodash assignIn', kind: 'Method', insertText: 'assignIn(${1})', snippet: true },
    { label: 'assignInWith', detail: 'Lodash assignInWith', kind: 'Method', insertText: 'assignInWith(${1})', snippet: true },
    { label: 'assignWith', detail: 'Lodash assignWith', kind: 'Method', insertText: 'assignWith(${1})', snippet: true },
    { label: 'at', detail: 'Lodash at', kind: 'Method', insertText: 'at(${1})', snippet: true },
    { label: 'attempt', detail: 'Lodash attempt', kind: 'Method', insertText: 'attempt(${1})', snippet: true },
    { label: 'bindAll', detail: 'Lodash bindAll', kind: 'Method', insertText: 'bindAll(${1})', snippet: true },
    { label: 'camelCase', detail: 'Lodash camelCase', kind: 'Method', insertText: 'camelCase(${1})', snippet: true },
    { label: 'capitalize', detail: 'Lodash capitalize', kind: 'Method', insertText: 'capitalize(${1})', snippet: true },
    { label: 'ceil', detail: 'Lodash ceil', kind: 'Method', insertText: 'ceil(${1})', snippet: true },
    { label: 'chain', detail: 'Lodash chain', kind: 'Method', insertText: 'chain(${1})', snippet: true },
    { label: 'chunk', detail: 'Lodash chunk', kind: 'Method', insertText: 'chunk(${1})', snippet: true },
    { label: 'clamp', detail: 'Lodash clamp', kind: 'Method', insertText: 'clamp(${1})', snippet: true },
    { label: 'clone', detail: 'Lodash clone', kind: 'Method', insertText: 'clone(${1})', snippet: true },
    { label: 'cloneDeep', detail: 'Lodash cloneDeep', kind: 'Method', insertText: 'cloneDeep(${1})', snippet: true },
    { label: 'cloneDeepWith', detail: 'Lodash cloneDeepWith', kind: 'Method', insertText: 'cloneDeepWith(${1})', snippet: true },
    { label: 'cloneWith', detail: 'Lodash cloneWith', kind: 'Method', insertText: 'cloneWith(${1})', snippet: true },
    { label: 'compact', detail: 'Lodash compact', kind: 'Method', insertText: 'compact(${1})', snippet: true },
    { label: 'concat', detail: 'Lodash concat', kind: 'Method', insertText: 'concat(${1})', snippet: true },
    { label: 'cond', detail: 'Lodash cond', kind: 'Method', insertText: 'cond(${1})', snippet: true },
    { label: 'conforms', detail: 'Lodash conforms', kind: 'Method', insertText: 'conforms(${1})', snippet: true },
    { label: 'conformsTo', detail: 'Lodash conformsTo', kind: 'Method', insertText: 'conformsTo(${1})', snippet: true },
    { label: 'constant', detail: 'Lodash constant', kind: 'Method', insertText: 'constant(${1})', snippet: true },
    { label: 'create', detail: 'Lodash create', kind: 'Method', insertText: 'create(${1})', snippet: true },
    { label: 'deburr', detail: 'Lodash deburr', kind: 'Method', insertText: 'deburr(${1})', snippet: true },
    { label: 'defaultTo', detail: 'Lodash defaultTo', kind: 'Method', insertText: 'defaultTo(${1})', snippet: true },
    { label: 'defaults', detail: 'Lodash defaults', kind: 'Method', insertText: 'defaults(${1})', snippet: true },
    { label: 'defaultsDeep', detail: 'Lodash defaultsDeep', kind: 'Method', insertText: 'defaultsDeep(${1})', snippet: true },
    { label: 'difference', detail: 'Lodash difference', kind: 'Method', insertText: 'difference(${1})', snippet: true },
    { label: 'differenceBy', detail: 'Lodash differenceBy', kind: 'Method', insertText: 'differenceBy(${1})', snippet: true },
    { label: 'differenceWith', detail: 'Lodash differenceWith', kind: 'Method', insertText: 'differenceWith(${1})', snippet: true },
    { label: 'divide', detail: 'Lodash divide', kind: 'Method', insertText: 'divide(${1})', snippet: true },
    { label: 'drop', detail: 'Lodash drop', kind: 'Method', insertText: 'drop(${1})', snippet: true },
    { label: 'dropRight', detail: 'Lodash dropRight', kind: 'Method', insertText: 'dropRight(${1})', snippet: true },
    { label: 'dropRightWhile', detail: 'Lodash dropRightWhile', kind: 'Method', insertText: 'dropRightWhile(${1})', snippet: true },
    { label: 'dropWhile', detail: 'Lodash dropWhile', kind: 'Method', insertText: 'dropWhile(${1})', snippet: true },
    { label: 'endsWith', detail: 'Lodash endsWith', kind: 'Method', insertText: 'endsWith(${1})', snippet: true },
    { label: 'entries', detail: 'Lodash entries', kind: 'Method', insertText: 'entries(${1})', snippet: true },
    { label: 'entriesIn', detail: 'Lodash entriesIn', kind: 'Method', insertText: 'entriesIn(${1})', snippet: true },
    { label: 'eq', detail: 'Lodash eq', kind: 'Method', insertText: 'eq(${1})', snippet: true },
    { label: 'escape', detail: 'Lodash escape', kind: 'Method', insertText: 'escape(${1})', snippet: true },
    { label: 'escapeRegExp', detail: 'Lodash escapeRegExp', kind: 'Method', insertText: 'escapeRegExp(${1})', snippet: true },
    { label: 'every', detail: 'Lodash every', kind: 'Method', insertText: 'every(${1})', snippet: true },
    { label: 'extend', detail: 'Lodash extend', kind: 'Method', insertText: 'extend(${1})', snippet: true },
    { label: 'extendWith', detail: 'Lodash extendWith', kind: 'Method', insertText: 'extendWith(${1})', snippet: true },
    { label: 'fill', detail: 'Lodash fill', kind: 'Method', insertText: 'fill(${1})', snippet: true },
    { label: 'filter', detail: 'Lodash filter', kind: 'Method', insertText: 'filter(${1})', snippet: true },
    { label: 'find', detail: 'Lodash find', kind: 'Method', insertText: 'find(${1})', snippet: true },
    { label: 'findIndex', detail: 'Lodash findIndex', kind: 'Method', insertText: 'findIndex(${1})', snippet: true },
    { label: 'findKey', detail: 'Lodash findKey', kind: 'Method', insertText: 'findKey(${1})', snippet: true },
    { label: 'findLast', detail: 'Lodash findLast', kind: 'Method', insertText: 'findLast(${1})', snippet: true },
    { label: 'findLastIndex', detail: 'Lodash findLastIndex', kind: 'Method', insertText: 'findLastIndex(${1})', snippet: true },
    { label: 'findLastKey', detail: 'Lodash findLastKey', kind: 'Method', insertText: 'findLastKey(${1})', snippet: true },
    { label: 'first', detail: 'Lodash first', kind: 'Method', insertText: 'first(${1})', snippet: true },
    { label: 'flatten', detail: 'Lodash flatten', kind: 'Method', insertText: 'flatten(${1})', snippet: true },
    { label: 'flattenDeep', detail: 'Lodash flattenDeep', kind: 'Method', insertText: 'flattenDeep(${1})', snippet: true },
    { label: 'flattenDepth', detail: 'Lodash flattenDepth', kind: 'Method', insertText: 'flattenDepth(${1})', snippet: true },
    { label: 'floor', detail: 'Lodash floor', kind: 'Method', insertText: 'floor(${1})', snippet: true },
    { label: 'flow', detail: 'Lodash flow', kind: 'Method', insertText: 'flow(${1})', snippet: true },
    { label: 'flowRight', detail: 'Lodash flowRight', kind: 'Method', insertText: 'flowRight(${1})', snippet: true },
    { label: 'forEach', detail: 'Lodash forEach', kind: 'Method', insertText: 'forEach(${1})', snippet: true },
    { label: 'forIn', detail: 'Lodash forIn', kind: 'Method', insertText: 'forIn(${1})', snippet: true },
    { label: 'forInRight', detail: 'Lodash forInRight', kind: 'Method', insertText: 'forInRight(${1})', snippet: true },
    { label: 'forOwn', detail: 'Lodash forOwn', kind: 'Method', insertText: 'forOwn(${1})', snippet: true },
    { label: 'forOwnRight', detail: 'Lodash forOwnRight', kind: 'Method', insertText: 'forOwnRight(${1})', snippet: true },
    { label: 'fromPairs', detail: 'Lodash fromPairs', kind: 'Method', insertText: 'fromPairs(${1})', snippet: true },
    { label: 'functions', detail: 'Lodash functions', kind: 'Method', insertText: 'functions(${1})', snippet: true },
    { label: 'functionsIn', detail: 'Lodash functionsIn', kind: 'Method', insertText: 'functionsIn(${1})', snippet: true },
    { label: 'get', detail: 'Lodash get', kind: 'Method', insertText: 'get(${1})', snippet: true },
    { label: 'gt', detail: 'Lodash gt', kind: 'Method', insertText: 'gt(${1})', snippet: true },
    { label: 'gte', detail: 'Lodash gte', kind: 'Method', insertText: 'gte(${1})', snippet: true },
    { label: 'has', detail: 'Lodash has', kind: 'Method', insertText: 'has(${1})', snippet: true },
    { label: 'hasIn', detail: 'Lodash hasIn', kind: 'Method', insertText: 'hasIn(${1})', snippet: true },
    { label: 'head', detail: 'Lodash head', kind: 'Method', insertText: 'head(${1})', snippet: true },
    { label: 'identity', detail: 'Lodash identity', kind: 'Method', insertText: 'identity(${1})', snippet: true },
    { label: 'inRange', detail: 'Lodash inRange', kind: 'Method', insertText: 'inRange(${1})', snippet: true },
    { label: 'includes', detail: 'Lodash includes', kind: 'Method', insertText: 'includes(${1})', snippet: true },
    { label: 'indexOf', detail: 'Lodash indexOf', kind: 'Method', insertText: 'indexOf(${1})', snippet: true },
    { label: 'initial', detail: 'Lodash initial', kind: 'Method', insertText: 'initial(${1})', snippet: true },
    { label: 'intersection', detail: 'Lodash intersection', kind: 'Method', insertText: 'intersection(${1})', snippet: true },
    { label: 'intersectionBy', detail: 'Lodash intersectionBy', kind: 'Method', insertText: 'intersectionBy(${1})', snippet: true },
    { label: 'intersectionWith', detail: 'Lodash intersectionWith', kind: 'Method', insertText: 'intersectionWith(${1})', snippet: true },
    { label: 'invert', detail: 'Lodash invert', kind: 'Method', insertText: 'invert(${1})', snippet: true },
    { label: 'invertBy', detail: 'Lodash invertBy', kind: 'Method', insertText: 'invertBy(${1})', snippet: true },
    { label: 'invoke', detail: 'Lodash invoke', kind: 'Method', insertText: 'invoke(${1})', snippet: true },
    { label: 'invokeMap', detail: 'Lodash invokeMap', kind: 'Method', insertText: 'invokeMap(${1})', snippet: true },
    { label: 'invokePath', detail: 'Lodash invokePath', kind: 'Method', insertText: 'invokePath(${1})', snippet: true },
    { label: 'isArguments', detail: 'Lodash isArguments', kind: 'Method', insertText: 'isArguments(${1})', snippet: true },
    { label: 'isArray', detail: 'Lodash isArray', kind: 'Method', insertText: 'isArray(${1})', snippet: true },
    { label: 'isArrayBuffer', detail: 'Lodash isArrayBuffer', kind: 'Method', insertText: 'isArrayBuffer(${1})', snippet: true },
    { label: 'isArrayLike', detail: 'Lodash isArrayLike', kind: 'Method', insertText: 'isArrayLike(${1})', snippet: true },
    { label: 'isArrayLikeObject', detail: 'Lodash isArrayLikeObject', kind: 'Method', insertText: 'isArrayLikeObject(${1})', snippet: true },
    { label: 'isBoolean', detail: 'Lodash isBoolean', kind: 'Method', insertText: 'isBoolean(${1})', snippet: true },
    { label: 'isBuffer', detail: 'Lodash isBuffer', kind: 'Method', insertText: 'isBuffer(${1})', snippet: true },
    { label: 'isDate', detail: 'Lodash isDate', kind: 'Method', insertText: 'isDate(${1})', snippet: true },
    { label: 'isElement', detail: 'Lodash isElement', kind: 'Method', insertText: 'isElement(${1})', snippet: true },
    { label: 'isEmpty', detail: 'Lodash isEmpty', kind: 'Method', insertText: 'isEmpty(${1})', snippet: true },
    { label: 'isEqual', detail: 'Lodash isEqual', kind: 'Method', insertText: 'isEqual(${1})', snippet: true },
    { label: 'isEqualWith', detail: 'Lodash isEqualWith', kind: 'Method', insertText: 'isEqualWith(${1})', snippet: true },
    { label: 'isError', detail: 'Lodash isError', kind: 'Method', insertText: 'isError(${1})', snippet: true },
    { label: 'isFinite', detail: 'Lodash isFinite', kind: 'Method', insertText: 'isFinite(${1})', snippet: true },
    { label: 'isFunction', detail: 'Lodash isFunction', kind: 'Method', insertText: 'isFunction(${1})', snippet: true },
    { label: 'isInteger', detail: 'Lodash isInteger', kind: 'Method', insertText: 'isInteger(${1})', snippet: true },
    { label: 'isLength', detail: 'Lodash isLength', kind: 'Method', insertText: 'isLength(${1})', snippet: true },
    { label: 'isMap', detail: 'Lodash isMap', kind: 'Method', insertText: 'isMap(${1})', snippet: true },
    { label: 'isMatch', detail: 'Lodash isMatch', kind: 'Method', insertText: 'isMatch(${1})', snippet: true },
    { label: 'isMatchWith', detail: 'Lodash isMatchWith', kind: 'Method', insertText: 'isMatchWith(${1})', snippet: true },
    { label: 'isNaN', detail: 'Lodash isNaN', kind: 'Method', insertText: 'isNaN(${1})', snippet: true },
    { label: 'isNative', detail: 'Lodash isNative', kind: 'Method', insertText: 'isNative(${1})', snippet: true },
    { label: 'isNil', detail: 'Lodash isNil', kind: 'Method', insertText: 'isNil(${1})', snippet: true },
    { label: 'isNull', detail: 'Lodash isNull', kind: 'Method', insertText: 'isNull(${1})', snippet: true },
    { label: 'isNumber', detail: 'Lodash isNumber', kind: 'Method', insertText: 'isNumber(${1})', snippet: true },
    { label: 'isObject', detail: 'Lodash isObject', kind: 'Method', insertText: 'isObject(${1})', snippet: true },
    { label: 'isObjectLike', detail: 'Lodash isObjectLike', kind: 'Method', insertText: 'isObjectLike(${1})', snippet: true },
    { label: 'isPlainObject', detail: 'Lodash isPlainObject', kind: 'Method', insertText: 'isPlainObject(${1})', snippet: true },
    { label: 'isRegExp', detail: 'Lodash isRegExp', kind: 'Method', insertText: 'isRegExp(${1})', snippet: true },
    { label: 'isSafeInteger', detail: 'Lodash isSafeInteger', kind: 'Method', insertText: 'isSafeInteger(${1})', snippet: true },
    { label: 'isSet', detail: 'Lodash isSet', kind: 'Method', insertText: 'isSet(${1})', snippet: true },
    { label: 'isString', detail: 'Lodash isString', kind: 'Method', insertText: 'isString(${1})', snippet: true },
    { label: 'isSymbol', detail: 'Lodash isSymbol', kind: 'Method', insertText: 'isSymbol(${1})', snippet: true },
    { label: 'isTypedArray', detail: 'Lodash isTypedArray', kind: 'Method', insertText: 'isTypedArray(${1})', snippet: true },
    { label: 'isUndefined', detail: 'Lodash isUndefined', kind: 'Method', insertText: 'isUndefined(${1})', snippet: true },
    { label: 'isWeakMap', detail: 'Lodash isWeakMap', kind: 'Method', insertText: 'isWeakMap(${1})', snippet: true },
    { label: 'isWeakSet', detail: 'Lodash isWeakSet', kind: 'Method', insertText: 'isWeakSet(${1})', snippet: true },
    { label: 'iteratee', detail: 'Lodash iteratee', kind: 'Method', insertText: 'iteratee(${1})', snippet: true },
    { label: 'join', detail: 'Lodash join', kind: 'Method', insertText: 'join(${1})', snippet: true },
    { label: 'kebabCase', detail: 'Lodash kebabCase', kind: 'Method', insertText: 'kebabCase(${1})', snippet: true },
    { label: 'keys', detail: 'Lodash keys', kind: 'Method', insertText: 'keys(${1})', snippet: true },
    { label: 'keysIn', detail: 'Lodash keysIn', kind: 'Method', insertText: 'keysIn(${1})', snippet: true },
    { label: 'last', detail: 'Lodash last', kind: 'Method', insertText: 'last(${1})', snippet: true },
    { label: 'lastIndexOf', detail: 'Lodash lastIndexOf', kind: 'Method', insertText: 'lastIndexOf(${1})', snippet: true },
    { label: 'lowerCase', detail: 'Lodash lowerCase', kind: 'Method', insertText: 'lowerCase(${1})', snippet: true },
    { label: 'lowerFirst', detail: 'Lodash lowerFirst', kind: 'Method', insertText: 'lowerFirst(${1})', snippet: true },
    { label: 'lt', detail: 'Lodash lt', kind: 'Method', insertText: 'lt(${1})', snippet: true },
    { label: 'lte', detail: 'Lodash lte', kind: 'Method', insertText: 'lte(${1})', snippet: true },
    { label: 'map', detail: 'Lodash map', kind: 'Method', insertText: 'map(${1})', snippet: true },
    { label: 'mapKeys', detail: 'Lodash mapKeys', kind: 'Method', insertText: 'mapKeys(${1})', snippet: true },
    { label: 'mapValues', detail: 'Lodash mapValues', kind: 'Method', insertText: 'mapValues(${1})', snippet: true },
    { label: 'matches', detail: 'Lodash matches', kind: 'Method', insertText: 'matches(${1})', snippet: true },
    { label: 'matchesProperty', detail: 'Lodash matchesProperty', kind: 'Method', insertText: 'matchesProperty(${1})', snippet: true },
    { label: 'max', detail: 'Lodash max', kind: 'Method', insertText: 'max(${1})', snippet: true },
    { label: 'maxBy', detail: 'Lodash maxBy', kind: 'Method', insertText: 'maxBy(${1})', snippet: true },
    { label: 'mean', detail: 'Lodash mean', kind: 'Method', insertText: 'mean(${1})', snippet: true },
    { label: 'meanBy', detail: 'Lodash meanBy', kind: 'Method', insertText: 'meanBy(${1})', snippet: true },
    { label: 'merge', detail: 'Lodash merge', kind: 'Method', insertText: 'merge(${1})', snippet: true },
    { label: 'mergeWith', detail: 'Lodash mergeWith', kind: 'Method', insertText: 'mergeWith(${1})', snippet: true },
    { label: 'method', detail: 'Lodash method', kind: 'Method', insertText: 'method(${1})', snippet: true },
    { label: 'methodOf', detail: 'Lodash methodOf', kind: 'Method', insertText: 'methodOf(${1})', snippet: true },
    { label: 'min', detail: 'Lodash min', kind: 'Method', insertText: 'min(${1})', snippet: true },
    { label: 'minBy', detail: 'Lodash minBy', kind: 'Method', insertText: 'minBy(${1})', snippet: true },
    { label: 'mixin', detail: 'Lodash mixin', kind: 'Method', insertText: 'mixin(${1})', snippet: true },
    { label: 'multiply', detail: 'Lodash multiply', kind: 'Method', insertText: 'multiply(${1})', snippet: true },
    { label: 'noConflict', detail: 'Lodash noConflict', kind: 'Method', insertText: 'noConflict(${1})', snippet: true },
    { label: 'noop', detail: 'Lodash noop', kind: 'Method', insertText: 'noop(${1})', snippet: true },
    { label: 'nth', detail: 'Lodash nth', kind: 'Method', insertText: 'nth(${1})', snippet: true },
    { label: 'nthArg', detail: 'Lodash nthArg', kind: 'Method', insertText: 'nthArg(${1})', snippet: true },
    { label: 'omit', detail: 'Lodash omit', kind: 'Method', insertText: 'omit(${1})', snippet: true },
    { label: 'omitBy', detail: 'Lodash omitBy', kind: 'Method', insertText: 'omitBy(${1})', snippet: true },
    { label: 'over', detail: 'Lodash over', kind: 'Method', insertText: 'over(${1})', snippet: true },
    { label: 'overEvery', detail: 'Lodash overEvery', kind: 'Method', insertText: 'overEvery(${1})', snippet: true },
    { label: 'overSome', detail: 'Lodash overSome', kind: 'Method', insertText: 'overSome(${1})', snippet: true },
    { label: 'pad', detail: 'Lodash pad', kind: 'Method', insertText: 'pad(${1})', snippet: true },
    { label: 'padEnd', detail: 'Lodash padEnd', kind: 'Method', insertText: 'padEnd(${1})', snippet: true },
    { label: 'padStart', detail: 'Lodash padStart', kind: 'Method', insertText: 'padStart(${1})', snippet: true },
    { label: 'parseInt', detail: 'Lodash parseInt', kind: 'Method', insertText: 'parseInt(${1})', snippet: true },
    { label: 'pick', detail: 'Lodash pick', kind: 'Method', insertText: 'pick(${1})', snippet: true },
    { label: 'pickBy', detail: 'Lodash pickBy', kind: 'Method', insertText: 'pickBy(${1})', snippet: true },
    { label: 'property', detail: 'Lodash property', kind: 'Method', insertText: 'property(${1})', snippet: true },
    { label: 'propertyOf', detail: 'Lodash propertyOf', kind: 'Method', insertText: 'propertyOf(${1})', snippet: true },
    { label: 'pull', detail: 'Lodash pull', kind: 'Method', insertText: 'pull(${1})', snippet: true },
    { label: 'pullAll', detail: 'Lodash pullAll', kind: 'Method', insertText: 'pullAll(${1})', snippet: true },
    { label: 'pullAllBy', detail: 'Lodash pullAllBy', kind: 'Method', insertText: 'pullAllBy(${1})', snippet: true },
    { label: 'pullAllWith', detail: 'Lodash pullAllWith', kind: 'Method', insertText: 'pullAllWith(${1})', snippet: true },
    { label: 'pullAt', detail: 'Lodash pullAt', kind: 'Method', insertText: 'pullAt(${1})', snippet: true },
    { label: 'random', detail: 'Lodash random', kind: 'Method', insertText: 'random(${1})', snippet: true },
    { label: 'range', detail: 'Lodash range', kind: 'Method', insertText: 'range(${1})', snippet: true },
    { label: 'rangeRight', detail: 'Lodash rangeRight', kind: 'Method', insertText: 'rangeRight(${1})', snippet: true },
    { label: 'reduce', detail: 'Lodash reduce', kind: 'Method', insertText: 'reduce(${1})', snippet: true },
    { label: 'reduceRight', detail: 'Lodash reduceRight', kind: 'Method', insertText: 'reduceRight(${1})', snippet: true },
    { label: 'reject', detail: 'Lodash reject', kind: 'Method', insertText: 'reject(${1})', snippet: true },
    { label: 'remove', detail: 'Lodash remove', kind: 'Method', insertText: 'remove(${1})', snippet: true },
    { label: 'repeat', detail: 'Lodash repeat', kind: 'Method', insertText: 'repeat(${1})', snippet: true },
    { label: 'replace', detail: 'Lodash replace', kind: 'Method', insertText: 'replace(${1})', snippet: true },
    { label: 'result', detail: 'Lodash result', kind: 'Method', insertText: 'result(${1})', snippet: true },
    { label: 'reverse', detail: 'Lodash reverse', kind: 'Method', insertText: 'reverse(${1})', snippet: true },
    { label: 'round', detail: 'Lodash round', kind: 'Method', insertText: 'round(${1})', snippet: true },
    { label: 'runInContext', detail: 'Lodash runInContext', kind: 'Method', insertText: 'runInContext(${1})', snippet: true },
    { label: 'set', detail: 'Lodash set', kind: 'Method', insertText: 'set(${1})', snippet: true },
    { label: 'setWith', detail: 'Lodash setWith', kind: 'Method', insertText: 'setWith(${1})', snippet: true },
    { label: 'slice', detail: 'Lodash slice', kind: 'Method', insertText: 'slice(${1})', snippet: true },
    { label: 'snakeCase', detail: 'Lodash snakeCase', kind: 'Method', insertText: 'snakeCase(${1})', snippet: true },
    { label: 'some', detail: 'Lodash some', kind: 'Method', insertText: 'some(${1})', snippet: true },
    { label: 'sortedIndex', detail: 'Lodash sortedIndex', kind: 'Method', insertText: 'sortedIndex(${1})', snippet: true },
    { label: 'sortedIndexBy', detail: 'Lodash sortedIndexBy', kind: 'Method', insertText: 'sortedIndexBy(${1})', snippet: true },
    { label: 'sortedIndexOf', detail: 'Lodash sortedIndexOf', kind: 'Method', insertText: 'sortedIndexOf(${1})', snippet: true },
    { label: 'sortedLastIndex', detail: 'Lodash sortedLastIndex', kind: 'Method', insertText: 'sortedLastIndex(${1})', snippet: true },
    { label: 'sortedLastIndexBy', detail: 'Lodash sortedLastIndexBy', kind: 'Method', insertText: 'sortedLastIndexBy(${1})', snippet: true },
    { label: 'sortedLastIndexOf', detail: 'Lodash sortedLastIndexOf', kind: 'Method', insertText: 'sortedLastIndexOf(${1})', snippet: true },
    { label: 'sortedUniq', detail: 'Lodash sortedUniq', kind: 'Method', insertText: 'sortedUniq(${1})', snippet: true },
    { label: 'sortedUniqBy', detail: 'Lodash sortedUniqBy', kind: 'Method', insertText: 'sortedUniqBy(${1})', snippet: true },
    { label: 'split', detail: 'Lodash split', kind: 'Method', insertText: 'split(${1})', snippet: true },
    { label: 'startCase', detail: 'Lodash startCase', kind: 'Method', insertText: 'startCase(${1})', snippet: true },
    { label: 'startsWith', detail: 'Lodash startsWith', kind: 'Method', insertText: 'startsWith(${1})', snippet: true },
    { label: 'stubArray', detail: 'Lodash stubArray', kind: 'Method', insertText: 'stubArray(${1})', snippet: true },
    { label: 'stubFalse', detail: 'Lodash stubFalse', kind: 'Method', insertText: 'stubFalse(${1})', snippet: true },
    { label: 'stubObject', detail: 'Lodash stubObject', kind: 'Method', insertText: 'stubObject(${1})', snippet: true },
    { label: 'stubString', detail: 'Lodash stubString', kind: 'Method', insertText: 'stubString(${1})', snippet: true },
    { label: 'stubTrue', detail: 'Lodash stubTrue', kind: 'Method', insertText: 'stubTrue(${1})', snippet: true },
    { label: 'subtract', detail: 'Lodash subtract', kind: 'Method', insertText: 'subtract(${1})', snippet: true },
    { label: 'sum', detail: 'Lodash sum', kind: 'Method', insertText: 'sum(${1})', snippet: true },
    { label: 'sumBy', detail: 'Lodash sumBy', kind: 'Method', insertText: 'sumBy(${1})', snippet: true },
    { label: 'tail', detail: 'Lodash tail', kind: 'Method', insertText: 'tail(${1})', snippet: true },
    { label: 'take', detail: 'Lodash take', kind: 'Method', insertText: 'take(${1})', snippet: true },
    { label: 'takeRight', detail: 'Lodash takeRight', kind: 'Method', insertText: 'takeRight(${1})', snippet: true },
    { label: 'takeRightWhile', detail: 'Lodash takeRightWhile', kind: 'Method', insertText: 'takeRightWhile(${1})', snippet: true },
    { label: 'takeWhile', detail: 'Lodash takeWhile', kind: 'Method', insertText: 'takeWhile(${1})', snippet: true },
    { label: 'tap', detail: 'Lodash tap', kind: 'Method', insertText: 'tap(${1})', snippet: true },
    { label: 'template', detail: 'Lodash template', kind: 'Method', insertText: 'template(${1})', snippet: true },
    { label: 'thru', detail: 'Lodash thru', kind: 'Method', insertText: 'thru(${1})', snippet: true },
    { label: 'times', detail: 'Lodash times', kind: 'Method', insertText: 'times(${1})', snippet: true },
    { label: 'toArray', detail: 'Lodash toArray', kind: 'Method', insertText: 'toArray(${1})', snippet: true },
    { label: 'toFinite', detail: 'Lodash toFinite', kind: 'Method', insertText: 'toFinite(${1})', snippet: true },
    { label: 'toInteger', detail: 'Lodash toInteger', kind: 'Method', insertText: 'toInteger(${1})', snippet: true },
    { label: 'toLength', detail: 'Lodash toLength', kind: 'Method', insertText: 'toLength(${1})', snippet: true },
    { label: 'toLower', detail: 'Lodash toLower', kind: 'Method', insertText: 'toLower(${1})', snippet: true },
    { label: 'toNumber', detail: 'Lodash toNumber', kind: 'Method', insertText: 'toNumber(${1})', snippet: true },
    { label: 'toPairs', detail: 'Lodash toPairs', kind: 'Method', insertText: 'toPairs(${1})', snippet: true },
    { label: 'toPairsIn', detail: 'Lodash toPairsIn', kind: 'Method', insertText: 'toPairsIn(${1})', snippet: true },
    { label: 'toPath', detail: 'Lodash toPath', kind: 'Method', insertText: 'toPath(${1})', snippet: true },
    { label: 'toPlainObject', detail: 'Lodash toPlainObject', kind: 'Method', insertText: 'toPlainObject(${1})', snippet: true },
    { label: 'toSafeInteger', detail: 'Lodash toSafeInteger', kind: 'Method', insertText: 'toSafeInteger(${1})', snippet: true },
    { label: 'toString', detail: 'Lodash toString', kind: 'Method', insertText: 'toString(${1})', snippet: true },
    { label: 'toUpper', detail: 'Lodash toUpper', kind: 'Method', insertText: 'toUpper(${1})', snippet: true },
    { label: 'transform', detail: 'Lodash transform', kind: 'Method', insertText: 'transform(${1})', snippet: true },
    { label: 'trim', detail: 'Lodash trim', kind: 'Method', insertText: 'trim(${1})', snippet: true },
    { label: 'trimEnd', detail: 'Lodash trimEnd', kind: 'Method', insertText: 'trimEnd(${1})', snippet: true },
    { label: 'trimStart', detail: 'Lodash trimStart', kind: 'Method', insertText: 'trimStart(${1})', snippet: true },
    { label: 'truncate', detail: 'Lodash truncate', kind: 'Method', insertText: 'truncate(${1})', snippet: true },
    { label: 'unescape', detail: 'Lodash unescape', kind: 'Method', insertText: 'unescape(${1})', snippet: true },
    { label: 'union', detail: 'Lodash union', kind: 'Method', insertText: 'union(${1})', snippet: true },
    { label: 'unionBy', detail: 'Lodash unionBy', kind: 'Method', insertText: 'unionBy(${1})', snippet: true },
    { label: 'unionWith', detail: 'Lodash unionWith', kind: 'Method', insertText: 'unionWith(${1})', snippet: true },
    { label: 'uniq', detail: 'Lodash uniq', kind: 'Method', insertText: 'uniq(${1})', snippet: true },
    { label: 'uniqBy', detail: 'Lodash uniqBy', kind: 'Method', insertText: 'uniqBy(${1})', snippet: true },
    { label: 'uniqWith', detail: 'Lodash uniqWith', kind: 'Method', insertText: 'uniqWith(${1})', snippet: true },
    { label: 'uniqueId', detail: 'Lodash uniqueId', kind: 'Method', insertText: 'uniqueId(${1})', snippet: true },
    { label: 'unset', detail: 'Lodash unset', kind: 'Method', insertText: 'unset(${1})', snippet: true },
    { label: 'unzip', detail: 'Lodash unzip', kind: 'Method', insertText: 'unzip(${1})', snippet: true },
    { label: 'unzipWith', detail: 'Lodash unzipWith', kind: 'Method', insertText: 'unzipWith(${1})', snippet: true },
    { label: 'update', detail: 'Lodash update', kind: 'Method', insertText: 'update(${1})', snippet: true },
    { label: 'updateWith', detail: 'Lodash updateWith', kind: 'Method', insertText: 'updateWith(${1})', snippet: true },
    { label: 'upperCase', detail: 'Lodash upperCase', kind: 'Method', insertText: 'upperCase(${1})', snippet: true },
    { label: 'upperFirst', detail: 'Lodash upperFirst', kind: 'Method', insertText: 'upperFirst(${1})', snippet: true },
    { label: 'values', detail: 'Lodash values', kind: 'Method', insertText: 'values(${1})', snippet: true },
    { label: 'valuesIn', detail: 'Lodash valuesIn', kind: 'Method', insertText: 'valuesIn(${1})', snippet: true },
    { label: 'without', detail: 'Lodash without', kind: 'Method', insertText: 'without(${1})', snippet: true },
    { label: 'words', detail: 'Lodash words', kind: 'Method', insertText: 'words(${1})', snippet: true },
    { label: 'xor', detail: 'Lodash xor', kind: 'Method', insertText: 'xor(${1})', snippet: true },
    { label: 'xorBy', detail: 'Lodash xorBy', kind: 'Method', insertText: 'xorBy(${1})', snippet: true },
    { label: 'xorWith', detail: 'Lodash xorWith', kind: 'Method', insertText: 'xorWith(${1})', snippet: true },
    { label: 'zip', detail: 'Lodash zip', kind: 'Method', insertText: 'zip(${1})', snippet: true },
    { label: 'zipObject', detail: 'Lodash zipObject', kind: 'Method', insertText: 'zipObject(${1})', snippet: true },
    { label: 'zipObjectDeep', detail: 'Lodash zipObjectDeep', kind: 'Method', insertText: 'zipObjectDeep(${1})', snippet: true },
    { label: 'zipWith', detail: 'Lodash zipWith', kind: 'Method', insertText: 'zipWith(${1})', snippet: true }
];

/**
 * Members for variable scopes: variables, environment, session, globals, collectionVariables
 */
const VARIABLE_SCOPE_MEMBERS = [
    { label: 'get', detail: 'Get variable value', insertText: 'get(\'${1:key}\')', snippet: true, doc: 'Get a variable by key. Returns `undefined` if not found.' },
    { label: 'set', detail: 'Set variable value', insertText: 'set(\'${1:key}\', ${2:value})', snippet: true, doc: 'Set a variable key-value pair.' },
    { label: 'has', detail: 'Check if variable exists', insertText: 'has(\'${1:key}\')', snippet: true, doc: 'Returns `true` if the key exists in this scope.' },
    { label: 'unset', detail: 'Remove a variable', insertText: 'unset(\'${1:key}\')', snippet: true, doc: 'Remove a variable by key.' },
    { label: 'clear', detail: 'Remove all variables', insertText: 'clear()', doc: 'Clear all variables in this scope.' },
    { label: 'toObject', detail: 'Get all variables as object', insertText: 'toObject()', doc: 'Returns a plain object `{ key: value, ... }` of all variables.' },
];

/**
 * Extra members on `variables` (merged scope)
 */
const MERGED_SCOPE_EXTRAS = [
    { label: 'replaceIn', detail: 'Resolve {{}} templates in a string', insertText: 'replaceIn(\'${1:string with {{vars}}}\')', snippet: true, doc: 'Replace `{{variable}}` placeholders in a string using the cascading variable lookup.\nSupports filters, dynamic vars, and JS expressions.' },
];

/**
 * Extra members on `environment`
 */
const ENVIRONMENT_EXTRAS = [
    { label: 'name', detail: 'Current environment name', kind: 'Property', doc: 'The name of the currently selected environment.' },
];

/**
 * Members for request object
 */
const REQUEST_MEMBERS = [
    { label: 'url', detail: 'Request URL', kind: 'Property', doc: 'The full request URL. Modifiable in pre-request scripts.' },
    { label: 'method', detail: 'HTTP method (GET, POST, …)', kind: 'Property', doc: 'The HTTP method. Modifiable in pre-request scripts.' },
    { label: 'headers', detail: 'Request headers', kind: 'Module', doc: 'Request headers object.\nMethods: `add({key, value})`, `get(name)`, `has(name)`, `remove(name)`, `update({key, value})`, `upsert({key, value})`' },
    { label: 'body', detail: 'Request body', kind: 'Module', doc: 'Request body object.\nProperties: `mode` (raw/formdata/urlencoded/file/graphql/none), `raw`, `formdata`, `urlencoded`, `graphql`' },
    { label: 'params', detail: 'Path parameters', kind: 'Property', doc: 'Path parameters object `{ paramName: value }`.' },
    { label: 'query', detail: 'Query parameters', kind: 'Property', doc: 'Query parameters object `{ key: value }`.' },
    { label: 'auth', detail: 'Request auth', kind: 'Property', doc: 'Request authentication configuration.' },
    { label: 'certificate', detail: 'Client certificate', kind: 'Property', doc: 'Client certificate configuration.' },
    { label: 'description', detail: 'Request description', kind: 'Property', doc: 'The request description, or `null`.' },
    { label: 'name', detail: 'Request name', kind: 'Property', doc: 'The request name, or `null`.' },
    { label: 'id', detail: 'Request ID', kind: 'Property', doc: 'The unique request ID, or `null`.' },
    { label: 'disabled', detail: 'Disabled flag', kind: 'Property', doc: 'Whether the request is disabled.' },
    { label: 'messages', detail: 'Script messages', kind: 'Property', doc: 'Messages emitted by scripts.' },
    { label: 'methodPath', detail: 'Method path', kind: 'Property', doc: 'Internal method path metadata.' },
    { label: 'metadata', detail: 'Request metadata', kind: 'Property', doc: 'Additional request metadata entries.' },
    { label: 'settings', detail: 'Request settings', kind: 'Property', doc: 'Request settings such as timeout, redirects, and SSL.' },
    { label: 'getHeaders', detail: 'Get effective headers', insertText: 'getHeaders(${1})', snippet: true, doc: 'Get the request headers as they will be sent.' },
    { label: 'setHeader', detail: 'Set a request header', insertText: 'setHeader(\'${1:name}\', \'${2:value}\')', snippet: true, doc: 'Set a request header (convenience alias for `headers.upsert`).' },
    { label: 'removeHeader', detail: 'Remove a request header', insertText: 'removeHeader(\'${1:name}\')', snippet: true, doc: 'Remove a request header (convenience alias for `headers.remove`).' },
];

/**
 * Members for request.url (HttpForgeRequestUrl)
 */
const REQUEST_URL_MEMBERS = [
    { label: 'toString', detail: 'URL as string', insertText: 'toString()', doc: 'Return the full URL as a string.' },
    { label: 'valueOf', detail: 'URL as string', insertText: 'valueOf()', doc: 'Return the full URL as a string.' },
    { label: 'getHost', detail: 'Host part of the URL', insertText: 'getHost()', doc: 'Return the host (including port when present).' },
    { label: 'getPath', detail: 'Path part of the URL', insertText: 'getPath()', doc: 'Return the URL path.' },
    { label: 'getPathWithQuery', detail: 'Path plus query string', insertText: 'getPathWithQuery()', doc: 'Return the URL path with the query string appended.' },
    { label: 'getQueryString', detail: 'Query string', insertText: 'getQueryString()', doc: 'Return the raw query string.' },
    { label: 'getRemote', detail: 'Remote URL', insertText: 'getRemote()', doc: 'Return the remote URL used for the request.' },
    { label: 'getOAuth1BaseUrl', detail: 'OAuth1 base URL', insertText: 'getOAuth1BaseUrl()', doc: 'Return the base URL used for OAuth1 signature calculation.' },
    { label: 'protocol', detail: 'URL protocol', kind: 'Property', doc: 'The URL protocol (e.g. `https:`).' },
    { label: 'host', detail: 'Host segments', kind: 'Property', doc: 'Array of host segments.' },
    { label: 'port', detail: 'URL port', kind: 'Property', doc: 'The URL port.' },
    { label: 'path', detail: 'Path segments', kind: 'Property', doc: 'Array of path segments.' },
    { label: 'hash', detail: 'URL hash', kind: 'Property', doc: 'The URL hash fragment.' },
    { label: 'query', detail: 'Query parameters', kind: 'Module', doc: 'Query object.\nMethods: `get(key)`, `has(key)`, `toObject()`, `each(cb)`' },
];

/**
 * Members for request.url.query (HttpForgeRequestUrlQuery)
 */
const URL_QUERY_MEMBERS = [
    { label: 'toObject', detail: 'All query params as object', insertText: 'toObject()', doc: 'Return all query parameters as a plain object.' },
    { label: 'has', detail: 'Check if param exists', insertText: 'has(\'${1:key}\')', snippet: true, doc: 'Return `true` if the query parameter exists.' },
    { label: 'get', detail: 'Get a query param', insertText: 'get(\'${1:key}\')', snippet: true, doc: 'Return a query parameter value.' },
    { label: 'each', detail: 'Iterate query params', insertText: 'each((${1:param}) => { ${2} })', snippet: true, doc: 'Iterate over `{ key, value }` query parameters.' },
];

/**
 * Members for test function namespace
 */
const TEST_MEMBERS = [
    { label: 'skip', detail: 'Record a skipped test', insertText: 'skip(\'${1:Test name}\', () => { ${2} })', snippet: true, doc: 'Record a skipped test. The callback is not executed.' },
    { label: 'fail', detail: 'Record an immediate failure', insertText: 'fail(\'${1:Test name}\')', snippet: true, doc: 'Record an immediate test failure.' },
    { label: 'warn', detail: 'Record a warning', insertText: 'warn(\'${1:Test name}\', () => { ${2} })', snippet: true, doc: 'Record a warning. Thrown callback errors become warning details and never fail the request.' },
    { label: 'index', detail: 'Next test index', insertText: 'index()', doc: 'Zero-based index of the next test in execution order.' },
];

/**
 * Members for request.headers
 */
const REQUEST_HEADERS_MEMBERS = [
    { label: 'add', detail: 'Add a header', insertText: 'add({ key: \'${1:name}\', value: \'${2:value}\' })', snippet: true, doc: 'Add a new header to the request.' },
    { label: 'get', detail: 'Get header value', insertText: 'get(\'${1:name}\')', snippet: true, doc: 'Get header value (case-insensitive lookup).' },
    { label: 'has', detail: 'Check if header exists', insertText: 'has(\'${1:name}\')', snippet: true, doc: 'Check if a header exists (case-insensitive).' },
    { label: 'remove', detail: 'Remove a header', insertText: 'remove(\'${1:name}\')', snippet: true, doc: 'Remove a header (case-insensitive).' },
    { label: 'update', detail: 'Update existing header', insertText: 'update({ key: \'${1:name}\', value: \'${2:value}\' })', snippet: true, doc: 'Update an existing header (no-op if not found).' },
    { label: 'upsert', detail: 'Update or insert header', insertText: 'upsert({ key: \'${1:name}\', value: \'${2:value}\' })', snippet: true, doc: 'Update header if exists, otherwise insert it.' },
    { label: 'toObject', detail: 'All headers as object', insertText: 'toObject()', doc: 'Return all headers as a plain object.' },
    { label: 'each', detail: 'Iterate headers', insertText: 'each((${1:header}) => { ${2} })', snippet: true, doc: 'Iterate over `{ key, value }` headers.' },
];

/**
 * Members for a read-only header list (response.headers, HttpForgeHeaderList)
 */
const HEADER_LIST_MEMBERS = [
    { label: 'get', detail: 'Get header value', insertText: 'get(\'${1:name}\')', snippet: true, doc: 'Get a header value (case-insensitive).' },
    { label: 'has', detail: 'Check if header exists', insertText: 'has(\'${1:name}\')', snippet: true, doc: 'Return `true` if the header exists (case-insensitive).' },
    { label: 'toObject', detail: 'All headers as object', insertText: 'toObject()', doc: 'Return all headers as a plain object.' },
    { label: 'each', detail: 'Iterate headers', insertText: 'each((${1:header}) => { ${2} })', snippet: true, doc: 'Iterate over `{ key, value }` headers.' },
];

/**
 * Members for request.body
 */
const REQUEST_BODY_MEMBERS = [
    { label: 'mode', detail: 'Body type (raw, formdata, urlencoded, …)', kind: 'Property', doc: 'Body mode: `raw`, `formdata`, `urlencoded`, `file`, `graphql`, `none`.' },
    { label: 'raw', detail: 'Raw body content', kind: 'Property', doc: 'The raw body string (when mode is "raw").' },
    { label: 'formdata', detail: 'Form data entries', kind: 'Property', doc: 'Array of `{ key, value, type, enabled }` for multipart form data.' },
    { label: 'urlencoded', detail: 'URL-encoded form data', kind: 'Property', doc: 'Array of `{ key, value, enabled }` for URL-encoded form data.' },
    { label: 'graphql', detail: 'GraphQL query and variables', kind: 'Property', doc: 'Object with `query` and `variables` strings.' },
];

/**
 * Members for response object
 */
const RESPONSE_MEMBERS = [
    { label: 'status', detail: 'HTTP status code', kind: 'Property', doc: 'The HTTP status code (e.g. 200, 404).' },
    { label: 'code', detail: 'HTTP status code (alias)', kind: 'Property', doc: 'Alias for `status`.' },
    { label: 'statusText', detail: 'HTTP status text', kind: 'Property', doc: 'The status text (e.g. "OK", "Not Found").' },
    { label: 'headers', detail: 'Response headers', kind: 'Property', doc: 'Response headers as `{ name: value }` object.' },
    { label: 'body', detail: 'Response body', kind: 'Property', doc: 'The response body (string or parsed object).' },
    { label: 'cookies', detail: 'Response cookies', kind: 'Property', doc: 'Cookies from the response as `{ name: value }` object.' },
    { label: 'responseTime', detail: 'Response time in ms', kind: 'Property', doc: 'How long the request took in milliseconds.' },
    { label: 'responseSize', detail: 'Response size in bytes', kind: 'Property', doc: 'Size of the response body in bytes.' },
    { label: 'json', detail: 'Parse body as JSON', insertText: 'json()', doc: 'Parse the response body as JSON. Returns the parsed object.' },
    { label: 'text', detail: 'Get body as text', insertText: 'text()', doc: 'Get the response body as a string.' },
    { label: 'reason', detail: 'Get status text', insertText: 'reason()', doc: 'Returns the status text (alias for `statusText`).' },
    { label: 'getHeader', detail: 'Get response header', insertText: 'getHeader(\'${1:name}\')', snippet: true, doc: 'Get a response header value (case-insensitive).' },
    { label: 'getCookie', detail: 'Get response cookie', insertText: 'getCookie(\'${1:name}\')', snippet: true, doc: 'Get a cookie value by name.' },
    { label: 'cookie', detail: 'Get response cookie (alias)', insertText: 'cookie(\'${1:name}\')', snippet: true, doc: 'Alias for `getCookie(name)`.' },
    { label: 'hasCookie', detail: 'Check if cookie exists', insertText: 'hasCookie(\'${1:name}\')', snippet: true, doc: 'Returns `true` if the named cookie exists.' },
    { label: 'to', detail: 'Response assertions', kind: 'Module', doc: 'Response assertion chain.\n`to.have.status(200)`, `to.have.header("Content-Type")`, `to.be.ok()`' },
];

/**
 * Members for response.to
 */
const RESPONSE_TO_MEMBERS = [
    { label: 'have', detail: 'Assertion: have', kind: 'Module', doc: 'Chain to `have.status()`, `have.header()`, `have.body()`, `have.jsonBody()`.' },
    { label: 'be', detail: 'Assertion: be', kind: 'Module', doc: 'Chain to `be.ok()`, `be.error()`, `be.clientError()`, `be.serverError()`.' },
];

/**
 * Members for response.to.have
 */
const RESPONSE_TO_HAVE_MEMBERS = [
    { label: 'status', detail: 'Assert status code', insertText: 'status(${1:200})', snippet: true, doc: 'Assert the response has a specific status code.' },
    { label: 'header', detail: 'Assert header exists', insertText: 'header(\'${1:name}\')', snippet: true, doc: 'Assert a response header exists (optionally with a specific value).' },
    { label: 'body', detail: 'Assert body content', insertText: 'body(${1})', snippet: true, doc: 'Assert the response body matches.' },
    { label: 'jsonBody', detail: 'Assert JSON body', insertText: 'jsonBody(${1})', snippet: true, doc: 'Assert the response JSON body matches.' },
    { label: 'jsonSchema', detail: 'Assert JSON schema', insertText: 'jsonSchema(${1:schema})', snippet: true, doc: 'Assert the response body validates against a JSON Schema.' },
];

/**
 * Members for response.to.be
 */
const RESPONSE_TO_BE_MEMBERS = [
    { label: 'ok', detail: 'Assert 2xx status', insertText: 'ok()', doc: 'Assert the response is OK (status 200-299).' },
    { label: 'success', detail: 'Assert success status', insertText: 'success()', doc: 'Assert the response is successful (status 200-299).' },
    { label: 'error', detail: 'Assert 4xx/5xx status', insertText: 'error()', doc: 'Assert the response is an error (status 400+).' },
    { label: 'clientError', detail: 'Assert 4xx status', insertText: 'clientError()', doc: 'Assert the response is a client error (status 400-499).' },
    { label: 'serverError', detail: 'Assert 5xx status', insertText: 'serverError()', doc: 'Assert the response is a server error (status 500-599).' },
];

/**
 * Members for cookies object
 */
const COOKIES_MEMBERS = [
    { label: 'get', detail: 'Get cookie value', insertText: 'get(\'${1:name}\')', snippet: true, doc: 'Get a cookie value by name.' },
    { label: 'set', detail: 'Set a cookie', insertText: 'set(\'${1:name}\', \'${2:value}\')', snippet: true, doc: 'Set a cookie for the current domain.' },
    { label: 'has', detail: 'Check if cookie exists', insertText: 'has(\'${1:name}\')', snippet: true, doc: 'Returns `true` if the named cookie exists.' },
    { label: 'list', detail: 'List all cookies', insertText: 'list()', doc: 'Returns array of `{ name, value }` for all cookies.' },
    { label: 'jar', detail: 'Get all cookies as object', insertText: 'jar()', doc: 'Returns a plain object `{ name: value, ... }` of all cookies.' },
    { label: 'remove', detail: 'Remove a cookie', insertText: 'remove(\'${1:name}\')', snippet: true, doc: 'Remove a cookie by name.' },
    { label: 'clear', detail: 'Clear all cookies', insertText: 'clear()', doc: 'Clear all cookies.' },
];

/**
 * Members for expect() chain
 */
const EXPECT_CHAIN_MEMBERS = [
    { label: 'to', detail: 'Chain: to', kind: 'Property', doc: 'Chain for readability: `expect(x).to.equal(y)`' },
    { label: 'be', detail: 'Chain: be', kind: 'Property', doc: 'Chain for readability: `expect(x).to.be.ok`' },
    { label: 'have', detail: 'Chain: have', kind: 'Property', doc: 'Chain for readability: `expect(x).to.have.property("key")`' },
    { label: 'not', detail: 'Negate assertion', kind: 'Property', doc: 'Negate the assertion: `expect(x).to.not.equal(y)`' },
    { label: 'equal', detail: 'Assert strict equality', insertText: 'equal(${1:expected})', snippet: true, doc: 'Assert strict equality (`===`).' },
    { label: 'eql', detail: 'Assert deep equality', insertText: 'eql(${1:expected})', snippet: true, doc: 'Assert deep equality.' },
    { label: 'property', detail: 'Assert property exists', insertText: 'property(\'${1:name}\')', snippet: true, doc: 'Assert the value has a property with the given name.' },
    { label: 'include', detail: 'Assert inclusion', insertText: 'include(${1:value})', snippet: true, doc: 'Assert the value includes the given value (string/array).' },
    { label: 'oneOf', detail: 'Assert is one of values', insertText: 'oneOf([${1}])', snippet: true, doc: 'Assert the value is one of the given values.' },
    { label: 'match', detail: 'Assert regex match', insertText: 'match(/${1}/)', snippet: true, doc: 'Assert the value matches the given regex.' },
    { label: 'above', detail: 'Assert greater than', insertText: 'above(${1:number})', snippet: true, doc: 'Assert the value is above (>) the given number.' },
    { label: 'below', detail: 'Assert less than', insertText: 'below(${1:number})', snippet: true, doc: 'Assert the value is below (<) the given number.' },
    { label: 'greaterThan', detail: 'Assert greater than (alias)', insertText: 'greaterThan(${1:number})', snippet: true, doc: 'Alias for `above()`.' },
    { label: 'lessThan', detail: 'Assert less than (alias)', insertText: 'lessThan(${1:number})', snippet: true, doc: 'Alias for `below()`.' },
    { label: 'within', detail: 'Assert within range', insertText: 'within(${1:start}, ${2:end})', snippet: true, doc: 'Assert the value is within the given range [start, end].' },
    { label: 'length', detail: 'Assert length', insertText: 'length(${1:len})', snippet: true, doc: 'Assert the length of the value.' },
    { label: 'ok', detail: 'Assert truthy', kind: 'Property', doc: 'Assert the value is truthy.' },
    { label: 'true', detail: 'Assert true', kind: 'Property', doc: 'Assert the value is strictly `true`.' },
    { label: 'false', detail: 'Assert false', kind: 'Property', doc: 'Assert the value is strictly `false`.' },
    { label: 'null', detail: 'Assert null', kind: 'Property', doc: 'Assert the value is `null`.' },
    { label: 'undefined', detail: 'Assert undefined', kind: 'Property', doc: 'Assert the value is `undefined`.' },
    { label: 'empty', detail: 'Assert empty', kind: 'Property', doc: 'Assert the value is empty (empty string, array, or object).' },
];

/**
 * Members for execution object
 */
const EXECUTION_MEMBERS = [
    { label: 'setNextRequest', detail: 'Jump to a named request', insertText: 'setNextRequest(\'${1:request name}\')', snippet: true, doc: 'Jump to a named request in the suite. Pass `null` to stop after the current request.' },
    { label: 'skipRequest', detail: 'Skip the HTTP call', insertText: 'skipRequest()', doc: 'Skip the HTTP call. Only valid in pre-request scripts.' },
    { label: 'runRequest', detail: 'Run another request', insertText: 'runRequest(\'${1:request name}\', (err, res) => { ${2} })', snippet: true, doc: 'Run another request by name or definition. Resolves with the response.' },
    { label: 'location', detail: 'Current execution location', kind: 'Module', doc: 'Execution location.\nProperties: `current`, `currentRequestName`, `eventName`' },
];

/**
 * Members for execution.location (HttpForgeExecutionLocation)
 */
const LOCATION_MEMBERS = [
    { label: 'current', detail: 'Current location', kind: 'Property', doc: 'The current execution location.' },
    { label: 'currentRequestName', detail: 'Current request name', kind: 'Property', doc: 'Name of the request currently executing.' },
    { label: 'eventName', detail: 'Current event', kind: 'Property', doc: 'The current event name (`prerequest` or `test`).' },
    { label: 'toString', detail: 'Location as string', insertText: 'toString()', doc: 'Return the location as a string.' },
];

/**
 * Members for visualizer object (HttpForgeVisualizer)
 */
const VISUALIZER_MEMBERS = [
    { label: 'set', detail: 'Render a template', insertText: 'set(\'${1:template}\', ${2:data})', snippet: true, doc: 'Render a visualizer template with optional data.' },
    { label: 'clear', detail: 'Clear visualizer output', insertText: 'clear()', doc: 'Clear any visualizer output.' },
];

/**
 * Members for pm.iterationData (HttpForgePm.iterationData)
 */
const ITERATION_DATA_MEMBERS = [
    { label: 'get', detail: 'Get an iteration value', insertText: 'get(\'${1:key}\')', snippet: true, doc: 'Get a value from the current iteration data row.' },
    { label: 'has', detail: 'Check if iteration value exists', insertText: 'has(\'${1:key}\')', snippet: true, doc: 'Return `true` if the key exists in the iteration data.' },
    { label: 'toObject', detail: 'Iteration data as object', insertText: 'toObject()', doc: 'Return the current iteration data row as a plain object.' },
    { label: 'toJSON', detail: 'Iteration data as JSON', insertText: 'toJSON()', doc: 'Return the current iteration data row as a JSON string.' },
];

/**
 * Members for the legacy postman object (HttpForgePostman)
 */
const POSTMAN_MEMBERS = [
    { label: 'setNextRequest', detail: 'Jump to a named request', insertText: 'setNextRequest(\'${1:request name}\')', snippet: true, doc: 'Legacy alias for `pm.execution.setNextRequest(name)`.' },
    { label: 'setGlobalVariable', detail: 'Set a global variable', insertText: 'setGlobalVariable(\'${1:key}\', ${2:value})', snippet: true, doc: 'Set a global variable (legacy).' },
    { label: 'getGlobalVariable', detail: 'Get a global variable', insertText: 'getGlobalVariable(\'${1:key}\')', snippet: true, doc: 'Get a global variable (legacy).' },
    { label: 'clearGlobalVariable', detail: 'Clear a global variable', insertText: 'clearGlobalVariable(\'${1:key}\')', snippet: true, doc: 'Remove a global variable (legacy).' },
    { label: 'setEnvironmentVariable', detail: 'Set an environment variable', insertText: 'setEnvironmentVariable(\'${1:key}\', ${2:value})', snippet: true, doc: 'Set an environment variable (legacy).' },
    { label: 'getEnvironmentVariable', detail: 'Get an environment variable', insertText: 'getEnvironmentVariable(\'${1:key}\')', snippet: true, doc: 'Get an environment variable (legacy).' },
    { label: 'clearEnvironmentVariable', detail: 'Clear an environment variable', insertText: 'clearEnvironmentVariable(\'${1:key}\')', snippet: true, doc: 'Remove an environment variable (legacy).' },
    { label: 'getResponseHeader', detail: 'Get a response header', insertText: 'getResponseHeader(\'${1:name}\')', snippet: true, doc: 'Get a response header value (legacy).' },
    { label: 'getResponseCookie', detail: 'Get a response cookie', insertText: 'getResponseCookie(\'${1:name}\')', snippet: true, doc: 'Get a response cookie (legacy).' },
];

/**
 * Members for responseCode (HttpForgeResponseCode)
 */
const RESPONSE_CODE_MEMBERS = [
    { label: 'code', detail: 'HTTP status code', kind: 'Property', doc: 'The numeric status code (e.g. 200).' },
    { label: 'name', detail: 'Status name', kind: 'Property', doc: 'The status name (e.g. `OK`).' },
    { label: 'detail', detail: 'Status detail', kind: 'Property', doc: 'A human-readable status detail.' },
];

/**
 * Members for response.cookies (HttpForgeCookieList)
 */
const RESPONSE_COOKIES_MEMBERS = [
    { label: 'get', detail: 'Get a cookie value', insertText: 'get(\'${1:name}\')', snippet: true, doc: 'Get a cookie value by name.' },
    { label: 'one', detail: 'Get a cookie object', insertText: 'one(\'${1:name}\')', snippet: true, doc: 'Get a cookie object by name.' },
    { label: 'has', detail: 'Check if a cookie exists', insertText: 'has(\'${1:name}\')', snippet: true, doc: 'Return `true` if the named cookie exists.' },
    { label: 'toObject', detail: 'Cookies as object', insertText: 'toObject()', doc: 'Return all cookies as a plain object.' },
    { label: 'all', detail: 'All cookies', insertText: 'all()', doc: 'Return all cookie objects.' },
    { label: 'each', detail: 'Iterate cookies', insertText: 'each((${1:cookie}) => { ${2} })', snippet: true, doc: 'Iterate over cookies.' },
    { label: 'count', detail: 'Cookie count', insertText: 'count()', doc: 'Return the number of cookies.' },
    { label: 'idx', detail: 'Cookie by index', insertText: 'idx(${1:index})', snippet: true, doc: 'Return a cookie by index.' },
];

/**
 * Members for CryptoJS (crypto-js)
 */
const CRYPTOJS_MEMBERS = [
    { label: 'MD5', detail: 'MD5 hash', insertText: 'MD5(${1:message})', snippet: true, doc: 'Compute an MD5 hash.' },
    { label: 'SHA1', detail: 'SHA-1 hash', insertText: 'SHA1(${1:message})', snippet: true, doc: 'Compute a SHA-1 hash.' },
    { label: 'SHA256', detail: 'SHA-256 hash', insertText: 'SHA256(${1:message})', snippet: true, doc: 'Compute a SHA-256 hash.' },
    { label: 'SHA512', detail: 'SHA-512 hash', insertText: 'SHA512(${1:message})', snippet: true, doc: 'Compute a SHA-512 hash.' },
    { label: 'AES', detail: 'AES encryption', kind: 'Module', doc: '`AES.encrypt(message, key)`, `AES.decrypt(ciphertext, key)`' },
    { label: 'enc', detail: 'Encoders', kind: 'Module', doc: 'Encoders: `Utf8`, `Hex`, `Base64`' },
];

const CRYPTOJS_AES_MEMBERS = [
    { label: 'encrypt', detail: 'Encrypt a message', insertText: 'encrypt(${1:message}, ${2:key})', snippet: true, doc: 'Encrypt a message. Call `.toString()` on the result.' },
    { label: 'decrypt', detail: 'Decrypt a ciphertext', insertText: 'decrypt(${1:ciphertext}, ${2:key})', snippet: true, doc: 'Decrypt a ciphertext. Call `.toString(enc)` on the result.' },
];

const CRYPTOJS_ENC_MEMBERS = [
    { label: 'Utf8', detail: 'UTF-8 encoder', kind: 'Property', doc: 'UTF-8 string encoder.' },
    { label: 'Hex', detail: 'Hex encoder', kind: 'Property', doc: 'Hex encoder/decoder.' },
    { label: 'Base64', detail: 'Base64 encoder', kind: 'Property', doc: 'Base64 encoder/decoder.' },
];

/**
 * Members for moment (Moment.js-compatible shim)
 */
const MOMENT_MEMBERS = [
    { label: 'utc', detail: 'UTC moment', insertText: 'utc(${1})', snippet: true, doc: 'Create a moment in UTC.' },
    { label: '__isShim', detail: 'Shim marker', kind: 'Property', doc: '`true` when the lightweight shim is in use.' },
    { label: '__warning', detail: 'Shim warning', kind: 'Property', doc: 'Warning text emitted by the shim.' },
];

/**
 * Members for querystring (Node querystring module)
 */
const QUERYSTRING_MEMBERS = [
    { label: 'parse', detail: 'Parse a query string', insertText: 'parse(${1:str})', snippet: true, doc: 'Parse a query string into an object.' },
    { label: 'stringify', detail: 'Serialize to a query string', insertText: 'stringify(${1:obj})', snippet: true, doc: 'Serialize an object into a query string.' },
    { label: 'escape', detail: 'Escape a string', insertText: 'escape(${1:str})', snippet: true, doc: 'Percent-encode a string.' },
    { label: 'unescape', detail: 'Unescape a string', insertText: 'unescape(${1:str})', snippet: true, doc: 'Decode a percent-encoded string.' },
];

/**
 * Members for tv4 (optional JSON Schema validator)
 */
const TV4_MEMBERS = [
    { label: 'validate', detail: 'Validate data against a schema', insertText: 'validate(${1:data}, ${2:schema})', snippet: true, doc: 'Return `true` if the data validates against the JSON Schema.' },
];

/**
 * Top-level globals declared in http-forge-globals.d.ts.
 * Used to suggest globally available identifiers as the user types.
 */
const GLOBAL_MEMBERS = [
    { label: 'pm', detail: 'HTTP Forge script API (aliases: ctx, hf)', kind: 'Variable', doc: 'Primary HTTP Forge/Postman-compatible script API.' },
    { label: 'ctx', detail: 'Alias for pm', kind: 'Variable', doc: 'Alias of `pm`.' },
    { label: 'hf', detail: 'Alias for pm', kind: 'Variable', doc: 'Alias of `pm`.' },
    { label: 'postman', detail: 'Legacy Postman compatibility API', kind: 'Variable', doc: 'Legacy helpers: `setGlobalVariable`, `setEnvironmentVariable`, `getResponseHeader`, `getResponseCookie`.' },
    { label: 'request', detail: 'Current request object', kind: 'Variable', doc: 'The HTTP request being sent.' },
    { label: 'response', detail: 'Current response object', kind: 'Variable', doc: 'The HTTP response received (post-response scripts).' },
    { label: 'responseBody', detail: 'Response body (any)', kind: 'Variable', doc: 'The raw response body.' },
    { label: 'responseCode', detail: 'Response status info', kind: 'Variable', doc: 'Object `{ code, name, detail }`.' },
    { label: 'responseHeaders', detail: 'Response headers', kind: 'Variable', doc: 'Response headers as `{ name: value }`.' },
    { label: 'responseTime', detail: 'Response time in ms', kind: 'Variable', doc: 'Request duration in milliseconds.' },
    { label: 'responseCookies', detail: 'Response cookies', kind: 'Variable', doc: 'Array of response cookies.' },
    { label: 'tests', detail: 'Legacy test result map', kind: 'Variable', doc: 'Object of test name → boolean result.' },
    { label: 'environment', detail: 'Environment variables map', kind: 'Variable', doc: 'Plain object of environment variables.' },
    { label: 'globals', detail: 'Global variables map', kind: 'Variable', doc: 'Plain object of global variables.' },
    { label: 'data', detail: 'Iteration data', kind: 'Variable', doc: 'Plain object of iteration data.' },
    { label: 'iteration', detail: 'Current iteration index', kind: 'Variable', doc: 'The current (zero-based) iteration index.' },
    { label: 'jsonStringify', detail: 'JSON.stringify helper', kind: 'Function', insertText: 'jsonStringify(${1:value})', snippet: true, doc: 'Alias for `JSON.stringify`.' },
    { label: 'jsonParse', detail: 'JSON.parse helper', kind: 'Function', insertText: 'jsonParse(${1:text})', snippet: true, doc: 'Alias for `JSON.parse`.' },
    { label: 'xml2Json', detail: 'Convert XML to JSON', kind: 'Function', insertText: 'xml2Json(${1:xmlString})', snippet: true, doc: 'Convert an XML string into a JSON object.' },
    { label: 'CryptoJS', detail: 'CryptoJS library', kind: 'Variable', doc: '`MD5`, `SHA1`, `SHA256`, `SHA512`, `AES`, `enc`.' },
    { label: '_', detail: 'Lodash utility library', kind: 'Variable', doc: 'Lodash collection/array/object/string utilities.' },
    { label: 'moment', detail: 'Moment.js-compatible date helper', kind: 'Function', insertText: 'moment(${1})', snippet: true, doc: 'Create a moment. Also `moment.utc()`.' },
    { label: 'querystring', detail: 'Node querystring module', kind: 'Variable', doc: '`parse`, `stringify`, `escape`, `unescape`.' },
    { label: 'tv4', detail: 'JSON Schema validator (optional)', kind: 'Variable', doc: '`validate(data, schema)` when installed.' },
];

/**
 * Members for vault object
 */
const VAULT_MEMBERS = [
    { label: 'get', detail: 'Get a secret value', insertText: 'get(\'${1:provider/path}\')', snippet: true, doc: 'Read a secret from a configured provider. Returns a Promise<string | undefined>.\nExample:\n```js\nconst password = await pm.vault.get(\'gcp/http-forge-bundle.sit.CI_PP_SQD05_T012_PASSWORD\');\n```' },
    { label: 'set', detail: 'Not supported', kind: 'Property', doc: 'Read-only in HTTP Forge. Use environment variables or `{{secret:provider/path}}` tokens instead.' },
    { label: 'unset', detail: 'Not supported', kind: 'Property', doc: 'Read-only in HTTP Forge. Use environment variables or `{{secret:provider/path}}` tokens instead.' },
];

/**
 * Members for info object
 */
const INFO_MEMBERS = [
    { label: 'eventName', detail: 'Current event (prerequest/test)', kind: 'Property', doc: 'The script event: `"prerequest"` or `"test"`.' },
    { label: 'requestName', detail: 'Name of the request', kind: 'Property', doc: 'The name of the current request.' },
    { label: 'requestId', detail: 'Request ID', kind: 'Property', doc: 'The unique ID of the current request.' },
    { label: 'iteration', detail: 'Current iteration index', kind: 'Property', doc: 'The current iteration index (0-based).' },
    { label: 'iterationCount', detail: 'Total iteration count', kind: 'Property', doc: 'Total number of iterations.' },
];

// ─── Path Resolution ─────────────────────────────────────────────────────────

/** The three aliases that share the same API surface. */
const API_ROOTS = ['hf', 'pm', 'ctx'];

/**
 * Every additional global declared in http-forge-globals.d.ts. These are
 * completed both as bare identifiers (GLOBAL_MEMBERS) and after a dot.
 */
const GLOBAL_ROOTS = [
    '_', 'postman', 'request', 'response', 'responseBody', 'responseCode',
    'responseHeaders', 'responseTime', 'responseCookies', 'tests',
    'environment', 'globals', 'data', 'iteration', 'jsonStringify',
    'jsonParse', 'xml2Json', 'CryptoJS', 'moment', 'querystring', 'tv4',
];

// Longest-first so prefixes (response vs responseCode) resolve correctly.
const ROOT_TOKEN_PATTERN = [...API_ROOTS, ...GLOBAL_ROOTS]
    .sort((a, b) => b.length - a.length)
    .join('|');

const API_ROOT_REGEX = new RegExp(
    `\\b(${ROOT_TOKEN_PATTERN})((?:\\.[a-zA-Z_]\\w*)*)\\.\\s*(\\w*)$`
);
const API_ROOT_DOT_ONLY_REGEX = new RegExp(`\\b(${ROOT_TOKEN_PATTERN})\\.$`);

/**
 * Given text up to the cursor, extract the dotted path starting from any
 * declared script global. Returns null if the cursor is not in such a chain,
 * or an object with:
 *   root: 'pm'|'ctx'|'hf'|'_'|'CryptoJS'|...
 *   segments: ['variables', 'get'] etc.
 *   partial: the last incomplete segment (for matching)
 */
function parseApiPath(textUntilPosition) {
    const match = textUntilPosition.match(API_ROOT_REGEX);
    if (match) {
        const root = match[1];
        const middle = match[2]; // e.g. ".variables" or ".response.to"
        const partial = match[3] || '';
        const segments = middle ? middle.split('.').filter(Boolean) : [];
        return { root, segments, partial };
    }

    // Match: pm. or _. or CryptoJS. with nothing after the dot yet
    const dotOnly = textUntilPosition.match(API_ROOT_DOT_ONLY_REGEX);
    if (dotOnly) {
        return { root: dotOnly[1], segments: [], partial: '' };
    }

    return null;
}

/**
 * Resolve which member list to show for a given root + path.
 */
function resolveMemberList(root, segments) {
    // Non-API globals resolve from the global catalog.
    if (!API_ROOTS.includes(root)) {
        return resolveGlobalMemberList(root, segments);
    }

    if (segments.length === 0) {
        return ROOT_MEMBERS;
    }

    const first = segments[0];

    // Variable scopes
    if (['globals', 'collectionVariables', 'session'].includes(first)) {
        return VARIABLE_SCOPE_MEMBERS;
    }
    if (first === 'variables') {
        return [...VARIABLE_SCOPE_MEMBERS, ...MERGED_SCOPE_EXTRAS];
    }
    if (first === 'environment') {
        return [...VARIABLE_SCOPE_MEMBERS, ...ENVIRONMENT_EXTRAS];
    }

    // Request
    if (first === 'request') {
        if (segments.length === 1) return REQUEST_MEMBERS;
        if (segments[1] === 'url') {
            if (segments.length === 2) return REQUEST_URL_MEMBERS;
            if (segments[2] === 'query') return URL_QUERY_MEMBERS;
            return [];
        }
        if (segments[1] === 'headers') return REQUEST_HEADERS_MEMBERS;
        if (segments[1] === 'body') return REQUEST_BODY_MEMBERS;
        return [];
    }

    // Response
    if (first === 'response') {
        if (segments.length === 1) return RESPONSE_MEMBERS;
        if (segments[1] === 'to') {
            if (segments.length === 2) return RESPONSE_TO_MEMBERS;
            if (segments[2] === 'have') return RESPONSE_TO_HAVE_MEMBERS;
            if (segments[2] === 'be') return RESPONSE_TO_BE_MEMBERS;
            return [];
        }
        if (segments[1] === 'headers') return HEADER_LIST_MEMBERS;
        if (segments[1] === 'cookies') return RESPONSE_COOKIES_MEMBERS;
        return [];
    }

    // Cookies
    if (first === 'cookies') {
        return COOKIES_MEMBERS;
    }

    // Info
    if (first === 'info') {
        return INFO_MEMBERS;
    }

    // Iteration data
    if (first === 'iterationData') {
        return ITERATION_DATA_MEMBERS;
    }

    // Test namespace
    if (first === 'test') {
        return TEST_MEMBERS;
    }

    // Execution
    if (first === 'execution') {
        if (segments.length === 1) return EXECUTION_MEMBERS;
        if (segments[1] === 'location') return LOCATION_MEMBERS;
        return [];
    }

    // Visualizer
    if (first === 'visualizer') {
        return VISUALIZER_MEMBERS;
    }

    // Vault
    if (first === 'vault') {
        return VAULT_MEMBERS;
    }

    return [];
}

/**
 * Resolve members for a non-API global (lodash, CryptoJS, querystring, …).
 */
function resolveGlobalMemberList(root, segments) {
    if (segments.length === 0) {
        switch (root) {
            case '_': return LODASH_MEMBERS;
            case 'postman': return POSTMAN_MEMBERS;
            case 'request': return REQUEST_MEMBERS;
            case 'response': return RESPONSE_MEMBERS;
            case 'responseCode': return RESPONSE_CODE_MEMBERS;
            case 'CryptoJS': return CRYPTOJS_MEMBERS;
            case 'moment': return MOMENT_MEMBERS;
            case 'querystring': return QUERYSTRING_MEMBERS;
            case 'tv4': return TV4_MEMBERS;
            default: return [];
        }
    }

    // Structured globals reuse the pm member resolvers for nesting.
    if (root === 'request') {
        return resolveMemberList('pm', ['request', ...segments]);
    }
    if (root === 'response') {
        return resolveMemberList('pm', ['response', ...segments]);
    }
    if (root === 'CryptoJS') {
        if (segments[0] === 'AES') return CRYPTOJS_AES_MEMBERS;
        if (segments[0] === 'enc') return CRYPTOJS_ENC_MEMBERS;
        return [];
    }
    return [];
}

// ─── Expect Chain Detection ──────────────────────────────────────────────────

/**
 * Detect if cursor is inside an expect chain: expect(…).to.xxx
 * Returns partial word for filtering, or null if not in expect chain.
 */
function parseExpectChain(textUntilPosition) {
    // Match patterns like:
    // expect(x).to.  or  hf.expect(x).to.be.
    const regex = /\b(?:hf|pm|ctx)?\.?expect\([^)]*\)((?:\.[a-zA-Z_]\w*)*)\.\s*(\w*)$/;
    const match = textUntilPosition.match(regex);
    if (match) {
        return { partial: match[2] || '' };
    }
    return null;
}

// ─── Provider Creation ───────────────────────────────────────────────────────

/**
 * Build Monaco completion items from a member list.
 *
 * @param {Array} members - Member definitions
 * @param {string} partial - Partial text typed (for range calculation)
 * @param {Object} range - Monaco range for replacement
 * @returns {Array} Monaco CompletionItem[]
 */
function buildCompletionItems(members, partial, range) {
    return members.map((m, i) => {
        const isSnippet = !!m.snippet;
        const kindMap = {
            'Module': monaco.languages.CompletionItemKind.Module,
            'Property': monaco.languages.CompletionItemKind.Property,
            'Function': monaco.languages.CompletionItemKind.Function,
            'Snippet': monaco.languages.CompletionItemKind.Snippet,
            'Variable': monaco.languages.CompletionItemKind.Variable,
            'Method': monaco.languages.CompletionItemKind.Method,
        };
        const kind = kindMap[m.kind] || monaco.languages.CompletionItemKind.Method;

        return {
            label: m.label,
            kind,
            insertText: m.insertText || m.label,
            insertTextRules: isSnippet
                ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
                : undefined,
            detail: m.detail || '',
            documentation: m.doc ? { value: m.doc } : undefined,
            range,
            sortText: String(i).padStart(3, '0')
        };
    });
}

/**
 * Create a Monaco completion provider for script API (hf/pm/ctx).
 *
 * @returns {import('monaco-editor').languages.CompletionItemProvider}
 */
function createScriptCompletionProvider() {
    return {
        triggerCharacters: ['.'],

        provideCompletionItems(model, position) {
            const textUntilPosition = model.getValueInRange({
                startLineNumber: position.lineNumber,
                startColumn: 1,
                endLineNumber: position.lineNumber,
                endColumn: position.column
            });

            // ── 1. Check for expect() chain ──────────────────────────────
            const expectPath = parseExpectChain(textUntilPosition);
            if (expectPath) {
                const range = {
                    startLineNumber: position.lineNumber,
                    endLineNumber: position.lineNumber,
                    startColumn: position.column - expectPath.partial.length,
                    endColumn: position.column
                };
                return { suggestions: buildCompletionItems(EXPECT_CHAIN_MEMBERS, expectPath.partial, range) };
            }

            // ── 2. Declared global chain (pm., _.map, CryptoJS.AES., …) ──
            const apiPath = parseApiPath(textUntilPosition);
            if (apiPath) {
                const members = resolveMemberList(apiPath.root, apiPath.segments);
                if (members.length === 0) {
                    return { suggestions: [] };
                }
                const range = {
                    startLineNumber: position.lineNumber,
                    endLineNumber: position.lineNumber,
                    startColumn: position.column - apiPath.partial.length,
                    endColumn: position.column
                };
                return { suggestions: buildCompletionItems(members, apiPath.partial, range) };
            }

            // ── 3. Bare global identifier (e.g. "respo", "Crypto") ──────
            const globalMatch = textUntilPosition.match(/(?:^|[^\w$])([A-Za-z_$][\w$]*)$/);
            if (globalMatch) {
                const partial = globalMatch[1];
                const range = {
                    startLineNumber: position.lineNumber,
                    endLineNumber: position.lineNumber,
                    startColumn: position.column - partial.length,
                    endColumn: position.column
                };
                return { suggestions: buildCompletionItems(GLOBAL_MEMBERS, partial, range) };
            }

            return { suggestions: [] };
        }
    };
}

// ─── Registration ────────────────────────────────────────────────────────────

/**
 * Register script API completion provider for JavaScript language (used by script editors).
 *
 * @returns {import('monaco-editor').IDisposable[]} Disposables
 */
function registerScriptCompletionProviders() {
    const provider = createScriptCompletionProvider();
    const disposables = [];

    // Only register for JavaScript — hf/pm/ctx API is only valid in script editors
    try {
        disposables.push(
            monaco.languages.registerCompletionItemProvider('javascript', provider)
        );
    } catch (e) {
        console.warn('[ScriptCompletion] Could not register for "javascript":', e.message);
    }

    return disposables;
}

// ─── Exports ─────────────────────────────────────────────────────────────────

export { registerScriptCompletionProviders };

// Expose the registration helper for non-bundled editors (folder/collection)
// that load this module directly as an ES module.
if (typeof window !== 'undefined') {
    window.registerHttpForgeScriptCompletions = registerScriptCompletionProviders;
}
