import type {Workspace} from '../../workspace.ts';
import {marks} from '../../model.ts';
import type {Mark} from '../../model.ts';

/** Every event name the project holds, once per place: a declaration (a registration, an action's own list) or a
 *  use. */
type Ref = {name: string; declaration: boolean};
function refs(w: Workspace): Ref[] {
  const out: Ref[] = [];
  const add = (name: string | null | undefined, declaration = false) => {
    if (name) out.push({name, declaration});
  };
  // A clip-time moment keeps its last event name for switching back; only an event moment uses it.
  const addMark = (m: Mark) => {
    if (m.basis === 'event') add(m.event);
  };
  w.eventRegistry?.forEach(r => add(r.name, true));
  add(w.globals.cameraReset);
  for (const q of w.qtes ?? []) {
    addMark(q.at);
    add(q.stopEvent);
    for (const result of Object.values(q.results)) if (result.mode === 'event') add(result.event);
  }
  for (const s of w.starts) if (s.mode === 'event') add(s.event);
  for (const a of w.actions)
    for (const s of [a, ...Object.values(a.variants)] as (typeof a)[]) {
      s.config.events.forEach(e => add(e, true));
      marks(s.config).forEach(addMark);
      for (const v of Object.values(s.clipWindows ?? {})) {
        addMark(v.open);
        addMark(v.close);
      }
      add(s.camera?.reset);
    }
  for (const l of w.links) {
    if (l.mode === 'event') add(l.event);
    if (l.window) {
      addMark(l.open);
      addMark(l.close);
    }
  }
  return out;
}
export const markerNames = (w: Workspace): string[] => [...new Set(refs(w).map(r => r.name))].sort();
/** Non-declaration use count of every marker in markerNames order, from one pass over refs. */
export function markerUseCounts(w: Workspace): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of refs(w)) counts.set(r.name, (counts.get(r.name) ?? 0) + (r.declaration ? 0 : 1));
  return new Map([...counts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}
