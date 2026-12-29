(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("score-value");
  const bestEl = document.getElementById("best-value");
  const shieldFill = document.getElementById("shield-fill");
  const boostFill = document.getElementById("boost-fill");

  const startOverlay = document.getElementById("start-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const finalScoreEl = document.getElementById("final-score-value");
  const finalBestEl = document.getElementById("final-best-value");

  const startBtn = document.getElementById("start-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const restartBtn = document.getElementById("restart-btn");

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const TRACK_TOP = 64;
  const TRACK_BOTTOM = HEIGHT - 64;
  const TRACK_HEIGHT = TRACK_BOTTOM - TRACK_TOP;
  const STORAGE_KEY = "hovercraft_rush_best";

  const keys = new Set();
  let bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
  bestEl.textContent = bestScore;

  let state = "start"; // "start" | "playing" | "paused" | "gameover"
  let lastTime = 0;
  let score = 0;
  let worldSpeed = 280;
  let elapsed = 0;
  let shakeTime = 0;
  let spawnTimer = 0;
  let orbTimer = 0;

  const player = {
    x: 160,
    y: HEIGHT / 2,
    vx: 0,
    vy: 0,
    radius: 18,
    angle: 0,
    shield: 100,
    boost: 100,
    invuln: 0,
  };

  let obstacles = [];
  let orbs = [];
  let particles = [];
  let gridOffset = 0;

  // Parallax stars/lights for the outer futuristic background
  const bgStars = Array.from({ length: 48 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() < 0.5
      ? Math.random() * (TRACK_TOP - 8)
      : TRACK_BOTTOM + 8 + Math.random() * (HEIGHT - TRACK_BOTTOM - 8),
    r: 1 + Math.random() * 2,
    speed: 0.25 + Math.random() * 0.45,
    color: ["#38bdf8", "#a855f7", "#22d3ee", "#f472b6"][
      Math.floor(Math.random() * 4)
    ],
  }));

  function resetGame() {
    score = 0;
    worldSpeed = 280;
    elapsed = 0;
    shakeTime = 0;
    spawnTimer = 0.6;
    orbTimer = 0.9;

    player.x = WIDTH / 2;
    player.y = HEIGHT / 2;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    player.shield = 100;
    player.boost = 100;
    player.invuln = 0;

    obstacles = [];
    orbs = [];
    particles = [];
    updateHUD();
  }

  function setOverlay(mode) {
    startOverlay.classList.toggle("active", mode === "start");
    pauseOverlay.classList.toggle("active", mode === "paused");
    gameoverOverlay.classList.toggle("active", mode === "gameover");
  }

  function startGame() {
    resetGame();
    state = "playing";
    setOverlay(null);
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      setOverlay("paused");
    } else if (state === "paused") {
      state = "playing";
      setOverlay(null);
    }
  }

  function endGame() {
    state = "gameover";
    const rounded = Math.floor(score);
    if (rounded > bestScore) {
      bestScore = rounded;
      localStorage.setItem(STORAGE_KEY, String(bestScore));
    }
    finalScoreEl.textContent = rounded;
    finalBestEl.textContent = bestScore;
    bestEl.textContent = bestScore;
    setOverlay("gameover");
  }

  function spawnParticles(x, y, color, count, speed = 140) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 2 + Math.random() * 3.5,
        color,
      });
    }
  }

  function spawnObstacle() {
    const isMine = Math.random() < 0.55;
    if (isMine) {
      const r = 16 + Math.random() * 10;
      obstacles.push({
        type: "mine",
        x: WIDTH + r + 20,
        y: TRACK_TOP + 26 + Math.random() * (TRACK_HEIGHT - 52),
        r,
        vy: (Math.random() - 0.5) * 90,
        pulse: Math.random() * Math.PI * 2,
      });
    } else {
      const w = 28 + Math.random() * 24;
      const h = 70 + Math.random() * 80;
      obstacles.push({
        type: "barrier",
        x: WIDTH + w + 20,
        y: TRACK_TOP + 14 + Math.random() * (TRACK_HEIGHT - 28 - h),
        w,
        h,
      });
    }
  }

  function spawnOrb() {
    orbs.push({
      x: WIDTH + 30,
      y: TRACK_TOP + 28 + Math.random() * (TRACK_HEIGHT - 56),
      r: 11,
      kind: Math.random() < 0.35 ? "boost" : "score",
      phase: Math.random() * Math.PI * 2,
    });
  }

  function updateHUD() {
    scoreEl.textContent = Math.floor(score);
    shieldFill.style.width = `${Math.max(0, player.shield)}%`;
    boostFill.style.width = `${Math.max(0, player.boost)}%`;
  }

  function circleRectCollide(cx, cy, cr, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
  }

  function update(dt) {
    if (state !== "playing") return;

    elapsed += dt;
    worldSpeed = 280 + Math.min(340, elapsed * 9);

    const boosting =
      (keys.has("Space") || keys.has("ShiftLeft") || keys.has("ShiftRight")) &&
      player.boost > 2;

    const speedMult = boosting ? 1.55 : 1;
    const activeWorldSpeed = worldSpeed * speedMult;

    if (boosting) {
      player.boost = Math.max(0, player.boost - 38 * dt);
    } else {
      player.boost = Math.min(100, player.boost + 18 * dt);
    }

    // Player movement with hovercraft inertia
    let ax = 0;
    let ay = 0;
    if (keys.has("ArrowUp") || keys.has("KeyW")) ay -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) ay += 1;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) ax -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) ax += 1;

    const accel = boosting ? 1500 : 1150;
    player.vx += ax * accel * dt;
    player.vy += ay * accel * dt;

    // Hover damping
    const damping = Math.pow(0.06, dt);
    player.vx *= damping;
    player.vy *= damping;

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep inside track boundaries
    const padX = 26;
    const padY = 22;
    if (player.x < padX) {
      player.x = padX;
      player.vx = Math.max(0, player.vx);
    } else if (player.x > WIDTH - padX) {
      player.x = WIDTH - padX;
      player.vx = Math.min(0, player.vx);
    }
    if (player.y < TRACK_TOP + padY) {
      player.y = TRACK_TOP + padY;
      player.vy = Math.max(0, player.vy);
    } else if (player.y > TRACK_BOTTOM - padY) {
      player.y = TRACK_BOTTOM - padY;
      player.vy = Math.min(0, player.vy);
    }

    player.angle = Math.max(-0.35, Math.min(0.35, player.vy * 0.0011));
    if (player.invuln > 0) player.invuln -= dt;
    if (shakeTime > 0) shakeTime -= dt;

    // Thruster exhaust
    particles.push({
      x: player.x - 18,
      y: player.y + (Math.random() - 0.5) * 8,
      vx: -activeWorldSpeed * 0.65 - Math.random() * 60,
      vy: (Math.random() - 0.5) * 40,
      life: 0.22,
      maxLife: 0.22,
      size: boosting ? 5 : 3.2,
      color: boosting ? "#fbbf24" : "#38bdf8",
    });

    // Scroll grid & outer background stars
    gridOffset = (gridOffset + activeWorldSpeed * dt) % 96;
    for (const s of bgStars) {
      s.x -= activeWorldSpeed * s.speed * dt;
      if (s.x < -10) s.x = WIDTH + 10;
    }

    // Spawn obstacles & orbs
    spawnTimer -= dt * speedMult;
    if (spawnTimer <= 0) {
      spawnObstacle();
      spawnTimer = Math.max(0.42, 1.15 - elapsed * 0.012);
    }

    orbTimer -= dt;
    if (orbTimer <= 0) {
      spawnOrb();
      orbTimer = 1.1 + Math.random() * 0.9;
    }

    // Update obstacles
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.x -= activeWorldSpeed * dt;
      if (o.type === "mine") {
        o.y += o.vy * dt;
        o.pulse += dt * 5;
        if (o.y < TRACK_TOP + 22 || o.y > TRACK_BOTTOM - 22) o.vy *= -1;
      }

      let hit = false;
      if (o.type === "mine") {
        const dx = player.x - o.x;
        const dy = player.y - o.y;
        hit = dx * dx + dy * dy < (player.radius + o.r) * (player.radius + o.r);
      } else {
        hit = circleRectCollide(
          player.x,
          player.y,
          player.radius,
          o.x,
          o.y,
          o.w,
          o.h
        );
      }

      if (hit && player.invuln <= 0) {
        player.shield -= 34;
        player.invuln = 0.8;
        shakeTime = 0.25;
        spawnParticles(player.x, player.y, "#f43f5e", 18, 220);
        obstacles.splice(i, 1);
        if (player.shield <= 0) {
          player.shield = 0;
          updateHUD();
          endGame();
          return;
        }
        continue;
      }

      if (o.x < -120) obstacles.splice(i, 1);
    }

    // Update orbs
    for (let i = orbs.length - 1; i >= 0; i--) {
      const orb = orbs[i];
      orb.x -= activeWorldSpeed * 0.9 * dt;
      orb.phase += dt * 4;

      const dx = player.x - orb.x;
      const dy = player.y - orb.y;
      if (dx * dx + dy * dy < (player.radius + orb.r) * (player.radius + orb.r)) {
        if (orb.kind === "boost") {
          player.boost = Math.min(100, player.boost + 35);
          score += 50;
          spawnParticles(orb.x, orb.y, "#fbbf24", 12, 160);
        } else {
          score += 120;
          spawnParticles(orb.x, orb.y, "#34d399", 12, 160);
        }
        orbs.splice(i, 1);
        continue;
      }

      if (orb.x < -40) orbs.splice(i, 1);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    score += dt * 25 * speedMult;
    updateHUD();
  }

  function drawBackground() {
    // 1. Attractive outer futuristic background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    bgGrad.addColorStop(0, "#090d1f");
    bgGrad.addColorStop(0.5, "#050711");
    bgGrad.addColorStop(1, "#0b0920");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Distant ambient neon bokeh / stars outside the track
    for (const s of bgStars) {
      ctx.save();
      ctx.fillStyle = s.color;
      ctx.globalAlpha = 0.65;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Dark racing track road surface
    const roadGrad = ctx.createLinearGradient(0, TRACK_TOP, 0, TRACK_BOTTOM);
    roadGrad.addColorStop(0, "#0c1220");
    roadGrad.addColorStop(0.5, "#111827");
    roadGrad.addColorStop(1, "#0c1220");
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, TRACK_TOP, WIDTH, TRACK_HEIGHT);

    // Subtle longitudinal cyber-grid on the road surface
    ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
    ctx.lineWidth = 1;
    for (let x = -gridOffset; x < WIDTH; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, TRACK_TOP);
      ctx.lineTo(x, TRACK_BOTTOM);
      ctx.stroke();
    }

    // Dashed lane dividers
    ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
    ctx.lineWidth = 2;
    ctx.setLineDash([28, 28]);
    ctx.lineDashOffset = gridOffset;
    for (let i = 1; i <= 2; i++) {
      const laneY = TRACK_TOP + (TRACK_HEIGHT / 3) * i;
      ctx.beginPath();
      ctx.moveTo(0, laneY);
      ctx.lineTo(WIDTH, laneY);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 3. Side boundaries & colourful neon lights
    const lightColors = ["#22d3ee", "#a855f7", "#f43f5e", "#fbbf24"];
    const segmentW = 48;

    // Glowing side rails
    ctx.save();
    ctx.fillStyle = "#0ea5e9";
    ctx.shadowColor = "#0ea5e9";
    ctx.shadowBlur = 12;
    ctx.fillRect(0, TRACK_TOP - 3, WIDTH, 4);

    ctx.fillStyle = "#d946ef";
    ctx.shadowColor = "#d946ef";
    ctx.shadowBlur = 12;
    ctx.fillRect(0, TRACK_BOTTOM - 1, WIDTH, 4);
    ctx.restore();

    // Alternating colourful trackside light pylons
    let idx = 0;
    for (let x = -gridOffset; x < WIDTH + segmentW; x += segmentW) {
      const color = lightColors[idx % lightColors.length];
      idx++;

      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;

      // Top boundary light
      ctx.fillRect(x + 12, TRACK_TOP - 9, 18, 5);
      // Bottom boundary light
      ctx.fillRect(x + 12, TRACK_BOTTOM + 4, 18, 5);
      ctx.restore();
    }
  }

  function drawPlayer() {
    if (player.invuln > 0 && Math.floor(player.invuln * 16) % 2 === 0) return;

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);

    const pulse = 0.85 + Math.sin(elapsed * 8) * 0.15;

    // 1. Glowing hover pads (4 corner energy thrusters)
    const pads = [
      { x: 10, y: -15 },
      { x: 10, y: 15 },
      { x: -14, y: -16 },
      { x: -14, y: 16 },
    ];
    for (const pad of pads) {
      ctx.save();
      ctx.fillStyle = "rgba(34, 211, 238, 0.25)";
      ctx.shadowColor = "#22d3ee";
      ctx.shadowBlur = 16 * pulse;
      ctx.beginPath();
      ctx.ellipse(pad.x, pad.y, 7, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#67e8f9";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(pad.x, pad.y, 5, 3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Rear dual thruster glow
    ctx.save();
    ctx.fillStyle = "#f59e0b";
    ctx.shadowColor = "#fbbf24";
    ctx.shadowBlur = 14;
    ctx.fillRect(-23, -8, 5, 5);
    ctx.fillRect(-23, 3, 5, 5);
    ctx.restore();

    // 3. Futuristic main body & swept wings
    const hullGrad = ctx.createLinearGradient(-22, 0, 28, 0);
    hullGrad.addColorStop(0, "#0284c7");
    hullGrad.addColorStop(0.55, "#38bdf8");
    hullGrad.addColorStop(1, "#e0f2fe");

    ctx.save();
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 18;
    ctx.fillStyle = hullGrad;
    ctx.strokeStyle = "#bae6fd";
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.moveTo(28, 0);       // Sharp front nose
    ctx.lineTo(8, -10);
    ctx.lineTo(-10, -18);    // Left wingtip
    ctx.lineTo(-20, -14);
    ctx.lineTo(-16, -5);
    ctx.lineTo(-20, 0);
    ctx.lineTo(-16, 5);
    ctx.lineTo(-20, 14);
    ctx.lineTo(-10, 18);     // Right wingtip
    ctx.lineTo(8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 4. Center spine & clear front nose light
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -5);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();

    // Glowing cockpit canopy
    ctx.save();
    ctx.fillStyle = "#67e8f9";
    ctx.shadowColor = "#22d3ee";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(3, 0, 9, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bright front direction beacon
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(25, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (shakeTime > 0) {
      const mag = shakeTime * 22;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    drawBackground();

    // Orbs
    for (const orb of orbs) {
      const pulse = 1 + Math.sin(orb.phase) * 0.15;
      ctx.save();
      ctx.fillStyle = orb.kind === "boost" ? "#fbbf24" : "#34d399";
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.r * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Obstacles
    for (const o of obstacles) {
      ctx.save();
      if (o.type === "mine") {
        ctx.fillStyle = "#f43f5e";
        ctx.shadowColor = "#f43f5e";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffe4e6";
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#1e293b";
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "#f97316";
        ctx.shadowBlur = 10;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
      }
      ctx.restore();
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawPlayer();
    ctx.restore();
  }

  function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
      return;
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  startBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", togglePause);
  restartBtn.addEventListener("click", startGame);

  // Start render loop
  resetGame();
  requestAnimationFrame(gameLoop);
})();
