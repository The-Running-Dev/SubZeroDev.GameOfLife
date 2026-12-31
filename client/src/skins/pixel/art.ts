/** The design's pixel font and sprites, from the skin archive; the € and dash glyphs are added here. */
const abc: Record<string, string> = {
A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',E:'1f10101e10101f',F:'1f10101e101010',G:'0f10101711110f',H:'1111111f111111',I:'07020202020207',J:'0702020212120c',K:'11121418141211',L:'1010101010101f',M:'111b1515111111',N:'11191513111111',O:'0e11111111110e',P:'1e11111e101010',Q:'0e11111115120d',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',U:'1111111111110e',V:'11111111110a04',W:'1111111515150a',X:'11110a040a1111',Y:'11110a04040404',Z:'1f01020408101f',
0:'0e11111319110e',1:'02060202020207',2:'0e11010204081f',3:'1e01010e01011e',4:'02060a121f0202',5:'1f10101e01011e',6:'0e10101e11110e',7:'1f010204080808',8:'0e11110e11110e',9:'0e11110f01010e','$':'040f140e051e04','/':'01010204081010','-':'0000000f000000','+':'0004041f040400','.':'00000000000303',':':'00030300030300','!':'01010101010001','?':'0e110102040004','&':'0c120a0415120d',"'":'01010100000000','(':'01020202020201',')':'02010101010102',',':'00000000030302','%':'19190204081313','€':'07081e081e0807','—':'0000001f000000'
};

/** A line of pixel lettering as one path, in units of 7 rows. */
export function glyphs(text: string, weight = 0.34): { path: string; width: number } {
  let path = "";
  let x = 0;
  for (const ch of text.toUpperCase().normalize("NFD").replace(/\p{M}/gu, "")) {
    const hex = abc[ch];
    if (!hex) {
      x += 3.8;
      continue;
    }
    const rows = hex.match(/../g)!.map((h) => parseInt(h, 16));
    const w = Math.max(...rows).toString(2).length;
    rows.forEach((v, y) => {
      for (let i = 0; i < w; i++) if (v & (1 << (w - i - 1))) path += `M${(x + i).toFixed(1)} ${y}h${1 + weight}v1.04h-${1 + weight}z`;
    });
    x += w + 1.35 + weight;
  }
  return { path, width: Math.max(x - 1.3, 1) };
}

const pal: Record<string, string> = {k:'#100e27',w:'#fff8e6',g:'#44cf72',G:'#158557',l:'#a5fa96',b:'#477bbb',B:'#203d80',c:'#88e5ff',C:'#46b7d5',r:'#f94b54',R:'#b32144',y:'#ffdb44',o:'#ed8e2c',Y:'#fff5a2',p:'#cb94ff',P:'#925edb',a:'#b5c6e8',s:'#ffbb71',S:'#dc7544',h:'#732f26',H:'#411d2d'};
const sprites: Record<string, string> = {
week:'..kk..kk..kk../.kwwkkwwkkwwk./krrrrrrrrrrrrk/krRRRRRRRRRRRk/kaaaaaaaaaaaak/kwwwwwwwwwwwwk/kwbbwwbbwwbbwk/kwbbwwbbwwbbwk/kwwwwwwwwwwwwk/kwbbwwbbwwrrwk/kwbbwwbbwwrrwk/kwwwwwwwwwwwwk/kaaaaaaaaaaaak/.kkkkkkkkkkkk.',
clock:'....kkkkkk..../..kkcccccckk../.kccCCCCCCcck./.kcCwwwwwwCCk./kcCwwwkwwwwCCk/kcCwwwkwwwwCbk/kcCwwwkwwwwCbk/kcCwwwkkkwwCbk/kcCwwwwwwwwCbk/kcCwwwwwwwwCbk/.kCCwwwwwwCbk./.kbCCCCCCCbbk./..kkbbbbbbkk../....kkkkkk....',
cash:'....kkkkkkkkkkkk/...klggggggggglk/..klgGgggGGggGlk/.klggglwwlgggGlk/klggGlwGGwlggGlk/klggGlwGGwlggGkk/klgggglwwlggGkkk/klGggggggggGkGkk/kllllllllllkGkk./kGGGGGGGGGGkkk../kllllllllllkk.../kkkkkkkkkkkk....',
menu:'wwwwwwwwwwww/wwwwwwwwwwww/............/............/wwwwwwwwwwww/wwwwwwwwwwww/............/............/wwwwwwwwwwww/wwwwwwwwwwww',
sound:'.....w....../....ww...w../...www....w./wwwwww..w..w/wwwwww...w.w/wwwwww...w.w/wwwwww...w.w/wwwwww..w..w/...www....w./....ww...w../.....w......',
mute:'.....w....../....ww....../...www....../wwwwww.r...r/wwwwww..r.r./wwwwww...r../wwwwww..r.r./wwwwww.r...r/...www....../....ww....../.....w......',
health:'.rrr..rrr./rwrrrrrrrr/rwrrrrrrrr/rrrrrrrrrR/.rrrrrrrR./..rrrrrR../...rrrR.../....rR....',
energy:'.....yy../....yyo../...yyo.../..yyyo.../.yyyyyyyy/yyyyyyo../....yyo../...yyo.../...yo..../..yo.....',
happiness:'...yyy.../.yyyyyyy./.yyyyyyy./yykyyykyy/yykyyykyy/yyyyyyyyy/ykyyyyyky/.ykkkkky./.oyyyyyo./...ooo...',
satiety:'.....ggg./....Gg.../.rrrRrrr./rwrrrrrrr/rwrrrrrrr/rrrrrrrrR/rrrrrrrrR/.rrrrrrR./..rr.rr..',
stress:'....pp.../...pPP.../..pPP..p./.pPP..pPp/pPPpppPpP/PPpPPPpP./..P..pP../....pP.../...PP....',
pin:'...yyyy.../.yyyyyyyy./.yyoooooy./yyowwwwoyy/yyowwwwoyy/yyowwwwoyy/.yyooooyy./.oyyyyyyo./..oyyyyo../...oyyo.../....oo....',
rest:'b............./bb............/bb.wwww......./bb.wwww.ccccc./bbwwwwwccccccc/bbbbbbbbbbbbbb/bCCCCCCCCCCCCb/bbbbbbbbbbbbbb/bb..........bb/bb..........bb',
socialize:'.wwwwwwwww.../wwwwwwwwwww../wwkwkwkwwww../wwwwwwwwwww../.wwwwwwwww.cc/..ww.....cccc/..w.ccccccccc/....cccccccc./..........cc./...........c.',
move_housing:'..oooooooooo./.ossssssssso./osssYYYYssso./oooooYYooooo./ossssYYsssso./ossssYYsssso./osssssssssso./ossssooooooo./osssssssssso./oooooooooooo.',
plan:'...kkkkkk.../.kaayyyyaak./.kawywwywak./.kawyyyywak./.kawwwwwwak./.kawbwwwwak./.kawbbbbwak./.kawwwwwwak./.kawbbbbwak./.kawwwwwwak./.kawbbbbwak./.kawwwwwwak./.kaaaaaaaak./..kkkkkkkk..',
undo:'....ww....../...www....../..wwww....../.wwwwwwwww../wwwwwwwwwww./.wwwww...www/..wwww....ww/...www....ww/....ww...www/........www./.......www..',
flag:'kkrrrr..rrrr./kkrrrrrrrrrrr/kkwwrrrwwwwrr/kkwwwwwrrrrww/kkrrrrrwwwwrr/kkrrrrrrrrrrr/kkrrrr..rrrr./kk.........../kk.........../kk.........../kk.........../kk...........',
star:'.....yy...../.....yy...../....yyyy..../....yyyy..../yyyyyyyyyyyy/.yyyyyyyyyy./..yyyyyyyy../...yyyyyy.../..yyyyyyyy../..yyy..yyy../..yy....yy..',
person:'......kk..kk.../....kkhhkkhhk../...khhohhhhhhk./..khohhHhhhHhk./..khhhHsssHhhk./..kHHsssssHhk../..kHssskssskk../..kHsSskssskk../...kSsssssssk../....kSsskkssk../.....kSssssk.../....kbkkSSkk.../...kbcbbwWbbk../...kcbbwWbbbk../..kcbbbwwwbbk../..kbbkbwwwkbk../..ksskbwwwksk../..kSSkBBBBkSk../...kkkBBkBBk.../.....kBbkBbk.../.....kBbkBbk.../....kwwwkwwwk../....kkkkkkkkk..'.replaceAll('W','w')
};
export function sprite(id: string, x: number, y: number, width: number, height = width): string {
  const rows = (sprites[id] ?? sprites["star"]!).split("/");
  const across = Math.max(...rows.map((r) => r.length));
  const paths: Record<string, string> = {};
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (pal[ch]) paths[ch] = (paths[ch] ?? "") + `M${i} ${j}h1v1h-1z`;
  }));
  return `<g shape-rendering="crispEdges" transform="translate(${x} ${y}) scale(${width / across} ${height / rows.length})">${Object.entries(paths)
    .map(([c, d]) => `<path fill="${pal[c]}" d="${d}"/>`)
    .join("")}</g>`;
}
