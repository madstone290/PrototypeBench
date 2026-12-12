import { useScreenState } from '@prototypebench/sdk/react';
import { bench, type CompleteState } from '../bench';
import { EmptyState } from '../ui';

export function Complete() {
  const [state] = useScreenState<CompleteState>(bench, 'complete');
  return (
    <div className="screen">
      <EmptyState
        icon="check_circle"
        title="주문이 접수됐어요"
        body={state.waitMinutes === 0 ? '지금 바로 받으실 수 있어요.' : `약 ${state.waitMinutes}분 후에 준비돼요.`}
        action={
          <>
            <div className="card filled-card order-number">
              <span className="label-large supporting">주문 번호</span>
              <span className="display-small">{state.orderNumber}</span>
            </div>
            <button className="btn filled" onClick={() => bench.go('menu')}>
              메뉴로 돌아가기
            </button>
          </>
        }
      />
    </div>
  );
}
