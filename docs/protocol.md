# 프로토콜

워크벤치는 프로토타입을 iframe에 띄우고 `postMessage`로 통신합니다. SDK를 쓰면 이 문서를 볼 필요가 없습니다. SDK 없이 직접 연결할 때의 기준이며, 정확한 타입은 [packages/sdk/src/protocol.ts](../packages/sdk/src/protocol.ts)에 있습니다.

현재 버전은 **1**입니다. 모든 메시지에는 `source: 'prototypebench'`와 `protocol: 1`이 들어갑니다.

## 메시지

| 방향 | 메시지 | 내용 |
|---|---|---|
| 프로토타입 → 워크벤치 | `hello` | 매니페스트와 첫 스냅샷. 시작할 때와 `connect`를 받았을 때 보냅니다. |
| | `snapshot` | 바뀐 뒤의 전체 상태와 원인(`cause`). 히스토리에 남습니다. |
| | `action` | 클릭 같은 행동 기록 |
| | `extra` | 히스토리에 남기지 않는 변경 |
| | `warning`, `error` | 어댑터 경고, 시작하지 못한 이유 |
| 워크벤치 → 프로토타입 | `connect` | 연결 요청 |
| | `jump` | 화면으로 바로 진입 |
| | `set` | 값 하나 변경 |
| | `reset-screen` | 화면 값을 기본값으로 |
| | `restore` | 스냅샷으로 되돌리기 |
| | `restart` | 처음부터 다시 시작 |

## 스냅샷

```json
{
  "screen": "home",
  "global": { "loggedIn": false, "userName": "" },
  "screens": { "home": { "upload": false } },
  "fieldStates": {
    "global": { "userName": { "disabled": "로그인 상태에서만 쓸 수 있어요" } },
    "screens": { "home": { "upload": { "hidden": true } } }
  }
}
```

## `fieldStates` 규칙

- 생략하면 모든 값이 활성입니다.
- 스냅샷마다 전체를 보냅니다. 빠진 값은 이전 상태를 유지하는 것이 아니라 활성으로 봅니다.
- 값은 그대로이고 `fieldStates`만 바뀌었으면 `{ "type": "extra", "fieldStates": … }`를 보냅니다. 모두 활성으로 돌리려면 `{}`를 보냅니다.
- 워크벤치는 잠긴 값에 `set`을 보내지 않지만, 상태가 막 바뀐 순간에는 엇갈릴 수 있으므로 받는 쪽에서도 무시하는 것이 안전합니다.
- `restore`로 받은 스냅샷의 `fieldStates`는 쓰지 말고 되돌린 상태로 다시 계산합니다.
