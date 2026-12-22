/* Логіка інтерактивного Навігатора директора ліцею */

(function () {
  "use strict";

  const DATA = window.NAVIGATOR_DATA;
  const STORAGE_BOOKMARKS = "lyceum_nav_bookmarks_v1";
  const STORAGE_CHECKS = "lyceum_nav_checks_v1";

  const state = {
    view: "navigator",
    category: "all",
    search: "",
    selectedId: DATA.situations[0]?.id || null,
    onlySaved: false,
    bookmarks: loadJson(STORAGE_BOOKMARKS, []),
    checks: loadJson(STORAGE_CHECKS, {})
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore storage errors in private mode */
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.remove("show"), 2400);
  }

  function getCategoryName(id) {
    return DATA.categories.find((c) => c.id === id)?.name || id;
  }

  function urgencyClass(u) {
    if (u === "urgent") return "badge-urgent";
    if (u === "strategic") return "badge-strategic";
    return "badge-standard";
  }

  function getFilteredSituations() {
    const q = state.search.trim().toLowerCase();
    return DATA.situations.filter((item) => {
      if (state.onlySaved && !state.bookmarks.includes(item.id)) return false;
      if (state.category !== "all" && item.category !== state.category) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.summary,
        item.lawShort,
        item.lawRef,
        item.quote,
        item.explanation,
        item.note,
        ...(item.tags || []),
        ...(item.steps || []),
        ...(item.documents || [])
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function toggleBookmark(id, e) {
    if (e) e.stopPropagation();
    const idx = state.bookmarks.indexOf(id);
    if (idx === -1) {
      state.bookmarks.push(id);
      showToast("Додано до розділу «Обране»");
    } else {
      state.bookmarks.splice(idx, 1);
      showToast("Прибрано з «Обраного»");
    }
    saveJson(STORAGE_BOOKMARKS, state.bookmarks);
    updateBookmarkBadge();
    renderAll();
  }

  function updateBookmarkBadge() {
    const el = document.getElementById("savedCountBadge");
    if (el) el.textContent = state.bookmarks.length;
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(label))
        .catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(label);
    } catch {
      showToast("Не вдалося скопіювати");
    }
    document.body.removeChild(ta);
  }

  function switchView(viewName) {
    state.view = viewName;
    if (viewName === "saved") {
      state.onlySaved = true;
      state.category = "all";
      document.querySelectorAll(".view-panel").forEach((p) => p.classList.remove("active"));
      document.getElementById("view-navigator").classList.add("active");
    } else {
      state.onlySaved = false;
      document.querySelectorAll(".view-panel").forEach((p) => p.classList.remove("active"));
      document.getElementById(`view-${viewName}`).classList.add("active");
    }

    document.querySelectorAll(".nav-tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.view === viewName);
    });

    if (viewName === "navigator" || viewName === "saved") {
      renderAll();
    }
  }

  function renderQuickTags() {
    const wrap = document.getElementById("quickTags");
    wrap.innerHTML =
      '<span class="quick-tags-label">Швидкий пошук:</span>' +
      DATA.quickTags
        .map(
          (tag) =>
            `<button type="button" class="quick-tag" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`
        )
        .join("");

    wrap.querySelectorAll(".quick-tag").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById("searchInput");
        state.search = btn.dataset.tag;
        input.value = state.search;
        updateClearBtn();
        renderAll();
      });
    });
  }

  function renderCategories() {
    const wrap = document.getElementById("categoriesStrip");
    const base = state.onlySaved
      ? DATA.situations.filter((s) => state.bookmarks.includes(s.id))
      : DATA.situations;

    wrap.innerHTML = DATA.categories
      .map((cat) => {
        const count =
          cat.id === "all" ? base.length : base.filter((s) => s.category === cat.id).length;
        const active = state.category === cat.id ? "active" : "";
        return `<button type="button" class="cat-pill ${active}" data-cat="${cat.id}">
          <span>${escapeHtml(cat.name)}</span>
          <span class="cat-count">${count}</span>
        </button>`;
      })
      .join("");

    wrap.querySelectorAll(".cat-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.category = btn.dataset.cat;
        renderAll();
      });
    });
  }

  function renderList(filtered) {
    const list = document.getElementById("situationsList");
    const chip = document.getElementById("resultsChip");
    const noun = state.onlySaved ? "збережених" : "ситуацій";
    chip.textContent = `Знайдено: ${filtered.length} (${noun})`;

    if (filtered.length === 0) {
      list.innerHTML = `<div class="empty-state">
        <h4>${state.onlySaved ? "В «Обраному» поки немає ситуацій" : "За вашим запитом нічого не знайдено"}</h4>
        <p>${
          state.onlySaved
            ? "Натисніть на зірочку ☆ біля потрібної ситуації, щоб швидко повертатися до неї."
            : "Спробуйте змінити ключове слово або обрати категорію «Усі ситуації»."
        }</p>
        ${
          state.search || state.category !== "all"
            ? '<button type="button" class="btn btn-primary" id="resetFiltersBtn">Скинути фільтри</button>'
            : ""
        }
      </div>`;
      const reset = document.getElementById("resetFiltersBtn");
      if (reset) {
        reset.addEventListener("click", () => {
          state.search = "";
          state.category = "all";
          document.getElementById("searchInput").value = "";
          updateClearBtn();
          renderAll();
        });
      }
      return;
    }

    if (!filtered.some((s) => s.id === state.selectedId)) {
      state.selectedId = filtered[0].id;
    }

    list.innerHTML = filtered
      .map((s) => {
        const isActive = s.id === state.selectedId;
        const isSaved = state.bookmarks.includes(s.id);
        return `<div class="situation-card ${isActive ? "active" : ""}" data-id="${s.id}" role="button" tabindex="0">
          <div class="card-top">
            <div class="card-badges">
              <span class="badge badge-cat">${escapeHtml(getCategoryName(s.category))}</span>
              <span class="badge ${urgencyClass(s.urgency)}">${escapeHtml(s.urgencyLabel)}</span>
            </div>
            <button type="button" class="bookmark-mini ${isSaved ? "saved" : ""}" data-save="${s.id}" title="${
              isSaved ? "Прибрати з обраного" : "Додати до обраного"
            }" aria-label="Обране">${isSaved ? "★" : "☆"}</button>
          </div>
          <h3 class="card-title">${escapeHtml(s.title)}</h3>
          <p class="card-summary">${escapeHtml(s.summary)}</p>
          <div class="card-law-ref">⚖ ${escapeHtml(s.lawShort)}</div>
        </div>`;
      })
      .join("");

    list.querySelectorAll(".situation-card").forEach((card) => {
      card.addEventListener("click", () => {
        state.selectedId = card.dataset.id;
        renderList(filtered);
        renderDetail(filtered.find((s) => s.id === state.selectedId));
        if (window.innerWidth <= 980) {
          document.getElementById("detailPanel").scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          card.click();
        }
      });
    });

    list.querySelectorAll(".bookmark-mini").forEach((btn) => {
      btn.addEventListener("click", (e) => toggleBookmark(btn.dataset.save, e));
    });
  }

  function renderDetail(item) {
    const panel = document.getElementById("detailPanel");
    if (!item) {
      panel.innerHTML = `<div class="empty-state">
        <h4>Оберіть ситуацію зі списку</h4>
        <p>Тут з’явиться точне посилання на закон, цитата, юридичне роз’яснення та покроковий чекліст дій директора ліцею.</p>
      </div>`;
      return;
    }

    const isSaved = state.bookmarks.includes(item.id);
    const savedSteps = state.checks[item.id] || [];
    const doneCount = item.steps.filter((_, i) => savedSteps.includes(i)).length;

    panel.innerHTML = `<article class="detail-card">
      <div class="detail-header">
        <div class="detail-header-top">
          <div class="card-badges">
            <span class="badge badge-cat">${escapeHtml(getCategoryName(item.category))}</span>
            <span class="badge ${urgencyClass(item.urgency)}">${escapeHtml(item.urgencyLabel)}</span>
          </div>
        </div>
        <h2 class="detail-title">${escapeHtml(item.title)}</h2>
        <p class="detail-summary">${escapeHtml(item.summary)}</p>
        <div class="detail-actions">
          <a href="${escapeHtml(item.lawUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">
            Відкрити офіційний акт ↗
          </a>
          <button type="button" class="btn" id="copyQuoteBtn">Скопіювати цитату</button>
          <button type="button" class="btn" id="copyLinkBtn">Скопіювати посилання</button>
          <button type="button" class="btn ${isSaved ? "btn-saved" : ""}" id="toggleSaveBtn">
            ${isSaved ? "★ В обраному" : "☆ Зберегти"}
          </button>
          <button type="button" class="btn" id="printBtn">🖨 Роздрукувати пам’ятку</button>
        </div>
      </div>

      <div class="detail-body">
        <section class="section-block">
          <h3>📜 Нормативна підстава та цитата</h3>
          <div class="quote-box">
            <div class="quote-meta">
              <span class="quote-ref">${escapeHtml(item.lawRef)}</span>
              <span class="quote-type">${escapeHtml(item.quoteType)}</span>
            </div>
            <p class="quote-text">${escapeHtml(item.quote)}</p>
          </div>
        </section>

        <section class="section-block">
          <h3>⚖ Юридичне роз’яснення для директора ліцею</h3>
          <div class="explanation-box">
            <p>${escapeHtml(item.explanation)}</p>
          </div>
        </section>

        <section class="section-block">
          <h3>
            <span>✅ Покроковий алгоритм дій</span>
            <span class="steps-progress" id="stepsProgress">Виконано: ${doneCount} із ${item.steps.length}</span>
          </h3>
          <ul class="steps-list">
            ${item.steps
              .map((step, i) => {
                const checked = savedSteps.includes(i);
                return `<li class="step-item ${checked ? "done" : ""}" data-step="${i}">
                  <input type="checkbox" ${checked ? "checked" : ""} aria-label="Позначити крок ${i + 1}">
                  <span class="step-num">${i + 1}</span>
                  <span class="step-text">${escapeHtml(step)}</span>
                </li>`;
              })
              .join("")}
          </ul>
        </section>

        <section class="section-block">
          <h3>📁 Необхідні документи / накази / журнали</h3>
          <div class="docs-grid">
            ${item.documents.map((doc) => `<span class="doc-chip">${escapeHtml(doc)}</span>`).join("")}
          </div>
        </section>

        ${
          item.note
            ? `<section class="section-block">
                <div class="note-box"><strong>Важливий нюанс:</strong> ${escapeHtml(item.note)}</div>
              </section>`
            : ""
        }

        ${
          item.extraLinks && item.extraLinks.length
            ? `<section class="section-block">
                <h3>🔗 Пов’язані нормативні акти</h3>
                <div class="extra-links">
                  ${item.extraLinks
                    .map(
                      (l) =>
                        `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="extra-link">${escapeHtml(
                          l.label
                        )} ↗</a>`
                    )
                    .join("")}
                </div>
              </section>`
            : ""
        }
      </div>
    </article>`;

    document.getElementById("copyQuoteBtn").addEventListener("click", () => {
      copyText(`${item.lawRef}\n\n${item.quote}\n\nДжерело: ${item.lawUrl}`, "Цитату з реквізитами скопійовано");
    });

    document.getElementById("copyLinkBtn").addEventListener("click", () => {
      copyText(item.lawUrl, "Посилання на закон скопійовано");
    });

    document.getElementById("toggleSaveBtn").addEventListener("click", () => toggleBookmark(item.id));
    document.getElementById("printBtn").addEventListener("click", () => window.print());

    panel.querySelectorAll(".step-item").forEach((li) => {
      const idx = Number(li.dataset.step);
      const cb = li.querySelector('input[type="checkbox"]');
      const applyToggle = () => {
        const list = state.checks[item.id] ? [...state.checks[item.id]] : [];
        const pos = list.indexOf(idx);
        if (cb.checked && pos === -1) list.push(idx);
        if (!cb.checked && pos !== -1) list.splice(pos, 1);
        state.checks[item.id] = list;
        saveJson(STORAGE_CHECKS, state.checks);
        li.classList.toggle("done", cb.checked);
        const total = item.steps.filter((_, k) => list.includes(k)).length;
        document.getElementById("stepsProgress").textContent = `Виконано: ${total} із ${item.steps.length}`;
      };
      cb.addEventListener("change", applyToggle);
      li.addEventListener("click", (e) => {
        if (e.target !== cb) {
          cb.checked = !cb.checked;
          applyToggle();
        }
      });
    });
  }

  function renderLawsTable() {
    const body = document.getElementById("lawsTableBody");
    body.innerHTML = DATA.laws
      .map(
        (law) => `<tr>
          <td><strong>${escapeHtml(law.name)}</strong></td>
          <td>${escapeHtml(law.number)}</td>
          <td>${escapeHtml(law.articles)}</td>
          <td><span class="badge ${
            law.status.includes("Оновлений") || law.status.includes("01.09.2027")
              ? "badge-warn"
              : "badge-success badge-strategic"
          }">${escapeHtml(law.status)}</span></td>
          <td><a href="${escapeHtml(law.url)}" target="_blank" rel="noopener noreferrer" class="btn">Відкрити ↗</a></td>
        </tr>`
      )
      .join("");
  }

  function renderRoadmap() {
    const grid = document.getElementById("roadmapGrid");
    grid.innerHTML = DATA.milestones2027
      .map(
        (m) => `<div class="milestone-card ${m.highlight ? "highlight" : ""}">
          <span class="milestone-date">${escapeHtml(m.date)}</span>
          <h3>${escapeHtml(m.title)}</h3>
          <p>${escapeHtml(m.text)}</p>
          <button type="button" class="btn" data-jump="${m.jumpId}">Перейти до роз’яснення →</button>
        </div>`
      )
      .join("");

    grid.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        jumpToSituation(btn.dataset.jump);
      });
    });
  }

  function jumpToSituation(id) {
    state.category = "all";
    state.search = "";
    state.onlySaved = false;
    state.selectedId = id;
    document.getElementById("searchInput").value = "";
    updateClearBtn();
    switchView("navigator");
    setTimeout(() => {
      document.getElementById("detailPanel").scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  function updateClearBtn() {
    const btn = document.getElementById("clearSearchBtn");
    btn.classList.toggle("visible", state.search.length > 0);
  }

  function renderAll() {
    renderCategories();
    const filtered = getFilteredSituations();
    renderList(filtered);
    const current = filtered.find((s) => s.id === state.selectedId) || null;
    renderDetail(current);
  }

  function init() {
    renderQuickTags();
    renderLawsTable();
    renderRoadmap();
    updateBookmarkBadge();
    renderAll();

    document.querySelectorAll(".nav-tab").forEach((tab) => {
      tab.addEventListener("click", () => switchView(tab.dataset.view));
    });

    const input = document.getElementById("searchInput");
    input.addEventListener("input", () => {
      state.search = input.value;
      updateClearBtn();
      renderAll();
    });

    document.getElementById("clearSearchBtn").addEventListener("click", () => {
      state.search = "";
      input.value = "";
      updateClearBtn();
      input.focus();
      renderAll();
    });

    const open1666 = document.getElementById("open1666Btn");
    if (open1666) {
      open1666.addEventListener("click", () => jumpToSituation("psych-1666-model"));
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
