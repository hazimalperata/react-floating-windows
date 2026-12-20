import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { parse } from "sugar-high/core";
import * as css from "sugar-high/lang/css";
import * as json from "sugar-high/lang/json";
import * as markdown from "sugar-high/lang/markdown";
import * as typescript from "sugar-high/lang/typescript";
import { bindLive, getRect, type LiveKey } from "./bus";
import type { CodeFile, CodeLine, Lang } from "./files";

const LANGS = { ts: typescript, css, json, md: markdown, sh: typescript } as const;
const LIVE = /^LIVE_([a-z]+)_([xywh])$/;
const LINE = 22;
const FALLBACK: Record<string, Record<LiveKey, string>> = {
  notes: { x: "120", y: "64", w: "300", h: "200" },
  files: { x: "440", y: "150", w: "300", h: "220" },
  tasks: { x: "240", y: "300", w: "300", h: "200" },
};

/** The text of a file as it would be pasted: live placeholders replaced by the current numbers. */
export function plainText(lines: readonly CodeLine[]): string {
  return lines
    .map((line) =>
      line.text.replace(/LIVE_([a-z]+)_([xywh])/g, (_all, id: string, key: LiveKey) => {
        const rect = getRect(id);
        if (!rect) return FALLBACK[id]?.[key] ?? "0";
        const value = key === "x" ? rect.x : key === "y" ? rect.y : key === "w" ? rect.width : rect.height;
        return String(Math.round(value));
      }),
    )
    .join("\n");
}

type Token = { type: string; value: string };

function tokenize(lang: Lang, lines: readonly CodeLine[]): Token[][] {
  const parsed = parse(lines.map((line) => line.text).join("\n"), LANGS[lang]);
  return lines.map((_line, index) => {
    const row = parsed.lines[index];
    return row ? row.tokens.map((token) => ({ type: token.type, value: token.value })) : [];
  });
}

/** Longest common subsequence of line texts: what stays when one file replaces another. */
function kept(before: readonly CodeLine[], after: readonly CodeLine[]) {
  const n = before.length;
  const m = after.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      table[i]![j] =
        before[i]!.text === after[j]!.text ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
  const keptBefore = new Set<number>();
  const keptAfter = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i]!.text === after[j]!.text) {
      keptBefore.add(i);
      keptAfter.add(j);
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else j++;
  }
  return { keptBefore, keptAfter };
}

type Props = {
  file: CodeFile;
  /** Line the cursor sits on and the gutter bar marks. */
  focusKey: string | null;
  /** Typing and per-line transitions; off for reduced motion and for the stacked layout. */
  animate: boolean;
  /** A fixed-height editor that scrolls to the focus line by itself (stage layout). */
  fixed: boolean;
  label: string;
  /** The opening: the whole file types in, and each finished line is reported. */
  intro?: boolean;
  onLine?: (key: string) => void;
  onIntroDone?: () => void;
  children?: ReactNode;
};

export function Editor({ file, focusKey, animate, fixed, label, intro = false, onLine, onIntroDone, children }: Props) {
  const introRef = useRef(intro);
  introRef.current = intro;
  const onLineRef = useRef(onLine);
  onLineRef.current = onLine;
  const onDoneRef = useRef(onIntroDone);
  onDoneRef.current = onIntroDone;
  const [shown, setShown] = useState(file);
  const [leaving, setLeaving] = useState<Set<string> | null>(null);
  const [typing, setTyping] = useState<Set<string> | null>(() =>
    intro ? new Set(file.lines.map((line) => line.key)) : null,
  );
  const [changed, setChanged] = useState<Set<string>>(() => new Set());
  const view = shown.id === file.id ? file : shown;
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const previous = useRef<{ id: string; tokens: Map<string, string[]> } | null>(null);
  const renders = useRef(0);
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    void document.fonts.ready.then(() => setFontsReady(true));
  }, []);
  renders.current += 1;

  const tokens = useMemo(() => tokenize(view.lang, view.lines), [view.lang, view.lines]);

  // A new file replaces the old one: removed lines leave, then new lines type in.
  useLayoutEffect(() => {
    if (shown.id === file.id) return;
    if (!animate) {
      setShown(file);
      return;
    }
    const { keptBefore, keptAfter } = kept(shown.lines, file.lines);
    const leave = new Set(shown.lines.filter((_line, index) => !keptBefore.has(index)).map((line) => line.key));
    setLeaving(leave);
    const timer = window.setTimeout(() => {
      setLeaving(null);
      setTyping(new Set(file.lines.filter((_line, index) => !keptAfter.has(index)).map((line) => line.key)));
      setShown(file);
    }, 150);
    return () => window.clearTimeout(timer);
    // `file` changes identity on every parent render; only a different file starts a transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.id, animate]);

  // The typing: 12 ms a character, at most 500 ms for the whole file, one clip per line.
  useLayoutEffect(() => {
    if (!typing || typing.size === 0 || !root.current) return;
    const nodes = Array.from(root.current.querySelectorAll<HTMLElement>("[data-typing] .code-text"));
    if (nodes.length === 0) return;
    const total = nodes.reduce((sum, node) => sum + (node.textContent?.length ?? 0), 0) || 1;
    const perChar = Math.min(0.012, (introRef.current ? 1.05 : 0.5) / total);
    const timeline = gsap.timeline();
    let at = 0;
    for (const node of nodes) {
      const length = Math.max(1, node.textContent?.length ?? 1);
      const duration = length * perChar;
      timeline.fromTo(
        node,
        { clipPath: "inset(0 100% 0 0)" },
        { clipPath: "inset(0 0% 0 0)", duration, ease: `steps(${length})`, clearProps: "clipPath" },
        at,
      );
      at += duration;
      const key = node.closest<HTMLElement>(".line")?.dataset.key;
      if (key) timeline.call(() => onLineRef.current?.(key), [], at);
    }
    timeline.eventCallback("onComplete", () => onDoneRef.current?.());
    const skip = () => timeline.progress(1);
    if (introRef.current) {
      window.addEventListener("pointerdown", skip, { once: true, capture: true });
      window.addEventListener("keydown", skip, { once: true, capture: true });
    }
    return () => {
      window.removeEventListener("pointerdown", skip, true);
      window.removeEventListener("keydown", skip, true);
      timeline.kill();
      gsap.set(nodes, { clearProps: "clipPath" });
    };
  }, [shown, typing]);

  // Which tokens changed since the last render of the same file: they flash, or are underlined.
  const signature = view.lines.map((line) => line.text).join("\n");
  useEffect(() => {
    const next = new Map<string, string[]>();
    view.lines.forEach((line, index) => {
      next.set(
        line.key,
        tokens[index]!.filter((token) => token.type !== "space").map((token) => token.value),
      );
    });
    const before = previous.current;
    previous.current = { id: view.id, tokens: next };
    if (!before || before.id !== view.id) return;
    const marks = new Set<string>();
    next.forEach((values, key) => {
      const old = before.tokens.get(key);
      values.forEach((value, index) => {
        if (LIVE.test(value)) return;
        if (!old || old[index] !== value) marks.add(`${key}:${index}`);
      });
    });
    if (marks.size === 0) return;
    setChanged(marks);
    const timer = window.setTimeout(() => setChanged(new Set()), 520);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, view.id]);

  // The editor scrolls itself, a whole line at a time, so no line is ever cut at an edge.
  const place = useRef<() => void>(() => undefined);
  place.current = () => {
    const box = scroller.current;
    const host = root.current;
    if (!box || !host) return;
    if (!fixed) {
      box.style.height = "";
      return;
    }
    box.style.height = Math.max(LINE, Math.floor((host.clientHeight - 2) / LINE) * LINE) + "px";
    const lines = Array.from(box.querySelectorAll<HTMLElement>(".line"));
    if (lines.length === 0) return;
    const visible = Math.max(1, Math.floor(box.clientHeight / LINE));
    const at = focusKey ? lines.findIndex((el) => el.dataset.key === focusKey) : 0;
    const first = Math.min(lines.length - 1, Math.max(0, (at < 0 ? 0 : at) - Math.floor(visible * 0.35)));
    const max = Math.max(0, box.scrollHeight - box.clientHeight);
    let top = lines[first]!.offsetTop;
    if (top > max) {
      top = 0;
      for (const el of lines) if (el.offsetTop <= max) top = el.offsetTop;
    }
    box.scrollTop = top;
  };
  useLayoutEffect(() => {
    place.current();
  }, [focusKey, view.id, fixed, fontsReady, signature]);
  useEffect(() => {
    const host = root.current;
    if (!host || !fixed) return;
    const observer = new ResizeObserver(() => place.current());
    observer.observe(host);
    return () => observer.disconnect();
  }, [fixed]);

  // The blinking cursor is the one allowed loop: it stops off-screen and in a hidden tab.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const apply = (visible: boolean) => {
      el.dataset.paused = visible && !document.hidden ? "false" : "true";
    };
    let visible = true;
    const observer = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1]?.isIntersecting ?? true;
      apply(visible);
    });
    observer.observe(el);
    const onVisibility = () => apply(visible);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="editor" ref={root} data-fixed={fixed ? "" : undefined} data-renders={renders.current}>
      <div className="editor-scroll" ref={scroller} role="group" aria-label={label} tabIndex={0}>
        <pre className="code" data-lang={view.lang}>
          <code>
            {view.lines.map((line, index) => {
              const isFocus = line.key === focusKey;
              return (
                <span
                  className={`line${leaving?.has(line.key) ? " is-leaving" : ""}`}
                  key={line.key}
                  data-key={line.key}
                  data-decl={line.decl}
                  data-focus={isFocus ? "" : undefined}
                  data-typing={typing?.has(line.key) ? "" : undefined}
                  style={leaving ? ({ "--i": Math.min(index, 20) } as React.CSSProperties) : undefined}
                >
                  <span className="code-text">
                    {tokens[index]!.map((token, tokenIndex) => {
                      const live = LIVE.exec(token.value);
                      if (live) {
                        return (
                          <span
                            className="live"
                            key={tokenIndex}
                            ref={(el) =>
                              bindLive(el, live[1]!, live[2] as LiveKey, FALLBACK[live[1]!]?.[live[2] as LiveKey] ?? "0")
                            }
                          />
                        );
                      }
                      const mark = changed.has(`${line.key}:${tokens[index]!.slice(0, tokenIndex).filter((t) => t.type !== "space").length}`);
                      return (
                        <span
                          key={mark ? `${tokenIndex}-flash` : tokenIndex}
                          className={`t-${token.type}`}
                          data-changed={mark && token.type !== "space" ? "" : undefined}
                        >
                          {token.value}
                        </span>
                      );
                    })}
                  </span>
                  {isFocus ? <span className="cursor" aria-hidden="true" /> : null}
                </span>
              );
            })}
          </code>
        </pre>
        {children}
      </div>
    </div>
  );
}
