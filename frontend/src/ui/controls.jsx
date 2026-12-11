// Small input pieces used by the forms.

// A box to type in, with ▲ ▼ inside it on the right to step the number up or down.
// Drawn by the app because phone browsers do not show the built-in number arrows.
export function NumberBox({ id, value, onChange, step = 1, max = Infinity, decimal = false }) {
  const bump = (dir) => {
    const n = Number(value);
    const base = String(value).trim() === '' || !Number.isFinite(n) ? (dir > 0 ? 0 : step) : n;
    const next = Math.min(max, Math.max(0, Math.round((base + dir * step) * 1000) / 1000));
    onChange(String(next));
  };
  return (
    <span className="numbox">
      <input id={id} inputMode={decimal ? 'decimal' : 'numeric'} value={value} onChange={(e) => onChange(e.target.value)} />
      <span className="arrows">
        <button type="button" tabIndex={-1} aria-label="up" onClick={() => bump(1)}>▲</button>
        <button type="button" tabIndex={-1} aria-label="down" onClick={() => bump(-1)}>▼</button>
      </span>
    </span>
  );
}

export function Buttons123({ value, onPick }) {
  return [1, 2, 3].map((n) => (
    <button type="button" key={n} className={String(value) === String(n) ? 'chip on' : 'chip'} onClick={() => onPick(n)}>{n}</button>
  ));
}

export function Chips({ value, options, label, onChange }) {
  return (
    <div className="row">
      {options.map((o) => (
        <button type="button" key={o} className={value === o ? 'chip on' : 'chip'} onClick={() => onChange(o)}>{label(o)}</button>
      ))}
    </div>
  );
}
