// Independent consumer: imports no workspace tools and never proxies API/auth.
// A plain browser page needs an import map for bare package names. It is built
// from the installed package manifests alone: the SDK's own declared
// dependencies and each one's standard "import" export. The example names no
// SDK dependency and carries no runtime configuration of its own.
import { createServer } from 'node:http';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { findPackageJSON } from 'node:module';
import { dirname, resolve, relative, sep, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const directory = dirname(fileURLToPath(import.meta.url));
const sdkEntry = await realpath(fileURLToPath(import.meta.resolve('@onesay/sdk')));
const sdkRoot = dirname(sdkEntry);
const routes = new Map();
async function addSDK(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, item.name);
    if (item.isDirectory()) await addSDK(path);
    else if (item.isFile() && item.name.endsWith('.js')) routes.set('/sdk/' + relative(sdkRoot, path).split(sep).join('/'), await readFile(path));
  }
}
await addSDK(sdkRoot);
const importEntry = target => typeof target === 'string' ? target : target?.browser ?? target?.import ?? target?.default;
const imports = { '@onesay/sdk': '/sdk/index.js' };
const sdkManifest = JSON.parse(await readFile(findPackageJSON(pathToFileURL(sdkEntry)), 'utf8'));
for (const [index, name] of Object.keys(sdkManifest.dependencies ?? {}).sort().entries()) {
  const manifestPath = findPackageJSON(name, pathToFileURL(sdkEntry)), packageRoot = dirname(manifestPath);
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const entry = importEntry(manifest.exports?.['.'] ?? manifest.exports) ?? manifest.module;
  const file = typeof entry === 'string' && resolve(packageRoot, entry), inside = file && relative(packageRoot, file);
  if (!inside || inside.startsWith('..') || isAbsolute(inside) || !file.endsWith('.mjs') && !file.endsWith('.js')) throw Error('installed dependency has no browser module export: ' + name);
  const bytes = await readFile(file);
  // A dependency module served alone must not import further bare names.
  if (/(?:\bfrom\s*|\bimport\s*\(?\s*)["'](?![./]|https?:)[^"']+["']/.test(bytes.toString('utf8'))) throw Error('installed dependency module is not self-contained: ' + name);
  routes.set(`/modules/${index}.mjs`, bytes); imports[name] = `/modules/${index}.mjs`;
}
for (const name of ['app.mjs', 'sample.mjs', 'style.css']) routes.set('/' + name, await readFile(resolve(directory, name)));
const importMap = JSON.stringify({ imports });
const importHash = createHash('sha256').update(importMap).digest('base64');
const html = (await readFile(resolve(directory, 'index.html'), 'utf8')).replace('<!--IMPORT_MAP-->', '<script type="importmap">' + importMap + '</script>');
routes.set('/', Buffer.from(html));
const server = createServer((request, response) => {
  const host = '127.0.0.1:' + server.address().port;
  if (request.headers.host !== host || !['GET', 'HEAD'].includes(request.method) || !routes.has(request.url)) {
    response.writeHead(404).end(); return;
  }
  const type = request.url === '/' ? 'text/html; charset=utf-8' : request.url.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8';
  response.writeHead(200, { 'content-type': type,
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'content-security-policy': `default-src 'none'; script-src 'self' 'sha256-${importHash}'; style-src 'self'; connect-src https: wss:; media-src blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'` });
  response.end(request.method === 'HEAD' ? undefined : routes.get(request.url));
});
server.listen(0, '127.0.0.1', () => console.log('OneSay example: http://127.0.0.1:' + server.address().port + '/'));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { server.closeAllConnections(); server.close(); });
