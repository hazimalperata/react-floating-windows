import { TAGLINES } from "../../facts";
import { CopyInstall } from "../CopyInstall";

/** The first window: the promise (the page's one h1), the install command and the invitation. */
const tail = TAGLINES[0].split(": ")[1] ?? "";
const sub = tail.charAt(0).toUpperCase() + tail.slice(1);

export function Welcome() {
  return (
    <div className="welcome">
      <h1 className="welcome-h1">Floating windows for React.</h1>
      <p className="welcome-sub">{sub}</p>
      <CopyInstall variant="block" />
      <p className="welcome-line">
        Everything here is a window. <span className="only-desk">Drag this one.</span>
        <span className="only-phone">Drag the small one, and pick the others from the tabs below.</span>
      </p>
    </div>
  );
}
