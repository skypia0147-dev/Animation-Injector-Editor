import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileWorkspace, parseWorkspace} from '../src/workspace.ts';
import {importWorkspaceXml} from '../src/importXml.ts';
import {captureGraph} from '../src/graph/document.ts';

// An event start plays on the actor that sent the event, the player or an NPC alike (runtime 1.1.1, user decision
// 12-01). The older sender attribute (actor) still opens: it is read and dropped, in the XML and in an editor block
// saved by 1.0.6. Who may start it is a condition (actorType).
const XML = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="SenderTest">
  <Start event="sprintStop" actor="player" to="Stop"/>
  <Start event="NPCWolfAttackA" actor="npc" to="Pounce"/>
  <Action id="Stop" clip="Animations\\SenderTest\\stop.hkx"/>
  <Action id="Pounce" clip="Animations\\SenderTest\\pounce.hkx"/>
</AnimationSet>`;

test('an older start sender (actor) is read and dropped', () => {
  const w = importWorkspaceXml(XML);
  assert.equal(w.starts.length, 2);
  assert.ok(w.starts.every(s => !('actor' in s)));
  const out = compileWorkspace(w);
  assert.doesNotMatch(out, /actor=/);
  assert.match(out, /<Start to="Stop" event="sprintStop"\/>/);
});

test("an editor block's older sender opens too", () => {
  const project = JSON.parse(JSON.stringify(captureGraph(importWorkspaceXml(XML))));
  project.meta.starts[0].actor = 'player';
  project.meta.starts[1].actor = 'npc';
  const w = parseWorkspace(JSON.stringify(project));
  assert.ok(w.starts.every(s => !('actor' in s)));
  assert.doesNotMatch(compileWorkspace(w), /actor=/);
});

test('the player only is a condition on the start', () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="SenderTest">
  <Start event="sprintStop">
    <Check kind="actorType" option="player"/>
    <True to="Stop"/>
  </Start>
  <Action id="Stop" clip="Animations\\SenderTest\\stop.hkx"/>
</AnimationSet>`;
  const out = compileWorkspace(importWorkspaceXml(xml));
  assert.match(out, /<Check kind="actorType" option="player"\/>/);
  assert.equal(compileWorkspace(importWorkspaceXml(out)), out);
});
