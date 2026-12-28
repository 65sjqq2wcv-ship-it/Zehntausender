const STORAGE_KEY = "tausender-state-v1";
const THEME_STORAGE_KEY = "tausender-theme";
const CATEGORIES = ["10000", "2000", "3000", "4000", "5000", "6000"];
const MATCH_SCORE_LIMIT = 10000;

function createMatchId() {
  return crypto.randomUUID();
}

function createPlayer(index) {
  return { id: `p${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`, name: `Spieler ${index + 1}` };
}

function emptyState() {
  return { players: [createPlayer(0), createPlayer(1)], games: [], matches: [], currentMatchId: createMatchId() };
}

function matchScores(matchId, matchState = state) {
  return Object.fromEntries(matchState.players.map((player) => [
    player.id,
    matchState.games.reduce((score, game) => (
      game.matchId === matchId ? score + (game.results[player.id]?.dice || 0) : score
    ), 0)
  ]));
}

function matchSummaries() {
  const gamesByMatch = new Map();
  for (const game of state.games) {
    const matchId = game.matchId || game.id;
    if (!gamesByMatch.has(matchId)) gamesByMatch.set(matchId, []);
    gamesByMatch.get(matchId).push(game);
  }

  return [...gamesByMatch.entries()].map(([id, games]) => {
    games.sort((gameA, gameB) => new Date(gameA.date) - new Date(gameB.date));
    const scores = Object.fromEntries(state.players.map((player) => [
      player.id,
      games.reduce((score, game) => score + (game.results[player.id]?.dice || 0), 0)
    ]));
    const achievements = Object.fromEntries(state.players.map((player) => [
      player.id,
      Object.fromEntries(CATEGORIES.map((category) => [
        category,
        games.reduce((sum, game) => {
          const result = game.results[player.id]?.achievements;
          return sum + (result?.[category] || 0) + (category === "10000" ? result?.["1000"] || 0 : 0);
        }, 0)
      ]))
    ]));
    const completedMatch = state.matches.find((match) => match.id === id);

    return {
      id,
      games,
      day: gameDay(games[0]),
      latestGame: games.at(-1),
      scores,
      achievements,
      winnerIds: completedMatch?.winnerIds || [],
      completed: Boolean(completedMatch || games.some((game) => game.matchEnded))
    };
  });
}

function migrateMatchTracking(savedState) {
  if (typeof savedState.currentMatchId === "string" && Array.isArray(savedState.matches)) {
    for (const game of savedState.games) {
      if (typeof game.matchId !== "string") game.matchId = savedState.currentMatchId;
    }
    return;
  }

  const legacyMatchId = createMatchId();
  savedState.matches = Array.isArray(savedState.matches) ? savedState.matches : [];
  savedState.currentMatchId = legacyMatchId;
  savedState.games.forEach((game) => { game.matchId = legacyMatchId; });

  if (!savedState.games.length) return;
  const scores = matchScores(legacyMatchId, savedState);
  const highestScore = Math.max(...Object.values(scores));
  if (highestScore <= MATCH_SCORE_LIMIT) return;

  const lastGame = savedState.games.at(-1);
  const winnerIds = savedState.players
    .filter((player) => scores[player.id] === highestScore)
    .map((player) => player.id);
  lastGame.matchEnded = true;
  savedState.matches.push({ id: legacyMatchId, winnerIds, scores, completedAt: lastGame.date });
  savedState.currentMatchId = createMatchId();
}

function loadState() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return emptyState();
  const state = JSON.parse(stored);
  if (!state || !Array.isArray(state.players) || !Array.isArray(state.games)) {
    throw new Error("Die gespeicherten Spieldaten haben ein ungültiges Format.");
  }
  migrateMatchTracking(state);
  return state;
}

let state;
let selectedCalendarDay;
let displayedCalendarMonth;
const message = document.querySelector("#app-message");

function showMessage(text) {
  message.textContent = text;
  message.hidden = !text;
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function gameDay(game) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(game.day || "")) return game.day;
  return localDateKey(new Date(game.date));
}

function dateFromKey(day) {
  return new Date(`${day}T12:00:00`);
}

function totals() {
  const currentScores = matchScores(state.currentMatchId);
  return state.players.map((player) => {
    const result = { player, score: 0, wins: 0, achievements: Object.fromEntries(CATEGORIES.map((category) => [category, 0])) };
    result.score = currentScores[player.id];
    result.wins = state.matches.reduce((wins, match) => wins + ((match.winnerIds || []).includes(player.id) ? 1 : 0), 0);
    for (const game of state.games) {
      const entry = game.results[player.id];
      if (!entry) continue;
      for (const category of CATEGORIES) result.achievements[category] += entry.achievements[category] || 0;
      result.achievements["10000"] += entry.achievements["1000"] || 0;
    }
    return result;
  });
}

function renderPlayers() {
  const locked = state.games.length > 0;
  document.querySelector("#player-count").textContent = `${state.players.length} / 6`;
  document.querySelector("#players-list").innerHTML = state.players.map((player, index) => `
    <li class="player-setup-row">
      <span class="order-number">${index + 1}</span>
      <input name="name-${player.id}" aria-label="Name Spieler ${index + 1}" value="${escapeHtml(player.name)}" maxlength="24" required ${locked ? "readonly" : ""}>
      ${!locked && state.players.length > 2 ? `<button class="remove-player" type="button" data-remove-player="${escapeHtml(player.id)}" aria-label="${escapeHtml(player.name)} entfernen">×</button>` : ""}
    </li>`).join("");
  document.querySelector("#add-player").disabled = locked || state.players.length >= 6;
  document.querySelector("#add-player").textContent = locked ? "Reihenfolge festgelegt" : "＋ Spieler hinzufügen";
}

function renderStarter() {
  const select = document.querySelector("#starter");
  const current = select.value;
  const standings = totals();
  const hasCurrentMatchGames = state.games.some((game) => game.matchId === state.currentMatchId);
  const previousMatch = hasCurrentMatchGames ? null : state.matches.at(-1);
  const suggested = previousMatch?.scores
    ? state.players.reduce((lowest, player) => previousMatch.scores[player.id] < previousMatch.scores[lowest.id] ? player : lowest, state.players[0]).id
    : standings.find((standing) => standing.score === Math.min(...standings.map((row) => row.score)))?.player.id;
  select.innerHTML = state.players.map((player) => `
    <option value="${escapeHtml(player.id)}">${escapeHtml(player.name)}${player.id === suggested ? " · niedrigste Gesamtsumme" : ""}</option>`).join("");
  select.value = previousMatch ? suggested : state.players.some((player) => player.id === current) ? current : suggested;
}

function playersFromStarter(starterId) {
  const startIndex = state.players.findIndex((player) => player.id === starterId);
  if (startIndex < 1) return state.players;
  return [...state.players.slice(startIndex), ...state.players.slice(0, startIndex)];
}

function renderEntries() {
  document.querySelector("#game-entries").innerHTML = playersFromStarter(document.querySelector("#starter").value).map((player, index) => `
    <article class="entry-card" data-player-id="${escapeHtml(player.id)}">
      <h3>${index + 1}. ${escapeHtml(player.name)}</h3>
      <label class="dice-label" for="dice-${player.id}">Letzte Würfelzahl</label>
      <input class="dice-input" id="dice-${player.id}" name="dice-${player.id}" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" required>
      <span class="achievement-label">Erreichte Tausender (Anzahl)</span>
      <div class="achievement-grid">
        ${CATEGORIES.map((category) => `
          <label class="achievement-field" for="achievement-${player.id}-${category}">
            <span>${Number(category).toLocaleString("de-DE")}</span>
            <input id="achievement-${player.id}-${category}" name="achievement-${player.id}-${category}" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="0" aria-label="${category}er für ${escapeHtml(player.name)}">
          </label>`).join("")}
      </div>
    </article>`).join("");
}

function updateEntryOrder() {
  const container = document.querySelector("#game-entries");
  playersFromStarter(document.querySelector("#starter").value).forEach((player, index) => {
    const card = container.querySelector(`[data-player-id="${CSS.escape(player.id)}"]`);
    if (!card) return;
    card.querySelector("h3").textContent = `${index + 1}. ${player.name}`;
    container.append(card);
  });
}

function renderStats() {
  const summary = totals();
  const maxScore = Math.max(0, ...summary.map((row) => row.score));
  const scoreChart = document.querySelector("#score-chart");
  scoreChart.innerHTML = summary.length ? summary.map((row) => `
    <div class="chart-row">
      <span class="chart-name">${escapeHtml(row.player.name)}</span>
      <div class="chart-track" role="img" aria-label="${escapeHtml(row.player.name)}: ${row.score} Punkte">
        <div class="chart-fill" style="width:${maxScore ? (row.score / maxScore) * 100 : 0}%"></div>
      </div>
      <span class="chart-value">${row.score.toLocaleString("de-DE")}</span>
    </div>`).join("") : `<p class="empty-chart">Füge Spieler hinzu, um die Übersicht zu sehen.</p>`;

  const head = document.querySelector("#stats-head");
  head.innerHTML = `<th scope="col">Spieler</th><th scope="col">Siege</th>${CATEGORIES.map((category) => `<th scope="col">${Number(category).toLocaleString("de-DE")}</th>`).join("")}`;
  document.querySelector("#stats-body").innerHTML = summary.map((row) => `
    <tr><td>${escapeHtml(row.player.name)}</td><td>${row.wins}</td>
    ${CATEGORIES.map((category) => `<td>${row.achievements[category]}</td>`).join("")}</tr>`).join("");
  const achievementTotals = Object.fromEntries(CATEGORIES.map((category) => [
    category,
    summary.reduce((sum, row) => sum + row.achievements[category], 0)
  ]));
  document.querySelector("#stats-foot").innerHTML = `
    <tr>
      <td>Gesamt</td><td></td>
      ${CATEGORIES.map((category) => `<td>${achievementTotals[category]}</td>`).join("")}
    </tr>`;
  const matchCount = matchSummaries().length;
  document.querySelector("#game-count").textContent = `${matchCount} ${matchCount === 1 ? "Spiel" : "Spiele"}`;
}

function renderHistory() {
  const container = document.querySelector("#history-list");
  const exportButton = document.querySelector("#export-games");
  exportButton.disabled = state.games.length === 0;
  document.querySelector("#reset-games").disabled = state.games.length === 0;
  if (!state.games.length) {
    container.innerHTML = `<div class="empty-history">Noch keine Spiele gespeichert. Dein erster Eintrag erscheint hier.</div>`;
    return;
  }
  const groups = new Map();
  for (const match of matchSummaries()) {
    const day = match.day;
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(match);
  }
  container.innerHTML = [...groups.entries()].sort(([dayA], [dayB]) => dayB.localeCompare(dayA)).map(([day, games]) => `
    <section class="day-group" aria-label="Spiele vom ${escapeHtml(new Date(`${day}T12:00:00`).toLocaleDateString("de-DE", { dateStyle: "full" }))}">
      <h3 class="day-heading">${escapeHtml(new Date(`${day}T12:00:00`).toLocaleDateString("de-DE", { dateStyle: "full" }))}</h3>
      ${[...games].reverse().map((match) => {
        const { latestGame } = match;
        const starter = state.players.find((player) => player.id === latestGame.starterId)?.name || "Unbekannt";
        const time = new Date(latestGame.date).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
        return `<article class="history-card">
          <div class="history-top"><div><div class="history-date">Spiel · ${match.games.length} ${match.games.length === 1 ? "Runde" : "Runden"} · ${time} Uhr${match.completed ? " · Spiel beendet" : ""}</div><div class="history-starter">Start: ${escapeHtml(starter)}</div></div>
          <button class="history-delete" type="button" data-delete-match="${escapeHtml(match.id)}" aria-label="Spiel vom ${escapeHtml(day)} mit ${match.games.length} ${match.games.length === 1 ? "Runde" : "Runden"} löschen">Löschen</button></div>
          <div class="history-results">${state.players.map((player) => {
            const isWinner = match.winnerIds.includes(player.id);
            return `<span class="history-result ${isWinner ? "winner" : ""}">${escapeHtml(player.name)} · ${match.scores[player.id].toLocaleString("de-DE")}${isWinner ? " ★" : ""}</span>`;
          }).join("")}</div>
        </article>`;
      }).join("")}
    </section>`).join("");
}

function renderCalendar() {
  const year = displayedCalendarMonth.getFullYear();
  const month = displayedCalendarMonth.getMonth();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const matchesPerDay = new Map();
  const allMatches = matchSummaries();
  for (const match of allMatches) {
    matchesPerDay.set(match.day, (matchesPerDay.get(match.day) || 0) + 1);
  }
  const completedMatches = allMatches.filter((match) => match.completed);

  document.querySelector("#calendar-month").textContent = new Date(year, month, 1)
    .toLocaleDateString("de-DE", { month: "long", year: "numeric" });
  const cells = Array.from({ length: firstWeekday }, () => `<span class="calendar-empty" aria-hidden="true"></span>`);
  for (let dayNumber = 1; dayNumber <= daysInMonth; dayNumber += 1) {
    const day = localDateKey(new Date(year, month, dayNumber));
    const gameCount = matchesPerDay.get(day) || 0;
    const classes = ["calendar-day", gameCount ? "has-games" : "", day === selectedCalendarDay ? "selected" : "", day === localDateKey() ? "today" : ""]
      .filter(Boolean).join(" ");
    const label = dateFromKey(day).toLocaleDateString("de-DE", { dateStyle: "full" });
    cells.push(`<button class="${classes}" type="button" data-calendar-day="${day}" aria-label="${label}${gameCount ? `, ${gameCount} ${gameCount === 1 ? "Spiel" : "Spiele"}` : ", keine Spiele"}" aria-pressed="${day === selectedCalendarDay}">
      <span>${dayNumber}</span>${gameCount ? `<span class="calendar-game-count">${gameCount}</span>` : ""}
    </button>`);
  }
  document.querySelector("#calendar-grid").innerHTML = cells.join("");

  const selectedDate = dateFromKey(selectedCalendarDay);
  document.querySelector("#calendar-day-heading").textContent = `Spiele am ${selectedDate.toLocaleDateString("de-DE", { dateStyle: "full" })}`;
  const games = completedMatches.filter((match) => match.day === selectedCalendarDay)
    .sort((matchA, matchB) => new Date(matchB.latestGame.date) - new Date(matchA.latestGame.date));
  const results = document.querySelector("#calendar-day-results");
  if (!games.length) {
    const hasUnfinishedMatch = allMatches.some((match) => match.day === selectedCalendarDay);
    results.innerHTML = `<p class="calendar-empty-results">${hasUnfinishedMatch ? "Für diesen Tag gibt es noch kein abgeschlossenes Spiel." : "An diesem Tag wurden keine Spiele erfasst."}</p>`;
    return;
  }
  results.innerHTML = games.map((game, gameIndex) => {
    const starter = state.players.find((player) => player.id === game.latestGame.starterId)?.name || "Unbekannt";
    const time = new Date(game.latestGame.date).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    return `<article class="calendar-result-card">
      <div class="calendar-result-heading"><strong>Spiel ${gameIndex + 1} · ${game.games.length} ${game.games.length === 1 ? "Runde" : "Runden"}${game.completed ? " · Spiel beendet" : ""}</strong><span>${time} Uhr · Start: ${escapeHtml(starter)}</span></div>
      <div class="calendar-player-results">${state.players.map((player) => {
        const achievements = CATEGORIES
          .filter((category) => game.achievements[player.id][category] > 0)
          .map((category) => `${Number(category).toLocaleString("de-DE")}er × ${game.achievements[player.id][category]}`);
        const isWinner = game.winnerIds.includes(player.id);
        return `<div class="calendar-player-result">
          <strong>${escapeHtml(player.name)}${isWinner ? " ★" : ""}</strong>
          <span>${game.scores[player.id].toLocaleString("de-DE")} Punkte${achievements.length ? ` · ${achievements.join(" · ")}` : ""}</span>
        </div>`;
      }).join("")}</div>
    </article>`;
  }).join("");
}

function moveCalendarMonth(offset) {
  const year = displayedCalendarMonth.getFullYear();
  const month = displayedCalendarMonth.getMonth() + offset;
  const dayNumber = dateFromKey(selectedCalendarDay).getDate();
  const targetMonth = new Date(year, month, 1);
  const targetDay = Math.min(dayNumber, new Date(year, month + 1, 0).getDate());
  displayedCalendarMonth = targetMonth;
  selectedCalendarDay = localDateKey(new Date(year, month, targetDay));
  renderCalendar();
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function exportGames() {
  const rows = [[
    "Spieltag", "Spiel-Nr. am Tag", "Uhrzeit", "Startspieler", "Spieler",
    "Letzte Würfelzahl", "Sieg", ...CATEGORIES.map((category) => `${Number(category).toLocaleString("de-DE")}er`)
  ]];
  const gamesByDay = new Map();
  for (const game of state.games) {
    const day = gameDay(game);
    if (!gamesByDay.has(day)) gamesByDay.set(day, []);
    gamesByDay.get(day).push(game);
  }
  for (const [day, games] of [...gamesByDay.entries()].sort(([dayA], [dayB]) => dayA.localeCompare(dayB))) {
    games.sort((gameA, gameB) => new Date(gameA.date) - new Date(gameB.date));
    games.forEach((game, gameIndex) => {
      const highest = Math.max(...state.players.map((player) => game.results[player.id]?.dice ?? -1));
      const starter = state.players.find((player) => player.id === game.starterId)?.name || "Unbekannt";
      const time = new Date(game.date).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
      for (const player of state.players) {
        const result = game.results[player.id] || { dice: 0, achievements: {} };
        const achievementCount = (category) => (result.achievements[category] || 0)
          + (category === "10000" ? result.achievements["1000"] || 0 : 0);
        rows.push([
          day, gameIndex + 1, time, starter, player.name, result.dice,
          result.dice === highest ? "Ja" : "Nein",
          ...CATEGORIES.map((category) => achievementCount(category))
        ]);
      }
    });
  }
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `zehntausender-spielstaende-${localDateKey()}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function render() {
  renderPlayers();
  renderStarter();
  renderEntries();
  renderStats();
  renderCalendar();
  renderHistory();
  const matchCompleted = state.matches.some((match) => match.id === state.currentMatchId);
  document.querySelector("#game-day-field").hidden = matchCompleted;
  document.querySelector("#starter-label").hidden = matchCompleted;
  document.querySelector("#starter").hidden = matchCompleted;
  document.querySelector("#game-form").hidden = matchCompleted;
  document.querySelector("#start-next-match").hidden = !matchCompleted;
}

function showMatchEndedDialog() {
  const match = state.matches.find((entry) => entry.id === state.currentMatchId);
  if (!match) return;
  const results = state.players
    .map((player) => ({ player, score: match.scores[player.id] || 0, winner: match.winnerIds.includes(player.id) }))
    .sort((resultA, resultB) => resultB.score - resultA.score);
  document.querySelector("#match-ended-results").innerHTML = results.map(({ player, score, winner }) => `
    <div class="match-ended-result ${winner ? "winner" : ""}">
      <strong>${escapeHtml(player.name)}${winner ? " ★" : ""}</strong>
      <span>${score.toLocaleString("de-DE")} Punkte</span>
    </div>`).join("");
  document.querySelector("#match-ended-dialog").showModal();
}

function startNextMatch() {
  if (!state.matches.some((match) => match.id === state.currentMatchId)) return;
  const dialog = document.querySelector("#match-ended-dialog");
  if (dialog.open) dialog.close();
  state.currentMatchId = createMatchId();
  persist();
  showMessage("");
  render();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[character]);
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.body.dataset.theme = isDark ? "dark" : "light";
  const button = document.querySelector("#theme-toggle");
  button.innerHTML = isDark
    ? `<span aria-hidden="true">☀</span><span class="theme-toggle-label">Hell</span>`
    : `<span aria-hidden="true">☾</span><span class="theme-toggle-label">Dunkel</span>`;
  button.setAttribute("aria-label", `${isDark ? "Helles" : "Dunkles"} Design aktivieren`);
  button.title = `${isDark ? "Helles" : "Dunkles"} Design aktivieren`;
  document.querySelector('meta[name="theme-color"]').content = isDark ? "#111b2d" : "#f5f7fb";
}

document.querySelector("#theme-toggle").addEventListener("click", () => {
  const nextTheme = document.body.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  applyTheme(nextTheme);
});

const menuToggle = document.querySelector("#menu-toggle");
const mainMenu = document.querySelector("#main-menu");

menuToggle.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Menü öffnen" : "Menü schließen");
  mainMenu.hidden = isOpen;
});

mainMenu.addEventListener("click", (event) => {
  const target = event.target.closest("[data-view-target]");
  if (!target) return;
  const view = target.dataset.viewTarget;
  document.querySelector("#main-content").dataset.view = view;
  document.querySelectorAll("[data-view-section]").forEach((section) => {
    section.hidden = section.dataset.viewSection !== view;
  });
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Menü öffnen");
  mainMenu.hidden = true;
  document.querySelector("#main-content").scrollIntoView({ behavior: "smooth", block: "start" });
});

document.querySelector("#dialog-start-next-match").addEventListener("click", startNextMatch);
document.querySelector("#dialog-dismiss").addEventListener("click", () => {
  document.querySelector("#match-ended-dialog").close();
});
document.querySelector("#start-next-match").addEventListener("click", startNextMatch);

document.querySelector("#players-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const names = state.players.map((player) => String(form.get(`name-${player.id}`) || "").trim());
  if (names.some((name) => !name)) {
    showMessage("Bitte gib für alle Spieler einen Namen ein.");
    return;
  }
  state.players.forEach((player, index) => { player.name = names[index]; });
  persist();
  showMessage("");
  render();
});

document.querySelector("#add-player").addEventListener("click", () => {
  if (state.games.length || state.players.length >= 6) return;
  state.players.push(createPlayer(state.players.length));
  persist();
  render();
});

document.querySelector("#starter").addEventListener("change", updateEntryOrder);
document.querySelector("#export-games").addEventListener("click", exportGames);
document.querySelector("#calendar-prev").addEventListener("click", () => moveCalendarMonth(-1));
document.querySelector("#calendar-next").addEventListener("click", () => moveCalendarMonth(1));
document.querySelector("#calendar-grid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-calendar-day]");
  if (!button) return;
  selectedCalendarDay = button.dataset.calendarDay;
  renderCalendar();
});

document.querySelector("#players-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-player]");
  if (!button || state.games.length || state.players.length <= 2) return;
  state.players = state.players.filter((player) => player.id !== button.dataset.removePlayer);
  persist();
  render();
});

document.querySelector("#game-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const results = {};
  for (const player of state.players) {
    const diceInput = String(form.get(`dice-${player.id}`) || "").trim();
    const dice = Number(diceInput);
    const achievementInputs = CATEGORIES.map((category) => [
      category,
      String(form.get(`achievement-${player.id}-${category}`) || "").trim()
    ]);
    const achievements = Object.fromEntries(achievementInputs.map(([category, value]) => [category, Number(value || 0)]));
    if (!/^\d+$/.test(diceInput) || !Number.isSafeInteger(dice) || Object.values(achievements).some((value) => !Number.isSafeInteger(value) || value < 0)
      || achievementInputs.some(([, value]) => value && !/^\d+$/.test(value))) {
      showMessage("Bitte nur ganze, nicht negative Zahlen eintragen.");
      return;
    }
    results[player.id] = { dice, achievements };
  }
  const names = new FormData(document.querySelector("#players-form"));
  for (const player of state.players) {
    const name = String(names.get(`name-${player.id}`) || "").trim();
    if (!name) {
      showMessage("Bitte gib für alle Spieler einen Namen ein und speichere sie.");
      return;
    }
    player.name = name;
  }
  const selectedDay = document.querySelector("#game-day").value;
  if (!selectedDay) {
    showMessage("Bitte wähle einen Spieltag aus.");
    return;
  }
  const game = {
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    day: selectedDay,
    starterId: document.querySelector("#starter").value,
    matchId: state.currentMatchId,
    results
  };
  state.games.push(game);
  const scores = matchScores(state.currentMatchId);
  const highestScore = Math.max(...Object.values(scores));
  const matchEnded = highestScore > MATCH_SCORE_LIMIT;
  if (matchEnded) {
    const winnerIds = state.players
      .filter((player) => scores[player.id] === highestScore)
      .map((player) => player.id);
    game.matchEnded = true;
    state.matches.push({ id: state.currentMatchId, winnerIds, scores, completedAt: game.date });
  }
  selectedCalendarDay = selectedDay;
  displayedCalendarMonth = dateFromKey(selectedDay);
  persist();
  const standings = totals();
  const lowest = Math.min(...standings.map((standing) => standing.score));
  document.querySelector("#starter").value = standings.find((standing) => standing.score === lowest).player.id;
  showMessage(matchEnded ? "" : "Runde gespeichert.");
  render();
  if (matchEnded) showMatchEndedDialog();
});

document.querySelector("#game-form").addEventListener("focusin", (event) => {
  const input = event.target.closest('input[inputmode="numeric"]');
  if (input) input.select();
});

document.querySelector("#history-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete-match]");
  if (!button) return;
  const matchId = button.dataset.deleteMatch;
  const match = matchSummaries().find((summary) => summary.id === matchId);
  if (!match || !confirm(`Dieses Spiel mit ${match.games.length} ${match.games.length === 1 ? "Runde" : "Runden"} und allen Ergebnissen wirklich löschen?`)) return;
  state.games = state.games.filter((game) => game.matchId !== matchId);
  state.matches = state.matches.filter((completedMatch) => completedMatch.id !== matchId);
  persist();
  showMessage("");
  render();
});

document.querySelector("#reset-games").addEventListener("click", () => {
  if (!state.games.length) return;
  if (!confirm("Alle gespeicherten Spiele und Spielstände wirklich löschen? Spielernamen und Reihenfolge bleiben erhalten.")) return;
  state.games = [];
  state.matches = [];
  state.currentMatchId = createMatchId();
  selectedCalendarDay = localDateKey();
  displayedCalendarMonth = dateFromKey(selectedCalendarDay);
  persist();
  showMessage("Alle Spielstände wurden gelöscht. Spielernamen und Reihenfolge bleiben erhalten.");
  render();
});

try {
  applyTheme(localStorage.getItem(THEME_STORAGE_KEY) || "light");
  document.querySelector("#game-day").value = localDateKey();
  state = loadState();
  if (state.players.length < 2 || state.players.length > 6) throw new Error("Die Anzahl gespeicherter Spieler muss zwischen zwei und sechs liegen.");
  selectedCalendarDay = state.games.length
    ? [...state.games].map(gameDay).sort().at(-1)
    : localDateKey();
  displayedCalendarMonth = dateFromKey(selectedCalendarDay);
  render();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch((error) => {
      console.error("Service Worker konnte nicht registriert werden:", error);
      showMessage("Offline-Speicherung konnte nicht aktiviert werden. Bitte lade die App erneut.");
    });
  }
} catch (error) {
  console.error("Spieldaten konnten nicht geladen werden:", error);
  state = emptyState();
  render();
  showMessage("Gespeicherte Daten konnten nicht geladen werden. Die App wurde mit einer leeren Runde gestartet.");
}
