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

interface Props {
  url: string;
  frameKey: string;
  iframeRef: RefObject<HTMLIFrameElement | null>;
  onFrameLoad: () => void;
  device: DeviceId;
  status: Status;
}

const MARGIN = 48;

export function Viewport({ url, frameKey, iframeRef, onFrameLoad, device, status }: Props) {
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
  const scale = fill || stage.w === 0 ? 1 : Math.min(1, (stage.w - MARGIN) / spec.width, (stage.h - MARGIN) / spec.height);

  return (
    <div className="stage" ref={stageRef}>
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
            <p>
              주소가 맞는지, 프로토타입 서버가 켜져 있는지, 프로토타입에서 <code>bench.start()</code>를 호출했는지 확인하세요.
            </p>
            <code className="callout-url">{url}</code>
          </div>
        </div>
      )}
    </div>
  );
}
