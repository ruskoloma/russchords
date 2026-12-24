import { Card, Text } from '@mantine/core';

interface SongNotesProps {
	notes?: string | null;
	stage?: boolean;
	className?: string;
}

/** Performance notes are shown before the song sheet in both reading modes. */
export function SongNotes({ notes, stage = false, className }: SongNotesProps) {
	if (!notes?.trim()) return null;

	return (
		<Card mb="md" p="sm" className={[className, !stage && 'no-print'].filter(Boolean).join(' ')} withBorder>
			<Text fw={700} size="xs" c="dimmed" mb={4}>
				Notes
			</Text>
			<Text size={stage ? 'lg' : 'md'} fw={500} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
				{notes}
			</Text>
		</Card>
	);
}
