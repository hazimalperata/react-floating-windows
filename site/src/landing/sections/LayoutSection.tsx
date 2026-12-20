import { Persist } from "./Persist";
import { Targets } from "./Targets";

export function LayoutSection() {
  return (
    <section className="section" id="layout" aria-labelledby="layout-title">
      <div className="section__head">
        <p className="kicker kicker--red">Snap and layout</p>
        <h2 id="layout-title" className="section__title">
          Hit every target.
        </h2>
        <p className="section__lede">
          Drag a window until the pointer reaches an edge and the preview lights up, or throw one
          into an edge. Let go to land it.
        </p>
      </div>
      <Targets />
      <div className="section__head section__head--sub">
        <h3 className="section__subtitle">Leave them anywhere. Reload.</h3>
        <p className="section__lede">
          One prop saves the layout to storage. Move these three around, reload the page, and they
          are where you left them.
        </p>
      </div>
      <Persist />
    </section>
  );
}
