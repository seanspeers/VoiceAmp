import { ChevronDown, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Switch } from '@/components/ui/switch';
import type { CapturePreferences, ProcessingFeatureReport } from '@/src/core/types';
import { reportedWord, reportWord } from '@/src/core/capabilities';

interface AdvancedPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  minimumLatency: boolean;
  onMinimumLatencyChange: (enabled: boolean) => void;
  compressor: boolean;
  onCompressorChange: (enabled: boolean) => void;
  mediaElementFallback: boolean;
  onMediaElementFallbackChange: (enabled: boolean) => void;
  capture: CapturePreferences;
  onCaptureChange: (key: keyof CapturePreferences, enabled: boolean) => void;
  highPass: boolean;
  onHighPassChange: (enabled: boolean) => void;
  speechEq: boolean;
  onSpeechEqChange: (enabled: boolean) => void;
  feedbackGuard: boolean;
  onFeedbackGuardChange: (enabled: boolean) => void;
  tonalDetector: boolean;
  onTonalDetectorChange: (enabled: boolean) => void;
  processing: ProcessingFeatureReport[];
}

function ToggleRow({
  title,
  description,
  checked,
  onCheckedChange,
  badge,
  disabled = false,
}: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  badge?: string;
  disabled?: boolean;
}) {
  return (
    <label className="toggle-row">
      <span>
        <strong>{title}{badge ? <small>{badge}</small> : null}</strong>
        <em>{description}</em>
      </span>
      <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={title} disabled={disabled} />
    </label>
  );
}

export function AdvancedPanel(props: AdvancedPanelProps) {
  const rawSelected = props.minimumLatency && !Object.values(props.capture).some(Boolean) && !props.feedbackGuard;
  return (
    <Collapsible open={props.open} onOpenChange={props.onOpenChange} className="lower-panel">
      <CollapsibleTrigger render={<Button variant="ghost" className="panel-trigger" />}>
        <span><FlaskConical aria-hidden="true" /> Advanced / Experimental</span>
        <ChevronDown className="chevron" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="panel-content">
        <div className="panel-intro">
          <div>
            <h2>Latency / processing experiment</h2>
            <p>Capture, graph, and output-path changes safely reopen the microphone and return to MUTED. Level and device choices are preserved.</p>
          </div>
          <p className="aec-caution">AEC is not PA feedback suppression and cannot guarantee feedback prevention.</p>
        </div>

        <fieldset disabled={props.busy} className="latency-controls">
          <div className="latency-mode-buttons" role="group" aria-label="Latency comparison mode">
            <Button size="lg" variant={rawSelected ? 'default' : 'outline'} aria-pressed={rawSelected} onClick={() => props.onMinimumLatencyChange(true)}>RAW / MINIMUM LATENCY</Button>
            <Button size="lg" variant={!props.minimumLatency ? 'default' : 'outline'} aria-pressed={!props.minimumLatency} onClick={() => props.onMinimumLatencyChange(false)}>PROCESSED</Button>
          </div>
          <p className="latency-explanation">Minimum mode connects only microphone → gain → direct output, with meters on parallel branches. RAW requests AEC, NS, and AGC OFF and disables the feedback detector. You can then enable capture features one at a time; press RAW again to reset them. PROCESSED restores your previous capture/detector settings. No mode starts audio automatically.</p>
          {props.minimumLatency && <p className="aec-caution">Experimental latency floor: no compressor, look-ahead limiter, high-pass filter, EQ, or media-element output. Start with very low speaker volume.</p>}
          <div className="toggle-grid">
          <ToggleRow title="Minimum Latency mode" description="Direct minimal graph; compressor protection is bypassed." checked={props.minimumLatency} onCheckedChange={props.onMinimumLatencyChange} badge="EXPERIMENTAL" />
          <ToggleRow
            title="Echo cancellation"
            description="Request browser acoustic echo cancellation."
            checked={props.capture.echoCancellation}
            onCheckedChange={(value) => props.onCaptureChange('echoCancellation', value)}
          />
          <ToggleRow
            title="Noise suppression"
            description="Request browser speech noise reduction."
            checked={props.capture.noiseSuppression}
            onCheckedChange={(value) => props.onCaptureChange('noiseSuppression', value)}
          />
          <ToggleRow
            title="Automatic gain control"
            description="Request browser microphone level control."
            checked={props.capture.autoGainControl}
            onCheckedChange={(value) => props.onCaptureChange('autoGainControl', value)}
          />
          <ToggleRow
            title="High-pass filter"
            description="Gently reduce rumble below about 90 Hz."
            checked={props.highPass}
            onCheckedChange={props.onHighPassChange}
            disabled={props.minimumLatency}
          />
          <ToggleRow
            title="Speech EQ"
            description="Apply a subtle 2.2 kHz presence lift."
            checked={props.speechEq}
            onCheckedChange={props.onSpeechEqChange}
            disabled={props.minimumLatency}
          />
          <ToggleRow title="Compressor / limiter" description="Completely bypassable. DynamicsCompressorNode uses look-ahead and adds delay." checked={props.compressor} onCheckedChange={props.onCompressorChange} disabled={props.minimumLatency} />
          <ToggleRow
            title="Feedback detector"
            description="Main-thread level observer; can reduce or mute output. Not a sample-accurate peak limiter."
            checked={props.feedbackGuard}
            onCheckedChange={props.onFeedbackGuardChange}
          />
          <ToggleRow title="Media-element fallback" description="Comparison run F: force the older output path. Otherwise direct Web Audio is preferred." checked={props.mediaElementFallback} onCheckedChange={props.onMediaElementFallbackChange} disabled={props.minimumLatency} badge="EXPERIMENTAL" />
          <ToggleRow
            title="Narrow-band detector"
            badge="EXPERIMENTAL"
            description="Look for sustained tonal energy associated with feedback."
            checked={props.tonalDetector}
            onCheckedChange={props.onTonalDetectorChange}
          />
          </div>
        </fieldset>

        <div className="reported-settings">
          <div className="settings-title">
            <h3>Browser-reported microphone processing</h3>
            <span>Updated after every microphone acquisition</span>
          </div>
          <div className="capability-table" role="table" aria-label="Reported microphone processing">
            <div className="capability-head" role="row">
              <span role="columnheader">Feature</span><span role="columnheader">Supported</span><span role="columnheader">Requested</span><span role="columnheader">Reported</span>
            </div>
            {props.processing.map((feature) => (
              <div className="capability-row" role="row" key={feature.key}>
                <strong role="cell">{feature.label}</strong>
                <span role="cell" data-state={feature.supported === true ? 'positive' : 'neutral'}>{reportWord(feature.supported)}</span>
                <span role="cell" data-state={feature.requested ? 'positive' : 'neutral'}>{feature.requested ? 'On' : 'Off'}</span>
                <span role="cell" data-state={feature.reported === true ? 'positive' : feature.reported === false ? 'negative' : 'neutral'}>{reportedWord(feature.reported)}</span>
              </div>
            ))}
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
