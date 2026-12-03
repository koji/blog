import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const moduleSource = readFileSync('src/pages/tags/index.module.css', 'utf8');

const oldUtilities = [
	'mb-10',
	'text-[40px]',
	'font-semibold',
	'mb-2',
	'text-apple-near-black',
	'dark:text-white',
	'leading-[1.10]',
	'tracking-[-0.28px]',
	'text-black/80',
	'dark:text-white/80',
	'text-[17px]',
	'leading-[1.47]',
	'tracking-[-0.374px]',
	'gap-3',
	'border-b',
	'border-black/10',
	'dark:border-white/10',
	'py-4',
	'mb-5',
	'capitalize',
	'text-[28px]',
	'w-8',
	'shrink-0',
	'tracking-[0.196px]',
	'leading-[1.14]',
	'gap-2',
	'flex-wrap',
	'items-center'
];

const locales = [
	{
		name: 'en',
		pagePath: 'src/pages/tags/index.astro',
		htmlPath: 'dist/tags/index.html',
		baselinePath: '.audit/tags-index-baseline.html',
		baselineCssPath: '.audit/baseline.css',
		importStatement: "import styles from './index.module.css';"
	},
	{
		name: 'ja',
		pagePath: 'src/pages/ja/tags/index.astro',
		htmlPath: 'dist/ja/tags/index.html',
		baselinePath: '.audit/ja-tags-index-baseline.html',
		baselineCssPath: '.audit/ja-baseline.css',
		importStatement: 'import styles from "../../tags/index.module.css";'
	}
];

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const expectDeclarations = (body, declarations, label) => {
	for (const declaration of declarations) {
		assert.ok(body.includes(declaration), `${label} missing ${declaration}`);
	}
};

assert.match(
	moduleSource,
	/\.tag\s*\{\s*composes: tag from '..\/..\/styles\/shared.module.css';\s*\}/,
	'tag composition missing from module source'
);

for (const locale of locales) {
	const page = readFileSync(locale.pagePath, 'utf8');
	const html = readFileSync(locale.htmlPath, 'utf8');
	const baselineHtml = readFileSync(locale.baselinePath, 'utf8');
	const baselineCss = readFileSync(locale.baselineCssPath, 'utf8');

	for (const pattern of [
		/\.text-\\\[40px\\\]\s*\{\s*font-size:\s*40px/,
		/\.mb-10\s*\{\s*margin-bottom:\s*calc\(\s*var\(\s*--spacing\s*\)\s*\*\s*10\s*\)/,
		/\.border-black\\\/10\s*\{\s*border-color:\s*#0000001a/,
		/\.dark\\:text-white:where\(\s*\.dark\s*,\s*\.dark\s+\*\s*\)\s*\{\s*color:\s*var\(\s*--color-white\s*\)/
	]) {
		assert.match(
			baselineCss,
			pattern,
			`${locale.name} baseline missing ${pattern}`
		);
	}

	assert.ok(
		page.includes(locale.importStatement),
		`${locale.name} import statement missing`
	);
	for (const utility of oldUtilities) {
		assert.ok(
			!page.includes(utility),
			`${locale.name} source still uses ${utility}`
		);
	}
	assert.ok(
		baselineHtml.includes('text-[40px]'),
		`${locale.name} baseline missing old title utility`
	);
	assert.ok(
		baselineHtml.includes('tag-apple'),
		`${locale.name} baseline missing global tag class`
	);

	const linkedStylesheet = html.match(
		/<link rel="stylesheet" href="\/_astro\/([^"]+\.css)">/
	)?.[1];
	assert.ok(
		linkedStylesheet,
		`${locale.name} global stylesheet link missing from built page`
	);
	const globalCss = readFileSync(`dist/_astro/${linkedStylesheet}`, 'utf8');
	// Phase 2 split the CSS across every linked stylesheet and the
	// inline style blocks, so the module checks read all of them.
	const allCss =
		globalCss +
		[...html.matchAll(/<link rel="stylesheet" href="\/_astro\/([^"]+\.css)">/g)]
			.map((m) => readFileSync(`dist/_astro/${m[1]}`, 'utf8'))
			.join('\n') +
		[...html.matchAll(/<style>([\s\S]*?)<\/style>/g)]
			.map((m) => m[1])
			.join('\n');
	const sharedTagClass = html.match(
		/class="([A-Za-z0-9_-]*tag[A-Za-z0-9_-]*) ([A-Za-z0-9_-]*tag[A-Za-z0-9_-]*)"/
	)?.[2];
	assert.ok(
		sharedTagClass,
		`${locale.name} composed shared tag class missing from built page`
	);
	assert.match(
		globalCss,
		new RegExp(`\\.${sharedTagClass}\\{[^}]*border-radius:980px`),
		`${locale.name} shared tag styles missing from built CSS`
	);

	const style = allCss;
	assert.ok(style, `${locale.name} module CSS missing from built page`);
	const stylesheetIndex = html.indexOf('rel="stylesheet"');
	const styleIndex = html.indexOf('<style>');
	assert.ok(
		stylesheetIndex >= 0,
		`${locale.name} stylesheet link missing from built page`
	);
	assert.ok(
		styleIndex > stylesheetIndex,
		`${locale.name} module CSS must follow the global stylesheet`
	);

	// Phase 2 inlines the shared module CSS in the same style block,
	// ahead of this page module. The page module classes share one hash
	// segment, and tag-list exists only in this module, so anchor on it.
	const moduleHash = style.match(
		/\.([A-Za-z0-9_-]*tag-list_([A-Za-z0-9]+)_[0-9]+)\{/
	)?.[2];
	assert.ok(
		moduleHash,
		`${locale.name} tag-list class missing from module CSS`
	);
	const findClass = (local) => {
		const match = style.match(
			new RegExp(`\\.([A-Za-z0-9_-]*${local}_${moduleHash}_[0-9]+)\\{`)
		);
		assert.ok(match, `${locale.name} ${local} class missing from module CSS`);
		return match[1];
	};
	const bodyOf = (selector, source = style) =>
		source.match(new RegExp(`${escape(selector)}\\{([^}]*)\\}`))?.[1] ?? '';
	const mediaBlock = (condition) => {
		const blocks = style.matchAll(
			new RegExp(`@media \\(${condition}\\)\\{([\\s\\S]*?)\\}\\}`, 'g')
		);
		for (const match of blocks) {
			if (match[1].includes(`.${classes.container}`)) return `${match[1]}}`;
		}
		return '';
	};

	const classes = Object.fromEntries(
		[
			'container',
			'intro',
			'title',
			'description',
			'group',
			'letter',
			'tag-list'
		].map((local) => [
			local === 'tag-list' ? 'tagList' : local,
			findClass(local)
		])
	);
	const baseChecks = [
		[
			`.${classes.container}`,
			['width:100%', 'margin-inline:auto', 'padding-inline:1rem']
		],
		[`.${classes.intro}`, ['margin-bottom:2.5rem']],
		[
			`.${classes.title}`,
			[
				'color:#1d1d1f',
				'letter-spacing:-.28px',
				'margin-bottom:.5rem',
				'font-size:40px',
				'font-weight:600',
				'line-height:1.1'
			]
		],
		[
			`.${classes.description}`,
			[
				'color:#000c',
				'letter-spacing:-.374px',
				'font-size:17px',
				'line-height:1.47'
			]
		],
		[
			`.${classes.group}`,
			[
				'text-transform:capitalize',
				'border-bottom:1px solid #0000001a',
				'gap:.75rem',
				'margin-bottom:1.25rem',
				'padding-block:1rem',
				'display:flex'
			]
		],
		[
			`.${classes.letter}`,
			[
				'color:#1d1d1f',
				'letter-spacing:.196px',
				'flex-shrink:0',
				'width:2rem',
				'font-size:28px',
				'font-weight:600',
				'line-height:1.14'
			]
		],
		[
			`.${classes.tagList}`,
			['flex-wrap:wrap', 'align-items:center', 'gap:.5rem', 'display:flex']
		]
	];
	for (const [selector, declarations] of baseChecks) {
		expectDeclarations(
			bodyOf(selector),
			declarations,
			`${locale.name} ${selector}`
		);
	}

	expectDeclarations(
		bodyOf(`.${classes.container}`, mediaBlock('width>=40rem')),
		['max-width:none'],
		`${locale.name} container at 40rem`
	);
	expectDeclarations(
		bodyOf(`.${classes.container}`, mediaBlock('width>=980px')),
		['max-width:980px'],
		`${locale.name} container at 980px`
	);

	const darkChecks = [
		[classes.title, 'color:#fff'],
		[classes.description, 'color:#fffc'],
		[classes.group, 'border-bottom-color:#ffffff1a'],
		[classes.letter, 'color:#fff']
	];
	for (const [className, declaration] of darkChecks) {
		expectDeclarations(
			bodyOf(`.dark .${className}`),
			[declaration],
			`${locale.name} .dark .${className}`
		);
	}

	const containerIndex = html.indexOf(`class="${classes.container}"`);
	assert.ok(
		containerIndex >= 0,
		`${locale.name} container class missing from built page`
	);
	const footerIndex = html.indexOf('<footer', containerIndex);
	assert.ok(
		footerIndex > containerIndex,
		`${locale.name} footer missing from built page`
	);
	const slot = html.slice(containerIndex, footerIndex);

	for (const [local, className] of Object.entries(classes)) {
		assert.match(
			slot,
			new RegExp(`class="[^"]*${escape(className)}`),
			`${locale.name} ${local} missing from rendered markup`
		);
	}
	const tagAttribute = slot.match(
		new RegExp(`class="([^"]*_${moduleHash}_[0-9]+ [^"]*)"`)
	);
	assert.ok(
		tagAttribute,
		`${locale.name} tag composition missing from rendered markup`
	);
	const tagClass = tagAttribute[1]
		.split(/\s+/)
		.find((value) => !value.includes(`_${moduleHash}_`));
	assert.ok(
		tagClass,
		`${locale.name} tag module class missing from rendered markup`
	);
	for (const utility of oldUtilities) {
		assert.ok(
			!slot.includes(utility),
			`${locale.name} built page still uses ${utility}`
		);
	}

	console.log(
		`verified ${locale.name} tags CSS module against baseline and built page`
	);
}
