document.documentElement.classList.add('js');
const menu = document.querySelector('.menu'), links = document.getElementById('links');
const setMenu = (open) => { links.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); menu.textContent = open ? 'Close' : 'Menu'; };
menu.addEventListener('click', () => setMenu(!links.classList.contains('open')));
links.addEventListener('click', () => setMenu(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); menu.focus(); } });

// The button back to the top appears after most of a screen has been scrolled.
const up = document.querySelector('.up'), showUp = () => up.classList.toggle('show', scrollY > innerHeight * .8);
addEventListener('scroll', showUp, { passive: true }); addEventListener('resize', showUp); showUp();
up.addEventListener('click', () => { scrollTo(0, 0); document.querySelector('.brand').focus({ preventScroll: true }); });

// What the robot is reacting to; the task cards set these.
const bot = { focus: null, smile: 0, work: 0, pulse: 9, logo: false, ready: false };

const canvas = document.getElementById('robot');
if (canvas) robot(canvas).catch((e) => { console.warn('Robot not drawn:', e.message); canvas.remove(); });

async function robot(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) throw new Error('WebGL 2 is not available');
  const res = await fetch('/assets/robot.bin?v=2');
  if (!res.ok) throw new Error('model missing');
  const points = await res.arrayBuffer(), total = points.byteLength / 12;

  const VS = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNor; layout(location=2) in vec2 aLit; layout(location=3) in vec3 aMark; layout(location=4) in vec3 aMarkNor;
  uniform float uTime, uBurst, uScale, uAspect, uPx, uDim, uBlink, uSmile, uPulse, uLogo; uniform vec2 uTurn, uOffset, uLook; uniform vec3 uMain, uSecond, uText; uniform vec3 uTouch;
  out vec3 vColor;
  void main(){
    vec3 p = aPos*2.4, n = normalize(aNor.xyz); float s = aNor.w;
    float eye = step(.2,aLit.y)*step(aLit.y,.5), cursor = step(.5,aLit.y)*step(aLit.y,.8), lit = step(.2,aLit.y);
    float ex = (abs(p.x)-.241)/.087;
    p.y = mix(p.y, .235 + (p.y-.235)*uBlink, eye*(1.-uSmile));        // blink
    p.y = mix(p.y, .235 + .065 - .115*ex*ex + (p.y-.235)*.24, eye*uSmile); // happy eyes
    p.x += sign(p.x)*ex*.035*eye*uSmile;
    p.xy += uLook*(eye + cursor*.6); p.z += .035*(eye + cursor);                       // the eyes lead the head
    p.y += .30;
    p += n*.006*sin(p.y*9. - uTime*1.5 + p.x*3.)*(1.-lit);
    float d = distance(p.xy, uTouch.xy);
    float ring = distance(p.xy, vec2(0.,-.75)) - uPulse*1.9;                // a wave runs out from the chest when a task is done
    float wave = exp(-ring*ring*70.)*max(0., 1.-uPulse*.8);
    p += n*wave*.07;
    p += n*uTouch.z*.05*sin(d*16. - uTime*7.)*exp(-d*d*4.);
    float f = smoothstep(0., 1., clamp(uLogo*1.7 - (s*.5+.5)*.7, 0., 1.));     // each point leaves at its own moment
    vec3 path = vec3(sin(s*40.), cos(s*63.), sin(s*27.))*sin(f*3.14159)*.55;
    p = mix(p, aMark + vec3(0.,.30,0.), f) + path; n = normalize(mix(n, aMarkNor, f)+1e-4); lit *= 1.-f;
    float cy=cos(uTurn.x), sy=sin(uTurn.x), cx=cos(uTurn.y), sx=sin(uTurn.y);
    mat3 r = mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx) * mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy);
    p = r*p; vec3 m = r*n;
    float b = uBurst*uBurst;
    vec3 away = normalize(m + vec3(sin(s*91.), cos(s*57.), sin(s*33.))*.9);
    p += away*b*(1.2 + 2.6*fract(abs(s)*37.)) + vec3(sin(uTime*.3+s*20.), cos(uTime*.25+s*31.), 0.)*b*.15;
    float z = 6. - p.z;
    vec2 q = p.xy*uScale*6./z;
    gl_Position = vec4(q.x/uAspect + uOffset.x, q.y + uOffset.y, clamp((z-1.)/12.,0.,1.)*2.-1., 1.);
    float face = max(smoothstep(-.05,.1,m.z), sin(f*3.14159)*.9), light = max(0., dot(m, normalize(vec3(-.55,.6,.6))));
    float rim = pow(1.-abs(m.z),3.)*.35;
    float hue = smoothstep(.0,.7, sin(p.y*1.7 + p.x*1.1 + uTime*.22));
    vec3 tint = mix(uMain, uSecond, hue);
    vec3 glow = mix(uText, tint, .22) * (1. - cursor*step(.5, fract(uTime*.8)));
    vec3 body = tint*(.06 + 1.12*light + rim)*mix(aLit.x, 1., f) + tint*wave*.8;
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
  const u = Object.fromEntries(['Time', 'Burst', 'Scale', 'Aspect', 'Px', 'Dim', 'Blink', 'Look', 'Smile', 'Pulse', 'Logo', 'Turn', 'Offset', 'Touch'].map((k) => [k, gl.getUniformLocation(prog, 'u' + k)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 12, 6);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, true, 12, 10);
  const mark = logoPoints(total);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, mark, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 24, 12);
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);

  // colours come from colours.css
  const css = getComputedStyle(document.documentElement);
  for (const [name, key] of [['Main', '--main'], ['Second', '--second'], ['Text', '--bone']]) {
    const hex = parseInt(css.getPropertyValue(key).trim().slice(1), 16);
    gl.uniform3f(gl.getUniformLocation(prog, 'u' + name), (hex >> 16) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255);
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (s) => document.querySelector(s), about = $('.about'), sheet = $('.sheet'), contact = $('.contact');
  const clamp = (x) => Math.min(1, Math.max(0, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, heat: 0 };
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = 1 - e.clientY / innerHeight * 2; mouse.heat = 1;
  }, { passive: true });

  // Opening: dust gathers into the Wise mark, then the mark becomes the robot. Skipped when the page opens further down.
  const promo = $('.promo'); let opening = promo && !still.matches && scrollY < innerHeight * .3 ? 0 : 9, logo = opening < 9 ? 1 : 0, smile = 0;
  const near = { x: 0, y: 0, k: 0 };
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
    const top = (el) => el.getBoundingClientRect().top / h, small = w < 1088;
    const toAbout = about ? ease(1 - top(about)) : 0;
    const gone = sheet ? ease((1.35 - top(sheet)) / .9) : 0;
    const back = ease((1 - top(contact)) / .75);
    let burst = gone * (1 - back); if (quiet) burst = 0;
    if (opening < 9) { opening += dt; burst = Math.max(burst, (1 - ease(opening / 1.1)) * .75); }
    logo += ((opening < 1.75 || (bot.logo && toAbout < .1) ? 1 : 0) - logo) * (quiet ? 1 : 1 - Math.exp(-dt * (opening < 1.75 ? 9 : 3.4)));
    if (opening > 2.7) bot.ready = true;
    smile += (bot.smile - smile) * (1 - Math.exp(-dt * 14)); bot.pulse += dt;
    const side = Math.max(toAbout, back) * (document.dir === 'rtl' ? -1 : 1);
    const hidden = sheet && sheet.getBoundingClientRect().top < 0 && sheet.getBoundingClientRect().bottom > h;

    if (!hidden) {
      const k = quiet ? 1 : 1 - Math.exp(-dt * 5);
      mouse.x += (mouse.tx - mouse.x) * k; mouse.y += (mouse.ty - mouse.y) * k; mouse.heat *= Math.exp(-dt * .8);
      const close = toAbout * (1 - back), aspect = w / h;
      // With the pointer at rest, watch the task being worked on.
      const watch = bot.focus && !quiet ? (1 - Math.min(1, mouse.heat * 1.6)) * (1 - toAbout) * (1 - gone) : 0;
      near.k += (watch - near.k) * k * .6; if (bot.focus) { near.x += (bot.focus.x - near.x) * k; near.y += (bot.focus.y - near.y) * k; }
      const gx = mix(mouse.x, near.x, near.k), gy = mix(mouse.y, near.y, near.k);
      const scale = (small ? (promo ? Math.min(.36, aspect * .74) : Math.min(.44, aspect * .8)) : .53) * (1 + close * (small ? .5 : .45));
      const ox = small ? 0 : side * .5, oy = small ? mix(promo ? .15 : .06, -.05, toAbout) : mix(promo ? .02 : -.05, -.12, close);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(u.Time, time); gl.uniform1f(u.Burst, burst); gl.uniform1f(u.Scale, scale); gl.uniform1f(u.Aspect, aspect);
      const beat = time % 4.6, shut = Math.max(0, 1 - Math.abs(beat - 4.2) / .09, 1 - Math.abs(beat - 4.45) / .09 * (Math.floor(time / 4.6) % 3 ? 9 : 1));
      gl.uniform1f(u.Blink, quiet ? 1 : 1 - .94 * Math.min(1, shut)); gl.uniform2f(u.Look, quiet ? 0 : gx * .07, quiet ? 0 : gy * mix(.055, .13, near.k));
      gl.uniform1f(u.Smile, smile); gl.uniform1f(u.Pulse, bot.pulse); gl.uniform1f(u.Logo, logo * 1.0);
      const share = small ? .7 : 1;
      gl.uniform1f(u.Px, Math.max(.0058 * h * dpr / Math.sqrt(share), 1.4 / scale));
      gl.uniform1f(u.Dim, small ? mix(1, .28, Math.max(toAbout, back, promo ? ease(scrollY / h * 2.2 - .15) : 0)) : 1);
      gl.uniform2f(u.Turn, quiet ? .2 : gx * .55 - side * .35 + Math.sin(time * .35) * .12, -gy * mix(.22, .5, near.k) + (bot.work ? Math.sin(time * 5) * .012 : 0));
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

// The Wise mark (assets/wise.svg in the Wise repository) as points on rounded strokes.
function logoPoints(count) {
  const P = [[123, 159], [189, 364], [256, 236], [323, 364], [389, 159]].map(([x, y]) => [(x - 256) / 512 * 3.7, (262 - y) / 512 * 3.7 - .18]), R = 28 / 512 * 3.7;
  const seg = P.slice(1).map((b, i) => [P[i], b, Math.hypot(b[0] - P[i][0], b[1] - P[i][1])]), all = seg.reduce((n, q) => n + q[2] + R, 0);
  const near = (x, y, z, [a, b, l]) => { const t = Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (l * l))); return [x - a[0] - (b[0] - a[0]) * t, y - a[1] - (b[1] - a[1]) * t, z]; };
  const out = new Float32Array(count * 6);
  for (let i = 0; i < count;) {
    let pick = Math.random() * all, q = seg[0]; for (const c of seg) { q = c; pick -= c[2] + R; if (pick < 0) break; }
    const [a, b, l] = q, t = (Math.random() * (l + 2 * R) - R) / l, z = Math.random() * 2 - 1, th = Math.random() * 6.2832, c = Math.sqrt(1 - z * z);
    const k = Math.min(1, Math.max(0, t));
    let d = [c * Math.cos(th), c * Math.sin(th), z];
    if (t > 0 && t < 1) { const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, s = Math.cos(th); d = [-uy * s, ux * s, Math.sin(th)]; }
    const x = a[0] + (b[0] - a[0]) * k + d[0] * R, y = a[1] + (b[1] - a[1]) * k + d[1] * R, zz = d[2] * R;
    if (seg.some((o) => o !== q && Math.hypot(...near(x, y, zz, o)) < R * .985)) continue;
    out.set([x, y, zz, d[0], d[1], d[2]], i++ * 6);
  }
  return out;
}

// Task cards: queue, work, your approval, done.
const stage = document.querySelector('.stage');
if (stage) tasks(stage);
function tasks(stage) {
  const names = JSON.parse(stage.dataset.tasks), cards = [...stage.querySelectorAll('.fly')], hero = stage.closest('.hero'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const pause = hero.querySelector('.pause'), get = hero.querySelector('.get'), LABEL = { ready: 'Ready', running: 'Running', review: 'Waiting for you', done: 'Done' };
  let next = 0, paused = false, seen = true, step = 'wait', clock = 0, last = 0, active = null, frame = 0;
  const is = (c, state) => { const t = c.querySelector('.task'); t.dataset.is = state; t.classList.remove('pressed', 'fresh'); c.querySelector('.state span').textContent = LABEL[state]; };
  const fill = (c) => { c.querySelector('.name').textContent = names[next++ % names.length]; c.querySelector('.plus').textContent = '+' + (12 + Math.floor(Math.random() * 60)); c.querySelector('.minus').textContent = '\u2212' + (2 + Math.floor(Math.random() * 18)); };
  const at = (slot) => cards.find((c) => c.dataset.at === slot);
  ['work', 'q0', 'q1', 'q2', 'd0', 'd1'].forEach((slot, i) => { fill(cards[i]); cards[i].dataset.at = slot; is(cards[i], slot[0] === 'd' ? 'done' : 'ready'); });
  if (still.matches) { is(cards[0], 'review'); stage.classList.add('on'); return; }
  // Start with an empty middle: the first card is sent to the back of the finished pile.
  cards[0].dataset.at = 'gone';

  const go = (s) => { step = s; clock = 0; };
  const approve = () => { if (step !== 'review') return; active.querySelector('.task').classList.add('pressed'); go('approve'); };
  stage.addEventListener('click', (e) => { if (e.target.closest('button')) approve(); });
  pause.addEventListener('click', () => { paused = !paused; pause.textContent = paused ? 'Play animation' : 'Pause animation'; stage.classList.toggle('held', paused); if (!paused) ask(); });
  for (const [on, v] of [['pointerenter', true], ['focus', true], ['pointerleave', false], ['blur', false]]) get?.addEventListener(on, () => { bot.logo = v; });

  const STEPS = {
    wait: () => { if (bot.ready || !document.getElementById('robot') || clock > 6) { stage.classList.add('on'); go('rest'); } },
    rest: () => { if (clock < 1.1) return;
      const old = at('gone'); old.classList.add('jump'); fill(old); is(old, 'ready'); old.dataset.at = 'q3'; old.style.opacity = 0; void old.offsetWidth; old.classList.remove('jump');
      active = at('q0'); active.dataset.at = 'work'; at('q1').dataset.at = 'q0'; at('q2').dataset.at = 'q1'; old.dataset.at = 'q2'; old.style.opacity = ''; go('arrive'); },
    arrive: () => { if (clock > .75) { is(active, 'running'); bot.work = 1; go('run'); } },
    run: () => { if (clock > 3.3) { is(active, 'review'); bot.work = 0; go('review'); } },
    review: () => { if (clock > 3) approve(); },
    approve: () => { if (clock < .35) return; is(active, 'done'); active.querySelector('.task').classList.add('fresh'); bot.smile = 1; bot.pulse = 0; go('cheer'); },
    cheer: () => { if (clock < .7) return; at('d1').dataset.at = 'gone'; at('d0').dataset.at = 'd1'; active.dataset.at = 'd0'; go('settle'); },
    settle: () => { if (clock < 1.1) return; active.querySelector('.task').classList.remove('fresh'); bot.smile = 0; active = null; go('rest'); },
  };
  function ask() { if (!frame) frame = requestAnimationFrame(tick); }
  function tick(now) {
    frame = 0; const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (paused || !seen) { bot.focus = null; bot.smile = bot.work = 0; return; }
    clock += dt; STEPS[step]();
    if (active) { const r = active.querySelector('.task').getBoundingClientRect(); bot.focus = { x: (r.left + r.width / 2) / innerWidth * 2 - 1, y: 1 - (r.top + r.height / 2) / innerHeight * 2 }; } else bot.focus = null;
    ask();
  }
  new IntersectionObserver(([e]) => { seen = e.intersectionRatio > .25; if (seen) ask(); }, { threshold: [0, .25, .5] }).observe(stage);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ask(); });
  ask();
}
