export type Link = { from: string; to: string };

const SWEEPS = 4;

const positions = (bands: readonly string[][]): Map<string, { band: number; index: number }> =>
  new Map(
    bands.flatMap((nodes, band) => nodes.map((name, index) => [name, { band, index }] as const)),
  );

export const countCrossings = (bands: readonly string[][], links: readonly Link[]): number => {
  const where = positions(bands);
  let crossings = 0;
  for (let band = 0; band + 1 < bands.length; band++) {
    const spans = links.flatMap((link) => {
      const [a, b] = [where.get(link.from), where.get(link.to)];
      if (!a || !b) return [];
      if (a.band === band && b.band === band + 1) return [[a.index, b.index] as const];
      if (b.band === band && a.band === band + 1) return [[b.index, a.index] as const];
      return [];
    });
    for (let i = 0; i < spans.length; i++) {
      for (let j = i + 1; j < spans.length; j++) {
        const [top1, bottom1] = spans[i]!;
        const [top2, bottom2] = spans[j]!;
        if ((top1 - top2) * (bottom1 - bottom2) < 0) crossings++;
      }
    }
  }
  return crossings;
};

const centerOf = (index: number, count: number): number => (index + 0.5) / count;

const byBarycenter = (
  nodes: readonly string[],
  reference: readonly string[],
  links: readonly Link[],
) => {
  const referenceIndex = new Map(reference.map((name, index) => [name, index]));
  const weight = (name: string, index: number): number => {
    const neighbors = links.flatMap((link) => {
      const other = link.from === name ? link.to : link.to === name ? link.from : undefined;
      const at = other === undefined ? undefined : referenceIndex.get(other);
      return at === undefined ? [] : [centerOf(at, reference.length)];
    });
    if (neighbors.length === 0) return centerOf(index, nodes.length);
    return neighbors.reduce((sum, value) => sum + value, 0) / neighbors.length;
  };
  return nodes
    .map((name, index) => ({ name, index, weight: weight(name, index) }))
    .sort((left, right) => left.weight - right.weight || left.index - right.index)
    .map((entry) => entry.name);
};

const sweepOrder = (count: number, isDown: boolean): number[] =>
  isDown
    ? Array.from({ length: count - 1 }, (_, index) => index + 1)
    : Array.from({ length: count - 1 }, (_, index) => count - 2 - index);

export const orderInLayer = (bands: readonly string[][], links: readonly Link[]): string[][] => {
  let order = bands.map((nodes) => [...nodes]);
  let best = order;
  let fewest = countCrossings(order, links);
  for (let sweep = 0; sweep < SWEEPS && fewest > 0; sweep++) {
    const isDown = sweep % 2 === 0;
    order = order.map((nodes) => [...nodes]);
    for (const band of sweepOrder(order.length, isDown)) {
      order[band] = byBarycenter(order[band]!, order[isDown ? band - 1 : band + 1]!, links);
    }
    const crossings = countCrossings(order, links);
    if (crossings < fewest) {
      best = order;
      fewest = crossings;
    }
  }
  return best;
};
