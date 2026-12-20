import { createWindowManager } from "react-floating-windows/core";

export default function core() {
  const manager = createWindowManager();
  manager.setBounds({ width: 800, height: 600 });
  manager.register({ id: "notes", open: true, size: { width: 300, height: 200 } });
  manager.subscribe(() => console.log(manager.getRect("notes")));
  manager.moveTo("notes", { x: 40, y: 40 });
}
