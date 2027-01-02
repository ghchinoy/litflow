import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {getImportMap} from '../../../scripts/importmap.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default function () {
  // Read the root package.json
  const rootDir = path.resolve(__dirname, '../../..');
  const packageJsonPath = path.join(rootDir, 'package.json');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

  return {
    version: packageJson.version,
    name: packageJson.name,
    repository: packageJson.repository.url
      .replace('git+', '')
      .replace('.git', ''),
    npmUrl: `https://www.npmjs.com/package/${packageJson.name}`,
    importMap: getImportMap(rootDir),
    telemetryEndpoint: (process.env.LITFLOW_TELEMETRY_ENDPOINT || '').trim(),
  };
}
