import {createContext, useContext, useState, useEffect, useRef, useMemo, type ReactNode} from 'react';
import {useDismiss} from '../ui/useDismiss.ts';
import {useUpdateNodeInternals} from '@xyflow/react';
import type {Action, Workspace} from '../workspace.ts';
import {putAction} from '../workspace.ts';
import {assetLibrary} from '../assets.ts';
import type {FlatNode} from './flat.ts';
import {addConnected, contextualAdds} from './contextAdd.ts';
import {deleteFlat} from './flat.ts';
import {NumberInput} from '../ui/details/NumberInput.tsx';
import {GraphDetails} from './GraphDetails.tsx';
import {BlendDetails} from './BlendDetails.tsx';
import {StateDetails} from '../ui/details/StateDetails.tsx';
import {StepFiles, ViewFields, viewName, switchName, type ViewRow} from '../ui/details/ViewFields.tsx';
import {
  NestedDetailPanel,
  InspectorLayout,
  CategoryRows,
  ItemTitle,
  DetailRow,
  OnlySection,
} from '../ui/details/DetailRow.tsx';
import {detachInspectorNode} from '../ui/details/inspectorModel.ts';
import {switchPlaybackKind, playbackKind, playbackKinds, actionKindLabels} from '../actionTypes.ts';
import {duplicate, rows} from '../timeline/model.ts';
import {type ChecklistItem, checklistModel, transferItem} from './checklist.ts';
import './checklist.css';
import './registry.css';
import {keepCardKeys} from './cardKeys.ts';
import {useClipAnnotations, clipKey, sentEvent, roleLabel} from './annotations.ts';
import {functionSummary, eventKey, addEventRow, ownUseLabels, vanillaName, playerOnlyHint} from '../eventRegistry.ts';
import {commandSummary, commandUsage} from '../annotationCommands.ts';
import {ordinaryEffectOps} from '../clipEffects.ts';
import {MomentFields, useHkxMoments, RegistryMomentRow, CommandMomentRow, useClipLength} from './MomentFields.tsx';
import {byPlace, itemPlace, type Place} from './momentOrder.ts';
import {actionClip, sentEvents as hkxSentEvents} from './hkxMoments.ts';
import {openedBySwitch} from './momentOpen.ts';
import {showRegistry} from './RegistryCard.tsx';
import {HelpTip} from '../ui/HelpTip.tsx';
import {
  stepSource,
  actionView,
  projectView,
  setActionView,
  otherViewStart,
  setOtherViewStart,
  fixedThird,
  fixedThirdReason,
} from '../view.ts';
import {timingLabel, validSpeedName, AIM_PITCH} from '../model.ts';
import {playbackState, resetAir, resetAttack, resetDetection, resetExit} from './playbackSettings.ts';
import {exitSummary} from '../ui/details/inspectorModel.ts';
import {sourceWindow} from './clipWindows.ts';
import {t} from '../i18n/index.ts';
import {SettingChips, useSettings, type Setting} from './cardSettings.tsx';
import {useDragToCard} from './dragToCard.tsx';
import {renderedRegistry} from './renderCache.ts';
import {tr} from '../i18n/korean.ts';
import {actionRig, creatureHiddenSettings, isCreatureRig, withRigOf} from '../creatureRig.ts';
import {errorText} from '../errorText.ts';
import {
  bodyChipValue,
  bodyLabel,
  bodyParts,
  fixedWhole,
  fixedWholeReason,
  partHiddenSettings,
  setActionBody,
  setActionFacing,
} from '../body.ts';
import type {BodyPart} from '../body.ts';
import {setActionSignal, signalRefused, signalUsers, signalVariable, validSignalName} from '../signal.ts';

type Context = {
  w: Workspace;
  model: ReturnType<typeof checklistModel>;
  library: ReturnType<typeof assetLibrary>;
  edit: (fn: (w: Workspace) => Workspace) => void;
  status: (s: string) => void;
  select: (s: string) => void;
  /** Chooses a card and brings it into view at this zoom (the registry's "보기"). */
  show: (s: string) => void;
  selected: string;
  globalSettings: () => void;
};
export const ChecklistContext = createContext<Context | null>(null);
/** A feature row or a setting chip dropped on another HKX card (`card`, its node id): moved there, or copied. */
function transferTo(ctx: Context, item: string, card: string, copy: boolean, what: 'feature' | 'setting') {
  const to = ctx.model.raw.nodes.find(x => x.id === card)?.action;
  if (!to) return;
  try {
    // Made first: edit reports a refusal itself and goes on, and the message here would cover it.
    const next = transferItem(ctx.w, item, to, copy);
    ctx.edit(() => next);
    ctx.status(
      what === 'setting'
        ? copy
          ? tr('설정을 그 HKX 카드에 복사했습니다.')
          : tr('설정을 그 HKX 카드로 옮겼습니다.')
        : copy
          ? tr('기능을 그 HKX 카드에 복사했습니다.')
          : tr('기능을 그 HKX 카드로 옮겼습니다.')
    );
  } catch (e) {
    ctx.status(errorText(e));
  }
}
// A card's folds start as they are each time it opens (10-23): a section or item left open is not remembered.
// The key names the fold for readers; nothing is stored under it.
function useFold(_key: string, initial = false) {
  return useState(initial);
}
/** `fold`: the card is left in the summary view (an HKX card kept open by 「펼치기」): its open setting closes. */
export function ChecklistBody({node, fold = false}: {node: FlatNode; fold?: boolean}) {
  const ctx = useContext(ChecklistContext)!;
  const {w, edit, status, model, library} = ctx;
  const action = w.actions.find(a => a.uid === node.action);
  const clip = action?.config.steps.find(s => s.id === node.step);
  const [allOpen, setAllOpen] = useState<boolean>(),
    [error, setError] = useState('');
  const update = useUpdateNodeInternals(),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    let pending = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => update(node.id));
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(pending);
    };
  }, [node.id, update]);
  const attempt = (fn: () => void) => {
    try {
      fn();
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  };
  // A row's note is the help of its name (10-20, docs/mockup-ux-polish ④): it no longer takes a line of the card.
  const cardRow: ViewRow = (id, label, control, hint) => (
    <div key={id} className="checklist-file">
      {hint ? (
        <HelpTip label={label} help={hint}>
          <span className="help-tip-label">{label}</span>
        </HelpTip>
      ) : (
        <span>{label}</span>
      )}
      {control}
    </div>
  );
  const storedItems = model.items.get(node.id) ?? [];
  // The registered functions of the events this HKX sends and its AI. annotation commands (10-23).
  const sent = useHkxMoments(w, node.kind === 'hkxPlay' ? action : undefined);
  const items = storedItems;
  const settings = (group: 'playback' | 'info' = 'playback') =>
    action && (
      <InspectorLayout.Provider value={group}>
        <StateDetails
          integrated
          w={w}
          action={action}
          stepId={node.step}
          library={library}
          change={a => edit(w => putAction(w, a))}
          edit={edit}
          switchKind={k => edit(w => switchPlaybackKind(w, action.uid, k))}
          status={status}
          onGlobalSettings={ctx.globalSettings}
        />
      </InspectorLayout.Provider>
    );
  const settingsTarget =
    node.kind === 'hkxPlay'
      ? node.id
      : (model.raw.nodes.find(n => n.action === node.action && n.kind === 'hkxPlay')?.id ?? node.id);
  const options = action ? contextualAdds(w, settingsTarget, model.raw) : [];
  const internal = options.filter(o => {
    if (['keyInput', 'markerReceive', 'playNode', 'qte'].includes(o.kind)) return false;
    if (!action?.pair && o.kind.startsWith('notify:')) {
      const kind = o.kind.slice(7);
      // A clip-time function may come several times (0.12.274); a slot is the action's once.
      if (
        !ordinaryEffectOps.includes(kind) &&
        items.some(i => i.node.notify === kind || i.node.notify === `${kind}:${node.step}`)
      )
        return false;
    }
    // The blends and the loop are playback settings (「＋ 설정」, unify ⑩; the loop 11-22), not features; a condition
    // card in front changes the graph, not this HKX (the card's right-click menu has it).
    if (o.kind === 'blend' || o.kind === 'loopRule' || (o.kind === 'conditionCard' && o.entry)) return false;
    return true;
  });
  // 「모두 펼치기 · 모두 접기」 from the card's right-click menu (FlatGraph): every list and item of this card.
  useEffect(() => {
    const unfold = (e: Event) => {
      const d = (e as CustomEvent<{id: string; open: boolean}>).detail;
      if (d.id !== node.id) return;
      setAllOpen(d.open);
    };
    addEventListener('card-unfold', unfold);
    return () => removeEventListener('card-unfold', unfold);
  }, [node.id]);
  // The end and start blends are part of how the clip plays: playback settings, not 기능 (docs/mockup-card-layout).
  const blends = items.filter(i => i.node.kind === 'blend');
  const eventOption = (kind: string) =>
    kind === 'cameraRestore' ||
    kind === 'carryRelease' ||
    (kind.startsWith('notify:') && !['rotate', 'iframe', 'armor', 'time'].includes(kind.slice(7)));
  // The playback settings (docs/mockup unify ⑩, 10-27): a chip for each that differs from its default, opening in
  // place to its fields; the rest from 「＋ 설정」. A category of the Details (StateDetails) opens alone (OnlySection).
  const only =
    (id: string): ViewRow =>
    (rid, label, control, hint) =>
      rid === id ? cardRow(rid, label, control, hint) : null;
  const section = (id: string) => <OnlySection.Provider value={id}>{settings()}</OnlySection.Provider>;
  const playback = (): Setting[] => {
    if (!action) return [];
    const a = action,
      p = a.config,
      view = actionView(w, a),
      step = node.step ?? p.entry,
      state = playbackState(w, a, step),
      window = sourceWindow(a, step).value,
      attack = p.steps.length === 1 ? p.steps[0].attack || p.attack : p.attack || p.steps.find(s => s.attack)?.attack,
      loopItem = items.find(i => i.node.kind === 'loopRule'),
      loopOption = options.find(o => o.kind === 'loopRule');
    const blend = (role: 'enter' | 'exit'): Setting => {
      const item = blends.find(i => i.blend === role),
        option = options.find(o => o.kind === 'blend' && !!o.before === (role === 'enter'));
      return {
        id: 'blend:' + role,
        label: item?.node.title ?? (role === 'enter' ? tr('블렌드(시작)') : tr('블렌드(종료)')),
        value: item?.node.summary ?? '',
        set: !!item,
        applies: !!item || !!option,
        add: () => option && attempt(() => edit(w => addConnected(w, settingsTarget, option, node.position).workspace)),
        reset: () => item && attempt(() => edit(w => deleteFlat(detachInspectorNode(w, item.node.id), item.node.id))),
        fields: () => item && <BlendDetails w={w} id={item.node.id} edit={edit} status={status} />,
        // Dragged onto another HKX card, the blend moves there (copied with Ctrl), as a feature row does.
        drag: item && ((card, copy) => transferTo(ctx, item.node.id, card, copy, 'setting')),
      };
    };
    return [
      {
        id: 'kind',
        label: tr('유형'),
        value: actionKindLabels[playbackKind(a)],
        ...state.kind,
        // The kind, view and part are always chips, at their defaults too (user request 11-20).
        always: true,
        fields: () => (
          <DetailRow label={tr('유형')}>
            <select
              aria-label={tr('동작 유형')}
              value={playbackKind(a)}
              onChange={e =>
                attempt(() => edit(w => switchPlaybackKind(w, a.uid, e.target.value as (typeof playbackKinds)[number])))
              }
            >
              {playbackKinds.map(k => (
                <option key={k} value={k}>
                  {actionKindLabels[k]}
                </option>
              ))}
            </select>
          </DetailRow>
        ),
      },
      {
        id: 'view',
        label: t('row.view'),
        value: viewName(view),
        ...state.view,
        always: true,
        locked: fixedThirdReason(fixedThird(w, a)),
        reset: () => attempt(() => edit(w => setActionView(w, a.uid, projectView(w)))),
        fields: () => <ViewFields w={w} action={a} edit={edit} row={only('view')} />,
      },
      {
        id: 'body',
        label: tr('부위'),
        value: bodyChipValue(a),
        ...state.body,
        always: true,
        locked: fixedWholeReason(fixedWhole(w, a)) || undefined,
        fields: () => <BodyFields w={w} action={a} edit={fn => attempt(() => edit(fn))} />,
      },
      {
        id: 'otherView',
        label: t('row.otherView'),
        value: otherViewStart(w, a) === 'switch' ? switchName(view) : t('view.block'),
        ...state.otherView,
        reset: () => attempt(() => edit(w => setOtherViewStart(w, a.uid, 'block'))),
        fields: () => <ViewFields w={w} action={a} edit={edit} row={only('otherView')} />,
      },
      {
        id: 'air',
        label: tr('공중'),
        value: airChoices().find(([v]) => v === p.air)?.[1] ?? '',
        ...state.air,
        reset: () => edit(w => resetAir(w, a.uid)),
        fields: () => <AirRule action={a} edit={edit} />,
      },
      {
        // Played over and over (charge): its chip shows the time it is held at most, none until it is ended.
        id: 'loop',
        label: tr('반복 재생'),
        value: p.loop?.maxHold ? tr('{v0}초', {v0: p.loop.maxHold}) : '',
        set: !!p.loop,
        applies: !!p.loop || !!loopOption,
        add: () =>
          loopOption && attempt(() => edit(w => addConnected(w, settingsTarget, loopOption, node.position).workspace)),
        reset: () =>
          loopItem && attempt(() => edit(w => deleteFlat(detachInspectorNode(w, loopItem.node.id), loopItem.node.id))),
        fields: () => <LoopRule action={a} edit={edit} />,
      },
      {
        // A clip a moveset may not have (runtime 1.1.0 <Action optional>): made only when a file is installed for it.
        id: 'optional',
        label: tr('선택 클립'),
        value: tr('설치된 경우만'),
        set: !!p.optional,
        applies: !!p.optional || (!a.pair && !p.body && !isCreatureRig(actionRig(a))),
        add: () => edit(w => putAction(w, {...a, config: {...a.config, optional: true}})),
        reset: () => edit(w => putAction(w, {...a, config: {...a.config, optional: undefined}})),
        fields: () => (
          <p className="set-help">
            {tr(
              '이 HKX 파일이 기본 경로에도, OAR·DAR 폴더 어디에도 없으면 런타임이 이 동작을 만들지 않고, 이 동작으로 가는 전환·조건 행은 건너뜁니다(다음 행으로). 무브셋마다 있을 수도 없을 수도 있는 클립(MCO의 차지·전환 클립 등)에 씁니다. 런타임 1.1.0 이상.'
            )}
          </p>
        ),
      },
      {
        // Playback speed (runtime 1.1.7 <Action speed>): the clip plays at a graph float variable's value.
        id: 'speed',
        label: tr('재생 빠르기'),
        value:
          p.speedStart !== undefined ? tr('{v0} · 시작 {v1}', {v0: p.speed ?? '', v1: p.speedStart}) : (p.speed ?? ''),
        set: p.speed !== undefined,
        applies: p.speed !== undefined || (!a.pair && !p.body && !isCreatureRig(actionRig(a))),
        add: () => edit(w => putAction(w, {...a, config: {...a.config, speed: 'weaponSpeedMult'}})),
        reset: () => edit(w => putAction(w, {...a, config: {...a.config, speed: undefined, speedStart: undefined}})),
        fields: () => <SpeedFields action={a} edit={edit} />,
      },
      {
        // Aim up and down (runtime 1.2.0 <Action aimPitch>): the player's upper body follows where it looks.
        id: 'aimPitch',
        label: tr('상하 조준'),
        value: '',
        set: p.aimPitch !== undefined,
        applies: p.aimPitch !== undefined || (!a.pair && !p.body && !isCreatureRig(actionRig(a)) && view !== 'first'),
        add: () => edit(w => putAction(w, {...a, config: {...a.config, aimPitch: AIM_PITCH.start}})),
        reset: () => edit(w => putAction(w, {...a, config: {...a.config, aimPitch: undefined}})),
        fields: () => (
          <>
            <DetailRow label={tr('최대 각도')}>
              <NumberInput
                value={p.aimPitch ?? AIM_PITCH.start}
                min={AIM_PITCH.min}
                max={AIM_PITCH.max}
                step={5}
                change={aimPitch => edit(w => putAction(w, {...a, config: {...a.config, aimPitch}}))}
              />
            </DetailRow>
            <p className="set-help">
              {tr(
                '플레이어가 위를 보면 상체를 젖히고 아래를 보면 숙여, 공격이 보는 높이에 닿습니다. 보는 각도만큼 이 값까지 기울이고 다리는 그대로입니다. 락온 중에는 대상 높이를 따라갑니다. 3인칭의 플레이어에만 적용됩니다. 런타임 1.2.0 이상.'
              )}
            </p>
          </>
        ),
      },
      {
        // An OAR signal (runtime 1.0.9, signal.ts): its chip shows the name; the graph variable is in its fields.
        id: 'signal',
        label: tr('OAR 신호'),
        value: p.signal ?? '',
        set: p.signal !== undefined,
        applies: p.signal !== undefined || !signalRefused(a),
        reset: () => edit(w => setActionSignal(w, a.uid, undefined)),
        fields: () => <SignalFields w={w} action={a} edit={fn => attempt(() => edit(fn))} />,
      },
      {
        id: 'detection',
        label: tr('입력 감지'),
        value: timingLabel(window.open) + ' → ' + timingLabel(window.close),
        ...state.detection,
        reset: () => edit(w => resetDetection(w, a.uid, step)),
        fields: () => section('detection'),
      },
      {
        id: 'exit',
        label: tr('종료'),
        value: exitSummary(a),
        ...state.exit,
        reset: () => edit(w => resetExit(w, a.uid)),
        fields: () => section('exit'),
      },
      {
        id: 'attack',
        label: tr('공격 데이터'),
        value: attack ?? '',
        ...state.attack,
        reset: () => edit(w => resetAttack(w, a.uid)),
        fields: () => section('attack'),
      },
      blend('enter'),
      blend('exit'),
    ];
  };
  // A creature card is not offered what the runtime refuses on it; one already set stays, shown as the card's problem.
  const creature = !!action && isCreatureRig(actionRig(action));
  const part = !!action?.config.body;
  const playSettings = useSettings(
    playback().map(s =>
      // A part action (body.ts) is not offered what the runtime refuses on one either.
      (creature && creatureHiddenSettings.includes(s.id) && !s.set) ||
      (part && partHiddenSettings.includes(s.id) && !s.set)
        ? {...s, applies: false}
        : s
    ),
    fold
  );
  // One "+ 기능" (10-16, docs/mockup-feature-merge): what applies to the whole play, then what happens at a moment.
  const addMenu = () => (
    <AddItemMenu
      groups={[
        {title: tr('특정 구간'), options: internal.filter(o => !eventOption(o.kind))},
        {title: tr('특정 순간'), options: internal.filter(o => eventOption(o.kind))},
      ]}
      label={tr('기능')}
      add={option => attempt(() => edit(w => addConnected(w, settingsTarget, option, node.position).workspace))}
    />
  );
  return (
    <div
      ref={ref}
      className="checklist-body nodrag nopan"
      onDoubleClick={e => e.stopPropagation()}
      onKeyDown={keepCardKeys}
      onContextMenu={e => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {action && (
        <>
          {/* The header rows share one label column (docs/mockup-layout-audit ①): every control starts at the same
                place whatever the longest label is. */}
          <div className="checklist-head">
            {clip && (
              <StepFiles
                w={w}
                action={action}
                step={clip}
                library={library}
                status={status}
                edit={edit}
                scopeKey={`${w.id}:${node.id}`}
                row={cardRow}
                change={(value, localPath) =>
                  edit(w => ({
                    ...w,
                    actions: w.actions.map(a =>
                      a.uid === action.uid
                        ? {
                            ...a,
                            // The folder of the picked HKX tells whose skeleton plays it (creatureRig.ts).
                            config: withRigOf(
                              a,
                              {
                                ...a.config,
                                steps: a.config.steps.map(s =>
                                  s.id === node.step ? {...s, clip: value, localPath} : s
                                ),
                              },
                              localPath
                            ),
                          }
                        : a
                    ),
                  }))
                }
              />
            )}
          </div>
          {/* What of the playback differs from its default, as chips (unify ⑩, docs/mockup-playback-settings before). */}
          <SettingChips settings={playSettings} owner={node.id} />
          {/* The features and the HKX's events fold each on their own (one "기능 · 이벤트" fold above them was the
                same fold twice, 10-20). */}
          {
            <ChecklistSection
              owner={node.id}
              items={items.filter(
                i => i.category === 'feature' && i.node.kind !== 'blend' && i.node.kind !== 'loopRule'
              )}
              moments={items.filter(i => i.category === 'event')}
              sent={sent}
              action={action}
              allOpen={allOpen}
              add={addMenu()}
            />
          }
          {clip && (
            <HkxEvents
              clip={stepSource(w, action, clip).clip}
              owner={node.id}
              action={action.uid}
              step={node.step}
              pair={!!action.pair}
            />
          )}
          <section className="checklist-section checklist-info">
            <NestedDetailPanel.Provider value={true}>
              <CategoryRows.Provider value={{}}>{settings('info')}</CategoryRows.Provider>
            </NestedDetailPanel.Provider>
          </section>
        </>
      )}
      {error && (
        <p role="alert" className="checklist-error">
          {error}
        </p>
      )}
    </div>
  );
}
// One list (10-16, docs/mockup-feature-merge), ordered by when each happens (10-23, graph/momentOrder.ts): the whole
// play and the start blend first, then every moment by its trigger time whether on the clip or an event, the end
// blend last. What happens at a moment is marked ⏱.
function ChecklistSection({
  owner,
  items,
  moments,
  sent,
  action,
  allOpen,
  add,
}: {
  owner: string;
  items: ChecklistItem[];
  moments: ChecklistItem[];
  sent?: ReturnType<typeof useHkxMoments>;
  action?: Action;
  allOpen?: boolean;
  /** 「＋ 기능」, under the list it adds to (11-11 audit ⑩). */
  add?: ReactNode;
}) {
  const {w, selected, edit} = useContext(ChecklistContext)!;
  const extra = (sent?.registry.length ?? 0) + (sent?.commands.length ?? 0);
  // Ordered by when each happens (graph/momentOrder.ts): an item keeps its place on the clip or an event.
  const annotations = useClipAnnotations(w).get(clipKey(action ? actionClip(w, action) : ''));
  const length = useClipLength(w, action);
  const eventTimes = useMemo(
    () => new Map(hkxSentEvents(annotations, !!action?.pair).map(e => [eventKey(e.name), e.times[0] ?? Infinity])),
    [annotations, action?.pair]
  );
  // The list is open when its card opens; each item in it starts closed (10-23).
  const [open, setOpen] = useFold(`checklist:section:${w.id}:${owner}:feature`, true);
  useEffect(() => {
    if ([...items, ...moments].some(i => i.node.id === selected)) setOpen(true);
  }, [selected]);
  return (
    <section className="checklist-section">
      <div className="checklist-section-title">
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          {tr('기능')} <span className="section-count">{items.length + moments.length + extra}</span>
        </button>
      </div>
      {open &&
        byPlace([
          ...[...items, ...moments].map(item => {
            const place = action
              ? itemPlace(w, action, item.node, item.blend, eventTimes, length)
              : ({group: 0, t: 0} as Place);
            return {
              place,
              key: item.node.id,
              // What happens at a moment is marked ⏱, on the clip or an event alike.
              el: (moment: boolean) => (
                <ChecklistRow key={item.node.id} item={item} owner={owner} allOpen={allOpen} moment={moment} />
              ),
            };
          }),
          ...(action
            ? (sent?.registry ?? []).map(r => ({
                place: {group: 1, t: r.sent.times[0] ?? Infinity} as Place,
                key: r.key,
                el: () => <RegistryMomentRow key={r.key} w={w} action={action} item={r} edit={edit} />,
              }))
            : []),
          ...(sent?.commands ?? []).map(c => ({
            place: {group: 1, t: c.rows[0]?.time ?? c.bad[0]?.time ?? Infinity} as Place,
            key: c.key,
            el: () => <CommandMomentRow key={c.key} item={c} />,
          })),
        ]).map(entry => entry.el(entry.place.group === 1))}
      {add && <div className="checklist-add-actions">{add}</div>}
    </section>
  );
}
function ChecklistRow({
  item,
  owner,
  allOpen,
  moment = false,
}: {
  item: ChecklistItem;
  owner: string;
  allOpen?: boolean;
  /** Happens at one moment of the HKX: marked ⏱, its time (or event) as a badge. */
  moment?: boolean;
}) {
  const ctx = useContext(ChecklistContext)!;
  const {w, edit, status, select} = ctx;
  const n = item.node,
    a = w.actions.find(a => a.uid === n.action)!;
  // An item a clip/event switch just made opens (MomentFields.tsx openAfterSwitch).
  const [open, setOpen] = useFold(
    `checklist:${w.id}:${owner}:${n.id}`,
    !!n.notify && openedBySwitch(`${n.action}|${n.notify}`)
  );
  const [error, setError] = useState('');
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (allOpen !== undefined) setOpen(allOpen);
  }, [allOpen]);
  useEffect(() => {
    if (ctx.selected === n.id) {
      setOpen(true);
      requestAnimationFrame(() => rowRef.current?.scrollIntoView({block: 'nearest', inline: 'nearest'}));
    }
  }, [ctx.selected]);
  const {title, summary} = n;
  // Dragged by its name onto another HKX card: it moves there, or is copied with Ctrl held (dragToCard).
  const drag = useDragToCard(owner, (card, copy) => transferTo(ctx, n.id, card, copy, 'feature'));
  const attempt = (fn: () => void) => {
    try {
      fn();
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <div
      ref={rowRef}
      className={'checklist-row' + (moment ? ' moment' : '') + (ctx.selected === n.id ? ' active-item' : '')}
      data-item={n.id}
    >
      {drag.ghostView(title)}
      {/* No checkbox (10-23, docs/mockup-no-checkbox): an item is used while it is there and deleted to stop. */}
      <div
        className="checklist-row-heading"
        onPointerDown={e => !(e.target as HTMLElement).closest('.checklist-row-icons') && drag.begin(e)}
      >
        <button
          className="checklist-row-toggle"
          title={[item.scope, playerOnlyHint(rows(w, a).find(r => r.id === n.notify)?.kind ?? '')]
            .filter(Boolean)
            .join(' · ')}
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
            select(owner);
          }}
        >
          <span>{title}</span>
          {/* A moment's when: an event is a chip, a clip time plain text (graph/cardTheme.css). */}
          <small title={summary} className={moment && /^[\d.]/.test(summary) ? 'time' : undefined}>
            {/* A summary that only repeats the title ("상태 조건 · 상태 조건") is left out. */}
            {summary === title ? '' : summary}
          </small>
        </button>
        {open && (
          <span className="checklist-row-icons">
            {item.category === 'event' && n.notify && (
              <button
                type="button"
                aria-label={tr('복제')}
                title={tr('복제')}
                onClick={() =>
                  attempt(() =>
                    edit(w => {
                      const row = rows(w, a).find(r => r.id === n.notify)!;
                      return duplicate(w, a.uid, n.notify!, row.from.seconds).workspace;
                    })
                  )
                }
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  aria-hidden="true"
                >
                  <path d="M5.5 5.5h7v7h-7zM3.5 10.5v-7h7" />
                </svg>
              </button>
            )}
            {item.removable && (
              <button
                type="button"
                className="danger"
                aria-label={n.kind === 'blend' ? tr('삭제 · 엔진 기본값으로') : tr('삭제')}
                title={n.kind === 'blend' ? tr('지우면 엔진 기본 블렌드를 씁니다.') : tr('삭제')}
                onClick={() => attempt(() => edit(w => deleteFlat(detachInspectorNode(w, n.id), n.id)))}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  aria-hidden="true"
                >
                  <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5" />
                </svg>
              </button>
            )}
          </span>
        )}
      </div>
      {open && item.scope !== tr('이 클립') && <span className="checklist-shared">{item.scope}</span>}
      {open && (
        <div className="checklist-fields">
          <NestedDetailPanel.Provider value={true}>
            <ItemTitle.Provider value={title}>
              {item.category === 'event' || n.notify ? (
                // Moments and timed features alike: 시점 [클립 | 이벤트] first (docs/mockup-moment-timing).
                <MomentFields
                  w={w}
                  action={a}
                  node={n}
                  edit={edit}
                  status={status}
                  globalSettings={ctx.globalSettings}
                />
              ) : n.kind === 'blend' ? (
                <BlendDetails w={w} id={n.id} edit={edit} status={status} />
              ) : (
                <GraphDetails
                  w={w}
                  graph={n.scope}
                  node={n.original}
                  edit={edit}
                  status={status}
                  open={() => select(owner)}
                  selectedAsset=""
                  onGlobalSettings={ctx.globalSettings}
                />
              )}
            </ItemTitle.Provider>
          </NestedDetailPanel.Provider>
        </div>
      )}
      {error && (
        <p role="alert" className="checklist-error">
          {error}
        </p>
      )}
    </div>
  );
}

const airChoices = () =>
  [
    ['deny', tr('지상만')],
    ['allow', tr('공중도')],
    ['only', tr('공중만')],
  ] as const;
/** The 「공중」 playback setting (11-01, from 「+ 설정」): where the HKX may start; the ground only is the default. */
function AirRule({action, edit}: {action: Action; edit: (fn: (w: Workspace) => Workspace) => void}) {
  const air = action.config.air;
  return (
    <DetailRow label={tr('시작 위치')}>
      <div className="qte-seg" role="group" aria-label={tr('시작 위치')}>
        {airChoices().map(([value, name]) => (
          <button
            key={value}
            type="button"
            aria-pressed={air === value}
            onClick={() => edit(w => putAction(w, {...action, config: {...action.config, air: value}}))}
          >
            {name}
          </button>
        ))}
      </div>
    </DetailRow>
  );
}

/** The 「부위」 playback setting (runtime 1.0.9, body.ts): the whole body, or the upper body or one arm while the legs
 *  keep the locomotion. */
/** An action's OAR signal: its name, the graph variable an OAR condition reads, and the other actions sharing it. */
function SignalFields({
  w,
  action,
  edit,
}: {
  w: Workspace;
  action: Action;
  edit: (fn: (w: Workspace) => Workspace) => void;
}) {
  const name = action.config.signal ?? '';
  const variable = signalVariable(name);
  const others = name ? signalUsers(w, name).filter(a => a.uid !== action.uid) : [];
  const [copied, setCopied] = useState(false);
  // One block: an open removable setting lays its fields and its trash out as two grid columns (cardSettings.css).
  return (
    <div className="signal-fields">
      <DetailRow label={tr('OAR 신호')}>
        <input
          aria-label={tr('OAR 신호 이름')}
          value={name}
          maxLength={32}
          placeholder="MyBow_Charge"
          onChange={e => edit(w => setActionSignal(w, action.uid, e.target.value || undefined))}
        />
      </DetailRow>
      {name && !validSignalName(name) && <p className="set-help signal-bad">{tr('영문·숫자·_ 1~32자로 씁니다.')}</p>}
      {name && validSignalName(name) && (
        <DetailRow label={tr('그래프 변수')}>
          <span className="signal-variable">
            <code>{variable}</code>
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard.writeText(variable).then(
                  () => setCopied(true),
                  () => setCopied(false)
                )
              }
              onBlur={() => setCopied(false)}
            >
              {copied ? tr('복사됨') : tr('복사')}
            </button>
          </span>
        </DetailRow>
      )}
      <p className="set-help">
        {tr(
          '이 동작이 재생되는 동안 액터의 그래프 변수가 true입니다. OAR 하위 모드 조건(CompareValues: 그래프 변수 Bool == 1)에 이 이름을 쓰면 그동안 이동 애니메이션을 바꿀 수 있습니다. 같은 이름의 동작끼리 이어지면 끊기지 않습니다. 이름은 모든 모드가 함께 쓰므로 모드 이름을 앞에 붙이세요(예: MyBow_Charge). 경직을 재생하는 동작에는 Staggered를 쓰세요. 닷지로 끊기지 않고 「스태거」 조건이 참이 됩니다(런타임 1.1.9 이상).'
        )}
      </p>
      {others.length > 0 && (
        <p className="set-help">
          {tr('같은 신호: {v0}', {v0: others.map(a => a.config.name || a.config.actionId).join(', ')})}
        </p>
      )}
    </div>
  );
}

/** An action's playback speed (runtime 1.1.7 speed=, speedStart=): the graph float variable the clip plays at, and the
 *  value it is set to when the action starts. */
function SpeedFields({action, edit}: {action: Action; edit: (fn: (w: Workspace) => Workspace) => void}) {
  const name = action.config.speed ?? '',
    start = action.config.speedStart;
  const put = (config: Partial<Action['config']>) =>
    edit(w => putAction(w, {...action, config: {...action.config, ...config}}));
  return (
    <div className="signal-fields">
      <DetailRow label={tr('그래프 변수')}>
        <input
          aria-label={tr('재생 빠르기 변수')}
          value={name}
          maxLength={64}
          placeholder="weaponSpeedMult"
          list="speed-variables"
          onChange={e => put({speed: e.target.value})}
        />
        <datalist id="speed-variables">
          <option value="weaponSpeedMult" />
          <option value="MCO_AttackSpeed" />
        </datalist>
      </DetailRow>
      {name && !validSpeedName(name) && <p className="set-help signal-bad">{tr('영문·숫자·_ 1~64자로 씁니다.')}</p>}
      <DetailRow label={tr('시작 값 지정')} hint={tr('동작을 시작할 때마다 변수를 이 값으로 둡니다.')}>
        <input
          type="checkbox"
          aria-label={tr('시작 값 지정')}
          checked={start !== undefined}
          onChange={e => put({speedStart: e.target.checked ? 1 : undefined})}
        />
      </DetailRow>
      {start !== undefined && (
        <DetailRow label={tr('시작 값')}>
          <NumberInput value={start} min={0.05} max={10} step={0.1} change={speedStart => put({speedStart})} />
        </DetailRow>
      )}
      <p className="set-help">
        {tr(
          '클립을 이 그래프 변수의 값으로 재생합니다(1 = 원래 빠르기). 재생 중에 바뀐 값도 따라갑니다. 바닐라 공격처럼 무기 속도·특전·주문을 따르려면 weaponSpeedMult, HKX 주석(@SGVF)으로 빠르기를 정하는 무브셋은 그 변수(MCO DXP는 MCO_AttackSpeed, 시작 값 1)를 씁니다. 동작 안의 시각(입력 감지·기능 구간·주석 시점)은 클립 시간으로 셉니다. 런타임 1.1.7 이상.'
        )}
      </p>
    </div>
  );
}

function BodyFields({
  w,
  action,
  edit,
}: {
  w: Workspace;
  action: Action;
  edit: (fn: (w: Workspace) => Workspace) => void;
}) {
  return (
    <>
      <DetailRow label={tr('부위')}>
        <select
          aria-label={tr('부위')}
          value={action.config.body ?? ''}
          onChange={e => edit(w => setActionBody(w, action.uid, (e.target.value || undefined) as BodyPart | undefined))}
        >
          <option value="">{tr('전신 (기본)')}</option>
          {bodyParts.map(b => (
            <option key={b} value={b}>
              {b === 'upper' ? tr('상체 — 척추부터 위') : b === 'lower' ? tr('하체 — 골반·다리') : bodyLabel(b)}
            </option>
          ))}
        </select>
      </DetailRow>
      <p className="set-help">
        {action.config.body === 'lower'
          ? tr(
              '골반·다리만 이 HKX이고 상체는 지금 무기 자세 그대로라, 클립 하나가 모든 무기에 맞습니다. 재생하는 동안 HKX의 AMR 주석(animmotion)으로 움직입니다. 3인칭에서만, 잠행 중에는 시작하지 않습니다.'
            )
          : action.config.body
            ? tr('다리는 이동 애니메이션 그대로라 재생하는 동안 걷고 달릴 수 있습니다. 3인칭에서만 재생합니다.')
            : tr('상체나 한쪽 팔을 고르면 재생하는 동안 걷고 달릴 수 있습니다(3인칭).')}
      </p>
      {action.config.body === 'upper' && (
        <>
          <DetailRow label={tr('상체 방향')}>
            <select
              aria-label={tr('상체 방향')}
              value={action.config.facing ?? ''}
              onChange={e => edit(w => setActionFacing(w, action.uid, e.target.value === 'camera'))}
            >
              <option value="">{tr('하체 따라감 (기본)')}</option>
              <option value="camera">{tr('화면 — 카메라가 보는 곳')}</option>
            </select>
          </DetailRow>
          <p className="set-help">
            {action.config.facing === 'camera'
              ? tr(
                  '재생하는 동안 몸이 카메라 쪽으로 돌고, 상체가 카메라의 좌우·위아래를 향합니다(활·석궁·마법 조준). HKX는 정면을 조준하는 자세로 만듭니다. NPC는 하체를 따라갑니다.'
                )
              : tr(
                  '상체가 다리의 기울기·흔들림은 받지 않고 몸통 방향만 따라 돕니다(차지·물약·우산처럼 자세를 몸에 싣는 동작).'
                )}
          </p>
        </>
      )}
      {w.links.some(l => (l.from === action.uid || l.to === action.uid) && l.blend !== undefined) &&
        action.config.body && (
          <p className="set-help">{tr('부위 동작의 전환은 블렌드 대신 도착 동작의 시작 블렌드로 이어집니다.')}</p>
        )}
    </>
  );
}

/** The 「반복 재생」 item (charge, runtime 10-30): the clip plays over and over; at maxHold seconds its key counts as
 *  let go (an on="release" transition goes), else the HKX ends. Deleting the item plays the clip once. */
function LoopRule({action, edit}: {action: Action; edit: (fn: (w: Workspace) => Workspace) => void}) {
  const loop = action.config.loop;
  if (!loop) return null;
  // A part loop (body.ts) may play until it is ended: 0.
  const part = !!action.config.body;
  return (
    <DetailRow
      label={tr('최대 유지(초)')}
      hint={
        part
          ? tr(
              '0이면 끝낼 때까지(끝내기 전환·다른 전환·중단) 반복합니다. 차지 종료가 있으면 시간을 정하세요: 지나면 키를 뗀 것으로 봅니다.'
            )
          : tr(
              '이 시간이 지나면 키를 뗀 것으로 봅니다(차지 종료가 없으면 끝냅니다). NPC는 누르는 키가 없어 이 시간까지 유지합니다. 반복 HKX에는 끝 기준 시각(end-…)을 쓸 수 없습니다.'
            )
      }
    >
      <NumberInput
        value={loop.maxHold}
        min={part ? 0 : 0.1}
        max={600}
        step={0.5}
        change={maxHold => edit(w => putAction(w, {...action, config: {...action.config, loop: {maxHold}}}))}
      />
    </DetailRow>
  );
}

function AddItemMenu({
  groups,
  label,
  add,
  search = true,
}: {
  groups: {title: string; options: ReturnType<typeof contextualAdds>}[];
  label: string;
  add: (o: ReturnType<typeof contextualAdds>[number]) => void;
  /** A short list needs no search box. */
  search?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(''),
    ref = useRef<HTMLDivElement>(null);
  useDismiss(open, ref, () => {
    setOpen(false);
    setQuery('');
  });
  return (
    <div className="checklist-add-menu" ref={ref}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        + {label}
      </button>
      {open && (
        <div className="nowheel">
          {search && (
            <input
              aria-label={tr('{label} 검색', {label})}
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={tr('{label} 검색…', {label})}
            />
          )}
          {groups.map(g => {
            const shown = g.options.filter(o => o.label.includes(query));
            return shown.length ? (
              <div key={g.title} className="checklist-add-group" role="group" aria-label={g.title}>
                <small>{g.title}</small>
                {shown.map((o, i) => (
                  <button
                    key={i}
                    disabled={!!o.disabled}
                    title={o.disabled}
                    onClick={() => {
                      add(o);
                      setOpen(false);
                      setQuery('');
                    }}
                  >
                    {o.label
                      .replace(tr('앞에 블렌드 추가'), tr('블렌드(시작)'))
                      .replace(tr('뒤에 블렌드 추가'), tr('블렌드(종료)'))
                      .replace(/ 추가$/, '')}
                    {o.disabled && <small> · {o.disabled}</small>}
                    {!o.disabled && o.note && <small> · {o.note}</small>}
                  </button>
                ))}
              </div>
            ) : null;
          })}
          {!groups.some(g => g.options.length) && <small>{tr('현재 동작에 추가할 항목이 없습니다.')}</small>}
        </div>
      )}
    </div>
  );
}

/** The events this clip sends (its HKX annotations) and what each does here: read only. Registered
 *  functions come from the event registry node; unregistered annotations can be registered. AMR root
 *  motion data is not an event; a paired clip's "NPC"/"2_" prefix names the sending actor. */
function HkxEvents({
  clip,
  owner,
  action,
  step,
  pair,
}: {
  clip: string;
  owner: string;
  action: string;
  step?: string;
  pair: boolean;
}) {
  const {w, edit} = useContext(ChecklistContext)!;
  const [open, setOpen] = useFold(`checklist:section:${w.id}:${owner}:hkxEvents`);
  useEffect(() => {
    const unfold = (e: Event) => {
      const d = (e as CustomEvent<{id: string; open: boolean}>).detail;
      if (d.id === owner) setOpen(d.open);
    };
    addEventListener('card-unfold', unfold);
    return () => removeEventListener('card-unfold', unfold);
  }, [owner]);
  const annotations = useClipAnnotations(w).get(clipKey(clip));
  const sent = useMemo(
    () =>
      annotations?.flatMap(a => {
        const e = sentEvent(a.text, pair);
        return e ? [{...e, time: a.time}] : [];
      }),
    [annotations, pair]
  );
  const entries = useMemo(() => new Map(renderedRegistry(w).map(e => [eventKey(e.name), e])), [w]);
  // An HKX that sends nothing shows no events section (unify ⑩); an unread one still says how to see them.
  if (sent?.length === 0) return null;
  return (
    <section className="checklist-section hkx-events">
      <div className="checklist-section-title">
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          {/* What this section is goes to the help of its name (10-20, docs/mockup-ux-polish ④). */}
          <HelpTip
            label={tr('이벤트 · HKX 주석')}
            help={tr(
              '이 HKX가 보내는 이벤트를 HKX 주석에서 읽어 보여 줍니다(읽기 전용). 데스크톱 앱에서 HKX 원본 파일을 연결하면 보입니다. 이벤트 기능은 이벤트 등록에서 편집합니다. 주석 AI.명령|값은 등록 없이 그 시점에 실행됩니다.'
            )}
          >
            <span className="help-tip-label">{tr('이벤트')}</span>
          </HelpTip>{' '}
          <span className="section-count">{sent?.length ?? 0}</span>
        </button>
      </div>
      {open && (
        <>
          {!sent && <p className="hkx-events-hint">{tr('HKX 원본 파일을 연결하면 보입니다.')}</p>}
          {sent?.length === 0 && <p className="hkx-events-hint">{tr('보내는 이벤트 없음')}</p>}
          {sent?.map((e, i) => {
            const entry = entries.get(eventKey(e.name)),
              fns = entry?.row?.functions ?? [],
              uses = entry ? ownUseLabels(entry.uses, action, step) : [];
            const title = (
              <div className="hkx-event-name">
                {e.role && <span className={'hkx-event-role ' + e.role}>{roleLabel[e.role]}</span>}
                {e.command ? 'AI.' + e.values : e.name}
                {!e.command && e.values && (
                  <span className="hkx-event-values">
                    {' '}
                    {tr('· 값')} {e.values.split('|').join(', ')}
                  </span>
                )}
              </div>
            );
            // "AI.Command|..." runs at once, declared nowhere (runtime 0.12.274).
            if (e.command) {
              const summary = commandSummary(e.values);
              return (
                <div key={i} className="hkx-event copyable nodrag nopan">
                  <span className="hkx-event-time">{e.time.toFixed(2)}</span>
                  <div className="hkx-event-body">
                    {title}
                    {summary ? (
                      <div className="hkx-event-fn">
                        {tr('주석 명령')} · {summary}
                      </div>
                    ) : (
                      <div className="hkx-event-state warn">
                        {commandUsage(e.values)
                          ? tr('알 수 없는 주석 명령 · {usage} 형식으로 값을 모두 적어야 합니다', {
                              usage: commandUsage(e.values)!,
                            })
                          : tr('알 수 없는 주석 명령')}
                      </div>
                    )}
                  </div>
                </div>
              );
            }
            // "name|value" makes the whole text the event name, which no registry may hold: never sent.
            if (e.values)
              return (
                <div key={i} className="hkx-event unregistered copyable nodrag nopan">
                  <span className="hkx-event-time">{e.time.toFixed(2)}</span>
                  <div className="hkx-event-body">
                    {title}
                    <div className="hkx-event-state warn">
                      {tr('「|」가 든 주석은 게임에서 발생하지 않습니다 · 흔들림은 AI.CamShake|세기|시간으로 적으세요')}
                    </div>
                  </div>
                </div>
              );
            // The game itself handles vanilla behavior and SoundPlay events: nothing to register here.
            if (!entry && vanillaName(e.name))
              return (
                <div key={i} className="hkx-event unregistered copyable nodrag nopan">
                  <span className="hkx-event-time">{e.time.toFixed(2)}</span>
                  <div className="hkx-event-body">
                    {title}
                    <div className="hkx-event-state">{tr('게임 이벤트')}</div>
                  </div>
                </div>
              );
            if (!entry)
              return (
                <div key={i} className="hkx-event unregistered copyable nodrag nopan">
                  <span className="hkx-event-time">{e.time.toFixed(2)}</span>
                  <div className="hkx-event-body">
                    {title}
                    <div className="hkx-event-state">
                      {tr('미등록')}
                      <button
                        onClick={ev => {
                          // The card would select itself on this click; the registry is the target.
                          ev.stopPropagation();
                          edit(w => addEventRow(w, e.name));
                          showRegistry(e.name);
                        }}
                      >
                        {tr('＋ 등록')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            return (
              <div
                key={i}
                className="hkx-event copyable nodrag nopan"
                title={tr('이벤트 등록 카드에서 이 이벤트 보기')}
                onClick={ev => {
                  ev.stopPropagation();
                  showRegistry(e.name);
                }}
              >
                <span className="hkx-event-time">{e.time.toFixed(2)}</span>
                <div className="hkx-event-body">
                  {title}
                  {!!fns.length && (
                    <div className="hkx-event-fn">{fns.map(f => functionSummary(f.values)).join(' / ')}</div>
                  )}
                  {!!uses.length && <div className="hkx-event-use">{uses.join(' / ')}</div>}
                  {!fns.length && !uses.length && (
                    <div className="hkx-event-state">
                      {entry.uses.length ? tr('이 동작에서 쓰지 않음') : tr('그래프 등록만 · 기능 없음')}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {!!sent?.length && (
            <p className="hkx-events-hint">
              <button
                onClick={ev => {
                  ev.stopPropagation();
                  showRegistry();
                }}
              >
                {tr('이벤트 등록에서 편집')}
              </button>
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** Settings no card holds: none in format 6 (every item belongs to its HKX card). */
export function UnassignedSettings() {
  return null;
}
