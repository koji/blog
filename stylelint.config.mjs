/** @type {import("stylelint").Config} */
export default {
	extends: ['stylelint-config-standard'],
	rules: {
		'no-unknown-animations': true,
		'no-unknown-custom-properties': true,
		'no-unknown-custom-media': true,
		'property-no-unknown': [
			true,
			{
				ignoreProperties: ['composes']
			}
		],
		'selector-pseudo-class-no-unknown': [
			true,
			{
				ignorePseudoClasses: ['global']
			}
		]
	}
};
