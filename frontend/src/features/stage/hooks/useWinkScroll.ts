import { useEffect, useRef, useState } from 'react';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { createWinkDetector } from './winkDetector';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
type Status = 'off' | 'loading' | 'active' | 'error';

export function useWinkScroll(paused: boolean) {
	const [enabled, setEnabled] = useState(false);
	const [status, setStatus] = useState<Status>('off');
	const [error, setError] = useState('');
	const pausedRef = useRef(paused);
	pausedRef.current = paused;

	useEffect(() => {
		if (!enabled) return;
		let cancelled = false;
		let stream: MediaStream | undefined;
		let model: FaceLandmarker | undefined;
		let video: HTMLVideoElement | undefined;
		let frame = 0;

		const cleanup = () => {
			if (cancelled) return;
			cancelled = true;
			cancelAnimationFrame(frame);
			stream?.getTracks().forEach(track => track.stop());
			if (video) { video.pause(); video.srcObject = null; video.remove(); }
			model?.close();
		};
		const fail = (err: unknown) => {
			if (cancelled) return;
			cleanup();
			setEnabled(false);
			setStatus('error');
			setError(err instanceof DOMException && err.name === 'NotAllowedError'
				? 'Camera permission was denied. Allow camera access and try again.'
				: 'Camera or face tracking could not start on this device. Try Safari/Chrome over HTTPS.');
		};
		const onHidden = () => {
			if (document.hidden) {
				cleanup();
				setEnabled(false);
				setStatus('off');
			}
		};
		document.addEventListener('visibilitychange', onHidden);
		const start = async () => {
			try {
				if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable');
				const camera = await navigator.mediaDevices.getUserMedia({
					audio: false,
					video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 20 } },
				});
				if (cancelled) { camera.getTracks().forEach(track => track.stop()); return; }
				stream = camera;
				stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => fail(new Error('Camera ended'))));
				video = document.createElement('video');
				video.muted = true;
				video.playsInline = true;
				video.autoplay = true;
				video.setAttribute('aria-hidden', 'true');
				Object.assign(video.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
				document.body.appendChild(video);
				video.srcObject = stream;
				await video.play();
				if (cancelled) return;

				const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
				const files = await FilesetResolver.forVisionTasks(WASM_URL);
				if (cancelled) return;
				// CPU works without requiring WebGL; limit inference to ~12 FPS.
				const loaded = await FaceLandmarker.createFromOptions(files, {
					baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
					runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
				});
				if (cancelled) { loaded.close(); return; }
				model = loaded;
				setStatus('active');
				let detectWink = createWinkDetector();
				let last = -Infinity;
				let lastVideoTime = -1;
				let wasPaused = false;
				const loop = (now: number) => {
					if (cancelled || !video || !model) return;
					if (pausedRef.current) {
						if (!wasPaused) detectWink = createWinkDetector();
					} else if (now - last >= 80 && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
						last = now;
						lastVideoTime = video.currentTime;
						try {
							const categories = model.detectForVideo(video, now).faceBlendshapes[0]?.categories;
							const left = categories?.find(c => c.categoryName === 'eyeBlinkLeft')?.score;
							const right = categories?.find(c => c.categoryName === 'eyeBlinkRight')?.score;
							const direction = detectWink(left, right, now);
							if (direction) window.scrollBy({ top: window.innerHeight * (direction === 'down' ? 0.7 : -0.7), behavior: 'smooth' });
						} catch (err) { fail(err); return; }
					}
					wasPaused = pausedRef.current;
					frame = requestAnimationFrame(loop);
				};
				frame = requestAnimationFrame(loop);
			} catch (err) { fail(err); }
		};
		void start();
		return () => {
			document.removeEventListener('visibilitychange', onHidden);
			if (!cancelled) cleanup();
		};
	}, [enabled]);

	return {
		enabled, status, error,
		setEnabled: (value: boolean) => {
			setError('');
			setStatus(value ? 'loading' : 'off');
			setEnabled(value);
		},
	};
}
