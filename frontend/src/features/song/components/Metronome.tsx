import { useCallback, useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { ActionIcon, Button, Group, Text, VisuallyHidden } from '@mantine/core';
import { IconMinus, IconPlus, IconPlayerPlayFilled, IconPlayerStopFilled } from '@tabler/icons-react';

const HOLD_MS = 500;
const PREVIEW_MS = 10_000;
const LOOKAHEAD_MS = 100;
const FLASH_MS = 90;

interface Playback {
	audio?: AudioContext;
	scheduler?: number;
	frame?: number;
	timeout?: number;
}

function dispose(playback: Playback) {
	window.clearInterval(playback.scheduler);
	window.clearTimeout(playback.timeout);
	if (playback.frame != null) window.cancelAnimationFrame(playback.frame);
	void playback.audio?.close().catch(() => {});
}

function scheduleClick(ctx: AudioContext, at: number) {
	const osc = ctx.createOscillator();
	const gain = ctx.createGain();
	osc.frequency.value = 1000;
	gain.gain.setValueAtTime(0.0001, at);
	gain.gain.exponentialRampToValueAtTime(0.18, at + 0.003);
	gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
	osc.connect(gain).connect(ctx.destination);
	osc.start(at);
	osc.stop(at + 0.06);
	osc.onended = () => {
		osc.disconnect();
		gain.disconnect();
	};
}

export function Metronome({ bpm, compact = false }: { bpm: number; compact?: boolean }) {
	const [tempo, setTempo] = useState(bpm);
	const [playing, setPlaying] = useState(false);
	const [flashing, setFlashing] = useState(false);
	const hintId = useId();
	const tempoRef = useRef(tempo);
	tempoRef.current = tempo;
	const session = useRef<Playback | null>(null);
	const press = useRef<{ pointerId: number; startedAt: number } | null>(null);
	const suppressClick = useRef(false);

	const clearPlayback = useCallback(() => {
		const active = session.current;
		session.current = null;
		if (active) dispose(active);
	}, []);
	const stop = useCallback(() => {
		clearPlayback();
		setPlaying(false);
		setFlashing(false);
	}, [clearPlayback]);

	useEffect(() => {
		const onHidden = () => {
			if (document.hidden) stop();
		};
		document.addEventListener('visibilitychange', onHidden);
		return () => {
			document.removeEventListener('visibilitychange', onHidden);
			clearPlayback();
		};
	}, [clearPlayback, stop]);

	const toggle = (continuous: boolean) => {
		if (session.current) {
			stop();
			return;
		}

		const active: Playback = {};
		session.current = active;
		setPlaying(true);

		// Start audio inside the user gesture. The beat timeline also runs
		// when audio is unavailable, suspended, or muted on the device.
		try {
			const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
			if (Audio) {
				active.audio = new Audio();
				void active.audio.resume().catch(() => {});
			}
		} catch {
			// Devices without Web Audio can still show the beat.
		}

		const startedAt = performance.now();
		const deadline = continuous ? Infinity : startedAt + PREVIEW_MS;
		let nextBeat = startedAt + 25;
		let scheduledBeat = -Infinity;
		let lit = false;

		const schedule = () => {
			const now = performance.now();
			// Skip beats missed while the main thread was blocked.
			if (nextBeat < now - LOOKAHEAD_MS) nextBeat = now;
			if (nextBeat >= deadline || nextBeat > now + LOOKAHEAD_MS) return;

			scheduledBeat = Math.max(nextBeat, now);
			const audio = active.audio;
			if (audio?.state === 'running') {
				scheduleClick(audio, audio.currentTime + (scheduledBeat - now) / 1000);
			}
			nextBeat += 60_000 / tempoRef.current;
		};

		const paint = (now: number) => {
			const elapsed = now - scheduledBeat;
			const flash = elapsed >= 0 && elapsed < FLASH_MS;
			if (flash !== lit) {
				lit = flash;
				setFlashing(flash);
			}
			active.frame = window.requestAnimationFrame(paint);
		};

		schedule();
		active.scheduler = window.setInterval(schedule, 25);
		active.frame = window.requestAnimationFrame(paint);
		if (!continuous) active.timeout = window.setTimeout(stop, PREVIEW_MS);
	};

	const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
		if (!event.isPrimary || event.button !== 0) return;
		suppressClick.current = false;
		press.current = { pointerId: event.pointerId, startedAt: event.timeStamp };
	};

	const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
		const held = press.current;
		if (held?.pointerId !== event.pointerId) return;
		press.current = null;
		if (event.timeStamp - held.startedAt < HOLD_MS) return;

		const bounds = event.currentTarget.getBoundingClientRect();
		suppressClick.current = true;
		if (event.clientX < bounds.left || event.clientX > bounds.right ||
			event.clientY < bounds.top || event.clientY > bounds.bottom) return;
		toggle(true);
	};

	if (!Number.isInteger(bpm) || bpm < 30 || bpm > 300) return null;
	const label = playing ? 'Stop metronome' : 'Play metronome';
	const hint = 'Tap to play for 10 seconds. Press and hold to play until stopped.';
	return (
		<Group gap={4} wrap="nowrap" className="no-print" style={{ flexShrink: 0 }}>
			{!compact && <ActionIcon variant="default" aria-label="Decrease tempo" disabled={tempo <= 30} onClick={() => setTempo(t => t - 1)}><IconMinus size={16} /></ActionIcon>}
			<Button
				className="metronome-button"
				data-beat={flashing || undefined}
				size={compact ? 'md' : 'sm'}
				variant={playing ? 'filled' : 'light'}
				aria-label={label}
				aria-pressed={playing}
				aria-describedby={playing ? undefined : hintId}
				title={playing ? undefined : hint}
				onPointerDown={onPointerDown}
				onPointerUp={onPointerUp}
				onPointerCancel={() => { press.current = null; }}
				onContextMenu={(event) => event.preventDefault()}
				onClick={(event) => {
					const skip = suppressClick.current && event.detail > 0;
					suppressClick.current = false;
					if (!skip) toggle(false);
				}}
				leftSection={playing ? <IconPlayerStopFilled size={16} /> : <IconPlayerPlayFilled size={16} />}
			>
				<Text component="span" size="sm" fw={600}>{tempo} BPM</Text>
			</Button>
			<VisuallyHidden id={hintId}>{hint}</VisuallyHidden>
			{!compact && <ActionIcon variant="default" aria-label="Increase tempo" disabled={tempo >= 300} onClick={() => setTempo(t => t + 1)}><IconPlus size={16} /></ActionIcon>}
		</Group>
	);
}
