---
layout: base.njk
title: Examples & Showcase
templateEngineOverride: njk
---

<section class="examples-gallery" aria-labelledby="examples-heading">
  <div class="examples-hero">
    <h1 id="examples-heading">Examples</h1>
    <p class="examples-subtitle">Explore the capabilities of LitFlow through {{ examples.total }} live interactive examples.</p>
  </div>

  <div class="examples-controls">
    <div class="examples-search-row">
      <label for="examples-search" class="sr-only">Search examples by title, capability, or keyword</label>
      <input
        id="examples-search"
        class="examples-search-input"
        type="search"
        placeholder="Search examples (e.g., layout, hover, inspector, subflows, theming)..."
        autocomplete="off"
        spellcheck="false"
      >
      <button type="button" id="examples-reset-inline" class="examples-reset-btn" hidden>Clear filters</button>
    </div>

    <div class="examples-filter-row">
      <span class="filter-label" id="category-filter-label">Category</span>
      <div class="filter-group" role="group" aria-labelledby="category-filter-label">
        <button type="button" class="filter-chip" data-category="all" aria-pressed="true">
          All <span class="filter-count">{{ examples.total }}</span>
        </button>
        {% for category in examples.categories %}
        <button type="button" class="filter-chip" data-category="{{ category }}" aria-pressed="false">
          {{ category }}
        </button>
        {% endfor %}
      </div>
    </div>

    <div class="examples-filter-row">
      <span class="filter-label" id="difficulty-filter-label">Difficulty</span>
      <div class="filter-group" role="group" aria-labelledby="difficulty-filter-label">
        <button type="button" class="filter-chip" data-difficulty="all" aria-pressed="true">All levels</button>
        {% for level in examples.difficulties %}
        <button type="button" class="filter-chip filter-chip--difficulty" data-difficulty="{{ level }}" aria-pressed="false">{{ level | capitalize }}</button>
        {% endfor %}
      </div>
    </div>

    <p id="examples-status" class="examples-status" aria-live="polite">
      Showing {{ examples.total }} of {{ examples.total }} examples
    </p>
  </div>

  <ul id="examples-grid" class="examples-grid">
    {% for item in examples.items %}
    <li
      class="example-card"
      data-category="{{ item.category }}"
      data-difficulty="{{ item.difficulty }}"
      data-search="{{ (item.title + ' ' + item.description + ' ' + item.category + ' ' + item.difficulty + ' ' + item.slug + ' ' + item.tags.join(' ')) | lower }}"
    >
      <div class="example-card-meta">
        <span class="example-category">{{ item.category }}</span>
        <span class="badge-difficulty badge-difficulty--{{ item.difficulty }}">{{ item.difficulty | capitalize }}</span>
      </div>
      <h2 class="example-card-title">
        <a class="example-card-link" href="{{ item.entry }}">{{ item.title }}</a>
      </h2>
      <p class="example-card-desc">{{ item.description }}</p>
      <div class="example-tags" aria-label="Capabilities">
        {% for tag in item.tags %}
        <span class="example-tag">{{ tag }}</span>
        {% endfor %}
      </div>
    </li>
    {% endfor %}
  </ul>

  <div id="examples-empty" class="examples-empty" role="status" hidden>
    <p>No examples match your current search and filter selection.</p>
    <button type="button" id="examples-reset-empty" class="examples-reset-btn">Reset filters</button>
  </div>
</section>

<hr class="examples-divider">

<section class="examples-local-info">
  <h2>Run locally</h2>
  <p>To explore these examples and their source code locally:</p>
  <pre><code>git clone https://github.com/ghchinoy/litflow.git
cd litflow
pnpm install
pnpm dev</code></pre>
</section>

<script>
  (function () {
    const searchInput = document.getElementById('examples-search');
    const statusEl = document.getElementById('examples-status');
    const emptyEl = document.getElementById('examples-empty');
    const resetInlineBtn = document.getElementById('examples-reset-inline');
    const resetEmptyBtn = document.getElementById('examples-reset-empty');
    const categoryButtons = Array.from(document.querySelectorAll('button[data-category]'));
    const difficultyButtons = Array.from(document.querySelectorAll('button[data-difficulty]'));
    const cards = Array.from(document.querySelectorAll('#examples-grid .example-card'));
    const total = cards.length;

    let activeCategory = 'all';
    let activeDifficulty = 'all';

    function applyFilters() {
      const rawQuery = (searchInput.value || '').trim().toLowerCase();
      const terms = rawQuery ? rawQuery.split(/\s+/) : [];
      let visibleCount = 0;

      for (const card of cards) {
        const matchesCategory = activeCategory === 'all' || card.dataset.category === activeCategory;
        const matchesDifficulty = activeDifficulty === 'all' || card.dataset.difficulty === activeDifficulty;
        const haystack = card.dataset.search || '';
        const matchesQuery = terms.every((term) => haystack.includes(term));
        const visible = matchesCategory && matchesDifficulty && matchesQuery;
        card.hidden = !visible;
        if (visible) visibleCount += 1;
      }

      statusEl.textContent = 'Showing ' + visibleCount + ' of ' + total + ' examples';
      emptyEl.hidden = visibleCount > 0;
      resetInlineBtn.hidden = activeCategory === 'all' && activeDifficulty === 'all' && rawQuery === '';
    }

    function setPressed(buttons, activeAttr, activeValue) {
      for (const btn of buttons) {
        btn.setAttribute('aria-pressed', String(btn.dataset[activeAttr] === activeValue));
      }
    }

    function resetFilters() {
      activeCategory = 'all';
      activeDifficulty = 'all';
      searchInput.value = '';
      setPressed(categoryButtons, 'category', 'all');
      setPressed(difficultyButtons, 'difficulty', 'all');
      applyFilters();
      searchInput.focus();
    }

    for (const btn of categoryButtons) {
      btn.addEventListener('click', function () {
        activeCategory = btn.dataset.category || 'all';
        setPressed(categoryButtons, 'category', activeCategory);
        applyFilters();
      });
    }

    for (const btn of difficultyButtons) {
      btn.addEventListener('click', function () {
        activeDifficulty = btn.dataset.difficulty || 'all';
        setPressed(difficultyButtons, 'difficulty', activeDifficulty);
        applyFilters();
      });
    }

    searchInput.addEventListener('input', applyFilters);
    resetInlineBtn.addEventListener('click', resetFilters);
    resetEmptyBtn.addEventListener('click', resetFilters);
  })();
</script>
