type Variant<D extends PropertyKey, U extends Record<D, PropertyKey>, K> = U extends unknown
  ? K extends U[D]
    ? U
    : never
  : never;

export type Cases<D extends PropertyKey, U extends Record<D, PropertyKey>, R> = {
  [K in U[D]]: (value: Variant<D, U, K>) => R;
};

export const match = <D extends PropertyKey, U extends Record<D, PropertyKey>, R>(
  value: U,
  key: D,
  cases: Cases<D, U, R>,
): R => (cases[value[key]] as (value: U) => R)(value);

export const ignore = (): undefined => undefined;
