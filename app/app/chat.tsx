import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from 'expo-audio';
import { getOrCreateSessionId, resetSessionId } from '../src/session';
import { isDemo } from '../src/demo';
import {
  ApiError,
  listMessages,
  sendAudio,
  sendText,
  type Message,
  type MobileFile,
} from '../src/api';
import CardView from '../src/components/CardView';
import BlockView from '../src/components/BlockView';
import { font, maxWidth, pageMargin, radius, space, tabularNums, useTheme, type Colors } from '../src/theme';
import { Button, StateView } from '../src/ui';

type ChatMessage = Message & {
  pending?: boolean;
  error?: string;
  retryText?: string;
  retryAudio?: Blob | MobileFile;
};

const BACKEND_ERROR = 'No se ha podido conectar con el servidor. Revisa la conexión e inténtalo de nuevo.';

function formatError(error: unknown, fallback = BACKEND_ERROR): string {
  if (error instanceof ApiError) {
    if (error.status === 503) return 'La transcripción de voz no está disponible ahora mismo.';
    if (error.status >= 500) return 'El servidor no ha podido completar la petición. Inténtalo de nuevo.';
    if (error.status === 413) return 'El mensaje o el audio superan el tamaño máximo.';
    if (error.status === 422) return 'No se ha podido procesar el audio. Habla claro o escribe el mensaje.';
    if (error.status === 415) return 'Formato de audio no admitido.';
    return error.message || fallback;
  }
  if (error instanceof Error) {
    const lower = error.message.toLowerCase();
    if (
      lower.includes('fetch') ||
      lower.includes('network') ||
      lower.includes('connect') ||
      lower.includes('timeout') ||
      lower.includes('abort')
    ) {
      return BACKEND_ERROR;
    }
    return error.message || fallback;
  }
  return fallback;
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export default function ChatScreen() {
  const { colors } = useTheme();
  const s = useMemo(() => chatStyles(colors), [colors]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recommendationsReady, setRecommendationsReady] = useState(false);
  const [error, setError] = useState('');
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const startedAt = useRef(0);
  const stoppingRecording = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadConversation = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      let id = await getOrCreateSessionId();
      let history: Message[];
      try {
        history = await listMessages(id);
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) throw e;
        id = await resetSessionId();
        history = await listMessages(id);
      }
      if (!mounted.current) return;
      setSessionId(id);
      setMessages(history);
      setRecommendationsReady(
        history.some((message) => message.role === 'assistant' && Boolean(message.cards?.length)),
      );
    } catch (e: unknown) {
      if (!mounted.current) return;
      setLoadError(formatError(e, BACKEND_ERROR));
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConversation();
  }, [loadConversation]);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(
      () => setRecordingSeconds(Math.floor((Date.now() - startedAt.current) / 1000)),
      500,
    );
    return () => clearInterval(timer);
  }, [recording]);

  const transmit = useCallback(
    async (
      text?: string,
      audio?: Blob | MobileFile,
      optimistic?: ChatMessage,
    ) => {
      if (!sessionId || sending) return;
      setSending(true);
      setError('');
      const pending: ChatMessage = optimistic ?? {
        id: `pending-${Date.now()}`,
        role: 'user',
        text: text ?? 'Mensaje de voz',
        created_at: new Date().toISOString(),
      };
      if (!optimistic) {
        setMessages((current) => [...current, { ...pending, pending: true }]);
      } else {
        setMessages((current) =>
          current.map((item) =>
            item.id === optimistic.id ? { ...item, pending: true, error: undefined } : item,
          ),
        );
      }
      try {
        const result = audio
          ? await sendAudio(sessionId, audio)
          : await sendText(sessionId, text ?? '');
        setMessages((current) => [
          ...current.filter((item) => item.id !== pending.id),
          result.message,
          result.reply,
        ]);
        setRecommendationsReady(result.recommendations_status === 'ready');
      } catch (e) {
        const message = formatError(e, BACKEND_ERROR);
        setMessages((current) =>
          current.map((item) =>
            item.id === pending.id
              ? {
                  ...item,
                  pending: false,
                  error: message,
                  retryText: text,
                  retryAudio: audio,
                }
              : item,
          ),
        );
      } finally {
        setSending(false);
      }
    },
    [sessionId, sending],
  );

  async function submitText(override?: string) {
    const text = (override ?? draft).trim();
    if (!text || sending || !sessionId) return;
    if (!override) setDraft('');
    await transmit(text);
  }

  async function toggleRecording() {
    if (recording) {
      if (stoppingRecording.current) return;
      stoppingRecording.current = true;
      try {
        await recorder.stop();
        setRecording(false);
        const uri = recorder.uri;
        if (!uri) throw new Error('No se ha podido guardar la grabación.');
        if (Platform.OS === 'web') {
          const blob = await fetch(uri).then((response) => response.blob());
          await transmit(undefined, blob);
        } else {
          await transmit(undefined, { uri, name: 'audio.m4a', mimeType: 'audio/m4a' });
        }
      } catch (e) {
        setRecording(false);
        setError(formatError(e, 'No se ha podido enviar el audio.'));
      } finally {
        stoppingRecording.current = false;
      }
      return;
    }
    if (!sessionId || sending) return;
    setError('');
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError('Hace falta permiso de micrófono para grabar mensajes de voz.');
        return;
      }
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAt.current = Date.now();
      setRecordingSeconds(0);
      setRecording(true);
    } catch (e) {
      setError(formatError(e, 'No se ha podido empezar a grabar.'));
    }
  }

  useEffect(() => {
    if (recording && recordingSeconds >= 120) void toggleRecording();
  }, [recording, recordingSeconds]);

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const user = item.role === 'user';
    if (user) {
      return (
        <View style={s.userRow}>
          <View style={s.userBubble}>
            {item.transcript ? (
              <>
                <Text style={s.transcriptLabel}>Transcripción</Text>
                <Text style={s.userText}>{item.transcript}</Text>
              </>
            ) : (
              <Text style={s.userText}>{item.text}</Text>
            )}
            {item.pending ? <Text style={s.pending}>Enviando…</Text> : null}
          </View>
          {item.error ? (
            <View style={s.retryRow}>
              <Text accessibilityRole="alert" style={s.errorText}>
                {item.error}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  void transmit(item.retryText, item.retryAudio, item)
                }
              >
                <Text style={s.retry}>Reintentar</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      );
    }

    const standaloneSources = item.blocks?.length ? [] : (item.sources ?? []);
    return (
      <View style={s.assistantRow}>
        {item.text ? <Text style={s.assistantText}>{item.text}</Text> : null}
        {standaloneSources.length ? (
          <View style={s.sourceList}>
            <Text style={s.sourceHeading}>Fuentes</Text>
            {standaloneSources.map((source, index) => (
              <Pressable
                key={`${source.url}-${index}`}
                accessibilityRole="link"
                accessibilityLabel={`Fuente: ${source.name}`}
                onPress={() => {
                  if (source.url) void Linking.openURL(source.url);
                }}
              >
                <Text style={s.sourceLine}>
                  <Text style={s.sourceLink}>{source.name}</Text>
                  {source.url ? <Text style={s.sourceDomain}> · {host(source.url)}</Text> : null}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {item.blocks?.map((block, index) => (
          <BlockView key={`${block.type}-${index}`} block={block} />
        ))}
        {item.cards?.map((card, index) => (
          <CardView key={`${card.title}-${index}`} card={card} />
        ))}
      </View>
    );
  };

  const clock = `${String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:${String(recordingSeconds % 60).padStart(2, '0')}`;
  const canSend = Boolean(draft.trim()) && !sending && Boolean(sessionId);
  const canRecord = Boolean(sessionId) && (!sending || recording);

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={s.frame}>
        <View style={s.header}>
          <Text style={s.subtitle}>{isDemo() ? 'Demo: las respuestas salen de datos inventados de ejemplo.' : 'Cada dato y cifra se apoya en fuentes de Cala.'}</Text>
        </View>

        {loading ? (
          <View style={s.stateWrap}>
            <StateView kind="loading" title="Cargando conversación…" />
          </View>
        ) : loadError && !sessionId ? (
          <View style={s.stateWrap}>
            <StateView
              kind="error"
              title="No se ha podido cargar la conversación"
              message={loadError}
              action={
                <Button
                  label="Reintentar"
                  variant="secondary"
                  onPress={() => void loadConversation()}
                />
              }
            />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={[s.messages, !messages.length && s.messagesEmpty]}
            onContentSizeChange={() => {
              if (messages.length) listRef.current?.scrollToEnd({ animated: true });
            }}
            ListEmptyComponent={
              <View style={s.emptyWrap}>
                <Text style={s.emptyTitle}>Pregunta por inversores, rondas o afirmaciones</Text>
                <Text style={s.emptyBody}>
                  {isDemo() ? 'Las respuestas salen de datos inventados de ejemplo.' : 'Las respuestas usan datos y citas directamente de Cala.'}
                </Text>
              </View>
            }
            ListFooterComponent={
              sending ? (
                <View style={s.thinkingRow}>
                  <ActivityIndicator size="small" color={colors.textMuted} />
                  <Text style={s.thinkingText}>Consultando fuentes de Cala…</Text>
                </View>
              ) : null
            }
          />
        )}

        {recommendationsReady ? (
          <View style={s.notice}>
            <Text style={s.noticeText}>Recomendaciones actualizadas.</Text>
            <Link href="/perfil" style={s.noticeLink}>
              Ver perfil
            </Link>
          </View>
        ) : null}

        {error ? (
          <Text accessibilityRole="alert" style={s.globalError}>
            {error}
          </Text>
        ) : null}

        <View style={s.composer}>
          <View style={s.inputWrap}>
            {recording ? (
              <Text style={s.recording}>Grabando {clock}</Text>
            ) : (
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Pregunta por inversores, rondas o afirmaciones…"
                placeholderTextColor={colors.textFaint}
                multiline
                maxLength={4000}
                editable={Boolean(sessionId) && !loading}
                style={s.input}
                accessibilityLabel="Mensaje"
                onSubmitEditing={() => void submitText()}
                onKeyPress={(event) => {
                  const native = event.nativeEvent as { key?: string; shiftKey?: boolean };
                  if (Platform.OS === 'web' && native.key === 'Enter' && !native.shiftKey) {
                    event.preventDefault();
                    void submitText();
                  }
                }}
              />
            )}
          </View>

          {isDemo() ? null : <Pressable
            accessibilityLabel={recording ? 'Parar y enviar la grabación' : 'Grabar mensaje de voz'}
            accessibilityRole="button"
            disabled={!canRecord}
            style={[
              s.voiceButton,
              recording && s.recordingButton,
              !canRecord && s.disabled,
            ]}
            onPress={() => void toggleRecording()}
          >
            <Text style={[s.voiceButtonText, recording && s.recordingButtonText]}>
              {recording ? 'Parar' : 'Voz'}
            </Text>
          </Pressable>}

          {!recording ? (
            <Pressable
              accessibilityLabel="Enviar mensaje"
              accessibilityRole="button"
              disabled={!canSend}
              style={[s.sendButton, !canSend && s.disabled]}
              onPress={() => void submitText()}
            >
              <Text style={s.sendButtonText}>Enviar</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function chatStyles(c: Colors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: c.bg,
    },
    frame: {
      flex: 1,
      width: '100%',
      maxWidth,
      alignSelf: 'center',
      backgroundColor: c.surface,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: c.border,
    },
    header: {
      paddingHorizontal: pageMargin,
      paddingTop: space.lg,
      paddingBottom: space.lg,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
      gap: space.xs,
    },
    title: {
      color: c.text,
      fontSize: font.lead,
      fontWeight: '700',
    },
    subtitle: {
      color: c.textMuted,
      fontSize: font.small,
      lineHeight: 18,
    },
    stateWrap: {
      flex: 1,
      paddingHorizontal: pageMargin,
      paddingTop: space.xl,
    },
    messages: {
      paddingHorizontal: pageMargin,
      paddingVertical: space.lg,
      flexGrow: 1,
    },
    messagesEmpty: {
      justifyContent: 'flex-end',
    },
    emptyWrap: {
      gap: space.lg,
      paddingBottom: space.sm,
    },
    emptyTitle: {
      color: c.text,
      fontSize: font.lead,
      fontWeight: '600',
    },
    emptyBody: {
      color: c.textMuted,
      fontSize: font.body,
      lineHeight: 20,
      marginTop: -8,
    },
    userRow: {
      alignItems: 'flex-end',
      marginBottom: space.lg,
      gap: space.xs,
    },
    userBubble: {
      maxWidth: '85%',
      backgroundColor: c.accent,
      borderRadius: radius.lg,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    userText: {
      color: c.accentText,
      fontSize: font.body,
      lineHeight: 22,
    },
    transcriptLabel: {
      color: c.accentText,
      opacity: 0.85,
      fontSize: font.caption,
      fontWeight: '600',
      letterSpacing: 0,
      marginBottom: space.xs,
    },
    pending: {
      color: c.accentText,
      opacity: 0.8,
      fontSize: font.caption,
      marginTop: space.xs,
    },
    retryRow: {
      maxWidth: '85%',
      alignItems: 'flex-end',
      gap: space.xs,
    },
    errorText: {
      color: c.danger,
      fontSize: font.small,
      lineHeight: 18,
      textAlign: 'right',
    },
    retry: {
      color: c.accent,
      fontSize: font.small,
      fontWeight: '600',
    },
    assistantRow: {
      width: '100%',
      marginBottom: space.xl,
      gap: space.sm,
    },
    assistantText: {
      color: c.text,
      fontSize: font.body,
      lineHeight: 22,
    },
    sourceList: {
      gap: space.xs,
      marginTop: space.xs,
    },
    sourceHeading: {
      color: c.textFaint,
      fontSize: font.caption,
      fontWeight: '600',
      letterSpacing: 0,
    },
    sourceLine: {
      fontSize: font.small,
      lineHeight: 18,
    },
    sourceLink: {
      color: c.accent,
      textDecorationLine: 'underline',
    },
    sourceDomain: {
      color: c.textFaint,
      fontSize: font.caption,
    },
    thinkingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingVertical: space.sm,
    },
    thinkingText: {
      color: c.textMuted,
      fontSize: font.small,
    },
    notice: {
      borderTopWidth: 1,
      borderTopColor: c.border,
      backgroundColor: c.surface,
      paddingHorizontal: pageMargin,
      paddingVertical: space.sm,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    noticeText: {
      color: c.textMuted,
      fontSize: font.small,
    },
    noticeLink: {
      color: c.accent,
      fontSize: font.small,
      fontWeight: '600',
    },
    globalError: {
      color: c.danger,
      fontSize: font.small,
      lineHeight: 18,
      paddingHorizontal: pageMargin,
      paddingVertical: space.sm,
    },
    composer: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: space.sm,
      paddingHorizontal: pageMargin,
      paddingVertical: space.md,
      borderTopWidth: 1,
      borderTopColor: c.border,
      backgroundColor: c.bg,
    },
    inputWrap: {
      flex: 1,
      minHeight: 44,
      maxHeight: 120,
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      paddingHorizontal: space.md,
    },
    input: {
      color: c.text,
      fontSize: font.body,
      lineHeight: 22,
      paddingVertical: space.sm,
      maxHeight: 100,
    },
    recording: {
      color: c.danger,
      fontSize: font.body,
      fontWeight: '600',
      paddingVertical: space.sm,
      fontVariant: ['tabular-nums'],
    },
    voiceButton: {
      height: 44,
      paddingHorizontal: space.sm,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    voiceButtonText: {
      color: c.text,
      fontSize: font.body,
      fontWeight: '600',
    },
    recordingButton: {
      borderColor: c.danger,
      backgroundColor: c.surface,
    },
    recordingButtonText: {
      color: c.danger,
    },
    sendButton: {
      height: 44,
      paddingHorizontal: space.lg,
      borderRadius: radius.md,
      backgroundColor: c.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sendButtonText: {
      color: c.accentText,
      fontSize: font.body,
      fontWeight: '600',
    },
    disabled: {
      opacity: 0.45,
    },
  });
}
