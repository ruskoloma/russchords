import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SongNotes } from './SongNotes';

beforeAll(() => {
	vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(cleanup);

function renderNotes(notes?: string | null, stage = false) {
	return render(<MantineProvider><SongNotes notes={notes} stage={stage} /></MantineProvider>);
}

describe('SongNotes', () => {
	it.each([null, undefined, '', ' \n '])('does not render blank notes (%s)', (notes) => {
		renderNotes(notes);
		expect(screen.queryByText('Notes')).not.toBeInTheDocument();
	});

	it.each([false, true])('renders multiline notes (stage=%s)', (stage) => {
		const notes = 'Tempo: 85 BPM\nSound: Piano + Pad';
		renderNotes(notes, stage);
		const text = screen.getByText('Tempo: 85 BPM Sound: Piano + Pad');
		expect(text.textContent).toBe(notes);
		expect(text).toHaveStyle({ whiteSpace: 'pre-wrap' });
	});
});
