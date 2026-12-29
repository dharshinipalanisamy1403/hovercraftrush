(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const levelEl = document.getElementById("level-value");
  const scoreEl = document.getElementById("score-value");
  const distanceEl = document.getElementById("distance-value");
  const timerEl = document.getElementById("timer-value");
  const statusEl = document.getElementById("status-value");
  const bestEl = document.getElementById("best-value");
  const shieldFill = document.getElementById("shield-fill");
  const boostFill = document.getElementById("boost-fill");

  const startOverlay = document.getElementById("start-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const levelCompleteOverlay = document.getElementById("levelcomplete-overlay");
  const gameCompleteOverlay = document.getElementById("gamecomplete-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const completeLevelEl = document.getElementById("complete-level-value");
  const completeScoreEl = document.getElementById("complete-score-value");
  const winScoreEl = document.getElementById("win-score-value");
  const winBestEl = document.getElementById("win-best-value");
  const finalScoreEl = document.getElementById("final-score-value");
  const finalBestEl = document.getElementById("final-best-value");

  const startBtn = document.getElementById("start-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const restartPauseBtn = document.getElementById("restart-pause-btn");
  const nextLevelBtn = document.getElementById("next-level-btn");
  const playAgainBtn = document.getElementById("play-again-btn");
  const restartBtn = document.getElementById("restart-btn");
  const btnLeft = document.getElementById("btn-left");
  const btnRight = document.getElementById("btn-right");
  const soundBtn = document.getElementById("sound-btn");
  const menuSoundBtn = document.getElementById("menu-sound-btn");
  const instructionsBtn = document.getElementById("instructions-btn");
  const instructionsPanel = document.getElementById("instructions-panel");

  // Web Audio API Sound Effects
  let soundEnabled = true;
  let audioCtx = null;
  let lastMoveSound = 0;

  function getAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "sine", volume = 0.12, endFreq = null) {
    if (!soundEnabled) return;
    const ctxAudio = getAudioCtx();
    if (!ctxAudio) return;

    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctxAudio.currentTime);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, ctxAudio.currentTime + duration);
    }

    gain.gain.setValueAtTime(volume, ctxAudio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctxAudio.currentTime + duration);

    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start();
    osc.stop(ctxAudio.currentTime + duration);
  }

  const sfx = {
    move() {
      const now = performance.now();
      if (now - lastMoveSound < 110) return;
      lastMoveSound = now;
      playTone(140, 0.08, "triangle", 0.04, 180);
    },
    pass() {
      playTone(440, 0.07, "sine", 0.07, 560);
    },
    bonus() {
      playTone(587, 0.09, "sine", 0.1, 880);
      setTimeout(() => playTone(880, 0.12, "triangle", 0.1, 1175), 60);
    },
    collision() {
      playTone(160, 0.22, "sawtooth", 0.16, 45);
    },
    levelComplete() {
      playTone(523, 0.12, "triangle", 0.12);
      setTimeout(() => playTone(659, 0.12, "triangle", 0.12), 110);
      setTimeout(() => playTone(784, 0.22, "triangle", 0.14), 220);
    },
    gameOver() {
      playTone(300, 0.18, "sawtooth", 0.12, 180);
      setTimeout(() => playTone(180, 0.3, "sawtooth", 0.12, 85), 160);
    },
  };

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  let laneWidth = 420;
  let laneLeft = (WIDTH - laneWidth) / 2;
  let laneRight = laneLeft + laneWidth;
  const MAX_COLLISIONS = 3;
  const MAX_LEVELS = 3;
  const STORAGE_KEY = "hovercraft_rush_best";

  function updateLaneDimensions() {
    laneWidth = level === 1 ? 420 : Math.max(260, 420 - (level - 1) * 90);
    laneLeft = (WIDTH - laneWidth) / 2;
    laneRight = laneLeft + laneWidth;
  }

  const keys = new Set();
  let bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
  bestEl.textContent = bestScore;

  let state = "start"; // "start" | "playing" | "paused" | "gameover"
  let lastTime = 0;
  let score = 0;
  let distance = 0;
  let level = 1;
  let levelTargetDistance = 400;
  let timeLeft = 0;
  let collisions = 0;
  let crashed = false;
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
  let explosionRing = null;
  let gridOffset = 0;

  // Parallax stars/lights for the outer futuristic background (left & right of lane)
  const bgStars = Array.from({ length: 54 }, () => {
    const onLeft = Math.random() < 0.5;
    return {
      x: onLeft
        ? Math.random() * (laneLeft - 14)
        : laneRight + 14 + Math.random() * (WIDTH - laneRight - 14),
      y: Math.random() * HEIGHT,
      r: 1 + Math.random() * 2.2,
      speed: 0.25 + Math.random() * 0.45,
      color: ["#38bdf8", "#a855f7", "#22d3ee", "#f472b6"][
        Math.floor(Math.random() * 4)
      ],
    };
  });

  function resetGame() {
    score = 0;
    distance = 0;
    level = 1;
    levelTargetDistance = 400;
    timeLeft = 0;
    updateLaneDimensions();
    collisions = 0;
    crashed = false;
    worldSpeed = 280;
    elapsed = 0;
    shakeTime = 0;
    spawnTimer = 0.6;
    orbTimer = 0.9;

    player.x = WIDTH / 2;
    player.y = HEIGHT * 0.72;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    player.shield = 100;
    player.boost = 100;
    player.invuln = 0;

    obstacles = [];
    orbs = [];
    particles = [];
    explosionRing = null;
    updateHUD();
  }

  function setOverlay(mode) {
    startOverlay.classList.toggle("active", mode === "start");
    pauseOverlay.classList.toggle("active", mode === "paused");
    levelCompleteOverlay.classList.toggle("active", mode === "levelcomplete");
    gameCompleteOverlay.classList.toggle("active", mode === "gamecompleted");
    gameoverOverlay.classList.toggle("active", mode === "gameover");
  }

  function completeLevel() {
    sfx.levelComplete();
    if (level >= MAX_LEVELS) {
      state = "gamecompleted";
      const rounded = Math.floor(score);
      if (rounded > bestScore) {
        bestScore = rounded;
        localStorage.setItem(STORAGE_KEY, String(bestScore));
      }
      winScoreEl.textContent = rounded;
      winBestEl.textContent = bestScore;
      bestEl.textContent = bestScore;
      setOverlay("gamecompleted");
      return;
    }

    state = "levelcomplete";
    completeLevelEl.textContent = level;
    completeScoreEl.textContent = Math.floor(score);
    setOverlay("levelcomplete");
  }

  function startNextLevel() {
    level += 1;
    distance = 0;
    levelTargetDistance = level * 400;
    timeLeft = 30 + level * 5;
    updateLaneDimensions();
    player.x = WIDTH / 2;
    obstacles = [];
    orbs = [];
    spawnTimer = 0.8;
    state = "playing";
    setOverlay(null);
    updateHUD();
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

  function handleCollision() {
    if (player.invuln > 0) return;

    collisions += 1;
    player.shield = Math.max(0, 100 - (collisions / MAX_COLLISIONS) * 100);
    shakeTime = 0.3;
    spawnParticles(player.x, player.y, "#fbbf24", 16, 240);
    spawnParticles(player.x, player.y, "#f43f5e", 14, 200);

    if (collisions >= MAX_COLLISIONS) {
      registerCrash();
      return;
    }

    sfx.collision();
    player.invuln = 1.0;
    updateHUD();
  }

  function failByTimeout() {
    crashed = true;
    sfx.gameOver();
    player.vx = 0;
    player.vy = 0;
    worldSpeed = 0;
    updateHUD();
    endGame();
  }

  function registerCrash() {
    crashed = true;
    sfx.collision();
    sfx.gameOver();
    player.vx = 0;
    player.vy = 0;
    worldSpeed = 0;
    player.shield = 0;
    shakeTime = 0.4;

    // Sparks & small explosion
    spawnParticles(player.x, player.y, "#fbbf24", 24, 320);
    spawnParticles(player.x, player.y, "#f97316", 20, 240);
    spawnParticles(player.x, player.y, "#f43f5e", 18, 190);
    spawnParticles(player.x, player.y, "#ffffff", 12, 360);
    explosionRing = { x: player.x, y: player.y, r: 8, maxR: 72, alpha: 1 };

    updateHUD();
    endGame();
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
    // Level 1: Beginner training track with wide gaps and simple stationary barriers
    if (level === 1) {
      const gapW = 190;
      const gapX = laneLeft + 28 + Math.random() * (laneWidth - 56 - gapW);
      if (gapX - laneLeft > 20) {
        obstacles.push({
          type: "barrier",
          x: laneLeft + 6,
          y: -30,
          w: gapX - laneLeft - 6,
          h: 22,
          narrowGap: false,
        });
      }
      if (laneRight - (gapX + gapW) > 20) {
        obstacles.push({
          type: "barrier",
          x: gapX + gapW,
          y: -30,
          w: laneRight - (gapX + gapW) - 6,
          h: 22,
        });
      }
      return;
    }

    const pattern = Math.random();

    if (pattern < 0.24) {
      // Horizontally moving barrier with unpredictable yet fair speed changes
      const w = 72 + Math.random() * 24;
      const h = 22;
      const dir = Math.random() < 0.5 ? 1 : -1;
      obstacles.push({
        type: "movingBarrier",
        x: laneLeft + 16 + Math.random() * (laneWidth - 32 - w),
        y: -h - 20,
        w,
        h,
        vx: dir * (85 + Math.random() * 70),
        changeTimer: 0.7 + Math.random() * 0.9,
      });
    } else if (pattern < 0.46) {
      // Narrow passage: roadblock on one side + barrier on the other
      const gapW = 92;
      const gapX = laneLeft + 28 + Math.random() * (laneWidth - 56 - gapW);
      if (gapX - laneLeft > 20) {
        obstacles.push({
          type: "roadblock",
          x: laneLeft + 6,
          y: -36,
          w: gapX - laneLeft - 6,
          h: 26,
          narrowGap: true,
        });
      }
      if (laneRight - (gapX + gapW) > 20) {
        obstacles.push({
          type: "barrier",
          x: gapX + gapW,
          y: -36,
          w: laneRight - (gapX + gapW) - 6,
          h: 24,
        });
      }
    } else if (pattern < 0.54) {
      // Center island block: forces player into left or right narrow passage
      const w = 90 + Math.random() * 40;
      const h = 44 + Math.random() * 20;
      obstacles.push({
        type: "block",
        x: laneLeft + (laneWidth - w) / 2 + (Math.random() - 0.5) * 30,
        y: -h - 20,
        w,
        h,
      });
    } else if (pattern < 0.72) {
      // Multiple consecutive narrow passages placed close to each other
      const gapW = 82;
      const gateCount = 3;
      const spacing = 105;
      let prevGapX = laneLeft + (laneWidth - gapW) / 2;

      for (let g = 0; g < gateCount; g++) {
        // Alternate left/right shift within fair steering reach
        const shift = (g % 2 === 0 ? -1 : 1) * (45 + Math.random() * 45);
        const gapX = Math.max(
          laneLeft + 18,
          Math.min(laneRight - 18 - gapW, prevGapX + shift)
        );
        prevGapX = gapX;
        const yPos = -30 - g * spacing;

        if (gapX - laneLeft > 14) {
          obstacles.push({
            type: "barrier",
            x: laneLeft + 6,
            y: yPos,
            w: gapX - laneLeft - 6,
            h: 20,
            narrowGap: true,
          });
        }
        if (laneRight - (gapX + gapW) > 14) {
          obstacles.push({
            type: "barrier",
            x: gapX + gapW,
            y: yPos,
            w: laneRight - (gapX + gapW) - 6,
            h: 20,
          });
        }
      }
      // Give slightly extra time before the next spawn so gates don't overlap
      spawnTimer = 1.1;
    } else if (pattern < 0.86) {
      // Cone funnel: two cones narrowing the lane
      const gapW = 88;
      const centerX = laneLeft + 75 + Math.random() * (laneWidth - 150);
      obstacles.push({
        type: "cone",
        x: centerX - gapW / 2 - 14,
        y: -24,
        r: 14,
        narrowGap: true,
      });
      obstacles.push({
        type: "cone",
        x: centerX + gapW / 2 + 14,
        y: -24,
        r: 14,
      });
    } else {
      // Staggered slalom: barrier + cone
      const onLeft = Math.random() < 0.5;
      obstacles.push({
        type: "barrier",
        x: onLeft ? laneLeft + 8 : laneRight - 128,
        y: -30,
        w: 120,
        h: 22,
      });
      obstacles.push({
        type: "cone",
        x: onLeft ? laneRight - 45 : laneLeft + 45,
        y: -95,
        r: 14,
      });
    }
  }

  function spawnOrb() {
    orbs.push({
      x: laneLeft + 32 + Math.random() * (laneWidth - 64),
      y: -30,
      r: 11,
      kind: Math.random() < 0.35 ? "boost" : "score",
      phase: Math.random() * Math.PI * 2,
    });
  }

  function formatTime(sec) {
    const total = Math.floor(sec);
    const m = String(Math.floor(total / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function updateHUD() {
    levelEl.textContent = level;
    scoreEl.textContent = Math.floor(score);
    distanceEl.textContent = `${Math.floor(distance)} / ${levelTargetDistance} m`;
    if (level >= 2) {
      timerEl.textContent = formatTime(timeLeft);
      timerEl.classList.toggle("timer-warning", timeLeft <= 10);
    } else {
      timerEl.textContent = formatTime(elapsed);
      timerEl.classList.remove("timer-warning");
    }
    statusEl.textContent = crashed ? "CRASH!" : "CLEAR";
    statusEl.classList.toggle("status-crash", crashed);
    statusEl.classList.toggle("status-clear", !crashed);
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
    // Keep crash sparks, explosion ring, and screen shake animating on gameover
    if (state === "gameover") {
      if (shakeTime > 0) shakeTime -= dt;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      if (explosionRing) {
        explosionRing.r += 220 * dt;
        explosionRing.alpha = Math.max(0, 1 - explosionRing.r / explosionRing.maxR);
        if (explosionRing.alpha <= 0) explosionRing = null;
      }
      return;
    }

    if (state !== "playing") return;

    elapsed += dt;
    if (level >= 2) {
      timeLeft = Math.max(0, timeLeft - dt);
      if (timeLeft <= 0) {
        failByTimeout();
        return;
      }
    }
    worldSpeed = level === 1 ? 200 : 280 + Math.min(340, (level - 1) * 45 + elapsed * 4);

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

    if (ax !== 0 || ay !== 0 || boosting) {
      sfx.move();
    }

    const accel = boosting ? 1500 : 1150;
    player.vx += ax * accel * dt;
    player.vy += ay * accel * dt;

    // Hover damping
    const damping = Math.pow(0.06, dt);
    player.vx *= damping;
    player.vy *= damping;

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Register a collision if hovercraft crosses the left or right track boundary
    if (player.x - player.radius < laneLeft) {
      player.x = laneLeft + player.radius + 4;
      player.vx = Math.max(0, player.vx);
      handleCollision();
      if (state !== "playing") return;
    } else if (player.x + player.radius > laneRight) {
      player.x = laneRight - player.radius - 4;
      player.vx = Math.min(0, player.vx);
      handleCollision();
      if (state !== "playing") return;
    }

    const padY = 28;
    if (player.y < padY + 48) {
      player.y = padY + 48;
      player.vy = Math.max(0, player.vy);
    } else if (player.y > HEIGHT - padY) {
      player.y = HEIGHT - padY;
      player.vy = Math.min(0, player.vy);
    }

    player.angle = Math.max(-0.35, Math.min(0.35, player.vx * 0.0011));
    if (player.invuln > 0) player.invuln -= dt;
    if (shakeTime > 0) shakeTime -= dt;

    // Thruster exhaust (downward)
    particles.push({
      x: player.x + (Math.random() - 0.5) * 10,
      y: player.y + 22,
      vx: (Math.random() - 0.5) * 40,
      vy: activeWorldSpeed * 0.65 + Math.random() * 60,
      life: 0.22,
      maxLife: 0.22,
      size: boosting ? 5 : 3.2,
      color: boosting ? "#fbbf24" : "#38bdf8",
    });

    // Scroll grid & outer background stars
    gridOffset = (gridOffset + activeWorldSpeed * dt) % 96;
    for (const s of bgStars) {
      s.y += activeWorldSpeed * s.speed * dt;
      if (s.y > HEIGHT + 10) s.y = -10;
    }

    // Spawn obstacles & orbs (more frequent in Level 2+)
    spawnTimer -= dt * speedMult;
    if (spawnTimer <= 0) {
      spawnObstacle();
      spawnTimer =
        level === 1
          ? 1.65
          : Math.max(0.38, 0.85 - (level - 2) * 0.12);
    }

    orbTimer -= dt;
    if (orbTimer <= 0) {
      spawnOrb();
      orbTimer = 1.1 + Math.random() * 0.9;
    }

    // Update obstacles (scrolling with world speed + horizontal movement for movingBarrier)
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.y += activeWorldSpeed * dt;

      if (o.type === "movingBarrier") {
        o.x += o.vx * dt;
        o.changeTimer -= dt;
        if (o.changeTimer <= 0) {
          o.changeTimer = 0.7 + Math.random() * 0.9;
          const speed = 80 + Math.random() * 75;
          o.vx = (Math.random() < 0.5 ? -1 : 1) * speed;
        }
        if (o.x < laneLeft + 6) {
          o.x = laneLeft + 6;
          o.vx = Math.abs(o.vx);
        } else if (o.x + o.w > laneRight - 6) {
          o.x = laneRight - 6 - o.w;
          o.vx = -Math.abs(o.vx);
        }
      }

      let hit = false;
      if (o.type === "cone") {
        const dx = player.x - o.x;
        const dy = player.y - o.y;
        hit = dx * dx + dy * dy < (player.radius + o.r) * (player.radius + o.r);
      } else if (o.type === "movingBarrier") {
        ctx.fillStyle = "#2e1065";
        ctx.strokeStyle = "#d946ef";
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "#d946ef";
        ctx.shadowBlur = 12;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);

        // Glowing core strip
        ctx.fillStyle = "#f0abfc";
        ctx.fillRect(o.x + 8, o.y + o.h / 2 - 2, o.w - 16, 4);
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

      if (hit) {
        handleCollision();
        if (state !== "playing") return;
        obstacles.splice(i, 1);
        continue;
      }

      // Award points & distance when the player successfully passes an obstacle
      const obstacleBottom = o.type === "cone" ? o.y - o.r : o.y;
      if (!o.passed && obstacleBottom > player.y + player.radius) {
        o.passed = true;
        score += 25;
        distance += 15;
        if (o.narrowGap) {
          score += 75;
          sfx.bonus();
          spawnParticles(player.x, player.y - 18, "#34d399", 10, 140);
        } else {
          sfx.pass();
        }
      }

      if (o.y > HEIGHT + 80) obstacles.splice(i, 1);
    }

    // Update orbs
    for (let i = orbs.length - 1; i >= 0; i--) {
      const orb = orbs[i];
      orb.y += activeWorldSpeed * 0.9 * dt;
      orb.phase += dt * 4;

      const dx = player.x - orb.x;
      const dy = player.y - orb.y;
      if (dx * dx + dy * dy < (player.radius + orb.r) * (player.radius + orb.r)) {
        if (orb.kind === "boost") {
          player.boost = Math.min(100, player.boost + 35);
          score += 50;
          spawnParticles(orb.x, orb.y, "#fbbf24", 12, 160);
        } else if (o.type === "movingBarrier") {
        ctx.fillStyle = "#2e1065";
        ctx.strokeStyle = "#d946ef";
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "#d946ef";
        ctx.shadowBlur = 12;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);

        // Glowing core strip
        ctx.fillStyle = "#f0abfc";
        ctx.fillRect(o.x + 8, o.y + o.h / 2 - 2, o.w - 16, 4);
      } else {
          score += 120;
          spawnParticles(orb.x, orb.y, "#34d399", 12, 160);
        }
        orbs.splice(i, 1);
        continue;
      }

      if (orb.y > HEIGHT + 40) orbs.splice(i, 1);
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
    distance += (activeWorldSpeed * dt) / 10;
    updateHUD();

    if (distance >= levelTargetDistance) {
      distance = levelTargetDistance;
      updateHUD();
      completeLevel();
    }
  }

  function drawBackground() {
    // 1. Attractive outer futuristic background
    const bgGrad = ctx.createLinearGradient(0, 0, WIDTH, 0);
    bgGrad.addColorStop(0, "#090d1f");
    bgGrad.addColorStop(0.5, "#050711");
    bgGrad.addColorStop(1, "#0b0920");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Distant ambient neon bokeh / stars outside the lane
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

    // 2. Narrow racing lane dark road surface
    const roadGrad = ctx.createLinearGradient(laneLeft, 0, laneRight, 0);
    roadGrad.addColorStop(0, "#0c1220");
    roadGrad.addColorStop(0.5, "#111827");
    roadGrad.addColorStop(1, "#0c1220");
    ctx.fillStyle = roadGrad;
    ctx.fillRect(laneLeft, 0, laneWidth, HEIGHT);

    // Subtle horizontal cyber-grid lines on the road surface
    ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
    ctx.lineWidth = 1;
    for (let y = (gridOffset % 48) - 48; y < HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.moveTo(laneLeft, y);
      ctx.lineTo(laneRight, y);
      ctx.stroke();
    }

    // Road markings: dashed lane dividers (3 sub-lanes)
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 2;
    ctx.setLineDash([28, 28]);
    ctx.lineDashOffset = -gridOffset;
    for (let i = 1; i <= 2; i++) {
      const laneX = laneLeft + (laneWidth / 3) * i;
      ctx.beginPath();
      ctx.moveTo(laneX, 0);
      ctx.lineTo(laneX, HEIGHT);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 3. Left & Right glowing boundaries + colourful trackside lights
    const lightColors = ["#22d3ee", "#a855f7", "#f43f5e", "#fbbf24"];
    const segmentH = 48;

    ctx.save();
    ctx.fillStyle = "#0ea5e9";
    ctx.shadowColor = "#0ea5e9";
    ctx.shadowBlur = 12;
    ctx.fillRect(laneLeft - 3, 0, 4, HEIGHT);

    ctx.fillStyle = "#d946ef";
    ctx.shadowColor = "#d946ef";
    ctx.shadowBlur = 12;
    ctx.fillRect(laneRight - 1, 0, 4, HEIGHT);
    ctx.restore();

    let idx = 0;
    for (let y = (gridOffset % segmentH) - segmentH; y < HEIGHT + segmentH; y += segmentH) {
      const color = lightColors[idx % lightColors.length];
      idx++;

      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;

      // Left boundary light
      ctx.fillRect(laneLeft - 9, y + 12, 5, 18);
      // Right boundary light
      ctx.fillRect(laneRight + 4, y + 12, 5, 18);
      ctx.restore();
    }
  }

  function drawPlayer() {
    if (player.invuln > 0 && Math.floor(player.invuln * 16) % 2 === 0) return;

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle - Math.PI / 2);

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
      if (o.type === "cone") {
        ctx.fillStyle = "#fb923c";
        ctx.shadowColor = "#f97316";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fff7ed";
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.type === "block") {
        ctx.fillStyle = "#334155";
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.shadowColor = "#38bdf8";
        ctx.shadowBlur = 10;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
      } else if (o.type === "roadblock") {
        ctx.fillStyle = "#450a0a";
        ctx.strokeStyle = "#f43f5e";
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "#f43f5e";
        ctx.shadowBlur = 12;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);

        // Warning lights on roadblock
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(o.x + 6, o.y + o.h / 2 - 3, 8, 6);
        ctx.fillRect(o.x + o.w - 14, o.y + o.h / 2 - 3, 8, 6);
      } else if (o.type === "movingBarrier") {
        ctx.fillStyle = "#2e1065";
        ctx.strokeStyle = "#d946ef";
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "#d946ef";
        ctx.shadowBlur = 12;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);

        // Glowing core strip
        ctx.fillStyle = "#f0abfc";
        ctx.fillRect(o.x + 8, o.y + o.h / 2 - 2, o.w - 16, 4);
      } else {
        // barrier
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

    // Explosion shockwave ring
    if (explosionRing) {
      ctx.save();
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 4;
      ctx.globalAlpha = explosionRing.alpha;
      ctx.shadowColor = "#f97316";
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(explosionRing.x, explosionRing.y, explosionRing.r, 0, Math.PI * 2);
      ctx.stroke();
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
  restartPauseBtn.addEventListener("click", startGame);
  nextLevelBtn.addEventListener("click", startNextLevel);
  playAgainBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);

  function bindTouchButton(btn, keyCode) {
    const press = (e) => {
      e.preventDefault();
      keys.add(keyCode);
      btn.classList.add("active");
    };
    const release = (e) => {
      e.preventDefault();
      keys.delete(keyCode);
      btn.classList.remove("active");
    };
    btn.addEventListener("pointerdown", press);
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("pointerleave", release);
  }

  bindTouchButton(btnLeft, "ArrowLeft");
  bindTouchButton(btnRight, "ArrowRight");

  function toggleSound() {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = soundEnabled ? "🔊 ON" : "🔇 OFF";
    menuSoundBtn.textContent = soundEnabled ? "SOUND: ON" : "SOUND: OFF";
  }

  soundBtn.addEventListener("click", toggleSound);
  menuSoundBtn.addEventListener("click", toggleSound);

  instructionsBtn.addEventListener("click", () => {
    instructionsPanel.classList.toggle("hidden");
  });

  // Start render loop
  resetGame();
  requestAnimationFrame(gameLoop);
})();
