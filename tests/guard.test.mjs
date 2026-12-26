import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {compileWorkspace, validateWorkspace} from '../src/workspace.ts';
import {importWorkspaceXml} from '../src/importXml.ts';
import {commandSummary, parseCommand} from '../src/annotationCommands.ts';
import {functionErrors, registryFields} from '../src/eventRegistry.ts';
import {rows} from '../src/timeline/model.ts';
import {checker, needsChecker} from './local.mjs';

// A block kept up through an animation that is not the block's own (runtime 1.2.4): guardOn / guardOff at a clip
// time, as a registered event's function and as AI.GuardOn[|span] / AI.GuardOff.
const XML = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="BlockHit">
  <EventRegistry>
    <Event name="MyGuard">
      <Do op="guardOn" duration="0.4"/>
    </Event>
    <Event name="MyGuardEnd">
      <Do op="guardOff"/>
    </Event>
  </EventRegistry>
  <Start event="blockHitStart" to="Hit"/>
  <Action id="Hit" clip="Animations\\MySet\\hit.hkx">
    <Do at="0" op="guardOn"/>
    <Do at="0.6" op="guardOff"/>
  </Action>
</AnimationSet>
`;

test('guardOn and guardOff read back as written, registered and at a clip time', () => {
  const w = importWorkspaceXml(XML, 'BlockHit.xml');
  assert.deepEqual(validateWorkspace(w), []);
  const xml = compileWorkspace(w);
  assert.match(xml, /<Do at="0" op="guardOn"\/>/);
  assert.match(xml, /<Do at="0.6" op="guardOff"\/>/);
  assert.match(xml, /<Do op="guardOn" duration="0.4"\/>/);
  assert.equal(compileWorkspace(importWorkspaceXml(xml, 'BlockHit.xml')), xml);
  const shown = rows(w, w.actions[0]).map(r => r.label);
  assert.ok(!shown.some(l => /guardO/.test(l)), shown.join(', '));
});

test('a span is for guardOn only, and both are annotation commands', () => {
  assert.deepEqual(registryFields('guardOn'), ['duration']);
  assert.deepEqual(registryFields('guardOff'), []);
  assert.deepEqual(functionErrors({op: 'guardOn', duration: '0.4'}), []);
  assert.deepEqual(parseCommand('GuardOn'), {op: 'guardOn'});
  assert.deepEqual(parseCommand('guardon|0.5'), {op: 'guardOn', duration: '0.5'});
  assert.deepEqual(parseCommand('GuardOff'), {op: 'guardOff'});
  assert.equal(parseCommand('GuardOff|1'), undefined);
  assert.ok(commandSummary('GuardOn|0.5'));
});

test('the runtime checker accepts what the editor writes', needsChecker, () => {
  mkdirSync('tests/generated', {recursive: true});
  const file = 'tests/generated/guard.xml';
  writeFileSync(file, compileWorkspace(importWorkspaceXml(XML, 'BlockHit.xml')));
  execFileSync(checker, [file]);
});
