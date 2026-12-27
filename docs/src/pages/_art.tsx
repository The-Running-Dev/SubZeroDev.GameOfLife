import React, {type ReactNode} from 'react';

/**
 * Original artwork for the homepage. Colours come from the `--a-*` custom
 * properties in index.module.css, so the same drawing turns to night in the dark
 * theme. Light falls from the upper right: shaded faces are on the left.
 */

const c = (name: string): string => `var(--a-${name})`;

/** Faces left. Feet stand on y = 230; roughly 200 wide. */
export function GooseShape(): ReactNode {
  return (
    <g>
      <path d="M116 176 L114 220" stroke={c('beak')} strokeWidth="7" strokeLinecap="round" />
      <path d="M144 176 L147 218" stroke={c('beak-shade')} strokeWidth="7" strokeLinecap="round" />
      <path d="M118 216 L92 226 L98 230 L124 230 Z" fill={c('beak')} />
      <path d="M151 214 L126 224 L132 228 L157 228 Z" fill={c('beak-shade')} />
      <path
        d="M66 156 C54 130 66 100 62 74 C58 58 54 50 55 40 C57 22 74 14 88 19 C103 25 104 43 98 58 C91 76 95 96 112 108 C140 108 172 122 200 98 C201 132 190 166 156 180 C122 194 78 188 66 156 Z"
        fill={c('goose')}
      />
      <path
        d="M66 156 C54 130 66 100 62 74 C61 68 59 63 57 58 C66 76 72 92 70 116 C68 150 92 176 142 184 C108 190 76 182 66 156 Z"
        fill={c('goose-shade')}
      />
      <path
        d="M104 134 C124 118 158 130 188 120 C182 148 158 168 130 164 C110 161 98 148 104 134 Z"
        fill={c('goose-wing')}
      />
      <path
        d="M122 148 C142 152 162 146 176 136 M128 157 C142 160 154 157 164 151"
        fill="none"
        stroke={c('goose-line')}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M58 29 C46 32 32 40 25 47 C36 53 50 53 60 49 Z" fill={c('beak')} />
      <path d="M28 47 C38 46 48 45 57 41" fill="none" stroke={c('beak-shade')} strokeWidth="3" />
      <circle cx="74" cy="35" r="5" fill={c('ink-fixed')} />
      <path d="M66 29.5 L82 30.5" stroke={c('ink-fixed')} strokeWidth="3.4" strokeLinecap="round" />
    </g>
  );
}

/** Faces right. Wheels stand on y = 110; 230 wide. */
export function CarShape({body = 'car', shade = 'car-shade'}: {body?: string; shade?: string}): ReactNode {
  return (
    <g>
      <path d="M56 48 C64 20 76 10 98 10 H138 C156 10 166 22 182 48 Z" fill={c(shade)} />
      <path d="M72 46 C78 27 86 20 100 20 H112 V46 Z" fill={c('glass')} />
      <path d="M120 20 H137 C148 20 156 30 165 46 H120 Z" fill={c('glass')} />
      <circle cx="137" cy="34" r="9" fill={c('skin')} />
      <path d="M128 32 C128 22 146 22 146 31 C140 28 134 28 128 32 Z" fill={c('ink-fixed')} />
      <path d="M126 46 C128 40 148 40 150 46 Z" fill={c('butter')} />
      <path d="M10 62 C10 50 24 46 44 46 H186 C212 48 226 58 226 74 V92 H10 Z" fill={c(body)} />
      <path d="M10 74 H226 V92 H10 Z" fill={c(shade)} />
      <rect x="4" y="82" width="28" height="10" rx="4" fill={c('metal')} />
      <rect x="204" y="82" width="28" height="10" rx="4" fill={c('metal')} />
      <path d="M212 60 C222 60 227 66 227 73 H212 Z" fill={c('window')} />
      <path d="M117 50 V84" stroke={c(shade)} strokeWidth="3" />
      {[58, 178].map((x) => (
        <g key={x}>
          <circle cx={x} cy="92" r="19" fill={c('ink-fixed')} />
          <circle cx={x} cy="92" r="8" fill={c('metal')} />
        </g>
      ))}
    </g>
  );
}

function Windows({
  x, y, cols, rows, w, h, gx, gy, dark = [],
}: {
  x: number; y: number; cols: number; rows: number; w: number; h: number; gx: number; gy: number; dark?: number[];
}): ReactNode {
  return (
    <g>
      {Array.from({length: cols * rows}, (_, i) => (
        <rect
          key={i}
          x={x + (i % cols) * (w + gx)}
          y={y + Math.floor(i / cols) * (h + gy)}
          width={w}
          height={h}
          fill={c(dark.includes(i) ? 'window-off' : 'window')}
        />
      ))}
    </g>
  );
}

function Sign({x, y, w, children, fill = 'sign', ink = 'sign-ink', size = 15}: {
  x: number; y: number; w: number; children: string; fill?: string; ink?: string; size?: number;
}): ReactNode {
  return (
    <g>
      <rect x={x} y={y} width={w} height={size + 13} rx="3" fill={c(fill)} />
      <text x={x + w / 2} y={y + size + 4} textAnchor="middle" fontSize={size} fontWeight="700" fill={c(ink)}>
        {children}
      </text>
    </g>
  );
}

function Tree({x, y, s = 1}: {x: number; y: number; s?: number}): ReactNode {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-5" y="-46" width="10" height="46" fill={c('trunk')} />
      <circle cx="0" cy="-74" r="36" fill={c('leaf')} />
      <path d="M-36 -74 A36 36 0 0 0 14 -41 A44 44 0 0 1 -22 -102 A36 36 0 0 0 -36 -74 Z" fill={c('leaf-shade')} />
    </g>
  );
}

function Cloud({x, y, s = 1}: {x: number; y: number; s?: number}): ReactNode {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 40 C-6 18 22 8 36 18 C46 -8 92 -8 100 18 C124 8 146 22 140 40 Z"
      fill={c('cloud')}
    />
  );
}

/** The whole street, 1600 x 640. The goose and the car stay inside the middle 600. */
export function TownScene({className}: {className?: string}): ReactNode {
  return (
    <svg
      className={className}
      viewBox="0 0 1600 640"
      preserveAspectRatio="xMidYMax slice"
      role="img"
      aria-label="A small town street. A red car has stopped in the fast lane because a goose is standing in it.">
      <circle cx="1290" cy="112" r="58" fill={c('sun')} />
      <Cloud x={960} y={64} />
      <Cloud x={1390} y={150} s={0.8} />
      <Cloud x={250} y={120} s={0.75} />

      <path d="M0 330 C180 210 330 250 470 300 C640 200 820 190 1000 290 C1180 210 1400 200 1600 300 V480 H0 Z" fill={c('hill-far')} />
      <path d="M0 400 C220 310 400 350 620 390 C860 320 1100 330 1290 380 C1420 350 1520 350 1600 370 V480 H0 Z" fill={c('hill-near')} />

      {/* Home */}
      <g transform="translate(40 0)">
        <rect x="0" y="360" width="150" height="110" fill={c('cream')} />
        <rect x="0" y="360" width="34" height="110" fill={c('cream-shade')} />
        <path d="M-14 362 L75 292 L164 362 Z" fill={c('roof')} />
        <path d="M-14 362 L75 292 L58 362 Z" fill={c('roof-shade')} />
        <rect x="112" y="296" width="18" height="42" fill={c('roof-shade')} />
        <rect x="52" y="402" width="36" height="68" fill={c('door')} />
        <circle cx="80" cy="438" r="3" fill={c('butter')} />
        <Windows x={104} y={392} cols={1} rows={1} w={30} h={34} gx={0} gy={0} />
      </g>

      {/* Market */}
      <g transform="translate(222 0)">
        <rect x="0" y="330" width="178" height="140" fill={c('pink')} />
        <rect x="0" y="330" width="30" height="140" fill={c('pink-shade')} />
        <Sign x={44} y={342} w={108}>Market</Sign>
        {Array.from({length: 7}, (_, i) => (
          <path
            key={i}
            d={`M${i * 27 - 6} 382 h27 v24 a13.5 13 0 0 1 -27 0 Z`}
            fill={c(i % 2 ? 'cream' : 'awning')}
          />
        ))}
        <Windows x={18} y={424} cols={2} rows={1} w={46} h={34} gx={10} gy={0} />
        <rect x="130" y="424" width="32" height="46" fill={c('door')} />
      </g>

      {/* Workplace */}
      <g transform="translate(424 0)">
        <rect x="0" y="158" width="158" height="312" fill={c('blue')} />
        <rect x="0" y="158" width="32" height="312" fill={c('blue-shade')} />
        <rect x="52" y="136" width="54" height="22" fill={c('blue-shade')} />
        <Windows x={44} y={206} cols={4} rows={8} w={18} h={18} gx={8} gy={9} dark={[2, 5, 11, 14, 24, 27]} />
        <Sign x={36} y={170} w={114} size={14}>Workplace</Sign>
        <rect x="70" y="426" width="42" height="44" fill={c('door')} />
      </g>

      {/* Bank */}
      <g transform="translate(612 0)">
        <rect x="0" y="352" width="188" height="118" fill={c('stone')} />
        <path d="M-12 352 L94 296 L200 352 Z" fill={c('stone')} />
        <path d="M-12 352 L94 296 L62 352 Z" fill={c('stone-shade')} />
        <Sign x={56} y={354} w={76} fill="stone" ink="ink-fixed">Bank</Sign>
        {[12, 52, 112, 152].map((x) => (
          <g key={x}>
            <rect x={x} y="386" width="22" height="76" fill={c('cream')} />
            <rect x={x} y="386" width="7" height="76" fill={c('cream-shade')} />
          </g>
        ))}
        <rect x="80" y="400" width="26" height="62" fill={c('door')} />
        <rect x="-8" y="460" width="204" height="10" fill={c('stone-shade')} />
      </g>

      {/* Employment Office */}
      <g transform="translate(828 0)">
        <rect x="0" y="286" width="168" height="184" fill={c('butter')} />
        <rect x="0" y="286" width="32" height="184" fill={c('butter-shade')} />
        <rect x="-6" y="278" width="180" height="12" fill={c('butter-shade')} />
        <Sign x={12} y={300} w={146} size={14}>Employment Office</Sign>
        <Windows x={46} y={344} cols={3} rows={2} w={26} h={28} gx={14} gy={14} dark={[1]} />
        <rect x="66" y="426" width="44" height="44" fill={c('door')} />
      </g>

      {/* Department of Forms */}
      <g transform="translate(1024 0)">
        <rect x="0" y="118" width="206" height="352" fill={c('grim')} />
        <rect x="0" y="118" width="42" height="352" fill={c('grim-shade')} />
        <rect x="-10" y="106" width="226" height="14" fill={c('grim-shade')} />
        <Windows
          x={54} y={176} cols={9} rows={11} w={9} h={12} gx={6.5} gy={9}
          dark={[0, 1, 3, 4, 7, 9, 11, 12, 15, 17, 18, 20, 22, 25, 28, 29, 31, 34, 36, 39, 41, 43, 45, 47, 48, 52, 54, 57, 60, 62, 64, 67, 69, 70, 74, 77, 79, 82, 85, 88, 90, 93, 95, 97]}
        />
        <Sign x={14} y={132} w={178} size={15}>Department of Forms</Sign>
        <rect x="88" y="418" width="28" height="52" fill={c('ink-fixed')} />
        <path d="M76 470 H130 V464 H76 Z" fill={c('grim-shade')} />
      </g>

      {/* Community College */}
      <g transform="translate(1262 0)">
        <rect x="0" y="344" width="188" height="126" fill={c('brick')} />
        <rect x="0" y="344" width="30" height="126" fill={c('brick-shade')} />
        <rect x="72" y="286" width="48" height="60" fill={c('brick')} />
        <rect x="72" y="286" width="14" height="60" fill={c('brick-shade')} />
        <path d="M64 288 L96 252 L128 288 Z" fill={c('roof-shade')} />
        <circle cx="100" cy="312" r="13" fill={c('cream')} />
        <path d="M100 303 V312 H107" fill="none" stroke={c('ink-fixed')} strokeWidth="2.5" />
        <Sign x={16} y={354} w={158} size={14}>Community College</Sign>
        <Windows x={42} y={394} cols={2} rows={1} w={22} h={34} gx={8} gy={0} />
        <Windows x={130} y={394} cols={2} rows={1} w={20} h={34} gx={8} gy={0} dark={[1]} />
        <rect x="102" y="412" width="22" height="58" fill={c('door')} />
      </g>

      {/* Recreation Area */}
      <Tree x={1496} y={470} s={1.15} />
      <Tree x={1562} y={472} s={0.86} />
      <Tree x={206} y={472} s={0.6} />
      <Tree x={1244} y={472} s={0.62} />

      {/* Road */}
      <rect x="0" y="468" width="1600" height="26" fill={c('kerb')} />
      <rect x="0" y="488" width="1600" height="8" fill={c('kerb-shade')} />
      <rect x="0" y="496" width="1600" height="144" fill={c('road')} />
      <path d="M-20 552 H1620" stroke={c('lane')} strokeWidth="6" strokeDasharray="58 44" />

      {/* Road sign */}
      <g transform="translate(1000 0)">
        <rect x="58" y="404" width="7" height="90" fill={c('metal')} />
        <rect x="0" y="372" width="124" height="46" rx="6" fill={c('road-sign')} />
        <rect x="4" y="376" width="116" height="38" rx="4" fill="none" stroke="#fff" strokeWidth="2.5" />
        <text x="62" y="402" textAnchor="middle" fontSize="19" fontWeight="800" fill="#fff">Fast lane</text>
      </g>

      <ellipse cx="640" cy="612" rx="124" ry="9" fill={c('road-shade')} />
      <g transform="translate(518 486) scale(1.12)"><CarShape /></g>
      <ellipse cx="892" cy="616" rx="78" ry="9" fill={c('road-shade')} />
      <g transform="translate(778 366) scale(1.09)"><GooseShape /></g>
    </svg>
  );
}

export type GooseStage = 'watching' | 'comfortable' | 'landlord' | 'employer';

export function GoosePanel({stage}: {stage: GooseStage}): ReactNode {
  return (
    <svg viewBox="0 0 240 220" aria-hidden="true" focusable="false">
      <rect width="240" height="220" fill={c('panel')} />
      <rect y="176" width="240" height="44" fill={c('panel-floor')} />
      {stage === 'watching' && (
        <>
          <g transform="translate(58 62) scale(.86)"><GooseShape /></g>
          <path
            d="M0 220 V148 C10 132 30 134 38 146 C50 128 78 130 86 146 C100 130 124 132 132 146 C146 130 172 130 180 146 C194 132 222 132 240 150 V220 Z"
            fill={c('leaf')}
          />
          <path d="M0 220 V176 C40 164 90 186 130 174 C170 164 210 182 240 174 V220 Z" fill={c('leaf-shade')} />
        </>
      )}
      {stage === 'comfortable' && (
        <>
          <g transform="translate(26 10) scale(.86)">
            <GooseShape />
            {/* Scarf */}
            <path d="M61 82 C74 92 90 90 98 82 L102 98 C90 106 72 106 62 98 Z" fill={c('awning')} />
            <path d="M88 98 L104 96 L112 134 L96 137 Z" fill={c('pink-shade')} />
            {/* Monocle */}
            <circle cx="74" cy="35" r="10" fill="none" stroke={c('coin')} strokeWidth="3.5" />
            <path d="M80 43 C88 58 82 72 86 82" fill="none" stroke={c('coin')} strokeWidth="2" />
          </g>
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <ellipse cx="196" cy={204 - i * 9} rx="19" ry="7" fill={c('coin-shade')} />
              <ellipse cx="196" cy={201 - i * 9} rx="19" ry="7" fill={c('coin')} />
            </g>
          ))}
        </>
      )}
      {stage === 'landlord' && (
        <>
          <rect x="138" y="72" width="88" height="106" fill={c('cream')} />
          <rect x="138" y="72" width="18" height="106" fill={c('cream-shade')} />
          <path d="M128 74 L182 32 L236 74 Z" fill={c('roof')} />
          <path d="M128 74 L182 32 L172 74 Z" fill={c('roof-shade')} />
          <rect x="190" y="132" width="22" height="46" fill={c('door')} />
          <Windows x={166} y={90} cols={2} rows={1} w={18} h={22} gx={10} gy={0} />
          <g transform="translate(2 18) scale(.82)"><GooseShape /></g>
          <rect x="196" y="176" width="5" height="34" fill={c('trunk')} />
          <rect x="170" y="156" width="58" height="28" rx="3" fill={c('road-sign')} />
          <text x="199" y="175" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">To let</text>
        </>
      )}
      {stage === 'employer' && (
        <>
          <rect x="24" y="24" width="72" height="62" fill={c('window')} />
          <path d="M24 86 V66 H40 V50 H56 V72 H72 V42 H84 V86 Z" fill={c('blue')} />
          <path d="M60 24 V86 M24 55 H96" stroke={c('cream')} strokeWidth="4" />
          <rect x="110" y="92" width="96" height="100" rx="16" fill={c('door')} />
          <g transform="translate(68 12) scale(.86)">
            <GooseShape />
            <path d="M70 100 L90 98 L86 110 L94 150 L82 162 L72 150 L78 110 Z" fill={c('awning')} />
          </g>
          <rect x="16" y="150" width="208" height="16" rx="3" fill={c('trunk')} />
          <rect x="28" y="166" width="184" height="54" fill={c('trunk-shade')} />
          <rect x="136" y="132" width="70" height="18" rx="2" fill={c('butter')} />
          <text x="171" y="145" textAnchor="middle" fontSize="11" fontWeight="800" fill={c('ink-fixed')}>Goose</text>
          <path d="M34 150 V138 H78 V150 Z" fill={c('cream')} />
          <path d="M34 142 H78 M34 146 H78" stroke={c('cream-shade')} strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
}

export function RaceScene(): ReactNode {
  return (
    <svg
      viewBox="0 0 640 300"
      role="img"
      aria-label="Two cars on the same road. Yours is red and slightly behind. The rival's is blue.">
      <rect width="640" height="300" fill={c('road')} />
      <rect width="640" height="14" fill={c('kerb')} />
      <rect y="286" width="640" height="14" fill={c('kerb')} />
      <path d="M-20 150 H660" stroke={c('lane')} strokeWidth="6" strokeDasharray="44 34" />
      <ellipse cx="436" cy="131" rx="112" ry="7" fill={c('road-shade')} />
      <g transform="translate(320 22)"><CarShape body="blue" shade="blue-shade" /></g>
      <ellipse cx="226" cy="269" rx="112" ry="7" fill={c('road-shade')} />
      <g transform="translate(110 160)"><CarShape /></g>
      <text x="42" y="228" fontSize="22" fontWeight="700" fill="#fff">You</text>
      <text x="236" y="90" fontSize="22" fontWeight="700" fill="#fff">Rival</text>
    </svg>
  );
}

export type PlaceId = 'home' | 'work' | 'market' | 'bank' | 'jobs' | 'forms' | 'college' | 'park';

/** 48 x 48 building icons for the map. */
export function PlaceIcon({id}: {id: PlaceId}): ReactNode {
  const art: Record<PlaceId, ReactNode> = {
    home: (
      <>
        <rect x="9" y="22" width="30" height="22" fill={c('cream')} />
        <rect x="9" y="22" width="7" height="22" fill={c('cream-shade')} />
        <path d="M4 24 L24 6 L44 24 Z" fill={c('roof')} />
        <rect x="21" y="30" width="9" height="14" fill={c('door')} />
      </>
    ),
    work: (
      <>
        <rect x="11" y="4" width="27" height="40" fill={c('blue')} />
        <rect x="11" y="4" width="6" height="40" fill={c('blue-shade')} />
        <Windows x={20} y={9} cols={3} rows={4} w={4} h={4} gx={2} gy={3} />
        <rect x="24" y="37" width="7" height="7" fill={c('door')} />
      </>
    ),
    market: (
      <>
        <rect x="6" y="16" width="36" height="28" fill={c('pink')} />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${4 + i * 8} 14 h8 v8 a4 4 0 0 1 -8 0 Z`} fill={c(i % 2 ? 'cream' : 'awning')} />
        ))}
        <rect x="11" y="31" width="12" height="9" fill={c('window')} />
        <rect x="28" y="30" width="9" height="14" fill={c('door')} />
      </>
    ),
    bank: (
      <>
        <rect x="6" y="20" width="36" height="24" fill={c('stone')} />
        <path d="M3 20 L24 7 L45 20 Z" fill={c('stone-shade')} />
        {[9, 17, 27, 35].map((x) => <rect key={x} x={x} y="23" width="4" height="18" fill={c('cream')} />)}
        <rect x="3" y="41" width="42" height="4" fill={c('stone-shade')} />
      </>
    ),
    jobs: (
      <>
        <rect x="8" y="12" width="32" height="32" fill={c('butter')} />
        <rect x="8" y="12" width="7" height="32" fill={c('butter-shade')} />
        <rect x="6" y="9" width="36" height="4" fill={c('butter-shade')} />
        <Windows x={18} y={18} cols={3} rows={1} w={5} h={7} gx={2.5} gy={0} />
        <rect x="22" y="31" width="9" height="13" fill={c('door')} />
      </>
    ),
    forms: (
      <>
        <rect x="9" y="3" width="31" height="41" fill={c('grim')} />
        <rect x="9" y="3" width="7" height="41" fill={c('grim-shade')} />
        <rect x="7" y="1" width="35" height="3" fill={c('grim-shade')} />
        <Windows x={19} y={9} cols={5} rows={5} w={2} h={3} gx={2} gy={2.5} dark={[1, 4, 6, 8, 13, 15, 22]} />
        <rect x="26" y="38" width="4" height="6" fill={c('ink-fixed')} />
      </>
    ),
    college: (
      <>
        <rect x="5" y="24" width="38" height="20" fill={c('brick')} />
        <rect x="18" y="13" width="12" height="14" fill={c('brick-shade')} />
        <path d="M16 14 L24 4 L32 14 Z" fill={c('roof-shade')} />
        <Windows x={9} y={29} cols={2} rows={1} w={4} h={7} gx={2} gy={0} />
        <Windows x={33} y={29} cols={1} rows={1} w={5} h={7} gx={2} gy={0} />
        <rect x="21" y="33" width="7" height="11" fill={c('door')} />
      </>
    ),
    park: (
      <>
        <rect x="15" y="28" width="4" height="16" fill={c('trunk')} />
        <circle cx="17" cy="19" r="13" fill={c('leaf')} />
        <rect x="33" y="32" width="3" height="12" fill={c('trunk')} />
        <circle cx="34" cy="27" r="9" fill={c('leaf-shade')} />
      </>
    ),
  };
  return <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">{art[id]}</svg>;
}
