/* iPhone Duo, on the home page. A model of the device (assets/duo.bin: positions, normals, a material
   and a slab number per vertex) drawn with WebGL. The two slabs are separate
   in the model, so the cover slab is turned on the hinge here: 0 is closed
   with the cover display facing out, 1 is open flat. The cover and inner
   displays are the app's own Duo captures. The scrollbar scrubs it, so it
   closes again on the way up. Without WebGL the section falls back to a still. */
(() => {
  'use strict';
  const sec = document.querySelector('.duo');
  const GR = {
    reduced: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
    clamp: (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    smooth: (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); },
  };
  if (!sec) return;
  const stage = sec.querySelector('.duo__stage'), cv = sec.querySelector('.duo__gl');
  const fail = () => sec.classList.add('is-fallback');
  if (!cv) return;
  const opts = { alpha: true, antialias: true, premultipliedAlpha: true };
  const gl = cv.getContext('webgl2', opts) || cv.getContext('webgl', opts);
  if (!gl) return fail();
  const gl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;

  /* ---- the studio the device stands in: three soft white lights and a dark floor ---- */
  const ENV = `
    vec3 env(vec3 r, float rough){
      float w = mix(.05, .55, rough);
      float key  = smoothstep(.50 - w, .50 + w, r.y * .78 + r.z * .42);
      float left = smoothstep(.70 - w, .70 + w, -r.x * .92 + r.z * .22);
      float rim  = smoothstep(.78 - w, .78 + w, r.x * .88 - r.z * .25);
      vec3 c = vec3(.035) + .15 * smoothstep(-1., 1., r.y);
      c += vec3(1., .99, .98) * key * .95;
      c += vec3(.9, .91, .93) * left * .75;
      c += vec3(.78, .8, .84) * rim * .6;
      return c;
    }`;
  const VS = `
    attribute vec4 aP; attribute vec3 aN;
    uniform vec3 uMin, uExt; uniform mat4 uModel, uLeaf, uSpine, uVP;
    varying vec3 vN, vW; varying float vMat;
    void main(){
      float g = floor(aP.w / 16. + .01); vMat = aP.w - g * 16.;
      vec4 p = vec4(uMin + aP.xyz / 65535. * uExt, 1.), n = vec4(aN, 0.);
      if (g > 1.5) p = uSpine * p; else if (g > .5) { p = uLeaf * p; n = uLeaf * n; }
      vec4 w = uModel * p; vW = w.xyz; vN = (uModel * n).xyz; gl_Position = uVP * w;
    }`;
  const FS = `
    precision highp float;
    varying vec3 vN, vW; varying float vMat; uniform vec3 uCam;
    ${ENV}
    void main(){
      vec3 N = normalize(vN), V = normalize(uCam - vW);
      if (dot(N, V) < 0.) N = -N;
      vec3 R = reflect(-V, N); float nv = max(dot(N, V), 0.), fr = pow(1. - nv, 5.);
      float m = floor(vMat + .5); vec3 c;
      if (m < .5) { vec3 b = vec3(.60, .58, .54); c = env(R, .38) * b + b * .04; c = mix(c, env(R, .15), fr * .45); }          // titanium
      else if (m < 1.5) c = vec3(.003) + env(R, .04) * (.012 + .7 * fr);                                                     // cover glass
      else if (m < 2.5) c = vec3(.003) + env(N, 1.) * .006;                                                                   // matte black
      else if (m < 3.5) { vec3 b = vec3(.50, .485, .46); c = b * env(N, 1.) * .9 + env(R, .5) * .08 + env(R, .1) * fr * .3; } // back glass
      else if (m < 4.5) c = vec3(.004, .005, .012) + env(R, .03) * (.07 + .9 * fr) * vec3(.9, .92, .95);                    // lens
      else if (m < 5.5) c = env(R, .2) * vec3(.2, .2, .215) * 1.5 + vec3(.01);                                               // lens ring
      else if (m < 6.5) c = env(R, .08) * vec3(.82, .8, .76);                                                                // logo
      else if (m < 7.5) c = vec3(.7, .64, .46) * (.35 + .65 * nv);                                                           // flash
      else if (m < 8.5) c = vec3(.34, .33, .31) * env(N, 1.) * .9;                                                           // antenna band
      else { vec3 b = vec3(.44, .43, .41); c = b * env(N, 1.) * .8 + env(R, .22) * (.1 + .5 * fr); }                          // camera plateau
      c = c / (1. + c * .3);
      gl_FragColor = vec4(pow(c, vec3(.4545)), 1.);
    }`;
  /* a display: one quad, a rounded outline, the capture, and the glass over it */
  const SVS = `
    attribute vec2 aQ;
    uniform vec3 uA; uniform vec2 uB; uniform vec4 uUV; uniform mat4 uModel, uG, uVP;
    varying vec2 vQ, vT; varying vec3 vW;
    void main(){
      vQ = aQ; vT = vec2(mix(uUV.x, uUV.y, aQ.x), 1. - aQ.y);
      vec4 w = uModel * uG * vec4(uA.x + aQ.x * uB.x, uA.y + aQ.y * uB.y, uA.z, 1.);
      vW = w.xyz; gl_Position = uVP * w;
    }`;
  const SFS = `
    precision highp float;
    varying vec2 vQ, vT; varying vec3 vW;
    uniform sampler2D uTex; uniform vec2 uB, uRad; uniform vec3 uCam, uN, uHole; uniform float uPx, uCrease, uLit;
    ${ENV}
    void main(){
      vec3 N = normalize(uN), V = normalize(uCam - vW); float nv = dot(N, V);
      if (nv <= 0.) discard;
      vec2 l = (vQ - .5) * uB; float r = l.x > 0. ? uRad.y : uRad.x;
      vec2 q = abs(l) - uB * .5 + r; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
      float a = 1. - smoothstep(-uPx, uPx, d);
      vec3 c = texture2D(uTex, vT).rgb * uLit * mix(.62, 1., nv);
      float h = vQ.x * uB.x;                                                  // distance from the hinge
      c *= 1. - uCrease * (.30 * exp(-h * 9.) - .07 * exp(-pow((h - .16) * 9., 2.)));
      float hd = length(l - uHole.xy);
      c = mix(vec3(.004, .005, .01), c, smoothstep(uHole.z - uPx, uHole.z + uPx, hd));
      float fr = pow(1. - nv, 5.); vec3 g = env(reflect(-V, N), .05) * (.02 + .5 * fr);
      c += pow(g / (1. + g * .3), vec3(.4545)) * .55;
      gl_FragColor = vec4(c * a, a);
    }`;
  const prog = (vs, fs, attrs) => {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  let body, scr;
  try { body = prog(VS, FS, ['aP', 'aN']); scr = prog(SVS, SFS, ['aQ']); } catch (e) { console.warn('Duo: ' + e.message); return fail(); }

  /* ---- 4×4 matrices, column-major ---- */
  const I4 = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const tr = (x, y, z) => { const m = I4(); m[12] = x; m[13] = y; m[14] = z; return m; };
  const sc = s => { const m = I4(); m[0] = m[5] = m[10] = s; return m; };
  const rx = a => { const m = I4(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
  const ry = a => { const m = I4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; };
  const persp = (fov, asp, n, f) => { const m = new Float32Array(16), t = 1 / Math.tan(fov / 2); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; };

  /* ---- geometry and textures, fetched when the section is near ---- */
  const FOV = 26 * Math.PI / 180, DIST = 46, RAD = Math.PI / 180;
  const OVER = 1.5;                                   // the canvas is this much taller than the stage, so a turning leaf is never cut off
  let mesh = null, open = GR.reduced() ? 1 : 0, started = false;
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const texture = src => {
    const t = gl.createTexture(), img = new Image(); t.ready = false;
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (gl2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
      else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      t.ready = true; draw();
    };
    img.src = src; return t;
  };
  let texCover, texOpen;
  async function start() {
    if (started) return; started = true;
    texCover = texture(cv.dataset.cover); texOpen = texture(cv.dataset.open);
    try {
      const buf = await (await fetch(cv.dataset.model)).arrayBuffer(), dv = new DataView(buf), hl = dv.getUint32(0, true);
      const H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); let o = 4 + hl;
      const P = new Uint16Array(buf, o, H.nv * 4); o += H.nv * 8;
      const N = new Int8Array(buf, o, H.nv * 4); o += H.nv * 4;
      const X = new Uint16Array(buf, o, H.ni);
      const vb = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; };
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, X, gl.STATIC_DRAW);
      mesh = { p: vb(P), n: vb(N), ib, ni: H.ni, min: H.min, ext: H.max.map((v, i) => v - H.min[i]) };
      sec.classList.add('is-live'); draw();
    } catch (e) { console.warn('Duo: ' + e.message); fail(); }
  }

  function size() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  }

  /* the displays, in the model's own units (hinge at x = 0, cover facing +z) */
  const SCREENS = [
    { tex: () => texCover, leaf: true,  a: [0.238, -5.626, 0.555],  b: [7.739, 11.252], uv: [0, 1],    n: 1,  rad: [0.13, 1.21], hole: [3.07, 4.835, 0.17], crease: 0 },
    { tex: () => texOpen,  leaf: false, a: [0, -5.552, 0.006],      b: [7.903, 11.104], uv: [0.5, 1],  n: 1,  rad: [0, 1.14],    hole: [0, 0, -1],          crease: 1 },
    { tex: () => texOpen,  leaf: true,  a: [0, -5.552, -0.006],     b: [7.903, 11.104], uv: [0.5, 0],  n: -1, rad: [0, 1.14],    hole: [0, 0, -1],          crease: 1 },
  ];

  function draw() {
    if (!mesh) return;
    size();
    const W = cv.width, H = cv.height, asp = W / H, o = open, m = Math.sin(Math.PI * o);
    const visH = 2 * DIST * Math.tan(FOV / 2), visW = visH * asp * OVER;           // what the stage itself shows
    const sOpen = Math.min(visW / 18.8, visH / 14.4), sClosed = Math.min(visW / 12.2, visH / 14.0, sOpen * 1.7);
    const s = GR.lerp(sClosed, sOpen, o) * (1 - 0.1 * m);
    const model = mul(mul(mul(rx(GR.lerp(-13, -9, o) * RAD), ry((GR.lerp(-27, -11, o) + 9 * m) * RAD)), sc(s)), tr(-4.13 * (1 - o), 0, 0));
    const leaf = ry(-Math.PI * o);
    const spine = tr(0, 0, -0.5 * GR.smooth(0.25, 0.9, o));
    const vp = mul(persp(2 * Math.atan(Math.tan(FOV / 2) * OVER), asp, DIST - 24, DIST + 24), tr(0, 0, -DIST));
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);

    gl.useProgram(body.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.p); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.UNSIGNED_SHORT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.n); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 4, 0);
    gl.uniform3fv(body.u.uMin, mesh.min); gl.uniform3fv(body.u.uExt, mesh.ext); gl.uniform3f(body.u.uCam, 0, 0, DIST);
    gl.uniformMatrix4fv(body.u.uModel, false, model); gl.uniformMatrix4fv(body.u.uLeaf, false, leaf);
    gl.uniformMatrix4fv(body.u.uSpine, false, spine); gl.uniformMatrix4fv(body.u.uVP, false, vp);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ib); gl.drawElements(gl.TRIANGLES, mesh.ni, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(1);

    gl.useProgram(scr.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(scr.u.uModel, false, model); gl.uniformMatrix4fv(scr.u.uVP, false, vp);
    gl.uniform3f(scr.u.uCam, 0, 0, DIST); gl.uniform1f(scr.u.uPx, visH * OVER / H / s * 1.2); gl.uniform1i(scr.u.uTex, 0);
    const id = I4();
    for (const q of SCREENS) {
      const t = q.tex(); if (!t || !t.ready) continue;
      const g = q.leaf ? leaf : id, nm = mul(model, g);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniformMatrix4fv(scr.u.uG, false, g);
      gl.uniform3fv(scr.u.uA, q.a); gl.uniform2fv(scr.u.uB, q.b); gl.uniform4f(scr.u.uUV, q.uv[0], q.uv[1], 0, 0);
      gl.uniform3f(scr.u.uN, nm[8] * q.n, nm[9] * q.n, nm[10] * q.n);
      gl.uniform2fv(scr.u.uRad, q.rad); gl.uniform3fv(scr.u.uHole, q.hole);
      gl.uniform1f(scr.u.uCrease, q.crease); gl.uniform1f(scr.u.uLit, q.crease ? GR.lerp(0.35, 1, GR.smooth(0.15, 0.85, o)) : 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); fail(); });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '120% 0px' });
    io.observe(sec);
  } else start();
  if ('ResizeObserver' in window) new ResizeObserver(draw).observe(stage); else addEventListener('resize', draw);
  if (GR.reduced()) return;

  /* ---- the scrollbar opens it ---- */
  let tgt = 0, cur = -1, raf = 0, last = 0;
  const inOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function read() {
    const b = sec.getBoundingClientRect(), span = b.height - innerHeight;
    tgt = span > 0 ? GR.clamp(-b.top / span) : 1;
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    if (cur < 0) cur = tgt;
    const d = tgt - cur;
    cur = Math.abs(d) < 0.0004 ? tgt : cur + d * (1 - Math.exp(-dt * 13));
    open = inOut(GR.smooth(0.12, 0.82, cur));
    stage.style.setProperty('--o', open.toFixed(3));
    draw();
    if (cur !== tgt) raf = requestAnimationFrame(frame);
  }
  addEventListener('scroll', read, { passive: true });
  addEventListener('resize', read);
  read();
})();
