import type { Position } from "../types";
import { nameKey } from "../text";

/** Place des postes connus sur le terrain, en % (attaque vers le haut). */
const SPOTS: Record<string, { x: number; y: number }> = {
  buteur: { x: 50, y: 11 },
  ailier: { x: 19, y: 19 },
  "milieu offensif": { x: 50, y: 30 },
  "milieu central": { x: 50, y: 47 },
  "milieu defensif": { x: 50, y: 63 },
  lateral: { x: 19, y: 73 },
  "defenseur central": { x: 50, y: 85 },
  gardien: { x: 50, y: 95 },
  "gardien de but": { x: 50, y: 95 },
};

interface Props {
  positions: Position[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}

/** Choix du poste. Les postes créés par l'utilisateur sont listés sous le terrain. */
export function PitchPicker({ positions, selectedId, onSelect }: Props) {
  const option = (p: Position, style?: React.CSSProperties) => (
    <label key={p.id} className="spot" style={style}>
      <input
        type="radio"
        name="position"
        checked={p.id === selectedId}
        onChange={() => onSelect(p.id)}
      />
      <span>{p.name}</span>
    </label>
  );
  const onPitch = positions.filter((p) => nameKey(p.name) in SPOTS);
  const others = positions.filter((p) => !(nameKey(p.name) in SPOTS));

  return (
    <fieldset className="picker">
      <legend>Poste</legend>
      <div className="pitch">
        <svg viewBox="0 0 240 320" aria-hidden="true" focusable="false">
          <rect x="8" y="8" width="224" height="304" />
          <path d="M8 160H232" />
          <circle cx="120" cy="160" r="32" />
          <path d="M60 8V54H180V8M92 8V24H148V8M60 312V266H180V312M92 312V296H148V312" />
          <path d="M98 54A26 26 0 0 0 142 54M98 266A26 26 0 0 1 142 266" />
        </svg>
        {onPitch.map((p) => {
          const { x, y } = SPOTS[nameKey(p.name)];
          return option(p, { left: `${x}%`, top: `${y}%` });
        })}
      </div>
      {others.length > 0 && <div className="other-spots">{others.map((p) => option(p))}</div>}
    </fieldset>
  );
}
