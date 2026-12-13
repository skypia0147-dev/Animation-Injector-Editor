import {pairedRigs} from '../pairedRigs.ts';
import type {BranchTest} from './conditions.ts';
import {tr} from '../i18n/korean.ts';
import {multiValueField, valuesError, valuesOf} from './multiValue.ts';
import {gameControlLabel, gameControls} from '../keys.ts';

type Definition = {
  label: string;
  category: string;
  choices?: readonly (readonly [string, string])[];
  numeric?: boolean;
  /** A comparison the check may go without (falling: rising or falling only, or how far it has fallen too). */
  optionalNumeric?: boolean;
  form?: string;
  hint: string;
};
/** Actor values the runtime's actorValue check takes (0.12.296), as written and as shown. */
export const actorValueNames = (): [string, string][] => [
  ['level', tr('레벨')],
  ['OneHanded', tr('한손')],
  ['TwoHanded', tr('양손')],
  ['Marksman', tr('궁술')],
  ['Block', tr('방어')],
  ['Smithing', tr('제련')],
  ['HeavyArmor', tr('중갑')],
  ['LightArmor', tr('경갑')],
  ['Pickpocket', tr('소매치기')],
  ['Lockpicking', tr('자물쇠 따기')],
  ['Sneak', tr('은신')],
  ['Alchemy', tr('연금술')],
  ['Speechcraft', tr('화술')],
  ['Alteration', tr('변화')],
  ['Conjuration', tr('소환')],
  ['Destruction', tr('파괴')],
  ['Illusion', tr('환영')],
  ['Restoration', tr('회복')],
  ['Enchanting', tr('마법부여')],
];
export const extensionConditions = {
  movementDirection: {
    get label() {
      return tr('이동 입력 방향');
    },
    get category() {
      return tr('입력');
    },
    get choices() {
      return [
        ['forward', tr('앞')],
        ['back', tr('뒤')],
        ['left', tr('왼쪽')],
        ['right', tr('오른쪽')],
        ['none', tr('입력 없음')],
      ] as const;
    },
    get hint() {
      return tr(
        '플레이어의 이동키·컨트롤러 스틱 방향을 분기 시작 시 한 번 감지합니다. 전환 대기 중에도 같은 방향을 사용합니다. NPC의 실제 이동이나 HKX 이동 방향을 검사하지 않으며 NPC를 검사하면 NOT에서도 통과하지 않습니다. 대각선은 입력이 큰 축을 사용하고 같으면 앞·뒤를 우선합니다. True Directional Movement의 방향성 모드에서는 캐릭터가 입력 쪽으로 돌아 앞으로 달리므로, 이동 입력이 있으면 항상 앞으로 판정합니다(TDM이 없거나 다른 모드면 키 그대로).'
      );
    },
  },
  lying: {
    get label() {
      return tr('누운 방향');
    },
    get category() {
      return tr('상태');
    },
    get choices() {
      return [
        ['back', tr('누움 (등이 바닥)')],
        ['front', tr('엎드림 (배가 바닥)')],
      ] as const;
    },
    get hint() {
      return tr(
        '몸통(COM)·목·왼 위팔 세 뼈로 가슴이 위를 보는지 검사합니다(바닐라 기상 클립을 고르는 뼈와 같음). 래그돌 회복 QTE의 결과처럼 엔진이 몸을 넘겨받는 순간 고르면 엔진이 고른 기상 자세 그대로라 결과가 엔진과 일치합니다. 서 있는 몸은 가슴이 수평이라 누움으로 셉니다.'
      );
    },
  },
  rig: {
    get label() {
      return tr('리그 종류');
    },
    get category() {
      return tr('대상');
    },
    get choices() {
      return [
        ['creature', tr('크리쳐 전체')],
        ...pairedRigs.map(r => [r.id, r.id === 'character' ? tr('인간형') : r.label] as const),
      ] as const;
    },
    get hint() {
      return tr(
        '애니메이션 프로젝트를 기준으로 검사합니다. 미확인 리그는 NOT에서도 통과하지 않습니다. 인간형은 인간용 리그를 사용하는 종족을 포함합니다.'
      );
    },
  },
  race: {
    get label() {
      return tr('종족');
    },
    get category() {
      return tr('대상');
    },
    form: 'RACE',
    get hint() {
      return tr(
        '현재 종족이 지정한 종족과 정확히 일치하는지 검사합니다. 모드 종족도 플러그인과 로컬 ID로 지정할 수 있습니다.'
      );
    },
  },
  actorType: {
    get label() {
      return tr('대상 분류');
    },
    get category() {
      return tr('대상');
    },
    get choices() {
      return [
        ['player', tr('플레이어')],
        ['npc', 'NPC'],
        ['animal', tr('동물')],
        ['creature', tr('크리쳐')],
        ['undead', tr('언데드')],
        ['daedra', tr('데이드라')],
        ['dwarven', tr('드웨머 기계')],
        ['dragon', tr('드래곤')],
      ] as const;
    },
    get hint() {
      return tr(
        '플레이어는 플레이어 캐릭터인지(런타임 0.12.267), 나머지는 ActorType 키워드로 검사합니다. 여러 분류에 동시에 해당할 수 있으며(플레이어도 NPC 분류에 해당), 모션의 리그 호환 여부와는 별개입니다.'
      );
    },
  },
  resource: {
    get label() {
      return tr('자원 비교');
    },
    get category() {
      return tr('수치');
    },
    get choices() {
      return [
        ['health', tr('체력')],
        ['stamina', tr('스태미나')],
        ['magicka', tr('매지카')],
      ] as const;
    },
    numeric: true,
    get hint() {
      return tr(
        '남은 비율은 증가 효과를 포함한 최대 자원 대비 현재 자원입니다. 최대 자원을 확인하지 못하면 검사 불능입니다.'
      );
    },
  },
  protection: {
    get label() {
      return tr('보호 상태');
    },
    get category() {
      return tr('상태');
    },
    get choices() {
      return [
        ['essential', tr('필수 대상')],
        ['protected', tr('보호 대상')],
      ] as const;
    },
    get hint() {
      return tr(
        '필수(Essential)·보호(Protected) 상태를 검사합니다. 둘은 별개입니다. 킬무브 대상에서 제외하려면 NOT을 체크하세요.'
      );
    },
  },
  actorStatus: {
    get label() {
      return tr('현재 상태');
    },
    get category() {
      return tr('상태');
    },
    get choices() {
      return [
        ['ragdoll', tr('래그돌')],
        ['recovering', tr('래그돌 회복 중')],
        ['bleedingOut', tr('빈사')],
        ['killmove', tr('킬무브 중')],
        ['paired', tr('페어 진행 중')],
        ['staggered', tr('스태거')],
        ['weaponDrawn', tr('무기 뽑음')],
        ['combat', tr('전투 중')],
        ['sneaking', tr('은신 중')],
        ['blocking', tr('방어 중')],
        ['sprinting', tr('질주 중')],
        ['swimming', tr('수영 중')],
        ['mounted', tr('탑승 중')],
        ['attacking', tr('공격 중')],
      ] as const;
    },
    get hint() {
      return tr(
        '현재 상태를 검사합니다. 상태 검사 자체가 동작을 중단하거나 대상을 죽이지는 않습니다. 스태거에는 OAR 신호가 Staggered인 동작도 포함됩니다(런타임 1.1.9 이상).'
      );
    },
  },
  relationship: {
    get label() {
      return tr('대상 관계');
    },
    get category() {
      return tr('관계');
    },
    get choices() {
      return [
        ['hostile', tr('반대편에게 적대적')],
        ['teammate', tr('플레이어 동료')],
      ] as const;
    },
    get hint() {
      return tr('적대 여부는 선택한 검사 대상이 반대편에게 적대적인지 검사합니다. 동료는 플레이어 팀원 여부입니다.');
    },
  },
  faction: {
    get label() {
      return tr('진영 소속');
    },
    get category() {
      return tr('관계');
    },
    form: 'FACT',
    get hint() {
      return tr('지정한 진영에 소속되어 있는지 검사합니다.');
    },
  },
  distance: {
    get label() {
      return tr('대상과의 거리');
    },
    get category() {
      return tr('공간');
    },
    numeric: true,
    get hint() {
      return tr('본인과 상대의 기준 위치 사이 3차원 거리입니다. 서로 다른 셀에 있거나 상대가 없으면 검사 불능입니다.');
    },
  },
  relativeAngle: {
    get label() {
      return tr('상대 각도');
    },
    get category() {
      return tr('공간');
    },
    numeric: true,
    get hint() {
      return tr(
        '검사 대상이 바라보는 방향에서 반대편까지의 수평 각도입니다. 정면 0°, 측면 90°, 후면 180°. 상대 뒤에서 사용하려면 검사 대상을 상대로 지정하세요.'
      );
    },
  },
  heightDifference: {
    get label() {
      return tr('대상과의 높이 차이');
    },
    get category() {
      return tr('공간');
    },
    numeric: true,
    get hint() {
      return tr('본인과 상대 기준 위치의 높이 차이 절댓값입니다. 바닥 탐색이나 본 위치 검사는 아닙니다.');
    },
  },
  lineOfSight: {
    get label() {
      return tr('시야 확보');
    },
    get category() {
      return tr('공간');
    },
    get hint() {
      return tr(
        '검사 대상에서 반대편이 보이는지 엔진 시야 검사로 확인합니다. 공간 확보 조건과 함께 사용할 수 있습니다.'
      );
    },
  },
  scale: {
    get label() {
      return tr('크기 배율');
    },
    get category() {
      return tr('수치');
    },
    numeric: true,
    get hint() {
      return tr(
        '액터 배율을 검사합니다. 기본 배율은 1입니다. 서로 다른 종족의 실제 키를 비교하려면 키 비율을 사용하세요.'
      );
    },
  },
  height: {
    get label() {
      return tr('신체 높이');
    },
    get category() {
      return tr('수치');
    },
    numeric: true,
    get hint() {
      return tr('엔진에서 조회한 액터 높이를 게임 단위로 비교합니다. 현재 포즈의 본 위치가 아닙니다.');
    },
  },
  scaleRatio: {
    get label() {
      return tr('상대 대비 키 비율');
    },
    get category() {
      return tr('수치');
    },
    numeric: true,
    get hint() {
      return tr(
        '검사 대상의 높이 ÷ 반대편 높이입니다. 검사 대상을 상대로 지정하면 본인 대비 상대의 크기를 비교합니다. 같은 높이는 1입니다.'
      );
    },
  },
  equippedKeyword: {
    get label() {
      return tr('장비 키워드');
    },
    get category() {
      return tr('장비·능력');
    },
    form: 'KYWD',
    get choices() {
      return [
        ['left', tr('왼손')],
        ['right', tr('오른손')],
        ['either', tr('모두@손 선택')],
      ] as const;
    },
    get hint() {
      return tr('선택한 손에 장착한 무기·주문 등의 키워드를 검사합니다.');
    },
  },
  wornKeyword: {
    get label() {
      return tr('착용 키워드');
    },
    get category() {
      return tr('장비·능력');
    },
    form: 'KYWD',
    get hint() {
      return tr('현재 착용한 아이템의 키워드를 검사합니다. 인벤토리에만 있는 아이템은 제외합니다.');
    },
  },
  keyword: {
    get label() {
      return tr('키워드 보유');
    },
    get category() {
      return tr('대상');
    },
    form: 'KYWD',
    get hint() {
      return tr('검사 대상의 키워드를 검사합니다.');
    },
  },
  perk: {
    get label() {
      return tr('특성 보유');
    },
    get category() {
      return tr('장비·능력');
    },
    form: 'PERK',
    get hint() {
      return tr('지정한 퍽을 보유했는지 검사합니다.');
    },
  },
  spell: {
    get label() {
      return tr('주문 보유');
    },
    get category() {
      return tr('장비·능력');
    },
    form: 'SPEL',
    get hint() {
      return tr('지정한 주문을 배웠는지 검사합니다. 현재 적용 중인 효과는 마법 효과 보유를 사용하세요.');
    },
  },
  chance: {
    get label() {
      return tr('확률');
    },
    get category() {
      return tr('기타');
    },
    get hint() {
      return tr(
        '설정한 확률이면 통과, 아니면 실패합니다. 같은 실행 요청에서 전환을 기다리며 재검사할 때는 추첨 결과를 유지합니다.'
      );
    },
  },
  interior: {
    get label() {
      return tr('실내');
    },
    get category() {
      return tr('환경');
    },
    get hint() {
      return tr('검사 대상이 있는 셀이 실내인지 검사합니다. 실외 조건은 NOT으로 설정하세요.');
    },
  },
  previousAction: {
    get label() {
      return tr('직전 동작');
    },
    get category() {
      return tr('상태');
    },
    get hint() {
      return tr(
        '검사 대상이 마지막으로 끝낸 이 프로젝트의 동작(XML로 추가한 동작)이 고른 것 중 하나인지 봅니다. 끝난 지 몇 초 안인지, 끝까지 재생했는지 중간에 끝났는지도 고를 수 있습니다. 바닐라 동작은 대상이 아닙니다. 이 조건을 쓸 때만 기록합니다.'
      );
    },
  },
  air: {
    get label() {
      return tr('공중');
    },
    get category() {
      return tr('상태');
    },
    get choices() {
      return [
        ['any', tr('아무거나')],
        ['falling', tr('떨어지는 중')],
        ['rising', tr('오르는 중')],
      ] as const;
    },
    optionalNumeric: true,
    get hint() {
      return tr(
        '공중에 있는지 봅니다. 떨어지는 중·오르는 중을 고르면 그때만 통과하고, 낙하 거리를 켜면 땅을 떠난 높이에서 지금까지 떨어진 거리도 비교합니다(엔진이 기억하는 값).'
      );
    },
  },
  child: {
    get label() {
      return tr('어린이');
    },
    get category() {
      return tr('대상');
    },
    get hint() {
      return tr('검사 대상이 어린이인지 봅니다.');
    },
  },
  slope: {
    get label() {
      return tr('지면 기울기');
    },
    get category() {
      return tr('공간');
    },
    get choices() {
      return [
        ['any', tr('방향 상관없음')],
        ['downhill', tr('내리막을 볼 때')],
        ['uphill', tr('오르막을 볼 때')],
      ] as const;
    },
    numeric: true,
    get hint() {
      return tr(
        '발밑 바닥이 수평에서 기운 각도(°)입니다. 공중이면 검사 불능입니다. 바라보는 방향이 내리막인지 오르막인지도 고를 수 있습니다.'
      );
    },
  },
  actorValue: {
    get label() {
      return tr('능력치 비교');
    },
    get category() {
      return tr('수치');
    },
    get choices() {
      return actorValueNames();
    },
    numeric: true,
    get hint() {
      return tr('기술 수치·레벨 등을 비교합니다. 현재 값은 버프·디버프를 포함하고, 기본 값은 포함하지 않습니다.');
    },
  },
  graphVariable: {
    get label() {
      return tr('그래프 변수');
    },
    get category() {
      return tr('상태');
    },
    numeric: true,
    get hint() {
      return tr(
        '검사 대상의 그래프 변수를 비교합니다(bool은 0·1). 조건이 쓰는 변수는 런타임이 캐릭터 그래프에 넣으므로, 비헤이비어 패치가 없어도 HKX 주석(Payload Interpreter의 @SGVI 등)이 값을 쓸 수 있습니다. 예: MCO 무브셋의 MCO_nextattack(정수)으로 다음 타를 고릅니다. 비교를 「그래프에 있음」으로 두면 값 대신 그 변수가 그래프에 있는지 봅니다(그 변수는 그래프에 넣지 않으므로, 비헤이비어 패치가 설치됐는지 알 수 있습니다). 런타임 1.1.0 이상.'
      );
    },
  },
  heldTime: {
    get label() {
      return tr('누른 시간');
    },
    get category() {
      return tr('입력');
    },
    numeric: true,
    get hint() {
      return tr(
        '이 동작을 시작한 키를 누르고 있던 시간(초)입니다. 차지 종료가 고르는 순간이면 누른 순간부터 뗀 순간까지입니다. 플레이어에게만 적용됩니다.'
      );
    },
  },
  /** Whether the player holds a game control now (runtime 1.1.8, MCO's charge loop): written control="…". */
  held: {
    get label() {
      return tr('누르고 있음');
    },
    get category() {
      return tr('입력');
    },
    get choices() {
      return gameControls.map(c => [c, gameControlLabel(c)] as const);
    },
    get hint() {
      return tr(
        '그 게임 동작에 묶인 키를 지금 누르고 있는지 봅니다. 플레이어가 바꾼 키와 게임패드도 따라갑니다. 플레이어가 아니면 늘 거짓입니다. 예: MCO 차지는 공격을 아직 누르고 있을 때만 루프로 갑니다. 런타임 1.1.8 이상.'
      );
    },
  },
  gameHour: {
    get label() {
      return tr('게임 시각');
    },
    get category() {
      return tr('환경');
    },
    numeric: true,
    get hint() {
      return tr('게임 안 시각(0~24시)입니다. 범위는 자정을 넘을 수 있습니다(20시~5시).');
    },
  },
  recentEvent: {
    get label() {
      return tr('최근 이벤트');
    },
    get category() {
      return tr('상태');
    },
    get hint() {
      return tr(
        '검사 대상이 정한 시간 안에 고른 애니메이션 이벤트 중 하나를 받았는지 봅니다(그래프로 보낸 이벤트와 그래프가 보낸 주석 모두). 질주 공격 직후의 sprintStop을 거르려면 attackStop을 0.5초 이내로 두고 NOT을 켭니다. 이 조건을 쓸 때만 기록합니다.'
      );
    },
  },
  hitReceived: {
    get label() {
      return tr('받은 공격');
    },
    get category() {
      return tr('상태');
    },
    get choices() {
      return [
        ['normal', tr('일반 공격')],
        ['power', tr('파워어택')],
        ['bash', tr('방패 밀치기')],
        ['sneak', tr('기습')],
        ['blocked', tr('막음')],
      ] as const;
    },
    get hint() {
      return tr(
        '검사 대상이 마지막으로 맞은 무기 공격의 종류입니다. 일반 공격은 파워어택도 방패 밀치기도 아닌 공격이고, 막음은 그 공격을 막았을 때입니다(막은 파워어택은 파워어택과 막음을 함께 겁니다). 마법은 세지 않습니다. 막았을 때 바꾸려면 blockHitStart 이벤트 시작에 0.5초 이내로 씁니다. 이 조건을 쓸 때만 기록합니다.'
      );
    },
  },
  foot: {
    get label() {
      return tr('디딘 발');
    },
    get category() {
      return tr('상태');
    },
    get choices() {
      return [
        ['left', tr('왼발')],
        ['right', tr('오른발')],
      ] as const;
    },
    get hint() {
      return tr(
        '검사 대상이 마지막으로 땅을 디딘 발입니다(이동 애니메이션의 FootLeft·FootRight 이벤트 중 나중에 온 것, 걷기·달리기 속도와 상관없음). 멈출 때 발에 맞는 정지 동작을 고르려면 moveStop 이벤트 시작에 씁니다. 이 조건을 쓸 때만 기록합니다(런타임 1.0.9 이상).'
      );
    },
  },
  weather: {
    get label() {
      return tr('날씨');
    },
    get category() {
      return tr('환경');
    },
    get choices() {
      return [
        ['pleasant', tr('맑음')],
        ['cloudy', tr('흐림')],
        ['rainy', tr('비')],
        ['snow', tr('눈')],
      ] as const;
    },
    get hint() {
      return tr('지금 날씨의 분류입니다.');
    },
  },
  location: {
    get label() {
      return tr('지역');
    },
    get category() {
      return tr('환경');
    },
    form: 'LCTN',
    get hint() {
      return tr('현재 지역이 지정한 Location과 정확히 일치하는지 검사합니다. 상위 지역은 자동으로 포함하지 않습니다.');
    },
  },
} satisfies Record<string, Definition>;
export type ExtensionKind = keyof typeof extensionConditions;
export type Comparison = 'lt' | 'le' | 'eq' | 'ge' | 'gt' | 'range' | 'exists';
/** The ways a check compares; a graph variable can also ask whether the graph has it at all (runtime 1.1.0: a
 *  behavior patch's own variable tells that patch is installed). */
export const comparisons = (kind?: string): readonly (readonly [Comparison, string])[] => [
  ['lt', tr('미만')],
  ['le', tr('이하')],
  ['eq', tr('같음')],
  ['ge', tr('이상')],
  ['gt', tr('초과')],
  ['range', tr('범위')],
  ...(kind === 'graphVariable' ? [['exists', tr('그래프에 있음')] as const] : []),
];
export const extensionKinds = Object.keys(extensionConditions) as ExtensionKind[];
export const formKinds = ['magicEffect', 'global', ...extensionKinds.filter(k => 'form' in extensionConditions[k])];
/** Keyword checks: named by editor ID (`keyword`, the default) or by plugin and form. Keywords keep their editor
 *  ID in game, unlike the other forms. */
export const keywordKinds: readonly string[] = ['equippedKeyword', 'wornKeyword', 'keyword'];
/** The check names its keyword by editor ID. */
export const byKeywordName = (t: Pick<BranchTest, 'kind' | 'keyword'>) =>
  keywordKinds.includes(t.kind) && t.keyword !== undefined;
/** The same whoever is asked (a roll, the world's hour, weather or global, the player's movement keys, the room
 * where the actor stands): no target field, always the actor itself; the runtime rejects a partner subject. */
export const runtimeSubjectless: readonly string[] = [
  'chance',
  'gameHour',
  'weather',
  'global',
  'movementDirection',
  'space',
  'ground',
  'heldTime',
  'held',
];
/** Checked on the actor itself only, by the user's decision (11-02): the space, equipment and ability, and environment
 *  kinds. The runtime still reads a partner subject on them; the editor neither offers nor reads one. */
export const selfOnlyKinds: readonly string[] = [
  'distance',
  'relativeAngle',
  'heightDifference',
  'lineOfSight',
  'slope',
  'magicEffect',
  'equippedType',
  'equippedKeyword',
  'wornKeyword',
  'perk',
  'spell',
  'interior',
  'location',
];
/** No target field: always the actor itself. */
export const subjectlessKinds: readonly string[] = [...runtimeSubjectless, ...selfOnlyKinds];
export const definition = (kind: string): Definition | undefined =>
  (extensionConditions as Record<string, Definition>)[kind];
/** What a kind starts with when picked (11-02): nothing to choose is chosen and no number is filled in, so the user
 *  never has to take a default back out. Only what leaves nothing out stays: no actions picked yet and 「any way」 for
 *  the previous action, and a keyword named rather than by form. */
export function extensionDefaults(kind: string): Partial<BranchTest> {
  const d = definition(kind);
  if (!d) return {};
  return {
    ...(kind === 'previousAction' ? {actions: [], ended: 'any' as const} : {}),
    ...(kind === 'recentEvent' ? {events: []} : {}),
    ...(d.form ? (keywordKinds.includes(kind) ? {keyword: ''} : {form: {plugin: '', id: ''}}) : {}),
  };
}
/** Picking `kind` as what a condition checks: another kind's values go and nothing is chosen or filled in for the new
 *  one (11-02). What the user chose that still means the same stays: the target, and a room or ground check's
 *  direction and distance between those two. */
export function kindPatch(t: BranchTest, kind: string): Partial<BranchTest> {
  const measured = ['space', 'ground'];
  return {
    kind: kind as BranchTest['kind'],
    option: undefined,
    compare: undefined,
    measure: undefined,
    value: undefined,
    upper: undefined,
    within: undefined,
    events: undefined,
    variable: undefined,
    variableType: undefined,
    ...extensionDefaults(kind),
    // A keyword name left from the previous kind must not stay behind, hidden.
    ...(keywordKinds.includes(kind) ? {} : {keyword: undefined}),
    ...(measured.includes(kind) && measured.includes(t.kind) ? {} : {space: undefined}),
    // No target field: 'self' is all it can be. Leaving such a kind (or none), the target is chosen again.
    ...(subjectlessKinds.includes(kind) || kind === 'all' || kind === 'any'
      ? {subject: 'self' as const}
      : t.kind === '' || subjectlessKinds.includes(t.kind)
        ? {subject: '' as const}
        : {}),
  };
}
/** The least a comparison value may be: a gap past the reach is below 0 inside it, a graph variable any number. */
export function extensionMinimum(t: BranchTest) {
  return (t.kind === 'distance' && t.measure === 'reach') || t.kind === 'graphVariable' ? -1000000 : 0;
}
export function extensionMaximum(t: BranchTest) {
  return t.kind === 'chance' || (t.kind === 'resource' && t.measure === 'percent')
    ? 100
    : t.kind === 'relativeAngle'
      ? 180
      : t.kind === 'slope'
        ? 90
        : t.kind === 'gameHour'
          ? 24
          : 1000000;
}
export function extensionError(t: BranchTest): string | undefined {
  const d = definition(t.kind);
  if (!d) return;
  if (d.choices && multiValueField[t.kind] === 'option') {
    const error = valuesError(
      t.option,
      d.choices.map(([v]) => v)
    );
    if (error) return error;
  } else if (d.choices && !d.choices.some(([v]) => v === t.option)) return tr('조건의 검사 값을 선택하세요.');
  if (t.kind === 'resource' && !['current', 'percent'].includes(t.measure ?? ''))
    return tr('자원 비교 기준을 선택하세요.');
  if (t.kind === 'actorValue' && !['current', 'base'].includes(t.measure ?? ''))
    return tr('능력치 비교 기준을 선택하세요.');
  if (t.kind === 'distance' && t.measure !== undefined && t.measure !== 'reach') return tr('거리 기준을 확인하세요.');
  // A graph variable (runtime 1.1.0): its name and type.
  if (t.kind === 'graphVariable') {
    if (!/^[!-~]{1,128}$/.test(t.variable ?? ''))
      return tr('그래프 변수 이름을 공백 없는 영문·숫자·기호로 입력하세요.');
    if (!['bool', 'int', 'float'].includes(t.variableType ?? '')) return tr('그래프 변수의 형식을 선택하세요.');
    if (t.compare === 'exists') return;
  }
  if (t.kind === 'previousAction') {
    // Reading the XML checks the shared settings before the actions are in (importXml.ts reads those).
    if (t.actions !== undefined && !t.actions.length) return tr('직전 동작을 하나 이상 고르세요.');
    if (t.within !== undefined && !(Number.isFinite(t.within) && t.within >= 0 && t.within <= 600))
      return tr('끝난 지 시간은 0~600초입니다.');
    if (!['any', 'completed', 'cancelled'].includes(t.ended ?? 'any')) return tr('끝난 방식을 선택하세요.');
  }
  if (t.kind === 'recentEvent') {
    if (t.events !== undefined && !t.events.length) return tr('이벤트를 하나 이상 입력하세요.');
    if (t.events?.some(e => !/^[\x21-\x7E]{1,256}$/.test(e)) || (t.events?.length ?? 0) > 32)
      return tr('이벤트 이름은 공백 없는 영문·숫자·기호로 32개까지 씁니다.');
    // Reading the XML checks the shared settings before the events and the time are in (importXml.ts reads those).
    if (t.events !== undefined && !(Number.isFinite(t.within) && t.within! > 0 && t.within! <= 600))
      return tr('받은 지 시간은 0~600초입니다.');
  }
  if (
    t.kind === 'hitReceived' &&
    t.within !== undefined &&
    !(Number.isFinite(t.within) && t.within >= 0 && t.within <= 600)
  )
    return tr('맞은 지 시간은 0~600초입니다.');
  // A fall without its distance asks only rising or falling; in the air at all has none.
  if (t.kind === 'air' && t.option === 'any' && t.compare !== undefined)
    return tr('낙하 거리는 떨어지는 중·오르는 중에서만 비교합니다.');
  if (d.optionalNumeric && t.compare === undefined && t.value === undefined) return;
  if (d.numeric || d.optionalNumeric || t.kind === 'chance') {
    // The way to compare first: a new check has neither, and that is the one to pick first.
    if ((d.numeric || d.optionalNumeric) && !comparisons(t.kind).some(([v]) => v === t.compare))
      return tr('비교 방식을 선택하세요.');
    if (t.value === undefined) return tr('비교 값을 입력하세요.');
    if (!Number.isFinite(t.value) || t.value! < extensionMinimum(t) || t.value! > extensionMaximum(t))
      return tr('비교 값의 범위를 확인하세요.');
    // A game hour's range may wrap past midnight (20 to 5).
    if (
      t.compare === 'range' &&
      (d.numeric || d.optionalNumeric) &&
      (!Number.isFinite(t.upper) ||
        (t.upper! < t.value! && t.kind !== 'gameHour') ||
        t.upper! < extensionMinimum(t) ||
        t.upper! > extensionMaximum(t))
    )
      return tr('범위의 끝 값은 시작 값 이상이어야 합니다.');
  }
}
export function extensionAttrs(t: BranchTest): Record<string, string> {
  const d = definition(t.kind);
  if (!d) return {};
  // A fall's distance is written only when it is asked.
  const numeric = d.numeric || (d.optionalNumeric && t.compare !== undefined);
  // Whether the graph has the variable at all: no value.
  const exists = t.compare === 'exists';
  return {
    // A held check names its game control as the runtime reads it: control="…".
    ...(d.choices ? (t.kind === 'held' ? {control: t.option!} : {option: t.option!}) : {}),
    ...(numeric ? {compare: t.compare!} : {}),
    ...((numeric && !exists) || t.kind === 'chance' ? {value: String(t.value)} : {}),
    ...(numeric && t.compare === 'range' ? {upper: String(t.upper)} : {}),
    ...(t.kind === 'resource' ? {measure: t.measure!} : {}),
    ...(t.kind === 'actorValue' && t.measure === 'base' ? {measure: 'base'} : {}),
    ...(t.kind === 'distance' && t.measure === 'reach' ? {measure: 'reach'} : {}),
    ...(t.kind === 'graphVariable' ? {variable: t.variable!, type: t.variableType!} : {}),
  };
}
export function readExtension(kind: string, attrs: Record<string, string>): Partial<BranchTest> {
  const d = definition(kind),
    allowed = Object.keys(
      extensionAttrs({kind, compare: attrs.compare as Comparison, measure: attrs.measure} as BranchTest)
    );
  for (const key of ['option', 'control', 'compare', 'measure', 'value', 'upper', 'variable'])
    if (attrs[key] !== undefined && !allowed.includes(key)) throw Error(tr('이 조건에서 사용할 수 없는 속성: ') + key);
  if (!d) return {};
  for (const key of allowed) if (!attrs[key]?.trim()) throw Error(tr('조건 설정 누락: ') + key);
  const numeric = (key: string) => {
    const value = attrs[key];
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) throw Error(tr('잘못된 조건 수치: ') + key);
    return Number(value);
  };
  const compared = d.numeric || (d.optionalNumeric && attrs.compare !== undefined);
  const exists = attrs.compare === 'exists';
  const value: Partial<BranchTest> = {
    ...(d.choices ? {option: kind === 'held' ? attrs.control : attrs.option} : {}),
    ...(compared ? {compare: attrs.compare as Comparison} : {}),
    ...((compared && !exists) || kind === 'chance' ? {value: numeric('value')} : {}),
    ...(compared && attrs.compare === 'range' ? {upper: numeric('upper')} : {}),
    ...(kind === 'resource' ? {measure: attrs.measure as 'current' | 'percent'} : {}),
    ...(kind === 'actorValue' ? {measure: (attrs.measure as 'base') ?? 'current'} : {}),
    ...(kind === 'distance' && attrs.measure === 'reach' ? {measure: 'reach' as const} : {}),
    ...(kind === 'graphVariable'
      ? {variable: attrs.variable, variableType: attrs.type as BranchTest['variableType']}
      : {}),
  };
  const error = extensionError({kind, ...value} as BranchTest);
  if (error) throw Error(error);
  return value;
}
export function extensionSummary(t: BranchTest): string | undefined {
  const d = definition(t.kind);
  if (!d) return;
  const option = valuesOf(t.option)
      .map(o => d.choices?.find(([v]) => v === o)?.[1])
      .filter(Boolean)
      .join('·'),
    unit =
      t.kind === 'chance' || (t.kind === 'resource' && t.measure === 'percent')
        ? '%'
        : t.kind === 'relativeAngle' || t.kind === 'slope'
          ? '°'
          : t.kind === 'gameHour'
            ? tr('시')
            : t.kind === 'heldTime'
              ? tr('초')
              : '';
  const value =
    t.compare === 'range'
      ? `${t.value}~${t.upper}${unit}`
      : `${t.value}${unit} ${comparisons(t.kind).find(([v]) => v === t.compare)?.[1] ?? ''}`;
  return [
    t.subject === 'partner' ? tr('상대') : tr('본인'),
    d.label,
    option,
    d.form ? (byKeywordName(t) ? t.keyword : `${t.form?.plugin ?? ''} : ${t.form?.id ?? ''}`) : undefined,
    t.compare === 'exists'
      ? tr('그래프에 있음')
      : !Number.isFinite(t.value)
        ? undefined
        : d.numeric || (d.optionalNumeric && t.compare !== undefined)
          ? value
          : t.kind === 'chance'
            ? `${t.value}%`
            : undefined,
    t.kind === 'recentEvent' ? (t.events ?? []).join('·') : undefined,
    t.kind === 'graphVariable' ? t.variable : undefined,
    t.kind === 'distance' && t.measure === 'reach' ? tr('무기 끝부터') : undefined,
    (t.kind === 'previousAction' || t.kind === 'hitReceived' || t.kind === 'recentEvent') && t.within !== undefined
      ? tr('{seconds}초 안', {seconds: t.within})
      : undefined,
  ]
    .filter(Boolean)
    .join(' / ');
}
