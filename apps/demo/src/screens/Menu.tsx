import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, type MenuState } from '../bench';
import { CATEGORY_LABEL, MENU, won } from '../data';
import { CartButton, Spinner, TopBar } from '../ui';

const CATEGORIES = ['all', 'coffee', 'drink', 'dessert'] as const;

export function Menu() {
  const [state, set] = useScreenState<MenuState>(bench, 'menu');
  const [networkError] = useGlobal(bench, 'networkError');
  const [userName] = useGlobal(bench, 'userName');

  const items = MENU.filter((m) => state.category === 'all' || m.category === state.category);

  const open = (menuId: string) => {
    bench.setScreenState('detail', 'menuId', menuId);
    bench.setScreenState('detail', 'size', 'M');
    bench.setScreenState('detail', 'qty', 1);
    bench.go('detail');
  };

  const retry = () => {
    set('loading', true);
    window.setTimeout(() => set('loading', false), 600);
  };

  return (
    <div className="screen">
      <TopBar
        title="메뉴"
        right={
          <>
            <button className="icon" aria-label="마이페이지" onClick={() => bench.go('profile')}>
              👤
            </button>
            <CartButton />
          </>
        }
      />
      <div className="content">
        <p className="greeting">{userName}님, 오늘은 어떤 메뉴로 할까요?</p>
        {state.showBanner && (
          <div className="banner">
            <div>
              <strong>신규 가입 쿠폰</strong>
              <p>장바구니에서 WELCOME 입력 시 1,000원 할인</p>
            </div>
            <button className="icon small" aria-label="배너 닫기" onClick={() => set('showBanner', false)}>
              ✕
            </button>
          </div>
        )}
        <div className="chips" role="tablist">
          {CATEGORIES.map((c) => (
            <button key={c} role="tab" aria-selected={state.category === c} className="chip" onClick={() => set('category', c)}>
              {CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>

        {networkError ? (
          <div className="state-box">
            <div className="big-emoji">📡</div>
            <p>메뉴를 불러오지 못했어요.</p>
            <button onClick={retry}>다시 시도</button>
          </div>
        ) : state.loading ? (
          <Spinner label="메뉴를 불러오는 중…" />
        ) : items.length === 0 ? (
          <div className="state-box">메뉴가 없어요.</div>
        ) : (
          <ul className="menu-list">
            {items.map((m) => {
              const soldOut = state.soldOut.includes(m.id);
              return (
                <li key={m.id}>
                  <button className={`menu-item ${soldOut ? 'sold-out' : ''}`} data-bench-action={`메뉴 선택: ${m.name}`} onClick={() => open(m.id)}>
                    <span className="menu-emoji">{m.emoji}</span>
                    <span className="menu-info">
                      <span className="menu-name">{m.name}</span>
                      <span className="menu-desc">{m.description}</span>
                    </span>
                    <span className="menu-price">{soldOut ? '품절' : won(m.price)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
