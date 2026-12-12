import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, type MenuState } from '../bench';
import { CATEGORY_LABEL, MENU, won } from '../data';
import { CartButton, EmptyState, Icon, Progress, TopBar } from '../ui';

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
            <button className="icon-btn" aria-label="마이페이지" onClick={() => bench.go('profile')}>
              <Icon name="account_circle" />
            </button>
            <CartButton />
          </>
        }
      />
      <div className="content">
        <p className="title-medium greeting">{userName}님, 오늘은 어떤 메뉴로 할까요?</p>
        {state.showBanner && (
          <div className="card filled-card promo">
            <Icon name="local_offer" className="promo-icon" />
            <div className="promo-text">
              <strong className="title-small">신규 가입 쿠폰</strong>
              <p className="body-small">장바구니에서 WELCOME 입력 시 1,000원 할인</p>
            </div>
            <button className="icon-btn small" aria-label="배너 닫기" onClick={() => set('showBanner', false)}>
              <Icon name="close" />
            </button>
          </div>
        )}
        <div className="chips" role="group" aria-label="카테고리">
          {CATEGORIES.map((c) => {
            const selected = state.category === c;
            return (
              <button key={c} aria-pressed={selected} className={`chip filter label-large ${selected ? 'selected' : ''}`} onClick={() => set('category', c)}>
                {selected && <Icon name="check" />}
                {CATEGORY_LABEL[c]}
              </button>
            );
          })}
        </div>

        {networkError ? (
          <EmptyState icon="cloud_off" title="메뉴를 불러오지 못했어요" body="네트워크 연결을 확인해 주세요." action={<button className="btn outlined" onClick={retry}>다시 시도</button>} />
        ) : state.loading ? (
          <Progress label="메뉴를 불러오는 중…" />
        ) : items.length === 0 ? (
          <EmptyState icon="no_food" title="메뉴가 없어요" />
        ) : (
          <ul className="list">
            {items.map((m) => {
              const soldOut = state.soldOut.includes(m.id);
              return (
                <li key={m.id}>
                  <button className={`list-item ${soldOut ? 'disabled' : ''}`} data-bench-action={`메뉴 선택: ${m.name}`} onClick={() => open(m.id)}>
                    <span className="leading-icon">
                      <Icon name={m.icon} />
                    </span>
                    <span className="list-text">
                      <span className="body-large">{m.name}</span>
                      <span className="body-medium supporting ellipsis">{m.description}</span>
                    </span>
                    <span className={`label-large trailing ${soldOut ? 'sold-out' : ''}`}>{soldOut ? '품절' : won(m.price)}</span>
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
