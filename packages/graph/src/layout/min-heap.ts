export type MinHeap = {
  push(cost: number, item: number): void;
  pop(): number | undefined;
  size(): number;
};

export const createMinHeap = (): MinHeap => {
  const costs: number[] = [];
  const items: number[] = [];
  const swap = (a: number, b: number) => {
    [costs[a], costs[b]] = [costs[b]!, costs[a]!];
    [items[a], items[b]] = [items[b]!, items[a]!];
  };
  const up = (start: number) => {
    let at = start;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (costs[parent]! <= costs[at]!) return;
      swap(at, parent);
      at = parent;
    }
  };
  const down = () => {
    let at = 0;
    for (;;) {
      const [left, right] = [at * 2 + 1, at * 2 + 2];
      let least = at;
      if (left < costs.length && costs[left]! < costs[least]!) least = left;
      if (right < costs.length && costs[right]! < costs[least]!) least = right;
      if (least === at) return;
      swap(at, least);
      at = least;
    }
  };
  return {
    push: (cost, item) => {
      costs.push(cost);
      items.push(item);
      up(costs.length - 1);
    },
    pop: () => {
      if (items.length === 0) return undefined;
      const top = items[0];
      const lastCost = costs.pop()!;
      const lastItem = items.pop()!;
      if (items.length > 0) {
        costs[0] = lastCost;
        items[0] = lastItem;
        down();
      }
      return top;
    },
    size: () => items.length,
  };
};
