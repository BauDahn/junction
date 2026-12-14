import { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { requestFavoritesReport } from '../api/favoritesReport';
import { getAuthToken } from '../api/auth';
import { useMode } from '../mode';
import { getSessionId } from '../session';
import { demoReportPdf } from '../demo/report';
import { font, radius, space, useTheme } from '../theme';

export function FavoritesReportButton() {
  const { colors } = useTheme();
  const { favoriteInvestorIds, mode, user } = useMode();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (favoriteInvestorIds.length === 0) return null;

  const save = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'calado-favoritos.pdf';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // Some browsers start the download after the click returns.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const downloadReport = async () => {
    if (loading) return;
    setError('');
    setNotice('');
    if (Platform.OS !== 'web') {
      setNotice('De momento el PDF solo se puede guardar desde la web.');
      return;
    }
    if (user?.demoId) {
      save(new Blob([demoReportPdf(favoriteInvestorIds)], { type: 'application/pdf' }));
      setNotice('Informe descargado.');
      return;
    }

    setLoading(true);
    try {
      const sessionId = user?.session_id ?? await getSessionId();
      let authToken: string | null = null;
      try {
        authToken = await getAuthToken();
      } catch {
        authToken = null;
      }
      const { blob, notIncluded } = await requestFavoritesReport(favoriteInvestorIds, { sessionId, authToken, mode });
      save(blob);
      setNotice(`Informe descargado.${notIncluded.length ? ` Sin incluir por no estar en Cala: ${notIncluded.length}.` : ''}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se puede conectar con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  return <View style={styles.container}>
    <Pressable accessibilityRole="button" accessibilityLabel="Descargar informe de favoritos (PDF)" accessibilityState={{ disabled: loading }} disabled={loading} onPress={() => void downloadReport()} style={styles.button}>
      {loading ? <ActivityIndicator color={colors.accentText} /> : null}
      <Text style={styles.buttonText}>{loading ? 'Preparando tu informe…' : error ? 'Reintentar' : 'Descargar informe de favoritos (PDF)'}</Text>
    </Pressable>
    <Text style={styles.muted}>{user?.demoId ? 'Informe de ejemplo con datos inventados.' : 'Tarda hasta un minuto. Datos de Cala, plan de acción de Gemini.'}</Text>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{notice}</Text> : null}
  </View>;
}

const makeStyles = (c: ReturnType<typeof useTheme>['colors']) => StyleSheet.create({
  container: { gap: space.sm, paddingTop: space.md },
  button: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.accent, borderRadius: 6, paddingHorizontal: space.lg, paddingVertical: space.sm },
  buttonText: { color: c.accentText, fontSize: font.small, fontWeight: '600' },
  muted: { color: c.textMuted, fontSize: font.small },
  error: { color: c.danger, fontSize: font.small },
});
