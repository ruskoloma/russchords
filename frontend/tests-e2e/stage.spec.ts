import { expect, test } from '@playwright/test';
import { mockBackend } from './fixtures/backend';
import { setupDefaultMocks } from './fixtures/mock-api';
import { signIn } from './fixtures/session';

test.describe('Stage', () => {
	test.beforeEach(async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await setupDefaultMocks(page);
		await signIn(page);
		await mockBackend(page);
	});

	test('opens from the playlist and the old play URL redirects', async ({ page }) => {
		await page.goto('/playlist/10');
		await page.getByRole('link', { name: 'Stage' }).click();
		await expect(page).toHaveURL(/\/playlist\/10\/stage$/);
		await expect(page.getByRole('heading', { name: 'Song 1' })).toBeVisible();

		await page.goto('/playlist/10/play');
		await expect(page).toHaveURL(/\/playlist\/10\/stage$/);
		await expect(page.getByRole('heading', { name: 'Song 1' })).toBeVisible();
	});

	test('shows notes above the sheet and updates them when switching songs', async ({ page }) => {
		await page.route(/\/mock-api\/song\/1$/, (route) => route.fulfill({ json: {
			id: 1, name: 'Song 1', content: 'C G\nLyrics line 1', rootNote: 'C', description: 'Tempo: 85 BPM\nSound: Piano + Pad',
		} }));
		await page.goto('/playlist/10/stage');
		const notes = page.getByText('Tempo: 85 BPM Sound: Piano + Pad');
		await expect(notes).toBeVisible();
		expect((await notes.boundingBox())!.y).toBeLessThan((await page.locator('pre.song-sheet').first().boundingBox())!.y);
		await page.getByRole('button', { name: 'Next song', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Song 2' })).toBeVisible();
		await expect(page.getByText('Notes', { exact: true })).toHaveCount(0);
		await expect(notes).toHaveCount(0);
	});

	test('pins notes and metronome independently and remembers the settings', async ({ page }) => {
		const description = 'Play the first chorus softly';
		await page.route(/\/mock-api\/song\/1$/, (route) => route.fulfill({
			json: {
				id: 1,
				name: 'Song 1',
				rootNote: 'C',
				content: 'C G\n' + Array.from({ length: 80 }, (_, i) => `Lyrics line ${i + 1}`).join('\n'),
				description,
				bpm: 85,
			},
		}));
		await page.goto('/playlist/10/stage');

		const notes = page.getByText(description);
		const metronome = page.getByRole('button', { name: 'Play metronome' });
		const panel = page.getByRole('dialog', { name: 'Stage settings' });
		const pinNotes = panel.getByLabel('Pin notes');
		const pinMetronome = panel.getByLabel('Pin metronome');
		const openSettings = async () => {
			await page.evaluate(() => window.scrollTo(0, 0));
			const button = page.getByRole('button', { name: 'Stage settings' });
			await expect(button).toBeInViewport({ ratio: 1 });
			await button.click();
		};
		const scrollSong = async () => {
			await page.evaluate(() => window.scrollTo(0, 600));
			await expect(page.locator('.stage')).toHaveAttribute('data-controls', 'hidden');
		};

		await expect(notes).toBeInViewport();
		await expect(metronome).toBeInViewport();
		await scrollSong();
		await expect(notes).not.toBeInViewport();
		await expect(metronome).not.toBeInViewport();

		await openSettings();
		await expect(pinNotes).not.toBeChecked();
		await expect(pinMetronome).not.toBeChecked();
		await panel.getByText('Pin notes', { exact: true }).click();
		await page.keyboard.press('Escape');
		await scrollSong();
		await expect(notes).toBeInViewport();
		await expect(metronome).not.toBeInViewport();

		await openSettings();
		await panel.getByText('Pin metronome', { exact: true }).click();
		await page.keyboard.press('Escape');
		await scrollSong();
		await expect(notes).toBeInViewport();
		await expect(metronome).toBeInViewport();
		const notesBox = (await notes.boundingBox())!;
		const metronomeBox = (await metronome.boundingBox())!;
		expect(notesBox.x + notesBox.width).toBeLessThan(metronomeBox.x);
		expect(metronomeBox.y).toBeLessThan(notesBox.y + notesBox.height);

		await page.evaluate(() => window.scrollTo(0, 0));
		await page.reload({ waitUntil: 'domcontentloaded' });
		await expect(notes).toBeInViewport();
		await openSettings();
		await expect(pinNotes).toBeChecked();
		await expect(pinMetronome).toBeChecked();
		await panel.getByText('Pin notes', { exact: true }).click();
		await page.keyboard.press('Escape');
		await scrollSong();
		await expect(notes).not.toBeInViewport();
		await expect(metronome).toBeInViewport();

		await openSettings();
		await panel.getByRole('button', { name: 'Reset', exact: true }).click();
		await expect(pinNotes).not.toBeChecked();
		await expect(pinMetronome).not.toBeChecked();
	});

	test('the key can only be changed from the settings panel', async ({ page }) => {
		await page.goto('/playlist/10/stage');
		await expect(page.getByRole('heading', { name: 'Song 1' })).toBeVisible();

		await expect(page.getByRole('button', { name: 'Transpose up' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: /text/i })).toHaveCount(0);

		await page.getByRole('button', { name: 'Stage settings' }).click();
		const panel = page.getByRole('dialog', { name: 'Stage settings' });
		await panel.getByRole('button', { name: 'Transpose up' }).click();
		await expect(panel.getByText('original C')).toBeVisible();
		await page.keyboard.press('Escape');

		await expect(page.locator('.stage-content').getByText('from C')).toBeVisible();
		await expect(page.locator('.song-sheet').first()).toContainText('C#');
	});

	test('ignores old auto-scroll preferences and removes the transport and shortcut', async ({ page }) => {
		await page.addInitScript(() => {
			localStorage.setItem('russchords-playmode-settings', JSON.stringify({
				autoScrollEnabled: true,
				autoScrollSpeed: 120,
			}));
		});
		await page.goto('/playlist/10/stage');
		await expect(page.getByRole('heading', { name: 'Song 1' })).toBeVisible();
		await expect(page.locator('.stage-bar--bottom button')).toHaveCount(2);

		await page.getByRole('button', { name: 'Stage settings' }).click();
		const panel = page.getByRole('dialog', { name: 'Stage settings' });
		await expect(panel).toBeVisible();
		await expect(panel.getByText(/auto-scroll|start automatically/i)).toHaveCount(0);
		await expect(panel.getByRole('slider', { name: 'Auto-scroll speed' })).toHaveCount(0);
		await page.keyboard.press('Escape');

		await expect(panel).toBeHidden();
		await page.keyboard.press('a');
		await expect(page.locator('.stage')).toHaveAttribute('data-controls', 'visible');
		expect(await page.evaluate(() => window.scrollY)).toBe(0);

		await page.keyboard.press('PageDown');
		await expect(page.locator('.stage')).toHaveAttribute('data-controls', 'hidden');
	});

	test('horizontal swipes keep the current song while the arrows and picker still work', async ({ page }) => {
		await page.goto('/playlist/10/stage');
		await page.getByRole('button', { name: 'Next song', exact: true }).click();
		const currentSong = page.locator('.stage-song-heading').getByRole('heading');
		await expect(currentSong).toHaveText('Song 2');

		const swipe = async (from: number, to: number) => {
			await currentSong.evaluate((target, [startX, endX]) => {
				const touch = (clientX: number) => new Touch({ identifier: 1, target, clientX, clientY: 140 });
				target.dispatchEvent(new TouchEvent('touchstart', {
					bubbles: true,
					touches: [touch(startX)],
				}));
				target.dispatchEvent(new TouchEvent('touchend', {
					bubbles: true,
					changedTouches: [touch(endX)],
				}));
			}, [from, to]);
		};
		await swipe(290, 90);
		await expect(currentSong).toHaveText('Song 2');
		await swipe(90, 290);
		await expect(currentSong).toHaveText('Song 2');

		await page.getByRole('button', { name: 'Choose song' }).click();
		await page.getByRole('menuitem', { name: /Song 3/ }).click();
		await expect(currentSong).toHaveText('Song 3');

		await page.getByRole('button', { name: 'Previous song', exact: true }).click();
		await expect(currentSong).toHaveText('Song 2');
	});

	test('controls get out of the way while reading and come back on tap', async ({ page }) => {
		await page.goto('/playlist/10/stage');
		const next = page.getByRole('button', { name: 'Next song', exact: true });
		await expect(next).toBeVisible();

		await page.mouse.wheel(0, 600);
		await expect(page.locator('.stage')).toHaveAttribute('data-controls', 'hidden');
		await expect(page.locator('.stage-bar--bottom')).not.toBeInViewport();
		await expect(next).toHaveCount(0); // hidden from assistive tech and keyboard too

		await page.getByText('Lyrics line 10', { exact: true }).click();
		await expect(page.locator('.stage')).toHaveAttribute('data-controls', 'visible');
		await next.click();
		await expect(page.getByRole('heading', { name: 'Song 2' })).toBeVisible();
	});
});
