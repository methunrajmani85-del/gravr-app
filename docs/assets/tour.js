/* GRAVR home — the tour.
   One continuous, scroll-scrubbed move (it runs backwards on the way up):
     1. a ridge of dither dots stands on the hero's horizon;
     2. scrolling raises it over the headline like a curtain;
     3. under it the phone stands up, its screen assembled from dots that
        take colour, fill their cells and resolve into the real screen;
     4. the phone then holds its place while the feature list passes, each
        screen dithering into the next from the bottom edge up;
     5. at the end the stage draws in to a rounded panel and leaves.
   The page scrolls natively throughout; nothing is held or steered. */
(() => {
  'use strict';
  const GR = window.GRAVR, { clamp, lerp, smooth } = GR;
  const tour = document.querySelector('.tour');
  if (!tour) return;
  const root = document.documentElement;
  const hero = tour.querySelector('.hero');
  const fieldLayer = tour.querySelector('.tour__field'), fieldC = fieldLayer.querySelector('canvas');
  const deviceLayer = tour.querySelector('.tour__device');
  const phone = tour.querySelector('.phone'), screenC = phone.querySelector('canvas'), screenImg = phone.querySelector('img');
  const features = tour.querySelector('.features'), articles = [...tour.querySelectorAll('.feature')];
  const marker = tour.querySelector('.features__ind');
  const srcs = articles.map(a => a.dataset.shot);
  const reduced = GR.reduced();

  /* ---------- WebGL plumbing ---------- */
  const BAYER = `
    float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
    float b4(vec2 a){return b2(.5*a)*.25+b2(a);}
    float b8(vec2 a){return b4(.5*a)*.25+b2(a);}`;
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  function program(canvas, fs, names) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision highp float;' + BAYER + fs));
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = {}; for (const n of names) u[n] = gl.getUniformLocation(pr, n);
    return { gl, u };
  }
  function fit(canvas, gl, cap) {
    const d = Math.min(devicePixelRatio || 1, cap), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    return d;
  }

  /* the ridge: dots lit where a density beats an 8×8 Bayer threshold; bright
     at the crest, thinning below it; the ground under the crest is opaque, so
     it covers whatever it passes */
  const FIELD_FS = `
    uniform vec2 uRes; uniform float uCrest,uAmp,uPeak,uCell,uSoft,uDeep,uWide,uFade;
    float crestAt(float x){float b=(x/uRes.x-uPeak)/uWide;return uCrest+uAmp*(1.-exp(-b*b));}
    void main(){
      vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
      vec2 cell=floor(p/uCell),c=(cell+.5)*uCell;
      float d=c.y-crestAt(c.x);
      float dens=d<0.?exp(d/uSoft)*.92:exp(-d/uDeep);
      float lit=step(b8(cell)+.03,dens*uFade);
      float a=smoothstep(.42,.30,length(fract(p/uCell)-.5))*lit*mix(.5,1.,dens);
      float dp=p.y-crestAt(p.x);
      float ground=smoothstep(-uSoft*1.6,uSoft*.4,dp);
      vec3 wash=mix(vec3(.043,.043,.047),vec3(.059,.094,.165),.25+.75*exp(-max(dp,0.)/(uDeep*2.6)));
      vec3 ion=mix(vec3(.478,.714,1.),vec3(.86,.93,1.),smoothstep(.72,1.,dens));
      gl_FragColor=vec4(ion*a+wash*ground*(1.-a),a+ground*(1.-a));
    }`;
  /* the screen: uForm 0→1 assembles one image out of dots; uMix 0→1 dithers
     image A into image B behind a band that climbs from the bottom edge */
  const SCREEN_FS = `
    uniform sampler2D uA,uB; uniform vec2 uRes; uniform float uMix,uForm,uCell;
    void main(){
      vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y),uv=p/uRes;
      vec2 cell=floor(p/uCell),cuv=(cell+.5)*uCell/uRes;
      float t=b8(cell)+.001;
      float w=.5,local=clamp((uMix*(1.+w)-(1.-uv.y))/w,0.,1.);
      float pick=step(t,local);
      vec3 cc=mix(texture2D(uA,cuv).rgb,texture2D(uB,cuv).rgb,pick);
      vec3 full=mix(texture2D(uA,uv).rgb,texture2D(uB,uv).rgb,pick);
      float band=sin(local*3.14159);
      float f1=clamp(uForm/.5,0.,1.),f2=smoothstep(.4,.82,uForm),f3=smoothstep(.8,1.,uForm);
      float on=step(t,clamp((f1*1.6-(1.-uv.y))/.6,0.,1.));
      float lum=dot(cc,vec3(.299,.587,.114));
      float half_=mix(.15+.42*sqrt(lum),.34,f3);
      float rad=mix(half_,.80,f2*(1.-band));
      float m=smoothstep(rad,rad-.13,length(fract(p/uCell)-.5))*on;
      vec3 dc=mix(vec3(.478,.714,1.)*(.3+lum*1.1),cc,f2);
      float bgA=smoothstep(0.,.7,f2);
      vec3 col=mix(dc*m,mix(vec3(.024,.027,.039),dc,m),bgA);
      float al=mix(m,1.,bgA);
      float sharp=f3*(1.-smoothstep(0.,.3,band));
      gl_FragColor=vec4(mix(col,full,sharp),mix(al,1.,sharp));
    }`;

  let field = null, screen = null;
  try { field = program(fieldC, FIELD_FS, ['uRes', 'uCrest', 'uAmp', 'uPeak', 'uCell', 'uSoft', 'uDeep', 'uWide', 'uFade']); } catch (e) { console.warn('GRAVR field shader', e); }
  if (!reduced) try { screen = program(screenC, SCREEN_FS, ['uRes', 'uA', 'uB', 'uMix', 'uForm', 'uCell']); } catch (e) { console.warn('GRAVR screen shader', e); }
  if (!field) fieldLayer.style.display = 'none';

  /* ---------- screens as textures ---------- */
  const tex = [];
  let texturesChanged = false;
  function loadScreen(i) {
    if (!screen || tex[i] !== undefined) return;
    tex[i] = null;
    const im = new Image();
    im.onload = () => {
      const { gl } = screen, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      tex[i] = t; texturesChanged = true;
      if (i === 0) root.classList.add('gl-on');
      request();
    };
    im.src = srcs[i];
  }
  if (screen) {
    loadScreen(0);
    const rest = () => srcs.forEach((_, i) => loadScreen(i));
    (window.requestIdleCallback || setTimeout)(rest, { timeout: 1500 });
    screenC.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.remove('gl-on'); screen = null; });
  }

  /* ---------- measurements ---------- */
  let phoneTop = 0, restF = 0.63, vh = 1, vw = 1, wide = true, rise = 1, centres = [], anchor = 0, tourEnd = 0, featTop = 0;
  function measure() {
    vh = innerHeight; vw = innerWidth; wide = vw >= 900;
    const top = el => el.getBoundingClientRect().top + scrollY;
    rise = Math.max(1, hero.offsetHeight - vh);
    anchor = vh * (wide ? 0.5 : 0.8);
    centres = articles.map(a => { const h = a.querySelector('h3'), p = a.querySelector('p'); return (top(h) + top(p) + p.offsetHeight) / 2; });
    featTop = top(features);
    phoneTop = phone.offsetTop;   // its resting place inside the pinned layer
    // the resting ridge stays clear of the hero copy on short or narrow windows
    const act = hero.querySelector('.hero__act').getBoundingClientRect(), under = (act.bottom + scrollY + 36) / vh;
    restF = wide ? (act.right > vw * 0.52 ? clamp(under, 0.63, 0.88) : 0.63) : clamp(under, 0.8, 0.93);
    tourEnd = top(tour) + tour.offsetHeight - vh;
    marks = articles.map(a => { const h = a.querySelector('h3'); return h.offsetTop + (h.offsetHeight - 28) / 2; });
  }
  let marks = [];

  /* ---------- state: targets follow the scrollbar, values ease after them ---------- */
  const tgt = { r: 0, f: 0, e: 0 }, cur = { r: 0, f: 0, e: 0 };
  let intro = reduced ? 1 : 0, peak = 0, active = -1, raf = 0, lastT = 0, shownImg = 0;
  const peakHome = () => (wide ? 0.75 : 0.5);
  const introS = GR.spring({ stiffness: 50, damping: 15, onUpdate: v => { intro = v; request(); } });
  const peakS = GR.spring({ ...GR.springs.drift, value: 0, onUpdate: v => { peak = v; request(); } });
  const markS = GR.spring({ ...GR.springs.travel, onUpdate: v => { marker.style.transform = `translateY(${v}px)`; } });

  function read() {
    const y = scrollY;
    tgt.r = reduced ? 0 : clamp(y / rise);
    const line = y + anchor;
    let f = 0;
    if (line <= centres[0]) f = 0;
    else if (line >= centres[centres.length - 1]) f = centres.length - 1;
    else for (let i = 0; i < centres.length - 1; i++) if (line < centres[i + 1]) { f = i + (line - centres[i]) / (centres[i + 1] - centres[i]); break; }
    tgt.f = f;
    tgt.e = clamp((y - (tourEnd - vh * 0.55)) / (vh * 0.55));
    const a = Math.round(f), on = y + vh * 0.9 > featTop;
    if (a !== active) {
      active = a;
      articles.forEach((el, i) => el.classList.toggle('is-active', i === a));
      if (marker) { if (marker.style.opacity !== '1') markS.jump(marks[a]); else markS.set(marks[a]); }
    }
    if (marker) marker.style.opacity = on ? '1' : '0';
    request();
  }

  const outCubic = t => 1 - Math.pow(1 - t, 3);
  const inOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016); lastT = now;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 13);
    let moving = false;
    for (const key in cur) {
      const d = tgt[key] - cur[key];
      if (Math.abs(d) > 0.0004) { cur[key] += d * k; moving = true; } else cur[key] = tgt[key];
    }
    draw();
    if (moving) request();
  }
  function request() { if (!raf) raf = requestAnimationFrame(frame); }

  function draw() {
    const r = cur.r;
    /* 1–2: the ridge. Its crest is worked out first: the phone rides under it. */
    const up = inOut(clamp(r));
    const crestF = lerp(lerp(1.1, restF, intro), -1.05, up);          // crest height at its peak, in screens from the top
    if (field) {
      const { gl, u } = field, d = fit(fieldC, gl, 1.5), H = fieldC.height;
      const amp = (lerp(0.02, wide ? 0.24 : 0.09, intro) + (wide ? 0.2 : 0.14) * Math.sin(Math.PI * clamp(up * 1.2))) * H;
      gl.uniform2f(u.uRes, fieldC.width, H);
      gl.uniform1f(u.uCrest, crestF * H); gl.uniform1f(u.uAmp, amp);
      gl.uniform1f(u.uPeak, peakHome() + peak);
      gl.uniform1f(u.uCell, Math.round((wide ? 7 : 5) * d)); gl.uniform1f(u.uWide, wide ? 0.36 : 0.62);
      gl.uniform1f(u.uSoft, 22 * d); gl.uniform1f(u.uDeep, lerp(120, 170, up) * d);
      gl.uniform1f(u.uFade, 1 - smooth(0.72, 0.98, up));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const e = cur.e;
      fieldLayer.style.clipPath = e > 0.001 ? `inset(${e * 14}px ${e * Math.min(40, vw * 0.04)}px ${e * 14}px round ${e * 32}px)` : '';
    }
    /* 3: the phone rises just under the crest until it reaches its place, standing
       up as it comes, and its screen forms: dots, then colour, then the picture */
    const form = reduced ? 1 : smooth(0.22, 0.94, r);
    if (reduced) {
      phone.style.opacity = scrollY + vh * 0.75 > featTop ? 1 : 0; phone.style.transform = '';
    } else {
      const ty = Math.max(0, (crestF + 0.07) * vh - phoneTop), arrive = 1 - clamp(ty / (vh * 0.6));
      const tilt = (1 - outCubic(arrive)) * 46, sc = lerp(0.9, 1, outCubic(arrive));
      phone.style.transform = `translate3d(0,${ty.toFixed(1)}px,0) rotateX(${tilt.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      phone.style.opacity = smooth(0.02, 0.14, r).toFixed(3);
    }
    phone.style.setProperty('--solid', reduced ? 1 : smooth(0.5, 0.82, r).toFixed(3));
    deviceLayer.style.setProperty('--glow', smooth(0.5, 1, r).toFixed(3));
    deviceLayer.style.setProperty('--scrim', wide ? 0 : smooth(0.86, 1, r).toFixed(3));
    hero.style.visibility = r > 0.97 ? 'hidden' : '';
    /* 4: the screen for the feature being read */
    const i = Math.min(srcs.length - 1, Math.floor(cur.f)), t = cur.f - i, j = Math.min(srcs.length - 1, i + 1);
    const mix = inOut(smooth(0.34, 0.66, t));
    const nearest = mix > 0.5 ? j : i;
    if (nearest !== shownImg) { shownImg = nearest; screenImg.src = srcs[nearest]; }
    if (screen) {
      const { gl, u } = screen, d = fit(screenC, gl, 2);
      const A = tex[i] || tex[j] || tex[0], B = tex[j] || A;
      if (A) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A); gl.uniform1i(u.uA, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B); gl.uniform1i(u.uB, 1);
        gl.uniform2f(u.uRes, screenC.width, screenC.height);
        gl.uniform1f(u.uMix, tex[j] ? mix : 0); gl.uniform1f(u.uForm, form);
        gl.uniform1f(u.uCell, Math.max(3, Math.round(screenC.width / 62)));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    texturesChanged = false;
  }

  /* ---------- wiring ---------- */
  measure(); read();
  // if the page opens already scrolled (a reload, a back navigation), start where the scrollbar is
  Object.assign(cur, tgt);
  if (!reduced) (scrollY > 4 ? introS.jump(1) : introS.set(1));
  addEventListener('scroll', read, { passive: true });
  let rz = 0;
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { measure(); read(); }); });
  addEventListener('load', () => { measure(); read(); });
  document.fonts && document.fonts.ready.then(() => { measure(); read(); });
  // the ridge leans towards the pointer while the hero is on screen
  if (!reduced && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    hero.addEventListener('pointermove', e => { if (cur.r < 0.5) peakS.set((e.clientX / vw - peakHome()) * 0.16); });
    hero.addEventListener('pointerleave', () => peakS.set(0));
  }
  request();
})();
