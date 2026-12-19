import { useEffect, useLayoutEffect } from "react";

// useLayoutEffect warns during server rendering in React 18; on the server nothing runs
// either way, so the plain effect is the right stand-in there.
export const useIsomorphicLayoutEffect =
  typeof document !== "undefined" ? useLayoutEffect : useEffect;
