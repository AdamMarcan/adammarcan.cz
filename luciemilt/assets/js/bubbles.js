/* Bubliny kyslíku — při příchodu na web stoupají od spodní hrany prohlížeče,
   kolébají se jako ve vodě a nahoře prasknou.
   Čisté <canvas>, bez knihoven. Respektuje prefers-reduced-motion.
   Bublinu jde myší (nebo prstem) prasknout – nad bublinou se kurzor změní
   na zaměřovač a prasknutí udělá „blup“ (Web Audio, bez zvukového souboru).
   Nastavení je v objektu CONFIG.                                          */
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const CONFIG = {
    duration: 7,        // jak dlouho (s) se rodí nové bubliny
    peakRate: 16,       // bublin za sekundu na začátku (pak plynule ubývá)
    minR: 2.5,          // nejmenší poloměr (px)
    maxR: 30,           // největší poloměr (px)
    streams: 3,         // počet „pramínků“ drobných bublinek z jednoho místa
    speed: .72,         // rychlost pohybu bublin (1 = původní; .72 ≈ 2× o 15 % pomaleji)
    hitPad: 5,          // o kolik px kolem bubliny jde ještě trefit
  };

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed', inset: '0', width: '100%', height: '100%',
    pointerEvents: 'none', zIndex: '60',
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const VANILLA = '245,236,213'; // béžová/vanilková z tlačítka (--beige #f5ecd5)

  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const rand = (a, b) => a + Math.random() * (b - a);
  // víc malých než velkých bublin
  const randR = () => CONFIG.minR + Math.pow(Math.random(), 2.4) * (CONFIG.maxR - CONFIG.minR);
  // na užších displejích trochu menší
  const scale = () => Math.min(1, Math.max(.6, W / 1200));

  const bubbles = [];
  const pops = [];

  // ---------- praskání bublin myší ----------
  const root = document.documentElement;
  let mouse = null;                                  // poslední pozice myši (clientX/Y)
  const onMove = (e) => { if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }; };
  const onLeave = () => { mouse = null; };
  // trefa: kousek přes okraj, malé bublinky mají větší „terč“, ať se dají chytit
  const hitTest = (x, y) => {
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (Math.hypot(x - b.x, y - b.y) <= Math.max(b.r + CONFIG.hitPad, 11)) return i;
    }
    return -1;
  };
  const setAim = (on) => root.classList.toggle('bubble-aim', on);

  let audio = null;
  function popSound(r) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime;
      const out = audio.createGain();
      out.gain.value = .5;
      out.connect(audio.destination);
      // „blup“: krátký tón, který rychle stoupne (menší bublina = vyšší)
      const f = 520 + (1 - Math.min(1, r / CONFIG.maxR)) * 700 + rand(-60, 60);
      const osc = audio.createOscillator();
      const g = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 2.6, t + .045);
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(.6, t + .004);
      g.gain.exponentialRampToValueAtTime(.0001, t + .08);
      osc.connect(g).connect(out);
      osc.start(t); osc.stop(t + .09);
      // cvaknutí blanky: velmi krátký šum s horní propustí
      const len = Math.round(audio.sampleRate * .02);
      const buf = audio.createBuffer(1, len, audio.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const noise = audio.createBufferSource();
      const hp = audio.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 2500;
      const ng = audio.createGain(); ng.gain.value = .25;
      noise.buffer = buf;
      noise.connect(hp).connect(ng).connect(out);
      noise.start(t);
    } catch { /* bez zvuku – nevadí */ }
  }

  // klik na bublinu ji praskne a nic pod ní se neotevře
  const onClick = (e) => {
    const i = hitTest(e.clientX, e.clientY);
    if (i < 0) return;
    e.preventDefault();
    e.stopPropagation();
    const [b] = bubbles.splice(i, 1);
    pop(b);
    popSound(b.r);
    setAim(false);
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  window.addEventListener('click', onClick, true);

  function spawn(x = rand(0, W), r = randR() * scale(), delay = 0) {
    bubbles.push({
      x0: x, x, y: H + r + 4 + delay * 60, r,
      vy: rand(10, 30),
      vMax: 80 + r * 7 + rand(-15, 15),         // větší stoupají rychleji
      amp: rand(3, 8) + r * rand(.25, .55),     // vlnění do stran
      freq: rand(1.1, 2.2) / (1 + r / 30),
      phase: rand(0, Math.PI * 2),
      drift: rand(-8, 8),                        // jemný posun do strany
      wob: rand(0, Math.PI * 2),
      popY: rand(.015, .22) * H,                 // kde praskne (u horní hrany)
      age: 0,
    });
  }

  function pop(b) {
    const drops = Array.from({ length: Math.round(4 + b.r / 3) }, () => {
      const a = rand(0, Math.PI * 2), s = rand(40, 110) * (0.6 + b.r / 30);
      return { x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, r: rand(.8, 1.8) };
    });
    pops.push({ x: b.x, y: b.y, r: b.r, t: 0, drops });
  }

  function drawBubble(b) {
    const sx = 1 + Math.sin(b.wob) * .06 * Math.min(1, b.r / 12);
    const sy = 1 / sx;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(sx, sy);
    // tělo — skoro průhledné, k okraji světlejší
    const g = ctx.createRadialGradient(-b.r * .25, -b.r * .3, b.r * .1, 0, 0, b.r);
    g.addColorStop(0, `rgba(${VANILLA},0.048)`);
    g.addColorStop(.75, `rgba(${VANILLA},0.128)`);
    g.addColorStop(1, `rgba(${VANILLA},0.4)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    // obrys
    ctx.lineWidth = Math.max(.8, b.r / 18);
    ctx.strokeStyle = `rgba(${VANILLA},0.72)`;
    ctx.stroke();
    // jemný stín spodní hrany (vínový nádech, aby byly vidět i na béžové)
    ctx.beginPath(); ctx.arc(0, 0, b.r, Math.PI * .15, Math.PI * .85);
    ctx.strokeStyle = 'rgba(87,10,12,0.14)';
    ctx.stroke();
    // odlesk
    if (b.r > 4) {
      ctx.beginPath();
      ctx.ellipse(-b.r * .38, -b.r * .42, b.r * .22, b.r * .12, -Math.PI / 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPop(p) {
    const k = p.t / .32;                          // 0..1 během 320 ms
    const ease = 1 - Math.pow(1 - Math.min(1, k), 3);
    if (k < 1) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1 + ease * .7), 0, Math.PI * 2);
      ctx.lineWidth = Math.max(.6, p.r / 20) * (1 - ease);
      ctx.strokeStyle = `rgba(${VANILLA},${.68 * (1 - ease)})`;
      ctx.setLineDash([p.r * .5, p.r * .35]);   // rozpadající se blanka
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const fade = Math.max(0, 1 - p.t / .55);
    ctx.fillStyle = `rgba(${VANILLA},${.76 * fade})`;
    for (const d of p.drops) {
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (0.5 + fade * .5), 0, Math.PI * 2); ctx.fill();
    }
  }

  // pramínky: drobné bublinky jedna za druhou z jednoho místa
  const streams = Array.from({ length: CONFIG.streams }, () => ({
    x: rand(.08, .92) * W, start: rand(.2, 2.5), left: Math.round(rand(6, 12)), next: 0,
  }));

  let t = 0, acc = 0, last = performance.now();

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now; t += dt;

    // rození nových bublin — na začátku hodně, pak ubývá
    if (t < CONFIG.duration) {
      const rate = CONFIG.peakRate * Math.exp(-t / (CONFIG.duration / 2.6)) + 1.2;
      acc += rate * dt;
      while (acc >= 1) { spawn(); acc -= 1; }
      for (const s of streams) {
        if (t > s.start && s.left > 0 && t > s.next) {
          spawn(s.x + rand(-3, 3), rand(2, 5) * scale());
          s.left--; s.next = t + rand(.12, .28);
        }
      }
    }

    ctx.clearRect(0, 0, W, H);

    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      const mdt = dt * CONFIG.speed;                     // zpomalený čas pro pohyb
      b.age += mdt;
      b.vy += (b.vMax - b.vy) * Math.min(1, mdt * 1.6);  // plynulé zrychlení na „terminální“ rychlost
      b.y -= b.vy * mdt;
      b.x0 += b.drift * mdt;
      b.x = b.x0 + Math.sin(b.age * b.freq * Math.PI + b.phase) * b.amp;
      b.wob += mdt * (6 + b.r / 4);
      if (b.y <= b.popY) { pop(b); bubbles.splice(i, 1); continue; }
      drawBubble(b);
    }

    // zaměřovač jen ve chvíli, kdy je myš opravdu nad bublinou
    setAim(Boolean(mouse) && hitTest(mouse.x, mouse.y) >= 0);

    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.t += dt;
      for (const d of p.drops) { d.vy += 160 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= .96; }
      if (p.t > .55) { pops.splice(i, 1); continue; }
      drawPop(p);
    }

    if (t < CONFIG.duration || bubbles.length || pops.length) {
      requestAnimationFrame(frame);
    } else {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('click', onClick, true);
      setAim(false);
      canvas.remove();
    }
  }

  // krátká pauza, ať se stránka nejdřív vykreslí
  setTimeout(() => { last = performance.now(); requestAnimationFrame(frame); }, 250);
})();
