import { memo, useMemo, useState } from 'react';
import { Check, FileText, Layers, PaintBucket, Ruler, Send, Sparkles, Zap, Sofa, Box } from 'lucide-react';

export type CadCategory = 'hozblok' | 'bytovka' | 'naves' | 'zabor' | 'ferma' | 'karkas';

export const cadCategoryMeta: { id: CadCategory; label: string }[] = [
  { id: 'hozblok', label: 'Хозблоки' },
  { id: 'bytovka', label: 'Бытовки' },
  { id: 'zabor', label: 'Заборы' },
  { id: 'karkas', label: 'Чисто каркас' },
];

const categoryTitles: Record<CadCategory, string> = {
  hozblok: 'ХОЗБЛОК',
  bytovka: 'БЫТОВКА',
  naves: 'НАВЕС',
  zabor: 'ЗАБОР',
  ferma: 'ФЕРМА',
  karkas: 'МЕТАЛЛОКАРКАС',
};

type RoofType = 'shed' | 'gable';
type DoorPos = 'left' | 'center' | 'right';
type Insulation = 'none' | '50' | '100';
type P3 = [number, number, number];

type RalColor = { code: string; name: string; hex: string };

const ralPalette: RalColor[] = [
  { code: 'Zn', name: 'Цинк', hex: '#C8CDD1' },
  { code: 'RAL 7024', name: 'графитовый серый', hex: '#464B50' },
  { code: 'RAL 8017', name: 'шоколадно-коричневый', hex: '#453029' },
  { code: 'RAL 6005', name: 'зелёный мох', hex: '#2B352B' },
  { code: 'RAL 3005', name: 'красное вино', hex: '#5C1A20' },
  { code: 'RAL 5005', name: 'сигнальный синий', hex: '#1E5C99' },
];

const hozblokAnchors: Array<[number, number]> = [[2, 45000], [3, 55000], [4, 75000], [5, 90000], [6, 105000]];
const bytovkaAnchors: Array<[number, number]> = [[2, 58000], [3, 74000], [4, 89000], [5, 105000], [6, 120000]];
const widthFactor: Record<string, number> = { '2': 1, '2.5': 1.09, '3': 1.18 };

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const VW = 900;
const VH = 560;
const PAD = { l: 112, r: 84, t: 66, b: 112 };

function baseForLength(len: number, anchors: Array<[number, number]>, tailRate = 15000): number {
  for (let i = 0; i < anchors.length - 1; i++) {
    const [a, pa] = anchors[i];
    const [b, pb] = anchors[i + 1];
    if (len <= b) return pa + ((pb - pa) * (len - a)) / (b - a);
  }
  const [lastL, lastP] = anchors[anchors.length - 1];
  return lastP + (len - lastL) * tailRate;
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

// ---------- iso drawing builder (hozblok / bytovka / karkas) ----------

function buildIso(opts: {
  L: number;
  W: number;
  hFront: number;
  hBack: number;
  rise: number;
  gable: boolean;
  cladding: boolean;
  wallColor: RalColor;
  roofColor: RalColor;
  layout: ReturnType<typeof facadeLayout>;
  electric: boolean;
}) {
  const { L, W, hFront, hBack, rise, gable, cladding, wallColor, roofColor, layout, electric } = opts;
  const hTopAt = (y: number) => (rise > 0 && !gable ? hFront - ((hFront - hBack) * y) / W : hFront);
  const rightWall: P3[] = [[0, 0, 0], [L, 0, 0], [L, 0, hFront], [0, 0, hFront]];
  const leftWall: P3[] = gable
    ? [[0, 0, 0], [0, W, 0], [0, W, hBack], [0, W / 2, hBack + rise], [0, 0, hBack]]
    : [[0, 0, 0], [0, W, 0], [0, W, hBack], [0, 0, hFront]];
  const roofNear: P3[] = gable
    ? [[0, 0, hBack], [L, 0, hBack], [L, W / 2, hBack + rise], [0, W / 2, hBack + rise]]
    : [[0, 0, hFront], [L, 0, hFront], [L, W, hBack], [0, W, hBack]];
  const roofFar: P3[] | null = gable
    ? [[0, W / 2, hBack + rise], [L, W / 2, hBack + rise], [L, W, hBack], [0, W, hBack]]
    : null;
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
  if (cladding) {
    for (let x = seamGap; x < L - 60; x += seamGap) rightSeams.push([pt([x, 0, 0]), pt([x, 0, hFront])]);
  } else {
    for (let x = 600; x < L - 100; x += 600) rightSeams.push([pt([x, 0, 0]), pt([x, 0, hFront])]);
  }
  const leftSeams: Array<[[number, number], [number, number]]> = [];
  if (cladding) {
    for (let y = seamGap; y < W - 60; y += seamGap) leftSeams.push([pt([0, y, 0]), pt([0, y, hTopAt(y)])]);
  } else {
    for (let y = 600; y < W - 100; y += 600) leftSeams.push([pt([0, y, 0]), pt([0, y, hTopAt(y)])]);
  }

  const hidden: Array<[[number, number], [number, number]]> = [
    [pt([L, W, 0]), pt([L, W, gable ? hBack : hBack])],
    [pt([L, W, 0]), pt([0, W, 0])],
  ];

  const rectFace = (x0: number, x1: number, z0: number, z1: number) =>
    poly([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]]);

  const door = cladding ? rectFace(layout.doorX, layout.doorX + layout.doorW, 0, layout.doorH) : null;
  const handle = cladding ? pt([layout.doorX + layout.doorW - 110, 0, 1000]) : null;
  const windows = cladding
    ? layout.wins.map(w => {
        const quad = rectFace(w.x, w.x + w.w, layout.winZ0, layout.winZ1);
        const c1 = pt([(w.x + w.x + w.w) / 2, 0, layout.winZ0]);
        const c2 = pt([(w.x + w.x + w.w) / 2, 0, layout.winZ1]);
        const c3 = pt([w.x, 0, (layout.winZ0 + layout.winZ1) / 2]);
        const c4 = pt([w.x + w.w, 0, (layout.winZ0 + layout.winZ1) / 2]);
        return { quad, mullions: [`${c1[0]},${c1[1]} ${c2[0]},${c2[1]}`, `${c3[0]},${c3[1]} ${c4[0]},${c4[1]}`] };
      })
    : [];

  const box = electric && cladding
    ? (() => {
        const bx = layout.doorX >= 400 ? layout.doorX - 280 : layout.doorX + layout.doorW + 80;
        return rectFace(bx, bx + 200, 1400, 1750);
      })()
    : null;

  const trimColor = shade(roofColor.hex, isLight(roofColor.hex) ? 0.55 : 1.15);
  const frameColor = shade(wallColor.hex, isLight(wallColor.hex) ? 0.7 : 1.2);
  const corners: Array<[[number, number], [number, number]]> = [
    [pt([0, 0, 0]), pt([0, 0, hFront])],
    [pt([L, 0, 0]), pt([L, 0, hFront])],
    [pt([0, W, 0]), pt([0, W, gable ? hBack : hBack])],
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
    frameColor,
    cladding,
    wallColorHex: wallColor.hex,
    roofColorHex: roofColor.hex,
    dims,
    ridge: gable ? `${pt([0, W / 2, hBack + rise])[0]},${pt([0, W / 2, hBack + rise])[1]} ${pt([L, W / 2, hBack + rise])[0]},${pt([L, W / 2, hBack + rise])[1]}` : null,
    scaleLabel: `1 : ${Math.round(1000 / scale / 10) * 10}`,
  };
}

// ---------- 2D elevation drawings (naves / zabor / ferma) ----------

type Flat2 = [number, number];

function buildNaves(W: number, form: 'arch' | 'shed' | 'gable', roofColor: RalColor, frameColor: RalColor) {
  const els: React.ReactNode[] = [];
  const x0 = 165;
  const x1 = 735;
  const y0 = 380;
  const postW = 12;
  const tieY = 196;
  const frame = shade(frameColor.hex, 1.2);
  const frameDark = shade(frameColor.hex, 0.72);
  const roof = shade(roofColor.hex, 1.18);
  const roofDark = shade(roofColor.hex, 0.65);
  const cx = (x0 + x1) / 2;

  const roofYAt = (x: number): number => {
    const t = (x - x0) / (x1 - x0);
    if (form === 'shed') return 140 + 52 * t;
    if (form === 'gable') return 176 - 64 * (1 - Math.abs(t - 0.5) * 2);
    return 186 - 76 * Math.sin(Math.PI * t) ** 0.9;
  };
  const archTopAt = (t: number): [number, number] => {
    const x = x0 + (x1 - x0) * t;
    const y = 186 * (1 - t) ** 2 + 2 * 110 * (1 - t) * t + 186 * t ** 2;
    return [x, y];
  };
  const archBotAt = (t: number): [number, number] => {
    const x = x0 + (x1 - x0) * t;
    const y = tieY * (1 - t) ** 2 + 2 * (tieY - 22) * (1 - t) * t + tieY * t ** 2;
    return [x, y];
  };

  // нижний пояс фермы
  if (form === 'arch') {
    els.push(<path key="tie" d={`M${x0} ${tieY} Q ${cx} ${tieY - 22} ${x1} ${tieY}`} fill="none" stroke={frameDark} strokeWidth="3.2" strokeLinecap="round" />);
  } else {
    els.push(<line key="tie" x1={x0} y1={tieY} x2={x1} y2={tieY} stroke={frameDark} strokeWidth="3.2" strokeLinecap="round" />);
  }

  // опорные столбы с пятками крепления
  const postsX = W >= 6 ? [x0, cx, x1] : [x0, x1];
  for (const px of postsX) {
    const topY = form === 'arch' ? tieY - 6 : roofYAt(px);
    els.push(<rect key={`post${px}`} x={px - postW / 2} y={topY} width={postW} height={y0 - topY} fill={frame} stroke="#111418" strokeWidth="1" />);
    els.push(<rect key={`base${px}`} x={px - postW / 2 - 9} y={y0 - 9} width={postW + 18} height={9} fill={frameDark} stroke="#111418" strokeWidth="0.8" />);
    els.push(<line key={`bolt${px}a`} x1={px - postW / 2 - 6} y1={y0 - 4.5} x2={px - postW / 2 - 2} y2={y0 - 4.5} stroke="#111418" strokeWidth="1" />);
    els.push(<line key={`bolt${px}b`} x1={px + postW / 2 + 2} y1={y0 - 4.5} x2={px + postW / 2 + 6} y2={y0 - 4.5} stroke="#111418" strokeWidth="1" />);
  }

  // раскосы фермы между поясами
  if (form === 'arch') {
    const n = 8;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const [tx, ty] = archTopAt(t);
      const [bx, by] = archBotAt(t);
      els.push(<line key={`arch${i}`} x1={tx} y1={ty} x2={bx} y2={by} stroke={frameDark} strokeWidth="1.8" />);
    }
    for (let i = 0; i < n; i++) {
      const [ax, ay] = archTopAt(i / n);
      const [bx, by] = archBotAt((i + 1) / n);
      els.push(<line key={`adiag${i}`} x1={ax} y1={ay} x2={bx} y2={by} stroke={frameDark} strokeWidth="1.4" opacity="0.8" />);
    }
  } else if (form === 'gable') {
    const n = 6;
    for (let i = 1; i < n; i++) {
      const x = x0 + (x1 - x0) * (i / n);
      els.push(<line key={`gv${i}`} x1={x} y1={roofYAt(x)} x2={x} y2={tieY} stroke={frameDark} strokeWidth="1.8" />);
    }
    els.push(<line key="gking" x1={cx} y1={112} x2={cx} y2={tieY} stroke={frameDark} strokeWidth="2.2" />);
    els.push(<line key="gd1" x1={x0} y1={tieY} x2={cx - (x1 - x0) / 8} y2={roofYAt(cx - (x1 - x0) / 8)} stroke={frameDark} strokeWidth="1.4" opacity="0.8" />);
    els.push(<line key="gd2" x1={x1} y1={tieY} x2={cx + (x1 - x0) / 8} y2={roofYAt(cx + (x1 - x0) / 8)} stroke={frameDark} strokeWidth="1.4" opacity="0.8" />);
  } else {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const xa = x0 + (x1 - x0) * (i / n);
      const xb = x0 + (x1 - x0) * ((i + 1) / n);
      els.push(<line key={`sv${i}`} x1={xa} y1={roofYAt(xa)} x2={xa} y2={tieY} stroke={frameDark} strokeWidth="1.8" />);
      els.push(<line key={`sd${i}`} x1={xa} y1={roofYAt(xa)} x2={xb} y2={tieY} stroke={frameDark} strokeWidth="1.4" opacity="0.8" />);
    }
    els.push(<line key="svl" x1={x1} y1={roofYAt(x1)} x2={x1} y2={tieY} stroke={frameDark} strokeWidth="1.8" />);
  }

  // основной контур кровли
  if (form === 'arch') {
    els.push(<path key="roof" d={`M${x0} 186 Q ${cx} 110 ${x1} 186`} fill="none" stroke={roof} strokeWidth="7" strokeLinecap="round" />);
    els.push(<path key="roof2" d={`M${x0} 193 Q ${cx} 117 ${x1} 193`} fill="none" stroke={roofDark} strokeWidth="2" opacity="0.7" />);
    for (let i = 0; i <= 12; i++) {
      const [x, y] = archTopAt(i / 12);
      els.push(<line key={`bat${i}`} x1={x} y1={y} x2={x} y2={y - 14} stroke={roofDark} strokeWidth="2" />);
    }
  } else if (form === 'gable') {
    els.push(<path key="roof" d={`M${x0 - 22} 188 L${cx} 112 L${x1 + 22} 188`} fill="none" stroke={roof} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />);
    for (let i = 1; i < 12; i++) {
      const x = x0 + (x1 - x0) * (i / 12);
      els.push(<line key={`bat${i}`} x1={x} y1={roofYAt(x)} x2={x} y2={roofYAt(x) - 14} stroke={roofDark} strokeWidth="2" />);
    }
  } else {
    els.push(<path key="roof" d={`M${x0} 140 L${x1} 192`} fill="none" stroke={roof} strokeWidth="7" strokeLinecap="round" />);
    els.push(<path key="roof2" d={`M${x0} 147 L${x1} 199`} fill="none" stroke={roofDark} strokeWidth="2" opacity="0.7" />);
    for (let i = 0; i <= 12; i++) {
      const x = x0 + (x1 - x0) * (i / 12);
      els.push(<line key={`bat${i}`} x1={x} y1={roofYAt(x)} x2={x} y2={roofYAt(x) - 14} stroke={roofDark} strokeWidth="2" />);
    }
  }

  els.push(<line key="ground" x1={60} y1={y0} x2={840} y2={y0} stroke="#3A434E" strokeWidth="1.5" />);

  return {
    els,
    dims: (
      <>
        <Dim a={[x0, y0]} b={[x1, y0]} off={[0, 52]} label={`${Math.round(W * 1000)} мм — пролёт`} />
        <Dim a={[x1, y0]} b={[x1, 190]} off={[46, 0]} label="2200–2500 мм" textAnchor="start" textDx={-30} textDy={-8} />
      </>
    ),
  };
}

function buildZabor(totalLen: number, heightM: number, fill: 'profnastil' | 'shtaketnik' | 'setka', color: RalColor, kalitka: boolean, vorota: 'none' | 'swing' | 'otkat') {
  const els: React.ReactNode[] = [];
  const y0 = 368;
  const hPx = heightM * 112;
  const yTop = y0 - hPx;
  const sectionLen = 2500;
  const visible = 5;
  const baseFill = shade(color.hex, 1.05);
  const darkFill = shade(color.hex, 0.72);
  const lagY1 = yTop + hPx * 0.2;
  const lagY2 = yTop + hPx * 0.78;

  const sections: Array<{ kind: 'sec' | 'kalitka' | 'vorota' }> = [];
  if (kalitka) sections.push({ kind: 'kalitka' });
  sections.push({ kind: 'sec' });
  if (vorota !== 'none') sections.push({ kind: 'vorota' });
  while (sections.length < visible) sections.push({ kind: 'sec' });
  const widthOf = (s: { kind: 'sec' | 'kalitka' | 'vorota' }) => (s.kind === 'vorota' ? 3000 : s.kind === 'kalitka' ? 1000 : sectionLen);
  const shownLen = sections.reduce((sum, s) => sum + widthOf(s), 0);
  const px = (m: number) => 80 + (m / shownLen) * 740;

  els.push(<line key="ground" x1={40} y1={y0} x2={860} y2={y0} stroke="#3A434E" strokeWidth="1.5" />);

  const drawFill = (x: number, w: number, key: string) => {
    if (fill === 'profnastil') {
      els.push(<rect key={key} x={x} y={yTop} width={w} height={hPx} fill={baseFill} stroke="#111418" strokeWidth="0.8" />);
      for (let sx = x + 14; sx < x + w; sx += 26) els.push(<line key={`${key}-s${Math.round(sx)}`} x1={sx} y1={yTop} x2={sx} y2={y0} stroke={darkFill} strokeWidth="1.1" />);
    } else if (fill === 'shtaketnik') {
      for (let sx = x + 5; sx < x + w - 4; sx += 12) els.push(<rect key={`${key}-p${Math.round(sx)}`} x={sx} y={yTop} width={5.5} height={hPx} rx={2} fill={baseFill} stroke="#111418" strokeWidth="0.5" />);
    } else {
      els.push(<rect key={key} x={x} y={yTop} width={w} height={hPx} fill="none" stroke={baseFill} strokeWidth="1.6" />);
      for (let sx = x + 17; sx < x + w; sx += 17) els.push(<line key={`${key}-v${Math.round(sx)}`} x1={sx} y1={yTop} x2={sx} y2={y0} stroke={baseFill} strokeWidth="1" />);
      for (let sy = yTop + 17; sy < y0; sy += 17) els.push(<line key={`${key}-h${Math.round(sy)}`} x1={x} y1={sy} x2={x + w} y2={sy} stroke={baseFill} strokeWidth="1" />);
    }
  };

  let xCursor = 0;
  const gateDims: React.ReactNode[] = [];
  sections.forEach((s, i) => {
    const wM = widthOf(s);
    const x = px(xCursor);
    const w = px(xCursor + wM) - px(xCursor);
    // столб с заглушкой
    els.push(<rect key={`post-${i}`} x={x - 5} y={yTop - 10} width={10} height={hPx + 10} fill={darkFill} stroke="#111418" strokeWidth="0.8" />);
    els.push(<rect key={`cap-${i}`} x={x - 7.5} y={yTop - 16} width={15} height={7} rx={1.5} fill={baseFill} stroke="#111418" strokeWidth="0.8" />);
    // горизонтальные лаги за заполнением
    els.push(<line key={`lag1-${i}`} x1={x + 5} y1={lagY1} x2={x + w - 5} y2={lagY1} stroke={darkFill} strokeWidth="5" opacity="0.55" />);
    els.push(<line key={`lag2-${i}`} x1={x + 5} y1={lagY2} x2={x + w - 5} y2={lagY2} stroke={darkFill} strokeWidth="5" opacity="0.55" />);

    if (s.kind === 'sec') {
      drawFill(x + 5, Math.max(10, w - 10), `f${i}`);
    } else if (s.kind === 'kalitka') {
      drawFill(x + 9, Math.max(12, w - 18), `kalf${i}`);
      els.push(<rect key={`kal-${i}`} x={x + 5} y={yTop} width={Math.max(12, w - 10)} height={hPx} fill="none" stroke={baseFill} strokeWidth="3" />);
      els.push(<circle key={`kalh-${i}`} cx={x + w - 16} cy={y0 - hPx * 0.55} r="3.2" fill={baseFill} stroke="#111418" strokeWidth="0.6" />);
      gateDims.push(<Dim key={`gd-${i}`} a={[x, y0]} b={[x + w, y0]} off={[0, 26]} label="1000 мм · калитка" />);
    } else {
      const gw = Math.max(14, w - 10);
      if (vorota === 'swing') {
        drawFill(x + 9, gw / 2 - 4, `vora${i}`);
        drawFill(x + 9 + gw / 2, gw / 2 - 4, `vorb${i}`);
        els.push(<rect key={`vorf${i}`} x={x + 5} y={yTop} width={gw} height={hPx} fill="none" stroke={baseFill} strokeWidth="3" />);
        els.push(<line key={`vorm${i}`} x1={x + 5 + gw / 2} y1={yTop} x2={x + 5 + gw / 2} y2={y0} stroke={baseFill} strokeWidth="3" />);
        els.push(<line key={`vord1${i}`} x1={x + 9} y1={y0} x2={x + 5 + gw / 2} y2={yTop} stroke={darkFill} strokeWidth="1.6" opacity="0.7" />);
        els.push(<line key={`vord2${i}`} x1={x + 9 + gw / 2} y1={yTop} x2={x + 5 + gw} y2={y0} stroke={darkFill} strokeWidth="1.6" opacity="0.7" />);
      } else {
        drawFill(x + 9 + gw * 0.22, gw * 0.72 - 8, `voro${i}`);
        els.push(<rect key={`vorf${i}`} x={x + 5 + gw * 0.22} y={yTop} width={gw * 0.72} height={hPx} fill="none" stroke={baseFill} strokeWidth="3" />);
        els.push(<line key={`vorr${i}`} x1={x} y1={y0 + 8} x2={x + w + 60} y2={y0 + 8} stroke="#3A434E" strokeWidth="3" strokeDasharray="10 6" />);
        els.push(<path key={`vora${i}r`} d={`M${x + w + 44} ${y0 + 2} L${x + w + 60} ${y0 + 8} L${x + w + 44} ${y0 + 14} Z`} fill="#3A434E" />);
      }
      gateDims.push(<Dim key={`gd-${i}`} a={[x, y0]} b={[x + w, y0]} off={[0, 26]} label="3000 мм · ворота" />);
    }
    xCursor += wM;
  });
  els.push(<rect key="post-end" x={px(xCursor) - 5} y={yTop - 10} width={10} height={hPx + 10} fill={darkFill} stroke="#111418" strokeWidth="0.8" />);
  els.push(<rect key="cap-end" x={px(xCursor) - 7.5} y={yTop - 16} width={15} height={7} rx={1.5} fill={baseFill} stroke="#111418" strokeWidth="0.8" />);

  return {
    els,
    dims: (
      <>
        {gateDims}
        <Dim a={[px(0), y0]} b={[px(sectionLen), y0]} off={[0, 52]} label={`${sectionLen} мм · секция`} />
        <Dim a={[px(0), yTop - 30]} b={[px(shownLen), yTop - 30]} off={[0, -30]} label={`${totalLen * 1000} мм всего`} />
        <Dim a={[px(shownLen), y0]} b={[px(shownLen), yTop]} off={[44, 0]} label={`${Math.round(heightM * 1000)} мм`} textAnchor="start" textDx={-30} textDy={-8} />
      </>
    ),
  };
}

function buildFerma(spanM: number, heightM: number, shape: 'triangle' | 'arch' | 'trapezoid' | 'flat', section: string) {
  const els: React.ReactNode[] = [];
  const x0 = 90;
  const x1 = 810;
  const y0 = 330;
  const hPx = Math.min(240, heightM * 160);
  const yTop = y0 - hPx;
  const stroke = '#C7CDD6';
  const accent = '#F97316';
  const divisions = shape === 'flat' ? Math.max(4, Math.round(spanM / 1.5)) : Math.max(4, Math.round(spanM / 2));

  const topYAt = (t: number): number => {
    if (shape === 'triangle') return y0 - hPx * (1 - Math.abs(t - 0.5) * 2);
    if (shape === 'flat') return yTop;
    if (shape === 'trapezoid') {
      const flatStart = 0.22;
      if (t < flatStart) return y0 - hPx * (t / flatStart);
      if (t > 1 - flatStart) return y0 - hPx * ((1 - t) / flatStart);
      return yTop;
    }
    return y0 - hPx * Math.sin(Math.PI * t) ** 0.85;
  };

  const topPath = shape === 'arch'
    ? Array.from({ length: 33 }, (_, i) => {
        const t = i / 32;
        const x = x0 + (x1 - x0) * t;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${topYAt(t).toFixed(1)}`;
      }).join(' ')
    : shape === 'triangle'
      ? `M${x0} ${y0} L${(x0 + x1) / 2} ${yTop} L${x1} ${y0}`
      : shape === 'flat'
        ? `M${x0} ${yTop} L${x1} ${yTop}`
        : `M${x0} ${y0} L${x0 + (x1 - x0) * 0.22} ${yTop} L${x1 - (x1 - x0) * 0.22} ${yTop} L${x1} ${y0}`;

  els.push(<path key="top" d={topPath} fill="none" stroke={accent} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />);
  els.push(<line key="bottom" x1={x0} y1={y0} x2={x1} y2={y0} stroke={stroke} strokeWidth="3.4" strokeLinecap="round" />);

  for (let i = 0; i <= divisions; i++) {
    const t = i / divisions;
    const x = x0 + (x1 - x0) * t;
    const ty = shape === 'triangle' ? (i === divisions / 2 ? yTop : y0 - hPx * (1 - Math.abs(t - 0.5) * 2)) : topYAt(t);
    els.push(<line key={`v${i}`} x1={x} y1={y0} x2={x} y2={ty} stroke={stroke} strokeWidth="1.6" opacity="0.85" />);
    if (i < divisions) {
      const xNext = x0 + (x1 - x0) * ((i + 1) / divisions);
      const tyNext = shape === 'triangle' ? y0 - hPx * (1 - Math.abs((i + 1) / divisions - 0.5) * 2) : topYAt((i + 1) / divisions);
      els.push(<line key={`d${i}`} x1={x} y1={y0} x2={xNext} y2={tyNext} stroke={stroke} strokeWidth="1.6" opacity="0.85" />);
    }
  }
  els.push(<line key="gr" x1={50} y1={y0 + 26} x2={850} y2={y0 + 26} stroke="#3A434E" strokeWidth="1.2" strokeDasharray="8 5" />);

  return {
    els,
    dims: (
      <>
        <Dim a={[x0, y0]} b={[x1, y0]} off={[0, 52]} label={`${Math.round(spanM * 1000)} мм — пролёт`} />
        <Dim a={[x1, y0]} b={[x1, yTop]} off={[42, 0]} label={`${Math.round(heightM * 1000)} мм`} textAnchor="start" textDx={-30} textDy={-8} />
      </>
    ),
  };
}

// ---------- params types ----------

type BoxParams = {
  length: number;
  width: number;
  roof: RoofType;
  windowCount: number;
  doorPos: DoorPos;
  insulation: Insulation;
  electric: boolean;
  woodFloor: boolean;
  wallColor: RalColor;
  roofColor: RalColor;
};

type NavesParams = { length: number; width: number; form: 'arch' | 'shed' | 'gable'; roofMat: 'polycarbonate' | 'profnastil'; frameColor: RalColor; roofColor: RalColor };
type ZaborParams = { totalLen: number; height: number; fill: 'profnastil' | 'shtaketnik' | 'setka'; color: RalColor; kalitka: boolean; vorota: 'none' | 'swing' | 'otkat' };
type FermaParams = { span: number; height: number; shape: 'triangle' | 'arch' | 'trapezoid' | 'flat'; section: '60×60×3' | '80×80×4' | '100×100×5'; count: number };
type KarkasParams = { length: number; width: number; profile: '40×40' | '60×40' | '60×60'; finish: 'grunt' | 'kraska'; color: RalColor };

const defaultBox = (electricDefault = false): BoxParams => ({
  length: 4, width: 2, roof: 'shed', windowCount: 1, doorPos: 'center', insulation: 'none',
  electric: electricDefault, woodFloor: true, wallColor: ralPalette[0], roofColor: ralPalette[1],
});

const kgPerM: Record<FermaParams['section'], number> = { '60×60×3': 5.25, '80×80×4': 9.3, '100×100×5': 14.4 };
const shapeFactor: Record<FermaParams['shape'], number> = { triangle: 1, flat: 1, trapezoid: 1.1, arch: 1.25 };
const fillRate: Record<ZaborParams['fill'], number> = { profnastil: 1900, shtaketnik: 2300, setka: 1600 };
const shelfPrices: Record<number, number> = { 2: 1500, 3: 2000, 4: 3000, 5: 4000, 6: 5000 };
const heightFactor: Record<number, number> = { 1.5: 1, 1.8: 1.15, 2: 1.3 };

function roundPrice(n: number) { return Math.round(n / 500) * 500; }
const fmt = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;

type CadConstructorProps = {
  category: CadCategory;
  onCategoryChange: (c: CadCategory) => void;
  onSend: (structure: string, dims: string, spec: string) => void;
};

const CadConstructor = memo(function CadConstructor({ category, onCategoryChange, onSend }: CadConstructorProps) {
  const [hozblok, setHozblok] = useState<BoxParams>(() => ({ ...defaultBox(), windowCount: 0, roofColor: ralPalette[0] }));
  const [hozShelfCount, setHozShelfCount] = useState(0);
  const [hozShelfLength, setHozShelfLength] = useState(2);
  const [bytovka, setBytovka] = useState<BoxParams>(defaultBox(true));
  const [naves, setNaves] = useState<NavesParams>(() => ({ length: 6, width: 4, form: 'shed', roofMat: 'polycarbonate', frameColor: ralPalette[0], roofColor: ralPalette[0] }));
  const [zabor, setZabor] = useState<ZaborParams>(() => ({ totalLen: 30, height: 1.8, fill: 'profnastil', color: ralPalette[0], kalitka: true, vorota: 'swing' }));
  const [ferma, setFerma] = useState<FermaParams>(() => ({ span: 8, height: 1.2, shape: 'trapezoid', section: '80×80×4', count: 2 }));
  const [karkas, setKarkas] = useState<KarkasParams>(() => ({ length: 4, width: 2, profile: '60×40', finish: 'grunt', color: ralPalette[0] }));

  // ---- price ----
  const price = useMemo(() => {
    if (category === 'hozblok') {
      // Fixed prices for standard models; custom dimensions use 10,000 ₽/m².
      const standardPrices: Record<string, number> = {
        '2x2': 45000,
        '3x2': 60000,
        '4x2': 75000,
        '5x2': 90000,
      };
      const key = `${hozblok.length}x${hozblok.width}`;
      const basePrice = standardPrices[key] ?? Math.round(hozblok.length * hozblok.width * 10000);
      return basePrice + hozShelfCount * shelfPrices[hozShelfLength];
    }
    if (category === 'bytovka') {
      let p = baseForLength(bytovka.length, bytovkaAnchors) * (widthFactor[String(bytovka.width)] ?? 1);
      if (bytovka.roof === 'gable') p += 7000;
      p += bytovka.windowCount * 6500;
      if (bytovka.insulation === '50') p += 11000;
      if (bytovka.insulation === '100') p += 18000;
      if (bytovka.electric) p += 5500;
      if (bytovka.woodFloor) p += 4000;
      return roundPrice(p);
    }
    if (category === 'naves') {
      const area = naves.length * naves.width;
      const rate = naves.roofMat === 'polycarbonate' ? 3800 : 4200;
      const formK = naves.form === 'arch' ? 1.25 : naves.form === 'gable' ? 1.12 : 1;
      return roundPrice(area * rate * formK);
    }
    if (category === 'zabor') {
      let p = zabor.totalLen * fillRate[zabor.fill] * (heightFactor[zabor.height] ?? 1);
      if (zabor.kalitka) p += 9000;
      if (zabor.vorota === 'swing') p += 28000;
      if (zabor.vorota === 'otkat') p += 44000;
      return roundPrice(p);
    }
    if (category === 'ferma') {
      const weightPerM = kgPerM[ferma.section] * 1.7;
      const totalWeight = ferma.span * weightPerM * ferma.count;
      return roundPrice(totalWeight * 190 * shapeFactor[ferma.shape]);
    }
    const k = karkas;
    const perimeter = (k.length + k.width) * 2;
    const profK = k.profile === '40×40' ? 1 : k.profile === '60×40' ? 1.25 : 1.5;
    const finish = k.finish === 'kraska' ? 18000 : 6000;
    return roundPrice(perimeter * 900 * profK + finish + k.length * k.width * 2200 * profK);
  }, [category, hozblok, bytovka, naves, zabor, ferma, karkas, hozShelfCount, hozShelfLength]);

  const hozblokStandardKey = `${hozblok.length}x${hozblok.width}`;
  const hozblokIsStandard = ['2x2', '3x2', '4x2', '5x2'].includes(hozblokStandardKey);

  // ---- spec text ----
  const { specText, dimsText } = useMemo(() => {
    if (category === 'hozblok' || category === 'bytovka') {
      const b = category === 'hozblok' ? hozblok : bytovka;
      const hFront = category === 'hozblok' ? 2100 : b.roof === 'shed' ? 2450 : 2200;
      const hBack = category === 'hozblok' ? 1900 : 2200;
      const text = [
        `${categoryTitles[category][0]}${categoryTitles[category].slice(1).toLowerCase()} ${b.length} × ${b.width} м, высота ${b.roof === 'shed' ? `${hFront}/${hBack}` : hFront} мм`,
        `Крыша: ${b.roof === 'shed' ? 'односкатная' : 'двускатная'}`,
        `Дверь: ${b.doorPos === 'left' ? 'слева' : b.doorPos === 'center' ? 'по центру' : 'справа'}`,
        category === 'hozblok' ? 'Окна и утепление: не предусмотрены' : `Окна ПВХ: ${b.windowCount === 0 ? 'без окна' : b.windowCount === 1 ? '1 окно' : '2 окна'}`,
        category === 'hozblok' ? 'Крыша: односкатная, оцинкованная' : `Утепление: ${b.insulation === 'none' ? 'холодный (без утепления)' : `утеплённый, ${b.insulation} мм`}`,
        category === 'hozblok' ? `Полки: ${hozShelfCount ? `${hozShelfCount} шт × ${hozShelfLength} м (+${fmt(hozShelfCount * shelfPrices[hozShelfLength])})` : 'без полок'}` : '',
        category === 'bytovka' ? `Электропакет: ${b.electric ? 'щиток, розетка, свет' : 'нет'}` : '',
        b.woodFloor ? 'Пол: доска 25 мм' : 'Пол: без настила',
        `Стены (профлист): ${b.wallColor.code === 'Zn' ? 'оцинкованный' : `${b.wallColor.code} (${b.wallColor.name})`}`,
        category === 'hozblok' ? 'Кровля: только оцинкованная' : `Кровля и углы: ${b.roofColor.code === 'Zn' ? 'оцинкованный' : `${b.roofColor.code} (${b.roofColor.name})`}`,
        category === 'hozblok' ? `Предварительная стоимость: ${fmt(price)}` : `Предварительная стоимость: ${fmt(price)}`,
      ].filter(Boolean).join('; ');
      return {
        specText: text,
        dimsText: `${b.length} × ${b.width} м (${(b.length*b.width).toFixed(1)} м²) — ${fmt(price)}`,
      };
    }
    if (category === 'naves') {
      const text = [
        `Навес ${naves.length} × ${naves.width} м (площадь ${Math.round(naves.length * naves.width * 10) / 10} м²)`,
        `Форма крыши: ${naves.form === 'arch' ? 'арочная' : naves.form === 'shed' ? 'односкатная' : 'двускатная'}`,
        `Кровля: ${naves.roofMat === 'polycarbonate' ? 'поликарбонат' : 'профнастил'}`,
        `Каркас: ${naves.frameColor.code === 'Zn' ? 'оцинкованный' : naves.frameColor.code}`,
        `Кровля: ${naves.roofColor.code === 'Zn' ? 'оцинкованный' : naves.roofColor.code}`,
        'Стоимость: уточняется после согласования комплектации',
      ].join('; ');
      return { specText: text, dimsText: `${naves.length} × ${naves.width} м — стоимость по запросу (из конструктора)` };
    }
    if (category === 'zabor') {
      const text = [
        `Забор: длина ${zabor.totalLen} м, высота ${zabor.height} м`,
        `Заполнение: ${zabor.fill === 'profnastil' ? 'профнастил' : zabor.fill === 'shtaketnik' ? 'евроштакетник' : '3D-сетка'}`,
        `Цвет: ${zabor.color.code}`,
        `Калитка: ${zabor.kalitka ? 'да' : 'нет'}`,
        `Ворота: ${zabor.vorota === 'none' ? 'нет' : zabor.vorota === 'swing' ? 'распашные' : 'откатные'}`,
        'Стоимость: уточняется после согласования комплектации',
      ].join('; ');
      return { specText: text, dimsText: `${zabor.totalLen} м, высота ${zabor.height} м — стоимость по запросу (из конструктора)` };
    }
    if (category === 'ferma') {
      const weight = Math.round(ferma.span * kgPerM[ferma.section] * 1.7 * ferma.count);
      const text = [
        `Ферма: пролёт ${ferma.span} м, высота ${ferma.height} м`,
        `Форма: ${ferma.shape === 'triangle' ? 'треугольная' : ferma.shape === 'arch' ? 'арочная' : ferma.shape === 'trapezoid' ? 'трапеция' : 'плоская'}`,
        `Сечение: профильная труба ${ferma.section}`,
        `Количество: ${ferma.count} шт`,
        `Ориентировочный вес: ~${weight} кг`,
        'Стоимость: уточняется после согласования комплектации',
      ].join('; ');
      return { specText: text, dimsText: `пролёт ${ferma.span} м × ${ferma.count} шт — стоимость по запросу (из конструктора)` };
    }
    const text = [
      `Металлокаркас ${karkas.length} × ${karkas.width} м (без обшивки)`,
      `Профиль: ${karkas.profile} мм`,
      `Обработка: ${karkas.finish === 'grunt' ? 'грунтовка' : `покраска ${karkas.color.code}`}`,
      'Стоимость: уточняется после согласования комплектации',
    ].join('; ');
    return { specText: text, dimsText: `${karkas.length} × ${karkas.width} м — стоимость по запросу (из конструктора)` };
  }, [category, hozblok, bytovka, naves, zabor, ferma, karkas, price, hozShelfCount, hozShelfLength]);

  // ---- drawings ----
  const boxDrawing = useMemo(() => {
    if (category !== 'hozblok' && category !== 'bytovka' && category !== 'karkas') return null;
    const b = category === 'karkas' ? { ...karkas, roof: 'shed' as RoofType, windowCount: 0, doorPos: 'center' as DoorPos, insulation: 'none' as Insulation, electric: false, woodFloor: false, wallColor: karkas.color, roofColor: karkas.color } : category === 'hozblok' ? hozblok : bytovka;
    const L = b.length * 1000;
    const W = b.width * 1000;
    const gable = b.roof === 'gable';
    const hFront = category === 'hozblok' ? 2100 : category === 'karkas' ? 2200 : gable ? 2200 : 2450;
    const hBack = category === 'hozblok' ? 1900 : 2200;
    const rise = gable ? Math.round(W * 0.35) : 0;
    const layout = facadeLayout(L, b.doorPos, b.windowCount);
    return buildIso({
      L, W, hFront, hBack, rise, gable,
      cladding: category !== 'karkas',
      wallColor: b.wallColor,
      roofColor: b.roofColor,
      layout,
      electric: b.electric,
    });
  }, [category, hozblok, bytovka, karkas]);

  const flatDrawing = useMemo(() => {
    if (category === 'naves') return buildNaves(naves.width, naves.form, naves.roofColor, naves.frameColor);
    if (category === 'zabor') return buildZabor(zabor.totalLen, zabor.height, zabor.fill, zabor.color, zabor.kalitka, zabor.vorota);
    if (category === 'ferma') return buildFerma(ferma.span, ferma.height, ferma.shape, ferma.section);
    return null;
  }, [category, naves, zabor, ferma]);

  const chip = (active: boolean, onClick: () => void, children: React.ReactNode, testId?: string) => (
    <button key={testId ?? String(children)} type="button" className={`cad-chip${active ? ' active' : ''}`} aria-pressed={active} onClick={onClick} data-testid={testId}>{children}</button>
  );

  const boxControls = (b: BoxParams, set: React.Dispatch<React.SetStateAction<BoxParams>>, withElectric: boolean) => (
    <>
      <div className="cad-group">
        <span className="cad-group-label"><Ruler size={13} /> Длина</span>
        <div className="cad-chips" role="group" aria-label="Типовая длина">
          {[2, 3, 4, 5, 6].map(v => chip(b.length === v, () => set(p => ({ ...p, length: v })), `${v} м`, `chip-len-${v}`))}
        </div>
        <div className="cad-stepper">
          <button type="button" aria-label="Меньше" onClick={() => set(p => ({ ...p, length: Math.max(1, Math.round((p.length - 0.5) * 2) / 2) }))}>−</button>
          <output>{b.length.toFixed(1)} м</output>
          <button type="button" aria-label="Больше" onClick={() => set(p => ({ ...p, length: Math.min(12, Math.round((p.length + 0.5) * 2) / 2) }))}>+</button>
        </div>
      </div>
      <div className="cad-group">
        <span className="cad-group-label"><Ruler size={13} /> Ширина</span>
        <div className="cad-chips" role="group" aria-label="Ширина">
          {[2, 2.5, 3].map(v => chip(b.width === v, () => set(p => ({ ...p, width: v })), `${v} м`, `chip-w-${v}`))}
        </div>
        <div className="cad-stepper"><button type="button" aria-label="Уменьшить ширину" onClick={() => set(p => ({ ...p, width: Math.max(1, Math.round((p.width - 0.5) * 2) / 2) }))}>−</button><output>{b.width.toFixed(1)} м</output><button type="button" aria-label="Увеличить ширину" onClick={() => set(p => ({ ...p, width: Math.min(6, Math.round((p.width + 0.5) * 2) / 2) }))}>+</button></div>
      </div>
      {!withElectric && <div className="cad-group">
        <span className="cad-group-label"><Layers size={13} /> Полки</span>
        <div className="cad-chips" role="group" aria-label="Длина одной полки">
          {[2, 3, 4, 5, 6].map(v => chip(hozShelfLength === v, () => setHozShelfLength(v), `${v} м`, `chip-shelf-length-${v}`))}
        </div>
        <div className="cad-stepper">
          <button type="button" aria-label="Меньше полок" onClick={() => setHozShelfCount(c => Math.max(0, c - 1))}>−</button>
          <output>{hozShelfCount} шт</output>
          <button type="button" aria-label="Больше полок" onClick={() => setHozShelfCount(c => Math.min(6, c + 1))}>+</button>
        </div>
      </div>}
      <div className="cad-group">
        <span className="cad-group-label"><PaintBucket size={13} /> Цвет стен (профлист)</span>
        <div className="cad-swatches">
          {ralPalette.map(c => (
            <button key={c.code} type="button" className={`cad-swatch${b.wallColor.code === c.code ? ' active' : ''}`} style={{ background: c.hex }} aria-label={`${c.code} ${c.name}`} aria-pressed={b.wallColor.code === c.code} onClick={() => set(p => ({ ...p, wallColor: c }))}>
              {b.wallColor.code === c.code && <Check size={15} color={isLight(c.hex) ? '#111' : '#fff'} />}
            </button>
          ))}
        </div>
        <span className="cad-swatch-code">{b.wallColor.code === 'Zn' ? 'Цинк · без покраски' : `${b.wallColor.code} · ${b.wallColor.name}`}</span>
      </div>
      {withElectric && <div className="cad-group">
        <span className="cad-group-label"><PaintBucket size={13} /> Цвет кровли и углов</span>
        <div className="cad-swatches">
          {ralPalette.map(c => (
            <button key={c.code} type="button" className={`cad-swatch${b.roofColor.code === c.code ? ' active' : ''}`} style={{ background: c.hex }} aria-label={`${c.code} ${c.name}`} aria-pressed={b.roofColor.code === c.code} onClick={() => set(p => ({ ...p, roofColor: c }))}>
              {b.roofColor.code === c.code && <Check size={15} color={isLight(c.hex) ? '#111' : '#fff'} />}
            </button>
          ))}
        </div>
        <span className="cad-swatch-code">{b.roofColor.code === 'Zn' ? 'Цинк · без покраски' : `${b.roofColor.code} · ${b.roofColor.name}`}</span>
      </div>}
      <div className="cad-group">
        <span className="cad-group-label"><Layers size={13} /> Комплектация</span>
        {withElectric && <div className="cad-seg cad-seg--2">
          {chip(b.roof === 'shed', () => set(p => ({ ...p, roof: 'shed' })), 'Односкатная крыша', 'chip-roof-shed')}
          {chip(b.roof === 'gable', () => set(p => ({ ...p, roof: 'gable' })), 'Двускатная крыша', 'chip-roof-gable')}
        </div>}
        {withElectric && <div className="cad-seg">
          {[0, 1, 2].map(n => chip(b.windowCount === n, () => set(p => ({ ...p, windowCount: n })), n === 0 ? 'Без окна' : `${n} окн${n === 1 ? 'о' : 'а'} ПВХ`, `chip-win-${n}`))}
        </div>}
        <div className="cad-seg">
          {chip(b.doorPos === 'left', () => set(p => ({ ...p, doorPos: 'left' })), 'Дверь слева')}
          {chip(b.doorPos === 'center', () => set(p => ({ ...p, doorPos: 'center' })), 'По центру')}
          {chip(b.doorPos === 'right', () => set(p => ({ ...p, doorPos: 'right' })), 'Дверь справа')}
        </div>
        {withElectric && <div className="cad-seg">
          {chip(b.insulation === 'none', () => set(p => ({ ...p, insulation: 'none' })), 'Холодный')}
          {chip(b.insulation === '50', () => set(p => ({ ...p, insulation: '50' })), 'Утепл. 50 мм')}
          {chip(b.insulation === '100', () => set(p => ({ ...p, insulation: '100' })), 'Утепл. 100 мм')}
        </div>}
        {withElectric && (
          <div className="cad-check-row">
            {chip(b.electric, () => set(p => ({ ...p, electric: !p.electric })), <><Zap size={13} /> Электропакет</>, 'chip-electric')}
            {chip(b.woodFloor, () => set(p => ({ ...p, woodFloor: !p.woodFloor })), <><Sofa size={13} /> Пол из доски 25 мм</>, 'chip-floor')}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="cad-shell">
      <div className="cad-cats" role="tablist" aria-label="Категория изделия">
        {cadCategoryMeta.map(cat => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={category === cat.id}
            className={`cad-cat-pill${category === cat.id ? ' active' : ''}`}
            onClick={() => onCategoryChange(cat.id)}
            data-testid={`cad-cat-${cat.id}`}
          >
            {cat.label}
          </button>
        ))}
      </div>
      <div className="cad-toolbar" aria-hidden="true">
        <span className="cad-dot" />
        <span>МК / СВ-01 · {categoryTitles[category]} · {category === 'naves' || category === 'zabor' || category === 'ferma' ? 'ФАСАД · М 1:50' : 'ИЗОМЕТРИЯ'}</span>
        <span className="cad-toolbar-right">{category === 'naves' ? `${naves.width * 1000}×${naves.length * 1000}` : category === 'zabor' ? `L=${zabor.totalLen * 1000} H=${zabor.height * 1000}` : category === 'ferma' ? `ПРОЛЁТ=${ferma.span * 1000}` : `L=${(category === 'hozblok' ? hozblok.length : karkas.length) * 1000} W=${(category === 'hozblok' ? hozblok.width : karkas.width) * 1000}`} · М 1:50</span>
      </div>
      <div className="cad-body">
        <div className="cad-canvas">
          {boxDrawing ? (
            <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={`Чертёж: ${categoryTitles[category].toLowerCase()}`} className="cad-svg">
              <defs>
                <marker id="cad-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 Z" fill="#38BDF8" />
                </marker>
              </defs>
              <polygon points={boxDrawing.ground} fill="#14181C" stroke="#262C34" strokeWidth="1" />
              {boxDrawing.cladding ? (
                <>
                  <polygon points={boxDrawing.rightWall} fill={shade(boxDrawing.wallColorHex, 1.06)} stroke="#111418" strokeWidth="1" />
                  <polygon points={boxDrawing.leftWall} fill={shade(boxDrawing.wallColorHex, 0.72)} stroke="#111418" strokeWidth="1" />
                  {boxDrawing.roofFar && <polygon points={boxDrawing.roofFar} fill={shade(boxDrawing.roofColorHex, 0.8)} stroke="#111418" strokeWidth="1" />}
                  <polygon points={boxDrawing.roofNear} fill={shade(boxDrawing.roofColorHex, 1.12)} stroke="#111418" strokeWidth="1" />
                </>
              ) : (
                <>
                  <polygon points={boxDrawing.rightWall} fill="rgba(255,255,255,0.02)" stroke={boxDrawing.frameColor} strokeWidth="2.4" />
                  <polygon points={boxDrawing.leftWall} fill="rgba(255,255,255,0.02)" stroke={boxDrawing.frameColor} strokeWidth="2.4" />
                  {boxDrawing.roofFar && <polyline points={boxDrawing.roofFar} fill="none" stroke={boxDrawing.frameColor} strokeWidth="2" />}
                  <polygon points={boxDrawing.roofNear} fill="rgba(255,255,255,0.03)" stroke={boxDrawing.frameColor} strokeWidth="2.4" />
                </>
              )}
              {boxDrawing.ridge && <polyline points={boxDrawing.ridge} fill="none" stroke={boxDrawing.trimColor} strokeWidth="1.4" />}
              <g stroke="rgba(0,0,0,.22)" strokeWidth="0.9">
                {boxDrawing.rightSeams.map(([a, b], i) => <line key={`rs${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
                {boxDrawing.leftSeams.map(([a, b], i) => <line key={`ls${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
              </g>
              <g stroke="#3A434E" strokeWidth="1" strokeDasharray="5 4">
                {boxDrawing.hidden.map(([a, b], i) => <line key={`h${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
              </g>
              <g strokeLinecap="square" stroke={boxDrawing.cladding ? boxDrawing.trimColor : boxDrawing.frameColor} strokeWidth="4">
                {boxDrawing.corners.map(([a, b], i) => <line key={`c${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
              </g>
              {boxDrawing.door && <polygon points={boxDrawing.door} fill="#22272D" stroke="#0F1216" strokeWidth="1" />}
              {boxDrawing.handle && <circle cx={boxDrawing.handle[0]} cy={boxDrawing.handle[1]} r="3" fill="#5A646F" />}
              {boxDrawing.windows.map((w, i) => (
                <g key={i}>
                  <polygon points={w.quad} fill="#A8D3EE" stroke="#63788A" strokeWidth="1.2" />
                  {w.mullions.map((m, j) => <line key={j} x1={m.split(' ')[0].split(',')[0]} y1={m.split(' ')[0].split(',')[1]} x2={m.split(' ')[1].split(',')[0]} y2={m.split(' ')[1].split(',')[1]} stroke="#63788A" strokeWidth="1" />)}
                </g>
              ))}
              {boxDrawing.box && <polygon points={boxDrawing.box} fill="#3A434E" stroke="#59636E" strokeWidth="1" />}
              {boxDrawing.dims.length}
              {boxDrawing.dims.width}
              {boxDrawing.dims.height}
            </svg>
          ) : flatDrawing ? (
            <svg viewBox="0 0 900 460" role="img" aria-label={`Чертёж: ${categoryTitles[category].toLowerCase()}`} className="cad-svg">
              <defs>
                <marker id="cad-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 Z" fill="#38BDF8" />
                </marker>
              </defs>
              {flatDrawing.els}
              {flatDrawing.dims}
            </svg>
          ) : null}
        </div>

        <div className="cad-params">
          {category === 'hozblok' && <>{boxControls(hozblok, setHozblok, false)}<p className="cad-note cad-shelf-total">{hozShelfCount ? `Полки: ${hozShelfCount} шт × ${hozShelfLength} м = ${fmt(hozShelfCount * shelfPrices[hozShelfLength])}` : 'Полки не добавлены'}</p></>}
          {category === 'bytovka' && boxControls(bytovka, setBytovka, true)}
          {category === 'naves' && (
            <>
              <div className="cad-group">
                <span className="cad-group-label"><Ruler size={13} /> Длина</span>
                <div className="cad-chips" role="group" aria-label="Длина навеса">
                  {[4, 6, 8, 10, 12].map(v => chip(naves.length === v, () => setNaves(p => ({ ...p, length: v })), `${v} м`, `chip-naves-len-${v}`))}
                </div>
                <div className="cad-stepper">
                  <button type="button" aria-label="Меньше" onClick={() => setNaves(p => ({ ...p, length: Math.max(4, p.length - 0.5) }))}>−</button>
                  <output>{naves.length.toFixed(1)} м</output>
                  <button type="button" aria-label="Больше" onClick={() => setNaves(p => ({ ...p, length: Math.min(12, p.length + 0.5) }))}>+</button>
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><Ruler size={13} /> Ширина (пролёт)</span>
                <div className="cad-chips" role="group" aria-label="Ширина навеса">
                  {[3, 4, 5, 6].map(v => chip(naves.width === v, () => setNaves(p => ({ ...p, width: v })), `${v} м`, `chip-naves-w-${v}`))}
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><Layers size={13} /> Форма крыши</span>
                <div className="cad-seg cad-seg--3">
                  {chip(naves.form === 'arch', () => setNaves(p => ({ ...p, form: 'arch' })), 'Арочная', 'chip-naves-arch')}
                  {chip(naves.form === 'shed', () => setNaves(p => ({ ...p, form: 'shed' })), 'Односкатная', 'chip-naves-shed')}
                  {chip(naves.form === 'gable', () => setNaves(p => ({ ...p, form: 'gable' })), 'Двускатная', 'chip-naves-gable')}
                </div>
                <div className="cad-seg cad-seg--2">
                  {chip(naves.roofMat === 'polycarbonate', () => setNaves(p => ({ ...p, roofMat: 'polycarbonate' })), 'Поликарбонат', 'chip-naves-poly')}
                  {chip(naves.roofMat === 'profnastil', () => setNaves(p => ({ ...p, roofMat: 'profnastil' })), 'Профнастил', 'chip-naves-profn')}
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><PaintBucket size={13} /> Цвет каркаса</span>
                <div className="cad-swatches">
                  {ralPalette.map(c => (
                    <button key={c.code} type="button" className={`cad-swatch${naves.frameColor.code === c.code ? ' active' : ''}`} style={{ background: c.hex }} aria-label={`${c.code} ${c.name}`} aria-pressed={naves.frameColor.code === c.code} onClick={() => setNaves(p => ({ ...p, frameColor: c }))}>
                      {naves.frameColor.code === c.code && <Check size={15} color={isLight(c.hex) ? '#111' : '#fff'} />}
                    </button>
                  ))}
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><PaintBucket size={13} /> Цвет кровли</span>
                <div className="cad-swatches">
                  {ralPalette.map(c => (
                    <button key={c.code} type="button" className={`cad-swatch${naves.roofColor.code === c.code ? ' active' : ''}`} style={{ background: c.hex }} aria-label={`${c.code} ${c.name}`} aria-pressed={naves.roofColor.code === c.code} onClick={() => setNaves(p => ({ ...p, roofColor: c }))}>
                      {naves.roofColor.code === c.code && <Check size={15} color={isLight(c.hex) ? '#111' : '#fff'} />}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {category === 'zabor' && (
            <>
              <div className="cad-group">
                <span className="cad-group-label"><Ruler size={13} /> Общая длина</span>
                <div className="cad-chips" role="group" aria-label="Длина забора">
                  {[10, 20, 30, 50, 100].map(v => chip(zabor.totalLen === v, () => setZabor(p => ({ ...p, totalLen: v })), `${v} м`, `chip-zabor-len-${v}`))}
                </div>
                <div className="cad-stepper">
                  <button type="button" aria-label="Меньше" onClick={() => setZabor(p => ({ ...p, totalLen: Math.max(10, p.totalLen - 5) }))}>−</button>
                  <output>{zabor.totalLen} м</output>
                  <button type="button" aria-label="Больше" onClick={() => setZabor(p => ({ ...p, totalLen: Math.min(100, p.totalLen + 5) }))}>+</button>
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><Ruler size={13} /> Высота</span>
                <div className="cad-seg cad-seg--3">
                  {[1.5, 1.8, 2].map(v => chip(zabor.height === v, () => setZabor(p => ({ ...p, height: v })), `${v} м`, `chip-zabor-h-${v}`))}
                </div>
                <div className="cad-seg cad-seg--3">
                  {chip(zabor.fill === 'profnastil', () => setZabor(p => ({ ...p, fill: 'profnastil' })), 'Профнастил', 'chip-zabor-profn')}
                  {chip(zabor.fill === 'shtaketnik', () => setZabor(p => ({ ...p, fill: 'shtaketnik' })), 'Евроштакетник', 'chip-zabor-shtak')}
                  {chip(zabor.fill === 'setka', () => setZabor(p => ({ ...p, fill: 'setka' })), '3D-сетка', 'chip-zabor-setka')}
                </div>
                <div className="cad-seg cad-seg--3">
                  {chip(zabor.vorota === 'none', () => setZabor(p => ({ ...p, vorota: 'none' })), 'Без ворот', 'chip-zabor-v0')}
                  {chip(zabor.vorota === 'swing', () => setZabor(p => ({ ...p, vorota: 'swing' })), 'Распашные', 'chip-zabor-v1')}
                  {chip(zabor.vorota === 'otkat', () => setZabor(p => ({ ...p, vorota: 'otkat' })), 'Откатные', 'chip-zabor-v2')}
                </div>
                <div className="cad-check-row">
                  {chip(zabor.kalitka, () => setZabor(p => ({ ...p, kalitka: !p.kalitka })), <><Box size={13} /> Калитка</>, 'chip-zabor-kalitka')}
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><PaintBucket size={13} /> Цвет RAL</span>
                <div className="cad-swatches">
                  {ralPalette.map(c => (
                    <button key={c.code} type="button" className={`cad-swatch${zabor.color.code === c.code ? ' active' : ''}`} style={{ background: c.hex }} aria-label={`${c.code} ${c.name}`} aria-pressed={zabor.color.code === c.code} onClick={() => setZabor(p => ({ ...p, color: c }))}>
                      {zabor.color.code === c.code && <Check size={15} color={isLight(c.hex) ? '#111' : '#fff'} />}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {category === 'ferma' && (
            <>
              <div className="cad-group">
                <span className="cad-group-label"><Ruler size={13} /> Пролёт / длина</span>
                <div className="cad-chips" role="group" aria-label="Пролёт фермы">
                  {[4, 6, 9, 12, 15].map(v => chip(ferma.span === v, () => setFerma(p => ({ ...p, span: v })), `${v} м`, `chip-ferma-span-${v}`))}
                </div>
                <div className="cad-stepper">
                  <button type="button" aria-label="Меньше" onClick={() => setFerma(p => ({ ...p, span: Math.max(4, p.span - 0.5) }))}>−</button>
                  <output>{ferma.span.toFixed(1)} м</output>
                  <button type="button" aria-label="Больше" onClick={() => setFerma(p => ({ ...p, span: Math.min(15, p.span + 0.5) }))}>+</button>
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><Ruler size={13} /> Высота фермы</span>
                <div className="cad-seg">
                  {[0.8, 1, 1.2, 1.5].map(v => chip(ferma.height === v, () => setFerma(p => ({ ...p, height: v })), `${v} м`, `chip-ferma-h-${v}`))}
                </div>
                <span className="cad-group-label" style={{ marginTop: 10 }}><Layers size={13} /> Форма</span>
                <div className="cad-seg cad-seg--2">
                  {chip(ferma.shape === 'triangle', () => setFerma(p => ({ ...p, shape: 'triangle' })), 'Треугольная', 'chip-ferma-tri')}
                  {chip(ferma.shape === 'arch', () => setFerma(p => ({ ...p, shape: 'arch' })), 'Арочная', 'chip-ferma-arch')}
                  {chip(ferma.shape === 'trapezoid', () => setFerma(p => ({ ...p, shape: 'trapezoid' })), 'Трапеция', 'chip-ferma-trap')}
                  {chip(ferma.shape === 'flat', () => setFerma(p => ({ ...p, shape: 'flat' })), 'Плоская', 'chip-ferma-flat')}
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><Layers size={13} /> Сечение профтрубы</span>
                <div className="cad-seg cad-seg--3">
                  {(Object.keys(kgPerM) as FermaParams['section'][]).map(s => chip(ferma.section === s, () => setFerma(p => ({ ...p, section: s })), s, `chip-ferma-sec-${s}`))}
                </div>
                <span className="cad-group-label" style={{ marginTop: 10 }}>Количество</span>
                <div className="cad-stepper">
                  <button type="button" aria-label="Меньше" onClick={() => setFerma(p => ({ ...p, count: Math.max(1, p.count - 1) }))}>−</button>
                  <output>{ferma.count} шт</output>
                  <button type="button" aria-label="Больше" onClick={() => setFerma(p => ({ ...p, count: Math.min(10, p.count + 1) }))}>+</button>
                </div>
              </div>
            </>
          )}
          {category === 'karkas' && (
            <>
              <div className="cad-group">
                <span className="cad-group-label"><Ruler size={13} /> Длина</span>
                <div className="cad-chips" role="group" aria-label="Длина каркаса">
                  {[2, 3, 4, 5, 6].map(v => chip(karkas.length === v, () => setKarkas(p => ({ ...p, length: v })), `${v} м`, `chip-karkas-len-${v}`))}
                </div>
                <div className="cad-stepper">
                  <button type="button" aria-label="Меньше" onClick={() => setKarkas(p => ({ ...p, length: Math.max(1, Math.round((p.length - 0.5) * 2) / 2) }))}>−</button>
                  <output>{karkas.length.toFixed(1)} м</output>
                  <button type="button" aria-label="Больше" onClick={() => setKarkas(p => ({ ...p, length: Math.min(12, Math.round((p.length + 0.5) * 2) / 2) }))}>+</button>
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><Ruler size={13} /> Ширина</span>
                <div className="cad-chips" role="group" aria-label="Ширина каркаса">
                  {[2, 2.5, 3].map(v => chip(karkas.width === v, () => setKarkas(p => ({ ...p, width: v })), `${v} м`, `chip-karkas-w-${v}`))}
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><Layers size={13} /> Сечение профиля</span>
                <div className="cad-seg cad-seg--3">
                  {chip(karkas.profile === '40×40', () => setKarkas(p => ({ ...p, profile: '40×40' })), '40×40', 'chip-karkas-40')}
                  {chip(karkas.profile === '60×40', () => setKarkas(p => ({ ...p, profile: '60×40' })), '60×40', 'chip-karkas-6040')}
                  {chip(karkas.profile === '60×60', () => setKarkas(p => ({ ...p, profile: '60×60' })), '60×60', 'chip-karkas-6060')}
                </div>
                <div className="cad-seg cad-seg--2">
                  {chip(karkas.finish === 'grunt', () => setKarkas(p => ({ ...p, finish: 'grunt' })), 'Грунтовка', 'chip-karkas-grunt')}
                  {chip(karkas.finish === 'kraska', () => setKarkas(p => ({ ...p, finish: 'kraska' })), 'Покраска', 'chip-karkas-kraska')}
                </div>
              </div>
              <div className="cad-group">
                <span className="cad-group-label"><PaintBucket size={13} /> Цвет каркаса</span>
                <div className="cad-swatches">
                  {ralPalette.map(c => (
                    <button key={c.code} type="button" className={`cad-swatch${karkas.color.code === c.code ? ' active' : ''}`} style={{ background: c.hex }} aria-label={`${c.code} ${c.name}`} aria-pressed={karkas.color.code === c.code} onClick={() => setKarkas(p => ({ ...p, color: c }))}>
                      {karkas.color.code === c.code && <Check size={15} color={isLight(c.hex) ? '#111' : '#fff'} />}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="cad-summary">
            <div className="cad-spec" aria-live="polite">
            <span className="cad-group-label"><FileText size={13} /> Спецификация</span>
            {category === 'hozblok' && (
              <>
                <div className="cad-spec-row"><span>Габариты</span><b>{hozblok.length} × {hozblok.width} × 2100 мм</b></div>
                <div className="cad-spec-row"><span>Размер</span><b>{hozblokIsStandard ? 'типовой' : 'нестандартный'}</b></div>
                {hozShelfCount > 0 && <div className="cad-spec-row"><span>Полки</span><b>{hozShelfCount} шт × {hozShelfLength} м</b></div>}
              </>
            )}
            {category === 'bytovka' && (
              <>
                <div className="cad-spec-row"><span>Габариты</span><b>{bytovka.length} × {bytovka.width} × {bytovka.roof === 'shed' ? '2450/2200' : '2200'} мм</b></div>
                <div className="cad-spec-row"><span>Крыша</span><b>{bytovka.roof === 'shed' ? 'односкатная' : 'двускатная'}</b></div>
                <div className="cad-spec-row"><span>Окна / дверь</span><b>{bytovka.windowCount === 0 ? '—' : `${bytovka.windowCount} ПВХ`} / {bytovka.doorPos === 'left' ? 'слева' : bytovka.doorPos === 'center' ? 'центр' : 'справа'}</b></div>
                <div className="cad-spec-row"><span>Утепление</span><b>{bytovka.insulation === 'none' ? 'холодный' : `${bytovka.insulation} мм`}</b></div>
                <div className="cad-spec-row"><span>Электропакет</span><b>{bytovka.electric ? 'щиток, розетка, свет' : 'нет'}</b></div>
                <div className="cad-spec-row"><span>Стены</span><b>{bytovka.wallColor.code}</b></div>
              </>
            )}
            {category === 'naves' && (
              <>
                <div className="cad-spec-row"><span>Габариты</span><b>{naves.length} × {naves.width} м</b></div>
                <div className="cad-spec-row"><span>Форма крыши</span><b>{naves.form === 'arch' ? 'арочная' : naves.form === 'shed' ? 'односкатная' : 'двускатная'}</b></div>
                <div className="cad-spec-row"><span>Кровля</span><b>{naves.roofMat === 'polycarbonate' ? 'поликарбонат' : 'профнастил'}</b></div>
                <div className="cad-spec-row"><span>Каркас</span><b>{naves.frameColor.code}</b></div>
                <div className="cad-spec-row"><span>Кровля RAL</span><b>{naves.roofColor.code}</b></div>
              </>
            )}
            {category === 'zabor' && (
              <>
                <div className="cad-spec-row"><span>Длина / высота</span><b>{zabor.totalLen} м / {zabor.height} м</b></div>
                <div className="cad-spec-row"><span>Заполнение</span><b>{zabor.fill === 'profnastil' ? 'профнастил' : zabor.fill === 'shtaketnik' ? 'евроштакетник' : '3D-сетка'}</b></div>
                <div className="cad-spec-row"><span>Калитка</span><b>{zabor.kalitka ? 'да' : 'нет'}</b></div>
                <div className="cad-spec-row"><span>Ворота</span><b>{zabor.vorota === 'none' ? 'нет' : zabor.vorota === 'swing' ? 'распашные' : 'откатные'}</b></div>
                <div className="cad-spec-row"><span>Цвет</span><b>{zabor.color.code}</b></div>
              </>
            )}
            {category === 'ferma' && (
              <>
                <div className="cad-spec-row"><span>Пролёт / высота</span><b>{ferma.span} м / {ferma.height} м</b></div>
                <div className="cad-spec-row"><span>Форма</span><b>{ferma.shape === 'triangle' ? 'треугольная' : ferma.shape === 'arch' ? 'арочная' : ferma.shape === 'trapezoid' ? 'трапеция' : 'плоская'}</b></div>
                <div className="cad-spec-row"><span>Сечение</span><b>{ferma.section}</b></div>
                <div className="cad-spec-row"><span>Количество</span><b>{ferma.count} шт</b></div>
              </>
            )}
            {category === 'karkas' && (
              <>
                <div className="cad-spec-row"><span>Габариты</span><b>{karkas.length} × {karkas.width} × 2200 мм</b></div>
                <div className="cad-spec-row"><span>Профиль</span><b>{karkas.profile} мм</b></div>
                <div className="cad-spec-row"><span>Обработка</span><b>{karkas.finish === 'grunt' ? 'грунтовка' : 'покраска'}</b></div>
                <div className="cad-spec-row"><span>Цвет</span><b>{karkas.color.code}</b></div>
              </>
            )}
          </div>

          <div className="cad-price-row">
            <span className="cad-price">{category === 'hozblok' || category === 'bytovka' ? fmt(price) : 'По запросу'}<small>{category === 'hozblok' ? (hozblokIsStandard ? 'ТИПОВОЙ РАЗМЕР · ФИКСИРОВАННАЯ ЦЕНА' : 'НЕСТАНДАРТНЫЙ РАЗМЕР · 10 000 ₽/М²') : category === 'bytovka' ? 'ЦЕНА ЗА ВЫБРАННУЮ КОМПЛЕКТАЦИЮ · ОБНОВЛЯЕТСЯ ОНЛАЙН' : 'стоимость уточняется после согласования'}</small></span>
          </div>
          <button type="button" className="cad-send" onClick={() => onSend(categoryTitles[category][0] + categoryTitles[category].slice(1).toLowerCase(), dimsText, specText)}>
            <Sparkles size={16} /> Заказать расчёт <Send size={15} />
          </button>
          <p className="cad-note">Расчёт предварительный: финальная цена фиксируется после замера и согласования комплектации.</p>
          </div>

          <div className="cad-mobile-bar" aria-hidden="false">
            <span className="cad-mobile-price mono">{category === 'hozblok' || category === 'bytovka' ? fmt(price) : 'По запросу'}</span>
            <button type="button" className="cad-send cad-send--compact" onClick={() => onSend(categoryTitles[category][0] + categoryTitles[category].slice(1).toLowerCase(), dimsText, specText)}>
              <Sparkles size={15} /> Заказать расчёт
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

export default CadConstructor;
