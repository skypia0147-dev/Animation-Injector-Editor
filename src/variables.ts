// The graph variables a project registers (<VariableRegistry>, runtime 1.1.0), edited in the registry card's 변수
// section (docs/mockup-registry-values ② A). The runtime puts each in the third-person character graphs; OAR
// conditions, clip annotations and other plugins read and write them by name.
import {clone} from './model.ts';
import {variableErrors, type GraphVariable, type Workspace} from './workspace.ts';
import {tr} from './i18n/korean.ts';

/** A name no registered variable has yet: iMyVar1, iMyVar2, … */
export function newVariableName(w: Workspace): string {
  const taken = new Set((w.variables ?? []).map(v => v.name.toLowerCase()));
  let i = 1;
  while (taken.has(('iMyVar' + i).toLowerCase())) i++;
  return 'iMyVar' + i;
}
const checked = (w: Workspace, variables: GraphVariable[]): Workspace => {
  const wrong = variableErrors(variables.length ? variables : undefined);
  if (wrong.length) throw new Error(wrong[0]);
  const next = clone(w);
  if (variables.length) next.variables = variables;
  else delete next.variables;
  return next;
};
/** Adds an int variable by that name (no source: something else writes it). */
export const addVariable = (w: Workspace, name: string): Workspace =>
  checked(w, [...(w.variables ?? []), {name, type: 'int'}]);
/** Replaces the variable at `index`. A source is the player's input, an int: choosing one makes it an int, and
 *  another type drops it (the runtime refuses a source on any other type). */
export function setVariable(w: Workspace, index: number, next: GraphVariable): Workspace {
  const list = [...(w.variables ?? [])];
  if (!list[index]) throw new Error(tr('그래프 변수를 찾지 못했습니다.'));
  const v: GraphVariable = {name: next.name.trim(), type: next.type};
  if (next.source) {
    if (next.source !== list[index].source) v.type = 'int';
    if (v.type === 'int') v.source = next.source;
  }
  list[index] = v;
  return checked(w, list);
}
/** Takes the variable at `index` away; the last one takes the <VariableRegistry> with it. */
export const removeVariable = (w: Workspace, index: number): Workspace =>
  checked(
    w,
    (w.variables ?? []).filter((_, i) => i !== index)
  );
/** Where this project reads the variable: condition cards' graph-variable checks (OAR conditions and clip annotations
 *  read it too, which the editor cannot see). */
export function variableUses(w: Workspace, name: string): {card: string; label: string}[] {
  return w.cards
    .filter(c => c.tests.some(t => t.kind === 'graphVariable' && t.variable === name))
    .map(c => ({card: c.uid, label: tr('조건 카드') + ' · ' + (c.xmlId ?? c.uid)}));
}
