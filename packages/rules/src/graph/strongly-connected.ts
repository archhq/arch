export type Adjacency = ReadonlyMap<string, readonly string[]>;

type TarjanState = {
  index: Map<string, number>;
  low: Map<string, number>;
  stack: string[];
  onStack: Set<string>;
  components: string[][];
};

const popComponent = (state: TarjanState, root: string): string[] => {
  const component: string[] = [];
  for (let node = state.stack.pop(); node !== undefined; node = state.stack.pop()) {
    state.onStack.delete(node);
    component.push(node);
    if (node === root) break;
  }
  return component;
};

const visit = (graph: Adjacency, node: string, state: TarjanState): void => {
  state.index.set(node, state.index.size);
  state.low.set(node, state.index.get(node)!);
  state.stack.push(node);
  state.onStack.add(node);
  for (const next of graph.get(node) ?? []) {
    if (!state.index.has(next)) {
      visit(graph, next, state);
      state.low.set(node, Math.min(state.low.get(node)!, state.low.get(next)!));
    } else if (state.onStack.has(next)) {
      state.low.set(node, Math.min(state.low.get(node)!, state.index.get(next)!));
    }
  }
  if (state.low.get(node) === state.index.get(node))
    state.components.push(popComponent(state, node));
};

export const stronglyConnected = (graph: Adjacency): string[][] => {
  const state: TarjanState = {
    index: new Map(),
    low: new Map(),
    stack: [],
    onStack: new Set(),
    components: [],
  };
  for (const node of [...graph.keys()].sort()) {
    if (!state.index.has(node)) visit(graph, node, state);
  }
  return state.components.map((component) => component.sort());
};

const pathBack = (graph: Adjacency, members: ReadonlySet<string>, start: string): string[] => {
  const previous = new Map<string, string>();
  const queue = [start];
  for (let node = queue.shift(); node !== undefined; node = queue.shift()) {
    for (const next of [...graph.get(node)!].sort()) {
      if (!members.has(next)) continue;
      if (next === start) return [...walkBack(previous, node, start), start];
      if (previous.has(next)) continue;
      previous.set(next, node);
      queue.push(next);
    }
  }
  /* v8 ignore next */
  return [start];
};

const walkBack = (previous: ReadonlyMap<string, string>, end: string, start: string): string[] => {
  const path = [end];
  for (let node = end; node !== start; node = previous.get(node)!)
    path.unshift(previous.get(node)!);
  return path;
};

export const shortestCycle = (graph: Adjacency, component: readonly string[]): string[] =>
  pathBack(graph, new Set(component), [...component].sort()[0]!);
