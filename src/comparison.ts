import type { GridStatistic, Observation, Player, StatValue } from "./types";
import { convert, formatNumber } from "./values";

/** Un joueur et la période choisie pour la comparaison. */
export interface Contender {
  player: Player;
  observation: Observation;
}

export const RADAR_MIN = 3;
export const RADAR_MAX = 12;
const SHORT_PLAYING_TIME = 450;

export const valueOf = (c: Contender, statisticId: number): StatValue | undefined =>
  c.observation.values.find((v) => v.statisticId === statisticId);

/**
 * Valeur comparable : par 90 minutes, ou pourcentage. `null` si elle manque
 * ou si un total n'a pas de minutes jouées (RG-08).
 */
export function comparable(c: Contender, statisticId: number): number | null {
  const entry = valueOf(c, statisticId);
  if (!entry) return null;
  return convert(entry.value, entry.basis, "per90", c.observation.minutes)?.value ?? null;
}

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));

/** Meilleures valeurs, égalités comprises. Aucune pour une statistique neutre (CO-02). */
export function best(direction: GridStatistic["direction"], values: (number | null)[]): boolean[] {
  const known = values.filter((v) => v !== null);
  if (direction === "neutral" || known.length < 2) return values.map(() => false);
  const target = direction === "higher" ? Math.max(...known) : Math.min(...known);
  return values.map((v) => v !== null && same(v, target));
}

/** Position de chaque joueur sur un axe du radar, de 0 à 100 (RG-05). */
export function radarScores(direction: GridStatistic["direction"], values: number[]): number[] {
  const max = Math.max(...values);
  if (direction === "lower") {
    const min = Math.min(...values);
    return values.map((v) => (max === 0 ? 100 : 100 * (1 - (v - min) / max)));
  }
  return values.map((v) => (max === 0 ? 0 : (100 * v) / max));
}

export interface RadarAxis {
  statistic: GridStatistic;
  scores: number[];
}

/** Axes du radar, et statistiques retirées faute de valeur pour un des joueurs (RG-06). */
export function radarAxes(contenders: Contender[], statistics: GridStatistic[]) {
  const axes: RadarAxis[] = [];
  const removed: { statistic: GridStatistic; players: string[] }[] = [];
  for (const statistic of statistics) {
    const values = contenders.map((c) => comparable(c, statistic.id));
    if (values.every((v) => v !== null)) {
      axes.push({ statistic, scores: radarScores(statistic.direction, values) });
    } else {
      const players = contenders.filter((_, i) => values[i] === null).map((c) => c.player.name);
      removed.push({ statistic, players });
    }
  }
  return { axes, removed };
}

/** Vrai si les valeurs comparées viennent de plusieurs sources (CO-05). */
export function mixesSources(contenders: Contender[], statisticId: number): boolean {
  const sources = contenders.map((c) => valueOf(c, statisticId)?.sourceId).filter(Boolean);
  return new Set(sources).size > 1;
}

/** Ce qui rend la comparaison fragile (CO-04, CO-05), en phrases. */
export function warnings(contenders: Contender[], statistics: GridStatistic[]): string[] {
  const list: string[] = [];
  for (const { player, observation } of contenders) {
    const { minutes } = observation;
    if (!minutes) {
      list.push(
        `${player.name} : minutes jouées non renseignées. Ses valeurs saisies en total ne sont pas comparées.`,
      );
    } else if (minutes < SHORT_PLAYING_TIME) {
      list.push(
        `${player.name} n’a joué que ${formatNumber(minutes)} minutes (moins de ${SHORT_PLAYING_TIME}) : ses moyennes sont peu fiables.`,
      );
    }
  }

  const played = contenders.filter((c) => c.observation.minutes);
  if (played.length > 1) {
    const sorted = [...played].sort((a, b) => b.observation.minutes! - a.observation.minutes!);
    const [most, least] = [sorted[0], sorted[sorted.length - 1]];
    if (most.observation.minutes! >= 2 * least.observation.minutes!) {
      list.push(
        `Temps de jeu très différents : ${formatNumber(most.observation.minutes!)} minutes pour ${most.player.name}, ${formatNumber(least.observation.minutes!)} pour ${least.player.name}.`,
      );
    }
  }

  const shown = statistics.filter((s) => !s.importanceHidden);
  const missing = contenders
    .map((c) => ({
      name: c.player.name,
      count: shown.filter((s) => comparable(c, s.id) === null).length,
    }))
    .filter((m) => m.count > 0);
  if (missing.length > 0) {
    const details = missing.map((m) => `${m.count} pour ${m.name}`).join(", ");
    list.push(`Valeurs manquantes sur ${shown.length} statistiques : ${details}.`);
  }

  const mixed = statistics.filter((s) => mixesSources(contenders, s.id)).length;
  if (mixed > 0) {
    list.push(
      mixed > 1
        ? `${mixed} statistiques comparent des sources différentes, dont les définitions peuvent varier. La source est indiquée sous ces valeurs.`
        : "Une statistique compare des sources différentes, dont les définitions peuvent varier. La source est indiquée sous ces valeurs.",
    );
  }
  return list;
}
