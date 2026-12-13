import { Text, View } from 'react-native';
import type { CalaEvent } from '../api/events';
import { font, space, tabularNums, useTheme } from '../theme';

/** A simple, local event cover built from native views and event details. */
export default function EventCover({ event, compact = false, showName = true }: { event: CalaEvent; compact?: boolean; showName?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, minHeight: compact ? 160 : showName ? 160 : 112, padding: compact ? space.lg : space.xl, justifyContent: 'space-between', overflow: 'hidden', backgroundColor: colors.accentSoft }}>
      <View style={{ position: 'absolute', right: -28, top: -34, width: compact ? 150 : 220, height: compact ? 150 : 220, borderRadius: 999, borderWidth: 28, borderColor: colors.accent, opacity: 0.12 }} />
      <Text style={{ color: colors.accent, fontSize: font.caption, fontWeight: '800', letterSpacing: 1.4 }}>CALADO · EVENTS</Text>
      <View style={{ gap: space.xs }}>
        {showName ? <Text numberOfLines={2} style={{ color: colors.text, fontSize: compact ? font.h2 : font.h1, fontWeight: '900', letterSpacing: -0.5 }}>{event.name}</Text> : null}
        <Text style={[{ color: colors.textMuted, fontSize: font.small, fontWeight: '600' }, tabularNums]}>{event.city} · {event.date}</Text>
      </View>
    </View>
  );
}
