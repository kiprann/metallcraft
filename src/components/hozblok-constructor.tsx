import { useMemo, useState } from 'react';
import { Check, FileText, Layers, PaintBucket, Ruler, Send, Sofa, Sparkles, Zap } from 'lucide-react';

type RoofType = 'shed' | 'gable';
type DoorPos = 'left' | 'center' | 'right';
type Insulation = 'none' | '50' | '100';
type P3 = [number, number, number];

type RalColor = { code: string; name: string; hex: string };

const ralPalette: RalColor[] = [
  { code: 'Zn', name: 'оцинкованный, без покраски', hex: '#C8CDD1' },
  { code: 'RAL 7024', name: 'графитовый серый', hex: '#464B50' },
  { code: 'RAL 8017', name: 'шоколадно-коричневый', hex: '#453029' },
  { code: 'RAL 6005', name: 'зелёный мох', hex: '#2B352B' },
  { code: 'RAL 3005', name: 'красное вино', hex: '#5C1A20' },
  { code: 'RAL 5005', name: 'сигнальный синий', hex: '#1E5C99' },
];

const lengthAnchors: Array<[number, number]> = [[2, 45000], [3, 55000], [4, 75000], [5, 90000], [6, 105000]];
const widthFactor: Record<string, number> = { '2': 1, '2.5': 1.09, '3': 1.18 };

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const VW = 900;
const VH = 560;
const PAD = { l: 112, r: 84, t: 66, b: 112 };

function baseForLength(len: number): number {
  for (let i = 0; i < lengthAnchors.length - 1; i++) {
    const [a, pa] = lengthAnchors[i];
    const [b, pb] = lengthAnchors[i + 1];
    if (len <= b) return pa + ((pb - pa) * (len - a)) / (b - a);
  }
  return 105000 + (len - 6) * 15000;
}

function shade(hex: string, factor: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `rgb(${r},${g},${b})`;
}

function isLight(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
}

function iso(p: P3): [number, number] {
  return [(p[0] - p[1]) * COS, (p[0] + p[1]) * SIN - p[2]];
}

function facadeLayout(L: number, doorPos: DoorPos, windowCount: number) {
  const doorW = 900;
  const doorH = 2000;
  const edge = 150;
  const gap = 150;
  const doorX = doorPos === 'left' ? edge : doorPos === 'right' ? L - edge - doorW : (L - doorW) / 2;
  const cap = (s: number) => Math.max(250, Math.min(1000, s));
  const leftSpace = doorX - gap - edge;
  const rightSpace = L - doorX - doorW - gap - edge;
  const wins: Array<{ x: number; w: number }> = [];
  if (windowCount === 1) {
    if (rightSpace >= leftSpace) wins.push({ x: doorX + doorW + gap + Math.max(0, rightSpace - cap(rightSpace)) / 2, w: cap(rightSpace) });
    else wins.push({ x: doorX - gap - leftSpace + Math.max(0, leftSpace - cap(leftSpace)) / 2, w: cap(leftSpace) });
  } else if (windowCount === 2) {
    if (leftSpace < rightSpace / 2) {
      const w = cap((rightSpace - gap) / 2);
      wins.push({ x: doorX + doorW + gap, w });
      wins.push({ x: doorX + doorW + gap + w + gap, w });
    } else if (rightSpace < leftSpace / 2) {
      const w = cap((leftSpace - gap) / 2);
      wins.push({ x: doorX - gap - w, w });
      wins.push({ x: doorX - gap - 2 * w - gap, w });
    } else {
      const w = Math.min(cap(leftSpace), cap(rightSpace));
      wins.push({ x: doorX - gap - w, w });
      wins.push({ x: doorX + doorW + gap, w });
    }
  }
  return { doorX, doorW, doorH, wins, winZ0: 1100, winZ1: 1900 };
}

function Dim({
  a,
  b,
  off,
  label,
  textDy = -6,
  textAnchor = 'middle',
  textDx = 0,
}: {
  a: [number, number];
  b: [number, number];
  off: [number, number];
  label: string;
  textDy?: number;
  textAnchor?: 'start' | 'middle';
  textDx?: number;
}) {
  const a2: [number, number] = [a[0] + off[0], a[1] + off[1]];
  const b2: [number, number] = [b[0] + off[0], b[1] + off[1]];
  const mx = (a2[0] + b2[0]) / 2 + textDx;
  const my = (a2[1] + b2[1]) / 2 + textDy;
  return (
    <g>
      <path className="cad-ext" d={`M${a[0]} ${a[1]} L${a2[0]} ${a2[1]}`} />
      <path className="cad-ext" d={`M${b[0]} ${b[1]} L${b2[0]} ${b2[1]}`} />
      <path className="cad-dim-line" d={`M${a2[0]} ${a2[1]} L${b2[0]} ${b2[1]}`} markerStart="url(#cad-arrow)" markerEnd="url(#cad-arrow)" />
      <text className="cad-dim" x={mx} y={my} textAnchor={textAnchor}>{label}</text>
    </g>
  );
}

function HozblokConstructor({ onSend }: { onSend: (dimensions: string, spec: string) => void }) {
  const [length, setLength] = useState(4);
  const [width, setWidth] = useState(2);
  const [roof] = useState<RoofType>('shed');
  const [windowCount] = useState(0);
  const [doorPos, setDoorPos] = useState<DoorPos>('center');
  const [insulation] = useState<Insulation>('none');
  const [electric] = useState(false);
  const [woodFloor, setWoodFloor] = useState(true);
  const [shelfLength, setShelfLength] = useState(0);
  const shelfPrices: Record<number, number> = { 0: 0, 2: 1500, 3: 2000, 4: 2500, 5: 3000, 6: 4000 };
  const [wallColor, setWallColor] = useState(ralPalette[0]);
  const [roofColor] = useState(ralPalette[0]);

  const L = length * 1000;
  const W = width * 1000;
  const shed = roof === 'shed';
  const hWall = 2200;
  const hFront = shed ? 2450 : hWall;
  const hBack = hWall;
  const rise = shed ? 0 : Math.round(W * 0.35);
  const layout = facadeLayout(L, doorPos, windowCount);

  const price = useMemo(() => Math.round(length * width * 10000 + shelfPrices[shelfLength]), [length, width, shelfLength]);

  const formatPrice = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;

  const specText = [
    `Хозблок ${length} × ${width} м, высота ${shed ? `${hFront}/${hBack}` : hWall} мм`,
    'Крыша: односкатная, оцинкованный металл',
    `Дверь: ${doorPos === 'left' ? 'слева' : doorPos === 'center' ? 'по центру' : 'справа'}`,
    'Окна: не предусмотрены',
    'Утепление: не предусмотрено',

    woodFloor ? 'Пол: доска 25 мм' : 'Пол: без настила',
    `Стены (профлист): ${wallColor.code === 'Zn' ? 'оцинкованный, без покраски' : `${wallColor.code} (${wallColor.name})`}`,
    'Кровля: только оцинкованная',
    `Полки: ${shelfLength ? `${shelfLength} м (+${formatPrice(shelfPrices[shelfLength])})` : 'без полок'}`,
    `Предварительная стоимость: ${formatPrice(price)}`,
  ].filter(Boolean).join('; ');

  const dimsText = `${length} × ${width} м (${(length * width).toFixed(1)} м²) — предварительно ${formatPrice(price)}`;

  // ---- SVG model geometry ----
  const drawing = useMemo(() => {
    const hTopAt = (y: number) => (shed ? hFront - ((hFront - hBack) * y) / W : hWall);
    const rightWall: P3[] = [[0, 0, 0], [L, 0, 0], [L, 0, hFront], [0, 0, hFront]];
    const leftWall: P3[] =
      shed
        ? [[0, 0, 0], [0, W, 0], [0, W, hBack], [0, 0, hFront]]
        : [[0, 0, 0], [0, W, 0], [0, W, hWall], [0, W / 2, hWall + rise], [0, 0, hWall]];
    const roofNear: P3[] = shed
      ? [[0, 0, hFront], [L, 0, hFront], [L, W, hBack], [0, W, hBack]]
      : [[0, 0, hWall], [L, 0, hWall], [L, W / 2, hWall + rise], [0, W / 2, hWall + rise]];
    const roofFar: P3[] | null = shed
      ? null
      : [[0, W / 2, hWall + rise], [L, W / 2, hWall + rise], [L, W, hWall], [0, W, hWall]];
    const ground: P3[] = [[-180, -180, 0], [L + 180, -180, 0], [L + 180, W + 180, 0], [-180, W + 180, 0]];

    const raw = [...ground, ...rightWall, ...leftWall, ...roofNear, ...(roofFar ?? [])].map(iso);
    const xs = raw.map(p => p[0]);
    const ys = raw.map(p => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const scale = Math.min((VW - PAD.l - PAD.r) / (maxX - minX), (VH - PAD.t - PAD.b) / (maxY - minY));
    const ox = PAD.l + (VW - PAD.l - PAD.r - (maxX - minX) * scale) / 2;
    const oy = PAD.t + (VH - PAD.t - PAD.b - (maxY - minY) * scale) / 2;
    const pt = (p: P3): [number, number] => {
      const [rx, ry] = iso(p);
      return [ox + (rx - minX) * scale, oy + (ry - minY) * scale];
    };
    const poly = (pts: P3[]) => pts.map(pt).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

    const seamGap = 560;
    const rightSeams: Array<[[number, number], [number, number]]> = [];
    for (let x = seamGap; x < L - 60; x += seamGap) {
      rightSeams.push([pt([x, 0, 0]), pt([x, 0, hFront])]);
    }
    const leftSeams: Array<[[number, number], [number, number]]> = [];
    for (let y = seamGap; y < W - 60; y += seamGap) {
      leftSeams.push([pt([0, y, 0]), pt([0, y, hTopAt(y)])]);
    }

    const hidden: Array<[[number, number], [number, number]]> = [
      [pt([L, W, 0]), pt([L, W, shed ? hBack : hWall])],
      [pt([L, W, 0]), pt([0, W, 0])],
    ];

    const rectFace = (x0: number, x1: number, z0: number, z1: number) =>
      poly([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]]);

    const door = rectFace(layout.doorX, layout.doorX + layout.doorW, 0, layout.doorH);
    const handle = pt([layout.doorX + layout.doorW - 110, 0, 1000]);
    const windows = layout.wins.map(w => {
      const quad = rectFace(w.x, w.x + w.w, layout.winZ0, layout.winZ1);
      const c1 = pt([(w.x + w.x + w.w) / 2, 0, layout.winZ0]);
      const c2 = pt([(w.x + w.x + w.w) / 2, 0, layout.winZ1]);
      const c3 = pt([w.x, 0, (layout.winZ0 + layout.winZ1) / 2]);
      const c4 = pt([w.x + w.w, 0, (layout.winZ0 + layout.winZ1) / 2]);
      return { quad, mullions: [`${c1[0]},${c1[1]} ${c2[0]},${c2[1]}`, `${c3[0]},${c3[1]} ${c4[0]},${c4[1]}`] };
    });

    const box = electric
      ? (() => {
          const bx = layout.doorX >= 400 ? layout.doorX - 280 : layout.doorX + layout.doorW + 80;
          return rectFace(bx, bx + 200, 1400, 1750);
        })()
      : null;

    const trimColor = shade(roofColor.hex, isLight(roofColor.hex) ? 0.55 : 1.15);
    const corners: Array<[[number, number], [number, number]]> = [
      [pt([0, 0, 0]), pt([0, 0, hFront])],
      [pt([L, 0, 0]), pt([L, 0, hFront])],
      [pt([0, W, 0]), pt([0, W, shed ? hBack : hWall])],
    ];

    const dimA = { L: pt([0, 0, 0]), R: pt([L, 0, 0]), H: pt([L, 0, hFront]), Wd: pt([0, W, 0]) };
    const dims = {
      length: <Dim a={dimA.L} b={dimA.R} off={[0, 46]} label={`${L} мм`} />,
      width: <Dim a={dimA.L} b={dimA.Wd} off={[-46, 22]} label={`${W} мм`} />,
      height: <Dim a={dimA.R} b={dimA.H} off={[40, 0]} label={`${hFront} мм`} textAnchor="start" textDx={-26} textDy={-8} />,
    };

    return {
      ground: poly(ground),
      rightWall: poly(rightWall),
      leftWall: poly(leftWall),
      roofNear: poly(roofNear),
      roofFar: roofFar ? poly(roofFar) : null,
      rightSeams,
      leftSeams,
      hidden,
      door,
      handle,
      windows,
      box,
      corners,
      trimColor,
      dims,
      ridge: !shed ? `${pt([0, W / 2, hWall + rise])[0]},${pt([0, W / 2, hWall + rise])[1]} ${pt([L, W / 2, hWall + rise])[0]},${pt([L, W / 2, hWall + rise])[1]}` : null,
      scaleLabel: `1 : ${Math.round(1000 / scale / 10) * 10}`,
    };
  }, [L, W, shed, rise, layout, electric, roofColor, hFront, hBack]);

  return (
    <div className="cad-shell">
      <div className="cad-toolbar" aria-hidden="true">
        <span className="cad-dot" />
        <span>МК / СВ-01 · ХОЗБЛОК · ИЗОМЕТРИЯ</span>
        <span className="cad-toolbar-right">L={L} W={W} H={hFront} · М {drawing.scaleLabel}</span>
      </div>
      <div className="cad-body">
        <div className="cad-canvas">
          <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={`Чертёж хозблока ${length} на ${width} метра, ${roof === 'shed' ? 'односкатная' : 'двускатная'} крыша`} className="cad-svg">
            <defs>
              <marker id="cad-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 Z" fill="#38BDF8" />
              </marker>
            </defs>
            <polygon points={drawing.ground} fill="#14181C" stroke="#262C34" strokeWidth="1" />
            <polygon points={drawing.rightWall} fill={shade(wallColor.hex, 1.06)} stroke="#111418" strokeWidth="1" />
            <polygon points={drawing.leftWall} fill={shade(wallColor.hex, 0.72)} stroke="#111418" strokeWidth="1" />
            {drawing.roofFar && <polygon points={drawing.roofFar} fill={shade(roofColor.hex, 0.8)} stroke="#111418" strokeWidth="1" />}
            <polygon points={drawing.roofNear} fill={shade(roofColor.hex, 1.12)} stroke="#111418" strokeWidth="1" />
            {drawing.ridge && <polyline points={drawing.ridge} fill="none" stroke={shade(roofColor.hex, 1.35)} strokeWidth="1.4" />}
            <g stroke="rgba(0,0,0,.22)" strokeWidth="0.9">
              {drawing.rightSeams.map(([a, b], i) => <line key={`rs${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
              {drawing.leftSeams.map(([a, b], i) => <line key={`ls${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
            </g>
            <g stroke="#3A434E" strokeWidth="1" strokeDasharray="5 4">
              {drawing.hidden.map(([a, b], i) => <line key={`h${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
            </g>
            <g strokeLinecap="square" stroke={drawing.trimColor} strokeWidth="4">
              {drawing.corners.map(([a, b], i) => <line key={`c${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
            </g>
            <polygon points={drawing.door} fill="#22272D" stroke="#0F1216" strokeWidth="1" />
            <circle cx={drawing.handle[0]} cy={drawing.handle[1]} r="3" fill="#5A646F" />
            {drawing.windows.map((w, i) => (
              <g key={i}>
                <polygon points={w.quad} fill="#A8D3EE" stroke="#63788A" strokeWidth="1.2" />
                {w.mullions.map((m, j) => <line key={j} x1={m.split(' ')[0].split(',')[0]} y1={m.split(' ')[0].split(',')[1]} x2={m.split(' ')[1].split(',')[0]} y2={m.split(' ')[1].split(',')[1]} stroke="#63788A" strokeWidth="1" />)}
              </g>
            ))}
            {drawing.box && <polygon points={drawing.box} fill="#3A434E" stroke="#59636E" strokeWidth="1" />}
            {drawing.dims.length}
            {drawing.dims.width}
            {drawing.dims.height}
          </svg>
        </div>

        <div className="cad-params">
          <div className="cad-group">
            <span className="cad-group-label"><Ruler size={13} /> Длина</span>
            <div className="cad-chips" role="group" aria-label="Типовая длина">
              {[2, 3, 4, 5, 6].map(v => (
                <button key={v} type="button" className={`cad-chip${length === v ? ' active' : ''}`} onClick={() => setLength(v)}>{v} м</button>
              ))}
            </div>
            <div className="cad-stepper">
              <button type="button" aria-label="Меньше" onClick={() => setLength(v => Math.max(1, Math.round((v - 0.5) * 2) / 2))}>−</button>
              <output>{length.toFixed(1)} м</output>
              <button type="button" aria-label="Больше" onClick={() => setLength(v => Math.min(12, Math.round((v + 0.5) * 2) / 2))}>+</button>
            </div>
          </div>

          <div className="cad-group">
            <span className="cad-group-label"><Ruler size={13} /> Ширина</span>
            <div className="cad-chips" role="group" aria-label="Ширина">
              {[2, 2.5, 3].map(v => (
                <button key={v} type="button" className={`cad-chip${width === v ? ' active' : ''}`} onClick={() => setWidth(v)}>{v} м</button>
              ))}
            </div>
            <div className="cad-stepper"><button type="button" aria-label="Уменьшить ширину" onClick={() => setWidth(v => Math.max(1, Math.round((v - 0.5) * 2) / 2))}>−</button><output>{width.toFixed(1)} м</output><button type="button" aria-label="Увеличить ширину" onClick={() => setWidth(v => Math.min(6, Math.round((v + 0.5) * 2) / 2))}>+</button></div>
            <small className="cad-note">Можно задать нестандартные габариты с шагом 0,5 м.</small>
          </div>

          <div className="cad-group">
            <span className="cad-group-label"><PaintBucket size={13} /> Цвет стен — любой RAL без доплаты</span>
            <div className="cad-swatches">
              {ralPalette.map(c => (
                <button key={c.code} type="button" className={`cad-swatch${wallColor.code === c.code ? ' active' : ''}`} style={{ background: c.hex }} aria-label={`${c.code} ${c.name}`} aria-pressed={wallColor.code === c.code} onClick={() => setWallColor(c)}>
                  {wallColor.code === c.code && <Check size={15} color={isLight(c.hex) ? '#111' : '#fff'} />}
                </button>
              ))}
            </div>
            <span className="cad-swatch-code">{wallColor.code === 'Zn' ? 'Zn · без покраски' : `${wallColor.code} · ${wallColor.name}`}</span>
          </div>

          <div className="cad-group">
            <span className="cad-group-label"><Layers size={13} /> Комплектация</span>
            <p className="cad-note">Односкатная крыша из оцинкованного металла. Окна и утепление не предусмотрены.</p>
            <div className="cad-seg">
              <button type="button" className={`cad-chip${woodFloor ? ' active' : ''}`} aria-pressed={woodFloor} onClick={() => setWoodFloor(v => !v)}>Пол из доски 25 мм</button>
            </div>
            <span className="cad-group-label">Дополнительные полки</span>
            <div className="cad-chips" role="group" aria-label="Дополнительные полки">
              {Object.entries(shelfPrices).map(([v, p]) => (
                <button key={v} type="button" className={`cad-chip${shelfLength === Number(v) ? ' active' : ''}`} aria-pressed={shelfLength === Number(v)} onClick={() => setShelfLength(Number(v))}>
                  {v === '0' ? 'Без полок' : `${v} м — ${p.toLocaleString('ru-RU')} ₽`}
                </button>
              ))}
            </div>
          </div>

          <div className="cad-summary">
          <div className="cad-spec" aria-live="polite">
            <span className="cad-group-label"><FileText size={13} /> Спецификация</span>
            <div className="cad-spec-row"><span>Габариты</span><b>{length} × {width} × {shed ? `${hFront}/${hBack}` : hWall} мм</b></div>
            <div className="cad-spec-row"><span>Крыша</span><b>Односкатная, оцинкованная</b></div>
            <div className="cad-spec-row"><span>Дверь</span><b>{doorPos === 'left' ? 'слева' : doorPos === 'center' ? 'центр' : 'справа'}</b></div>
            <div className="cad-spec-row"><span>Полки</span><b>{shelfLength ? `${shelfLength} м` : 'нет'}</b></div>
            <div className="cad-spec-row"><span>Стены</span><b>{wallColor.code}</b></div>
            <div className="cad-spec-row"><span>Кровля</span><b>Оцинковка</b></div>
          </div>

          <div className="cad-price-row">
            <span className="cad-price">{formatPrice(price)}<small>предварительно: 10 000 ₽/м² + полки</small></span>
          </div>
          <button type="button" className="cad-send" onClick={() => onSend(dimsText, specText)}>
            <Sparkles size={16} /> Заказать расчёт <Send size={15} />
          </button>
          <p className="cad-note">Расчёт предварительный: финальная цена фиксируется после замера и согласования комплектации.</p>
          </div>

          <div className="cad-mobile-bar">
            <span className="cad-mobile-price mono">{formatPrice(price)}</span>
            <button type="button" className="cad-send cad-send--compact" onClick={() => onSend(dimsText, specText)}>
              <Sparkles size={15} /> Заказать расчёт
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default HozblokConstructor;
