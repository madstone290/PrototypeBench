import { useScreenState } from '@prototypebench/sdk/react';
import { bench, type CompleteState } from '../bench';

export function Complete() {
  const [state] = useScreenState<CompleteState>(bench, 'complete');
  return (
    <div className="screen center-screen">
      <div className="big-emoji">🎉</div>
      <h2>주문이 접수됐어요</h2>
      <p className="order-number">
        주문 번호 <strong>{state.orderNumber}</strong>
      </p>
      <p className="muted">
        {state.waitMinutes === 0 ? '지금 바로 받으실 수 있어요.' : `약 ${state.waitMinutes}분 후에 준비돼요.`}
      </p>
      <button className="primary wide" onClick={() => bench.go('menu')}>
        메뉴로 돌아가기
      </button>
    </div>
  );
}
