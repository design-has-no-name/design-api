import { createContext, useContext } from "react";

import type { Contract } from "./canvasTypes";

export type BoardActions = {
  expandedPlugId: string | null;
  toggleExpand: (id: string) => void;
  updateContract: (moduleId: string, plugId: string, patch: Partial<Contract>) => void;
  flagged: Map<string, "hard" | "soft">;
  drillable: Set<string>;
};

export const BoardContext = createContext<BoardActions | null>(null);

export const useBoard = () => {
  const ctx = useContext(BoardContext);
  if (!ctx) throw new Error("BoardContext missing");
  return ctx;
};
