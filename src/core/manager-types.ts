import type {
  DropTarget,
  KeepInBounds,
  Length,
  Point,
  PositionValue,
  Rect,
  ResizeDirection,
  RestingStage,
  Size,
  SnapOptions,
  SnapZone,
  Stage,
} from "./types";

/** What is remembered about one window between sessions. */
export type LayoutEntry = {
  open: boolean;
  rect: Rect;
  stage: Stage;
  zone: SnapZone | null;
  restoreRect: Rect | null;
  prevStage: RestingStage | null;
};

export type Layout = { version: number; windows: Record<string, LayoutEntry>; order: string[] };

export type WindowConfig = {
  id: string;
  title?: string;
  /** Default false. */
  open?: boolean;
  /** Omitted: the window is cascaded. */
  position?: { x: PositionValue; y: PositionValue };
  size: { width: Length; height: Length };
  minSize?: Size;
  maxSize?: Size;
  aspectRatio?: number;
  alwaysOnTop?: boolean;
  /** Per-window override; `false` turns snapping off. */
  snap?: Partial<SnapOptions> | false;
};

export type WindowState = {
  id: string;
  title: string | undefined;
  open: boolean;
  /** False until the bounds are known and the first position is resolved. */
  placed: boolean;
  /** The committed rectangle; during a gesture the live one comes from `getRect`. */
  rect: Rect;
  stage: Stage;
  zone: SnapZone | null;
  restoreRect: Rect | null;
  prevStage: RestingStage | null;
  alwaysOnTop: boolean;
};

export type GestureState = {
  id: string;
  kind: "move" | "resize";
  direction: ResizeDirection | null;
  dropTarget: DropTarget | null;
};

export type ManagerState = {
  windows: Readonly<Record<string, WindowState>>;
  /** Registration order, used for cycling. */
  ids: readonly string[];
  /** Back to front; always-on-top windows come after all others. */
  order: readonly string[];
  activeId: string | null;
  bounds: Size;
  gesture: GestureState | null;
};

export type ManagerOptions = {
  /** Default "full". */
  keepInBounds?: KeepInBounds;
  grabArea?: Size;
  snap?: Partial<SnapOptions>;
  cascadeOffset?: number;
  /** Applied to windows as they register. */
  layout?: Layout;
  /** Default 1. A layout of another version is ignored. */
  layoutVersion?: number;
};

export type Gesture = { update(pointer: Point): void; commit(): void; cancel(): void };

export type WindowManager = {
  getSnapshot(): ManagerState;
  subscribe(listener: () => void): () => void;
  getRect(id: string): Rect | undefined;
  subscribeRect(id: string, listener: (rect: Rect) => void): () => void;
  register(config: WindowConfig): () => void;
  configure(
    id: string,
    patch: Partial<
      Pick<WindowConfig, "title" | "minSize" | "maxSize" | "aspectRatio" | "alwaysOnTop" | "snap">
    >,
  ): void;
  setOptions(patch: Omit<ManagerOptions, "layout" | "layoutVersion">): void;
  setBounds(bounds: Size): void;
  open(id: string): void;
  close(id: string): void;
  toggle(id: string): void;
  activate(id: string): void;
  minimize(id: string): void;
  maximize(id: string): void;
  toggleMaximize(id: string): void;
  snap(id: string, zone: SnapZone): void;
  restore(id: string): void;
  moveTo(id: string, point: Point): void;
  moveBy(id: string, delta: Point): void;
  resizeTo(id: string, size: Size): void;
  resizeBy(id: string, delta: Size): void;
  setRect(id: string, rect: Rect): void;
};
