import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cachedSongQuery, holychordsIdFromUrl, importHolychordsSong } from './holychords';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe('HolyChords song identity', () => {
	it('accepts numeric song URLs, including search result URLs', () => {
		expect(holychordsIdFromUrl('https://holychords.pro/90503')).toBe('90503');
		expect(holychordsIdFromUrl('https://holychords.pro/song/90503?x=1')).toBe('90503');
	});
	it('rejects unrelated hosts, artists, playlists and ambiguous identifiers', () => {
		for (const url of ['https://example.com/90503', 'https://holychords.pro/artist/90503',
			'https://holychords.pro/album/90503', 'https://holychords.pro/00090503',
			'https://holychords.pro/9999999999', 'https://holychords.pro/90503/123']) {
			expect(holychordsIdFromUrl(url)).toBeNull();
		}
	});
	it('refuses a successful HTTP response with the wrong returned song ID', async () => {
		vi.stubEnv('VITE_LAMBDA_PARSER_DOMAIN', 'https://russchords.pro');
		vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({songId:'7777'}))));
		await expect(importHolychordsSong('90503')).rejects.toThrow('different song ID');
	});
});

it('opens from search, route prefetch and repeated click with one request total', async () => {
	vi.stubEnv('VITE_LAMBDA_PARSER_DOMAIN', 'https://russchords.pro');
	const song = { id: '90503', content: '  C    G\nTest verse', name: 'Test', originalUrl: 'https://holychords.pro/90503' };
	const request = vi.fn(async () => new Response(JSON.stringify({ songId: song.id, song })));
	vi.stubGlobal('fetch', request);
	const client = new QueryClient();
	await client.fetchQuery(cachedSongQuery(song.id, true));
	await client.prefetchQuery(cachedSongQuery(song.id));
	expect(await client.fetchQuery(cachedSongQuery(song.id, true))).toEqual(song);
	expect(request).toHaveBeenCalledTimes(1);
	client.clear();
});

it('rejects a chart whose nested ID differs from the requested ID', async () => {
	vi.stubEnv('VITE_LAMBDA_PARSER_DOMAIN', 'https://russchords.pro');
	vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ songId: '90503', song: { id: '7777', content: 'Wrong' } }))));
	await expect(importHolychordsSong('90503')).rejects.toThrow('Invalid imported song');
});

it('requests a fresh download explicitly and accepts only confirmed refreshed content', async () => {
	vi.stubEnv('VITE_LAMBDA_PARSER_DOMAIN', 'https://russchords.pro');
	const song = { id: '90503', content: 'New chart', name: 'Test', originalUrl: 'https://holychords.pro/90503' };
	const request = vi.fn(async () => new Response(JSON.stringify({ songId: song.id, song, refreshed: true })));
	vi.stubGlobal('fetch', request);
	expect(await importHolychordsSong(song.id, true)).toEqual(song);
	expect(request).toHaveBeenCalledWith('https://russchords.pro/90503?client_mode=true&include_content=true&force_refresh=true', { cache: 'no-store', method: 'POST' });
	vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ songId: song.id, song }))));
	await expect(importHolychordsSong(song.id, true)).rejects.toThrow('did not confirm');
});
