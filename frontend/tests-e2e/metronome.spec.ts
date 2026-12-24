import { expect, test, type Page } from '@playwright/test';
import { mockBackend } from './fixtures/backend';
import { setupDefaultMocks } from './fixtures/mock-api';
import { signIn } from './fixtures/session';

test('save and clear BPM, show transport only with a saved tempo', async ({ page }) => {
	await setupDefaultMocks(page);
	await signIn(page);
	const backend = await mockBackend(page);
	await page.goto('/song/1');
	await expect(page.getByRole('heading', { name: 'Song 1' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Play metronome' })).toHaveCount(0);
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByLabel('Tempo (BPM)').fill('85');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Play metronome' })).toHaveText('85 BPM');
	expect(backend.songs[0].bpm).toBe(85);
	await page.getByRole('button', { name: 'Increase tempo' }).click();
	await expect(page.getByRole('button', { name: 'Play metronome' })).toHaveText('86 BPM');
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByLabel('Tempo (BPM)').clear();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Play metronome' })).toHaveCount(0);
	expect(backend.songs[0].bpm).toBeNull();
});

async function openStageWithTempo(page: Page) {
	await setupDefaultMocks(page);
	await signIn(page);
	const backend = await mockBackend(page);
	backend.songs[0].bpm = 120;
	await page.goto('/playlist/10/stage');
	const play = page.getByRole('button', { name: 'Play metronome' });
	await expect(play).toHaveText('120 BPM');
	await expect(page.getByRole('button', { name: 'Increase tempo' })).toHaveCount(0);
	return play;
}

test('a tap flashes on successive beats without audio and stops after ten seconds', async ({ page }) => {
	await page.addInitScript(() => {
		for (const name of ['AudioContext', 'webkitAudioContext']) {
			Object.defineProperty(window, name, { configurable: true, value: undefined });
		}
	});
	const play = await openStageWithTempo(page);
	await play.click();

	const stop = page.getByRole('button', { name: 'Stop metronome' });
	await expect(stop).toBeVisible();
	const flashes = await stop.evaluate((button) => new Promise<number[]>((resolve) => {
		const times: number[] = [];
		const observer = new MutationObserver(() => {
			if (getComputedStyle(button).backgroundColor === 'rgb(255, 255, 255)') {
				times.push(performance.now());
			}
		});
		observer.observe(button, { attributes: true, attributeFilter: ['data-beat'] });
		window.setTimeout(() => {
			observer.disconnect();
			resolve(times);
		}, 1_300);
	}));
	expect(flashes.length).toBeGreaterThanOrEqual(2);
	expect(flashes[1] - flashes[0]).toBeGreaterThan(400);
	expect(flashes[1] - flashes[0]).toBeLessThan(600);

	const waitForStop = Date.now();
	await expect(play).toBeVisible({ timeout: 11_000 });
	expect(Date.now() - waitForStop).toBeGreaterThan(7_000);
	await expect(play).not.toHaveAttribute('data-beat');
});

test('a long press keeps the metronome playing past ten seconds until stopped', async ({ page }) => {
	const play = await openStageWithTempo(page);
	await play.click({ delay: 650 });

	const stop = page.getByRole('button', { name: 'Stop metronome' });
	await expect(stop).toBeVisible();
	// Observe the running state beyond the automatic stop deadline.
	await page.waitForTimeout(10_200);
	await expect(stop).toBeVisible();
	await stop.click();
	await expect(play).toBeVisible();
	await expect(play).not.toHaveAttribute('data-beat');
});
