const DEFAULT_DAYS = 7;
const MAX_DAYS = 31;
const HISTORY_REFRESH_INTERVAL = 15 * 60 * 1000;

const CARD_STYLES = `
  :host {
    display: block;
  }

  ha-card {
    border-radius: var(--ha-card-border-radius, 12px);
    height: 100%;
    overflow: hidden;
  }

  .content {
    padding: 12px;
  }

  .title-bar {
    align-items: center;
    display: flex;
    gap: 12px;
    justify-content: space-between;
    margin-bottom: 14px;
  }

  .heading {
    color: var(--primary-text-color);
    flex: 1;
    font-size: 1rem;
    font-weight: 600;
    line-height: 1.3;
    margin: 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .period {
    background: var(--secondary-background-color, #f2f3f5);
    border-radius: 999px;
    color: var(--secondary-text-color);
    flex: none;
    font-size: 0.75rem;
    padding: 5px 9px;
  }

  .table-scroll {
    overflow-x: auto;
    scrollbar-width: thin;
  }

  table {
    border-collapse: separate;
    border-spacing: 4px 0;
    table-layout: fixed;
    width: 100%;
  }

  thead {
    display: table-footer-group;
  }

  th,
  td {
    min-width: 40px;
    padding: 0 4px;
    text-align: center;
    white-space: nowrap;
  }

  thead th {
    color: var(--secondary-text-color);
    font-size: 0.75rem;
    font-weight: 500;
    background: var(--secondary-background-color, #f2f3f5);
    border-radius: 0 0 10px 10px;
    padding-bottom: 10px;
    padding-top: 6px;
  }

  tbody td {
    background: var(--secondary-background-color, #f2f3f5);
    border-radius: 10px 10px 0 0;
    color: var(--primary-text-color);
    font-variant-numeric: tabular-nums;
    font-size: 1.05rem;
    font-weight: 600;
    padding-bottom: 6px;
    padding-top: 12px;
  }

  .today {
    background: var(--primary-color);
    color: var(--text-primary-color, #fff);
  }

  .day-value.today {
    font-size: 1.1rem;
  }

  .status {
    color: var(--secondary-text-color);
    font-size: 0.875rem;
  }

  .status:not(:empty) {
    min-height: 1.25em;
    margin-top: 12px;
  }

  .status.error {
    color: var(--error-color);
  }
`;

const EDITOR_SCHEMA = [
  {
    name: "entity",
    label: "Daily total entity",
    required: true,
    selector: {
      entity: {
        domain: ["sensor", "counter"],
      },
    },
  },
  {
    name: "days",
    label: "Days to show",
    selector: {
      number: {
        min: 1,
        max: MAX_DAYS,
        step: 1,
        mode: "box",
      },
    },
  },
  {
    name: "title",
    label: "Title",
    selector: {
      text: {},
    },
  },
];

function getDateParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

function dateKey(date, timeZone) {
  const parts = getDateParts(date, timeZone);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getDayKeys(todayKey, days) {
  const [year, month, day] = todayKey.split("-").map(Number);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1, day - days + index + 1));
    return date.toISOString().slice(0, 10);
  });
}

function numericState(state) {
  if (state === undefined || state === null || state === "") {
    return null;
  }
  const value = Number(state);
  return Number.isFinite(value) ? value : null;
}

class HaDailyCountCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._historyValues = new Map();
    this._requestId = 0;
    this._lastHistoryRequest = 0;
    this._historyLoading = false;
    this._historyError = "";
    this._historyDateKey = "";
    this._renderedEntityState = undefined;
    this._renderedDateKey = "";
    this._renderedLocaleKey = "";
  }

  setConfig(config) {
    if (!config || typeof config.entity !== "string" || !config.entity) {
      throw new Error("Choose a sensor or counter entity for the daily total.");
    }

    const days = config.days ?? DEFAULT_DAYS;
    if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
      throw new Error(`Days must be a whole number between 1 and ${MAX_DAYS}.`);
    }

    this._config = { ...config, days };
    this._historyValues.clear();
    this._lastHistoryRequest = 0;
    this._historyError = "";
    this._render();
    this._refreshHistory();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) {
      return;
    }

    const todayKey = this._todayKey();
    const state = hass?.states[this._config.entity];
    const localeKey = this._localeKey();
    if (
      todayKey !== this._renderedDateKey ||
      state !== this._renderedEntityState ||
      localeKey !== this._renderedLocaleKey
    ) {
      this._render();
    }

    if (
      todayKey !== this._historyDateKey ||
      Date.now() - this._lastHistoryRequest >= HISTORY_REFRESH_INTERVAL
    ) {
      this._refreshHistory();
    }
  }

  getCardSize() {
    return 3;
  }

  getGridOptions() {
    return { columns: 12, rows: "auto", min_columns: 3 };
  }

  static getConfigElement() {
    return document.createElement("daily-count-card-editor");
  }

  static getStubConfig(hass, entities) {
    const candidateIds = Array.isArray(entities)
      ? entities
      : Object.keys(hass?.states ?? {});
    const states = hass?.states ?? {};
    const match =
      candidateIds.find((id) => id.startsWith("counter.")) ||
      candidateIds.find(
        (id) =>
          id.startsWith("sensor.") &&
          states[id]?.attributes?.state_class === "total_increasing",
      ) ||
      candidateIds.find((id) => id.startsWith("sensor."));
    return { entity: match ?? "", days: DEFAULT_DAYS };
  }

  _localeKey() {
    const language =
      this._hass?.locale?.language || this._hass?.language || "";
    return `${language}|${this._timeZone()}`;
  }

  _timeZone() {
    return this._hass?.config?.time_zone || "UTC";
  }

  _todayKey() {
    return dateKey(new Date(), this._timeZone());
  }

  async _refreshHistory() {
    if (!this._config || !this._hass) {
      return;
    }

    const requestId = ++this._requestId;
    const now = new Date();
    const todayKey = dateKey(now, this._timeZone());
    const dayKeys = getDayKeys(todayKey, this._config.days);
    const start = new Date(now.getTime() - (this._config.days + 2) * 86400000);
    this._historyDateKey = todayKey;
    this._lastHistoryRequest = Date.now();
    this._historyLoading = true;
    this._historyError = "";
    this._render();

    try {
      const history = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: start.toISOString(),
        end_time: now.toISOString(),
        entity_ids: [this._config.entity],
        include_start_time_state: true,
        significant_changes_only: false,
        minimal_response: false,
        no_attributes: true,
      });

      if (requestId !== this._requestId) {
        return;
      }

      const values = new Map(dayKeys.map((key) => [key, null]));
      const entityHistory = Array.isArray(history)
        ? history[0] ?? []
        : history[this._config.entity] ?? [];
      if (!Array.isArray(entityHistory)) {
        throw new Error("Home Assistant returned an invalid history response.");
      }

      for (const state of entityHistory) {
        const value = numericState(state.state ?? state.s);
        const changedAt =
          state.last_changed ??
          state.lc ??
          state.last_updated ??
          state.lu;
        if (value === null || changedAt === undefined || changedAt === null) {
          continue;
        }

        const changedAtDate = new Date(
          typeof changedAt === "number" ? changedAt * 1000 : changedAt,
        );
        if (Number.isNaN(changedAtDate.getTime())) {
          continue;
        }
        const key = dateKey(changedAtDate, this._timeZone());
        if (!values.has(key)) {
          continue;
        }

        const previous = values.get(key);
        values.set(key, previous === null ? value : Math.max(previous, value));
      }

      this._historyValues = values;
      this._lastHistoryRequest = Date.now();
    } catch (error) {
      if (requestId !== this._requestId) {
        return;
      }
      this._historyError =
        error instanceof Error ? error.message : "Unable to load entity history.";
    } finally {
      if (requestId === this._requestId) {
        this._historyLoading = false;
        this._render();
      }
    }
  }

  _render() {
    if (!this.shadowRoot || !this._config) {
      return;
    }

    if (!this._content) {
      const style = document.createElement("style");
      style.textContent = CARD_STYLES;

      const card = document.createElement("ha-card");
      const content = document.createElement("div");
      content.className = "content";

      const titleBar = document.createElement("div");
      titleBar.className = "title-bar";
      const heading = document.createElement("h2");
      heading.className = "heading";
      const period = document.createElement("span");
      period.className = "period";
      titleBar.append(heading, period);

      const table = document.createElement("table");
      table.setAttribute(
        "aria-label",
        `Daily totals for the last ${this._config.days} days`,
      );
      const tableHead = document.createElement("thead");
      const headerRow = document.createElement("tr");
      tableHead.append(headerRow);
      const tableBody = document.createElement("tbody");
      table.append(tableHead, tableBody);
      const tableScroll = document.createElement("div");
      tableScroll.className = "table-scroll";
      tableScroll.append(table);

      const status = document.createElement("div");
      status.className = "status";
      status.setAttribute("role", "status");

      content.append(titleBar, tableScroll, status);
      card.append(content);
      this.shadowRoot.append(style, card);
      this._heading = heading;
      this._period = period;
      this._table = table;
      this._headerRow = headerRow;
      this._tableBody = tableBody;
      this._status = status;
      this._content = content;
    }

    const todayKey = this._todayKey();
    const state = this._hass?.states[this._config.entity];
    const friendlyName = state
      ? this._hass?.formatEntityName?.(state) ||
        state.attributes?.friendly_name ||
        this._config.entity
      : this._config.entity;
    const title = this._config.title || friendlyName || this._config.entity;
    const liveValue = numericState(state?.state);
    const currentValue =
      liveValue ?? this._historyValues.get(todayKey) ?? null;
    const hasPriorDayHistory = [...this._historyValues].some(
      ([day, value]) => day !== todayKey && value !== null,
    );
    const hasAnyHistory = [...this._historyValues.values()].some(
      (value) => value !== null,
    );

    this._renderedEntityState = state;
    this._renderedDateKey = todayKey;
    this._renderedLocaleKey = this._localeKey();

    this._heading.textContent = title;
    this._period.textContent = `Last ${this._config.days} ${
      this._config.days === 1 ? "day" : "days"
    }`;
    this._renderTable();

    this._status.classList.toggle("error", Boolean(this._historyError));
    if (this._historyError) {
      this._status.textContent = `History unavailable: ${this._historyError}`;
    } else if (this._historyLoading) {
      this._status.textContent = "Loading history…";
    } else if (
      this._config.days > 1 &&
      currentValue !== null &&
      !hasPriorDayHistory
    ) {
      this._status.textContent =
        "Only today's value is available. No prior-day history found; check Recorder for this entity.";
    } else if (hasAnyHistory) {
      this._status.textContent = "";
    } else if (currentValue !== null) {
      this._status.textContent =
        "No numeric history found for this period. Check Recorder for this entity.";
    } else {
      this._status.textContent = "No recorded values for this period.";
    }
  }

  _formatNumber(value) {
    return new Intl.NumberFormat(
      this._hass?.locale?.language || this._hass?.language,
      { maximumFractionDigits: 2 },
    ).format(value);
  }

  _renderTable() {
    const todayKey = this._todayKey();
    const dayKeys = getDayKeys(todayKey, this._config.days);
    const dateFormat = new Intl.DateTimeFormat(
      this._hass?.locale?.language || this._hass?.language,
      { timeZone: "UTC", month: "short", day: "numeric" },
    );
    const weekdayFormat = new Intl.DateTimeFormat(
      this._hass?.locale?.language || this._hass?.language,
      { timeZone: "UTC", weekday: "short" },
    );
    const fullDateFormat = new Intl.DateTimeFormat(
      this._hass?.locale?.language || this._hass?.language,
      {
        timeZone: "UTC",
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      },
    );
    const headers = [];
    const values = [];
    const state = this._hass?.states[this._config.entity];
    const liveTodayValue = numericState(state?.state);
    for (const key of dayKeys) {
      const liveValue = key === todayKey ? liveTodayValue : null;
      const value = liveValue ?? this._historyValues.get(key) ?? null;
      const [year, month, day] = key.split("-").map(Number);
      const labelDate = new Date(Date.UTC(year, month - 1, day, 12));

      const dateHeader = document.createElement("th");
      dateHeader.scope = "col";
      if (key === todayKey) {
        dateHeader.className = "today";
      }
      const date = document.createElement("time");
      date.dateTime = key;
      date.title = fullDateFormat.format(labelDate);
      date.textContent =
        this._config.days <= 7
          ? weekdayFormat.format(labelDate)
          : dateFormat.format(labelDate);
      dateHeader.append(date);
      headers.push(dateHeader);

      const valueCell = document.createElement("td");
      valueCell.className = "day-value";
      if (key === todayKey) {
        valueCell.classList.add("today");
      }
      valueCell.textContent = value === null ? "—" : this._formatNumber(value);
      values.push(valueCell);
    }

    this._table.setAttribute(
      "aria-label",
      `Daily totals for the last ${this._config.days} days`,
    );
    this._table.style.minWidth = `${dayKeys.length * 50}px`;
    this._headerRow.replaceChildren(...headers);
    const valueRow = document.createElement("tr");
    valueRow.append(...values);
    this._tableBody.replaceChildren(valueRow);
  }
}

class HaDailyCountCardEditor extends HTMLElement {
  set hass(hass) {
    this._hass = hass;
    if (this._form) {
      this._form.hass = hass;
    }
    this._render();
  }

  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  connectedCallback() {
    this._render();
  }

  _render() {
    if (!this.isConnected || !this._hass) {
      return;
    }

    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (schema) => schema.label ?? schema.name;
      this._form.addEventListener("value-changed", (event) => {
        event.stopPropagation();
        const nextConfig = { ...this._config };
        for (const field of EDITOR_SCHEMA) {
          delete nextConfig[field.name];
        }
        Object.assign(nextConfig, event.detail.value);
        if (!nextConfig.title) {
          delete nextConfig.title;
        }
        if (nextConfig.days === "" || nextConfig.days === undefined) {
          delete nextConfig.days;
        }
        this._config = nextConfig;
        this.dispatchEvent(
          new CustomEvent("config-changed", {
            detail: { config: this._config },
            bubbles: true,
            composed: true,
          }),
        );
      });
      this.append(this._form);
    }

    this._form.hass = this._hass;
    this._form.schema = EDITOR_SCHEMA;
    this._form.data = {
      days: DEFAULT_DAYS,
      ...this._config,
    };
  }
}

if (!customElements.get("daily-count-card")) {
  customElements.define("daily-count-card", HaDailyCountCard);
}

if (!customElements.get("daily-count-card-editor")) {
  customElements.define("daily-count-card-editor", HaDailyCountCardEditor);
}

window.customCards = window.customCards || [];
if (
  !window.customCards.some((card) => card.type === "daily-count-card")
) {
  window.customCards.push({
    type: "daily-count-card",
    name: "Daily Count Card",
    description: "Lists daily totals for a configurable number of days.",
    preview: true,
    documentationURL: "https://github.com/derekpurdy/ha-daily-count-card",
  });
}
