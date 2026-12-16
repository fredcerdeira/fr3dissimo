#!/usr/bin/env node
// Builds assets/img/partners/sprite.svg from the other SVGs in assets/img/partners/:
// one <symbol id="logo-<file name>"> per logo. The deploy workflow publishes the sprite, not the sources.
//
// Zero dependencies (Node 20+). Usage:
//   node scripts/build-partner-sprite.mjs          write the sprite and print the markup for each logo
//   node scripts/build-partner-sprite.mjs --check  fail if the committed sprite is out of date
//
// Each logo is cleaned so it can sit next to the others and follow the theme:
//   - black fills and strokes become currentColor; other colours (brand accents) are kept,
//     and so is everything inside a <mask>, where black and white mean hide and show;
//   - a logo with no fill of its own gets fill="currentColor";
//   - ids that are referenced get the file name as a prefix, so two logos can't clash;
//     ids nobody references are dropped;
//   - the XML prolog, comments, <title>, <desc>, <metadata>, classes and editor attributes are removed.

import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = 'assets/img/partners';
const SPRITE = 'sprite.svg';
const OUT = `${SRC}/${SPRITE}`;
const HREF = OUT;

const BLACK = /^(#000|#000000|black)$/i;
const ROOT_ATTRS = ['fill', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit'];

class BuildError extends Error {}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parseAttrs(str) {
  const out = {};
  for (const m of str.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1]] = m[2] ?? m[3];
  return out;
}

// Applies fn to the parts of body that are outside <mask> elements.
function outsideMasks(body, fn) {
  return body.split(/(<mask\b[\s\S]*?<\/mask>)/i).map((part, i) => (i % 2 ? part : fn(part))).join('');
}

function buildSymbol(name, svg) {
  const src = svg.replace(/<\?xml[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<!--[\s\S]*?-->/gi, '').trim();
  const m = src.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>$/i);
  if (!m) throw new BuildError(`${name}.svg: not an <svg> file`);
  const root = parseAttrs(m[1]);
  let body = m[2];

  if (/<style\b/i.test(body)) {
    throw new BuildError(`${name}.svg has a <style> block. Export it with presentation attributes ` +
      `(Illustrator: Styling → Presentation Attributes) or move the class colours onto the shapes.`);
  }

  let viewBox = root.viewBox;
  if (!viewBox && root.width && root.height) viewBox = `0 0 ${parseFloat(root.width)} ${parseFloat(root.height)}`;
  if (!viewBox) throw new BuildError(`${name}.svg has no viewBox (and no width and height to make one from)`);
  const [, , width, height] = viewBox.trim().split(/[\s,]+/);

  body = body
    .replace(/<(title|desc|metadata)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(sodipodi|inkscape):[\w-]+\b[^>]*\/>/gi, '')
    .replace(/\s(?:data-[\w-]+|inkscape:[\w-]+|sodipodi:[\w-]+|xml:space|class)\s*=\s*"[^"]*"/g, '');

  const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1]);
  const used = new Set(ids.filter((id) => new RegExp(`url\\(#${escapeRe(id)}\\)|href="#${escapeRe(id)}"`).test(body)));
  body = body
    .replace(/\sid="([^"]+)"/g, (_, id) => (used.has(id) ? ` id="${name}-${id}"` : ''))
    .replace(/url\(#([^)]+)\)/g, (all, id) => (used.has(id) ? `url(#${name}-${id})` : all))
    .replace(/href="#([^"]+)"/g, (all, id) => (used.has(id) ? `href="#${name}-${id}"` : all));

  const kept = new Set();
  body = outsideMasks(body, (part) => part
    .replace(/(\s(?:fill|stroke))="([^"]*)"/g, (all, attr, value) => {
      if (BLACK.test(value)) return `${attr}="currentColor"`;
      if (!/^(none|currentColor|url\(.*\))$/i.test(value)) kept.add(value);
      return all;
    })
    .replace(/((?:fill|stroke)\s*:\s*)(#000000|#000|black)\b/gi, '$1currentColor'));

  body = body
    .replace(/>\s+</g, '><')
    .replace(/<([\w:-]+)([^<>]*?)\s*><\/\1>/g, '<$1$2/>')
    .trim();

  const wrapper = {};
  for (const a of ROOT_ATTRS) if (root[a]) wrapper[a] = BLACK.test(root[a]) ? 'currentColor' : root[a];
  if (!wrapper.fill) wrapper.fill = 'currentColor';
  const wrapperAttrs = Object.entries(wrapper).map(([k, v]) => `${k}="${v}"`).join(' ');

  return {
    id: `logo-${name}`,
    width,
    height,
    kept: [...kept],
    markup: `  <symbol id="logo-${name}" viewBox="${viewBox}"><g ${wrapperAttrs}>${body}</g></symbol>`,
  };
}

async function build() {
  const files = (await readdir(path.join(ROOT, SRC))).filter((f) => f.endsWith('.svg') && f !== SPRITE).sort();
  const symbols = [];
  for (const file of files) {
    const name = file.slice(0, -4);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
      throw new BuildError(`${SRC}/${file}: use lowercase letters, digits and hyphens only (e.g. delta-speed.svg)`);
    }
    symbols.push(buildSymbol(name, await readFile(path.join(ROOT, SRC, file), 'utf8')));
  }
  const content = [
    '<svg xmlns="http://www.w3.org/2000/svg">',
    '  <!-- Partner logos. Generated by scripts/build-partner-sprite.mjs from the other SVGs in this folder: do not edit by hand.',
    '       Logos are drawn in currentColor, so they take the colour of the card they sit on (see README, Partner logos). -->',
    ...symbols.map((s) => s.markup),
    '</svg>',
    '',
  ].join('\n');
  return { content, symbols };
}

async function main() {
  const check = process.argv.includes('--check');
  const { content, symbols } = await build();
  const outPath = path.join(ROOT, OUT);

  if (check) {
    const current = await readFile(outPath, 'utf8').catch(() => '');
    if (current !== content) {
      console.error(`${OUT} is out of date. Run: node scripts/build-partner-sprite.mjs`);
      process.exit(1);
    }
    console.log(`${OUT} is up to date (${symbols.length} logos).`);
    return;
  }

  await writeFile(outPath, content);
  console.log(`Wrote ${OUT}: ${symbols.length} logos, ${Buffer.byteLength(content)} bytes.\n`);
  for (const s of symbols) {
    console.log(`${s.id}${s.kept.length ? `  (keeps its own colours: ${s.kept.join(', ')})` : ''}`);
    console.log(`  <svg viewBox="0 0 ${s.width} ${s.height}" width="100%" height="72" role="img" aria-label="…"><use href="${HREF}#${s.id}"/></svg>\n`);
  }
}

main().catch((e) => {
  console.error(e instanceof BuildError ? e.message : e);
  process.exit(1);
});
