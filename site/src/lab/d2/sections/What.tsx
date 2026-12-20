import { WindowManager, useWindowManager } from "react-floating-windows";
import { CAPABILITIES } from "../../facts";
import { PHONE } from "../Hero";
import { Plate } from "../Plate";
import { Sec } from "../Sec";

function Commands() {
  const manager = useWindowManager();
  return (
    <div className="cmdbar" role="group" aria-label="Arrange the windows">
      <span className="cmdbar__prompt mono" aria-hidden="true">
        Command &gt;
      </span>
      <button type="button" className="cmd" onClick={() => manager.tile(8)}>
        Tile
      </button>
      <button type="button" className="cmd" onClick={() => manager.cascade()}>
        Cascade
      </button>
    </div>
  );
}

export function What() {
  return (
    <Sec
      n={2}
      title="What it does"
      lede="Seven groups of parts. The three plates are real windows: drag them, resize them, or arrange them with the commands."
    >
      <div className="what">
        <div className="bom-wrap">
          <table className="bom">
            <caption className="sr">Capabilities, grouped as a bill of materials</caption>
            <thead>
              <tr className="mono">
                <th scope="col">Ref</th>
                <th scope="col">Group</th>
                <th scope="col">What it does</th>
              </tr>
            </thead>
            <tbody>
              {CAPABILITIES.map((group, index) => (
                <tr key={group.group}>
                  <td className="bom__ref mono">P-0{index + 1}</td>
                  <th scope="row" className="bom__group">
                    {group.group}
                  </th>
                  <td>
                    <ul className="bom__items">
                      {group.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="what__desk">
          <WindowManager.Root snap={{ zones: true, edges: true, windows: true }}>
            <Commands />
            <WindowManager.Boundary className="desk dims-active what__boundary">
              <WindowManager.SnapPreview className="hatch" />
            </WindowManager.Boundary>
            <Plate id="w-notes" title="Notes" x={PHONE ? 12 : 28} y={PHONE ? 40 : 56} w={PHONE ? 200 : 250} h={PHONE ? 130 : 170} minW={160} minH={96}>
              <p>Drag me by the title bar.</p>
            </Plate>
            <Plate id="w-files" title="Files" x={PHONE ? 120 : 210} y={PHONE ? 170 : 230} w={PHONE ? 210 : 250} h={PHONE ? 130 : 170} minW={160} minH={96} order={1}>
              <ul>
                <li>report.pdf</li>
                <li>photo.png</li>
              </ul>
            </Plate>
            <Plate id="w-tasks" title="Tasks" x={PHONE ? 20 : 120} y={PHONE ? 290 : 340} w={PHONE ? 190 : 230} h={PHONE ? 100 : 130} minW={160} minH={96} order={2}>
              <ul>
                <li>Resize from a corner</li>
              </ul>
            </Plate>
          </WindowManager.Root>
        </div>
      </div>
    </Sec>
  );
}
