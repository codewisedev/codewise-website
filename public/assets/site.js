document.documentElement.classList.add('js');
const menu = document.querySelector('.menu'), links = document.getElementById('links');
const setMenu = (open) => { links.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); menu.textContent = open ? 'Close' : 'Menu'; };
menu.addEventListener('click', () => setMenu(!links.classList.contains('open')));
links.addEventListener('click', () => setMenu(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); menu.focus(); } });

const canvas = document.getElementById('robot');
if (canvas) robot(canvas).catch((e) => { console.warn('Robot not drawn:', e.message); canvas.remove(); });

async function robot(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) throw new Error('WebGL 2 is not available');
  const res = await fetch('/assets/robot.bin');
  if (!res.ok) throw new Error('model missing');
  const points = await res.arrayBuffer(), total = points.byteLength / 12;

  const VS = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNor; layout(location=2) in vec2 aLit;
  uniform float uTime, uBurst, uScale, uAspect, uPx, uDim, uBlink; uniform vec2 uTurn, uOffset, uLook; uniform vec3 uTouch;
  out vec3 vColor;
  void main(){
    vec3 p = aPos*2.4, n = normalize(aNor.xyz); float s = aNor.w;
    float eye = step(.2,aLit.y)*step(aLit.y,.5), cursor = step(.5,aLit.y)*step(aLit.y,.8), lit = step(.2,aLit.y);
    p.y = mix(p.y, .235 + (p.y-.235)*uBlink, eye);          // blink
    p.xy += uLook*(eye + cursor*.6); p.z += .035*(eye + cursor);                       // the eyes lead the head
    p.y += .30;
    p += n*.006*sin(p.y*9. - uTime*1.5 + p.x*3.)*(1.-lit);
    float d = distance(p.xy, uTouch.xy);
    p += n*uTouch.z*.05*sin(d*16. - uTime*7.)*exp(-d*d*4.);
    float cy=cos(uTurn.x), sy=sin(uTurn.x), cx=cos(uTurn.y), sx=sin(uTurn.y);
    mat3 r = mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx) * mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy);
    p = r*p; vec3 m = r*n;
    float b = uBurst*uBurst;
    vec3 away = normalize(m + vec3(sin(s*91.), cos(s*57.), sin(s*33.))*.9);
    p += away*b*(1.2 + 2.6*fract(abs(s)*37.)) + vec3(sin(uTime*.3+s*20.), cos(uTime*.25+s*31.), 0.)*b*.15;
    float z = 6. - p.z;
    vec2 q = p.xy*uScale*6./z;
    gl_Position = vec4(q.x/uAspect + uOffset.x, q.y + uOffset.y, clamp((z-1.)/12.,0.,1.)*2.-1., 1.);
    float face = smoothstep(-.05,.1,m.z), light = max(0., dot(m, normalize(vec3(-.55,.6,.6))));
    float rim = pow(1.-abs(m.z),3.)*.35;
    float hue = smoothstep(-.35,.35, sin(p.y*1.7 + p.x*1.1 + uTime*.22));
    vec3 tint = mix(vec3(.784,.949,.314), vec3(.722,.643,1.), hue);
    vec3 glow = mix(vec3(.93,1.,.80), tint, .25) * (1. - cursor*step(.5, fract(uTime*.8)));
    vec3 body = tint*(.06 + 1.12*light + rim)*aLit.x;
    vColor = mix(mix(body, glow, lit), tint*.75, uBurst)*uDim;
    gl_PointSize = max(1., uPx*uScale*6./z*mix(1.,.8,uBurst)) * max(face, step(.2,uBurst));
    if (gl_PointSize < .5 || uDim < .01 || z < 1.) gl_Position = vec4(2.,2.,2.,1.);
  }`;
  const FS = `#version 300 es
  precision mediump float; in vec3 vColor; out vec4 o; void main(){ o = vec4(vColor,1.); }`;
  const prog = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const u = Object.fromEntries(['Time', 'Burst', 'Scale', 'Aspect', 'Px', 'Dim', 'Blink', 'Look', 'Turn', 'Offset', 'Touch'].map((k) => [k, gl.getUniformLocation(prog, 'u' + k)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 12, 6);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, true, 12, 10);
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (s) => document.querySelector(s), about = $('.about'), sheet = $('.sheet'), contact = $('.contact');
  const clamp = (x) => Math.min(1, Math.max(0, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, heat: 0 };
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = 1 - e.clientY / innerHeight * 2; mouse.heat = 1;
  }, { passive: true });

  let w, h, dpr, queued = false, last = 0, time = 0;
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr; gl.viewport(0, 0, canvas.width, canvas.height); ask();
  };
  function ask() { if (!queued) { queued = true; requestAnimationFrame(draw); } }

  function draw(now) {
    queued = false;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const quiet = still.matches; if (!quiet) time += dt;
    // Where the page is: name, then close-up beside About, dust behind the work, whole again at Contact.
    const top = (el) => el.getBoundingClientRect().top / h, small = w < 832;
    const toAbout = about ? ease(1 - top(about)) : 0;
    const gone = sheet ? ease((1.35 - top(sheet)) / .9) : 0;
    const back = ease((1 - top(contact)) / .75);
    let burst = gone * (1 - back); if (quiet) burst = 0;
    const side = Math.max(toAbout, back) * (document.dir === 'rtl' ? -1 : 1);
    const hidden = sheet && sheet.getBoundingClientRect().top < 0 && sheet.getBoundingClientRect().bottom > h;

    if (!hidden) {
      const k = quiet ? 1 : 1 - Math.exp(-dt * 5);
      mouse.x += (mouse.tx - mouse.x) * k; mouse.y += (mouse.ty - mouse.y) * k; mouse.heat *= Math.exp(-dt * .8);
      const close = toAbout * (1 - back), aspect = w / h;
      const scale = (small ? Math.min(.44, aspect * .8) : .53) * (1 + close * (small ? .5 : .45));
      const ox = small ? 0 : side * .5, oy = small ? mix(.06, -.05, toAbout) : mix(-.05, -.12, close);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(u.Time, time); gl.uniform1f(u.Burst, burst); gl.uniform1f(u.Scale, scale); gl.uniform1f(u.Aspect, aspect);
      const beat = time % 4.6, shut = Math.max(0, 1 - Math.abs(beat - 4.2) / .09, 1 - Math.abs(beat - 4.45) / .09 * (Math.floor(time / 4.6) % 3 ? 9 : 1));
      gl.uniform1f(u.Blink, quiet ? 1 : 1 - .94 * Math.min(1, shut)); gl.uniform2f(u.Look, quiet ? 0 : mouse.x * .07, quiet ? 0 : mouse.y * .045);
      const share = small ? .7 : 1;
      gl.uniform1f(u.Px, Math.max(.0058 * h * dpr / Math.sqrt(share), 1.4 / scale));
      gl.uniform1f(u.Dim, small ? mix(1, .28, Math.max(toAbout, back)) : 1);
      gl.uniform2f(u.Turn, quiet ? .35 : mouse.x * .55 - side * .35 + Math.sin(time * .35) * .12, -mouse.y * .22);
      gl.uniform2f(u.Offset, ox, oy);
      gl.uniform3f(u.Touch, (mouse.x - ox) * aspect / scale, (mouse.y - oy) / scale, quiet ? 0 : mouse.heat);
      gl.drawArrays(gl.POINTS, 0, Math.floor(total * share));
    }
    if (!quiet && !hidden) ask();
  }
  addEventListener('resize', size); addEventListener('scroll', ask, { passive: true }); still.addEventListener('change', ask);
  canvas.addEventListener('webglcontextlost', () => canvas.remove());
  size();
}
