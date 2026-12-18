import {test} from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {emptyWorkspace, addAction, compileWorkspace, validateWorkspace} from '../src/workspace.ts';
import {importWorkspaceXml} from '../src/importXml.ts';
import {doAttrs, functionErrors, functionParts, registryFields} from '../src/eventRegistry.ts';
import {checker, needsChecker} from './local.mjs';

// A registered graph variable set by an event or at a clip time (runtime 1.2.0): name and value are the registry's.
test('a graph variable set needs a name and a value, both the registry’s', () => {
  assert.deepEqual(registryFields('graphSet'), ['name', 'value']);
  assert.deepEqual(doAttrs({op: 'graphSet', name: 'bMy_Loop', value: '1'}), {
    op: 'graphSet',
    name: 'bMy_Loop',
    value: '1',
  });
  assert.deepEqual(functionParts({op: 'graphSet', name: 'bMy_Loop', value: '1'}), ['bMy_Loop = 1']);
  assert.deepEqual(functionErrors({op: 'graphSet', name: 'bMy_Loop', value: '0'}), []);
  assert.equal(functionErrors({op: 'graphSet', value: '1'}).length, 1);
  assert.equal(functionErrors({op: 'graphSet', name: 'a.b', value: '1'}).length, 1);
  assert.equal(functionErrors({op: 'graphSet', name: 'bMy_Loop'}).length, 1);
});
test('graph variable sets pass the runtime and open again', needsChecker, () => {
  const w = emptyWorkspace();
  w.actions.push(addAction(w));
  const a = w.actions[0];
  a.config.steps[0].clip = 'Animations/Test.hkx';
  const clip = [{op: 'graphSet', at: '0.2', name: 'iMy_State', value: '3'}];
  a.config.effects = clip.map((values, i) => ({id: 'effect' + i, values: {...values}}));
  w.variables = [
    {name: 'bMy_Loop', type: 'bool'},
    {name: 'iMy_State', type: 'int'},
  ];
  w.eventRegistry = [
    {id: 'event1', name: 'My_LoopOn', functions: [{id: 'fn1', values: {op: 'graphSet', name: 'bMy_Loop', value: '1'}}]},
  ];
  assert.deepEqual(
    validateWorkspace(w)
      .filter(x => x.level === 'error')
      .map(x => x.message),
    []
  );
  const xml = compileWorkspace(w);
  assert.match(xml, /<Do op="graphSet" name="bMy_Loop" value="1"\/>/);
  assert.match(xml, /<Do at="0.2" op="graphSet" name="iMy_State" value="3"\/>/);
  const dir = resolve('tests/generated/graphset');
  mkdirSync(dir, {recursive: true});
  writeFileSync(resolve(dir, 'graphset.xml'), xml);
  const r = spawnSync(checker, [resolve(dir, 'graphset.xml')], {encoding: 'utf8'});
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const back = importWorkspaceXml(xml);
  assert.deepEqual(
    back.actions[0].config.effects.map(e => e.values),
    clip
  );
  assert.equal(compileWorkspace(back), xml);
});
