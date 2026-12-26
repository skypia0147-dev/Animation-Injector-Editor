import {commandParts} from '../annotationCommands.ts';
import {useMemo, useState} from 'react';
import type {Action, Effect, Workspace} from '../workspace.ts';
import {putAction} from '../workspace.ts';
import type {Mark} from '../model.ts';
import {clipEffects, setClipEffects} from '../clipEffects.ts';
import {
  actionClip,
  clipBlocked,
  clipToEvent,
  costToEvent,
  eventToClip,
  fmt,
  hkxMoments,
  moveFunction,
  offChoices,
  otherSenders,
  sentEvents,
  setOffEvent,
  slotOfOp,
  slotOps,
  slotToEvent,
  type CommandMoment,
  type RegistryMoment,
  type Sent,
  type SlotKey,
} from './hkxMoments.ts';
import {EffectDetails} from '../ui/details/EffectDetails.tsx';
import {NotifyDetails} from '../timeline/Details.tsx';
import {timelineRows, patch, slots} from '../timeline/model.ts';
import {isRecovery} from '../clipRecovery.ts';
import {ClipBar, type BarTick} from './ClipBar.tsx';
import {barToMark, barToSeconds, markToBar, type BarTime} from './clipBar.ts';
import {GraphDetails} from './GraphDetails.tsx';
import type {FlatNode} from './flat.ts';
import {useClipAnnotations, clipDurations, clipKey, roleLabel} from './annotations.ts';
import {showRegistry} from './RegistryCard.tsx';
import {
  eventKey,
  functionParts,
  needsValues,
  hasRegistryValues,
  nodeValues,
  opInfo,
  ragdollLabels,
  strikeChoices,
  gripChoices,
  isGrip,
  registryFields,
  windowOns,
  runValues,
  setNodeValues,
  settingLabels,
  valueFields,
  valuePart,
  type EventOp,
  type EventRow,
  playerOnlyHint,
} from '../eventRegistry.ts';
import {tr} from '../i18n/korean.ts';
import {openAfterSwitch, openedBySwitch, registryKey, switchTo} from './momentOpen.ts';

// The HKX card's moment items edit in place (10-23, docs/mockup-inline-moments, docs/mockup-moment-timing): every
// item starts with 시점 [클립 | 이벤트]. A clip time is the action's own; an event is the registry's (global) for a
// clip-time function, a window, a cost and the shot, and the action's own for a move-key recovery and a vanilla
// cancel. A registered function's numbers are this node's (runtime 0.12.281, docs/mockup-event-node-values). An HKX
// annotation command (AI.) is read only.

type Edit = (fn: (w: Workspace) => Workspace) => void;

/** A moment's timing: the clip or an event. `clip` undefined: neither is chosen yet (an older 활 발사 that only shot
 *  on the button's release). */
export function WhenSwitch({
  clip,
  disabled,
  choose,
  label = tr('시점'),
}: {
  clip: boolean | undefined;
  disabled?: {clip?: string; event?: string};
  choose: (clip: boolean) => void;
  label?: string;
}) {
  return (
    <div className="moment-line">
      <span className="moment-label">{label}</span>
      <span className="moment-seg" role="group" aria-label={label}>
        <button
          type="button"
          aria-pressed={clip === true}
          disabled={clip !== true && !!disabled?.clip}
          title={disabled?.clip}
          onClick={() => clip !== true && choose(true)}
        >
          {tr('클립')}
        </button>
        <button
          type="button"
          aria-pressed={clip === false}
          disabled={clip !== false && !!disabled?.event}
          title={disabled?.event}
          onClick={() => clip !== false && choose(false)}
        >
          {tr('이벤트')}
        </button>
      </span>
    </div>
  );
}

/** The action's clip length (seconds) once its HKX is read; undefined in the browser or without a source. */
export function useClipLength(w: Workspace, action: Action | undefined) {
  // Reading the annotations also reads the length: this keeps a finished read drawing again.
  useClipAnnotations(w);
  return action ? clipDurations(w).get(clipKey(actionClip(w, action))) : undefined;
}
/** The clip bar's length and ticks: the action's HKX's annotation times (docs/mockup-clip-bar). */
export function useClipBar(w: Workspace, action: Action | undefined): {length: number | undefined; ticks: BarTick[]} {
  const length = useClipLength(w, action);
  const annotations = useClipAnnotations(w).get(clipKey(action ? actionClip(w, action) : ''));
  const ticks = useMemo(() => (annotations ?? []).map(n => ({t: n.time, name: n.text})), [annotations]);
  return {length, ticks};
}
const noEventsText = () => tr('이 HKX가 보내는 이벤트가 없습니다(HKX 원본을 연결하면 보입니다).');
/** The events a timing can name: the project's (`names`, registered or used) and the ones the action's HKX sends
 *  (11-30: an end at Precision's recoilStop needed the event registered by hand first). */
export function useEventChoices(w: Workspace, action: Action | undefined, names: string[]): string[] {
  const annotations = useClipAnnotations(w).get(clipKey(action ? actionClip(w, action) : ''));
  const key = names.join('\u0000');
  return useMemo(
    () => [...new Set([...names, ...sentEvents(annotations, !!action?.pair).map(e => e.name)])].sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, annotations, action?.pair]
  );
}
export function useSentEvents(w: Workspace, action: Action) {
  const annotations = useClipAnnotations(w).get(clipKey(actionClip(w, action)));
  return useMemo(() => sentEvents(annotations, !!action.pair), [annotations, action.pair]);
}

/** The event a clip-time item moves to (user request 11-02): 「이벤트」 opens this with none chosen, and the item
 *  moves (a window, a cost or a function is registered) only when one is picked. */
function EventPick({events, pick}: {events: Sent[]; pick: (name: string) => void}) {
  return (
    <div className="moment-line">
      <span className="moment-label">{tr('이벤트')}</span>
      <span className="moment-inline">
        <select
          aria-label={tr('이벤트')}
          value=""
          onChange={e => {
            const to = events.find(x => eventKey(x.name) === e.target.value)?.name;
            if (to) pick(to);
          }}
        >
          <option value="" disabled>
            {tr('이벤트 선택…')}
          </option>
          {events.map(x => (
            <option key={eventKey(x.name)} value={eventKey(x.name)}>
              {x.name}
            </option>
          ))}
        </select>
      </span>
    </div>
  );
}

/** A clip-time function: its time on the clip bar, then its settings. */
function ClipEffectFields({w, action, effect, edit}: {w: Workspace; action: Action; effect: Effect; edit: Edit}) {
  const {length, ticks} = useClipBar(w, action);
  const events = useSentEvents(w, action);
  const change = (next: Effect) =>
    edit(w => {
      const a = structuredClone(w.actions.find(x => x.uid === action.uid)!);
      setClipEffects(
        a,
        clipEffects(a).map(e => (e.id === next.id ? next : e))
      );
      return putAction(w, a);
    });
  const at = Number(effect.values.at ?? 0);
  const [picking, setPicking] = useState(false);
  return (
    <div className="moment-fields">
      <WhenSwitch
        clip={!picking}
        disabled={{event: events.length ? undefined : noEventsText()}}
        choose={clip => setPicking(!clip)}
      />
      {picking && (
        <EventPick
          events={events}
          pick={to => edit(w => switchTo(action.uid, {event: to})(clipToEvent(w, action.uid, effect.id, to)))}
        />
      )}
      {!picking && (
        <ClipBar
          label={tr('시각')}
          length={length}
          ticks={ticks}
          at={at}
          others={clipEffects(action)
            .filter(e => e.id !== effect.id)
            .map(e => Number(e.values.at ?? 0))}
          onAt={t => change({...effect, values: {...effect.values, at: fmt(barToSeconds(t, length, at))}})}
        />
      )}
      <EffectDetails effect={effect} timeline pair={!!action.pair} self={!action.pair} change={change} />
    </div>
  );
}

// ── windows, cost and recovery (docs/mockup-moment-timing) ───────────────────────
/** Which timing layout a timeline item takes in the card; undefined keeps its own detail fields (transitions, the
 *  carry's moments, a pair's grouped effects, a rotation locked for the whole clip). */
export function timingKind(action: Action, id: string): 'slot' | 'cost' | 'recovery' | undefined {
  const key = id.startsWith('pair:') ? id.slice(5) : id;
  if ((slots as readonly string[]).includes(key))
    return key === 'rotate' && !action.pair && action.config.rotationLocked ? undefined : 'slot';
  if (key === 'cost') return 'cost';
  if (isRecovery(id)) return 'recovery';
  return undefined;
}
const toClip = (m: Mark): Mark => ({...m, basis: 'seconds', event: '', fallback: false, fallbackBasis: 'seconds'});

function TimingFields({w, action, id, edit}: {w: Workspace; action: Action; id: string; edit: Edit}) {
  const kind = timingKind(action, id)!;
  const row = timelineRows(w, action).find(r => r.id === id);
  const {length, ticks} = useClipBar(w, action);
  const sent = useSentEvents(w, action);
  const [picking, setPicking] = useState(false);
  if (!row) return null;
  const pair = id.startsWith('pair:');
  // A recovery's event is the action's own; a window's and a cost's is the registry's.
  const own = kind === 'recovery';
  // A recovery may also wait for a registered event (11-27): a clip an animation replacer gives (OAR/DAR, as MCO's)
  // has no file of its own to read annotations from, and the runtime takes any event the actor's graph sends.
  const events: Sent[] = own
    ? [
        ...sent,
        ...(w.eventRegistry ?? [])
          .filter(r => r.name && !sent.some(s => eventKey(s.name) === eventKey(r.name)))
          .map(r => ({name: r.name, times: [], roles: new Set<'initiator' | 'receiver'>()})),
      ]
    : sent;
  const isEvent = own && row.from.basis === 'event';
  const set = (change: {from?: Mark; until?: Mark}) => edit(w => patch(w, action.uid, id, change));
  // 「이벤트」 opens the picker; the item moves to an event only when one is picked (user request 11-02).
  const choose = (clip: boolean) => {
    setPicking(!clip);
    if (clip && own && isEvent)
      set({from: toClip(row.from), ...(row.until?.basis === 'event' ? {until: toClip(row.until)} : {})});
  };
  const pick = (to: string) => {
    setPicking(false);
    if (own) set({from: {...row.from, basis: 'event', event: to, fallback: false, fallbackBasis: 'seconds'}});
    else
      edit(w =>
        switchTo(action.uid, {event: to})(
          kind === 'slot' ? slotToEvent(w, action.uid, id as SlotKey, to) : costToEvent(w, action.uid, to)
        )
      );
  };
  const ranged = kind === 'slot';
  // A pair's track counts from the start only; 「끝」 is the clip's length there.
  const untilMark = (m: Mark, t: BarTime) =>
    pair && typeof t !== 'number' ? {...toClip(m), seconds: barToSeconds(t, length, m.seconds)} : barToMark(m, t);
  const eventChoice = (
    <select
      aria-label={tr('이벤트')}
      value={eventKey(row.from.event)}
      onChange={e => {
        const to = events.find(x => eventKey(x.name) === e.target.value)?.name;
        if (to) set({from: {...row.from, event: to}});
      }}
    >
      {!events.some(x => eventKey(x.name) === eventKey(row.from.event)) && (
        <option value={eventKey(row.from.event)}>{row.from.event}</option>
      )}
      {events.map(x => (
        <option key={eventKey(x.name)} value={eventKey(x.name)}>
          {x.name}
        </option>
      ))}
    </select>
  );
  return (
    <div className="moment-fields">
      <WhenSwitch
        clip={!isEvent && !picking}
        disabled={{
          event: pair ? tr('페어 트랙은 클립 시각으로만 정합니다.') : events.length ? undefined : noEventsText(),
        }}
        choose={choose}
      />
      {picking && !isEvent ? (
        <EventPick events={events} pick={pick} />
      ) : isEvent ? (
        <>
          <div className="moment-line">
            <span className="moment-label">{tr('이벤트')}</span>
            <span className="moment-inline">
              {eventChoice}
              <span
                className="moment-own"
                title={tr('이 동작이 직접 기다리는 이벤트입니다. 다른 HKX에는 영향이 없습니다.')}
              >
                {tr('이 동작만')}
              </span>
            </span>
          </div>
        </>
      ) : ranged && row.until ? (
        <ClipBar
          label={tr('구간')}
          length={length}
          ticks={ticks}
          span={[markToBar(row.from), markToBar(row.until)]}
          onSpan={(from, until) =>
            set({
              from: {...toClip(row.from), seconds: barToSeconds(from, length, row.from.seconds)},
              until: untilMark(row.until!, until),
            })
          }
        />
      ) : (
        <ClipBar
          label={kind === 'recovery' ? tr('열림') : tr('시각')}
          length={length}
          ticks={ticks}
          at={markToBar(row.from)}
          onAt={t => set({from: {...toClip(row.from), seconds: barToSeconds(t, length, row.from.seconds)}})}
        />
      )}
    </div>
  );
}

/** A moment item's fields in the card: a clip-time function's own layout; a window, cost, recovery or cancel starts
 *  with its timing, then the rest of its detail fields; the camera restore and the carry's moments keep theirs. */
export function MomentFields({
  w,
  action,
  node,
  edit,
  status,
  globalSettings,
}: {
  w: Workspace;
  action: Action;
  node: FlatNode;
  edit: Edit;
  status: (s: string) => void;
  globalSettings: () => void;
}) {
  // A clip-time function of an ordinary action or a pair alike (a pair's names its role in its settings).
  const effect = node.notify?.startsWith('effect:')
    ? clipEffects(action).find(e => 'effect:' + e.id === node.notify)
    : undefined;
  if (effect) return <ClipEffectFields w={w} action={action} effect={effect} edit={edit} />;
  if (node.notify) {
    const timed = !!timingKind(action, node.notify);
    return (
      <>
        {timed && <TimingFields w={w} action={action} id={node.notify} edit={edit} />}
        <NotifyDetails w={w} action={action} id={node.notify} edit={edit} card timing={timed} />
      </>
    );
  }
  return (
    <GraphDetails
      w={w}
      graph={node.scope}
      node={node.original}
      edit={edit}
      status={status}
      open={() => {}}
      selectedAsset=""
      onGlobalSettings={globalSettings}
    />
  );
}

// ── what this HKX sends: registered functions and annotation commands ───────────────────────────
/** The registered functions of the events this action's HKX sends, and its AI. annotation commands. */
export function useHkxMoments(w: Workspace, action: Action | undefined) {
  const clip = action ? actionClip(w, action) : '';
  const annotations = useClipAnnotations(w).get(clipKey(clip));
  return useMemo(() => hkxMoments(w, action, annotations), [w, action, annotations]);
}
const Roles = ({roles}: {roles: Set<'initiator' | 'receiver'>}) => (
  <>
    {[...roles].map(r => (
      <span key={r} className={'moment-role ' + r}>
        {roleLabel[r]}
      </span>
    ))}
  </>
);

/** Where a registry function is shown from a card: the registry node, that event's row open. */
export const RegistryLink = ({event, text}: {event: string; text: string}) => (
  <button type="button" className="moment-link" onClick={() => showRegistry(event)}>
    {text} ↗
  </button>
);
/** What a registry function acts with, as the registry sets it (a spell, a ragdoll's direction), read only here. */
function RegistryPart({event, values}: {event: string; values: Record<string, string>}) {
  const keys = registryFields(values.op);
  if (!keys.length) return null;
  // A strike's whom and how (runtime 0.12.293): each choice as the registry set it, the hit choice an area's only.
  const choice = (key: string) =>
    strikeChoices[key]().find(([x]) => x === (values[key] ?? strikeChoices[key]()[0][0]))?.[1];
  const text =
    values.op === 'attackDataOn'
      ? [values.name || tr('공격 데이터 미지정'), Number(values.duration) ? values.duration + tr('초') : '']
          .filter(Boolean)
          .join(' · ')
      : windowOns.includes(values.op)
        ? Number(values.duration)
          ? values.duration + tr('초')
          : tr('없음')
        : values.op === 'cost'
          ? values.measure === 'percent'
            ? tr('최대치의 %')
            : tr('수치')
          : values.op === 'ragdoll'
            ? (ragdollLabels[values.direction ?? 'down'] ?? values.direction)
            : values.op === 'sound'
              ? values.file || [values.plugin, values.form].filter(Boolean).join(' · ') || tr('등록에 소리가 없습니다')
              : values.op === 'modEvent'
                ? [values.name, values.text].filter(Boolean).join(' · ')
                : values.op === 'animEvent'
                  ? values.name || tr('이벤트 미지정')
                  : values.op === 'graphSet'
                    ? values.name
                      ? values.name + ' = ' + (values.value ?? '0')
                      : tr('변수 미지정')
                    : isGrip(values.op)
                      ? [
                          gripChoices.hand().find(([x]) => x === values.hand)?.[1] ?? tr('손 미정'),
                          gripChoices.view().find(([x]) => x === (values.view ?? 'third'))?.[1],
                        ].join(' · ')
                      : values.op === 'strike'
                        ? [
                            choice('pick'),
                            values.pick === 'area' && choice('hit'),
                            choice('hand'),
                            choice('block'),
                            values.reaction && values.reaction !== 'none' && choice('reaction'),
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : [values.plugin, values.form].filter(Boolean).join(' · ') ||
                          (values.op === 'globalSet' ? tr('등록에 전역 값이 없습니다') : tr('등록에 마법이 없습니다'));
  // A window's span and a cost's unit are the registry's too (runtime 11-02, 10-31).
  const label =
    values.op === 'attackDataOn'
      ? tr('공격 데이터')
      : windowOns.includes(values.op)
        ? tr('지속 시간')
        : values.op === 'cost'
          ? settingLabels.measure
          : values.op === 'ragdoll'
            ? settingLabels.direction
            : values.op === 'strike'
              ? tr('대상·방식')
              : values.op === 'sound'
                ? tr('소리')
                : values.op === 'globalSet'
                  ? tr('전역 값')
                  : values.op === 'modEvent' || values.op === 'animEvent'
                    ? tr('이벤트')
                    : values.op === 'graphSet'
                      ? tr('그래프 변수')
                      : isGrip(values.op)
                        ? tr('손·인칭')
                        : tr('마법');
  return (
    <div className="moment-line">
      <span className="moment-label">{label}</span>
      <span className="moment-inline">
        <code>{text}</code>
        <RegistryLink event={event} text={tr('등록에서 바꾸기')} />
      </span>
    </div>
  );
}
/** One registry function's numbers on this node, and where to copy them from another node. */
function NodeValueFields({
  w,
  action,
  row,
  fn,
  edit,
}: {
  w: Workspace;
  action: Action;
  row: EventRow;
  fn: Effect;
  edit: Edit;
}) {
  const others = w.actions.filter(x => x.uid !== action.uid && nodeValues(x, row, fn));
  return (
    <>
      <EffectDetails
        effect={{id: fn.id, values: runValues(action, row, fn)}}
        timeline
        valuesOnly
        change={next => edit(w => setNodeValues(w, action.uid, row, fn, next.values))}
      />
      {!!valueFields(fn.values.op).length && (
        <div className="moment-footer">
          <span />
          {others.length ? (
            <select
              aria-label={tr('다른 노드 값 가져오기')}
              value=""
              onChange={e => {
                const from = others.find(x => x.uid === e.target.value);
                if (from) edit(w => setNodeValues(w, action.uid, row, fn, nodeValues(from, row, fn)));
              }}
            >
              <option value="">{tr('다른 노드 값 가져오기…')}</option>
              {others.map(x => (
                <option key={x.uid} value={x.uid}>
                  {x.config.name} · {functionParts(valuePart(nodeValues(x, row, fn)!)).join(' · ') || tr('기본값')}
                </option>
              ))}
            </select>
          ) : (
            <span className="moment-note">{tr('가져올 다른 노드 값 없음')}</span>
          )}
        </div>
      )}
    </>
  );
}

/** An event this HKX sends, picked in the card by its name only (10-27): the current one stays listed when the HKX is not read or no
 *  longer sends it; `none` adds a first choice for no event. */
function EventChoice({
  events,
  value,
  label,
  none,
  change,
}: {
  events: {name: string; times: number[]}[];
  value: string | null;
  label: string;
  none?: string;
  change: (to: string | null) => void;
}) {
  const key = value === null ? '' : eventKey(value);
  return (
    <select
      aria-label={label}
      value={key}
      onChange={e => {
        if (!e.target.value) return change(null);
        const to = events.find(x => eventKey(x.name) === e.target.value)?.name;
        if (to) change(to);
      }}
    >
      {none !== undefined && <option value="">{none}</option>}
      {value !== null && !events.some(x => eventKey(x.name) === key) && <option value={key}>{value}</option>}
      {events.map(x => (
        <option key={eventKey(x.name)} value={eventKey(x.name)}>
          {x.name}
        </option>
      ))}
    </select>
  );
}

/** A window's off event: this HKX's events (with the time it sends each first), then the others'. */
function OffChoice({
  choices,
  value,
  change,
}: {
  choices: ReturnType<typeof offChoices>;
  value: string | null;
  change: (to: string | null) => void;
}) {
  const key = value === null ? '' : eventKey(value);
  const all = [...choices.here.map(x => x.name), ...choices.others.map(x => x.name)];
  return (
    <select
      aria-label={tr('끄는 시점')}
      value={key}
      onChange={e => change(all.find(x => eventKey(x) === e.target.value) ?? null)}
    >
      <option value="">{tr('끄는 이벤트 없음')}</option>
      {value !== null && !all.some(x => eventKey(x) === key) && <option value={key}>{value}</option>}
      {choices.here.length > 0 && (
        <optgroup label={tr('이 HKX')}>
          {choices.here.map(x => (
            <option key={eventKey(x.name)} value={eventKey(x.name)}>
              {x.times.length ? `${x.name} · ${fmt(Math.min(...x.times))}${tr('초')}` : x.name}
            </option>
          ))}
        </optgroup>
      )}
      {choices.others.length > 0 && (
        <optgroup label={tr('다른 HKX')}>
          {choices.others.map(x => (
            <option key={eventKey(x.name)} value={eventKey(x.name)}>
              {x.from ? `${x.name} · ${x.from}` : x.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}

/** A registered function of an event this HKX sends (docs/mockup-event-node-values): the registry decides the event
 *  and what it acts with; this node holds the numbers it runs with here. A window's on function carries its off
 *  function (docs/mockup-moment-timing). */
export function RegistryMomentRow({
  w,
  action,
  item,
  edit,
}: {
  w: Workspace;
  action: Action;
  item: RegistryMoment;
  edit: Edit;
}) {
  const [open, setOpen] = useState(() => openedBySwitch(`${action.uid}|${item.key}`));
  const annotations = useClipAnnotations(w);
  const events = useSentEvents(w, action);
  const rowOf = (event: string) => w.eventRegistry?.find(r => eventKey(r.name) === eventKey(event));
  const row = rowOf(item.event),
    offRow = item.off ? rowOf(item.off.event) : undefined;
  if (!row) return null;
  const op = item.fn.values.op;
  const name = opInfo[op as EventOp]?.label ?? op;
  const run = runValues(action, row, item.fn);
  // A cost or a time scale runs only with this node's numbers (runtime 0.12.281).
  const missing = needsValues(op) && !nodeValues(action, row, item.fn) && !hasRegistryValues(item.fn.values);
  const slot = slotOfOp(op);
  const off = item.off ? {event: item.off.event, fn: item.off.fn.id} : null;
  // The registry is global: what this project's other HKX sending the event run changes with it.
  const shared = otherSenders(w, action, item.event, annotations);
  const blocked = clipBlocked(action, op, shared);
  const move = (to: string | null) => {
    if (!to) return;
    edit(w => {
      const moved = moveFunction(w, item.event, item.fn.id, to);
      if (moved.fn) openAfterSwitch(`${action.uid}|${registryKey(to, moved.fn)}`);
      return moved.w;
    });
  };
  const backToClip = () =>
    edit(w => {
      const back = eventToClip(w, action.uid, item.event, item.fn.id, item.sent.times[0] ?? 0, off);
      if (back.item) openAfterSwitch(`${action.uid}|${back.item}`);
      return back.w;
    });
  return (
    <div className={'checklist-row moment registry-moment' + (missing ? ' missing' : '')}>
      <div className="checklist-row-heading">
        {/* What on the left (the function and its numbers), when on the right (docs/mockup-design-unify A). */}
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          <span title={playerOnlyHint(op) || undefined}>{name}</span>
          {(missing || functionParts(run).length > 0) && (
            <em className="row-par">{missing ? tr('수치를 넣으세요') : functionParts(run).join(' · ')}</em>
          )}
          <small title={item.event}>{item.off ? item.event + ' → ' + item.off.event : item.event}</small>
        </button>
      </div>
      {open && (
        <div className="checklist-fields moment-fields">
          <WhenSwitch clip={false} disabled={{clip: blocked || undefined}} choose={clip => clip && backToClip()} />
          <div className="moment-line">
            <span className="moment-label">{slot ? tr('켜는 이벤트') : tr('이벤트')}</span>
            <span className="moment-inline">
              <EventChoice events={events} value={item.event} label={tr('이벤트')} change={move} />
              <RegistryLink event={item.event} text={tr('등록')} />
            </span>
          </div>
          {slot && (
            <div className="moment-line">
              <span className="moment-label">{tr('끄는 시점')}</span>
              <span className="moment-inline">
                <OffChoice
                  choices={offChoices(w, action, annotations, slotOps[slot][1])}
                  value={item.off ? item.off.event : null}
                  change={to => edit(w => setOffEvent(w, slot, off, to))}
                />
              </span>
            </div>
          )}
          {shared.length > 0 && (
            <p className="moment-note">
              {tr('전역 기능입니다: {names}도 {event}를 보내므로 여기서 바꾸면 함께 바뀝니다.', {
                names: shared.map(a => a.config.name).join(', '),
                event: item.event,
              })}
            </p>
          )}
          <RegistryPart event={item.event} values={item.fn.values} />
          <NodeValueFields w={w} action={action} row={row} fn={item.fn} edit={edit} />
          {missing && (
            <p className="moment-note warn">
              {tr('수치가 비어 있으면 이 HKX에서 {event}가 와도 실행하지 않습니다.', {event: item.event})}
            </p>
          )}
          {item.off && offRow && (
            <>
              <div className="moment-line">
                <span className="moment-label">{opInfo[item.off.fn.values.op as EventOp]?.label}</span>
              </div>
              <NodeValueFields w={w} action={action} row={offRow} fn={item.off.fn} edit={edit} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** An AI. annotation command of this HKX: shown, never edited (it lives in the HKX). */
export function CommandMomentRow({item}: {item: CommandMoment}) {
  const [open, setOpen] = useState(false);
  const all = [...item.rows, ...item.off].sort((a, b) => a.time - b.time);
  const times =
    item.rows.map(r => fmt(r.time)).join(' · ') +
    (item.off.length ? ' → ' + item.off.map(r => fmt(r.time)).join(' · ') : '');
  const parts = item.rows.length === 1 ? commandParts(item.rows[0].values) : [];
  return (
    <div className={'checklist-row moment annotation-moment' + (item.rows.length ? '' : ' bad')}>
      <div className="checklist-row-heading">
        {/* What on the left (the function and its values), when on the right: the HKX annotation's time, plain text
            since it points at nothing to open (docs/mockup-design-unify A). */}
        <button
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          title={tr('HKX 주석에서 만든 항목입니다. 끄거나 고치려면 HKX의 주석을 고치세요.')}
        >
          <span>{item.label}</span>
          {item.rows.length > 1 ? (
            <em className="row-par">{tr('{n}곳', {n: item.rows.length})}</em>
          ) : (
            parts.length > 0 && <em className="row-par">{parts.join(' · ')}</em>
          )}
          <small className="time">
            {tr('HKX 주석')} · {item.rows.length ? times : item.bad.map(b => fmt(b.time)).join(' · ')}
            {tr('초')}
          </small>
        </button>
      </div>
      {open && (
        <div className="checklist-fields moment-fields">
          {all.length > 0 && (
            <table className="moment-table copyable nodrag nopan">
              <thead>
                <tr>
                  <th>{tr('시각')}</th>
                  <th>{tr('보내는 쪽')}</th>
                  <th>{tr('주석')}</th>
                </tr>
              </thead>
              <tbody>
                {all.map((r, i) => (
                  <tr key={i}>
                    <td>
                      {fmt(r.time)}
                      {tr('초')}
                    </td>
                    <td>
                      <Roles roles={r.roles} />
                    </td>
                    <td>
                      <code>AI.{r.text}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {item.bad.map((b, i) => (
            <p key={i} className="moment-note warn copyable nodrag nopan">
              {fmt(b.time)}
              {tr('초')} <code>{b.text}</code> ·{' '}
              {b.usage
                ? tr('실행되지 않습니다. {usage} 형식으로 값을 모두 적어야 합니다.', {usage: b.usage})
                : tr('실행되지 않습니다. 없는 명령입니다.')}
            </p>
          ))}
          <p className="moment-note">
            {tr('HKX 파일 안의 주석에서 만든 항목입니다. 끄거나 값을 바꾸려면 HKX_Edit에서 주석을 고치세요.')}
          </p>
        </div>
      )}
    </div>
  );
}
