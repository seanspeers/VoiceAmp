import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VoiceAmpEngine, type EngineStartOptions } from './audio-engine';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

class Param {
  value = 0;
  cancelScheduledValues = vi.fn();
  setValueAtTime = vi.fn((value: number) => { this.value = value; });
  linearRampToValueAtTime = vi.fn();
  setTargetAtTime = vi.fn();
}

class Node {
  connections: Node[] = [];
  gain = new Param();
  frequency = new Param();
  Q = new Param();
  threshold = new Param();
  knee = new Param();
  ratio = new Param();
  attack = new Param();
  release = new Param();
  fftSize = 1024;
  frequencyBinCount = 512;
  smoothingTimeConstant = 0;
  stream = {};
  constructor(readonly kind: string) {}
  connect(node: Node) { this.connections.push(node); return node; }
  disconnect = vi.fn(() => { this.connections = []; });
  getFloatTimeDomainData = vi.fn((data: Float32Array) => data.fill(0));
  getFloatFrequencyData = vi.fn((data: Float32Array) => data.fill(-100));
}

const contexts: Context[] = [];
let directRouting = true;
let routingError: Error | null = null;
class Context {
  destination = new Node('hardware');
  nodes: Node[] = [];
  sampleRate = 48000;
  baseLatency = 0.002;
  outputLatency = 0.01;
  currentTime = 1;
  resume = vi.fn(async (): Promise<void> => undefined);
  close = vi.fn(async (): Promise<void> => undefined);
  setSinkId = directRouting ? vi.fn(async (_id: string) => { if (routingError) throw routingError; }) : undefined;
  constructor(readonly options: AudioContextOptions) { contexts.push(this); }
  node(kind: string) { const node = new Node(kind); this.nodes.push(node); return node; }
  createMediaStreamSource = vi.fn(() => this.node('source'));
  createAnalyser = vi.fn(() => this.node('analyser'));
  createGain = vi.fn(() => this.node('gain'));
  createBiquadFilter = vi.fn(() => this.node('filter'));
  createDynamicsCompressor = vi.fn(() => this.node('compressor'));
  createMediaStreamDestination = vi.fn(() => this.node('media-destination'));
}

function microphone(settings = { echoCancellation: true }) {
  const track = { stop: vi.fn(), getSettings: vi.fn(() => settings), getCapabilities: vi.fn(() => ({})) };
  return { getAudioTracks: () => [track], getTracks: () => [track], clone: vi.fn(() => { throw new Error('Do not clone microphone audio'); }), track };
}

const options: EngineStartOptions = {
  capture: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  inputDeviceId: 'mic', outputDeviceId: 'usb', highPassEnabled: true, speechEqEnabled: false,
  compressorEnabled: true, minimumLatency: false, outputPreference: 'auto',
};
let capture = vi.fn();
let engines: VoiceAmpEngine[] = [];
function fixture(mediaRouting = true) {
  const audio = { autoplay: false, controls: false, muted: false, srcObject: null,
    pause: vi.fn(), play: vi.fn(async () => undefined),
    setSinkId: mediaRouting ? vi.fn(async (_id: string) => undefined) : undefined };
  const engine = new VoiceAmpEngine(audio as unknown as HTMLAudioElement);
  engines.push(engine);
  return { audio, engine };
}

beforeEach(() => {
  contexts.length = 0;
  engines = [];
  directRouting = true;
  routingError = null;
  capture = vi.fn(async () => microphone());
  vi.stubGlobal('window', { AudioContext: Context });
  vi.stubGlobal('navigator', { mediaDevices: {
    getUserMedia: capture,
    getSupportedConstraints: () => ({ echoCancellation: true, latency: true }),
  } });
});
afterEach(async () => {
  await Promise.all(engines.map((engine) => engine.stop()));
  vi.unstubAllGlobals();
});

describe('audio topology and routing', () => {
  it('defaults to direct output without playing or routing a media element', async () => {
    const { engine, audio } = fixture();
    await engine.start(options);
    const context = contexts[0];
    expect(context.options).toEqual({ latencyHint: 'interactive' });
    expect(context.setSinkId).toHaveBeenCalledWith('usb');
    expect(context.createMediaStreamDestination).not.toHaveBeenCalled();
    expect(audio.play).not.toHaveBeenCalled();
    expect(audio.setSinkId).not.toHaveBeenCalled();
    expect(engine.getCurrentGain()).toBe(0);
    expect(engine.getContextInfo()).toMatchObject({ outputPath: 'Direct Web Audio', activeOutputId: 'usb' });
    const requested = capture.mock.calls[0][0].audio;
    expect(requested.latency).toEqual({ ideal: 0 });
    expect(requested.sampleRate).toBeUndefined();
    expect(requested.channelCount).toBeUndefined();
    await engine.setLive(0.12);
    expect(audio.play).not.toHaveBeenCalled();
  });

  it('builds exactly source → gain → hardware in minimum mode, with parallel meters', async () => {
    const { engine, audio } = fixture();
    await engine.start({ ...options, minimumLatency: true, speechEqEnabled: true, outputPreference: 'media-element' });
    const context = contexts[0];
    expect(context.nodes.map((node) => node.kind).sort()).toEqual(['analyser', 'analyser', 'gain', 'source']);
    const source = context.nodes.find((node) => node.kind === 'source')!;
    const gain = context.nodes.find((node) => node.kind === 'gain')!;
    expect(source.connections.map((node) => node.kind)).toEqual(['gain', 'analyser']);
    expect(gain.connections.map((node) => node.kind)).toEqual(['hardware', 'analyser']);
    expect(context.nodes.filter((node) => node.kind === 'analyser').every((node) => node.connections.length === 0)).toBe(true);
    expect(context.createDynamicsCompressor).not.toHaveBeenCalled();
    expect(context.createBiquadFilter).not.toHaveBeenCalled();
    expect(audio.play).not.toHaveBeenCalled();
    engine.readLevels(false);
    expect(context.nodes.filter((node) => node.kind === 'analyser').every((node) => node.getFloatFrequencyData.mock.calls.length === 0)).toBe(true);
  });

  it.each([
    { highPassEnabled: false, speechEqEnabled: false, compressorEnabled: false, filters: 0, compressors: 0 },
    { highPassEnabled: true, speechEqEnabled: false, compressorEnabled: false, filters: 1, compressors: 0 },
    { highPassEnabled: false, speechEqEnabled: true, compressorEnabled: false, filters: 1, compressors: 0 },
    { highPassEnabled: false, speechEqEnabled: false, compressorEnabled: true, filters: 0, compressors: 1 },
  ])('independently instantiates only enabled DSP: %j', async (configuration) => {
    const { engine } = fixture();
    await engine.start({ ...options, ...configuration });
    expect(contexts[0].createBiquadFilter).toHaveBeenCalledTimes(configuration.filters);
    expect(contexts[0].createDynamicsCompressor).toHaveBeenCalledTimes(configuration.compressors);
  });

  it('uses the labelled fallback when an explicit device needs media-element routing', async () => {
    directRouting = false;
    const { engine, audio } = fixture();
    await engine.start(options);
    expect(contexts[0].createMediaStreamDestination).toHaveBeenCalledOnce();
    expect(audio.setSinkId).toHaveBeenCalledWith('usb');
    expect(audio.play).toHaveBeenCalledOnce();
    expect(engine.getContextInfo().outputPath).toBe('MediaStream / HTMLMediaElement fallback');
    expect(contexts[0].nodes.every((node) => !node.connections.includes(contexts[0].destination))).toBe(true);
  });

  it('supports forcing the old path for comparison even with direct routing available', async () => {
    const { engine } = fixture();
    await engine.start({ ...options, outputPreference: 'media-element' });
    expect(contexts[0].createMediaStreamDestination).toHaveBeenCalledOnce();
    expect(contexts[0].setSinkId).not.toHaveBeenCalled();
  });

  it('uses direct system output in minimum mode when direct sink selection is unavailable', async () => {
    directRouting = false;
    const { engine, audio } = fixture();
    await engine.start({ ...options, minimumLatency: true });
    expect(engine.getContextInfo()).toMatchObject({ outputPath: 'Direct Web Audio', activeOutputId: '' });
    expect(audio.play).not.toHaveBeenCalled();
  });
});

describe('audio lifecycle safety', () => {
  it('fails closed on a denied direct sink instead of silently taking the slower route', async () => {
    routingError = new Error('Speaker permission denied');
    const stream = microphone();
    capture.mockResolvedValueOnce(stream);
    const { engine, audio } = fixture();
    await expect(engine.start(options)).rejects.toThrow('Speaker permission denied');
    expect(stream.track.stop).toHaveBeenCalledOnce();
    expect(contexts[0].close).toHaveBeenCalledOnce();
    expect(contexts[0].createMediaStreamDestination).not.toHaveBeenCalled();
    expect(audio.play).not.toHaveBeenCalled();
    expect(engine.active).toBe(false);
  });

  it('ignores a stale capture result without interrupting the newer session', async () => {
    const pending = deferred<ReturnType<typeof microphone>>();
    capture.mockReturnValueOnce(pending.promise);
    const { engine } = fixture();
    const first = engine.start(options);
    const cancelled = expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(capture).toHaveBeenCalledOnce());
    const newerStream = microphone({ echoCancellation: false });
    capture.mockResolvedValueOnce(newerStream);
    const settings = await engine.start({ ...options, capture: { ...options.capture, echoCancellation: false } });
    expect(settings.settings.echoCancellation).toBe(false);
    const staleStream = microphone();
    pending.resolve(staleStream);
    await cancelled;
    expect(staleStream.track.stop).toHaveBeenCalledOnce();
    expect(newerStream.track.stop).not.toHaveBeenCalled();
    expect(engine.active).toBe(true);
    expect(contexts).toHaveLength(1);
  });

  it('releases a late permission result after STOP without creating a context', async () => {
    const pending = deferred<ReturnType<typeof microphone>>();
    capture.mockReturnValueOnce(pending.promise);
    const { engine } = fixture();
    const starting = engine.start(options);
    const cancelled = expect(starting).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(capture).toHaveBeenCalledOnce());
    await engine.stop();
    const stream = microphone();
    pending.resolve(stream);
    await cancelled;
    expect(stream.track.stop).toHaveBeenCalledOnce();
    expect(contexts).toHaveLength(0);
  });

  it('waits for the old context to close before creating the next one', async () => {
    const { engine } = fixture();
    await engine.start(options);
    const closing = deferred<void>();
    contexts[0].close.mockReturnValueOnce(closing.promise);
    const restart = engine.start({ ...options, capture: { ...options.capture, echoCancellation: false } });
    await Promise.resolve();
    expect(contexts).toHaveLength(1);
    expect(engine.active).toBe(false);
    closing.resolve();
    await restart;
    expect(contexts).toHaveLength(2);
    expect(contexts[0].close).toHaveBeenCalledOnce();
    expect(engine.getCurrentGain()).toBe(0);
    expect(capture.mock.calls[1][0].audio.echoCancellation).toBe(false);
  });

  it('cannot ramp back up after STOP interrupts a pending resume', async () => {
    const { engine } = fixture();
    await engine.start(options);
    const gain = contexts[0].nodes.find((node) => node.kind === 'gain')!;
    const resuming = deferred<void>();
    contexts[0].resume.mockReturnValueOnce(resuming.promise);
    const live = engine.setLive(0.12);
    await engine.stop();
    resuming.resolve();
    expect(await live).toBe(false);
    expect(gain.gain.linearRampToValueAtTime).not.toHaveBeenCalled();
    expect(gain.gain.value).toBe(0);
  });
});
