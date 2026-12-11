(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* =========================================================
     Background music — a small original music-box tune,
     generated live with WebAudio (no audio files needed).
     ========================================================= */
  const Music = (() => {
    let ctx, master, bus, timer = null, step = 0, nextTime = 0, playing = false;
    const bpm = 80, eighth = 60 / bpm / 2;
    const _ = null;
    // 8 bars × 8 eighth-notes (MIDI numbers)
    const mel = [
      76, _, 79, 84, 79, _, 76, 74,
      72, _, 76, 81, 79, _, 76, _,
      77, _, 81, 84, 81, _, 79, 77,
      74, _, 79, 83, 81, 79, 74, _,
      76, 79, 84, _, 83, 84, 79, _,
      81, _, 79, 76, 72, _, 76, 79,
      77, 76, 74, _, 72, 74, 77, 81,
      79, _, 74, 71, 72, _, _, _
    ];
    const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]; // C Am F G
    const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

    function ensure() {
      if (ctx) return ctx;
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0;
      // soft echo for a dreamy feel
      const delay = ctx.createDelay(); delay.delayTime.value = eighth * 3;
      const fb = ctx.createGain(); fb.gain.value = .28;
      const wet = ctx.createGain(); wet.gain.value = .22;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
      bus = ctx.createGain();
      bus.connect(lp); lp.connect(master);
      bus.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(master);
      master.connect(ctx.destination);
      return ctx;
    }
    function bell(t, m, vol, dur) {
      [[1, vol], [2, vol * .18], [3.01, vol * .06]].forEach(([mult, v]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = mtof(m) * mult;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + .008);
        g.gain.exponentialRampToValueAtTime(.0001, t + dur / mult);
        o.connect(g).connect(bus); o.start(t); o.stop(t + dur + .05);
      });
    }
    function pad(t, notes, dur) {
      notes.forEach(m => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = mtof(m - 12);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(.035, t + .6);
        g.gain.linearRampToValueAtTime(.025, t + dur * .7);
        g.gain.linearRampToValueAtTime(0, t + dur + .3);
        o.connect(g).connect(bus); o.start(t); o.stop(t + dur + .4);
      });
    }
    function schedule() {
      while (nextTime < ctx.currentTime + .3) {
        const bar = Math.floor(step / 8) % 8, i = step % 8, n = mel[bar * 8 + i];
        if (n) bell(nextTime, n, .14, 1.8);
        if (i === 0) { pad(nextTime, chords[bar % 4], eighth * 8); bell(nextTime, chords[bar % 4][0] - 24, .1, 2.2); }
        if (i === 4) bell(nextTime, chords[bar % 4][2] - 24, .07, 1.6);
        step = (step + 1) % 64; nextTime += eighth;
      }
    }
    return {
      get ctx() { return ensure(); },
      get playing() { return playing; },
      start() {
        try {
          ensure(); ctx.resume();
          if (playing) return; playing = true;
          nextTime = ctx.currentTime + .1;
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
          master.gain.linearRampToValueAtTime(.55, ctx.currentTime + 2);
          timer = setInterval(schedule, 60); schedule();
        } catch (e) { /* audio not available */ }
      },
      stop() {
        if (!playing) return; playing = false;
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0, ctx.currentTime + .6);
        clearInterval(timer); timer = null;
      },
      chime(notes = [79, 83, 86, 91], gap = .1) {
        try {
          ensure(); ctx.resume();
          const t0 = ctx.currentTime;
          const g = ctx.createGain(); g.gain.value = 1.4; g.connect(ctx.destination);
          notes.forEach((m, i) => {
            const o = ctx.createOscillator(), e = ctx.createGain();
            o.type = 'sine'; o.frequency.value = mtof(m);
            e.gain.setValueAtTime(0, t0 + i * gap);
            e.gain.linearRampToValueAtTime(.1, t0 + i * gap + .01);
            e.gain.exponentialRampToValueAtTime(.0001, t0 + i * gap + 1.4);
            o.connect(e).connect(g); o.start(t0 + i * gap); o.stop(t0 + i * gap + 1.5);
          });
        } catch (e) { /* ignore */ }
      }
    };
  })();

  const musicBtn = $('#musicBtn');
  musicBtn.addEventListener('click', () => {
    if (Music.playing) { Music.stop(); musicBtn.setAttribute('aria-pressed', 'false'); musicBtn.setAttribute('aria-label', 'Хөгжим асаах'); }
    else { Music.start(); musicBtn.setAttribute('aria-pressed', 'true'); musicBtn.setAttribute('aria-label', 'Хөгжим унтраах'); }
  });
  let resumeOnShow = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && Music.playing) { resumeOnShow = true; Music.stop(); }
    else if (!document.hidden && resumeOnShow) { resumeOnShow = false; Music.start(); }
  });

  /* ---------- Confetti ---------- */
  const cc = $('#confetti'), cx = cc.getContext('2d');
  let bits = [], confettiRunning = false;
  const colors = ['#d9778a', '#b4475f', '#c9a15b', '#f3d3d3', '#2f4a3a', '#ffffff', '#e6c27f'];
  function sizeCanvas(c) { const d = devicePixelRatio || 1; c.width = innerWidth * d; c.height = innerHeight * d; c.getContext('2d').setTransform(d, 0, 0, d, 0, 0); }
  function burst(x, y, n = 160) {
    if (reduce) return;
    const born = performance.now();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 4 + Math.random() * 10;
      bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 6, w: 6 + Math.random() * 6, h: 8 + Math.random() * 8,
        r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: colors[i % colors.length], t: 0, born, heart: Math.random() < .25 });
    }
    if (!confettiRunning) { confettiRunning = true; requestAnimationFrame(drawConfetti); }
  }
  function heartPath(ctx, s) {
    ctx.beginPath(); ctx.moveTo(0, s * .3);
    ctx.bezierCurveTo(0, 0, -s * .5, 0, -s * .5, s * .3);
    ctx.bezierCurveTo(-s * .5, s * .6, 0, s * .8, 0, s);
    ctx.bezierCurveTo(0, s * .8, s * .5, s * .6, s * .5, s * .3);
    ctx.bezierCurveTo(s * .5, 0, 0, 0, 0, s * .3); ctx.fill();
  }
  function drawConfetti() {
    const now = performance.now();
    cx.clearRect(0, 0, innerWidth, innerHeight);
    bits = bits.filter(b => now - b.born < 4200 && b.y < innerHeight + 40);
    for (const b of bits) {
      b.t++; b.vy += .22; b.vx *= .99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      cx.save(); cx.translate(b.x, b.y); cx.rotate(b.r); cx.fillStyle = b.c;
      cx.globalAlpha = Math.max(0, 1 - (now - b.born) / 4200);
      if (b.heart) heartPath(cx, b.w * 1.6); else cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.t * .1)));
      cx.restore();
    }
    if (bits.length) requestAnimationFrame(drawConfetti); else { confettiRunning = false; cx.clearRect(0, 0, innerWidth, innerHeight); }
  }

  /* ---------- Falling petals ---------- */
  const pc = $('#petals'), px = pc.getContext('2d');
  const petals = [];
  function makePetal(initial) {
    return { x: Math.random() * innerWidth, y: initial ? Math.random() * innerHeight : -30,
      s: 7 + Math.random() * 9, vy: .35 + Math.random() * .7, sway: Math.random() * Math.PI * 2,
      sw: .5 + Math.random() * 1.2, r: Math.random() * Math.PI, vr: (Math.random() - .5) * .02,
      c: Math.random() < .7 ? 'rgba(217,119,138,' : 'rgba(201,161,91,', a: .18 + Math.random() * .3 };
  }
  function petalLoop() {
    px.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of petals) {
      p.sway += .012; p.y += p.vy; p.x += Math.sin(p.sway) * p.sw * .5; p.r += p.vr;
      if (p.y > innerHeight + 30) Object.assign(p, makePetal(false));
      px.save(); px.translate(p.x, p.y); px.rotate(p.r);
      px.fillStyle = p.c + p.a + ')';
      px.beginPath(); px.ellipse(0, 0, p.s, p.s * .55, 0, 0, Math.PI * 2); px.fill();
      px.restore();
    }
    requestAnimationFrame(petalLoop);
  }
  function resize() { sizeCanvas(cc); sizeCanvas(pc); }
  addEventListener('resize', resize); resize();
  if (!reduce) {
    const n = innerWidth < 700 ? 14 : 26;
    for (let i = 0; i < n; i++) petals.push(makePetal(true));
    requestAnimationFrame(petalLoop);
  }

  /* ---------- Gate / open gift ---------- */
  const gate = $('#gate'), gift = $('#openGift'), nav = $('#nav');
  gift.addEventListener('click', () => {
    if (gift.classList.contains('open')) return;
    gift.classList.add('open');
    Music.chime();
    setTimeout(() => Music.start(), 700);
    musicBtn.hidden = false;
    const r = gift.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 3, 220);
    setTimeout(() => {
      gate.classList.add('gone');
      document.body.classList.remove('locked');
      nav.classList.add('show');
      $$('.hero .reveal').forEach(el => el.classList.add('in'));
    }, 900);
    setTimeout(() => gate.remove(), 2000);
  });

  /* ---------- Reveal on scroll ---------- */
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      if (e.target.closest('.hero') && document.body.classList.contains('locked')) return;
      e.target.classList.add('in'); io.unobserve(e.target);
    });
  }, { threshold: .15, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach(el => io.observe(el));

  /* ---------- Hero polaroid parallax ---------- */
  if (!reduce && matchMedia('(pointer: fine)').matches) {
    const pols = $$('.polaroid');
    addEventListener('mousemove', e => {
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      pols.forEach(p => {
        const d = +p.dataset.depth;
        p.style.setProperty('--mx', x * d + 'px');
        p.style.setProperty('--my', y * d + 'px');
      });
    });
  }

  /* ---------- Slideshow (Ken Burns) ---------- */
  const slides = $$('.slide'), dotsWrap = $('#dots'), bar = $('#slideBar'), stage = $('#stage');
  const DUR = 5200;
  let cur = -1, slideTimer = null, stageVisible = false;
  slides.forEach((s, i) => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', `${i + 1}-р зураг`);
    b.addEventListener('click', () => go(i));
    dotsWrap.appendChild(b);
  });
  const dots = $$('button', dotsWrap);
  function go(i) {
    i = (i + slides.length) % slides.length;
    if (cur >= 0) { slides[cur].classList.remove('active'); dots[cur].classList.remove('on'); }
    cur = i; slides[cur].classList.add('active'); dots[cur].classList.add('on');
    bar.classList.remove('run'); void bar.offsetWidth;
    bar.style.setProperty('--dur', DUR + 'ms'); bar.classList.add('run');
    clearTimeout(slideTimer);
    if (stageVisible) slideTimer = setTimeout(() => go(cur + 1), DUR);
  }
  $('#prevSlide').addEventListener('click', () => go(cur - 1));
  $('#nextSlide').addEventListener('click', () => go(cur + 1));
  let tsx = null;
  stage.addEventListener('touchstart', e => { tsx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (tsx === null) return; const dx = e.changedTouches[0].clientX - tsx;
    if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1)); tsx = null;
  });
  go(0);
  new IntersectionObserver(([e]) => {
    stageVisible = e.isIntersecting;
    clearTimeout(slideTimer);
    if (stageVisible) go(cur);
  }, { threshold: .35 }).observe(stage);

  /* ---------- Photo strips: 3D coverflow river ----------
     JS-driven endless loop. Tiles swell and turn toward the
     viewer near the centre, ride a gentle wave, speed up while
     the page scrolls, slow on hover, and can be dragged. */
  const tiles = $$('.tile'); // originals, used by lightbox
  const strips = $$('.strip').map(strip => ({
    strip, track: $('.strip-track', strip), originals: [...$('.strip-track', strip).children],
    dir: strip.dataset.dir === 'right' ? 1 : -1, x: 0, setW: 0, items: [],
    hover: 0, drag: null, fling: 0, moved: false, visible: false, intro: 0
  }));
  function buildStrip(s) {
    [...s.track.children].forEach(c => { if (!s.originals.includes(c)) c.remove(); });
    const gap = parseFloat(getComputedStyle(s.track).columnGap) || 0;
    s.setW = s.track.getBoundingClientRect().width + gap;
    const copies = Math.max(1, Math.ceil((innerWidth * 1.2 + s.setW) / s.setW));
    for (let i = 0; i < copies; i++) s.originals.forEach(o => {
      const k = o.cloneNode(true); k.setAttribute('aria-hidden', 'true'); k.tabIndex = -1; s.track.appendChild(k);
    });
    s.items = [...s.track.children].map((el, i) => ({ el, left: el.offsetLeft, w: el.offsetWidth, i }));
    if (s.dir > 0 && s.x === 0) s.x = -s.setW;
  }
  strips.forEach(buildStrip);
  let rebuildT;
  addEventListener('resize', () => { clearTimeout(rebuildT); rebuildT = setTimeout(() => strips.forEach(buildStrip), 200); });

  // page-scroll speed feeds the river
  let lastSY = scrollY, scrollBoost = 0;
  addEventListener('scroll', () => { scrollBoost = Math.min(900, scrollBoost + Math.abs(scrollY - lastSY) * 4); lastSY = scrollY; }, { passive: true });

  const sio2 = new IntersectionObserver(es => es.forEach(e => {
    const s = strips.find(o => o.strip === e.target); s.visible = e.isIntersecting;
  }), { rootMargin: '100px 0px' });
  strips.forEach(s => {
    sio2.observe(s.strip);
    s.strip.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') s.hoverT = 1; });
    s.strip.addEventListener('pointerleave', () => { s.hoverT = 0; });
    s.strip.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      s.drag = { sx: e.clientX, x0: s.x, lx: e.clientX, lt: performance.now(), v: 0 };
      s.moved = false; s.fling = 0;
    });
  });
  addEventListener('pointermove', e => {
    strips.forEach(s => {
      if (!s.drag) return;
      const d = s.drag, now = performance.now();
      if (Math.abs(e.clientX - d.sx) > 6) { s.moved = true; s.strip.classList.add('dragging'); }
      s.x = d.x0 + (e.clientX - d.sx);
      d.v = (e.clientX - d.lx) / Math.max(1, now - d.lt) * 1000; d.lx = e.clientX; d.lt = now;
    });
  });
  addEventListener('pointerup', () => strips.forEach(s => {
    if (!s.drag) return;
    s.fling = Math.max(-2500, Math.min(2500, s.drag.v));
    s.drag = null; s.strip.classList.remove('dragging');
    setTimeout(() => { s.moved = false; }, 0); // after the click event
  }));
  // a drag must not open the lightbox
  strips.forEach(s => s.strip.addEventListener('click', e => { if (s.moved) { e.stopPropagation(); e.preventDefault(); } }, true));

  const BASE = 46; // px per second
  let lastT = performance.now();
  function riverLoop(now) {
    const dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
    const t = now / 1000, vw = innerWidth, half = vw / 2;
    scrollBoost *= Math.pow(.04, dt);
    for (const s of strips) {
      s.hover += ((s.hoverT || 0) - s.hover) * Math.min(1, dt * 4);
      if (!s.drag) {
        const auto = s.dir * (BASE + scrollBoost) * (1 - .85 * s.hover);
        s.x += (auto + s.fling) * dt;
        s.fling *= Math.pow(.02, dt);
      }
      while (s.x <= -s.setW) { s.x += s.setW; if (s.drag) s.drag.x0 += s.setW; }
      while (s.x > 0) { s.x -= s.setW; if (s.drag) s.drag.x0 -= s.setW; }
      s.track.style.transform = `translate3d(${s.x}px,0,0)`;
      if (!s.visible || reduce) continue;
      if (s.intro < 1) s.intro = Math.min(1, s.intro + dt * .8);
      const left0 = s.strip.getBoundingClientRect().left;
      for (const it of s.items) {
        const cx = left0 + it.left + it.w / 2 + s.x;
        if (cx < -it.w || cx > vw + it.w) continue;
        const n = Math.max(-1.3, Math.min(1.3, (cx - half) / half));
        const a = 1 - Math.min(1, Math.abs(n));
        const ease = a * a * (3 - 2 * a);
        // staggered entrance: tiles rise in one after another
        const local = Math.max(0, Math.min(1, s.intro * 2.2 - (cx / vw) * 1.2));
        const inE = 1 - Math.pow(1 - local, 3);
        const wave = Math.sin(cx * .007 + t * 1.3 + (s.dir > 0 ? 1.6 : 0)) * 12;
        const ty = wave + (1 - inE) * 120;
        const rz = Math.sin(cx * .004 + t * .9) * 2.2 * (1 - ease * .6);
        it.el.style.transform =
          `translateY(${ty.toFixed(1)}px) translateZ(${(ease * 70).toFixed(1)}px) rotateY(${(-n * 24).toFixed(2)}deg) rotate(${rz.toFixed(2)}deg) scale(${(.84 + .26 * ease).toFixed(3)})`;
        it.el.style.opacity = inE.toFixed(3);
        it.el.style.filter = `saturate(${(.7 + .4 * ease).toFixed(2)}) brightness(${(.86 + .14 * ease).toFixed(2)})`;
        it.el.style.zIndex = Math.round(ease * 10);
      }
    }
    requestAnimationFrame(riverLoop);
  }
  requestAnimationFrame(riverLoop);

  /* ---------- Lightbox ---------- */
  const lb = $('#lightbox'), lbImg = $('#lbImg'), lbCap = $('#lbCap');
  let idx = 0, lastFocus;
  function show(i) {
    idx = (i + tiles.length) % tiles.length;
    const img = $('img', tiles[idx]);
    lbImg.src = img.src; lbImg.alt = img.alt; lbCap.textContent = `${img.alt} · ${idx + 1}/${tiles.length}`;
  }
  function openLb(i) {
    lastFocus = document.activeElement; show(i);
    lb.hidden = false; requestAnimationFrame(() => lb.classList.add('show'));
    document.body.style.overflow = 'hidden'; $('#lbClose').focus();
  }
  function closeLb() {
    lb.classList.remove('show'); document.body.style.overflow = '';
    setTimeout(() => { lb.hidden = true; }, 350); lastFocus && lastFocus.focus();
  }
  $$('.tile').forEach(t => {
    const src = $('img', t).getAttribute('src');
    t.addEventListener('click', () => openLb(tiles.findIndex(o => $('img', o).getAttribute('src') === src)));
  });
  $('#lbClose').addEventListener('click', closeLb);
  $('#lbPrev').addEventListener('click', () => show(idx - 1));
  $('#lbNext').addEventListener('click', () => show(idx + 1));
  lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
  addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLb();
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === 'ArrowRight') show(idx + 1);
  });
  let sx = null;
  lb.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
    sx = null;
  });

  /* ---------- Scratch card ---------- */
  const card = $('#scratchCard'), cv = $('#scratchCanvas'), sc = cv.getContext('2d', { willReadFrequently: true });
  const hint = $('#scratchHint');
  let scratched = false, done = false, drawing = false, last = null, moves = 0;

  function paintFoil() {
    if (done || scratched) return;
    const r = card.getBoundingClientRect(), d = devicePixelRatio || 1;
    cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
    sc.setTransform(d, 0, 0, d, 0, 0);
    const w = r.width, h = r.height;
    sc.globalCompositeOperation = 'source-over';
    const g = sc.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#b8893f'); g.addColorStop(.25, '#e9cf8f'); g.addColorStop(.5, '#c9a15b');
    g.addColorStop(.75, '#f1dca6'); g.addColorStop(1, '#a87a35');
    sc.fillStyle = g; sc.fillRect(0, 0, w, h);
    // glitter
    for (let i = 0; i < w * h / 90; i++) {
      sc.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.35)' : 'rgba(120,80,30,.18)';
      sc.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }
    // little sparkles
    sc.fillStyle = 'rgba(255,255,255,.75)'; sc.font = '18px serif';
    for (let i = 0; i < 14; i++) sc.fillText('✦', Math.random() * w, Math.random() * h);
    // label
    sc.textAlign = 'center'; sc.textBaseline = 'middle';
    sc.fillStyle = '#5b1f2e';
    sc.font = `${Math.min(56, w / 9)}px "Marck Script", cursive`;
    sc.fillText('Энд хусаарай', w / 2, h / 2 - 18);
    sc.font = '600 13px Manrope, sans-serif';
    sc.fillStyle = 'rgba(91,31,46,.75)';
    sc.fillText('Т А Н Д   З О Р И У Л С А Н   З А Х И А', w / 2, h / 2 + 30);
  }
  paintFoil();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(paintFoil);
  addEventListener('resize', () => paintFoil());

  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function scratchTo(p) {
    sc.globalCompositeOperation = 'destination-out';
    sc.lineWidth = 46; sc.lineCap = 'round'; sc.lineJoin = 'round';
    sc.beginPath(); sc.moveTo(last.x, last.y); sc.lineTo(p.x, p.y); sc.stroke();
    sc.beginPath(); sc.arc(p.x, p.y, 23, 0, Math.PI * 2); sc.fill();
    last = p;
  }
  function cleared() {
    const data = sc.getImageData(0, 0, cv.width, cv.height).data;
    let clear = 0, total = 0;
    for (let i = 3; i < data.length; i += 4 * 24) { total++; if (data[i] < 40) clear++; }
    return clear / total;
  }
  function finish() {
    if (done) return; done = true;
    card.classList.add('done'); hint.classList.add('hide');
    const r = card.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 3, 220);
    Music.chime([84, 88, 91, 96], .12);
  }
  cv.addEventListener('pointerdown', e => {
    if (done) return;
    drawing = true; scratched = true; hint.classList.add('hide');
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    last = pos(e); scratchTo(last);
  });
  cv.addEventListener('pointermove', e => {
    if (!drawing) return;
    scratchTo(pos(e));
    if (++moves % 12 === 0 && cleared() > .5) finish();
  });
  const end = () => { if (!drawing) return; drawing = false; if (cleared() > .5) finish(); };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  $('#revealAll').addEventListener('click', finish);
})();
