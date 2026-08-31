interface LevelMeterProps {
  label: string;
  level: number;
  inactive?: boolean;
}

function toDb(level: number): string {
  if (level <= 0.0001) return '−∞ dB';
  return `${Math.max(-60, 20 * Math.log10(level)).toFixed(0)} dB`;
}

export function LevelMeter({ label, level, inactive = false }: LevelMeterProps) {
  const normalized = Math.min(1, Math.max(0, level));
  const percent = normalized * 100;
  return (
    <div className="meter" aria-label={`${label}: ${inactive ? 'inactive' : toDb(normalized)}`}>
      <div className="meter-label-row">
        <span>{label}</span>
        <output>{inactive ? '—' : toDb(normalized)}</output>
      </div>
      <div className="meter-track" aria-hidden="true">
        <span className="meter-safe-zone" />
        <span className="meter-caution-zone" />
        <span className="meter-danger-zone" />
        <i style={{ width: `${percent}%` }} />
      </div>
      <div className="meter-scale" aria-hidden="true"><span>−48</span><span>−24</span><span>−12</span><span>−6</span><span>0</span></div>
    </div>
  );
}
