import { useEffect, useRef, useState } from 'react';
import { ActionIcon, Button, Group, Text } from '@mantine/core';
import { IconMinus, IconPlus, IconPlayerPlayFilled, IconPlayerStopFilled } from '@tabler/icons-react';
import { notifyError } from '../../../lib/notify';

/** One oscillator per beat, scheduled against the Web Audio clock, not UI timers. */
export function Metronome({ bpm, compact = false }: { bpm: number; compact?: boolean }) {
	const [tempo, setTempo] = useState(bpm);
	const [playing, setPlaying] = useState(false);
	const tempoRef = useRef(tempo);
	tempoRef.current = tempo;
	const session = useRef<{ ctx: AudioContext; timer?: number } | null>(null);

	const stop = () => {
		const active = session.current;
		session.current = null;
		if (active) {
			window.clearInterval(active.timer);
			void active.ctx.close().catch(() => {});
		}
	};
	useEffect(() => {
		const onHidden = () => {
			if (document.hidden) {
				stop();
				setPlaying(false);
			}
		};
		document.addEventListener('visibilitychange', onHidden);
		return () => {
			document.removeEventListener('visibilitychange', onHidden);
			stop();
		};
	}, []);

	const toggle = async () => {
		if (session.current) {
			stop();
			setPlaying(false);
			return;
		}
		try {
			const Audio = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
			const ctx = new Audio();
			const active: { ctx: AudioContext; timer?: number } = { ctx };
			session.current = active;
			setPlaying(true);
			await ctx.resume();
			if (session.current !== active) return;
			let next = ctx.currentTime + 0.015;
			const schedule = () => {
				if (ctx.state !== 'running') return;
				// Don't burst missed beats after a suspended/throttled browser tab.
				if (next < ctx.currentTime) next = ctx.currentTime + 0.015;
				while (next < ctx.currentTime + 0.12) {
					const osc = ctx.createOscillator();
					const gain = ctx.createGain();
					osc.frequency.value = 1000;
					gain.gain.setValueAtTime(0.0001, next);
					gain.gain.exponentialRampToValueAtTime(0.18, next + 0.003);
					gain.gain.exponentialRampToValueAtTime(0.0001, next + 0.055);
					osc.connect(gain).connect(ctx.destination);
					osc.start(next);
					osc.stop(next + 0.06);
					osc.onended = () => { osc.disconnect(); gain.disconnect(); };
					next += 60 / tempoRef.current;
				}
			};
			schedule();
			active.timer = window.setInterval(schedule, 25);
		} catch {
			stop();
			setPlaying(false);
			notifyError('Could not start audio on this device.', 'Metronome');
		}
	};

	if (!Number.isInteger(bpm) || bpm < 30 || bpm > 300) return null;
	const label = playing ? 'Stop metronome' : 'Play metronome';
	return (
		<Group gap={4} wrap="nowrap" className="no-print" style={{ flexShrink: 0 }}>
			{!compact && <ActionIcon variant="default" aria-label="Decrease tempo" disabled={tempo <= 30} onClick={() => setTempo(t => t - 1)}><IconMinus size={16} /></ActionIcon>}
			<Button size={compact ? 'md' : 'sm'} variant={playing ? 'filled' : 'light'} onClick={() => void toggle()} aria-label={label} aria-pressed={playing}
				leftSection={playing ? <IconPlayerStopFilled size={16} /> : <IconPlayerPlayFilled size={16} />}>
				<Text component="span" size="sm" fw={600}>{tempo} BPM</Text>
			</Button>
			{!compact && <ActionIcon variant="default" aria-label="Increase tempo" disabled={tempo >= 300} onClick={() => setTempo(t => t + 1)}><IconPlus size={16} /></ActionIcon>}
		</Group>
	);
}
