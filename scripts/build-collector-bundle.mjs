#!/usr/bin/env node
/**
 * 确定性构建灵屿（Lingyu）官方单文件零依赖本机采集组件：
 * - 复用工作区已安装的 TypeScript 与 Next 内置 Webpack，零新增依赖；
 * - 完整打包 packages/collector/src（七类解析器、扫描器、统一同步引擎、幂等宿主钩子装卸、受限入网换证与只读 MCP）；
 * - 输出人类可审计的 ESM 单文件产物 + SHA-256 校验清单：
 *   1) apps/web/public/collector/lingyu-collector.mjs & manifest.json（供官方同源 /api/collector/bundle 下发）
 *   2) dist/release/lingyu-collector-v<version>.mjs & .sha256 & manifest.json（供离线审计与发行校验）
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const REPO_ROOT = process.cwd();
const COLLECTOR_SRC = path.resolve(REPO_ROOT, 'packages/collector/src');
const PUBLIC_OUT_DIR = path.resolve(REPO_ROOT, 'apps/web/public/collector');
const RELEASE_OUT_DIR = path.resolve(REPO_ROOT, 'dist/release');

const ts = require(require.resolve('typescript', { paths: [REPO_ROOT, path.join(REPO_ROOT, 'apps/web')] }));
const webpack = require(require.resolve('next/dist/compiled/webpack/bundle5.js', {
  paths: [REPO_ROOT, path.join(REPO_ROOT, 'apps/web')],
}))().webpack;

const VERSION = (() => {
  const installerSrc = fs.readFileSync(path.join(COLLECTOR_SRC, 'harness/installer.ts'), 'utf8');
  const m = installerSrc.match(/COLLECTOR_BUNDLE_VERSION\s*=\s*'([^']+)'/);
  if (!m) throw new Error('Unable to read COLLECTOR_BUNDLE_VERSION from installer.ts');
  return m[1];
})();

function transpileTree(srcDir, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstBase = path.join(outDir, entry.name);
    if (entry.isDirectory()) {
      transpileTree(srcPath, dstBase);
      continue;
    }
    if (!entry.name.endsWith('.ts')) continue;
    const raw = fs.readFileSync(srcPath, 'utf8');
    // 将相对 .ts 导入改写为 .mjs 以便 webpack 准确解析
    const rewritten = raw.replace(/(from\s+['"]\.[^'"]+)\.ts(['"])/g, '$1.mjs$2');
    const transpiled = ts.transpileModule(rewritten, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
      },
      fileName: srcPath,
    });
    const outFile = dstBase.replace(/\.ts$/, '.mjs');
    fs.writeFileSync(outFile, transpiled.outputText, 'utf8');
  }
}

async function bundleWithWebpack(entryFile, outDir) {
  return new Promise((resolve, reject) => {
    const compiler = webpack({
      mode: 'production',
      target: 'node20',
      entry: entryFile,
      experiments: { outputModule: true },
      output: {
        path: outDir,
        filename: 'lingyu-collector.mjs',
        module: true,
        chunkFormat: 'module',
      },
      externalsType: 'module',
      externals: [
        ({ request }, callback) => {
          if (request && request.startsWith('node:')) {
            return callback(null, `module ${request}`);
          }
          return callback();
        },
      ],
      optimization: {
        // 保持可读、可审计的干净单文件产物
        minimize: false,
      },
      node: false,
      stats: 'errors-warnings',
    });

    compiler.run((err, stats) => {
      compiler.close(() => {});
      if (err) return reject(err);
      if (stats?.hasErrors()) {
        return reject(new Error(stats.toString({ colors: false, errors: true })));
      }
      resolve();
    });
  });
}

async function main() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-collector-build-'));
  const tmpJs = path.join(tmpRoot, 'js');
  const tmpBundle = path.join(tmpRoot, 'bundle');
  try {
    transpileTree(COLLECTOR_SRC, tmpJs);
    fs.mkdirSync(tmpBundle, { recursive: true });
    await bundleWithWebpack(path.join(tmpJs, 'harness/cli.mjs'), tmpBundle);

    let bundleText = fs.readFileSync(path.join(tmpBundle, 'lingyu-collector.mjs'), 'utf8');
    // 清理可能重复的 shebang，统一在顶部写入唯一 #!/usr/bin/env node 与审计头
    bundleText = bundleText.replace(/^#!.*\n/gm, '');
    const header = [
      '#!/usr/bin/env node',
      `/* Lingyu Official Local Collector Bundle v${VERSION} — auditable, zero-dependency, usage:write only, zero code/prompt upload */`,
      '',
    ].join('\n');
    const finalBundle = header + bundleText.replace(/^(\/\*{6}\/|})[ \t]+$/gm, '$1').trimEnd() + '\n';
    const sha256 = crypto.createHash('sha256').update(finalBundle, 'utf8').digest('hex');
    const bytes = Buffer.byteLength(finalBundle, 'utf8');

    const manifest = {
      name: '@lingyu/collector',
      version: VERSION,
      filename: 'lingyu-collector.mjs',
      sha256,
      bytes,
      minNodeVersion: '20.0.0',
      supportedTools: [
        'claude-code',
        'codex',
        'antigravity',
        'workbuddy',
        'gemini-cli',
        'opencode',
        'cline',
      ],
      hookSupportedTools: [
        'claude-code',
        'codex',
        'antigravity',
        'gemini-cli',
        'workbuddy',
        'opencode',
        'cline',
      ],
    };

    fs.mkdirSync(PUBLIC_OUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(PUBLIC_OUT_DIR, 'lingyu-collector.mjs'), finalBundle, { encoding: 'utf8', mode: 0o755 });
    fs.writeFileSync(path.join(PUBLIC_OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

    fs.mkdirSync(RELEASE_OUT_DIR, { recursive: true });
    const releaseFile = `lingyu-collector-v${VERSION}.mjs`;
    fs.writeFileSync(path.join(RELEASE_OUT_DIR, releaseFile), finalBundle, { encoding: 'utf8', mode: 0o755 });
    fs.writeFileSync(path.join(RELEASE_OUT_DIR, `${releaseFile}.sha256`), `${sha256}  ${releaseFile}\n`, 'utf8');
    fs.writeFileSync(
      path.join(RELEASE_OUT_DIR, `lingyu-collector-v${VERSION}-manifest.json`),
      JSON.stringify({ ...manifest, releaseFile }, null, 2) + '\n',
      'utf8',
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          version: VERSION,
          bytes,
          sha256,
          publicBundle: 'apps/web/public/collector/lingyu-collector.mjs',
          releaseBundle: `dist/release/${releaseFile}`,
        },
        null,
        2,
      ),
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[build-collector-bundle] failed:', err);
  process.exit(1);
});
