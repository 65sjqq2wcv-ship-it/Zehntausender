const STORAGE_KEY = "tausender-state-v1";
const THEME_STORAGE_KEY = "tausender-theme";
const CATEGORIES = ["1000", "2000", "3000", "4000", "5000", "6000", "10000"];

function createPlayer(index) {
  return { id: `p${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`, name: `Spieler ${index + 1}` };
}

function emptyState() {
  return { players: [createPlayer(0), createPlayer(1)], games: [] };
}

function loadState() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return emptyState();
  const state = JSON.parse(stored);
  if (!state || !Array.isArray(state.players) || !Array.isArray(state.games)) {
    throw new Error("Die gespeicherten Spieldaten haben ein ungültiges Format.");
  }
  return state;
}

let state;
const message = document.querySelector("#app-message");

function showMessage(text) {
  message.textContent = text;
  message.hidden = !text;
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function totals() {
  return state.players.map((player) => {
    const result = { player, score: 0, wins: 0, achievements: Object.fromEntries(CATEGORIES.map((category) => [category, 0])) };
    for (const game of state.games) {
      const entry = game.results[player.id];
      if (!entry) continue;
      result.score += entry.dice;
      for (const category of CATEGORIES) result.achievements[category] += entry.achievements[category] || 0;
      const highest = Math.max(...state.players.map((candidate) => game.results[candidate.id]?.dice ?? -1));
      if (entry.dice === highest) result.wins += 1;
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
  const lowest = Math.min(...standings.map((standing) => standing.score));
  const suggested = standings.find((standing) => standing.score === lowest)?.player.id;
  select.innerHTML = state.players.map((player) => `
    <option value="${escapeHtml(player.id)}">${escapeHtml(player.name)}${player.id === suggested ? " · niedrigste Gesamtsumme" : ""}</option>`).join("");
  select.value = state.players.some((player) => player.id === current) ? current : suggested;
}

function renderEntries() {
  document.querySelector("#game-entries").innerHTML = state.players.map((player, index) => `
    <article class="entry-card">
      <h3>${index + 1}. ${escapeHtml(player.name)}</h3>
      <label class="dice-label" for="dice-${player.id}">Letzte Würfelzahl</label>
      <input class="dice-input" id="dice-${player.id}" name="dice-${player.id}" type="number" min="0" step="1" inputmode="numeric" required>
      <span class="achievement-label">Erreichte Tausender (Anzahl)</span>
      <div class="achievement-grid">
        ${CATEGORIES.map((category) => `
          <label class="achievement-field" for="achievement-${player.id}-${category}">
            <span>${Number(category).toLocaleString("de-DE")}</span>
            <input id="achievement-${player.id}-${category}" name="achievement-${player.id}-${category}" type="number" min="0" step="1" value="0" inputmode="numeric" aria-label="${category}er für ${escapeHtml(player.name)}">
          </label>`).join("")}
      </div>
    </article>`).join("");
}

function renderStats() {
  const summary = totals();
  const totalScore = summary.reduce((sum, row) => sum + row.score, 0);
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
  head.innerHTML = `<th scope="col">Spieler</th><th scope="col">Summe</th><th scope="col">Siege</th>${CATEGORIES.map((category) => `<th scope="col">${Number(category).toLocaleString("de-DE")}</th>`).join("")}`;
  document.querySelector("#stats-body").innerHTML = summary.map((row) => `
    <tr><td>${escapeHtml(row.player.name)}</td><td><strong>${row.score.toLocaleString("de-DE")}</strong></td><td>${row.wins}</td>
    ${CATEGORIES.map((category) => `<td>${row.achievements[category]}</td>`).join("")}</tr>`).join("");
  const totalsByCategory = Object.fromEntries(CATEGORIES.map((category) => [category, summary.reduce((sum, row) => sum + row.achievements[category], 0)]));
  document.querySelector("#stats-foot").innerHTML = `<tr><td>Gesamt</td><td>${totalScore.toLocaleString("de-DE")}</td><td>${summary.reduce((sum, row) => sum + row.wins, 0)}</td>${CATEGORIES.map((category) => `<td>${totalsByCategory[category]}</td>`).join("")}</tr>`;
  document.querySelector("#game-count").textContent = `${state.games.length} ${state.games.length === 1 ? "Spiel" : "Spiele"}`;
}

function renderHistory() {
  const container = document.querySelector("#history-list");
  if (!state.games.length) {
    container.innerHTML = `<div class="empty-history">Noch keine Spiele gespeichert. Dein erster Eintrag erscheint hier.</div>`;
    return;
  }
  container.innerHTML = [...state.games].reverse().map((game) => {
    const high = Math.max(...state.players.map((player) => game.results[player.id]?.dice ?? -1));
    const starter = state.players.find((player) => player.id === game.starterId)?.name || "Unbekannt";
    const date = new Date(game.date).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
    return `<article class="history-card">
      <div class="history-top"><div><div class="history-date">${date}</div><div class="history-starter">Start: ${escapeHtml(starter)}</div></div>
      <button class="history-delete" type="button" data-delete="${escapeHtml(game.id)}" aria-label="Spiel vom ${date} löschen">Löschen</button></div>
      <div class="history-results">${state.players.map((player) => {
        const result = game.results[player.id];
        const achievements = CATEGORIES.reduce((sum, category) => sum + (result?.achievements[category] || 0), 0);
        return `<span class="history-result ${result?.dice === high ? "winner" : ""}">${escapeHtml(player.name)} · ${result?.dice ?? 0}${result?.dice === high ? " ★" : ""}${achievements ? ` · ${achievements} Erfolge` : ""}</span>`;
      }).join("")}</div>
    </article>`;
  }).join("");
}

function render() {
  renderPlayers();
  renderStarter();
  renderEntries();
  renderStats();
  renderHistory();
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
  document.querySelector('meta[name="theme-color"]').content = isDark ? "#171e2b" : "#f8fafb";
}

document.querySelector("#theme-toggle").addEventListener("click", () => {
  const nextTheme = document.body.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  applyTheme(nextTheme);
});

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
    const dice = Number(form.get(`dice-${player.id}`));
    const achievements = Object.fromEntries(CATEGORIES.map((category) => [category, Number(form.get(`achievement-${player.id}-${category}`))]));
    if (!Number.isSafeInteger(dice) || dice < 0 || Object.values(achievements).some((value) => !Number.isSafeInteger(value) || value < 0)) {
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
  state.games.push({ id: crypto.randomUUID(), date: new Date().toISOString(), starterId: document.querySelector("#starter").value, results });
  persist();
  const standings = totals();
  const lowest = Math.min(...standings.map((standing) => standing.score));
  document.querySelector("#starter").value = standings.find((standing) => standing.score === lowest).player.id;
  showMessage("Spiel gespeichert. Die Spielerreihenfolge ist jetzt festgelegt.");
  render();
});

document.querySelector("#history-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  if (!confirm("Dieses Spiel und seine Ergebnisse wirklich löschen?")) return;
  state.games = state.games.filter((game) => game.id !== button.dataset.delete);
  persist();
  showMessage("");
  render();
});

try {
  applyTheme(localStorage.getItem(THEME_STORAGE_KEY) || "light");
  state = loadState();
  if (state.players.length < 2 || state.players.length > 6) throw new Error("Die Anzahl gespeicherter Spieler muss zwischen zwei und sechs liegen.");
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
