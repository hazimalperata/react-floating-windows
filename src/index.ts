export * as WindowManager from "./react/manager/parts";
export * as Window from "./react/window/parts";
export { useWindow, useWindowManager, useWindows } from "./react/hooks";
export type { UseWindowResult, WindowInfo } from "./react/hooks";
export type { WindowPartState } from "./react/context";
export type { Labels } from "./react/labels";
export type { HTMLProps, PartProps } from "./react/render";
// The whole public surface of the core, so a React user never needs the `/core` entry.
export * from "./core";
