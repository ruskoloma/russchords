export type WinkDirection = 'up' | 'down';

/** Require open -> sustained unilateral closure -> both open.
 * Bilateral blinks, ambiguous expressions and loss of tracking disarm it. */
export function createWinkDetector() {
	let armed = false;
	let candidate: { direction: WinkDirection; started: number } | null = null;
	let cooldownUntil = 0;
	let previousTime = -Infinity;

	return (left: number | undefined, right: number | undefined, now: number): WinkDirection | null => {
		if (now - previousTime > 350) { armed = false; candidate = null; }
		previousTime = now;
		if (left == null || right == null || !Number.isFinite(left) || !Number.isFinite(right)) {
			armed = false;
			candidate = null;
			return null;
		}
		const open = left < 0.35 && right < 0.35;
		const direction = left > 0.65 && right < 0.35 ? 'up' : right > 0.65 && left < 0.35 ? 'down' : null;
		if (open) {
			const duration = candidate ? now - candidate.started : 0;
			const result = candidate && duration >= 200 && duration <= 1200 && now >= cooldownUntil ? candidate.direction : null;
			candidate = null;
			armed = true;
			if (result) cooldownUntil = now + 800;
			return result;
		}
		if (left > 0.45 && right > 0.45) {
			armed = false;
			candidate = null;
		} else if (direction && armed && now >= cooldownUntil) {
			if (!candidate) candidate = { direction, started: now };
			else if (candidate.direction !== direction) { armed = false; candidate = null; }
		}
		return null;
	};
}
