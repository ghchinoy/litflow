import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default function () {
  const manifestPath = path.resolve(
    __dirname,
    '../../../examples/manifest.json'
  );
  const items = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const categories = [...new Set(items.map((item) => item.category))];
  const difficulties = ['beginner', 'intermediate', 'advanced'].filter((d) =>
    items.some((item) => item.difficulty === d)
  );

  return {
    items,
    categories,
    difficulties,
    total: items.length,
  };
}
