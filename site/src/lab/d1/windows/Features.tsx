import { Window, WindowManager, useWindowManager } from "react-floating-windows";
import { CAPABILITIES } from "../../facts";

const MINI = [
  { id: "m1", title: "Move", text: "Drag by the title bar.", x: 12, y: 14, w: 176, h: 104 },
  { id: "m2", title: "Resize", text: "Eight handles: edges and corners.", x: 122, y: 58, w: 190, h: 116 },
  { id: "m3", title: "Layer", text: "Click to bring one forward.", x: 250, y: 18, w: 170, h: 104 },
] as const;

function MiniControls() {
  const store = useWindowManager();
  return (
    <div className="mini-controls">
      <button type="button" className="chip-btn" onClick={() => store.tile(8)}>
        Tile
      </button>
      <button type="button" className="chip-btn" onClick={() => store.cascade()}>
        Cascade
      </button>
      <span className="mini-note">Real windows in a desk of their own. Move them, then arrange them.</span>
    </div>
  );
}

/** A second manager inside the window: three mini windows and the two calls that arrange them. */
export function Features() {
  return (
    <div className="features">
      <WindowManager.Root snap={{ edges: true, windows: true }}>
        <MiniControls />
        <WindowManager.Boundary className="mini-desk" />
        {MINI.map((item) => (
          <Window.Root
            key={item.id}
            id={item.id}
            title={item.title}
            defaultOpen
            defaultPosition={{ x: item.x, y: item.y }}
            defaultSize={{ width: item.w, height: item.h }}
            minSize={{ width: 120, height: 70 }}
          >
            <Window.Frame className="mini">
              <Window.TitleBar className="mini-bar">
                <Window.Title className="mini-title">{item.title}</Window.Title>
              </Window.TitleBar>
              <p className="mini-body">{item.text}</p>
              <Window.ResizeHandle direction="bottom-right" />
              <Window.ResizeHandle direction="right" />
              <Window.ResizeHandle direction="bottom" />
            </Window.Frame>
          </Window.Root>
        ))}
      </WindowManager.Root>

      <h2 className="sec-h">What it does</h2>
      <div className="caps">
        {CAPABILITIES.map((group) => (
          <section key={group.group} className="cap">
            <h3>{group.group}</h3>
            <ul>
              {group.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
