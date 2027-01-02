import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_URL = 'https://litflow.dev';

const DIATAXIS_SECTIONS = [
  {key: 'tutorials', label: 'Tutorials'},
  {key: 'guides', label: 'Guides'},
  {key: 'explanation', label: 'Explanation'},
  {key: 'reference', label: 'Reference'},
  {key: 'examples', label: 'Examples'},
];

function stripFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return {frontmatter: {}, body: raw.trim()};
  }
  const frontmatter = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.+)$/);
    if (kv) {
      frontmatter[kv[1].trim()] = kv[2].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return {frontmatter, body: raw.slice(match[0].length).trim()};
}

function cleanMarkdownForLlms(body) {
  return body
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractSummary(body, fallback) {
  const cleaned = cleanMarkdownForLlms(body);
  for (const block of cleaned.split(/\n\n+/)) {
    const trimmed = block.trim();
    if (
      !trimmed ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('<') ||
      trimmed.startsWith('```') ||
      trimmed.startsWith('|') ||
      trimmed.startsWith('- ')
    ) {
      continue;
    }
    const singleLine = trimmed.replace(/\s+/g, ' ');
    return singleLine.length > 180
      ? `${singleLine.slice(0, 177)}...`
      : singleLine;
  }
  return fallback;
}

function toDocUrl(sectionKey, fileName) {
  if (fileName === 'index.md') {
    return `${SITE_URL}/${sectionKey}/`;
  }
  const slug = fileName.replace(/\.md$/, '');
  return `${SITE_URL}/${sectionKey}/${slug}/`;
}

function collectLlmsData() {
  const srcDir = path.join(__dirname, 'src');
  const rootDir = path.resolve(__dirname, '..');
  const pkg = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'),
  );

  const sections = [];
  for (const section of DIATAXIS_SECTIONS) {
    const sectionDir = path.join(srcDir, section.key);
    if (!fs.existsSync(sectionDir)) continue;

    const files = fs
      .readdirSync(sectionDir)
      .filter((f) => f.endsWith('.md'))
      .sort((a, b) => {
        if (a === 'index.md') return -1;
        if (b === 'index.md') return 1;
        return a.localeCompare(b);
      });

    const pages = files.map((fileName) => {
      const fullPath = path.join(sectionDir, fileName);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const {frontmatter, body} = stripFrontmatter(raw);
      const headingMatch = body.match(/^#\s+(.+)$/m);
      const title =
        frontmatter.title ||
        (headingMatch ? headingMatch[1].trim() : fileName.replace(/\.md$/, ''));

      if (section.key === 'examples' && fileName === 'index.md') {
        const manifestPath = path.join(rootDir, 'examples', 'manifest.json');
        const examples = fs.existsSync(manifestPath)
          ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
          : [];
        const lines = [
          `Interactive showcase of ${examples.length} live LitFlow examples.`,
          '',
          ...examples.map(
            (ex) =>
              `- **${ex.title}** (${ex.category}, ${ex.difficulty}) — ${SITE_URL}/examples/${ex.entry}: ${ex.description}`,
          ),
        ];
        return {
          title,
          summary: `Interactive showcase of ${examples.length} live LitFlow examples across layouts, custom nodes, theming, validation, and authoring tools.`,
          url: toDocUrl(section.key, fileName),
          sourcePath: 'examples/manifest.json',
          content: lines.join('\n'),
        };
      }

      const content = cleanMarkdownForLlms(body);
      const summary = extractSummary(body, `${section.label}: ${title}`);
      return {
        title,
        summary,
        url: toDocUrl(section.key, fileName),
        sourcePath: `docs/src/${section.key}/${fileName}`,
        content,
      };
    });

    sections.push({
      key: section.key,
      label: section.label,
      pages,
    });
  }

  const skillsDir = path.join(rootDir, 'skills');
  const skills = [];
  if (fs.existsSync(skillsDir)) {
    for (const entry of fs
      .readdirSync(skillsDir, {withFileTypes: true})
      .sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory() || entry.name === 'schemas') continue;
      const skillFile = path.join(skillsDir, entry.name, 'SKILL.md');
      if (!fs.existsSync(skillFile)) continue;
      const raw = fs.readFileSync(skillFile, 'utf8');
      const {frontmatter} = stripFrontmatter(raw);
      skills.push({
        name: frontmatter.name || entry.name,
        description: frontmatter.description || '',
        subpath: `@ghchinoy/litflow/skills/${entry.name}/SKILL.md`,
        repoUrl: `https://github.com/ghchinoy/litflow/blob/main/skills/${entry.name}/SKILL.md`,
      });
    }
  }

  return {
    name: pkg.name,
    version: pkg.version,
    description: pkg.description,
    siteUrl: SITE_URL,
    sections,
    skills,
  };
}

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy('src/public');
  eleventyConfig.addPassthroughCopy('src/CNAME');
  eleventyConfig.addWatchTarget('../examples/manifest.json');
  eleventyConfig.addWatchTarget('../skills');
  eleventyConfig.addGlobalData('llms', () => collectLlmsData());

  return {
    dir: {
      input: 'src',
      output: '_site',
      includes: '_includes',
    },
  };
}
