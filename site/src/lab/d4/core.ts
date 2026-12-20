import { createWindowManager } from "react-floating-windows/core";

/**
 * The snippet of `core.ts`, run for real: the same calls, with `console.log` collected so the
 * page can show what it printed.
 */
export function runCore(): { last: string; logs: string[] } {
  const logs: string[] = [];
  const manager = createWindowManager({ snap: { zones: true } });
  manager.setBounds({ width: 800, height: 600 });
  manager.register({ id: "a", open: true, size: { width: 300, height: 200 } });
  manager.subscribe(() => {
    const rect = manager.getSnapshot().windows.a?.rect;
    if (rect) logs.push(`{ x: ${rect.x}, y: ${rect.y}, width: ${rect.width}, height: ${rect.height} }`);
  });
  manager.moveTo("a", { x: 100, y: 80 });
  return { last: logs[logs.length - 1] ?? "{ }", logs };
}
