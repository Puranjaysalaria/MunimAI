import { STTError, STTOptions, STTProvider, STTResult, STTState } from './types';
import { BrowserSpeechProvider } from './browserSpeechProvider';
import {
  AdaptiveVadTracker,
  DEFAULT_MAX_CLIP_DURATION_MS,
  GNANI_TARGET_SAMPLE_RATE,
  processCommandAudioBlob,
} from './audioClipProcessor';
import {
  FallbackReason,
  HinglishMode,
  estimateSttCostInr,
  getLanguageVoiceProfile,
  getRemainingVoiceBudgetInr,
  isCloudSpeechKillSwitchActive,
  recordVoiceUsage,
} from '../voice/speechConfig';

/**
 * Reserved interface for future WebSocket streaming STT.
 * Do NOT implement WebSocket streaming yet; use REST command clips via GnaniSttProvider.
 */
export interface StreamingSTTInterface {
  connectStream(options: STTOptions & { sampleRate: number }): Promise<void>;
  pushAudioFrame(pcm16Frame: Int16Array): void;
  closeStream(): Promise<STTResult | null>;
}

export interface GnaniSttOptions extends STTOptions {
  hinglishMode?: HinglishMode;
  timeoutMs?: number;
  cloudSpeechEnabled?: boolean;
  shopId?: string;
}

const DEFAULT_GNANI_TIMEOUT_MS = 12_000;

// Single-active-request queue + exponential backoff for Gnani REST calls
let activeSttQueue: Promise<unknown> = Promise.resolve();
let consecutive429s = 0;
let gnaniUnavailableUntilMs = 0;

function enqueueGnaniSttRequest<T>(task: () => Promise<T>): Promise<T> {
  const next = activeSttQueue.then(async () => {
    if (consecutive429s > 0) {
      const backoffMs = Math.min(4000, 300 * Math.pow(2, consecutive429s - 1));
      await new Promise((r) => setTimeout(r, backoffMs));
    }
    return task();
  });
  activeSttQueue = next.catch(() => undefined);
  return next;
}

export class GnaniSttProvider implements STTProvider {
  readonly id = 'gnani';
  readonly name = 'Gnani Cloud STT (with silent Browser fallback)';
  state: STTState = 'idle';

  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private fallbackProvider: STTProvider;
  private maxDurationTimer: ReturnType<typeof setTimeout> | null = null;
  private vadTimer: ReturnType<typeof setInterval> | null = null;
  private vadAudioCtx: AudioContext | null = null;
  private recordingStartedAtMs: number | undefined;
  private wasAborted = false;
  private usingFallback = false;

  constructor(fallbackProvider: STTProvider = new BrowserSpeechProvider()) {
    this.fallbackProvider = fallbackProvider;
  }

  get isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    );
  }

  private getFallbackReasonForCloudCheck(options: GnaniSttOptions): FallbackReason | null {
    if (options.cloudSpeechEnabled === false) return 'cloud_disabled';
    if (isCloudSpeechKillSwitchActive()) return 'kill_switch';
    if (Date.now() < gnaniUnavailableUntilMs) return 'http_5xx';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
    if (getRemainingVoiceBudgetInr() <= 0) return 'budget_exceeded';
    if (!this.isSupported) return 'error';
    return null;
  }

  private clearMaxDurationTimer(): void {
    if (this.maxDurationTimer !== null) {
      clearTimeout(this.maxDurationTimer);
      this.maxDurationTimer = null;
    }
    if (this.vadTimer !== null) {
      clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.vadAudioCtx) {
      this.vadAudioCtx.close().catch(() => {});
      this.vadAudioCtx = null;
    }
  }

  private async fallbackToBrowser(
    options: GnaniSttOptions,
    callbacks: {
      onResult: (result: STTResult) => void;
      onError: (error: STTError) => void;
      onStateChange: (state: STTState) => void;
      onSpeechStart?: (startedAtMs: number) => void;
      onAudioLevel?: (level: number) => void;
    },
    fallbackReason: FallbackReason = 'error'
  ): Promise<void> {
    this.usingFallback = true;
    recordVoiceUsage({
      channel: 'stt',
      provider: 'browser_stt',
      activeProviderLabel: 'browser',
      latencyMs: 0,
      costInr: 0,
      fallbackReason,
    });
    return this.fallbackProvider.startListening(options, callbacks);
  }

  async startListening(
    options: GnaniSttOptions,
    callbacks: {
      onResult: (result: STTResult) => void;
      onError: (error: STTError) => void;
      onStateChange: (state: STTState) => void;
      onSpeechStart?: (startedAtMs: number) => void;
      onAudioLevel?: (level: number) => void;
    }
  ): Promise<void> {
    // Only record a short command clip while the voice pill is active
    if (options.isPillActive === false) {
      this.state = 'idle';
      callbacks.onStateChange('idle');
      return;
    }

    this.usingFallback = false;
    this.wasAborted = false;

    const preCheckFallback = this.getFallbackReasonForCloudCheck(options);
    if (preCheckFallback) {
      return this.fallbackToBrowser(options, callbacks, preCheckFallback);
    }

    // Check auth token BEFORE recording so Demo / expired sessions immediately use live Browser STT
    if (typeof import.meta !== 'undefined' && import.meta.env?.MODE !== 'test') {
      let hasAuthToken = false;
      try {
        const { supabase } = await import('../lib/supabase');
        let { data } = await supabase.auth.getSession();
        const expMs = (data?.session?.expires_at || 0) * 1000;
        if (data?.session && expMs > 0 && expMs <= Date.now() + 30_000) {
          const refreshed = await supabase.auth.refreshSession().catch(() => ({ data: { session: null } }));
          data = refreshed.data;
        }
        const validExp = (data?.session?.expires_at || 0) * 1000;
        hasAuthToken = Boolean(data?.session?.access_token && (!validExp || validExp > Date.now() + 5_000));
      } catch {
        hasAuthToken = false;
      }
      if (!hasAuthToken) {
        return this.fallbackToBrowser(options, callbacks, 'http_401');
      }
    }

    const profile = getLanguageVoiceProfile(options.language);
    const maxDurationMs = options.maxDurationMs || DEFAULT_MAX_CLIP_DURATION_MS;
    const timeoutMs = options.timeoutMs || DEFAULT_GNANI_TIMEOUT_MS;
    const hinglishMode: HinglishMode | undefined = profile.supportsMixedLanguage
      ? options.hinglishMode || profile.hinglishMode
      : undefined;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioChunks = [];
      const mimeType =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.('audio/webm')
          ? 'audio/webm'
          : undefined;
      this.mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstart = () => {
        this.recordingStartedAtMs = Date.now();
        this.state = 'listening';
        callbacks.onStateChange('listening');
        callbacks.onSpeechStart?.(this.recordingStartedAtMs);

        this.clearMaxDurationTimer();
        this.maxDurationTimer = setTimeout(() => {
          this.stopListening();
        }, maxDurationMs);

        // Live waveform + adaptive silence auto-stop
        const AudioCtx =
          typeof window !== 'undefined'
            ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
            : undefined;
        if (AudioCtx) {
          try {
            const ctx = new AudioCtx();
            this.vadAudioCtx = ctx;
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 512;
            src.connect(analyser);
            const buf = new Float32Array(analyser.fftSize);
            const vad = new AdaptiveVadTracker({ minSpeechMs: 250, trailingSilenceMs: 750 });
            this.vadTimer = setInterval(() => {
              analyser.getFloatTimeDomainData(buf);
              let sumSq = 0;
              for (let i = 0; i < buf.length; i++) sumSq += buf[i] * buf[i];
              const rms = Math.sqrt(sumSq / buf.length);
              callbacks.onAudioLevel?.(Math.min(1, rms * 6));
              const res = vad.pushRms(rms, Date.now());
              if (res.speechJustStarted) {
                callbacks.onSpeechStart?.(vad.getSpeechStartedAtMs() || Date.now());
              }
              if (res.shouldAutoStop) {
                this.stopListening();
              }
            }, 60);
          } catch {
            // AudioContext optional; 15s cap and tap-to-stop remain active
          }
        }
      };

      this.mediaRecorder.onstop = async () => {
        this.clearMaxDurationTimer();
        stream.getTracks().forEach((track) => track.stop());

        if (this.wasAborted) {
          this.audioChunks = [];
          this.state = 'idle';
          callbacks.onStateChange('idle');
          return;
        }

        this.state = 'processing';
        callbacks.onStateChange('processing');

        const rawBlob = new Blob(this.audioChunks, { type: mimeType || 'audio/webm' });
        const startedAtMs = this.recordingStartedAtMs ?? Date.now();

        try {
          const processed = await processCommandAudioBlob(rawBlob, {
            maxDurationMs,
            targetSampleRate: GNANI_TARGET_SAMPLE_RATE,
            recordingStartedAtMs: startedAtMs,
          });

          if (!processed.hasSpeech || processed.wavBlob.size <= 44) {
            callbacks.onError({
              code: 'no-speech',
              message:
                options?.language === 'en'
                  ? 'No speech detected. Please speak again.'
                  : 'कोई आवाज़ सुनाई नहीं दी। कृपया फिर से बोलें।',
            });
            this.state = 'idle';
            callbacks.onStateChange('idle');
            return;
          }

          callbacks.onSpeechStart?.(processed.utteranceStartedAtMs);

          const endpoint =
            (typeof import.meta !== 'undefined' && import.meta.env?.VITE_STT_API_URL) || '/api/gnani-stt';

          let authToken = '';
          try {
            const { supabase } = await import('../lib/supabase');
            const { data } = await supabase.auth.getSession();
            authToken = data?.session?.access_token || '';
          } catch {
            authToken = '';
          }

          if (!authToken && typeof import.meta !== 'undefined' && import.meta.env?.MODE !== 'test') {
            return this.fallbackToBrowser(options, callbacks, 'http_401');
          }

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), timeoutMs);
          const t0 = Date.now();

          try {
            const res = await enqueueGnaniSttRequest(() =>
              fetch(endpoint, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
                },
                body: JSON.stringify({
                  audioBase64: processed.wavBase64,
                  language: profile.sttLanguageCode,
                  model: profile.sttModel,
                  ...(hinglishMode && hinglishMode !== 'off' ? { hinglishMode } : {}),
                  speechStartedAtMs: processed.utteranceStartedAtMs,
                }),
                signal: controller.signal,
              })
            );
            clearTimeout(timer);

            if (!res.ok) {
              if (res.status === 429) {
                consecutive429s = Math.min(4, consecutive429s + 1);
              }
              if (res.status === 401 || res.status === 402 || res.status === 502 || res.status === 503) {
                gnaniUnavailableUntilMs = Date.now() + 5 * 60_000;
              }
              throw new Error(`Gnani STT HTTP ${res.status}`);
            }
            consecutive429s = 0;

            const data = (await res.json()) as {
              transcript?: string;
              confidence?: number;
              latency?: number;
              costInr?: number;
              speechStartedAtMs?: number;
            };
            const latency = typeof data.latency === 'number' ? data.latency : Date.now() - t0;
            const costInr =
              typeof data.costInr === 'number' ? data.costInr : estimateSttCostInr(processed.durationMs);

            recordVoiceUsage({
              channel: 'stt',
              provider: 'gnani_stt',
              activeProviderLabel: 'gnani',
              latencyMs: latency,
              costInr,
            });

            const cleanTranscript = String(data.transcript || '').trim();
            if (!cleanTranscript) {
              callbacks.onError({
                code: 'no-speech',
                message:
                  options?.language === 'en'
                    ? 'No speech detected. Please speak again.'
                    : 'कोई आवाज़ सुनाई नहीं दी। कृपया फिर से बोलें।',
              });
              this.state = 'idle';
              callbacks.onStateChange('idle');
              return;
            }

            callbacks.onResult({
              transcript: cleanTranscript,
              isFinal: true,
              confidence: typeof data.confidence === 'number' ? data.confidence : 0.95,
              speechStartedAtMs:
                typeof data.speechStartedAtMs === 'number'
                  ? data.speechStartedAtMs
                  : processed.utteranceStartedAtMs,
            });
            this.state = 'idle';
            callbacks.onStateChange('idle');
          } catch (err: any) {
            clearTimeout(timer);
            const msg = String(err?.message || '');
            const reason: FallbackReason =
              err?.name === 'AbortError'
                ? 'timeout'
                : msg.includes('400')
                ? 'http_400'
                : msg.includes('401')
                ? 'http_401'
                : msg.includes('402')
                ? 'http_402'
                : msg.includes('429')
                ? 'http_429'
                : msg.includes('50')
                ? 'http_5xx'
                : 'error';
            // Silent fallback to browser STT without alarming the user
            await this.fallbackToBrowser(options, callbacks, reason);
          }
        } catch {
          await this.fallbackToBrowser(options, callbacks, 'decode_error');
        }
      };

      this.mediaRecorder.start(250);
    } catch {
      // Silent fallback to browser STT on any capture failure
      await this.fallbackToBrowser(options, callbacks, 'mic_error');
    }
  }

  stopListening(): void {
    this.clearMaxDurationTimer();
    if (this.usingFallback) {
      this.fallbackProvider.stopListening();
      return;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {}
    }
  }

  abortListening(): void {
    this.wasAborted = true;
    this.clearMaxDurationTimer();
    if (this.usingFallback) {
      this.fallbackProvider.abortListening();
      return;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {}
    }
    this.state = 'idle';
  }
}
