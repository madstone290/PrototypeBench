# 통신 프로토콜

워크벤치와 프로토타입은 `postMessage`로 통신합니다. SDK를 쓰지 않고 직접 구현할 때 참고하세요. 타입은 [protocol.ts](../packages/sdk/src/protocol.ts)에 있습니다.

모든 메시지에 `source: 'prototypebench'`와 `protocol: 1`이 들어갑니다.

## 프로토타입 → 워크벤치

| 메시지 | 설명 |
|---|---|
| `hello` | 매니페스트와 현재 스냅샷. 시작할 때와 `connect`를 받았을 때 보냅니다. |
| `snapshot` | 변경된 스냅샷과 원인(`cause`). 히스토리에 기록됩니다. |
| `action` | 클릭 등의 행동 |
| `extra` | 히스토리에 기록하지 않는 변경 |
| `warning` | 어댑터 경고 |
| `error` | 시작 실패 |

## 워크벤치 → 프로토타입

| 메시지 | 설명 |
|---|---|
| `connect` | 연결 요청 |
| `jump` | 화면으로 바로 이동 |
| `set` | 값 변경 |
| `reset-screen` | 화면 값 초기화 |
| `restore` | 스냅샷 복원 |
| `restart` | 처음부터 다시 시작 |

## 스냅샷

```json
{
  "screen": "home",
  "global": { "loggedIn": false, "userName": "" },
  "screens": { "home": { "upload": false } },
  "fieldStates": {
    "global": { "userName": { "disabled": "로그인 상태에서만 쓸 수 있습니다" } },
    "screens": { "home": { "upload": { "hidden": true } } }
  }
}
```

`fieldStates`는 생략할 수 있습니다. 보낼 때는 항상 전체를 보내야 하고, 빠진 값은 잠기지 않은 것으로 처리합니다. `fieldStates`만 바뀌었다면 `extra` 메시지로 보냅니다.

잠긴 값에 `set`이 오면 무시하세요. 워크벤치도 보내지 않지만, 상태가 바뀌는 순간에는 엇갈릴 수 있습니다.

`restore`를 받으면 스냅샷에 들어 있는 `fieldStates` 대신 복원한 상태로 다시 계산해야 합니다.
