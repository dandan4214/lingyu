const { cp, readFile, writeFile } = require('node:fs/promises');
const { execFile } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');

const run = promisify(execFile);

async function resolveCloudDefaults() {
  let url = process.env.LINGYU_SUPABASE_URL?.trim() || '';
  let key = process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY?.trim() || '';
  if (!url || !key) {
    const envPath = process.env.LINGYU_CLOUD_ENV_FILE
      || path.join(os.homedir(), 'Library', 'Application Support', 'Lingyu', 'cloud-beta.env');
    try {
      const text = await readFile(envPath, 'utf8');
      for (const line of text.split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (!match) continue;
        const val = match[2].trim().replace(/^["']|["']$/g, '');
        if (match[1] === 'LINGYU_SUPABASE_URL' && !url) url = val;
        if (match[1] === 'LINGYU_SUPABASE_PUBLISHABLE_KEY' && !key) key = val;
      }
    } catch {
      // 未提供云端配置时，安装包保持纯本地离线模式
    }
  }
  if (!url || !key) return null;
  return {
    LINGYU_SUPABASE_URL: url,
    LINGYU_SUPABASE_PUBLISHABLE_KEY: key,
  };
}

module.exports = async ({ appOutDir, electronPlatformName, packager }) => {
  const source = path.resolve(__dirname, '../apps/web/.next-build/standalone');
  const app = path.join(appOutDir, `${packager.appInfo.productFilename}.app`);
  const resourcesDir = path.join(app, 'Contents', 'Resources');
  await cp(source, path.join(resourcesDir, 'web'), {
    recursive: true,
    verbatimSymlinks: true,
  });

  if (process.env.LINGYU_LOCAL_ONLY !== '1') {
    const cloudDefaults = await resolveCloudDefaults();
    if (cloudDefaults) {
      await writeFile(
        path.join(resourcesDir, 'cloud-defaults.json'),
        `${JSON.stringify(cloudDefaults, null, 2)}\n`,
        'utf8',
      );
    }
  }

  // Seal the modified Electron bundle for Apple Silicon beta builds without a Developer ID.
  if (electronPlatformName === 'darwin' && packager.platformSpecificBuildOptions.identity === null) {
    await run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', app]);
    await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
  }
};
