import { Check, ChevronDown, Clipboard, Gauge } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import type { DiagnosticsSnapshot } from '@/src/core/types';
import { reportedWord, reportWord } from '@/src/core/capabilities';

interface DiagnosticsPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  diagnostics: DiagnosticsSnapshot;
  onCopy: () => void;
  copied: boolean;
}

function Value({ children }: { children: React.ReactNode }) {
  return <dd>{children}</dd>;
}

function seconds(value: number | 'unknown') {
  return value === 'unknown' ? 'Unknown' : `${(value * 1000).toFixed(1)} ms`;
}

export function DiagnosticsPanel({ open, onOpenChange, diagnostics, onCopy, copied }: DiagnosticsPanelProps) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="lower-panel diagnostics-panel">
      <CollapsibleTrigger render={<Button variant="ghost" className="panel-trigger" />}>
        <span><Gauge aria-hidden="true" /> Audio Diagnostics</span>
        <ChevronDown className="chevron" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="panel-content">
        <div className="diagnostics-heading">
          <div>
            <h2>Audio Diagnostics</h2>
            <p>Capture, Web Audio, and output readings are separate—not total microphone-to-speaker latency. Internal capture/DSP buffering and media-element delay may be unreported. Acoustic end-to-end latency has not been measured.</p>
          </div>
          <Button variant="outline" size="lg" onClick={onCopy}>
            {copied ? <Check aria-hidden="true" /> : <Clipboard aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy Diagnostics'}
          </Button>
        </div>
        <div className="diagnostics-grid">
          <section>
            <h3>Browser</h3>
            <dl>
              <dt>Name / version</dt><Value>{diagnostics.browser.name} {diagnostics.browser.version}</Value>
              <dt>Platform</dt><Value>{diagnostics.browser.platform}</Value>
              <dt>Secure context</dt><Value>{diagnostics.browser.secureContext ? 'Yes' : 'No'}</Value>
            </dl>
          </section>
          <section>
            <h3>Capture</h3>
            <dl>
              <dt>Device</dt><Value>{diagnostics.input.device}</Value>
              <dt>Sample rate</dt><Value>{diagnostics.input.sampleRate === 'unknown' ? 'Unknown' : `${diagnostics.input.sampleRate} Hz`}</Value>
              <dt>Channels</dt><Value>{diagnostics.input.channels}</Value>
              <dt>Track latency setting</dt><Value>{seconds(diagnostics.input.latency)}</Value>
            </dl>
          </section>
          <section>
            <h3>Processing</h3>
            <dl>
              {diagnostics.processing.map((feature) => (
                <div className="diagnostic-feature" key={feature.key}>
                  <dt>{feature.label}</dt>
                  <Value>Supported {reportWord(feature.supported)} · Requested {feature.requested ? 'On' : 'Off'} · Reported {reportedWord(feature.reported)}</Value>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h3>Web Audio</h3>
            <dl>
              <dt>Latency hint requested</dt><Value>{diagnostics.output.latencyHint}</Value>
              <dt>Context sample rate</dt><Value>{diagnostics.output.contextSampleRate === 'unknown' ? 'Unknown' : `${diagnostics.output.contextSampleRate} Hz`}</Value>
              <dt>baseLatency</dt><Value>{seconds(diagnostics.output.baseLatency)}</Value>
              <dt>Minimum graph</dt><Value>{diagnostics.graph.minimumLatency ? 'On' : 'Off'}</Value>
              <dt>High-pass / EQ</dt><Value>{diagnostics.graph.highPass ? 'On' : 'Bypassed'} / {diagnostics.graph.speechEq ? 'On' : 'Bypassed'}</Value>
              <dt>Compressor / limiter</dt><Value>{diagnostics.graph.compressor ? 'In path (look-ahead)' : 'Bypassed completely'}</Value>
              <dt>Feedback / tonal detector</dt><Value>{diagnostics.graph.feedbackDetector ? 'On' : 'Off'} / {diagnostics.graph.tonalDetector ? 'On' : 'Off'}</Value>
            </dl>
          </section>
          <section>
            <h3>Output</h3>
            <dl>
              <dt>Output path</dt><Value>{diagnostics.output.path}</Value>
              <dt>Device</dt><Value>{diagnostics.output.device}</Value>
              <dt>Output selection</dt><Value>{diagnostics.output.sinkSelection ? 'Supported' : 'Not supported'}</Value>
              <dt>AudioContext.setSinkId</dt><Value>{diagnostics.output.directSinkSelection ? 'Supported' : 'Not supported'}</Value>
              <dt>Media element setSinkId</dt><Value>{diagnostics.output.mediaElementSinkSelection ? 'Supported' : 'Not supported'}</Value>
              <dt>Context outputLatency</dt><Value>{seconds(diagnostics.output.outputLatency)}{diagnostics.output.path === 'MediaStream / HTMLMediaElement fallback' ? ' (not the media-element speaker path)' : ''}</Value>
              <dt>Media-element buffering</dt><Value>{diagnostics.output.path === 'MediaStream / HTMLMediaElement fallback' ? 'Unknown; not exposed by these readings' : 'Not in path'}</Value>
            </dl>
          </section>
          <section>
            <h3>Session</h3>
            <dl>
              <dt>Status</dt><Value>{diagnostics.session.status}</Value>
              <dt>Current gain</dt><Value>{diagnostics.session.currentGain.toFixed(3)}</Value>
              <dt>Peak input</dt><Value>{diagnostics.session.peakInput.toFixed(3)}</Value>
              <dt>Peak output</dt><Value>{diagnostics.session.peakOutput.toFixed(3)}</Value>
              <dt>Feedback guard events</dt><Value>{diagnostics.session.feedbackEvents}</Value>
            </dl>
          </section>
        </div>
        <details className="track-settings">
          <summary>MediaStreamTrack.getSettings() — last acquisition / change</summary>
          <pre>{JSON.stringify(diagnostics.trackSettings, null, 2)}</pre>
        </details>
      </CollapsibleContent>
    </Collapsible>
  );
}
