import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, type ProfileState } from '../bench';
import { Icon, TopBar } from '../ui';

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
        <div className="profile-head">
          <span className="avatar title-large">{userName.slice(0, 1) || '?'}</span>
          <div>
            <p className="title-large">{userName || '이름 없음'}</p>
            <span className={`membership label-medium m-${membership}`}>{MEMBERSHIP_LABEL[membership] ?? membership} 멤버</span>
          </div>
        </div>
        <div className="stats">
          <div className="card filled-card">
            <span className="label-medium supporting">포인트</span>
            <strong className="headline-small">{state.points.toLocaleString('ko-KR')}P</strong>
          </div>
          <div className="card filled-card">
            <span className="label-medium supporting">주문 횟수</span>
            <strong className="headline-small">{state.orderCount}회</strong>
          </div>
        </div>
        <ul className="list">
          <li className="list-item static">
            <span className="leading-icon plain">
              <Icon name="dark_mode" />
            </span>
            <span id="dark-label" className="list-text body-large">
              다크 모드
            </span>
            <button className="switch" role="switch" aria-checked={darkMode} aria-labelledby="dark-label" onClick={() => setDarkMode(!darkMode)}>
              <span className="switch-handle">{darkMode && <Icon name="check" />}</span>
            </button>
          </li>
        </ul>
        <button className="btn outlined wide spaced" onClick={logout}>
          <Icon name="logout" />
          로그아웃
        </button>
      </div>
    </div>
  );
}
