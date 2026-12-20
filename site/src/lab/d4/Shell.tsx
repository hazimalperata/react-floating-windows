import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/fraunces/opsz-italic.css";
import "@fontsource-variable/instrument-sans/index.css";
import "@fontsource-variable/martian-mono/index.css";
import "./css/base.css";
import "./css/chrome.css";
import "./css/editor.css";
import "./css/desk.css";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Layout, WindowManagerStore } from "react-floating-windows";
import { NAME } from "../facts";
import { motionEnabled, useMotionEnabled } from "../useMotionEnabled";
import { log, requestDraw } from "./bus";
import { Connector } from "./Connector";
import { Console } from "./Console";
import { runCore } from "./core";
import { DeskA, DeskB, type DeskTag } from "./Desk";
import { buildFile, DEFAULT_CTL, type CodeFile, type Ctl, type SectionId } from "./files";
import { SectionPanel, type PanelState } from "./SectionPanel";
import { SECTIONS, type SectionDef, type Stores } from "./sections";
import type { SkinId } from "./skins";
import { TopBar } from "./TopBar";

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

type Override = { section: SectionId; key: string } | null;

function resolveFocus(def: SectionDef, step: number, file: CodeFile | null, override: Override): string | null {
  if (override && override.section === def.id) return override.key;
  const focus = def.steps[Math.min(step, def.steps.length - 1)]?.focus;
  if (typeof focus === "function") return file ? focus(file) : null;
  return focus ?? null;
}

export function Shell() {
  const motion = useMotionEnabled();
  const wide = useMedia("(min-width: 960px)");
  const compact = useMedia("(max-width: 599px)");
  const narrow = useMedia("(max-width: 959px)");
  const stage = motion && wide;

  const [ctl, setCtl] = useState<Ctl>(DEFAULT_CTL);
  const [subs, setSubs] = useState<Record<SectionId, string>>({
    hero: "",
    capabilities: "",
    styles: "paper",
    keyboard: "",
    layout: "tsx",
    taskbar: "taskbar",
    stack: "",
    install: "",
  });
  const [active, setActive] = useState<SectionId>("hero");
  const [step, setStep] = useState(0);
  const [override, setOverride] = useState<Override>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [coreOutput, setCoreOutput] = useState(() => runCore().last);
  const [consoleOpen, setConsoleOpen] = useState(() => !window.matchMedia("(max-width: 599px)").matches);
  const [cue, setCue] = useState(true);
  // The opening runs once, on a wide screen with motion on; any press or key skips it.
  const [intro, setIntro] = useState(
    () => motionEnabled() && window.matchMedia("(min-width: 960px)").matches,
  );
  const introRef = useRef(intro);
  introRef.current = intro;

  const stores = useRef<Stores>({});
  const onStore = useCallback((tag: DeskTag, store: WindowManagerStore) => {
    stores.current[tag] = store;
    if (tag === "b") setLayout((current) => current ?? store.getLayout());
  }, []);

  const finishIntro = useCallback(() => {
    if (!introRef.current) return;
    introRef.current = false;
    setIntro(false);
    const a = stores.current.a;
    for (const id of ["notes", "files", "tasks"]) a?.open(id);
    a?.activate("notes");
    setOverride({ section: "hero", key: "pos" });
    requestDraw();
  }, []);

  const onIntroLine = useCallback((key: string) => {
    const id = key === "notes-end" ? "notes" : key === "files-end" ? "files" : key === "tasks-end" ? "tasks" : null;
    if (id) {
      stores.current.a?.open(id);
      requestDraw();
    }
    setOverride({ section: "hero", key });
  }, []);

  useEffect(() => {
    document.title = `${NAME} · Night Editor`;
  }, []);

  // The first drag or key press retires the cue.
  useEffect(() => {
    const done = () => setCue(false);
    window.addEventListener("pointerdown", done, { once: true, capture: true });
    window.addEventListener("keydown", done, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", done, true);
      window.removeEventListener("keydown", done, true);
    };
  }, []);

  // Which section is in view: a thin band at 45 % of the viewport, one observer for all sections.
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-track]"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive((entry.target as HTMLElement).dataset.track as SectionId);
        }
      },
      { rootMargin: "-45% 0px -54% 0px" },
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [stage]);

  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".files");
    const tab = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (nav && tab) nav.scrollLeft = Math.max(0, tab.offsetLeft - 40);
  }, [active, stage]);

  const def = SECTIONS.find((section) => section.id === active)!;
  const ran = useRef("");

  // A section scrolls in: the desk rearranges through the library's own calls.
  useEffect(() => {
    setStep(0);
    setOverride(null);
    ran.current = `${active}:0`;
    if (!introRef.current) def.enter?.(stores.current);
  }, [active, def]);

  // Within a pinned section the scroll position picks the step being explained.
  useEffect(() => {
    if (!stage) return;
    const sentinel = document.querySelector<HTMLElement>(`[data-track="${active}"]`);
    if (!sentinel) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = sentinel.getBoundingClientRect();
      const band = window.innerHeight * 0.45;
      const lead = active === "hero" ? band - 48 : 0;
      const progress = (band - rect.top - lead) / (rect.height - lead);
      const next = Math.max(0, Math.min(def.steps.length - 1, Math.floor(progress * def.steps.length)));
      setStep((current) => (current === next ? current : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }, [stage, active, def]);

  useEffect(() => {
    if (!stage) return;
    const key = `${active}:${step}`;
    if (ran.current === key) return;
    ran.current = key;
    setOverride(null);
    def.steps[step]?.run?.(stores.current);
  }, [stage, active, step, def]);

  const onRunCore = useCallback(() => {
    const result = runCore();
    setCoreOutput(result.last);
    for (const line of result.logs) log("core", "console.log", line);
  }, []);

  const panelState = (section: SectionDef): PanelState => {
    const file = buildFile(section.id, {
      ctl,
      skin: subs.styles as SkinId,
      sub: subs[section.id],
      layout,
      coreOutput,
    });
    const sectionStep = stage ? step : 0;
    return {
      mode: stage ? "stage" : "doc",
      animate: stage,
      step: sectionStep,
      ctl,
      sub: subs[section.id],
      file,
      focusKey: resolveFocus(section, sectionStep, file, override),
      stores: stores.current,
      onCtl: (patch, focus) => {
        setCtl((current) => ({ ...current, ...patch }));
        setOverride({ section: section.id, key: focus });
      },
      onSub: (sub) => setSubs((current) => ({ ...current, [section.id]: sub })),
      onFocus: (key) => setOverride({ section: section.id, key }),
      onRunCore,
      intro: intro && stage,
      onIntroLine,
      onIntroDone: finishIntro,
    };
  };

  const goTo = (id: SectionId) => {
    document.querySelector(`[data-track="${id}"]`)?.scrollIntoView({ block: "start", behavior: "auto" });
  };

  const eight = active !== "hero";
  const layoutVisible = active === "layout";
  const skin = active === "styles" ? (subs.styles as SkinId) : null;

  const deskPane = (
    <div className="right" key="right">
      <div className="desk-stack">
        <DeskA
          ctl={ctl}
          compact={compact}
          eight={eight}
          visible={!layoutVisible}
          skin={skin}
          introPending={intro}
          showTaskbar={active === "taskbar"}
          onStore={onStore}
        />
        <DeskB ctl={ctl} compact={compact} eight visible={layoutVisible} onStore={onStore} onLayout={setLayout} />
        <p className="cue" data-show={cue && !intro && active === "hero" ? "" : undefined} aria-hidden="true">
          <span className="cue-arrow">&#8598;</span> Drag it
        </p>
      </div>
      <Console open={consoleOpen} onToggle={() => setConsoleOpen((value) => !value)} />
    </div>
  );

  const tick = useMemo(() => ({ active, step, ctl, layout, subs }), [active, step, ctl, layout, subs]);

  if (stage) {
    return (
      <div className="app" data-mode="stage">
        <TopBar />
        <div className="track">
          <main className="stage">
            <h1 className="sr-only">{NAME}</h1>
            <div className="left" key="left">
              <nav className="files" aria-label="Sections">
                {SECTIONS.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    className="file-tab"
                    aria-current={section.id === active ? "true" : undefined}
                    onClick={() => goTo(section.id)}
                  >
                    {section.tab}
                  </button>
                ))}
              </nav>
              <SectionPanel def={def} state={panelState(def)} />
            </div>
            {deskPane}
          </main>
          <div className="sentinels" aria-hidden="true">
            {SECTIONS.map((section) => (
              <div
                key={section.id}
                data-track={section.id}
                style={{
                  height: section.id === "hero" ? `calc(${section.vh * 100}svh + 45svh - 48px)` : `${section.vh * 100}svh`,
                }}
              />
            ))}
          </div>
        </div>
        <Connector enabled tick={tick} />
      </div>
    );
  }

  const left = (
    <div className="left" key="left">
      {SECTIONS.map((section) => (
        <SectionPanel key={section.id} def={section} state={panelState(section)} />
      ))}
    </div>
  );

  return (
    <div className="app" data-mode="doc">
      <TopBar />
      <main className="doc">
        {narrow ? deskPane : left}
        {narrow ? left : deskPane}
      </main>
    </div>
  );
}
