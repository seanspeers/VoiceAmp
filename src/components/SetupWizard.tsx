import * as React from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, Check, Mic2, Play, Square, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { DeviceGroups, SessionStatus } from '@/src/core/types';
import { deviceLabel } from '@/src/core/devices';
import { LevelMeter } from './LevelMeter';

interface SetupWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  devices: DeviceGroups;
  inputId: string;
  outputId: string;
  onInputChange: (deviceId: string) => void;
  onOutputChange: (deviceId: string) => void;
  outputRoutingSupported: boolean;
  status: SessionStatus;
  inputLevel: number;
  busy: boolean;
  error: string;
  onAcquire: () => void;
  onBeginTest: () => void;
  onStopTest: () => void;
  onComplete: () => void;
}

export function SetupWizard(props: SetupWizardProps) {
  const [step, setStep] = React.useState(1);

  React.useEffect(() => {
    if (props.open) setStep(1);
  }, [props.open]);

  const next = () => setStep((current) => Math.min(4, current + 1));
  const back = () => setStep((current) => Math.max(1, current - 1));

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="wizard-dialog" showCloseButton>
        <DialogHeader>
          <div className="wizard-progress" aria-label={`Setup step ${step} of 4`}>
            {[1, 2, 3, 4].map((number) => <span key={number} data-active={number <= step} />)}
          </div>
          <p className="wizard-kicker">SETUP · STEP {step} OF 4</p>
          <DialogTitle className="wizard-title">
            {step === 1 && 'Select microphone'}
            {step === 2 && 'Select speaker'}
            {step === 3 && 'Speaker placement'}
            {step === 4 && 'Sound check'}
          </DialogTitle>
          <DialogDescription className="wizard-description">
            {step === 1 && 'Headset microphones generally work best because they keep the microphone close to your mouth.'}
            {step === 2 && 'For best results, use a powered speaker placed in front of the presenter and aimed toward the audience.'}
            {step === 3 && 'The speaker should normally be in front of the presenter rather than behind them.'}
            {step === 4 && 'Speak normally and check that the microphone meter moves. VoiceAmp remains muted until you begin the test.'}
          </DialogDescription>
        </DialogHeader>

        <div className="wizard-body">
          {step === 1 && (
            <div className="wizard-device-step">
              <div className="wizard-icon"><Mic2 aria-hidden="true" /></div>
              {props.status === 'OFF' ? (
                <Button className="wizard-primary" size="lg" onClick={props.onAcquire} disabled={props.busy}>
                  <Mic2 aria-hidden="true" /> {props.busy ? 'Requesting access…' : 'Allow microphone access'}
                </Button>
              ) : (
                <label>
                  <span>Microphone</span>
                  <NativeSelect className="device-select" value={props.inputId} onChange={(event) => props.onInputChange(event.target.value)}>
                    {props.devices.inputs.map((device, index) => <NativeSelectOption value={device.deviceId} key={device.deviceId}>{deviceLabel(device, 'microphone', index)}</NativeSelectOption>)}
                  </NativeSelect>
                </label>
              )}
              {props.error ? <p className="wizard-error" role="alert">{props.error}</p> : null}
              <p className="wizard-hint">Permission reveals the names of microphones connected to this computer.</p>
            </div>
          )}

          {step === 2 && (
            <div className="wizard-device-step">
              <div className="wizard-icon"><Volume2 aria-hidden="true" /></div>
              {props.outputRoutingSupported ? (
                <label>
                  <span>Speaker / output</span>
                  <NativeSelect className="device-select" value={props.outputId} onChange={(event) => props.onOutputChange(event.target.value)}>
                    <NativeSelectOption value="">System default</NativeSelectOption>
                    {props.devices.outputs.filter((device) => device.deviceId !== 'default').map((device, index) => <NativeSelectOption value={device.deviceId} key={device.deviceId}>{deviceLabel(device, 'speaker', index)}</NativeSelectOption>)}
                  </NativeSelect>
                </label>
              ) : (
                <div className="system-output-note"><Volume2 aria-hidden="true" /><span><strong>System output</strong>VoiceAmp will use your computer’s currently selected system audio output.</span></div>
              )}
              <p className="wizard-hint">Wired or USB speakers usually have much lower delay than Bluetooth.</p>
            </div>
          )}

          {step === 3 && (
            <div className="placement-diagram" role="img" aria-label="Speaker in front of the presenter, aimed toward the audience, with the laptop behind the presenter">
              <strong>AUDIENCE</strong>
              <div className="audience-dots"><span /><span /><span /><span /><span /></div>
              <div className="sound-arrow"><ArrowUp aria-hidden="true" /><span>sound toward audience</span></div>
              <div className="speaker-symbol">🔊</div>
              <div className="presenter-symbol"><span>presenter</span><strong>🎤</strong></div>
              <div className="laptop-symbol">▰<span>laptop</span></div>
            </div>
          )}

          {step === 4 && (
            <div className="sound-check">
              <div className="sound-check-status" data-live={props.status === 'LIVE'}>
                <span /> {props.status === 'LIVE' ? 'LOW-LEVEL TEST LIVE' : 'MUTED — SAFE TO SPEAK'}
              </div>
              <LevelMeter label="MIC INPUT" level={props.inputLevel} inactive={props.status === 'OFF'} />
              {props.status === 'LIVE' ? (
                <Button className="test-stop" variant="destructive" size="lg" onClick={props.onStopTest}><Square aria-hidden="true" /> Stop Test Immediately</Button>
              ) : (
                <Button className="wizard-primary" size="lg" onClick={props.onBeginTest} disabled={props.status === 'OFF'}><Play aria-hidden="true" /> Begin Test</Button>
              )}
              <p className="wizard-hint">The test ramps only to a very low level. It will not automatically become loud.</p>
            </div>
          )}
        </div>

        <div className="wizard-actions">
          <Button variant="ghost" size="lg" onClick={back} disabled={step === 1}><ArrowLeft aria-hidden="true" /> Back</Button>
          {step < 4 ? (
            <Button size="lg" onClick={next} disabled={step === 1 && props.status === 'OFF'}>Continue <ArrowRight aria-hidden="true" /></Button>
          ) : (
            <Button size="lg" onClick={props.onComplete}><Check aria-hidden="true" /> Finish Setup</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
