import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CircleHelp,
  LockKeyhole,
  Mic2,
  MicOff,
  Moon,
  Power,
  ShieldCheck,
  Sun,
  Volume2,
  Waves,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Slider } from '@/components/ui/slider';
import { AdvancedPanel } from './components/AdvancedPanel';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { LevelMeter } from './components/LevelMeter';
import { SetupWizard } from './components/SetupWizard';
import { VoiceAmpEngine, emptyContextInfo, type EngineStartOptions } from './core/audio-engine';
import {
  interpretProcessingFeatures,
  makeEmptyTrackSnapshot,
  snapshotTrack,
} from './core/capabilities';
import { detectBrowser, formatDiagnostics } from './core/diagnostics';
import {
  deviceLabel,
  isLikelyBluetooth,
  partitionDevices,
  reconcileDeviceSelection,
  supportsOutputRouting,
} from './core/devices';
import { FeedbackGuard } from './core/feedback-guard';
import { canSelectOutput, type OutputPreference } from './core/output-routing';
import {
  DEFAULT_LEVEL_PERCENT,
  levelPercentToGain,
  MAX_SAFE_GAIN,
  TEST_LEVEL_PERCENT,
} from './core/gain';
import { INITIAL_SESSION_STATUS, transitionSession } from './core/state-machine';
import type {
  CapturePreferences,
  DeviceGroups,
  DiagnosticsSnapshot,
  SessionMetrics,
  SessionStatus,
  TrackSnapshot,
} from './core/types';

const DEFAULT_CAPTURE: CapturePreferences = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

const EMPTY_DEVICES: DeviceGroups = { inputs: [], outputs: [] };
const SETUP_STORAGE_KEY = 'voiceamp.setup.completed';
const THEME_STORAGE_KEY = 'voiceamp.theme';

function readStoredBoolean(key: string, fallback: boolean): boolean {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === 'true';
  } catch {
    return fallback;
  }
}

function numberSetting(settings: Record<string, unknown>, key: string): number | 'unknown' {
  return typeof settings[key] === 'number' ? settings[key] : 'unknown';
}

function friendlyAudioError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Microphone access was not allowed. Check this site’s microphone permission and try again.';
    if (error.name === 'NotFoundError') return 'No microphone was found. Connect one and try again.';
    if (error.name === 'NotReadableError') return 'The microphone is busy or unavailable. Close other audio apps and try again.';
    if (error.name === 'OverconstrainedError') return 'The selected microphone is no longer available. Choose another input.';
    if (error.name === 'SecurityError') return 'Microphone access requires a secure HTTPS connection.';
  }
  return error instanceof Error ? error.message : 'VoiceAmp could not start the audio session.';
}

function statusHeadline(status: SessionStatus): string {
  if (status === 'LIVE') return 'Voice amplification is live.';
  if (status === 'MUTED') return 'Ready. Output is muted.';
  return 'Ready when you are.';
}

export function App() {
  const audioElementRef = useRef<HTMLAudioElement>(null);
  const engineRef = useRef<VoiceAmpEngine | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastMeterRenderRef = useRef(0);
  const lastSafetySampleRef = useRef(0);
  const lastFftSampleRef = useRef(0);
  const lastTonalScoreRef = useRef(0);
  const sessionRequestRef = useRef(0);
  const statusRef = useRef<SessionStatus>(INITIAL_SESSION_STATUS);
  const selectedInputRef = useRef('');
  const selectedOutputRef = useRef('');
  const stopSessionRef = useRef<(reason?: string) => Promise<void>>(async () => undefined);
  const guardRef = useRef(new FeedbackGuard());
  const feedbackGuardEnabledRef = useRef(true);
  const tonalDetectorRef = useRef(false);
  const levelPercentRef = useRef(DEFAULT_LEVEL_PERCENT);
  const metricsRef = useRef<SessionMetrics>({ currentGain: 0, peakInput: 0, peakOutput: 0, feedbackEvents: 0 });

  const [status, setStatus] = useState<SessionStatus>(INITIAL_SESSION_STATUS);
  const [busy, setBusy] = useState(false);
  const [devices, setDevices] = useState<DeviceGroups>(EMPTY_DEVICES);
  const [selectedInput, setSelectedInput] = useState('');
  const [selectedOutput, setSelectedOutput] = useState('');
  const [capture, setCapture] = useState<CapturePreferences>(DEFAULT_CAPTURE);
  const [trackSnapshot, setTrackSnapshot] = useState<TrackSnapshot>(() => makeEmptyTrackSnapshot());
  const [contextInfo, setContextInfo] = useState(emptyContextInfo);
  const [levelPercent, setLevelPercent] = useState(DEFAULT_LEVEL_PERCENT);
  const [levels, setLevels] = useState({ input: 0, output: 0 });
  const [metrics, setMetrics] = useState<SessionMetrics>(metricsRef.current);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [sessionMessage, setSessionMessage] = useState('Starts muted. You choose when to go live.');
  const [error, setError] = useState('');
  const [highPass, setHighPass] = useState(true);
  const [speechEq, setSpeechEq] = useState(false);
  const [compressor, setCompressor] = useState(true);
  const [minimumLatency, setMinimumLatency] = useState(false);
  const [outputPreference, setOutputPreference] = useState<OutputPreference>('auto');
  const savedProcessedRef = useRef({ capture: DEFAULT_CAPTURE, feedbackGuard: true,
    tonalDetector: false, outputPreference: 'auto' as OutputPreference });
  const [feedbackGuard, setFeedbackGuard] = useState(true);
  const [tonalDetector, setTonalDetector] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(() => !readStoredBoolean(SETUP_STORAGE_KEY, false));
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored) return stored === 'dark';
    } catch { /* local preferences are optional */ }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const routingSupport = useMemo(() => {
    const constructor = window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return {
      direct: supportsOutputRouting(constructor?.prototype as unknown as Record<string, unknown>),
      mediaElement: typeof HTMLMediaElement !== 'undefined' &&
        supportsOutputRouting(HTMLMediaElement.prototype as unknown as Record<string, unknown>),
    };
  }, []);
  const outputRoutingSupported = canSelectOutput(minimumLatency, outputPreference, routingSupport);
  const secureContext = window.isSecureContext;
  const processing = useMemo(
    () => interpretProcessingFeatures(trackSnapshot, capture),
    [trackSnapshot, capture],
  );

  const applyStatus = (next: SessionStatus) => {
    statusRef.current = next;
    setStatus(next);
  };

  const ensureEngine = (): VoiceAmpEngine => {
    if (!engineRef.current) {
      if (!audioElementRef.current) throw new Error('The audio output element is not ready.');
      engineRef.current = new VoiceAmpEngine(audioElementRef.current);
    }
    return engineRef.current;
  };

  const updateSelectedInput = (deviceId: string) => {
    selectedInputRef.current = deviceId;
    setSelectedInput(deviceId);
  };

  const updateSelectedOutput = (deviceId: string) => {
    selectedOutputRef.current = deviceId;
    setSelectedOutput(deviceId);
  };

  const enumerateAudioDevices = async (): Promise<DeviceGroups> => {
    if (!navigator.mediaDevices?.enumerateDevices) return EMPTY_DEVICES;
    const next = partitionDevices(await navigator.mediaDevices.enumerateDevices());
    setDevices(next);
    const nextInput = reconcileDeviceSelection(selectedInputRef.current, next.inputs);
    const nextOutput = next.outputs.some((device) => device.deviceId === selectedOutputRef.current)
      ? selectedOutputRef.current : '';
    updateSelectedInput(nextInput);
    updateSelectedOutput(nextOutput);
    return next;
  };

  const startMeterLoop = () => {
    if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    const tick = (now: number) => {
      const engine = engineRef.current;
      if (!engine || statusRef.current === 'OFF') return;
      // Main-thread observers: ~30 Hz safety samples, ~10 Hz React updates, 5 Hz FFT.
      if (now - lastSafetySampleRef.current < 33) {
        animationFrameRef.current = requestAnimationFrame(tick);
        return;
      }
      lastSafetySampleRef.current = now;
      const readFft = feedbackGuardEnabledRef.current && tonalDetectorRef.current &&
        statusRef.current === 'LIVE' && now - lastFftSampleRef.current >= 200;
      const sample = engine.readLevels(readFft);
      if (readFft) {
        lastFftSampleRef.current = now;
        lastTonalScoreRef.current = sample.tonalScore;
      }
      const previous = metricsRef.current;
      const nextMetrics: SessionMetrics = {
        currentGain: engine.getCurrentGain(),
        peakInput: Math.max(previous.peakInput, sample.input),
        peakOutput: Math.max(previous.peakOutput, sample.output),
        feedbackEvents: previous.feedbackEvents,
      };

      if (statusRef.current === 'LIVE' && feedbackGuardEnabledRef.current) {
        const action = guardRef.current.process({
          now,
          peakInput: sample.input,
          peakOutput: sample.output,
          tonalScore: lastTonalScoreRef.current,
          tonalEnabled: tonalDetectorRef.current,
        });
        if (action.type === 'REDUCE') {
          const reducedGain = engine.reduceOutput(0.35);
          const reducedPercent = Math.max(1, Math.round((reducedGain / MAX_SAFE_GAIN) * 100));
          levelPercentRef.current = reducedPercent;
          setLevelPercent(reducedPercent);
          nextMetrics.feedbackEvents += 1;
          setFeedbackMessage('Possible feedback detected — output reduced.');
          setSessionMessage('Safety reduction applied. Check speaker placement before raising the level.');
        } else if (action.type === 'MUTE') {
          engine.mute(true);
          applyStatus(transitionSession(statusRef.current, { type: 'FEEDBACK_MUTE' }));
          nextMetrics.feedbackEvents += 1;
          nextMetrics.currentGain = 0;
          setFeedbackMessage('Possible feedback detected — output muted.');
          setSessionMessage('Extreme levels continued, so VoiceAmp muted the output.');
        }
      }

      metricsRef.current = nextMetrics;
      if (now - lastMeterRenderRef.current >= 100) {
        lastMeterRenderRef.current = now;
        setLevels({ input: sample.input, output: sample.output });
        setMetrics({ ...nextMetrics });
      }
      animationFrameRef.current = requestAnimationFrame(tick);
    };
    animationFrameRef.current = requestAnimationFrame(tick);
  };

  const stopSession = async (reason?: string) => {
    sessionRequestRef.current += 1;
    applyStatus('OFF');
    setBusy(false);
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    const closing = engineRef.current?.stop();
    guardRef.current.reset();
    applyStatus(transitionSession(statusRef.current, { type: 'STOP' }));
    setLevels({ input: 0, output: 0 });
    const stoppedMetrics = { ...metricsRef.current, currentGain: 0 };
    metricsRef.current = stoppedMetrics;
    setMetrics(stoppedMetrics);
    setSessionMessage(reason ?? 'Stopped. The microphone has been released.');
    setContextInfo(emptyContextInfo());
    await closing;
  };
  stopSessionRef.current = stopSession;

  const startSession = async (overrides: Partial<EngineStartOptions> = {}) => {
    if (!secureContext || !navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is unavailable. Open VoiceAmp from HTTPS or localhost in a supported browser.');
      return;
    }
    const request = ++sessionRequestRef.current;
    setBusy(true);
    setError('');
    setFeedbackMessage('');
    applyStatus('OFF');
    guardRef.current.reset();
    lastTonalScoreRef.current = 0;
    setTrackSnapshot(makeEmptyTrackSnapshot());
    setContextInfo(emptyContextInfo());
    try {
      const options: EngineStartOptions = {
        inputDeviceId: overrides.inputDeviceId ?? selectedInputRef.current,
        outputDeviceId: overrides.outputDeviceId ?? selectedOutputRef.current,
        capture: overrides.capture ?? capture,
        highPassEnabled: overrides.highPassEnabled ?? highPass,
        speechEqEnabled: overrides.speechEqEnabled ?? speechEq,
        compressorEnabled: overrides.compressorEnabled ?? compressor,
        minimumLatency: overrides.minimumLatency ?? minimumLatency,
        outputPreference: overrides.outputPreference ?? outputPreference,
      };
      const engine = ensureEngine();
      const nextSnapshot = await engine.start(options);
      if (request !== sessionRequestRef.current) return;
      setTrackSnapshot(nextSnapshot);
      setContextInfo(engine.getContextInfo());
      const trackDeviceId = typeof nextSnapshot.settings.deviceId === 'string' ? nextSnapshot.settings.deviceId : '';
      const refreshedDevices = await enumerateAudioDevices();
      if (request !== sessionRequestRef.current) return;
      if (trackDeviceId && refreshedDevices.inputs.some((device) => device.deviceId === trackDeviceId)) {
        updateSelectedInput(trackDeviceId);
      }
      const activeTrack = engine.getTrack();
      activeTrack?.addEventListener('ended', () => {
        if (engine.getTrack() === activeTrack) void stopSessionRef.current('The microphone disconnected, so VoiceAmp stopped safely.');
      }, { once: true });
      metricsRef.current = { currentGain: 0, peakInput: 0, peakOutput: 0, feedbackEvents: 0 };
      setMetrics(metricsRef.current);
      applyStatus(transitionSession('OFF', { type: 'STARTED_MUTED' }));
      setSessionMessage('Microphone is active. Output remains muted.');
      startMeterLoop();
    } catch (startError) {
      if (request !== sessionRequestRef.current) return;
      await engineRef.current?.stop();
      if (request !== sessionRequestRef.current) return;
      applyStatus('OFF');
      setError(friendlyAudioError(startError));
      setSessionMessage('Could not start. No microphone audio is playing.');
    } finally {
      if (request === sessionRequestRef.current) setBusy(false);
    }
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.documentElement.style.colorScheme = darkMode ? 'dark' : 'light';
    try { localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light'); } catch { /* optional */ }
  }, [darkMode]);

  useEffect(() => {
    void enumerateAudioDevices().catch(() => undefined);
    if (!navigator.mediaDevices?.addEventListener) return;
    const handleDeviceChange = async () => {
      try {
        const previousInput = selectedInputRef.current;
        const previousOutput = selectedOutputRef.current;
        const next = partitionDevices(await navigator.mediaDevices.enumerateDevices());
        setDevices(next);
        const inputStillPresent = !previousInput || next.inputs.some((device) => device.deviceId === previousInput);
        const outputStillPresent = !previousOutput || next.outputs.some((device) => device.deviceId === previousOutput);
        const nextInput = reconcileDeviceSelection(previousInput, next.inputs);
        const nextOutput = outputStillPresent ? previousOutput : '';
        updateSelectedInput(nextInput);
        updateSelectedOutput(nextOutput);
        if (!inputStillPresent && statusRef.current !== 'OFF') {
          await stopSessionRef.current('The selected microphone was unplugged, so VoiceAmp stopped safely.');
        } else if (!outputStillPresent && engineRef.current?.active) {
          await stopSessionRef.current('The selected speaker disconnected. VoiceAmp stopped; select an output and restart.');
        }
      } catch {
        setSessionMessage('Audio devices changed. Check the microphone and speaker selections.');
      }
    };
    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    return () => navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
  }, [outputRoutingSupported]);

  useEffect(() => () => {
    sessionRequestRef.current += 1;
    if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    void engineRef.current?.stop();
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && statusRef.current === 'LIVE') {
        engineRef.current?.mute(true);
        applyStatus('MUTED');
        guardRef.current.reset();
        setSessionMessage('Output muted because the tab was hidden. Keep VoiceAmp visible while live.');
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const handleLiveToggle = async () => {
    const engine = ensureEngine();
    const request = sessionRequestRef.current;
    if (statusRef.current === 'MUTED') {
      try {
        const started = await engine.setLive(levelPercentToGain(levelPercentRef.current));
        if (!started || statusRef.current !== 'MUTED') return;
      } catch (playError) {
        if (request !== sessionRequestRef.current) return;
        engine.mute(true);
        setError(friendlyAudioError(playError));
        return;
      }
      applyStatus(transitionSession(statusRef.current, { type: 'GO_LIVE' }));
      setSessionMessage('Live at a conservative level. Raise it slowly only if needed.');
    } else if (statusRef.current === 'LIVE') {
      engine.mute();
      applyStatus(transitionSession(statusRef.current, { type: 'MUTE' }));
      setSessionMessage('Output muted. The microphone remains ready.');
    }
  };

  const handleLevelChange = (next: number | readonly number[]) => {
    const value = Array.isArray(next) ? next[0] : Number(next);
    levelPercentRef.current = value;
    setLevelPercent(value);
    engineRef.current?.setOutputLevel(levelPercentToGain(value), statusRef.current === 'LIVE');
  };

  const handleInputChange = (deviceId: string) => {
    updateSelectedInput(deviceId);
    if (statusRef.current !== 'OFF') void startSession({ inputDeviceId: deviceId });
  };

  const handleOutputChange = async (deviceId: string) => {
    updateSelectedOutput(deviceId);
    if (!engineRef.current?.active || !outputRoutingSupported) return;
    // Re-evaluate direct versus compatibility routing; never switch speakers live.
    await startSession({ outputDeviceId: deviceId });
  };

  const handleCaptureChange = (key: keyof CapturePreferences, enabled: boolean) => {
    const next = { ...capture, [key]: enabled };
    setCapture(next);
    if (statusRef.current !== 'OFF') void startSession({ capture: next });
    else setTrackSnapshot(makeEmptyTrackSnapshot());
  };

  const handleHighPassChange = (enabled: boolean) => {
    setHighPass(enabled);
    if (statusRef.current !== 'OFF') void startSession({ highPassEnabled: enabled });
  };

  const handleSpeechEqChange = (enabled: boolean) => {
    setSpeechEq(enabled);
    if (statusRef.current !== 'OFF') void startSession({ speechEqEnabled: enabled });
  };

  const handleCompressorChange = (enabled: boolean) => {
    setCompressor(enabled);
    if (statusRef.current !== 'OFF') void startSession({ compressorEnabled: enabled });
  };

  const handleOutputPreferenceChange = (enabled: boolean) => {
    const next: OutputPreference = enabled ? 'media-element' : 'auto';
    setOutputPreference(next);
    if (statusRef.current !== 'OFF') void startSession({ outputPreference: next });
  };

  const handleMinimumLatencyChange = (enabled: boolean) => {
    if (!enabled && !minimumLatency) return;
    if (enabled && !minimumLatency) savedProcessedRef.current = { capture, feedbackGuard, tonalDetector, outputPreference };
    const saved = savedProcessedRef.current;
    const nextCapture = enabled
      ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : saved.capture;
    setMinimumLatency(enabled);
    setCapture(nextCapture);
    setFeedbackGuard(enabled ? false : saved.feedbackGuard);
    feedbackGuardEnabledRef.current = enabled ? false : saved.feedbackGuard;
    setTonalDetector(enabled ? false : saved.tonalDetector);
    tonalDetectorRef.current = enabled ? false : saved.tonalDetector;
    setOutputPreference(enabled ? 'auto' : saved.outputPreference);
    guardRef.current.reset();
    if (statusRef.current !== 'OFF') void startSession({ minimumLatency: enabled,
      capture: nextCapture, outputPreference: enabled ? 'auto' : saved.outputPreference });
    else setTrackSnapshot(makeEmptyTrackSnapshot());
  };

  const muteForDetectorChange = () => {
    engineRef.current?.mute(true);
    if (statusRef.current !== 'OFF') applyStatus('MUTED');
    const track = engineRef.current?.getTrack();
    if (track) setTrackSnapshot(snapshotTrack(track));
    guardRef.current.reset();
    lastTonalScoreRef.current = 0;
  };

  const handleFeedbackGuardChange = (enabled: boolean) => {
    muteForDetectorChange();
    setFeedbackGuard(enabled);
    feedbackGuardEnabledRef.current = enabled;
    guardRef.current.reset();
  };

  const handleTonalDetectorChange = (enabled: boolean) => {
    muteForDetectorChange();
    setTonalDetector(enabled);
    tonalDetectorRef.current = enabled;
    guardRef.current.reset();
  };

  const beginWizardTest = async () => {
    if (statusRef.current !== 'MUTED') return;
    const request = sessionRequestRef.current;
    try {
      const started = await ensureEngine().setLive(levelPercentToGain(TEST_LEVEL_PERCENT), 2.2);
      if (!started || statusRef.current !== 'MUTED') return;
    } catch (playError) {
      if (request !== sessionRequestRef.current) return;
      engineRef.current?.mute(true);
      setError(friendlyAudioError(playError));
      return;
    }
    applyStatus('LIVE');
    setSessionMessage('Low-level setup test is live. Stop immediately if you hear ringing.');
  };

  const stopWizardTest = () => {
    engineRef.current?.mute(true);
    if (statusRef.current !== 'OFF') applyStatus('MUTED');
    setSessionMessage('Setup test stopped. Output is muted.');
  };

  const handleWizardOpenChange = (open: boolean) => {
    if (!open && statusRef.current === 'LIVE') stopWizardTest();
    setWizardOpen(open);
  };

  const completeWizard = () => {
    stopWizardTest();
    try { localStorage.setItem(SETUP_STORAGE_KEY, 'true'); } catch { /* optional */ }
    setWizardOpen(false);
  };

  const browser = useMemo(() => {
    const uaDataPlatform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform;
    return detectBrowser(navigator.userAgent, uaDataPlatform);
  }, []);
  const inputName = devices.inputs.find((device) => device.deviceId === selectedInput)?.label || 'Not selected';
  const actualOutputId = status !== 'OFF' ? contextInfo.activeOutputId : selectedOutput;
  const outputName = outputRoutingSupported && actualOutputId
    ? devices.outputs.find((device) => device.deviceId === actualOutputId)?.label || 'System default'
    : 'Current system audio output';
  const bluetoothOutput = outputRoutingSupported && isLikelyBluetooth(outputName);
  const diagnosticSnapshot: DiagnosticsSnapshot = {
    generatedAt: new Date(),
    browser: { ...browser, secureContext },
    input: {
      device: inputName,
      sampleRate: numberSetting(trackSnapshot.settings, 'sampleRate'),
      channels: numberSetting(trackSnapshot.settings, 'channelCount'),
      latency: numberSetting(trackSnapshot.settings, 'latency'),
    },
    processing,
    trackSettings: trackSnapshot.settings,
    graph: { minimumLatency, highPass: !minimumLatency && highPass,
      speechEq: !minimumLatency && speechEq, compressor: !minimumLatency && compressor,
      feedbackDetector: feedbackGuard, tonalDetector: feedbackGuard && tonalDetector },
    output: {
      device: outputName,
      sinkSelection: outputRoutingSupported,
      contextSampleRate: contextInfo.sampleRate,
      baseLatency: contextInfo.baseLatency,
      outputLatency: contextInfo.outputLatency,
      path: contextInfo.outputPath,
      latencyHint: contextInfo.latencyHint,
      directSinkSelection: routingSupport.direct,
      mediaElementSinkSelection: routingSupport.mediaElement,
    },
    session: { ...metrics, status },
  };

  const copyDiagnostics = async () => {
    const text = formatDiagnostics({ ...diagnosticSnapshot, generatedAt: new Date() });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.select();
        const copiedSuccessfully = document.execCommand('copy');
        textArea.remove();
        if (!copiedSuccessfully) throw new Error('Clipboard unavailable');
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Diagnostics could not be copied automatically. Check clipboard permission and try again.');
    }
  };

  const outputLatencyLabel = contextInfo.outputPath === 'MediaStream / HTMLMediaElement fallback'
    ? 'Media-element delay unknown'
    : typeof contextInfo.outputLatency === 'number'
      ? `${(contextInfo.outputLatency * 1000).toFixed(1)} ms (output only)`
      : 'Output latency unavailable';

  return (
    <main className="app-shell">
      <audio ref={audioElementRef} className="sr-only" aria-hidden="true" />
      <header className="topbar">
        <a className="brand" href="#console" aria-label="VoiceAmp home">
          <span className="brand-mark"><Waves aria-hidden="true" /></span>
          <span>VoiceAmp</span>
          <span className="experiment-tag">EXPERIMENTAL</span>
        </a>
        <div className="header-actions">
          <div className="privacy-line"><ShieldCheck aria-hidden="true" /> Audio stays on this device.</div>
          <Button variant="ghost" size="lg" onClick={() => {
            if (statusRef.current === 'LIVE') stopWizardTest();
            setWizardOpen(true);
          }}><CircleHelp aria-hidden="true" /> Setup</Button>
          <Button className="theme-button" variant="outline" size="icon-lg" onClick={() => setDarkMode((value) => !value)} aria-label={`Switch to ${darkMode ? 'light' : 'dark'} mode`}>
            {darkMode ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </Button>
        </div>
      </header>

      {!secureContext && (
        <div className="global-warning" role="alert"><LockKeyhole aria-hidden="true" /><span><strong>Secure connection required</strong>Microphone access works only on HTTPS or localhost.</span></div>
      )}

      <section id="console" className={`console console-${status.toLowerCase()}`} aria-labelledby="console-title">
        <div className="status-rack">
          <div>
            <p className="eyebrow">CLASSROOM VOICE AMPLIFIER</p>
            <h1 id="console-title">{statusHeadline(status)}</h1>
            <p>Microphone → local browser processing → local speaker</p>
          </div>
          <output className={`status status-${status.toLowerCase()}`} aria-live="polite" aria-atomic="true">
            <span aria-hidden="true" /> {status}
          </output>
        </div>

        <div className="device-grid">
          <label>
            <span><Mic2 aria-hidden="true" /> Microphone</span>
            <NativeSelect className="device-select" aria-label="Microphone" value={selectedInput} onChange={(event) => handleInputChange(event.target.value)} disabled={busy}>
              {devices.inputs.length === 0 && <NativeSelectOption value="">Available after permission</NativeSelectOption>}
              {devices.inputs.map((device, index) => <NativeSelectOption value={device.deviceId} key={device.deviceId}>{deviceLabel(device, 'microphone', index)}</NativeSelectOption>)}
            </NativeSelect>
          </label>
          <div className="signal-flow" aria-hidden="true"><span /><i /><Waves /></div>
          <label>
            <span><Volume2 aria-hidden="true" /> Speaker / output</span>
            {outputRoutingSupported ? (
              <NativeSelect className="device-select" aria-label="Speaker output" value={selectedOutput} onChange={(event) => void handleOutputChange(event.target.value)} disabled={busy}>
                <NativeSelectOption value="">System default</NativeSelectOption>
                {devices.outputs.filter((device) => device.deviceId !== 'default').map((device, index) => <NativeSelectOption value={device.deviceId} key={device.deviceId}>{deviceLabel(device, 'speaker', index)}</NativeSelectOption>)}
              </NativeSelect>
            ) : (
              <div className="system-output"><Volume2 aria-hidden="true" /><span><strong>System audio output</strong>VoiceAmp will use your computer’s currently selected system audio output.</span></div>
            )}
          </label>
        </div>

        {bluetoothOutput && (
          <div className="bluetooth-warning" role="note"><AlertTriangle aria-hidden="true" /><span><strong>Bluetooth speakers can introduce noticeable delay.</strong> A wired, USB, or low-latency speaker is recommended for live voice amplification.</span></div>
        )}

        <div className="meter-bank">
          <LevelMeter label="MIC INPUT" level={levels.input} inactive={status === 'OFF'} />
          <LevelMeter label="OUTPUT" level={levels.output} inactive={status === 'OFF'} />
          <div className="latency-readout" title="Browser APIs do not expose complete microphone-to-speaker latency. See Audio Diagnostics for separate capture, base, and output readings."><span>REPORTED OUTPUT-PATH LATENCY</span><strong>{outputLatencyLabel}</strong></div>
        </div>

        {(minimumLatency || !compressor) && <div className="bluetooth-warning" role="note"><AlertTriangle aria-hidden="true" /><span><strong>{minimumLatency ? 'Minimum Latency mode — compressor bypassed.' : 'Compressor / limiter bypassed.'}</strong>Keep speaker volume very low. The gain ceiling and STOP remain available; they cannot prevent acoustic feedback or guarantee peak limiting.</span></div>}

        {feedbackMessage && <div className="feedback-alert" role="alert"><AlertTriangle aria-hidden="true" /><span><strong>{feedbackMessage}</strong>This is a conservative safety response, not professional feedback elimination.</span></div>}
        {error && <div className="error-alert" role="alert"><AlertTriangle aria-hidden="true" /><span>{error}</span></div>}

        {status === 'OFF' ? (
          <div className="start-area">
            <Button className="start-button" size="lg" onClick={() => void startSession()} disabled={busy || !secureContext}>
              <Mic2 aria-hidden="true" /> {busy ? 'Starting safely…' : 'Start Voice Amplifier'}
            </Button>
            <p>Starts muted. Microphone audio never plays automatically.</p>
            {busy && <Button variant="destructive" size="lg" onClick={() => void stopSession()}>STOP — cancel startup</Button>}
          </div>
        ) : (
          <div className="live-controls">
            <button className={`live-toggle live-toggle-${status.toLowerCase()}`} type="button" onClick={() => void handleLiveToggle()} aria-pressed={status === 'LIVE'}>
              {status === 'LIVE' ? <Mic2 aria-hidden="true" /> : <MicOff aria-hidden="true" />}
              <span><strong>{status === 'LIVE' ? 'LIVE' : 'MUTED'}</strong><small>{status === 'LIVE' ? 'Tap or press Space to mute' : 'Press to go live'}</small></span>
            </button>

            <div className="level-control">
              <div className="level-heading">
                <label id="level-label" htmlFor="output-level-slider">Output level</label>
                <output>{Math.round(levelPercent)}%</output>
              </div>
              <Slider id="output-level-slider" aria-labelledby="level-label" value={[levelPercent]} min={0} max={100} step={1} onValueChange={handleLevelChange} />
              <div className="level-scale"><span>QUIET</span><span>RAISE SLOWLY</span><span>DIGITAL GAIN CEILING (NOT A SAFETY GUARANTEE)</span></div>
            </div>

            <Button className="stop-button" variant="destructive" size="lg" onClick={() => void stopSession()}><Power aria-hidden="true" /> Stop & release microphone</Button>
          </div>
        )}
        <p className="session-message" aria-live="polite">{sessionMessage}</p>
      </section>

      <section className="secondary-panels" aria-label="Technical controls and diagnostics">
        <AdvancedPanel
          open={advancedOpen}
          onOpenChange={setAdvancedOpen}
          capture={capture}
          busy={busy}
          minimumLatency={minimumLatency}
          onMinimumLatencyChange={handleMinimumLatencyChange}
          compressor={!minimumLatency && compressor}
          onCompressorChange={handleCompressorChange}
          mediaElementFallback={outputPreference === 'media-element'}
          onMediaElementFallbackChange={handleOutputPreferenceChange}
          onCaptureChange={handleCaptureChange}
          highPass={!minimumLatency && highPass}
          onHighPassChange={handleHighPassChange}
          speechEq={!minimumLatency && speechEq}
          onSpeechEqChange={handleSpeechEqChange}
          feedbackGuard={feedbackGuard}
          onFeedbackGuardChange={handleFeedbackGuardChange}
          tonalDetector={tonalDetector}
          onTonalDetectorChange={handleTonalDetectorChange}
          processing={processing}
        />
        <DiagnosticsPanel open={diagnosticsOpen} onOpenChange={setDiagnosticsOpen} diagnostics={diagnosticSnapshot} onCopy={() => void copyDiagnostics()} copied={copied} />
      </section>

      <footer>
        <div><ShieldCheck aria-hidden="true" /><span><strong>Audio stays on this device.</strong>VoiceAmp does not record, upload, save, or transmit microphone audio.</span></div>
        <p>Experimental classroom tool · Use conservative volume and careful speaker placement.</p>
      </footer>

      <SetupWizard
        open={wizardOpen}
        onOpenChange={handleWizardOpenChange}
        devices={devices}
        inputId={selectedInput}
        outputId={selectedOutput}
        onInputChange={handleInputChange}
        onOutputChange={(id) => void handleOutputChange(id)}
        outputRoutingSupported={outputRoutingSupported}
        status={status}
        inputLevel={levels.input}
        busy={busy}
        error={error}
        onAcquire={() => void startSession()}
        onBeginTest={() => void beginWizardTest()}
        onStopTest={stopWizardTest}
        onComplete={completeWizard}
      />
    </main>
  );
}
