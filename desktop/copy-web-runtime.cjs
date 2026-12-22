const { cp } = require('node:fs/promises');
const path = require('node:path');

module.exports = async ({ appOutDir, packager }) => {
  const source = path.resolve(__dirname, '../apps/web/.next-build/standalone');
  const app = path.join(appOutDir, `${packager.appInfo.productFilename}.app`);
  await cp(source, path.join(app, 'Contents', 'Resources', 'web'), {
    recursive: true,
    verbatimSymlinks: true,
  });
};
