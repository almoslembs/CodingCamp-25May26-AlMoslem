/* ============================================================
   Expense & Budget Visualizer — app.js
   Architecture: unidirectional data-flow, no framework
   Modules: StorageService, Validator, CategoryManager,
            TransactionManager, BalanceRenderer, ListRenderer,
            ChartManager, ThemeManager, SortManager,
            FormController, App
   ============================================================ */

/* ============================================================
   Currency Formatter (instantiated once, reused everywhere)
   ============================================================ */
const fmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

/* ============================================================
   In-Memory State (single source of truth)
   ============================================================ */
const state = {
  transactions: [],   // Transaction[]
  categories:   [],   // Category[]
  sortKey:      'default',
  theme:        'light'
};

/* ============================================================
   StorageService
   ============================================================ */
const StorageService = (function () {
  function isAvailable() {
    try {
      const probe = '__ebv_probe__';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return true;
    } catch (e) {
      return false;
    }
  }

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      console.warn('[StorageService] read error for key "' + key + '":', e);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error('[StorageService] write error for key "' + key + '":', e);
      const err = new Error('Storage write failed: ' + e.message);
      err.name = 'StorageError';
      throw err;
    }
  }

  return { isAvailable, read, write };
})();

/* ============================================================
   Validator
   ============================================================ */
const Validator = (function () {
  function validateTransaction({ name, amount, category }) {
    const errors = {};

    // name
    if (!name || name.trim().length === 0) {
      errors.name = 'Item name is required.';
    } else if (name.trim().length > 100) {
      errors.name = 'Item name must be 100 characters or fewer.';
    }

    // amount
    const trimmedAmt = String(amount).trim();
    if (trimmedAmt === '') {
      errors.amount = 'Amount is required.';
    } else {
      const val = parseFloat(trimmedAmt);
      if (isNaN(val)) {
        errors.amount = 'Amount must be a number.';
      } else if (val < 0.01 || val > 999999999.99) {
        errors.amount = 'Amount must be between 0.01 and 999,999,999.99.';
      }
    }

    // category
    if (!category || category === '') {
      errors.category = 'Category is required.';
    }

    return { valid: Object.keys(errors).length === 0, errors };
  }

  function validateCategory(name, existingCategories) {
    if (!name || name.trim().length === 0) {
      return { valid: false, error: 'Category name is required.' };
    }
    if (name.trim().length > 50) {
      return { valid: false, error: 'Category name must be 50 characters or fewer.' };
    }
    const lower = name.trim().toLowerCase();
    if (existingCategories.some(c => c.name.toLowerCase() === lower)) {
      return { valid: false, error: 'Category already exists.' };
    }
    const customCount = existingCategories.filter(c => !c.isDefault).length;
    if (customCount >= 20) {
      return { valid: false, error: 'Maximum of 20 custom categories reached.' };
    }
    return { valid: true };
  }

  return { validateTransaction, validateCategory };
})();

/* ============================================================
   CategoryManager
   ============================================================ */
const CategoryManager = (function () {
  const DEFAULT_CATEGORIES = ['Food', 'Transport', 'Fun'];

  const COLOR_PALETTE = [
    '#4CAF50', '#2196F3', '#FF9800', '#E91E63', '#9C27B0',
    '#00BCD4', '#FF5722', '#8BC34A', '#FFC107', '#3F51B5',
    '#009688', '#F44336', '#CDDC39', '#795548', '#607D8B',
    '#FF4081', '#00E676', '#40C4FF', '#FFAB40', '#EA80FC'
  ];

  function init(customNames) {
    state.categories = DEFAULT_CATEGORIES.map(name => ({ name, isDefault: true }));
    (customNames || []).forEach(name => {
      if (name && typeof name === 'string') {
        state.categories.push({ name: name.trim(), isDefault: false });
      }
    });
    _renderSelector();
  }

  function addCustom(name) {
    const result = Validator.validateCategory(name, state.categories);
    if (!result.valid) {
      document.getElementById('error-custom-category').textContent = result.error;
      return false;
    }
    document.getElementById('error-custom-category').textContent = '';
    const trimmed = name.trim();
    state.categories.push({ name: trimmed, isDefault: false });
    _persistCustom();
    _renderSelector();
    // select the new category
    document.getElementById('item-category').value = trimmed;
    return true;
  }

  function getAll() {
    return state.categories;
  }

  function getColorForCategory(name) {
    const idx = state.categories.findIndex(c => c.name === name);
    return COLOR_PALETTE[(idx < 0 ? 0 : idx) % COLOR_PALETTE.length];
  }

  function _renderSelector() {
    const sel = document.getElementById('item-category');
    sel.innerHTML = state.categories
      .map(c => '<option value="' + _esc(c.name) + '">' + _esc(c.name) + '</option>')
      .join('');
  }

  function _persistCustom() {
    const customNames = state.categories
      .filter(c => !c.isDefault)
      .map(c => c.name);
    try {
      StorageService.write('ebv_custom_categories', customNames);
    } catch (e) {
      showNotification('Could not save category: storage unavailable.', 'error');
    }
  }

  return { DEFAULT_CATEGORIES, init, addCustom, getAll, getColorForCategory };
})();

/* ============================================================
   TransactionManager
   ============================================================ */
const TransactionManager = (function () {
  const SORT_COMPARATORS = {
    'default':     (a, b) => a.createdAt - b.createdAt,
    'amount-asc':  (a, b) => a.amount - b.amount,
    'amount-desc': (a, b) => b.amount - a.amount,
    'category-az': (a, b) => a.category.localeCompare(b.category),
    'category-za': (a, b) => b.category.localeCompare(a.category)
  };

  function add({ name, amount, category }) {
    const tx = {
      id:        crypto.randomUUID(),
      name:      name.trim(),
      amount:    parseFloat(amount),
      category:  category,
      createdAt: Date.now()
    };
    const prev = state.transactions.slice();
    state.transactions.push(tx);
    try {
      StorageService.write('ebv_transactions', state.transactions);
    } catch (e) {
      state.transactions = prev;
      showNotification('Could not save transaction: storage unavailable.', 'error');
      return;
    }
    _renderAll();
  }

  function remove(id) {
    const prev = state.transactions.slice();
    state.transactions = state.transactions.filter(t => t.id !== id);
    try {
      StorageService.write('ebv_transactions', state.transactions);
    } catch (e) {
      state.transactions = prev;
      showNotification('Could not delete transaction: storage unavailable.', 'error');
      return;
    }
    _renderAll();
  }

  function getSorted() {
    const cmp = SORT_COMPARATORS[state.sortKey] || SORT_COMPARATORS['default'];
    return state.transactions.slice().sort(cmp);
  }

  function _renderAll() {
    BalanceRenderer.render();
    ListRenderer.render();
    ChartManager.update();
  }

  return { add, remove, getSorted };
})();

/* ============================================================
   BalanceRenderer
   ============================================================ */
const BalanceRenderer = (function () {
  function render() {
    const total = state.transactions.reduce((sum, t) => sum + t.amount, 0);
    document.getElementById('balance-display').textContent = fmt.format(total);
  }
  return { render };
})();

/* ============================================================
   ListRenderer
   ============================================================ */
const ListRenderer = (function () {
  function render() {
    const list = document.getElementById('transaction-list');
    const placeholder = document.getElementById('empty-placeholder');
    const sorted = TransactionManager.getSorted();

    if (sorted.length === 0) {
      list.innerHTML = '';
      placeholder.hidden = false;
      return;
    }

    placeholder.hidden = true;
    list.innerHTML = sorted.map(t => {
      const displayName = t.name.length > 50 ? t.name.slice(0, 50) + '\u2026' : t.name;
      return (
        '<li data-id="' + _esc(t.id) + '">' +
          '<span class="tx-name">' + _esc(displayName) + '</span>' +
          '<span class="tx-amount">' + fmt.format(t.amount) + '</span>' +
          '<span class="tx-category badge">' + _esc(t.category) + '</span>' +
          '<button class="delete-btn" aria-label="Delete ' + _esc(t.name) + '">Delete</button>' +
        '</li>'
      );
    }).join('');

    // Attach delete listeners
    list.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', function () {
        const id = this.closest('li').dataset.id;
        TransactionManager.remove(id);
      });
    });
  }

  return { render };
})();

/* ============================================================
   ChartManager
   ============================================================ */
const ChartManager = (function () {
  let chart = null;

  function init() {
    const canvas = document.getElementById('spending-chart');
    chart = new Chart(canvas, {
      type: 'pie',
      data: {
        labels: [],
        datasets: [{
          data: [],
          backgroundColor: []
        }]
      },
      options: {
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : '0.0';
                return ctx.label + ': ' + fmt.format(ctx.parsed) + ' (' + pct + '%)';
              }
            }
          }
        },
        responsive: true,
        maintainAspectRatio: true
      }
    });
  }

  function update() {
    const canvas = document.getElementById('spending-chart');
    const placeholder = document.getElementById('chart-placeholder');

    if (state.transactions.length === 0) {
      canvas.hidden = true;
      placeholder.hidden = false;
      return;
    }

    canvas.hidden = false;
    placeholder.hidden = true;

    // Aggregate totals per category
    const totals = {};
    state.transactions.forEach(t => {
      totals[t.category] = (totals[t.category] || 0) + t.amount;
    });

    const labels = Object.keys(totals).filter(k => totals[k] > 0);
    const data   = labels.map(k => totals[k]);
    const colors = labels.map(k => CategoryManager.getColorForCategory(k));

    if (chart) {
      chart.data.labels = labels;
      chart.data.datasets[0].data = data;
      chart.data.datasets[0].backgroundColor = colors;
      chart.update('none');
    }
  }

  return { init, update };
})();

/* ============================================================
   ThemeManager
   ============================================================ */
const ThemeManager = (function () {
  function _detectOS() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function init() {
    state.theme = StorageService.read('ebv_theme', _detectOS());
    apply(state.theme);
  }

  function apply(theme) {
    state.theme = theme;
    document.body.dataset.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
  }

  function toggle() {
    const next = state.theme === 'dark' ? 'light' : 'dark';
    apply(next);
    try {
      StorageService.write('ebv_theme', next);
    } catch (e) {
      showNotification('Could not save theme preference.', 'warning');
    }
  }

  return { init, apply, toggle };
})();

/* ============================================================
   SortManager
   ============================================================ */
const SortManager = (function () {
  function setSort(key) {
    state.sortKey = key;
    const sel = document.getElementById('sort-select');
    if (sel) sel.value = key;
    ListRenderer.render();
  }

  function getSort() {
    return state.sortKey;
  }

  return { setSort, getSort };
})();

/* ============================================================
   FormController
   ============================================================ */
const FormController = (function () {
  function init() {
    document.getElementById('transaction-form')
      .addEventListener('submit', function (e) {
        e.preventDefault();
        const name     = document.getElementById('item-name').value;
        const amount   = document.getElementById('item-amount').value;
        const category = document.getElementById('item-category').value;

        const { valid, errors } = Validator.validateTransaction({ name, amount, category });

        if (!valid) {
          showErrors(errors);
          return;
        }

        clearErrors();
        TransactionManager.add({ name, amount, category });
        reset();
      });
  }

  function showErrors(errors) {
    document.getElementById('error-name').textContent     = errors.name     || '';
    document.getElementById('error-amount').textContent   = errors.amount   || '';
    document.getElementById('error-category').textContent = errors.category || '';
  }

  function clearErrors() {
    document.getElementById('error-name').textContent     = '';
    document.getElementById('error-amount').textContent   = '';
    document.getElementById('error-category').textContent = '';
  }

  function reset() {
    document.getElementById('item-name').value    = '';
    document.getElementById('item-amount').value  = '';
    const sel = document.getElementById('item-category');
    if (sel.options.length > 0) sel.selectedIndex = 0;
  }

  return { init, showErrors, clearErrors, reset };
})();

/* ============================================================
   Notification Banner
   ============================================================ */
let _notifTimeout = null;

function showNotification(message, type) {
  const banner = document.getElementById('notification-banner');
  if (!banner) return;
  if (_notifTimeout) clearTimeout(_notifTimeout);
  banner.textContent = message;
  banner.dataset.type = type || 'warning';
  banner.hidden = false;
  _notifTimeout = setTimeout(() => { banner.hidden = true; }, 5000);
}

/* ============================================================
   Utility: HTML escape
   ============================================================ */
function _esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ============================================================
   App — Bootstrap
   ============================================================ */
const App = (function () {
  function start() {
    // 1. Theme (must be first to avoid flash)
    ThemeManager.init();

    // 2. Check localStorage availability
    if (!StorageService.isAvailable()) {
      showNotification('localStorage is unavailable. Data will not be saved.', 'warning');
    } else {
      // 3. Load transactions (filter out invalid records)
      const rawTx = StorageService.read('ebv_transactions', []);
      state.transactions = Array.isArray(rawTx)
        ? rawTx.filter(t =>
            t && typeof t.name === 'string' && t.name.length > 0 &&
            typeof t.amount === 'number' && !isNaN(t.amount) &&
            typeof t.category === 'string' && t.category.length > 0 &&
            typeof t.id === 'string'
          )
        : [];

      // 4. Load custom categories
      const customCats = StorageService.read('ebv_custom_categories', []);

      // 5. Init categories (merges defaults + custom)
      CategoryManager.init(customCats);
    }

    // 6. Wire up form
    FormController.init();

    // 7. Theme toggle button
    document.getElementById('theme-toggle')
      .addEventListener('click', ThemeManager.toggle);

    // 8. Sort dropdown
    document.getElementById('sort-select')
      .addEventListener('change', function () {
        SortManager.setSort(this.value);
      });

    // 9. Save custom category button
    document.getElementById('save-category-btn')
      .addEventListener('click', function () {
        const input = document.getElementById('new-category-name');
        if (CategoryManager.addCustom(input.value)) {
          input.value = '';
          document.getElementById('custom-category-panel').open = false;
        }
      });

    // 10. Chart.js check
    if (typeof Chart === 'undefined') {
      showNotification('Chart library failed to load. Pie chart unavailable.', 'error');
      document.getElementById('spending-chart').hidden = true;
      document.getElementById('chart-placeholder').hidden = false;
    } else {
      ChartManager.init();
    }

    // 11. Initial render
    BalanceRenderer.render();
    ListRenderer.render();
    ChartManager.update();
  }

  return { start };
})();

// Kick off
App.start();
