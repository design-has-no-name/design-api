import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { Workspace } from "./Workspace";

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  );
}
