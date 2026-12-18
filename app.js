(function () {
  "use strict";

  const STORAGE_KEY = "hufschlag_handstand_progress_v1";
  let memoryFallback = { issues: {} };
  let currentIssue = null;
  let allIssuesIndex = [];
  let wsStartCell = null;
  let toastTimer = null;

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        memoryFallback = JSON.parse(raw);
        return memoryFallback;
      }
    } catch (_) {
      // fallback to memory store (e.g. sandboxed preview iframe)
    }
    return memoryFallback;
  }

  function saveProgress(data) {
    memoryFallback = data;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {
      // fallback to memory store
    }
  }

  function getIssueState(issueId) {
    const data = loadProgress();
    if (!data.issues[issueId]) {
      data.issues[issueId] = {
        readArticles: [],
        foundWords: [],
        foundDiffs: [],
        stars: { wordsearch: false, spotdiff: false },
        votes: {},
        wish: ""
      };
      saveProgress(data);
    }
    if (!data.issues[issueId].votes) data.issues[issueId].votes = {};
    if (typeof data.issues[issueId].wish !== "string") data.issues[issueId].wish = "";
    return data.issues[issueId];
  }

  function updateIssueState(issueId, mutator) {
    const data = loadProgress();
    if (!data.issues[issueId]) {
      data.issues[issueId] = {
        readArticles: [],
        foundWords: [],
        foundDiffs: [],
        stars: { wordsearch: false, spotdiff: false },
        votes: {},
        wish: ""
      };
    }
    if (!data.issues[issueId].votes) data.issues[issueId].votes = {};
    if (typeof data.issues[issueId].wish !== "string") data.issues[issueId].wish = "";
    mutator(data.issues[issueId]);
    saveProgress(data);
    return data.issues[issueId];
  }

  function countTotalStars() {
    const data = loadProgress();
    let total = 0;
    Object.values(data.issues || {}).forEach((st) => {
      if (st.stars && st.stars.wordsearch) total += 1;
      if (st.stars && st.stars.spotdiff) total += 1;
    });
    return total;
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  // Pastel Confetti Celebration
  function launchConfetti() {
    const canvas = document.getElementById("confetti-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ["#B89CF5", "#6CD5B7", "#F596BE", "#FFD166", "#84C5F4", "#FFB8D2"];
    const pieces = Array.from({ length: 110 }, () => ({
      x: Math.random() * window.innerWidth,
      y: -20 - Math.random() * 140,
      w: 7 + Math.random() * 7,
      h: 10 + Math.random() * 8,
      color: colors[Math.floor(Math.random() * colors.length)],
      vx: (Math.random() - 0.5) * 4.2,
      vy: 2.8 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.22,
      shape: Math.random() > 0.3 ? "rect" : "circle"
    }));

    let frame = 0;
    function tick() {
      frame += 1;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = 0;
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.rot += p.vrot;
        if (p.y < window.innerHeight + 40) alive += 1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      });
      if (alive > 0 && frame < 190) {
        requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    }
    requestAnimationFrame(tick);
  }

  function updateHeaderStats() {
    if (!currentIssue) return;
    const state = getIssueState(currentIssue.id);
    const totalArticles = currentIssue.articles.length;
    const readCount = state.readArticles.length;
    const puzzlesDone = (state.stars.wordsearch ? 1 : 0) + (state.stars.spotdiff ? 1 : 0);

    document.getElementById("total-stars").textContent = String(countTotalStars());
    document.getElementById("read-count").textContent = `${readCount}/${totalArticles}`;
    document.getElementById("puzzle-count").textContent = `${puzzlesDone}/2`;

    const pct = Math.round(((readCount + puzzlesDone) / (totalArticles + 2)) * 100);
    document.getElementById("progress-fill").style.width = `${pct}%`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderFeedbackRow(itemKey, state) {
    const vote = (state.votes && state.votes[itemKey]) || "";
    return `
      <div class="feedback-row">
        <span class="feedback-label">Wie fandest du das?</span>
        <button type="button" class="vote-btn ${vote === "more" ? "active-more" : ""}" data-vote-key="${escapeHtml(itemKey)}" data-vote-val="more">👍 Mehr davon</button>
        <button type="button" class="vote-btn ${vote === "less" ? "active-less" : ""}" data-vote-key="${escapeHtml(itemKey)}" data-vote-val="less">👎 Weniger davon</button>
      </div>
    `;
  }

  function renderArticle(article, state) {
    const isRead = state.readArticles.includes(article.id);
    const theme = article.theme || "lilac";
    const paragraphs = (article.paragraphs || [])
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("");
    const bullets = article.bullets && article.bullets.length
      ? `<ul class="mini-bullets">${article.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>`
      : "";
    const funFact = article.funFact
      ? `<div class="fun-fact-box"><strong>✨ ${escapeHtml(article.funFactTitle || "Wusstest du schon?")}:</strong> ${escapeHtml(article.funFact)}</div>`
      : "";

    return `
      <article class="story-card theme-${theme} ${isRead ? "is-read" : ""}" id="${escapeHtml(article.anchor || article.id)}" data-article-id="${escapeHtml(article.id)}">
        <div class="card-kicker kicker-${theme}">${escapeHtml(article.kicker)}</div>
        <h2 class="story-title">${escapeHtml(article.title)}</h2>
        ${article.lead ? `<p class="story-lead">${escapeHtml(article.lead)}</p>` : ""}
        <div class="story-body">
          ${paragraphs}
          ${bullets}
          ${funFact}
        </div>
        <div class="card-footer">
          <span class="source-tag">${article.source ? `Quelle: ${escapeHtml(article.source)}` : ""}</span>
          <button type="button" class="read-btn ${isRead ? "checked" : ""}" data-toggle-read="${escapeHtml(article.id)}">
            <span>${isRead ? "✓ Gelesen!" : "○ Als gelesen abhaken"}</span>
          </button>
        </div>
        ${renderFeedbackRow(article.id, state)}
      </article>
    `;
  }

  function getLineCells(r1, c1, r2, c2) {
    const dr = r2 - r1;
    const dc = c2 - c1;
    const steps = Math.max(Math.abs(dr), Math.abs(dc));
    if (steps === 0) return [[r1, c1]];
    if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
    const sr = dr === 0 ? 0 : dr / Math.abs(dr);
    const sc = dc === 0 ? 0 : dc / Math.abs(dc);
    const cells = [];
    for (let i = 0; i <= steps; i += 1) {
      cells.push([r1 + sr * i, c1 + sc * i]);
    }
    return cells;
  }

  function renderWordSearchSection(ws, state) {
    const foundCount = state.foundWords.length;
    const totalWords = ws.words.length;
    const solved = state.stars.wordsearch;

    const wordChips = ws.words
      .map((w) => {
        const isFound = state.foundWords.includes(w.word);
        return `<span class="word-chip ${isFound ? "found" : ""}" data-word="${escapeHtml(w.word)}">${isFound ? "✓ " : ""}${escapeHtml(w.word)}</span>`;
      })
      .join("");

    let gridHtml = "";
    ws.grid.forEach((rowStr, r) => {
      for (let c = 0; c < rowStr.length; c += 1) {
        gridHtml += `<button type="button" class="ws-cell" data-r="${r}" data-c="${c}" aria-label="Zeile ${r + 1}, Spalte ${c + 1}, Buchstabe ${rowStr[c]}">${rowStr[c]}</button>`;
      }
    });

    const cols = ws.grid[0].length;
    return `
      <section class="puzzle-card theme-lilac" id="rubrik-wortsuche">
        <div class="card-kicker kicker-lilac">🔤 Rätsel 1 · Wortsuche</div>
        <div class="puzzle-header">
          <h2 class="story-title">${escapeHtml(ws.title)}</h2>
          <span class="puzzle-status-badge ${solved ? "solved" : ""}" id="ws-status">${foundCount}/${totalWords} Wörter</span>
        </div>
        <p class="puzzle-help">${escapeHtml(ws.instructions)}</p>
        <div class="word-bank" id="ws-word-bank">${wordChips}</div>
        <div class="ws-grid ${cols >= 10 ? "ws-large" : ""}" id="ws-grid" style="grid-template-columns: repeat(${cols}, 1fr);">${gridHtml}</div>
        <div class="puzzle-actions">
          <button type="button" class="hint-btn" id="ws-hint-btn">💡 Kleiner Tipp</button>
          <span class="source-tag" id="ws-selection-hint">Tippe erst den Anfang, dann das Ende eines Wortes.</span>
        </div>
        <div class="star-banner" id="ws-star-banner" ${solved ? "" : "hidden"}>
          ⭐ Mega! Alle ${totalWords} Wörter gefunden – du hast dir 1 Sammel-Stern verdient!
        </div>
        ${renderFeedbackRow("puzzle-wordsearch", state)}
      </section>
    `;
  }

  function applyFoundWordsStyling() {
    if (!currentIssue) return;
    const ws = currentIssue.wordSearch;
    const state = getIssueState(currentIssue.id);
    const gridEl = document.getElementById("ws-grid");
    if (!gridEl) return;

    ws.words.forEach((entry, idx) => {
      if (!state.foundWords.includes(entry.word)) return;
      const cells = getLineCells(entry.start[0], entry.start[1], entry.end[0], entry.end[1]) || [];
      cells.forEach(([r, c]) => {
        const btn = gridEl.querySelector(`.ws-cell[data-r="${r}"][data-c="${c}"]`);
        if (btn) btn.classList.add(`found-${idx % 8}`);
      });
    });
  }

  function setupWordSearchEvents() {
    const ws = currentIssue.wordSearch;
    const gridEl = document.getElementById("ws-grid");
    if (!gridEl) return;
    wsStartCell = null;
    applyFoundWordsStyling();

    gridEl.addEventListener("click", (ev) => {
      const btn = ev.target.closest(".ws-cell");
      if (!btn) return;
      const r = Number(btn.dataset.r);
      const c = Number(btn.dataset.c);

      if (!wsStartCell) {
        wsStartCell = { r, c, el: btn };
        btn.classList.add("selected");
        document.getElementById("ws-selection-hint").textContent = `Start: „${btn.textContent}“ – tippe jetzt den letzten Buchstaben!`;
        return;
      }

      if (wsStartCell.r === r && wsStartCell.c === c) {
        wsStartCell.el.classList.remove("selected");
        wsStartCell = null;
        document.getElementById("ws-selection-hint").textContent = "Auswahl aufgehoben. Tippe einen neuen Anfangsbuchstaben.";
        return;
      }

      const cells = getLineCells(wsStartCell.r, wsStartCell.c, r, c);
      wsStartCell.el.classList.remove("selected");
      wsStartCell = null;

      if (!cells) {
        document.getElementById("ws-selection-hint").textContent = "Wörter liegen gerade (waagerecht, senkrecht oder diagonal). Versuch’s nochmal!";
        return;
      }

      const forward = cells.map(([rr, cc]) => ws.grid[rr][cc]).join("");
      const backward = forward.split("").reverse().join("");

      const matchedEntry = ws.words.find((w) => w.word === forward || w.word === backward);
      if (!matchedEntry) {
        document.getElementById("ws-selection-hint").textContent = `„${forward}“ ist nicht auf der Liste – schau nochmal genau!`;
        return;
      }

      let newlyFound = false;
      let justSolved = false;
      const newState = updateIssueState(currentIssue.id, (st) => {
        if (!st.foundWords.includes(matchedEntry.word)) {
          st.foundWords.push(matchedEntry.word);
          newlyFound = true;
        }
        if (st.foundWords.length === ws.words.length && !st.stars.wordsearch) {
          st.stars.wordsearch = true;
          justSolved = true;
        }
      });

      if (newlyFound) {
        applyFoundWordsStyling();
        const chip = document.querySelector(`.word-chip[data-word="${matchedEntry.word}"]`);
        if (chip) {
          chip.classList.add("found");
          chip.textContent = `✓ ${matchedEntry.word}`;
        }
        const statusEl = document.getElementById("ws-status");
        statusEl.textContent = `${newState.foundWords.length}/${ws.words.length} Wörter`;
        document.getElementById("ws-selection-hint").textContent = `Super! Du hast „${matchedEntry.word}“ gefunden! 🎉`;
        showToast(`✨ Wort gefunden: ${matchedEntry.word}!`);

        if (justSolved) {
          statusEl.classList.add("solved");
          document.getElementById("ws-star-banner").hidden = false;
          launchConfetti();
          showToast("🎉 Alle Wörter gefunden! +1 Sammel-Stern!");
        }
        updateHeaderStats();
      } else {
        document.getElementById("ws-selection-hint").textContent = `„${matchedEntry.word}“ hast du schon gefunden!`;
      }
    });

    const hintBtn = document.getElementById("ws-hint-btn");
    if (hintBtn) {
      hintBtn.addEventListener("click", () => {
        const state = getIssueState(currentIssue.id);
        const remaining = ws.words.find((w) => !state.foundWords.includes(w.word));
        if (!remaining) {
          showToast("Du hast schon alle Wörter gefunden! ⭐");
          return;
        }
        const [r, c] = remaining.start;
        const cell = gridEl.querySelector(`.ws-cell[data-r="${r}"][data-c="${c}"]`);
        if (cell) {
          cell.classList.remove("hint-pulse");
          void cell.offsetWidth;
          cell.classList.add("hint-pulse");
          document.getElementById("ws-selection-hint").textContent = `Tipp: „${remaining.word}“ startet beim blinkenden Buchstaben „${remaining.word[0]}“!`;
        }
      });
    }
  }

  // Spot the 5 Differences SVG renderer
  function buildSpotDiffSvg(diffData, variant) {
    // Allow future weekly issues to supply custom SVG scenes directly in JSON
    const customSvg = variant === "A" ? diffData.svgA : diffData.svgB;
    if (customSvg && typeof customSvg === "string") {
      return customSvg;
    }
    // variant: "A" (original) or "B" (changed)
    const scene = diffData.scene || "paddock_01";
    if (scene === "paddock_01") {
      const isB = variant === "B";
      return `
        <svg class="diff-svg" data-variant="${variant}" viewBox="0 0 420 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Suchbild ${variant}">
          <defs>
            <linearGradient id="sky-${variant}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#E7DCFF"/>
              <stop offset="100%" stop-color="#FFF5FA"/>
            </linearGradient>
            <linearGradient id="hill-${variant}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#C3F2E2"/>
              <stop offset="100%" stop-color="#9BE2CB"/>
            </linearGradient>
          </defs>

          <!-- Sky -->
          <rect width="420" height="260" fill="url(#sky-${variant})"/>

          <!-- Sun -->
          <g transform="translate(244,44)">
            <circle r="22" fill="#FFE28A"/>
            <g stroke="#FFD166" stroke-width="3" stroke-linecap="round">
              <line x1="0" y1="-32" x2="0" y2="-26"/>
              <line x1="0" y1="26" x2="0" y2="32"/>
              <line x1="-32" y1="0" x2="-26" y2="0"/>
              <line x1="26" y1="0" x2="32" y2="0"/>
              <line x1="-22" y1="-22" x2="-18" y2="-18"/>
              <line x1="18" y1="18" x2="22" y2="22"/>
              <line x1="22" y1="-22" x2="18" y2="-18"/>
              <line x1="-18" y1="18" x2="-22" y2="22"/>
            </g>
          </g>

          <!-- Clouds -->
          <g fill="#FFFFFF" opacity="0.92">
            <ellipse cx="110" cy="40" rx="26" ry="13"/>
            <ellipse cx="128" cy="36" rx="20" ry="12"/>
            <ellipse cx="94" cy="43" rx="16" ry="10"/>
          </g>

          <!-- Background Hills -->
          <path d="M0 175 Q110 132 235 162 T420 155 L420 260 L0 260 Z" fill="#D8F8EC"/>
          <path d="M0 185 Q140 162 270 182 T420 176 L420 260 L0 260 Z" fill="url(#hill-${variant})"/>

          <!-- Pastel Barn (Right) -->
          <g>
            <rect x="292" y="102" width="102" height="78" rx="6" fill="#FFD3E4" stroke="#E89CB9" stroke-width="2.5"/>
            <polygon points="282,106 343,60 404,106" fill="#B89CF5" stroke="#8C6AD6" stroke-width="2.5" stroke-linejoin="round"/>
            <!-- Barn Door -->
            <rect x="322" y="132" width="42" height="48" rx="4" fill="#FFF7EE" stroke="#CFA9D9" stroke-width="2.5"/>
            <line x1="322" y1="132" x2="364" y2="180" stroke="#E0C3EA" stroke-width="2"/>
            <line x1="364" y1="132" x2="322" y2="180" stroke="#E0C3EA" stroke-width="2"/>
            <!-- DIFF 3: Golden Horseshoe on Barn Gable (present in A, missing in B) -->
            ${!isB ? `
              <path d="M 334 90 C 332 103 336 111 343 111 C 350 111 354 103 352 90"
                    fill="none" stroke="#FFB703" stroke-width="5.5" stroke-linecap="round"/>
              <circle cx="335" cy="96" r="1.4" fill="#8A5A00"/>
              <circle cx="351" cy="96" r="1.4" fill="#8A5A00"/>
            ` : `
              <circle cx="343" cy="98" r="7" fill="#FFF7EE" stroke="#CFA9D9" stroke-width="2"/>
            `}
          </g>

          <!-- Wooden White Fence -->
          <g fill="#FFFFFF" stroke="#D5C8EB" stroke-width="2">
            <rect x="18" y="160" width="268" height="8" rx="4"/>
            <rect x="18" y="179" width="268" height="8" rx="4"/>
            <rect x="30" y="148" width="11" height="50" rx="4"/>
            <rect x="94" y="148" width="11" height="50" rx="4"/>
            <rect x="158" y="148" width="11" height="50" rx="4"/>
            <rect x="222" y="148" width="11" height="50" rx="4"/>
            <rect x="274" y="148" width="11" height="50" rx="4"/>
          </g>

          <!-- Apple Tree (Left) -->
          <g>
            <rect x="48" y="122" width="18" height="78" rx="6" fill="#C99C7C"/>
            <circle cx="57" cy="95" r="36" fill="#8EE0C5"/>
            <circle cx="34" cy="108" r="24" fill="#9CE7CE"/>
            <circle cx="80" cy="108" r="25" fill="#9CE7CE"/>
            <!-- Apples -->
            <circle cx="44" cy="88" r="6.5" fill="#FF6B8B"/>
            <circle cx="72" cy="84" r="6.5" fill="#FF6B8B"/>
            <!-- DIFF 2: Third apple in tree (present in A, missing in B) -->
            ${!isB ? `<circle cx="66" cy="112" r="6.5" fill="#FF6B8B"/>` : ""}
          </g>

          <!-- DIFF 4: Pink Butterfly flying above fence (present in A, missing in B) -->
          ${!isB ? `
            <g transform="translate(158,76)">
              <ellipse cx="-8" cy="-4" rx="9" ry="7" fill="#FF8AB8" transform="rotate(-20 -8 -4)"/>
              <ellipse cx="8" cy="-4" rx="9" ry="7" fill="#FF8AB8" transform="rotate(20 8 -4)"/>
              <ellipse cx="-6" cy="6" rx="6" ry="5" fill="#FFC2DB"/>
              <ellipse cx="6" cy="6" rx="6" ry="5" fill="#FFC2DB"/>
              <rect x="-2" y="-7" width="4" height="16" rx="2" fill="#5D3F8C"/>
            </g>
          ` : ""}

          <!-- Cute Pony (Center) -->
          <g transform="translate(135,112)">
            <!-- Legs -->
            <rect x="30" y="64" width="11" height="38" rx="5" fill="#C68E68"/>
            <rect x="46" y="66" width="11" height="36" rx="5" fill="#B57D58"/>
            <rect x="86" y="64" width="11" height="38" rx="5" fill="#C68E68"/>
            <rect x="102" y="66" width="11" height="36" rx="5" fill="#B57D58"/>
            <!-- Hooves -->
            <rect x="29" y="96" width="13" height="7" rx="3" fill="#5C4438"/>
            <rect x="45" y="96" width="13" height="7" rx="3" fill="#5C4438"/>
            <rect x="85" y="96" width="13" height="7" rx="3" fill="#5C4438"/>
            <rect x="101" y="96" width="13" height="7" rx="3" fill="#5C4438"/>
            <!-- Tail -->
            <path d="M 114 48 Q 138 56 130 88 Q 118 82 114 66 Z" fill="#FFF3D6" stroke="#DEC596" stroke-width="2"/>
            <!-- Body -->
            <ellipse cx="74" cy="54" rx="46" ry="26" fill="#D6A17C"/>
            <!-- DIFF 1: Saddlecloth color & star (Lilac+Star in A, Mint without Star in B) -->
            ${!isB ? `
              <path d="M 52 30 Q 75 26 96 32 L 94 60 Q 74 65 54 58 Z" fill="#B89CF5" stroke="#7B56C9" stroke-width="2"/>
              <polygon points="74,38 77,45 84,45 78,49 80,56 74,52 68,56 70,49 64,45 71,45" fill="#FFE28A"/>
            ` : `
              <path d="M 52 30 Q 75 26 96 32 L 94 60 Q 74 65 54 58 Z" fill="#6CD5B7" stroke="#1F7D63" stroke-width="2"/>
            `}
            <!-- Neck & Head -->
            <path d="M 35 48 L 22 14 L 44 18 L 52 44 Z" fill="#D6A17C"/>
            <ellipse cx="22" cy="18" rx="18" ry="13" fill="#D6A17C" transform="rotate(-18 22 18)"/>
            <!-- Muzzle -->
            <ellipse cx="8" cy="24" rx="9" ry="7" fill="#F2D2BA"/>
            <!-- Ears -->
            <polygon points="24,6 28,-7 35,5" fill="#D6A17C"/>
            <polygon points="32,7 38,-4 43,9" fill="#C68E68"/>
            <!-- Mane -->
            <path d="M 34 8 Q 48 16 48 34 Q 40 28 36 22 Z" fill="#FFF3D6"/>
            <!-- Eye & Smile -->
            <circle cx="20" cy="15" r="3" fill="#332944"/>
            <circle cx="19" cy="14" r="1" fill="#FFFFFF"/>
            <path d="M 5 26 Q 9 30 14 27" fill="none" stroke="#6E4A3A" stroke-width="1.8" stroke-linecap="round"/>
          </g>

          <!-- Foreground Flowers -->
          <g>
            <circle cx="90" cy="232" r="5" fill="#FFD166"/>
            <circle cx="84" cy="228" r="4" fill="#FFFFFF"/>
            <circle cx="96" cy="228" r="4" fill="#FFFFFF"/>
            <circle cx="90" cy="224" r="4" fill="#FFFFFF"/>
            <circle cx="122" cy="238" r="5" fill="#FFD166"/>
            <circle cx="116" cy="234" r="4" fill="#FFC2DB"/>
            <circle cx="128" cy="234" r="4" fill="#FFC2DB"/>
          </g>

          <!-- DIFF 5: Water Bucket (Blue in A, Yellow in B) -->
          <g transform="translate(310,202)">
            <path d="M 4 8 L 32 8 L 28 36 L 8 36 Z"
                  fill="${!isB ? "#79C2F2" : "#FFD166"}"
                  stroke="${!isB ? "#3C88BD" : "#C99310"}"
                  stroke-width="2.5" stroke-linejoin="round"/>
            <ellipse cx="18" cy="8" rx="14" ry="4" fill="${!isB ? "#BEE5FF" : "#FFF1B8"}" stroke="${!isB ? "#3C88BD" : "#C99310"}" stroke-width="2"/>
            <path d="M 6 8 Q 18 -8 30 8" fill="none" stroke="#7A6D91" stroke-width="2.5"/>
          </g>

          <!-- Dynamic markers overlay -->
          <g class="diff-overlay"></g>
        </svg>
      `;
    }
    return "";
  }

  function renderSpotDiffSection(diffData, state) {
    const foundCount = state.foundDiffs.length;
    const total = diffData.differences.length;
    const solved = state.stars.spotdiff;

    const tags = state.foundDiffs
      .map((id) => {
        const d = diffData.differences.find((x) => x.id === id);
        return d ? `<span class="diff-tag">✓ ${escapeHtml(d.label)}</span>` : "";
      })
      .join("");

    return `
      <section class="puzzle-card theme-mint" id="rubrik-fehler">
        <div class="card-kicker kicker-mint">🔍 Rätsel 2 · Bilder vergleichen</div>
        <div class="puzzle-header">
          <h2 class="story-title">${escapeHtml(diffData.title)}</h2>
          <span class="puzzle-status-badge ${solved ? "solved" : ""}" id="diff-status">${foundCount}/${total} gefunden</span>
        </div>
        <p class="puzzle-help">${escapeHtml(diffData.instructions)}</p>

        <div class="diff-pair">
          <div class="diff-frame">
            <div class="diff-label">Bild A · Original</div>
            ${buildSpotDiffSvg(diffData, "A")}
          </div>
          <div class="diff-frame">
            <div class="diff-label">Bild B · Finde die ${total} Unterschiede</div>
            ${buildSpotDiffSvg(diffData, "B")}
          </div>
        </div>

        <div class="diff-found-list" id="diff-found-list">${tags}</div>

        <div class="puzzle-actions">
          <button type="button" class="hint-btn" id="diff-hint-btn">💡 Tipp anzeigen</button>
          <span class="source-tag" id="diff-feedback">Tippe direkt auf einen Unterschied in Bild A oder Bild B!</span>
        </div>

        <div class="star-banner" id="diff-star-banner" ${solved ? "" : "hidden"}>
          ⭐ Adlerauge! Alle ${total} Unterschiede entdeckt – du hast dir 1 Sammel-Stern verdient!
        </div>
        ${renderFeedbackRow("puzzle-spotdiff", state)}
      </section>
    `;
  }

  function redrawDiffOverlays(hintDiffId) {
    const diffData = currentIssue.spotDifference;
    const state = getIssueState(currentIssue.id);
    const svgs = document.querySelectorAll(".diff-svg");

    svgs.forEach((svg) => {
      const overlay = svg.querySelector(".diff-overlay");
      if (!overlay) return;
      let markup = "";
      state.foundDiffs.forEach((id, index) => {
        const d = diffData.differences.find((x) => x.id === id);
        if (!d) return;
        markup += `
          <g>
            <circle class="diff-found-ring" cx="${d.x}" cy="${d.y}" r="${d.r}"/>
            <circle cx="${d.x + d.r * 0.65}" cy="${d.y - d.r * 0.65}" r="10" fill="#1F7D63"/>
            <text x="${d.x + d.r * 0.65}" y="${d.y - d.r * 0.65 + 4}" text-anchor="middle" fill="#FFFFFF" font-size="11" font-weight="800">${index + 1}</text>
          </g>
        `;
      });
      if (hintDiffId) {
        const hd = diffData.differences.find((x) => x.id === hintDiffId);
        if (hd) {
          markup += `<circle class="diff-hint-ring" cx="${hd.x}" cy="${hd.y}" r="${hd.r + 6}"/>`;
        }
      }
      overlay.innerHTML = markup;
    });
  }

  function setupSpotDiffEvents() {
    const diffData = currentIssue.spotDifference;
    redrawDiffOverlays(null);

    document.querySelectorAll(".diff-svg").forEach((svg) => {
      svg.addEventListener("click", (ev) => {
        const rect = svg.getBoundingClientRect();
        const x = ((ev.clientX - rect.left) / rect.width) * 420;
        const y = ((ev.clientY - rect.top) / rect.height) * 260;

        const hit = diffData.differences.find((d) => {
          const dist = Math.hypot(x - d.x, y - d.y);
          return dist <= d.r + 12;
        });

        const feedbackEl = document.getElementById("diff-feedback");

        if (!hit) {
          feedbackEl.textContent = "Hier ist alles genau gleich – schau nochmal ganz genau hin! 👀";
          const overlay = svg.querySelector(".diff-overlay");
          if (overlay) {
            const miss = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            miss.setAttribute("class", "diff-miss-ring");
            miss.setAttribute("cx", String(x));
            miss.setAttribute("cy", String(y));
            miss.setAttribute("r", "12");
            overlay.appendChild(miss);
            setTimeout(() => miss.remove(), 550);
          }
          return;
        }

        let newlyFound = false;
        let justSolved = false;
        const newState = updateIssueState(currentIssue.id, (st) => {
          if (!st.foundDiffs.includes(hit.id)) {
            st.foundDiffs.push(hit.id);
            newlyFound = true;
          }
          if (st.foundDiffs.length === diffData.differences.length && !st.stars.spotdiff) {
            st.stars.spotdiff = true;
            justSolved = true;
          }
        });

        if (newlyFound) {
          redrawDiffOverlays(null);
          const listEl = document.getElementById("diff-found-list");
          listEl.insertAdjacentHTML("beforeend", `<span class="diff-tag">✓ ${escapeHtml(hit.label)}</span>`);
          const statusEl = document.getElementById("diff-status");
          statusEl.textContent = `${newState.foundDiffs.length}/${diffData.differences.length} gefunden`;
          feedbackEl.textContent = `Treffer! ${hit.label} 🎯`;
          showToast(`🔍 Gefunden: ${hit.label}!`);

          if (justSolved) {
            statusEl.classList.add("solved");
            document.getElementById("diff-star-banner").hidden = false;
            launchConfetti();
            showToast(`🎉 Alle ${diffData.differences.length} Unterschiede gefunden! +1 Sammel-Stern!`);
          }
          updateHeaderStats();
        } else {
          feedbackEl.textContent = `Diesen Unterschied (${hit.label}) hast du schon entdeckt!`;
        }
      });
    });

    const hintBtn = document.getElementById("diff-hint-btn");
    if (hintBtn) {
      hintBtn.addEventListener("click", () => {
        const state = getIssueState(currentIssue.id);
        const nextMissing = diffData.differences.find((d) => !state.foundDiffs.includes(d.id));
        if (!nextMissing) {
          showToast(`Du hast schon alle ${diffData.differences.length} Unterschiede gefunden! ⭐`);
          return;
        }
        redrawDiffOverlays(nextMissing.id);
        document.getElementById("diff-feedback").textContent = `Tipp: Schau mal beim rosa Kreis genau hin! 💡`;
      });
    }
  }

  function buildFeedbackText(issue, state) {
    const labelMap = {};
    issue.articles.forEach((a) => {
      labelMap[a.id] = `${a.kicker.replace(/^[^\wÄÖÜäöüß]+/, "").trim()} (${a.title})`;
    });
    labelMap["puzzle-wordsearch"] = "Rätsel 1: Wortsuche";
    labelMap["puzzle-spotdiff"] = "Rätsel 2: Suchbild";

    const more = [];
    const less = [];
    Object.entries(state.votes || {}).forEach(([key, val]) => {
      const label = labelMap[key] || key;
      if (val === "more") more.push(label);
      if (val === "less") less.push(label);
    });

    const lines = [`Feedback zu Hufschlag & Handstand (Ausgabe #${issue.number}):`];
    lines.push(more.length ? `👍 Mehr davon:\n- ${more.join("\n- ")}` : "👍 Mehr davon: (noch nichts gewählt)");
    if (less.length) {
      lines.push(`👎 Weniger davon:\n- ${less.join("\n- ")}`);
    }
    if (state.wish && state.wish.trim()) {
      lines.push(`✨ Wunsch für nächste Woche: ${state.wish.trim()}`);
    }
    return lines.join("\n\n");
  }

  function renderFeedbackSection(issue, state) {
    return `
      <section class="feedback-card" id="rubrik-feedback">
        <div class="card-kicker kicker-rose">💌 Chefredakteurin-Feedback</div>
        <h2 class="story-title">Wovon willst du nächste Woche mehr?</h2>
        <p class="puzzle-help">Tippe oben bei den Artikeln &amp; Rätseln einfach auf 👍 oder 👎 – hier entsteht automatisch deine Rückmeldung für Papa!</p>
        <div class="feedback-summary" id="feedback-summary">${escapeHtml(buildFeedbackText(issue, state))}</div>
        <label for="wish-input" class="feedback-label" style="display:block;margin-bottom:6px;">Dein Thema- oder Rätselwunsch für die nächste Ausgabe (optional):</label>
        <textarea id="wish-input" class="wish-input" placeholder="z. B. Mehr über Springreiten, Flickflack-Tipps oder noch schwerere Suchbilder …">${escapeHtml(state.wish || "")}</textarea>
        <button type="button" id="copy-feedback-btn" class="copy-feedback-btn">📋 Feedback für Papa kopieren</button>
      </section>
    `;
  }

  function setupFeedbackEvents(issue) {
    const refreshSummary = () => {
      const el = document.getElementById("feedback-summary");
      if (el) el.textContent = buildFeedbackText(issue, getIssueState(issue.id));
    };

    document.querySelectorAll("[data-vote-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.voteKey;
        const val = btn.dataset.voteVal;
        let activeVal = "";
        updateIssueState(issue.id, (st) => {
          if (st.votes[key] === val) {
            delete st.votes[key];
            activeVal = "";
          } else {
            st.votes[key] = val;
            activeVal = val;
          }
        });
        document.querySelectorAll(`[data-vote-key="${key}"]`).forEach((b) => {
          b.classList.toggle("active-more", activeVal === "more" && b.dataset.voteVal === "more");
          b.classList.toggle("active-less", activeVal === "less" && b.dataset.voteVal === "less");
        });
        refreshSummary();
        showToast(activeVal === "more" ? "👍 Gemerkt: Mehr davon!" : activeVal === "less" ? "👎 Gemerkt: Weniger davon!" : "Auswahl aufgehoben");
      });
    });

    const wishEl = document.getElementById("wish-input");
    if (wishEl) {
      wishEl.addEventListener("input", () => {
        updateIssueState(issue.id, (st) => {
          st.wish = wishEl.value;
        });
        refreshSummary();
      });
    }

    const copyBtn = document.getElementById("copy-feedback-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const text = buildFeedbackText(issue, getIssueState(issue.id));
        let copied = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            copied = true;
          }
        } catch (_) {}
        if (!copied) {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try {
            copied = document.execCommand("copy");
          } catch (_) {}
          ta.remove();
        }
        showToast(copied ? "📋 Kopiert! Du kannst es Papa jetzt z. B. in Signal schicken." : "Zeig Papa einfach kurz die Box hier oben! 💌");
      });
    }
  }

  function renderIssue(issue) {
    currentIssue = issue;
    const state = getIssueState(issue.id);

    document.getElementById("issue-badge").textContent = `Ausgabe #${issue.number} · ${issue.dateLabel}`;
    if (issue.tagline) {
      document.getElementById("issue-tagline").textContent = issue.tagline;
    }

    const container = document.getElementById("issue-content");
    const articlesHtml = issue.articles.map((a) => renderArticle(a, state)).join("");
    const wsHtml = renderWordSearchSection(issue.wordSearch, state);
    const diffHtml = renderSpotDiffSection(issue.spotDifference, state);
    const fbHtml = renderFeedbackSection(issue, state);

    container.innerHTML = articlesHtml + wsHtml + diffHtml + fbHtml;

    // Bind "Gelesen" buttons
    container.querySelectorAll("[data-toggle-read]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const articleId = btn.dataset.toggleRead;
        let isNowRead = false;
        let allReadNow = false;
        const st = updateIssueState(issue.id, (s) => {
          const idx = s.readArticles.indexOf(articleId);
          if (idx >= 0) {
            s.readArticles.splice(idx, 1);
            isNowRead = false;
          } else {
            s.readArticles.push(articleId);
            isNowRead = true;
            if (s.readArticles.length === issue.articles.length) {
              allReadNow = true;
            }
          }
        });

        btn.classList.toggle("checked", isNowRead);
        btn.innerHTML = `<span>${isNowRead ? "✓ Gelesen!" : "○ Als gelesen abhaken"}</span>`;
        const card = btn.closest(".story-card");
        if (card) card.classList.toggle("is-read", isNowRead);

        if (allReadNow) {
          showToast("🌟 Stark! Du hast alle Artikel dieser Ausgabe gelesen!");
        } else if (isNowRead) {
          showToast(`✓ Artikel abgehakt (${st.readArticles.length}/${issue.articles.length})`);
        }
        updateHeaderStats();
      });
    });

    setupWordSearchEvents();
    setupSpotDiffEvents();
    setupFeedbackEvents(issue);
    updateHeaderStats();
  }

  function setupArchiveSelector(selectedId) {
    const bar = document.getElementById("archive-bar");
    const sel = document.getElementById("issue-select");
    if (!bar || !sel || allIssuesIndex.length <= 1) return;
    bar.hidden = false;
    sel.innerHTML = allIssuesIndex
      .map((item) => `<option value="${escapeHtml(item.file)}" ${item.id === selectedId ? "selected" : ""}>Ausgabe #${item.number} (${escapeHtml(item.dateLabel)})</option>`)
      .join("");
    sel.onchange = async () => {
      try {
        await loadIssueFromFile(`./issues/${sel.value}`);
        window.scrollTo({ top: 0, behavior: "smooth" });
        showToast(`📚 Ausgabe #${currentIssue.number} geladen!`);
      } catch (err) {
        showToast("Konnte Ausgabe gerade nicht laden – bitte nochmal versuchen.");
      }
    };
  }

  async function loadIssueFromFile(filePath) {
    const cacheBust = `v=${Date.now()}`;
    const res = await fetch(`${filePath}?${cacheBust}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`Ausgabe konnte nicht geladen werden (${res.status})`);
    const issue = await res.json();
    renderIssue(issue);
  }

  async function boot() {
    const resetBtn = document.getElementById("reset-issue-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (!currentIssue) return;
        updateIssueState(currentIssue.id, (st) => {
          st.readArticles = [];
          st.foundWords = [];
          st.foundDiffs = [];
          // Keep total stars or reset puzzles cleanly so she can replay:
          st.stars = { wordsearch: false, spotdiff: false };
        });
        renderIssue(currentIssue);
        showToast("Alles zurückgesetzt – viel Spaß beim Nochmal-Rätseln!");
      });
    }

    // Embedded fallback (for standalone HTML preview artifact)
    if (window.__EMBEDDED_ISSUE__) {
      renderIssue(window.__EMBEDDED_ISSUE__);
      return;
    }

    try {
      const cacheBust = `v=${Date.now()}`;
      const idxRes = await fetch(`./issues/index.json?${cacheBust}`, { cache: "no-store" });
      if (!idxRes.ok) throw new Error("index.json fehlt");
      const idxData = await idxRes.json();
      allIssuesIndex = idxData.issues || [];
      if (!allIssuesIndex.length) throw new Error("Keine Ausgaben eingetragen");

      const latest = allIssuesIndex[0];
      setupArchiveSelector(latest.id);
      await loadIssueFromFile(`./issues/${latest.file}`);
    } catch (err) {
      document.getElementById("issue-content").innerHTML = `
        <div class="loading-card">
          <h2>Ups – die Zeitung klemmt kurz 🐴</h2>
          <p>Lade die Seite bitte nochmal neu. (Details: ${escapeHtml(err.message)})</p>
        </div>
      `;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
