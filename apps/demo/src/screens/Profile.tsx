import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, type ProfileState } from '../bench';
import { TopBar } from '../ui';

const MEMBERSHIP_LABEL: Record<string, string> = { basic: '일반', gold: '골드', vip: 'VIP' };

export function Profile() {
  const [state] = useScreenState<ProfileState>(bench, 'profile');
  const [userName] = useGlobal(bench, 'userName');
  const [membership] = useGlobal(bench, 'membership');
  const [darkMode, setDarkMode] = useGlobal(bench, 'darkMode');

  const logout = () => {
    bench.setGlobal('loggedIn', false);
    bench.setGlobal('cart', []);
    bench.go('login');
  };

  return (
    <div className="screen">
      <TopBar title="마이페이지" back="menu" />
      <div className="content">
        <div className="profile-card">
          <div className="avatar">{userName.slice(0, 1) || '?'}</div>
          <div>
            <div className="profile-name">{userName || '이름 없음'}</div>
            <span className={`membership m-${membership}`}>{MEMBERSHIP_LABEL[membership] ?? membership}</span>
          </div>
        </div>
        <div className="stats">
          <div>
            <span>포인트</span>
            <strong>{state.points.toLocaleString('ko-KR')}P</strong>
          </div>
          <div>
            <span>주문 횟수</span>
            <strong>{state.orderCount}회</strong>
          </div>
        </div>
        <ul className="settings-list">
          <li>
            <span>다크 모드</span>
            <button className="toggle" role="switch" aria-checked={darkMode} aria-label="다크 모드" onClick={() => setDarkMode(!darkMode)}>
              <span />
            </button>
          </li>
        </ul>
        <button className="wide outline" onClick={logout}>
          로그아웃
        </button>
      </div>
    </div>
  );
}
