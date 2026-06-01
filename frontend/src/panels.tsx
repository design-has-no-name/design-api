import { useState } from "react";

import type { InterfaceTemplate } from "./canvasTypes";
import type { Finding } from "./review";

export type Command = { id: string; label: string; run: () => void };

export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const filtered = commands.filter((cmd) =>
    cmd.label.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <input
          className="palette-input"
          autoFocus
          placeholder="Type a command. Try add module, fit, export."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && filtered[0]) {
              filtered[0].run();
              onClose();
            }
            if (e.key === "Escape") onClose();
          }}
        />
        <ul className="palette-list">
          {filtered.map((cmd) => (
            <li key={cmd.id}>
              <button
                type="button"
                onClick={() => {
                  cmd.run();
                  onClose();
                }}
              >
                {cmd.label}
              </button>
            </li>
          ))}
          {filtered.length === 0 && <li className="palette-empty">No commands</li>}
        </ul>
      </div>
    </div>
  );
}

export function InterfacePresetMenu({
  templates,
  onChoose,
  onClose,
}: {
  templates: InterfaceTemplate[];
  onChoose: (template: InterfaceTemplate) => void;
  onClose: () => void;
}) {
  return (
    <div className="interface-menu" role="menu" aria-label="Interface presets">
      <div className="interface-menu-head">
        <span className="node-kicker">Add interface</span>
        <button type="button" onClick={onClose} aria-label="Close interface presets">
          ×
        </button>
      </div>
      {templates.map((template) => (
        <button
          type="button"
          role="menuitem"
          className="interface-preset"
          key={template.id}
          onClick={() => onChoose(template)}
        >
          <strong>{template.label}</strong>
          <span>{template.description}</span>
        </button>
      ))}
    </div>
  );
}

export function StrictPanel({
  findings,
  graphOk,
  leakClean,
  onDismiss,
  onClose,
}: {
  findings: Finding[];
  graphOk: boolean;
  leakClean: boolean;
  onDismiss: (id: string) => void;
  onClose: () => void;
}) {
  const hard = findings.filter((f) => f.severity === "hard");
  const soft = findings.filter((f) => f.severity === "soft");

  const row = (f: Finding) => (
    <div className={`strict-finding ${f.severity}`} key={f.id}>
      <div className="strict-finding-head">
        <span className="strict-dot" />
        <strong>{f.title}</strong>
        <button type="button" className="strict-dismiss" onClick={() => onDismiss(f.id)}>
          ×
        </button>
      </div>
      <p>{f.why}</p>
    </div>
  );

  return (
    <aside className="strict-panel">
      <div className="strict-head">
        <span className="node-kicker">Review · ENGINEERING.md</span>
        <button type="button" className="inspector-close" onClick={onClose}>
          ×
        </button>
      </div>
      <p className="strict-summary">
        {hard.length} to fix · {soft.length} to consider
      </p>

      {hard.length > 0 && <p className="strict-group hard">Must fix</p>}
      {hard.map(row)}
      {soft.length > 0 && <p className="strict-group soft">Consider</p>}
      {soft.map(row)}

      <p className="strict-group ok">Passing</p>
      <ul className="strict-pass">
        <li className={graphOk ? "ok" : "no"}>
          {graphOk ? "✓" : "✗"} Dependencies point one way (no cycles)
        </li>
        <li className={leakClean ? "ok" : "no"}>
          {leakClean ? "✓" : "✗"} No storage types leaked across a boundary
        </li>
      </ul>
      <p className="strict-foot">Advisory only. Nothing is blocked.</p>
    </aside>
  );
}
