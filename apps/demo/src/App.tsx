import { useSyncExternalStore, type ComponentType } from 'react';
import { useGlobal } from '@prototypebench/sdk/react';
import { bench, currentRoute } from './bench';
import { EmptyState, LoginRequired } from './ui';
import { Login } from './screens/Login';
import { Menu } from './screens/Menu';
import { Detail } from './screens/Detail';
import { Cart } from './screens/Cart';
import { Checkout } from './screens/Checkout';
import { Complete } from './screens/Complete';
import { Profile } from './screens/Profile';

const SCREENS: Record<string, ComponentType> = {
  login: Login,
  menu: Menu,
  detail: Detail,
  cart: Cart,
  checkout: Checkout,
  complete: Complete,
  profile: Profile,
};

function subscribeHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function App() {
  const route = useSyncExternalStore(subscribeHash, currentRoute);
  const [loggedIn] = useGlobal(bench, 'loggedIn');
  const [darkMode] = useGlobal(bench, 'darkMode');

  const Screen = route ? SCREENS[route] : undefined;
  let body = Screen ? (
    <Screen />
  ) : (
    <div className="screen">
      <EmptyState icon="help" title="알 수 없는 화면" body={route ?? '(없음)'} />
    </div>
  );
  if (Screen && route !== 'login' && !loggedIn) body = <LoginRequired />;

  return (
    <div className={`phone ${darkMode ? 'dark' : ''}`} data-screen={route ?? ''}>
      {body}
    </div>
  );
}
