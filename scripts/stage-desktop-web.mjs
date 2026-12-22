import { cp, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const web = fileURLToPath(new URL('../apps/web/', import.meta.url));
const build = path.join(web, '.next-build');
const standalone = path.join(build, 'standalone', 'apps', 'web');

await stat(path.join(standalone, 'server.js'));
await Promise.all([
  cp(path.join(build, 'static'), path.join(standalone, '.next-build', 'static'), { recursive: true }),
  cp(path.join(web, 'public'), path.join(standalone, 'public'), { recursive: true }),
]);
