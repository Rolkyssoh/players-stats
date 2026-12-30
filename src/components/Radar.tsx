import { useState } from "react";
import { valueOf, type Contender, type RadarAxis } from "../comparison";
import { StatValueText } from "./StatValueText";

const WIDTH = 620;
const HEIGHT = 470;
const CX = WIDTH / 2;
const CY = HEIGHT / 2;
const RADIUS = 160;
const LINE = 16;

/** Repère d'un joueur : une couleur et une forme, pour ne pas dépendre de la couleur seule. */
export function Marker({ index, x = 0, y = 0, r = 5 }: { index: number; x?: number; y?: number; r?: number }) {
  const props = { className: `marker player-${index + 1}` };
  if (index === 0) return <circle {...props} cx={x} cy={y} r={r} />;
  if (index === 1) return <rect {...props} x={x - r} y={y - r} width={2 * r} height={2 * r} />;
  const t = r * 1.35;
  return <path {...props} d={`M${x} ${y - t}L${x + t} ${y + t * 0.8}H${x - t}Z`} />;
}

export function PlayerKey({ index }: { index: number }) {
  return (
    <svg className="player-key" viewBox="-8 -8 16 16" aria-hidden="true" focusable="false">
      <Marker index={index} />
    </svg>
  );
}

function wrap(name: string, max = 18): string[] {
  const lines: string[] = [];
  for (const word of name.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= max) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

interface Props {
  contenders: Contender[];
  /** Emplacement (0 à 2) du joueur, qui fixe sa couleur et sa forme. */
  slotOf: (contender: Contender) => number;
  axes: RadarAxis[];
}

/** Radar relatif aux joueurs comparés. Les valeurs réelles se lisent au survol ou au clavier. */
export function Radar({ contenders, slotOf, axes }: Props) {
  const [activeId, setActiveId] = useState<number | null>(null);
  const active = axes.find((a) => a.statistic.id === activeId)?.statistic;

  const step = (2 * Math.PI) / axes.length;
  const point = (i: number, r: number) => {
    const angle = i * step - Math.PI / 2;
    return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)] as const;
  };
  const polygon = (radii: number[]) =>
    radii.map((r, i) => point(i, r).map((v) => v.toFixed(1)).join(",")).join(" ");

  return (
    <div className="radar">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="group"
        aria-label={`Radar : ${contenders.map((c) => c.player.name).join(", ")}`}
        onPointerLeave={() => setActiveId(null)}
      >
        {[25, 50, 75, 100].map((level) => (
          <polygon
            key={level}
            className="ring"
            points={polygon(axes.map(() => (RADIUS * level) / 100))}
          />
        ))}
        {axes.map(({ statistic }, i) => {
          const [x, y] = point(i, RADIUS);
          return (
            <line
              key={statistic.id}
              className={statistic.id === activeId ? "axis active" : "axis"}
              x1={CX}
              y1={CY}
              x2={x}
              y2={y}
            />
          );
        })}
        {contenders.map((c, index) => (
          <polygon
            key={c.player.id}
            className={`area player-${slotOf(c) + 1}`}
            points={polygon(axes.map((a) => (RADIUS * a.scores[index]) / 100))}
          />
        ))}
        {contenders.map((c, index) => (
          <g key={c.player.id}>
            {axes.map((a, i) => {
              const [x, y] = point(i, (RADIUS * a.scores[index]) / 100);
              const r = a.statistic.id === activeId ? 6.5 : 4.5;
              return <Marker key={a.statistic.id} index={slotOf(c)} x={x} y={y} r={r} />;
            })}
          </g>
        ))}
        {axes.map(({ statistic }, i) => {
          const [x, y] = point(i, RADIUS + 16);
          const side = x - CX;
          const lines = wrap(statistic.name);
          // Le bloc de texte s'écarte du radar : vers le haut en haut, vers le bas en bas.
          const top = y - ((lines.length - 1) * LINE * (1 - (y - CY) / (RADIUS + 16))) / 2 + 5;
          return (
            <text
              key={statistic.id}
              className={statistic.id === activeId ? "axis-label active" : "axis-label"}
              textAnchor={Math.abs(side) < 20 ? "middle" : side > 0 ? "start" : "end"}
            >
              {lines.map((line, n) => (
                <tspan key={n} x={x} y={top + n * LINE}>
                  {line}
                </tspan>
              ))}
            </text>
          );
        })}
        {axes.map(({ statistic }, i) => {
          const [x1, y1] = point(i - 0.5, RADIUS + 60);
          const [x2, y2] = point(i + 0.5, RADIUS + 60);
          return (
            <path
              key={statistic.id}
              className="axis-hit"
              d={`M${CX} ${CY}L${x1} ${y1}L${x2} ${y2}Z`}
              tabIndex={0}
              role="img"
              aria-label={statistic.name}
              aria-describedby="radar-readout"
              onPointerEnter={() => setActiveId(statistic.id)}
              onFocus={() => setActiveId(statistic.id)}
              onBlur={() => setActiveId(null)}
            />
          );
        })}
      </svg>
      <div className="radar-readout" id="radar-readout">
        <h3>{active ? active.name : "Joueurs comparés"}</h3>
        <ul>
          {contenders.map((c) => (
            <li key={c.player.id}>
              <PlayerKey index={slotOf(c)} />
              <span>{c.player.name}</span>
              {active && (
                <strong>
                  <StatValueText
                    entry={valueOf(c, active.id)}
                    display="per90"
                    minutes={c.observation.minutes}
                  />
                </strong>
              )}
            </li>
          ))}
        </ul>
        <p>
          {active
            ? active.kind === "percent"
              ? "Pourcentage."
              : "Par 90 minutes."
            : "Survolez un axe pour lire les valeurs réelles."}
        </p>
        <p>
          Sur chaque axe, le bord correspond à la meilleure valeur des joueurs comparés, ou à la plus
          haute si la statistique est neutre.
        </p>
      </div>
    </div>
  );
}
