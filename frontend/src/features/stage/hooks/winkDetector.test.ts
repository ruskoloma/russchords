import { describe, expect, it } from 'vitest';
import { createWinkDetector } from './winkDetector';

describe('wink detection', () => {
	it.each([[0.1, 0.9, 'down'], [0.9, 0.1, 'up']] as const)('fires once on release of a deliberate wink', (l, r, direction) => {
		const sample = createWinkDetector();
		sample(0.1, 0.1, 0);
		expect(sample(l, r, 80)).toBeNull();
		expect(sample(l, r, 160)).toBeNull();
		expect(sample(l, r, 240)).toBeNull();
		expect(sample(0.1, 0.1, 320)).toBe(direction);
		expect(sample(0.1, 0.1, 400)).toBeNull();
		sample(l, r, 480);
		sample(l, r, 560);
		expect(sample(0.1, 0.1, 720)).toBeNull();
	});
	it('ignores asymmetric normal blinks, quick closures, and missing faces', () => {
		const sample = createWinkDetector();
		sample(0.1, 0.1, 0);
		sample(0.1, 0.9, 80);
		sample(0.9, 0.9, 160);
		sample(0.9, 0.1, 240);
		expect(sample(0.1, 0.1, 320)).toBeNull();
		sample(0.9, 0.1, 400);
		expect(sample(0.1, 0.1, 480)).toBeNull();
		sample(0.9, 0.1, 560);
		sample(undefined, undefined, 640);
		sample(0.9, 0.1, 720);
		expect(sample(0.1, 0.1, 960)).toBeNull();
	});
	it('requires a fresh open sample after a sampling gap', () => {
		const sample = createWinkDetector();
		sample(0.1, 0.1, 0);
		sample(0.9, 0.1, 80);
		expect(sample(0.1, 0.1, 600)).toBeNull();
	});
});
