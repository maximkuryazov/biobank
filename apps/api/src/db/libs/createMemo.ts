export function createMemo() {
  let cacheDeps: Array<number | string | undefined> | undefined;
  let cacheValue: unknown | undefined;

  return function memo<T>(
    fn: () => T,
    deps: Array<number | string | undefined>,
  ): T {
    const isCacheHit =
      cacheDeps !== undefined &&
      deps.length === cacheDeps.length &&
      deps.every((dep, i) => cacheDeps && dep === cacheDeps[i]);

    if (isCacheHit) {
      return cacheValue as T;
    }

    const res = fn();

    cacheDeps = deps;
    cacheValue = res;

    return res;
  };
}
