import { Image, Text, View, type ImageSourcePropType } from 'react-native';
import type { CalaEvent } from '../api/events';
import { font, space, tabularNums, useTheme } from '../theme';

/** Freely licensed photos of the host city; authors and licences in assets/events/CREDITS.md. */
const PHOTOS: Record<string, { source: ImageSourcePropType; credit: string }> = {
  'slush-2026': { source: require('../../assets/events/slush-2026.jpg'), credit: 'Diego Delso, CC BY-SA 3.0' },
  'arctic15-helsinki': { source: require('../../assets/events/arctic15-helsinki.jpg'), credit: 'Ввласенко, CC BY-SA 3.0' },
  'techarena-stockholm': { source: require('../../assets/events/techarena-stockholm.jpg'), credit: 'Julian Herzog, CC BY 4.0' },
  'sifted-summit-london': { source: require('../../assets/events/sifted-summit-london.jpg'), credit: 'Colin, CC BY-SA 4.0' },
  'bits-pretzels-munich': { source: require('../../assets/events/bits-pretzels-munich.jpg'), credit: 'Syced, CC0' },
  'south-summit-madrid': { source: require('../../assets/events/south-summit-madrid.jpg'), credit: 'Diego Delso, CC BY-SA 4.0' },
};

/** Event cover: a city photo with the event details on top; a plain tinted panel when there is no photo. */
export default function EventCover({ event, compact = false, showName = true }: { event: CalaEvent; compact?: boolean; showName?: boolean }) {
  const { colors } = useTheme();
  const photo = PHOTOS[event.id];
  const strong = photo ? '#fff' : colors.text;
  const soft = photo ? '#e7ecf5' : colors.textMuted;
  return (
    <View style={{ flex: 1, minHeight: compact ? 160 : showName ? 160 : 112, justifyContent: 'space-between', overflow: 'hidden', backgroundColor: colors.accentSoft }}>
      {photo ? <Image source={photo.source} resizeMode="cover" accessibilityLabel={`Foto de ${event.city}`} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} /> : null}
      {photo ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#07101f', opacity: 0.45 }} /> : null}
      <View style={{ flex: 1, padding: compact ? space.lg : space.xl, justifyContent: 'space-between' }}>
        <Text style={{ color: photo ? '#fff' : colors.accent, fontSize: font.caption, fontWeight: '800', letterSpacing: 1.4 }}>CALADO · EVENTOS</Text>
        <View style={{ gap: space.xs }}>
          {showName ? <Text numberOfLines={2} style={{ color: strong, fontSize: compact ? font.h2 : font.h1, fontWeight: '900', letterSpacing: -0.5 }}>{event.name}</Text> : null}
          <Text style={[{ color: soft, fontSize: font.small, fontWeight: '600' }, tabularNums]}>{event.city} · {event.date}</Text>
        </View>
      </View>
      {photo ? <Text style={{ position: 'absolute', top: space.sm, right: space.sm, color: '#e7ecf5', fontSize: 9, opacity: 0.85 }}>Foto: {photo.credit}</Text> : null}
    </View>
  );
}
