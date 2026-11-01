import { useLayoutEffect, useRef } from "react";

/** Keep an event/effect callback pointed at the latest render values. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}
