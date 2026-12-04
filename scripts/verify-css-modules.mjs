import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Gate for the Tailwind CSS to CSS Modules migration (phase 2).
// Run after `bun run build`. It checks the built artifacts, not the
// source edits alone: no Tailwind remains in the output, and the
// declarations the old build produced are present in the new CSS.

const read = (path) => readFileSync(path, 'utf8');

const astroFiles = [];
const walkSrc = (dir) => {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) walkSrc(path);
		else if (/\.(astro|css)$/.test(entry.name)) astroFiles.push(path);
	}
};
walkSrc('src');
for (const file of astroFiles) {
	const source = read(file)
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replaceAll('[class~=not-prose]', '');
	assert.ok(!source.includes('tailwind'), `${file} still references tailwind`);
	if (file.endsWith('.astro')) {
		assert.ok(
			!/(dark:|sm:|md:|lg:|prose-|bg-apple|text-apple|tag-apple|card-apple|btn-apple)/.test(
				source
			),
			`${file} still uses a Tailwind utility or theme class`
		);
	}
	assert.ok(
		!source.includes('@apply') && !source.includes('@config'),
		`${file} still uses a Tailwind directive`
	);
}
assert.ok(!existsSync('tailwind.config.mjs'), 'tailwind.config.mjs remains');
const pkg = JSON.parse(read('package.json'));
const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
for (const name of Object.keys(allDeps)) {
	assert.ok(
		!name.includes('tailwind'),
		`package.json still depends on ${name}`
	);
}
assert.ok(
	!read('astro.config.mjs').includes('tailwindcss'),
	'astro.config.mjs still loads the Tailwind Vite plugin'
);

const distCss = readdirSync('dist/_astro')
	.filter((name) => name.endsWith('.css'))
	.map((name) => read(join('dist/_astro', name)))
	.join('\n');
assert.ok(!distCss.includes('tailwindcss'), 'built CSS mentions tailwindcss');
assert.ok(!distCss.includes('.tag-apple'), 'built CSS still has .tag-apple');
assert.ok(!distCss.includes('.btn-apple'), 'built CSS still has .btn-apple');

const pages = {
	index: 'dist/index.html',
	about: 'dist/about/index.html',
	projects: 'dist/projects/index.html',
	tags: 'dist/tags/index.html',
	post: 'dist/flux-1-age-accuracy-longer-prompts/index.html',
	jaPost: 'dist/ja/flux-1-age-accuracy-longer-prompts/index.html',
	notFound: 'dist/404.html'
};
const pageCss = (html) => {
	const linked = [
		...html.matchAll(/<link rel="stylesheet" href="\/_astro\/([^"]+\.css)">/g)
	]
		.map((m) => read(join('dist/_astro', m[1])))
		.join('\n');
	const inline = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)]
		.map((m) => m[1])
		.join('\n');
	return `${linked}\n${inline}`;
};

const expectRule = (css, classHint, declarations, label) => {
	const match = css.match(
		new RegExp(`\\.([A-Za-z0-9_-]*${classHint}[A-Za-z0-9_-]*)\\{([^}]*)\\}`)
	);
	assert.ok(match, `${label}: no rule for class hint ${classHint}`);
	for (const declaration of declarations) {
		assert.ok(
			match[2].includes(declaration),
			`${label}: .${match[1]} missing ${declaration} (has: ${match[2]})`
		);
	}
	return match[1];
};

for (const [name, path] of Object.entries(pages)) {
	const html = read(path);
	assert.ok(
		!/(dark:|text-\[40px\]|tag-apple|card-apple|prose-h1|bg-apple)/.test(html),
		`${name} HTML still carries Tailwind classes`
	);
	const css = pageCss(html);

	expectRule(
		css,
		'container',
		['width:100%', 'margin-inline:auto', 'padding-inline:1rem'],
		name
	);
	assert.match(
		css,
		/@media \(width>=980px\)\{\.[A-Za-z0-9_-]*container[A-Za-z0-9_-]*\{max-width:980px/,
		`${name}: container 980px rule missing`
	);
}

// Body and preflight come from the global stylesheet on every page.
{
	const css = pageCss(read(pages.index));
	assert.match(
		css,
		/\*,:after,:before,::backdrop\{[^}]*box-sizing:border-box[^}]*margin:0/,
		'preflight reset missing'
	);
	const bodyRule = css.match(/body\{([^}]*)\}/)?.[1] ?? '';
	assert.ok(
		bodyRule.includes('background-color:#f5f5f7'),
		'body background missing'
	);
	assert.ok(bodyRule.includes('color:#1d1d1f'), 'body color missing');
	assert.match(
		css,
		/\.dark body,\.dark\{[^}]*background-color:#000/,
		'dark body rule missing'
	);
}

// Shared tag primitive, composed by PostItem, ProjectList, the tags
// index module, and the post page module.
{
	const css = pageCss(read(pages.index));
	expectRule(
		css,
		'tag',
		['border:1px solid #d2d2d7', 'border-radius:980px', 'color:#06c'],
		'shared tag'
	);
}

// Prose typography survived the port.
{
	const html = read(pages.post);
	const css = pageCss(html);
	assert.ok(html.includes('prose'), 'post HTML lost the prose hook class');
	const prose = expectRule(css, 'prose', ['max-width:100%'], 'prose');
	assert.match(
		css,
		new RegExp(`\\.${prose} \\:where\\(h1\\)[^}]*font-size:2\\.25em`),
		'prose h1 size missing'
	);
	assert.match(
		css,
		new RegExp(`\\.${prose}[^{]*\\{[^}]*--tw-prose-body:#1d1d1f`),
		'prose body color var missing'
	);
	assert.match(
		css,
		/\.dark \.[A-Za-z0-9_-]*prose[A-Za-z0-9_-]*[^{]*\{[^}]*--tw-prose-body:var\(--tw-prose-invert-body\)/,
		'prose dark vars missing'
	);
	assert.ok(
		html.includes('toc-link-inactive'),
		'post script lost toc-link-inactive'
	);
	assert.ok(
		html.includes('toc-link-active'),
		'post script lost toc-link-active'
	);
	assert.match(
		css,
		/\.toc-link-active\{[^}]*color:oklch\(54\.6% \.245 262\.881\)/,
		'toc active rule missing'
	);
}

// Header floating bar and theme visibility toggles.
{
	const css = pageCss(read(pages.index));
	expectRule(
		css,
		'floating-bar',
		['backdrop-filter:blur(24px)saturate(180%)', 'border-radius:980px'],
		'floating bar'
	);
	assert.match(
		css,
		/dark-only[A-Za-z0-9_-]*[^}]*\{display:none\}/,
		'dark-only hidden rule missing'
	);
	assert.match(
		css,
		/\.dark \.[A-Za-z0-9_-]*dark-only[A-Za-z0-9_-]*\{display:block\}/,
		'dark-only dark rule missing'
	);
}

console.log('verify-css-modules: all checks passed');
