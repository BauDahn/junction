import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, type MobileFile } from './index';
import { emitContextChanged } from '../contextEvents';
import { demoContext, isDemo, setDemoContext } from '../demo';
export type AccountRole = 'raiser' | 'investor';
export type AuthUser = { id: string; email: string; name: string; company: string; role: AccountRole; session_id: string; created_at: string; demoId?: string };
export type AuthResponse = { token: string; user: AuthUser };
export type RawContextResponse = { text: string; updated_at: string | null; profile_updated?: boolean };
export type TranscribePreviewResponse = { transcript: string; text: string };
const baseUrl = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');
const KEY = 'cala_auth_token';
export const getAuthToken = () => AsyncStorage.getItem(KEY);
export async function setAuthToken(token: string) { await AsyncStorage.setItem(KEY, token); }
export async function clearAuthToken() { await AsyncStorage.removeItem(KEY); }
type AuthExpiredListener = () => void;
const authExpiredListeners = new Set<AuthExpiredListener>();
export function onAuthExpired(listener: AuthExpiredListener) {
 authExpiredListeners.add(listener);
 return () => { authExpiredListeners.delete(listener); };
}
/** Adds the stored bearer token to API requests and clears an expired session on 401. */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
 const token = await getAuthToken();
 const headers = new Headers(init.headers);
 if (token) headers.set('Authorization', `Bearer ${token}`);
 const response = await fetch(input, { ...init, headers });
 if (response.status === 401 && token) {
  await clearAuthToken();
  authExpiredListeners.forEach((listener) => listener());
 }
 return response;
}
async function request<T>(path: string, init: RequestInit = {}, kind = ''): Promise<T> {
 let res: Response;
 try { res = await authFetch(baseUrl + path, init); } catch { throw new ApiError('network_error', 'No se ha podido conectar. Revisa tu conexión a internet e inténtalo de nuevo.', 0); }
 if (res.status === 204) return undefined as T;
 const body: any = await res.json().catch(() => null);
 if (!res.ok) {
  const code = body?.error?.code ?? 'http_error'; const detail = body?.error?.message ?? body?.detail;
  let message = detail || `La petición ha fallado (${res.status}).`;
  if (res.status === 401) message = kind === 'login' || code === 'invalid_credentials' ? 'Correo o contraseña incorrectos.' : kind === 'me' ? 'Tu sesión ha caducado. Vuelve a entrar.' : message;
  if (res.status === 409 && code === 'email_taken') message = 'Ya existe una cuenta con este correo. Prueba a entrar.';
  if (res.status === 413) message = detail || 'El audio supera el límite de 10 MB o 2 minutos.';
  if (res.status === 415) message = 'Formato de audio no admitido. Vuelve a grabar.';
  if (res.status === 422 && kind === 'transcribe') message = 'No se ha entendido el audio. Habla claro e inténtalo de nuevo.';
  if (res.status === 422 && kind === 'raw') message = 'El contexto no puede pasar de 8.000 caracteres.';
  if (res.status === 502) message = kind === 'transcribe' ? 'No se ha podido transcribir el audio. Inténtalo de nuevo.' : 'No se ha podido actualizar el perfil ahora. Inténtalo de nuevo.';
  if (res.status === 503) message = 'La transcripción de voz no está configurada ahora mismo.';
  throw new ApiError(code, message, res.status);
 }
 return body as T;
}
const auth = async () => { const t = await getAuthToken(); if (!t) throw new ApiError('unauthorized','No has entrado en tu cuenta.',401); return { Authorization: `Bearer ${t}` }; };
export async function registerAccount(input: {email:string;password:string;name:string;company:string;role:AccountRole}) { const r=await request<AuthResponse>('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}); await setAuthToken(r.token); return r; }
export async function loginAccount(input:{email:string;password:string}) { const r=await request<AuthResponse>('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)},'login'); await setAuthToken(r.token); return r; }
export async function logoutAccount() { try { const h=await auth(); await request('/api/auth/logout',{method:'POST',headers:h}); } catch {} finally { await clearAuthToken(); } }
export async function getMe() { return request<AuthUser>('/api/me',{headers:await auth()},'me'); }
export async function getRawContext() { if(isDemo()) return { text: demoContext(), updated_at: null } as RawContextResponse; return request<RawContextResponse>('/api/me/context/raw',{headers:await auth()},'me'); }
export async function putRawContext(text:string) { if(isDemo()) { setDemoContext(text); emitContextChanged(); return { text, updated_at: null } as RawContextResponse; } const result = await request<RawContextResponse>('/api/me/context/raw',{method:'PUT',headers:{...(await auth()),'Content-Type':'application/json'},body:JSON.stringify({text})},'raw'); emitContextChanged(); return result; }
export async function appendRawContext(text:string) { if(isDemo()) return putRawContext(`${demoContext()}\n${text}`.trim()); const result = await request<RawContextResponse>('/api/me/context/raw/append',{method:'POST',headers:{...(await auth()),'Content-Type':'application/json'},body:JSON.stringify({text})},'raw'); emitContextChanged(); return result; }
export async function transcribePreview(audio:Blob|MobileFile,durationSeconds?:number) {
 if(durationSeconds && durationSeconds>120) throw new ApiError('payload_too_large','El audio no puede durar más de 2 minutos.',413);
 const form=new FormData();
 if(typeof Blob!=='undefined' && audio instanceof Blob) { const type=audio.type.toLowerCase(); const ext=type.includes('m4a')||type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':type.includes('wav')?'wav':type.includes('mpeg')||type.includes('mp3')?'mp3':'webm'; form.append('audio',audio,`voice-note.${ext}`); }
 else { const f=audio as MobileFile; form.append('audio',{uri:f.uri,name:f.name,type:f.mimeType} as any); }
 return request<TranscribePreviewResponse>('/api/transcribe',{method:'POST',body:form},'transcribe');
}
