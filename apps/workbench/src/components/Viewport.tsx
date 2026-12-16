import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Status } from '../session';
import { Icon, type IconName } from './Icon';

export const DEVICES: { id: string; label: string; icon: IconName; width: number; height: number }[] = [
  { id: 'phone', label: '모바일', icon: 'phone', width: 390, height: 844 },
  { id: 'tablet', label: '태블릿', icon: 'tablet', width: 820, height: 1180 },
  { id: 'desktop', label: '데스크톱', icon: 'desktop', width: 1280, height: 800 },
  { id: 'fill', label: '채우기', icon: 'fill', width: 0, height: 0 },
];

export type DeviceId = 'phone' | 'tablet' | 'desktop' | 'fill';

/** "fit" shrinks the device to the canvas; a number is a fixed scale and the canvas scrolls. */
export type Zoom = 'fit' | 0.5 | 0.75 | 1;
export const ZOOMS: Zoom[] = ['fit', 0.5, 0.75, 1];

interface Props {
  url: string;
  frameKey: string;
  iframeRef: RefObject<HTMLIFrameElement | null>;
  onFrameLoad: () => void;
  device: DeviceId;
  zoom: Zoom;
  status: Status;
  error: string | null;
}

const MARGIN = 48;

export function Viewport({ url, frameKey, iframeRef, onFrameLoad, device, zoom, status, error }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (width > 0 && height > 0) setStage({ w: width, h: height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const spec = DEVICES.find((d) => d.id === device) ?? DEVICES[0]!;
  const fill = spec.id === 'fill';
  const fitScale = stage.w === 0 ? 1 : Math.min(1, (stage.w - MARGIN) / spec.width, (stage.h - MARGIN) / spec.height);
  const scale = fill ? 1 : zoom === 'fit' ? fitScale : zoom;

  if (status === 'idle' || url === '') {
    return (
      <div className="stage stage-idle" ref={stageRef}>
        <div>
          <strong>연결된 프로토타입이 없습니다</strong>
          <p>왼쪽에서 주소를 입력하거나 최근 목록에서 고르세요.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`stage ${fill ? 'stage-fill' : ''}`} ref={stageRef}>
      <div className={`device device-${spec.id}`} style={fill ? undefined : { width: spec.width * scale, height: spec.height * scale }}>
        <iframe
          key={frameKey}
          ref={iframeRef}
          src={url}
          title="프로토타입"
          onLoad={onFrameLoad}
          style={fill ? undefined : { width: spec.width, height: spec.height, transform: `scale(${scale})` }}
        />
      </div>
      {!fill && (
        <div className="scale-note">
          {spec.width} × {spec.height} · {Math.round(scale * 100)}%
        </div>
      )}
      {status === 'timeout' && (
        <div className="callout callout-error" role="alert">
          <Icon name="unlink" />
          <div>
            <strong>어댑터가 응답하지 않습니다</strong>
            {url.startsWith('file:') && window.location.protocol !== 'file:' && (
              <p>
                브라우저는 웹 주소로 연 워크벤치가 컴퓨터의 파일을 여는 것을 막습니다. <code>PrototypeBench.html</code> 파일로 연 워크벤치에서 연결하세요.
              </p>
            )}
            <p>
              주소가 맞는지, 프로토타입 서버가 켜져 있는지, 프로토타입에서 <code>bench.start()</code>를 호출했는지 확인하세요.
            </p>
            <code className="callout-url">{url}</code>
          </div>
        </div>
      )}
      {status === 'error' && (
        <div className="callout callout-error" role="alert">
          <Icon name="warning" />
          <div>
            <strong>어댑터 선언에 문제가 있어 시작하지 못했습니다</strong>
            <p className="callout-error-text">{error}</p>
            <code className="callout-url">{url}</code>
          </div>
        </div>
      )}
    </div>
  );
}
