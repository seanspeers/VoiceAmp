import { clampGain } from './gain';
import { snapshotTrack } from './capabilities';
import type { CapturePreferences, TrackSnapshot } from './types';
import { selectOutputPath, type OutputPath, type OutputPreference } from './output-routing';

export interface EngineStartOptions {
  inputDeviceId: string;
  outputDeviceId: string;
  capture: CapturePreferences;
  highPassEnabled: boolean;
  speechEqEnabled: boolean;
  compressorEnabled: boolean;
  minimumLatency: boolean;
  outputPreference: OutputPreference;
}

export interface ContextInfo {
  sampleRate: number | 'unknown';
  baseLatency: number | 'unknown';
  outputLatency: number | 'unknown';
  latencyHint: 'interactive';
  outputPath: OutputPath | 'Inactive';
  activeOutputId: string;
  directSinkSelection: boolean;
  mediaElementSinkSelection: boolean;
}

export function emptyContextInfo(): ContextInfo {
  return { sampleRate: 'unknown', baseLatency: 'unknown', outputLatency: 'unknown',
    latencyHint: 'interactive', outputPath: 'Inactive', activeOutputId: '',
    directSinkSelection: false, mediaElementSinkSelection: false };
}

type SinkContext = AudioContext & { setSinkId?: (id: string) => Promise<void> };

export class VoiceAmpEngine {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private highPass: BiquadFilterNode | null = null;
  private speechEq: BiquadFilterNode | null = null;
  private outputGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private inputTimeData: Float32Array<ArrayBuffer> | null = null;
  private outputTimeData: Float32Array<ArrayBuffer> | null = null;
  private frequencyData: Float32Array<ArrayBuffer> | null = null;
  private desiredGain = 0;
  private outputPath: OutputPath = 'Direct Web Audio';
  private activeOutputId = '';
  private generation = 0;
  private playbackGeneration = 0;
  private closing: Promise<void> = Promise.resolve();

  constructor(private readonly audioElement: HTMLAudioElement) {
    audioElement.autoplay = false;
    audioElement.controls = false;
    audioElement.muted = false;
  }

  get active(): boolean {
    return this.context !== null && this.stream !== null;
  }

  async start(options: EngineStartOptions): Promise<TrackSnapshot> {
    const closing = this.stop();
    const generation = this.generation;
    await closing;
    this.assertCurrent(generation);
    const supportsLatency = (navigator.mediaDevices.getSupportedConstraints() as
      MediaTrackSupportedConstraints & { latency?: boolean }).latency;
    const constraints: MediaStreamConstraints = {
      video: false,
      audio: {
        echoCancellation: options.capture.echoCancellation,
        noiseSuppression: options.capture.noiseSuppression,
        autoGainControl: options.capture.autoGainControl,
        ...(supportsLatency ? { latency: { ideal: 0 } } : {}),
        ...(options.inputDeviceId
          ? { deviceId: { exact: options.inputDeviceId } }
          : {}),
      },
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        this.assertCurrent(generation);
      }
      this.stream = stream;
      const AudioContextConstructor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextConstructor) throw new Error('Web Audio is not supported in this browser.');

      this.context = new AudioContextConstructor({ latencyHint: 'interactive' });
      await this.context.resume();
      this.assertCurrent(generation);
      this.outputPath = selectOutputPath(options.minimumLatency, options.outputPreference,
        options.outputDeviceId, {
          direct: typeof (this.context as SinkContext).setSinkId === 'function',
          mediaElement: typeof this.audioElement.setSinkId === 'function',
        });
      await this.routeOutput(options.outputDeviceId);
      this.assertCurrent(generation);
      this.buildGraph(options);
      if (this.outputPath === 'MediaStream / HTMLMediaElement fallback') {
        this.audioElement.srcObject = this.destination!.stream;
        await this.audioElement.play();
        this.assertCurrent(generation);
      }
      this.mute(true);

      const track = this.stream.getAudioTracks()[0];
      if (!track) throw new Error('The selected microphone did not provide an audio track.');
      return snapshotTrack(track);
    } catch (error) {
      if (generation === this.generation) await this.stop();
      throw error;
    }
  }

  private assertCurrent(generation: number): void {
    if (generation !== this.generation) throw new DOMException('Audio operation cancelled.', 'AbortError');
  }

  private buildGraph(options: EngineStartOptions): void {
    const context = this.context!;
    this.source = context.createMediaStreamSource(this.stream!);
    this.inputAnalyser = context.createAnalyser();
    this.outputGain = context.createGain();
    this.outputAnalyser = context.createAnalyser();
    this.destination = this.outputPath === 'MediaStream / HTMLMediaElement fallback'
      ? context.createMediaStreamDestination() : null;

    this.inputAnalyser.fftSize = 1024;
    this.inputAnalyser.smoothingTimeConstant = 0.55;
    this.outputAnalyser.fftSize = 1024;
    this.outputAnalyser.smoothingTimeConstant = 0.45;
    this.inputTimeData = new Float32Array(this.inputAnalyser.fftSize);
    this.outputTimeData = new Float32Array(this.outputAnalyser.fftSize);
    this.frequencyData = new Float32Array(this.outputAnalyser.frequencyBinCount);

    // Only enabled stages are instantiated. Bypass means no node in the live path.
    let tail: AudioNode = this.source;
    if (!options.minimumLatency && options.highPassEnabled) {
      this.highPass = context.createBiquadFilter();
      this.highPass.type = 'highpass';
      this.highPass.frequency.value = 90;
      this.highPass.Q.value = 0.707;
      tail = tail.connect(this.highPass);
    }
    if (!options.minimumLatency && options.speechEqEnabled) {
      this.speechEq = context.createBiquadFilter();
      this.speechEq.type = 'peaking';
      this.speechEq.frequency.value = 2200;
      this.speechEq.Q.value = 0.8;
      this.speechEq.gain.value = 1.25;
      tail = tail.connect(this.speechEq);
    }
    this.outputGain.gain.value = 0;
    tail = tail.connect(this.outputGain);
    if (!options.minimumLatency && options.compressorEnabled) {
      this.compressor = context.createDynamicsCompressor();
      this.compressor.threshold.value = -20;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 16;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.18;
      tail = tail.connect(this.compressor);
    }
    tail.connect(this.destination ?? context.destination);
    // Unconnected-output analysers are observers, never serial processing stages.
    this.source.connect(this.inputAnalyser);
    tail.connect(this.outputAnalyser);
  }

  async routeOutput(deviceId: string): Promise<void> {
    const generation = this.generation;
    const id = deviceId === 'default' ? '' : deviceId;
    if (this.outputPath === 'Direct Web Audio') {
      const context = this.context as SinkContext | null;
      if (typeof context?.setSinkId === 'function') {
        await context.setSinkId(id);
        this.assertCurrent(generation);
        this.activeOutputId = id;
      } else this.activeOutputId = '';
    } else if (typeof this.audioElement.setSinkId === 'function') {
      await this.audioElement.setSinkId(id);
      this.assertCurrent(generation);
      this.activeOutputId = id;
    } else this.activeOutputId = '';
  }

  async setLive(gain: number, rampSeconds = 0.8): Promise<boolean> {
    if (!this.context || !this.outputGain) return false;
    const context = this.context;
    const playback = ++this.playbackGeneration;
    await context.resume();
    if (context !== this.context || playback !== this.playbackGeneration) return false;
    if (this.outputPath === 'MediaStream / HTMLMediaElement fallback') await this.audioElement.play();
    if (context !== this.context || playback !== this.playbackGeneration || !this.outputGain) return false;
    this.desiredGain = clampGain(gain);
    const now = this.context.currentTime;
    this.outputGain.gain.cancelScheduledValues(now);
    this.outputGain.gain.setValueAtTime(this.outputGain.gain.value, now);
    this.outputGain.gain.linearRampToValueAtTime(
      this.desiredGain,
      now + Math.max(0.05, rampSeconds),
    );
    return true;
  }

  mute(immediate = false): void {
    this.playbackGeneration += 1;
    if (!this.context || !this.outputGain) return;
    this.desiredGain = 0;
    const now = this.context.currentTime;
    this.outputGain.gain.cancelScheduledValues(now);
    this.outputGain.gain.setValueAtTime(this.outputGain.gain.value, now);
    if (immediate) this.outputGain.gain.setValueAtTime(0, now);
    else this.outputGain.gain.linearRampToValueAtTime(0, now + 0.035);
  }

  setOutputLevel(gain: number, isLive: boolean): void {
    const next = clampGain(gain);
    if (!isLive || !this.context || !this.outputGain) return;
    this.desiredGain = next;
    const now = this.context.currentTime;
    this.outputGain.gain.cancelScheduledValues(now);
    this.outputGain.gain.setTargetAtTime(next, now, 0.06);
  }

  reduceOutput(factor = 0.35): number {
    if (!this.context || !this.outputGain) return 0;
    const reduced = clampGain(this.outputGain.gain.value * factor);
    this.desiredGain = reduced;
    const now = this.context.currentTime;
    this.outputGain.gain.cancelScheduledValues(now);
    this.outputGain.gain.setTargetAtTime(reduced, now, 0.025);
    return reduced;
  }

  readLevels(includeTonal = false): {
    input: number;
    output: number;
    tonalScore: number;
  } {
    const input = this.readPeak(this.inputAnalyser, this.inputTimeData);
    const output = this.readPeak(this.outputAnalyser, this.outputTimeData);
    return {
      input,
      output,
      tonalScore: includeTonal ? this.readTonalScore() : 0,
    };
  }

  private readPeak(
    analyser: AnalyserNode | null,
    buffer: Float32Array<ArrayBuffer> | null,
  ): number {
    if (!analyser || !buffer) return 0;
    analyser.getFloatTimeDomainData(buffer);
    let peak = 0;
    for (let index = 0; index < buffer.length; index += 1) {
      peak = Math.max(peak, Math.abs(buffer[index]));
    }
    return peak;
  }

  private readTonalScore(): number {
    if (!this.outputAnalyser || !this.frequencyData || !this.context) return 0;
    this.outputAnalyser.getFloatFrequencyData(this.frequencyData);
    const binHz = this.context.sampleRate / this.outputAnalyser.fftSize;
    const first = Math.max(1, Math.floor(600 / binHz));
    const last = Math.min(this.frequencyData.length - 1, Math.ceil(5000 / binHz));
    let maximum = -Infinity;
    let sum = 0;
    let count = 0;
    for (let index = first; index <= last; index += 1) {
      const value = this.frequencyData[index];
      if (!Number.isFinite(value)) continue;
      maximum = Math.max(maximum, value);
      sum += value;
      count += 1;
    }
    if (!count || !Number.isFinite(maximum)) return 0;
    const prominence = maximum - sum / count;
    return Math.min(1, Math.max(0, (prominence - 12) / 20));
  }

  getTrack(): MediaStreamTrack | null {
    return this.stream?.getAudioTracks()[0] ?? null;
  }

  getContextInfo(): ContextInfo {
    if (!this.context) {
      return emptyContextInfo();
    }
    const context = this.context as AudioContext & { outputLatency?: number };
    return {
      sampleRate: context.sampleRate,
      baseLatency:
        typeof context.baseLatency === 'number' ? context.baseLatency : 'unknown',
      outputLatency:
        typeof context.outputLatency === 'number' ? context.outputLatency : 'unknown',
      latencyHint: 'interactive',
      outputPath: this.outputPath,
      activeOutputId: this.activeOutputId,
      directSinkSelection: typeof (context as SinkContext).setSinkId === 'function',
      mediaElementSinkSelection: typeof this.audioElement.setSinkId === 'function',
    };
  }

  getCurrentGain(): number {
    return this.outputGain?.gain.value ?? 0;
  }

  stop(): Promise<void> {
    this.generation += 1;
    this.playbackGeneration += 1;
    if (this.outputGain && this.context) {
      const now = this.context.currentTime;
      this.outputGain.gain.cancelScheduledValues(now);
      this.outputGain.gain.setValueAtTime(0, now);
    }
    this.audioElement.pause();
    this.audioElement.srcObject = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    for (const node of [this.source, this.highPass, this.speechEq, this.outputGain,
      this.compressor, this.inputAnalyser, this.outputAnalyser, this.destination]) node?.disconnect();
    const context = this.context;
    // Keep the close barrier even if STOP is pressed again while close is pending.
    this.closing = Promise.all([this.closing, context?.close()]).then(() => undefined);

    this.stream = null;
    this.context = null;
    this.source = null;
    this.highPass = null;
    this.speechEq = null;
    this.outputGain = null;
    this.compressor = null;
    this.inputAnalyser = null;
    this.outputAnalyser = null;
    this.destination = null;
    this.inputTimeData = null;
    this.outputTimeData = null;
    this.frequencyData = null;
    this.desiredGain = 0;
    this.activeOutputId = '';
    return this.closing;
  }
}
