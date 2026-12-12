import { useState } from 'react';
import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, type LoginState } from '../bench';
import { Icon, TextField } from '../ui';

export function Login() {
  const [state, set] = useScreenState<LoginState>(bench, 'login');
  const [networkError] = useGlobal(bench, 'networkError');
  const [password, setPassword] = useState('');

  const submit = () => {
    if (!state.email.includes('@')) {
      set('error', '이메일 형식을 확인해 주세요.');
      return;
    }
    set('error', '');
    set('loading', true);
    window.setTimeout(() => {
      set('loading', false);
      if (bench.getSnapshot().screen !== 'login') return;
      if (bench.global('networkError')) {
        set('error', '네트워크 연결이 불안정해요. 잠시 후 다시 시도해 주세요.');
        return;
      }
      bench.setGlobal('loggedIn', true);
      bench.setGlobal('userName', state.email.split('@')[0]!);
      bench.go('menu');
    }, 700);
  };

  return (
    <div className="screen login">
      <div className="login-hero">
        <span className="hero-icon">
          <Icon name="local_cafe" />
        </span>
        <h1 className="headline-medium">오늘의 커피</h1>
        <p className="body-medium supporting">줄 서지 말고 미리 주문하세요</p>
      </div>
      <form
        className="login-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <TextField label="이메일" type="email" value={state.email} placeholder="you@example.com" onChange={(v) => set('email', v)} error={!!state.error} />
        <TextField label="비밀번호" type="password" value={password} placeholder="아무 값이나 입력" onChange={setPassword} />
        {state.error && (
          <p className="body-small error-text" role="alert">
            {state.error}
          </p>
        )}
        {networkError && !state.error && (
          <p className="body-small supporting with-icon">
            <Icon name="signal_wifi_bad" /> 네트워크 상태가 좋지 않아요
          </p>
        )}
        <button className="btn filled wide" type="submit" disabled={state.loading}>
          {state.loading ? '로그인 중…' : '로그인'}
        </button>
      </form>
    </div>
  );
}
