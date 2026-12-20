import { useMemo } from "react";
import { Mat, MatReset } from "../landing/mat/Mat";
import { Shape } from "../landing/mat/Shape";
import type { WinSpec } from "../landing/mat/types";

const WINDOWS: WinSpec[] = [
  {
    id: "fallen",
    title: "404",
    tone: "red",
    place: { x: 110, y: 70, w: 320, h: 200 },
    phone: { x: 24, y: 24, w: 250, h: 170 },
    body: (
      <>
        <p>Nothing lives at this address.</p>
        <p className="content__small">
          Grab the title bar and throw me. Tab to me and use the arrow keys.
        </p>
      </>
    ),
  },
];

/** The 404 page's one window on its mat: the landing page's throwable window and floor. */
export function NotFoundMat() {
  const windows = useMemo(() => WINDOWS, []);
  return (
    <Mat
      label="A window on a play mat"
      floor="yellow"
      size="short"
      windows={windows}
      snap={{ zones: true }}
      withField
      floorChildren={
        <>
          <Shape kind="circle" color="blue" left="68%" top="10%" size="22%" />
          <Shape kind="square" color="red" left="50%" top="62%" size="14%" rotate={14} />
          <Shape kind="ring" color="paper" left="86%" top="58%" size="12%" />
          <div className="floor-dots" aria-hidden="true" />
          <div className="floor-quarter" aria-hidden="true" />
        </>
      }
      tools={
        <div className="mat-tools">
          <MatReset windows={windows} label="Put the window back" />
        </div>
      }
    />
  );
}
