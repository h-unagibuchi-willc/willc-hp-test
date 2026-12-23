/* dot.js — コンセプト「一つの点が、社会を動かす」の主役。
   ロゴの球と黄色い点を WebGL2 で立体に描き、区画ごとに形を変える。
   HTML 側： <section data-form="logo" data-theme="light">
   形（data-form）：logo / scatter / seat（空席の一つに収まる。縦長画面では one＝一つの点だけ）/ ring / loop（続く＝∞。黄色い点が走り続ける）/ work（働く。黄色い点の人がパソコンに向かう）/ guide / spiral / fill
   下層ページ用：chain（3事業）/ pyramid（バリュー）/ bridge（顧客と自社）/ bubble（発信）/ climb（成長）/ question（質問）/ talk（対話）/ alone（404）
   最初の区画が .page-head のときは、見出しと一緒に上へ流れる
   色（data-theme）：light / dark / yellow（body[data-theme] に反映し、CSS が背景と文字色を変える）
   WebGL が使えない・動きを減らす設定のときは、静止したロゴ（.dot-fallback）を見せる */
(() => {
  const sections = [...document.querySelectorAll('[data-form]')];
  const canvas = document.querySelector('.dot-canvas');
  if (!canvas || !sections.length) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * t * (t * (6 * t - 15) + 10); // 動き出しと止まり際の加速度まで 0 にする

  /* ---------- 背景の色（WebGL が無くても動かす） ---------- */
  const setTheme = () => {
    let cur = sections[0];
    for (const s of sections) if (s.getBoundingClientRect().top < innerHeight * 0.5) cur = s;
    const th = cur.dataset.theme || 'light';
    if (document.body.dataset.theme !== th) document.body.dataset.theme = th;
  };

  const gl = reduce ? null : canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  const fallback = () => {
    document.documentElement.classList.add('no-dot');
    addEventListener('scroll', setTheme, { passive: true });
    setTheme();
  };
  if (!gl) return fallback();

  /* ---------- 描画 ---------- */
  const N = 10;
  const VS = `#version 300 es
  in vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;
  const FS = `#version 300 es
  precision highp float;
  uniform vec2 uRes; uniform vec4 uB[${N}]; uniform float uL[${N - 1}];
  uniform vec4 uY; uniform vec4 uT; uniform float uFlat, uDark, uK; uniform vec4 uO, uOr; uniform vec3 uOc; uniform float uG[${N}];
  out vec4 o;
  float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*h*k*.16667; }
  float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.); return length(pa-ba*h)-r; }
  // ∞ の管。左右の弧と、真ん中で上下にすれ違う2本。uOc=中心、uO=[大きさ,太さ]、uOr=傾き
  const float LA=.82,LR=.50,LS=.60976,LC=.79259,LL=.64992;
  float loop8(vec3 w){
    w-=uOc; float Z=-w.y*uOr.w+w.z*uOr.z; vec3 p=vec3(w.x*uOr.x-Z*uOr.y,w.y*uOr.z+w.z*uOr.w,w.x*uOr.y+Z*uOr.x)/uO.x;
    p.xy=vec2(p.x*.98720+p.y*.15943,-p.x*.15943+p.y*.98720);
    vec2 v=vec2(abs(p.x)-LA,abs(p.y)),e=vec2(-LS,LC);
    float d=length(vec2(e.x*v.y-e.y*v.x<=0.?length(v)-LR:length(v-e*LR),p.z));
    for(float s=-1.;s<2.;s+=2.){ vec2 u=vec2(LC,LS*s); float h=clamp(dot(p.xy,u),-LL,LL),b=1.-h*h/(LL*LL); d=min(d,length(vec3(p.xy-u*h,p.z-s*.19*b*b))); }
    return (d-uO.y)*uO.x;
  }
  // 指数の足し合わせでつなぐ。曲がり具合まで途切れないので、映り込みがつなぎ目で折れない
  float black(vec3 p){
    float d=1e4,s=0.,k=uK*.36,x;
    for(int i=0;i<${N};i++) if(uB[i].w>.002){ x=length(p-uB[i].xyz)-uB[i].w; if(x<d){ s=s*exp((x-d)/k)+1.; d=x; } else s+=exp((d-x)/k); }
    for(int i=0;i<${N - 1};i++) if(uL[i]>.002){ x=cap(p,uB[i].xyz,uB[i+1].xyz,uL[i]); if(x<d){ s=s*exp((x-d)/k)+1.; d=x; } else s+=exp((d-x)/k); }
    if(uO.y>.004){ x=loop8(p); if(x<d){ s=s*exp((x-d)/k)+1.; d=x; } else s+=exp((d-x)/k); }
    return d-k*log(max(s,1.));
  }
  float yellow(vec3 p){
    float d=length(p-uY.xyz)-uY.w;
    if(uT.w>.01){ // 吹き出しの尾
      vec3 ba=uT.xyz-uY.xyz; float h=clamp(dot(p-uY.xyz,ba)/dot(ba,ba),0.,1.);
      d=smin(d,length(p-uY.xyz-ba*h)-mix(uY.w*.82,.012,h),.06);
    }
    return d;
  }
  float map(vec3 p){ return min(black(p),yellow(p)); }
  // 画面に平行な向きで見るので、平面上の距離だけで「絶対に当たらない画素」を先に捨てられる
  float bound(vec2 p){
    float d=length(p-uY.xy)-uY.w*(1.+.6*uT.w);
    for(int i=0;i<${N};i++) if(uB[i].w>.002) d=min(d,length(p-uB[i].xy)-uB[i].w);
    for(int i=0;i<${N - 1};i++) if(uL[i]>.002) d=min(d,cap(vec3(p,0.),vec3(uB[i].xy,0.),vec3(uB[i+1].xy,0.),uL[i]));
    if(uO.y>.004){ vec2 e=abs(p-uOc.xy)-vec2(1.36+uO.y,.78+uO.y)*uO.x; d=min(d,max(e.x,e.y)); }
    return d-uK*.9;
  }
  float grain(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
  void main(){
    vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.y; float px=2./uRes.y;
    if(bound(p)>px*2.){ o=vec4(0.); return; }
    float t=0.,md=1e5,mt=0.; bool hit=false;
    for(int i=0;i<80;i++){
      float d=map(vec3(p,2.6-t));
      if(d<md){ md=d; mt=t; }
      if(d<px*.12){ hit=true; break; }
      t+=d*.92; if(t>7.) break;
    }
    float a=hit?1.:clamp(1.-md/(px*1.4),0.,1.);
    if(a<=0.){ o=vec4(0.); return; }
    vec3 q=vec3(p,2.6-mt); vec2 e=vec2(1.,-1.)*max(px*.8,.0022);
    vec3 n=normalize(e.xyy*map(q+e.xyy)+e.yyx*map(q+e.yyx)+e.yxy*map(q+e.yxy)+e.xxx*map(q+e.xxx));
    float f=pow(1.-clamp(n.z,0.,1.),4.);
    vec3 Y=vec3(1.,.8824,0.),c,cy,cb;
    vec3 L=normalize(vec3(-.45,.8,.55));
    float isB=smoothstep(-px,px,yellow(q)-black(q)); // 触れ合う境目もなじませる
    if(isB<1.){
      float w=.5+.5*dot(n,L);
      cy=Y*(.80+.24*w); cy=mix(cy,vec3(1.,.72,0.),.35*(1.-w)*(1.-w));
      cy=mix(cy,Y,uFlat); c=cy;
    }
    if(isB>0.){
      // つや消しの黒。映り込みは入れず、上からのやわらかい明暗だけで丸みを出す
      float w=.5+.5*dot(n,L);
      cb=vec3(mix(.030,.085,uDark))+vec3(mix(.115,.15,uDark))*w*w+f*mix(.03,.20,uDark);
      vec3 ty=uY.xyz-q; float ly=length(ty); // 黄色い点の光を拾う
      float g=pow(max(dot(n,ty/ly),0.),2.)*smoothstep(1.3,.0,ly-uY.w)*smoothstep(.0,.06,uY.w);
      cb+=Y*g*.30;
      float gl=0.; for(int i=0;i<${N};i++) if(uG[i]>.002&&uB[i].w>.002) gl=max(gl,uG[i]*(1.-smoothstep(0.,uB[i].w*.22,length(q-uB[i].xyz)-uB[i].w))); // いま積んだ段を黄色く灯す
      if(gl>0.){ vec3 yb=Y*(.80+.24*w); yb=mix(yb,vec3(1.,.72,0.),.35*(1.-w)*(1.-w)); cb=mix(cb,yb,gl); } c=isB<1.?mix(cy,cb,isB):cb;
    }
    c+=(grain(gl_FragCoord.xy)-.5)/255.; // 色の段差（縞）を消す
    o=vec4(clamp(c,0.,1.)*a,a);
  }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('dot.js', gl.getShaderInfoLog(s)); return null; } return s; };
  const v = sh(gl.VERTEX_SHADER, VS), fr = sh(gl.FRAGMENT_SHADER, FS);
  if (!v || !fr) return fallback();
  const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, fr); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return fallback();
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ['uRes', 'uB', 'uL', 'uY', 'uT', 'uFlat', 'uDark', 'uK', 'uO', 'uOr', 'uOc', 'uG'].forEach(k => U[k] = gl.getUniformLocation(pr, k));

  /* ---------- 形。b=黒い球[x,y,z,半径]、l=つなぎの太さ、y=黄色い点、tail=吹き出しの尾 ---------- */
  const pad = (b, at) => { const r = b.map(x => x.slice()); while (r.length < N) r.push([...(at || b[b.length - 1]).slice(0, 3), 0]); return r; };
  const links = (n, w) => Array.from({ length: N - 1 }, (_, i) => i < n ? w : 0);
  const rnd = i => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
  // ∞ の上の位置（u=0〜1 で一周）。シェーダーの loop8 と同じ寸法
  const loopAt = u => {
    const a = .82, R = .5, S = R / a, C = Math.sqrt(1 - S * S), L = a * C, th = Math.PI / 2 + Math.asin(S), arc = 2 * th * R, len = 4 * L + 2 * arc;
    let d = (u - Math.floor(u)) * len, x, y, z = 0; const line = (h, s) => { const b = 1 - h * h / (L * L); x = C * h; y = S * h * s; z = s * .19 * b * b; };
    if (d < 2 * L) line(d - L, 1);
    else if ((d -= 2 * L) < arc) { const g = th - d / R; x = a + Math.cos(g) * R; y = Math.sin(g) * R; }
    else if ((d -= arc) < 2 * L) line(L - d, -1);
    else { d -= 2 * L; const g = Math.PI - th + d / R; x = -a + Math.cos(g) * R; y = Math.sin(g) * R; }
    return [x * .9872 - y * .15943, x * .15943 + y * .9872, z];
  };
  const SHAPES = {
    logo: { b: pad([[-1.03, .32, 0, .262], [-.54, -.32, 0, .262], [-.04, .30, 0, .262], [.48, -.32, 0, .262]]), l: links(3, .085), y: [1.06, .37, 0, .29], tail: 1 },
    scatter: { b: [[.62, .52, -.2, .20], [1.02, -.16, 0, .30], [.30, .80, -.4, .09], [1.18, .72, -.3, .12], [.52, -.52, -.1, .13], [.80, -.82, -.3, .19], [-.10, -.74, -.4, .07], [-.60, .84, -.4, .06], [1.30, .30, -.5, .08]], l: links(0), y: [.72, .06, .3, .13], tail: 0 },
    ring: (() => { const p = i => { const a = Math.PI * (.25 - i / 4); return [Math.cos(a) * .74, Math.sin(a) * .74]; };
      return { b: pad([1, 2, 3, 4, 5, 6, 7].map(i => [...p(i), 0, .215])), l: links(6, .075), y: [...p(0), .0, .25], tail: 0 }; })(),
    loop: { b: Array.from({ length: N }, () => [0, 0, 0, .03]), l: links(0), y: [0, 0, 0, .235], tail: 0, tube: .135 },
    // 働く：黄色い点が頭。腰–肩–ひじ–手、パソコンの台–画面、机
    work: { b: [[-.80, -.52, 0, .28], [-.68, .02, 0, .25], [-.32, -.30, .1, .09], [.12, -.10, .1, .105], [.12, -.32, 0, .05], [.64, -.32, 0, .05], [.86, .32, 0, .05], [-.12, -.53, 0, .08], [1.06, -.53, 0, .08], [1.06, -.92, 0, .08]],
      l: [.255, .09, .085, 0, .05, .05, 0, .08, .08], y: [-.55, .60, 0, .29], tail: 0, k: .22 }, // k＝溶け合う度合い
    spiral: { b: Array.from({ length: 9 }, (_, i) => { const a = .7 + i * .82, R = .30 + i * .085; return [Math.cos(a) * R, Math.sin(a) * R, -.1 * i, .075 + i * .019]; }), l: links(8, .035), y: [0, 0, .1, .15], tail: 0 },
    chain: { b: pad([[0, .68, 0, .30], [-.86, -.60, 0, .30], [.86, -.60, 0, .30], [0, .68, 0, .30]]), l: links(3, .07), y: [0, -.16, .1, .24], tail: 0 },
    pyramid: { b: pad([[-.56, -.5, 0, .24], [0, -.5, 0, .24], [.56, -.5, 0, .24], [-.28, 0, 0, .24], [.28, 0, 0, .24]]), l: links(0), y: [0, .5, 0, .24], tail: 0 }, // 3段。段の間隔は .5
    bridge: { b: pad([[-.92, -.10, 0, .44], [.92, .10, 0, .44]]), l: links(1, .055), y: [0, 0, .16, .21], tail: 0 },
    bubble: { b: pad([[.1, 0, -.6, 0]]), l: links(0), y: [.1, .05, 0, .74], tail: 1 },
    climb: { b: pad([0, 1, 2, 3].flatMap(i => [[-1.2 + i * .6, -.78 + i * .42, 0, .05], [-.72 + i * .6, -.78 + i * .42, 0, .05]])), l: Array.from({ length: N - 1 }, (_, i) => i % 2 ? 0 : .15), y: [.84, .91, .05, .25], tail: 0 },
    question: { b: pad([[-.44, .38, 0, .13], [-.30, .72, 0, .135], [.04, .86, 0, .14], [.37, .69, 0, .14], [.42, .33, 0, .14], [.16, .06, 0, .135], [.02, -.24, 0, .13]]), l: links(6, .1), y: [.02, -.72, 0, .18], tail: 0 },
    talk: { b: pad([[-.42, .22, -.05, .56], [-.80, -.34, 0, .06]]), l: links(1, .07), y: [.66, -.34, .25, .36], tail: 1 },
    alone: { b: [[-1.1, 0, 0, .2], [-.55, 0, 0, .2], [0, 0, 0, .2], [1.1, 0, 0, .2], [-1.1, -.55, 0, .2], [-.55, -.55, 0, .2], [0, -.55, 0, .2], [.55, -.55, 0, .2], [1.1, -.55, 0, .2]], l: links(0), y: [.55, .62, .2, .2], tail: 0 },
    one: { b: pad([[0, 0, 0, 0]]), l: links(0), y: [0, 0, 0, .24], tail: 0 },
    guide: { b: pad([[0, 0, 0, 0]]), l: links(0), y: [0, 0, 0, .05], tail: 0 },
    fill: { b: pad([[0, 0, -4, 0]]), l: links(0), y: [0, 0, 0, 1], tail: 0 }
  };
  Object.values(SHAPES).forEach(s => { s.b = pad(s.b); while (s.l.length < N - 1) s.l.push(0); });
  // 置き場所 [横(-1左〜1右), 縦(-1下〜1上), 大きさ]。大きさは PC＝高さ基準、スマホ＝幅基準
  const PLACE = {
    pc: { logo: [.35, .27, .55], scatter: [.1, 0, 1], one: [.56, 0, 1], ring: [.46, 0, .72], loop: [.44, 0, .57], work: [.46, -.02, .66], spiral: [.66, .12, .52],
      chain: [0.46, 0.07, 0.55], bridge: [.52, .50, .48], bubble: [.62, .28, .56], climb: [.62, .32, .40], question: [.60, .24, .60], talk: [.50, .28, .56], alone: [.55, .48, .44] },
    sp: { logo: [0, .40, .70], scatter: [-.12, .62, .64], one: [0, .36, 1], ring: [0, .44, .72], loop: [0, .46, .59], work: [-.04, .49, .62], spiral: [0, .50, .72],
      chain: [0, .40, .66], bridge: [0, .40, .64], bubble: [.1, .40, .62], climb: [0, .40, .62], question: [.1, .40, .72], talk: [0, .40, .72], alone: [0, .44, .66] }
  };
  let W, H, A, sp;
  const sub = sections[0].classList.contains('page-head'); // 下層ページ
  const HEAD = { logo: [.52, .44, .42], ring: [.54, .28, .56], loop: [.44, .30, .50], work: [.58, .30, .48], spiral: [.56, .24, .60], scatter: [.12, .18, .9] };
  const HALF = { logo: .62, ring: 1, loop: .78, work: .93, spiral: 1.12, scatter: 1, chain: .95, bridge: .56, bubble: .9, climb: 1, question: 1, talk: .85, alone: .85 }; // 形の縦の半分
  let headTop = 0; // 見出しの文字が始まる高さ（スマホで、立体を上の空きに収めるために測る）
  /* 主体性ピラミッド：文章の行と、球の段の高さを合わせる。スクロールで土台から積み上がり、積んだ段と文章が同時に灯る */
  let lit = 0; const G = new Float32Array(N), tall = matchMedia('(min-height: 560px)');
  const pyramid = (s, out, sec) => {
    const li = [...sec.querySelectorAll('.pyr__list li')], pinEl = sec.firstElementChild, sr = sec.getBoundingClientRect(); // li は頂点から順
    const u = clamp(-sr.top / Math.max(sr.height - H, 1), 0, 1), step = !tall.matches ? 3 : u < .28 ? 1 : u < .60 ? 2 : 3;
    lit = sr.top < H * .3 && sr.bottom > H * .6 ? step : 0; // 前後の区画の形まで灯さない
    if (sec.dataset.step !== String(step)) { sec.dataset.step = step; li.forEach((e, i) => { e.classList.toggle('on', 3 - i <= step); e.classList.toggle('now', 3 - i === step); }); }
    const Y = y => 1 - y / H * 2;
    let cx, cy, sc;
    if (sp) { const r = sec.querySelector('.pyr__art').getBoundingClientRect(); cx = 0; cy = Y(r.top + r.height / 2); sc = Math.min(r.height / H * 2 / 1.52, A * 1.7 / 1.6); }
    else {
      const m = li.map(e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
      cx = .5 * A; cy = Y(m[1]); sc = (m[2] - m[0]) / H * 2;
      li.forEach((e, i) => { const x = (cx - (.24 + i * .28) * sc) / A * W / 2 + W / 2, w = Math.round(x - 14 - e.getBoundingClientRect().right); if (e._w !== w) { e._w = w; e.style.setProperty('--line', w + 'px'); } });
    }
    out.b = s.b.map((q, i) => { const on = (i < 3 ? 1 : 2) <= step; return [cx + q[0] * sc, cy + (q[1] + (on ? 0 : .5)) * sc, 0, on ? q[3] * sc : 0]; });
    out.l = s.l; out.y = [cx, cy + (step === 3 ? .5 : .62) * sc, 0, (step === 3 ? .24 : .06) * sc]; out.t = [...out.y.slice(0, 3), 0];
    out.c = [cx, cy, 0]; out.rot = .35; out.k = .16; out.cut = 1; out.pin = tall.matches && Math.abs(pinEl.getBoundingClientRect().top) < 1 ? 0 : 1;
    return out;
  };
  // 文章が載っている箱の上端（画面に止まる区画は、止まる箱のほう）
  const anchor = sec => (sec.querySelector('.svc__pin, .gap__pin') || sec).getBoundingClientRect().top;
  const travels = name => !['guide', 'fill', 'pyramid', 'scatter'].includes(name);
  const sized = (s, g) => ({ ...s, b: s.b.map(q => [q[0], q[1], q[2], q[3] * g]), l: s.l.map(w => w * g), y: [...s.y.slice(0, 3), s.y[3] * g], t: [...s.t.slice(0, 3), s.t[3] * g], o: s.o && [...s.o.slice(0, 3), s.o[3] * g] });
  const world = (name, first, sec) => {
    first = first && sub;
    const s = SHAPES[name], out = { b: [], l: [], y: null, t: null, flat: 0, rot: 0, pin: 0, k: SHAPES[name] && SHAPES[name].k || 1 };
    if (name === 'guide') { // 読み進んだ位置を示す小さな点
      const max = document.documentElement.scrollHeight - innerHeight, pg = max > 0 ? scrollY / max : 0;
      const c = [A - (sp ? .05 : .075), .72 - pg * 1.44, 0];
      out.b = s.b.map(() => [...c, 0]); out.l = s.l; out.y = [...c, sp ? .014 : .02]; out.t = [...c, 0]; return out;
    }
    if (name === 'seat') { // 黄色い点が、最初の空席に収まる
      const e = document.querySelector('.seats i'), b = e.getBoundingClientRect();
      const c = [((b.left + b.width / 2) / W * 2 - 1) * A, 1 - (b.top + b.height / 2) / H * 2, 0];
      out.b = SHAPES.guide.b.map((_, i) => [c[0] + 2.2 * A + i * .1, c[1], -.5, 0]); out.l = SHAPES.guide.l; out.y = [...c, b.width / H]; out.t = [...c, 0];
      const top = e.closest('.say__pin').getBoundingClientRect().top; out.pin = Math.abs(top) < 1 ? 0 : 1; // 画面に止まっている間は動かさない
      return out;
    }
    if (name === 'fill') {
      const R = Math.hypot(A, 1) * 1.7;
      out.b = s.b.map(() => [0, -.2, -R, 0]); out.l = s.l; out.y = [0, 0, -R - .2, R]; out.t = [0, 0, -R, 0]; out.flat = 1; return out;
    }
    if (name === 'pyramid') return pyramid(s, out, sec);
    let [px, py, sc0] = PLACE[sp ? 'sp' : 'pc'][name];
    if (first && !sp && HEAD[name]) [px, py, sc0] = HEAD[name];
    if (name === 'logo' || first) py += scrollY / H * 2; // 見出しと一緒に上へ流す（黒い球が黒い文字に重ならないように）
    let sc = sp ? sc0 * Math.min(A, .6) : Math.min(sc0, A * sc0 / 1.35), hold = 0;
    if (first && sp && headTop) { // ヘッダーと文字のあいだに、はみ出さない大きさで置く
      const top = 68, room = (headTop - top) / H * 2;
      sc = Math.min(sc, room / 2 * .94 / HALF[name]); py += 1 - (top + headTop) / H - PLACE.sp[name][1];
    }
    const box = sp && sec && !first && sec.querySelector('.svc__pin'), tag = box && box.querySelector('.tag');
    if (tag) { // ヘッダーと文章のあいだに収める
      const y1 = tag.getBoundingClientRect().top - box.getBoundingClientRect().top - 18, y0 = 62;
      sc = Math.min(sc, (y1 - y0) / H / HALF[name]); py = Math.max(py, 1 - (y0 + y1) / H);
    }
    if (sp && sec && !first) { hold = -anchor(sec); if (name === 'scatter') hold = Math.max(0, hold); py += hold / H * 2; } // 縦長画面では、いつも文章と一緒に流す（文字の上に重ならないように）
    if (name === 'loop') s.y = [...loopAt((performance.now() - t0) / 18000), .235]; // 18秒で一周。読む邪魔をしない速さ
    let sb = s.b;
    if (name === 'work') { // 打つ、少し考える、また打つ
      const w = (performance.now() - t0) / 1000, on = clamp(Math.sin(w * .9) * 3 + 1.6, 0, 1), k = Math.sin(w * 7) * .025 * on;
      sb = s.b.map(q => q.slice()); sb[3][1] += k; sb[2][1] += k * .3;
      s.y = [-.55 + .03 * on, .65 - .03 * on + Math.sin(w * 1.8) * .012, 0, .29];
    }
    const cx = px * A, tr = p => [cx + p[0] * sc, py + p[1] * sc, p[2] * sc];
    out.b = sb.map(q => [...tr(q), q[3] * sc]); out.l = s.l.map(w => w * sc);
    out.y = [...tr(s.y), s.y[3] * sc]; out.t = [...tr([s.y[0] - .27 * s.y[3] / .29, s.y[1] - .345 * s.y[3] / .29, s.y[2]]), s.tail];
    if (s.tube) out.o = [cx, py, sc, s.tube];
    out.c = [cx, py, 0]; out.rot = 1; if (name === 'logo' || first || Math.abs(hold) >= 1) out.pin = 1;
    return out;
  };
  const lerpA = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
  const ring8 = (o, g) => { g = smooth(clamp(g, 0, 1)); return [o[0], o[1], o[2] * g, g > 0 ? o[3] : 0]; }; // ∞ は太さを保ったまま、真ん中から広がる（途中で細い線にしない）
  const mixAll = (a, b, t, u) => ({
    b: a.b.map((q, i) => lerpA(q, b.b[i], smooth(clamp(u * 1.3 - i * .033, 0, 1)))), l: lerpA(a.l, b.l, b.cut ? 1 - Math.pow(1 - clamp(u * 2.2, 0, 1), 3) : t * t), cut: b.cut,
    y: lerpA(a.y, b.y, t), t: lerpA(a.t, b.t, t), flat: mix(a.flat, b.flat, clamp(t * 2.4 - 1, 0, 1)), c: a.c && b.c ? lerpA(a.c, b.c, t) : (a.c || b.c),
    o: a.o && b.o ? lerpA(a.o, b.o, t) : a.o ? ring8(a.o, 1 - t / .6) : b.o ? ring8(b.o, (t - .4) / .6) : null,
    k: mix(a.k, b.k, t), rot: mix(a.rot, b.rot, t), pin: mix(a.pin, b.pin, t) });
  const blend = (a, b, u) => u <= 0 ? a : u >= 1 ? b : mixAll(a, b, smooth(u), u);

  /* ---------- 大きさ。重い端末では自動で解像度を下げる ---------- */
  let q = 1;
  const resize = () => {
    W = innerWidth; H = canvas.clientHeight || innerHeight; A = W / H; sp = W < 768 || A < 1;
    const cr = sub && sections[0].querySelector('.breadcrumb'); if (cr) headTop = cr.getBoundingClientRect().top + scrollY;
    // 細かく描いてから縮めて、輪郭のギザつきを消す。画素の総数には上限を置く
    const d = Math.min(Math.max(devicePixelRatio || 1, 1.6), 2, Math.sqrt(4.2e6 / (W * H))) * q;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(U.uRes, canvas.width, canvas.height);
  };
  addEventListener('resize', resize); resize(); if (document.fonts) document.fonts.ready.then(resize);

  /* ---------- 指の動き ---------- */
  const m = { x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0 };
  if (matchMedia('(pointer: fine)').matches) {
    addEventListener('mousemove', e => { m.tx = e.clientX / W * 2 - 1; m.ty = 1 - e.clientY / H * 2; m.ton = 1; });
    document.addEventListener('mouseleave', () => m.ton = 0);
  }

  /* ---------- 毎フレーム ---------- */
  const t0 = performance.now(); let last = t0, frames = 0, dark = 0, cur = null;
  // 止まった状態から動き出し、一度だけ軽く行き過ぎて収まるばね（t は秒）
  const spring = (t, w = 5.2, z = .62) => { if (t <= 0) return 0; const d = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * t); return 1 - e * (Math.cos(d * t) + z * w / d * Math.sin(d * t)); };
  // 形を一列の数にして、まとめて追従させる
  const LI = N * 4, YE = LI + N - 1, TA = YE + 4, FL = TA + 4, ROT = FL + 1, C = ROT + 1, O = C + 3, K = O + 4;
  const isY = Array.from({ length: TA + 4 }, (_, i) => i < LI ? i % 4 === 1 : i === YE + 1 || i === TA + 1);
  const pack = s => [...s.b.flat(), ...s.l, ...s.y, ...s.t, s.flat, s.rot, ...(s.c || (cur ? cur.slice(C, C + 3) : [0, 0, 0])), ...(s.o || (cur ? [...cur.slice(O, O + 3), 0] : [0, 0, .5, 0])), s.k];
  let vel = null, shown = 0, lastY = scrollY;
  const B = new Float32Array(N * 4), Lk = new Float32Array(N - 1);
  // 30コマごとに平均を取り、遅ければ解像度を一段下げる。下げても速くならないなら原因は描画ではないので元に戻してやめる
  let acc = 0, cnt = 0, before = 0, locked = false;
  function tune(dt) {
    if (++frames < 40 || locked) return;
    acc += dt; if (++cnt < 30) return;
    const avg = acc / cnt; acc = cnt = 0;
    if (before && avg > before * .88) { q = Math.min(1, q / .8); locked = true; resize(); return; }
    if (avg > 22 && q > .45) { before = avg; q *= .8; resize(); } else { before = 0; if (frames > 600) locked = true; }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(now - last, 100); last = now;
    tune(dt);
    setTheme();

    // 区画の位置から、いまの形を決める
    lit = 0; let scene = 0;
    let s = world(sections[0].dataset.form, true);
    for (let i = 1; i < sections.length; i++) {
      const top = sections[i].getBoundingClientRect().top;
      if (top > H) break;
      const fm = sp && sections[i].dataset.form === 'seat' ? 'one' : sections[i].dataset.form;
      if (sp && travels(fm)) { // 縦長画面では、文字の上を横切って変形させない。前の形は上へ流し、次の形は次の文章と一緒に現れる
        const cut = H * .62;
        if (top > cut) { s = sized(s, clamp((top - cut) / (H * .13), 0, 1)); continue; }
        s = sized(world(fm, false, sections[i]), smooth(clamp((cut - top) / (H * .34), 0, 1))); scene = i; continue;
      }
      const after = sections[i - 1].dataset.form === 'pyramid', from = after ? .42 : fm === 'fill' ? .75 : fm === 'seat' ? .75 : fm === 'scatter' ? .8 : .95, len = after ? .42 : fm === 'fill' ? .7 : fm === 'seat' ? .65 : .8;
      s = blend(s, world(fm, false, sections[i]), clamp((H * from - top) / (H * len), 0, 1));
    }
    // 開幕：黄色い点が落ちてきて、そこから黒い球が生まれ、ロゴになる
    const T = (now - t0) / 1000;
    if (T < 3.6 && s.c) {
      const c = s.c, fall = clamp(T / .55, 0, 1), k = spring(T - .5), yy = mix(1.6, c[1], fall * fall);
      const seed = smooth(clamp((T - .5) / .6, 0, 1));
      s = { ...s, b: s.b.map((b, i) => { const ki = spring(T - .5 - i * .06); return [mix(c[0], b[0], ki), mix(yy, b[1], ki), b[2], b[3] * smooth(clamp((T - .5) / .8, 0, 1))]; }),
        l: s.l.map(w => w * seed), y: [mix(c[0], s.y[0], k), mix(yy, s.y[1], k), s.y[2] + .2 * (1 - seed), s.y[3] * mix(1, 1, k)],
        t: [mix(c[0] - .1, s.t[0], k), mix(yy, s.t[1], k), s.t[2], s.t[3] * smooth(clamp((T - 1.1) / 1.1, 0, 1))] };
    }
    // なめらかに加速し、行き過ぎずに追いつかせる（速さが途切れないので、液体らしく見える）
    const dy = (scrollY - lastY) / H * 2; lastY = scrollY;
    const goal = pack(s);
    if (cur && scene !== shown) cur = null; shown = scene; // 場面が切り替わる瞬間は大きさ0なので、位置を飛ばしてよい
    if (!cur) { cur = goal; vel = goal.map(() => 0); }
    else {
      const p = s.pin, w = T < 3.6 ? mix(38, 11, smooth(clamp(T - 2.4, 0, 1))) : 11, h = dt / 1000, e = Math.exp(-w * h);
      if (cur[ROT] < .03) for (let i = 0; i < 3; i++) { cur[C + i] = goal[C + i]; vel[C + i] = 0; }
      for (let i = 0; i < goal.length; i++) {
        if (i < TA + 3 && isY[i] || i === C + 1 || i === O + 1) cur[i] += dy * p; // 本文と一緒に動く分は遅らせない
        if (i >= O && i < O + 3 && cur[O + 3] < .004) { cur[i] = goal[i]; vel[i] = 0; continue; } // 見えないうちに置き場所を合わせる
      const x = cur[i] - goal[i], k = (vel[i] + w * x) * h;
        vel[i] = (vel[i] - w * k) * e; cur[i] = goal[i] + (x + k) * e;
      }
    }
    const em = 1 - Math.exp(-dt / 190);
    m.x = mix(m.x, m.tx, em); m.y = mix(m.y, m.ty, em); m.on = mix(m.on, m.ton, em);

    const c = [cur[C], cur[C + 1]], still = clamp(cur[FL], 0, 1), rot = clamp(cur[ROT], 0, 1);
    const ry = (m.x * .14 + Math.sin(T * .35) * .035) * rot, rx = (-m.y * .08 + Math.cos(T * .28) * .02) * rot;
    const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
    const place = (o, r, i) => {
      let X = cur[o] - c[0], Y = cur[o + 1] - c[1], Z = cur[o + 2];
      [X, Z] = [X * cy + Z * sy, -X * sy + Z * cy]; [Y, Z] = [Y * cx - Z * sx, Y * sx + Z * cx];
      const amp = Math.min(r * .03, .007) * rot, x = c[0] + X + Math.sin(T * .7 + i * 1.7) * amp, y = c[1] + Y + Math.cos(T * .6 + i * 2.3) * amp;
      // 指が真上を通っても向きが急に反転しないよう、近くでは弱める
      const dx = x - m.x * A, dy = y - m.y, d2 = dx * dx + dy * dy, f = Math.exp(-d2 * 9) * .05 * m.on * rot * (1 - still) * clamp(r * 6, 0, 1) / Math.sqrt(d2 + .012);
      return [x + dx * f, y + dy * f, Z];
    };
    let maxR = Math.max(cur[YE + 3], 0);
    for (let i = 0; i < N; i++) { const r = Math.max(cur[i * 4 + 3], 0), p = place(i * 4, r, i); B.set([p[0], p[1], p[2], r], i * 4); maxR = Math.max(maxR, r); }
    for (let i = 0; i < N - 1; i++) Lk[i] = Math.max(cur[LI + i], 0);
    const yr = Math.max(cur[YE + 3], 0), yp = place(YE, yr, 11);
    dark = mix(dark, document.body.dataset.theme === 'dark' ? 1 : 0, 1 - Math.exp(-dt / 200));
    for (let i = 0; i < N; i++) G[i] = mix(G[i], lit === 1 && i < 3 || lit === 2 && (i === 3 || i === 4) ? 1 : 0, 1 - Math.exp(-dt / 160));
    gl.uniform1fv(U.uG, G);
    gl.uniform4fv(U.uB, B); gl.uniform1fv(U.uL, Lk);
    gl.uniform4f(U.uY, yp[0], yp[1], yp[2], yr);
    gl.uniform4f(U.uT, yp[0] + cur[TA] - cur[YE], yp[1] + cur[TA + 1] - cur[YE + 1], yp[2] + cur[TA + 2] - cur[YE + 2], clamp(cur[TA + 3], 0, 1));
    { const X = cur[O] - c[0], Y = cur[O + 1] - c[1], Z = -X * sy;
      gl.uniform3f(U.uOc, c[0] + X * cy, c[1] + Y * cx - Z * sx, Y * sx + Z * cx); gl.uniform4f(U.uO, Math.max(cur[O + 2], .01), Math.max(cur[O + 3], 0), 0, 0); gl.uniform4f(U.uOr, cy, sy, cx, sx); }
    gl.uniform1f(U.uFlat, still); gl.uniform1f(U.uDark, dark); gl.uniform1f(U.uK, clamp(Math.max(maxR * .5, cur[O + 3] * cur[O + 2]), .02, .13) * cur[K]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  document.documentElement.classList.add('has-dot');
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); document.documentElement.classList.replace('has-dot', 'no-dot'); });
  requestAnimationFrame(frame);
  window.__dot = () => ({ q, w: canvas.width, h: canvas.height, frames, y: cur ? cur.slice(YE, YE + 2) : null, b: cur ? cur.slice(0, 2) : null });
})();
