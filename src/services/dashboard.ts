import http from "node:http";
import type { AppConfig } from "../types.js";
import type { TrackerStorage } from "./storage.js";

function sendJson(res: http.ServerResponse, statusCode: number, data: unknown): void {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function sendHtml(res: http.ServerResponse, html: string): void {
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(html);
}

function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>IDN Live Tracker &amp; Analytics</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #0b0d12;
      --surface: #121620;
      --surface-hover: #171c28;
      --border: rgba(255, 255, 255, 0.08);
      --border-strong: rgba(255, 255, 255, 0.16);
      --text: #f3f5f8;
      --muted: #9aa4b8;
      --dim: #667085;
      --accent: #e02424;
      --accent-soft: rgba(224, 36, 36, 0.14);
      --ok: #10b981;
      --ok-soft: rgba(16, 185, 129, 0.14);
      --mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      --sans: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --ease: cubic-bezier(0.16, 1, 0.3, 1);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--sans);
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; text-decoration: none; }
    .container {
      max-width: 1180px;
      margin: 0 auto;
      padding: 32px 24px 64px;
    }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      padding-bottom: 24px;
    }
    .title-group h1 {
      margin: 0;
      font-size: 1.35rem;
      font-weight: 700;
      letter-spacing: -0.025em;
    }
    .title-group p {
      margin: 4px 0 0;
      font-size: 0.875rem;
      color: var(--muted);
    }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .status-pill {
      font-size: 0.78rem;
      color: var(--muted);
      font-family: var(--mono);
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 8px 14px;
      border-radius: 6px;
      border: 1px solid var(--border-strong);
      background: var(--surface);
      color: var(--text);
      font-family: var(--sans);
      font-size: 0.82rem;
      font-weight: 500;
      cursor: pointer;
      transition: background 180ms var(--ease), border-color 180ms var(--ease);
    }
    .btn:hover { background: var(--surface-hover); border-color: rgba(255, 255, 255, 0.24); }
    .btn:focus-visible, select:focus-visible, input:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    /* Open Metric Strip (No card grid) */
    .metric-strip {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      border-top: 1px solid var(--border);
      border-bottom: 1px solid var(--border);
      margin-bottom: 36px;
    }
    @media (max-width: 820px) {
      .metric-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .metric-item {
      padding: 18px 20px 18px 0;
    }
    .metric-item + .metric-item {
      padding-left: 20px;
      border-left: 1px solid var(--border);
    }
    @media (max-width: 820px) {
      .metric-item + .metric-item { border-left: none; padding-left: 0; }
      .metric-item { border-bottom: 1px solid var(--border); padding: 14px 12px 14px 0; }
    }
    .metric-label {
      font-size: 0.8rem;
      color: var(--muted);
      font-weight: 500;
    }
    .metric-val {
      margin-top: 6px;
      font-size: 1.75rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
      color: var(--text);
    }
    .metric-val.is-muted {
      color: var(--dim);
    }
    .metric-val.is-live {
      color: #ff6b6b;
    }

    /* Sections separated by spacing & hairlines, never card-in-card */
    .section {
      margin-bottom: 40px;
    }
    .section-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      margin-bottom: 14px;
    }
    .section-title {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
      letter-spacing: -0.015em;
    }
    .section-sub {
      font-size: 0.8rem;
      color: var(--muted);
    }

    /* Compact Live Status Notice when idle */
    .live-idle-strip {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 14px;
      background: var(--surface);
      border-left: 2px solid var(--border-strong);
      border-radius: 4px;
      font-size: 0.86rem;
      color: var(--muted);
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .dot-idle { background: var(--dim); }
    .dot-live { background: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }

    .live-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 16px;
    }
    .live-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: border-color 180ms var(--ease), background 180ms var(--ease);
    }
    .live-card:hover {
      border-color: var(--border-strong);
      background: var(--surface-hover);
    }
    .live-cover {
      width: 100%;
      height: 152px;
      object-fit: cover;
      background: #181c26;
      display: block;
    }
    .live-body {
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex: 1;
    }
    .live-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .creator-inline {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      font-size: 0.83rem;
      color: var(--muted);
    }
    .creator-inline span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .avatar {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      object-fit: cover;
      background: #232836;
      flex-shrink: 0;
    }
    .live-title {
      font-size: 0.92rem;
      font-weight: 600;
      margin: 0;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 0.78rem;
      color: var(--muted);
      font-family: var(--mono);
    }

    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 0.7rem;
      font-weight: 600;
      letter-spacing: 0.03em;
      font-family: var(--mono);
    }
    .badge-live {
      background: var(--accent-soft);
      color: #ff7a7a;
    }
    .badge-ended {
      background: rgba(255, 255, 255, 0.06);
      color: var(--muted);
    }
    .badge-up {
      background: var(--ok-soft);
      color: #34d399;
    }

    .two-col {
      display: grid;
      grid-template-columns: 1.35fr 1fr;
      gap: 32px;
      padding-top: 28px;
      border-top: 1px solid var(--border);
    }
    @media (max-width: 900px) {
      .two-col { grid-template-columns: 1fr; gap: 28px; }
    }
    .chart-stage {
      background: var(--surface);
      border-radius: 8px;
      padding: 16px 16px 10px;
      border: 1px solid var(--border);
    }
    .calendar-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .calendar-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 9px 12px;
      background: var(--surface);
      border-radius: 6px;
      font-size: 0.83rem;
    }
    .calendar-date {
      font-family: var(--mono);
      color: var(--muted);
    }
    .calendar-metrics {
      display: flex;
      gap: 14px;
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
      font-size: 0.8rem;
    }
    .inline-empty {
      padding: 16px 0;
      font-size: 0.85rem;
      color: var(--muted);
      border-top: 1px solid var(--border);
    }

    /* Open Data Tables */
    .section-ruled {
      padding-top: 28px;
      border-top: 1px solid var(--border);
    }
    .table-wrap {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
    }
    th, td {
      text-align: left;
      padding: 11px 12px 11px 0;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }
    th {
      color: var(--muted);
      font-size: 0.78rem;
      font-weight: 500;
    }
    td.num, th.num {
      text-align: right;
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
      padding-right: 0;
      padding-left: 16px;
    }
    td.truncate {
      max-width: 280px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    tr.clickable {
      transition: background 150ms var(--ease);
    }
    tr.clickable:hover {
      background: var(--surface);
      cursor: pointer;
    }
    .creator-cell {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .creator-handle {
      color: var(--muted);
      font-family: var(--mono);
      font-size: 0.78rem;
    }

    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    select, input {
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border-strong);
      border-radius: 6px;
      padding: 7px 10px;
      font-family: var(--sans);
      font-size: 0.82rem;
    }
    input::placeholder { color: var(--muted); opacity: 0.7; }

    dialog {
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border-strong);
      border-radius: 10px;
      padding: 22px;
      max-width: 720px;
      width: calc(100% - 32px);
    }
    dialog::backdrop {
      background: rgba(5, 7, 10, 0.78);
    }
    .modal-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 16px;
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition: none !important; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="topbar">
      <div class="title-group">
        <h1>IDN Live Tracker &amp; Analytics</h1>
        <p>Histori siaran, tren jam tayang, peak viewers, dan pertumbuhan follower creator</p>
      </div>
      <div class="toolbar">
        <span id="lastUpdated" class="status-pill">Memuat...</span>
        <button id="refreshBtn" class="btn" type="button">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-2.64-6.36"/>
            <polyline points="21 3 21 9 15 9"/>
          </svg>
          Muat Ulang
        </button>
      </div>
    </header>

    <section class="metric-strip" id="kpiGrid" aria-label="Ringkasan metrik"></section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">Sedang Live Sekarang</h2>
        <span class="section-sub" id="activeSub">0 siaran aktif</span>
      </div>
      <div id="activeContainer"></div>
    </section>

    <section class="section two-col">
      <div>
        <div class="section-head">
          <h2 class="section-title">Tren Jam Prime-Time (00-23)</h2>
          <span class="section-sub">Distribusi jam mulai siaran</span>
        </div>
        <div class="chart-stage" id="primeTimeChart"></div>
      </div>
      <div>
        <div class="section-head">
          <h2 class="section-title">Aktivitas Harian</h2>
          <span class="section-sub">30 hari terakhir terekam</span>
        </div>
        <div id="calendarContainer"></div>
      </div>
    </section>

    <section class="section section-ruled">
      <div class="section-head">
        <h2 class="section-title">Statistik Performa Creator</h2>
        <span class="section-sub">Frekuensi live, total jam tayang, peak viewers, dan follower</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Creator</th>
              <th class="num">Sesi</th>
              <th class="num">Total Durasi</th>
              <th class="num">Peak Tertinggi</th>
              <th class="num">Rata-rata View</th>
              <th class="num">Followers</th>
              <th style="padding-left:16px;">Terakhir Live</th>
            </tr>
          </thead>
          <tbody id="creatorRows"></tbody>
        </table>
      </div>
    </section>

    <section class="section section-ruled">
      <div class="section-head">
        <h2 class="section-title">Riwayat Sesi Siaran</h2>
        <div class="filters">
          <select id="statusFilter" aria-label="Filter status sesi">
            <option value="">Semua Status</option>
            <option value="live">Live</option>
            <option value="ended">Selesai</option>
          </select>
          <input id="creatorFilter" type="search" placeholder="Cari username creator..." aria-label="Cari username creator" />
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Status</th>
              <th>Creator</th>
              <th>Judul</th>
              <th>Kategori</th>
              <th class="num">Durasi</th>
              <th class="num">Peak</th>
              <th class="num">Avg</th>
              <th style="padding-left:16px;">Mulai</th>
            </tr>
          </thead>
          <tbody id="sessionRows"></tbody>
        </table>
      </div>
    </section>
  </div>

  <dialog id="sessionDialog">
    <div class="modal-head">
      <div>
        <h3 id="modalTitle" style="margin:0;font-size:1rem;">Detail Sesi</h3>
        <div id="modalMeta" class="section-sub" style="margin-top:4px;"></div>
      </div>
      <button id="closeDialogBtn" class="btn" type="button">Tutup</button>
    </div>
    <div id="modalChart"></div>
  </dialog>

  <script>
    const fmtNum = (n) => Number(n || 0).toLocaleString("id-ID");
    const fmtDur = (sec) => {
      const s = Math.max(0, Math.floor(sec || 0));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      if (h > 0) return h + "j " + m + "m";
      if (m > 0) return m + "m " + (s % 60) + "d";
      return s + "d";
    };
    const fmtDate = (iso) => {
      if (!iso) return "-";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
    };
    const esc = (str) => String(str || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

    function renderPrimeTimeChart(items) {
      const container = document.getElementById("primeTimeChart");
      const totalSessions = items.reduce((acc, i) => acc + i.sessionCount, 0);
      const maxSessions = Math.max(1, ...items.map((i) => i.sessionCount));
      const w = 620;
      const h = 180;
      const padL = 28;
      const padR = 8;
      const padT = 12;
      const padB = 26;
      const chartW = w - padL - padR;
      const chartH = h - padT - padB;
      const barW = chartW / 24;

      const gridLines = [0, 0.5, 1].map((ratio) => {
        const y = Math.round(padT + chartH * (1 - ratio));
        const val = ratio === 0 ? "0" : (totalSessions === 0 ? "" : String(Math.round(maxSessions * ratio)));
        return (
          '<line x1="' + padL + '" y1="' + y + '" x2="' + (w - padR) + '" y2="' + y + '" stroke="rgba(255,255,255,0.06)" stroke-dasharray="' + (ratio === 0 ? "" : "3 3") + '" />' +
          (val ? '<text x="' + (padL - 6) + '" y="' + (y + 3) + '" fill="#667085" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="end">' + val + "</text>" : "")
        );
      }).join("");

      const bars = items.map((item, idx) => {
        const barH = item.sessionCount > 0 ? Math.max(4, Math.round((item.sessionCount / maxSessions) * chartH)) : 2;
        const x = padL + idx * barW + 2;
        const y = padT + chartH - barH;
        const label = String(item.hour).padStart(2, "0");
        const fill = item.sessionCount > 0 ? "#e02424" : "rgba(255,255,255,0.08)";
        const text = idx % 3 === 0
          ? '<text x="' + (x + (barW - 4) / 2) + '" y="' + (h - 6) + '" fill="#9aa4b8" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="middle">' + label + '</text>'
          : "";
        return (
          '<g><title>' + label + ':00 | ' + item.sessionCount + ' sesi | avg ' + fmtNum(item.avgViewCount) + ' view</title>' +
          '<rect x="' + x + '" y="' + y + '" width="' + Math.max(4, barW - 4) + '" height="' + barH + '" rx="2" fill="' + fill + '" />' +
          text + '</g>'
        );
      }).join("");

      const emptyNote = totalSessions === 0
        ? '<text x="' + (padL + chartW / 2) + '" y="' + (padT + chartH / 2) + '" fill="#9aa4b8" font-size="12" text-anchor="middle">Belum ada sesi live terekam — grafik terisi otomatis setelah siaran pertama.</text>'
        : "";

      container.innerHTML =
        '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="180" role="img" aria-label="Grafik jam prime-time">' +
        gridLines + bars + emptyNote +
        "</svg>";
    }

    function renderSampleCurve(samples) {
      if (!samples || samples.length === 0) {
        return '<div class="inline-empty">Belum ada sampel polling penonton untuk sesi ini.</div>';
      }
      const w = 640;
      const h = 210;
      const padL = 46;
      const padR = 14;
      const padT = 16;
      const padB = 26;
      const cw = w - padL - padR;
      const ch = h - padT - padB;
      const maxV = Math.max(1, ...samples.map((s) => s.viewCount));
      const minV = Math.min(...samples.map((s) => s.viewCount));

      const points = samples.map((s, idx) => {
        const x = samples.length === 1 ? padL + cw / 2 : padL + (idx / (samples.length - 1)) * cw;
        const y = padT + ch - (s.viewCount / maxV) * ch;
        return x.toFixed(1) + "," + y.toFixed(1);
      }).join(" ");

      return (
        '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="210" role="img" aria-label="Kurva penonton">' +
        '<line x1="' + padL + '" y1="' + (padT + ch) + '" x2="' + (w - padR) + '" y2="' + (padT + ch) + '" stroke="rgba(255,255,255,0.12)" />' +
        '<text x="4" y="' + (padT + 10) + '" fill="#9aa4b8" font-size="11" font-family="JetBrains Mono, monospace">' + fmtNum(maxV) + "</text>" +
        '<text x="4" y="' + (padT + ch) + '" fill="#9aa4b8" font-size="11" font-family="JetBrains Mono, monospace">0</text>' +
        '<polyline fill="none" stroke="#e02424" stroke-width="2.2" points="' + points + '" />' +
        "</svg>" +
        '<div class="meta-row" style="margin-top:8px;">' +
        "<span>Sampel: " + samples.length + "</span>" +
        "<span>Min: " + fmtNum(minV) + "</span>" +
        "<span>Peak: " + fmtNum(maxV) + "</span>" +
        "</div>"
      );
    }

    async function openSessionModal(slug) {
      const dialog = document.getElementById("sessionDialog");
      const res = await fetch("/api/sessions/" + encodeURIComponent(slug));
      if (!res.ok) return;
      const data = await res.json();
      const s = data.session;
      document.getElementById("modalTitle").textContent = s.creatorName + " - " + (s.title || s.slug);
      document.getElementById("modalMeta").textContent =
        "@" + s.creatorUsername + " | Durasi " + fmtDur(s.durationSeconds) + " | Peak " + fmtNum(s.peakViewCount) + " | Avg " + fmtNum(s.avgViewCount);
      document.getElementById("modalChart").innerHTML = renderSampleCurve(data.samples);
      dialog.showModal();
    }

    async function loadSessions() {
      const status = document.getElementById("statusFilter").value;
      const creator = document.getElementById("creatorFilter").value.trim();
      const params = new URLSearchParams({ limit: "40" });
      if (status) params.set("status", status);
      if (creator) params.set("creator", creator);

      const res = await fetch("/api/sessions?" + params.toString());
      const sessions = await res.json();
      const tbody = document.getElementById("sessionRows");

      if (!sessions.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="color:#9aa4b8;">Belum ada sesi siaran yang terekam.</td></tr>';
        return;
      }

      tbody.innerHTML = sessions.map((s) => {
        const badge = s.status === "live"
          ? '<span class="badge badge-live">LIVE</span>'
          : '<span class="badge badge-ended">SELESAI</span>';
        return (
          '<tr class="clickable" data-slug="' + esc(s.slug) + '">' +
          "<td>" + badge + "</td>" +
          "<td>@" + esc(s.creatorUsername) + "</td>" +
          '<td class="truncate">' + esc(s.title || "-") + "</td>" +
          "<td>" + esc(s.categoryName || "-") + "</td>" +
          '<td class="num">' + fmtDur(s.durationSeconds) + "</td>" +
          '<td class="num">' + fmtNum(s.peakViewCount) + "</td>" +
          '<td class="num">' + fmtNum(s.avgViewCount) + "</td>" +
          '<td style="padding-left:16px;">' + fmtDate(s.liveAt) + "</td>" +
          "</tr>"
        );
      }).join("");

      for (const row of tbody.querySelectorAll("tr[data-slug]")) {
        row.addEventListener("click", () => openSessionModal(row.dataset.slug));
      }
    }

    async function refreshAll() {
      const [overviewRes, analyticsRes] = await Promise.all([
        fetch("/api/overview"),
        fetch("/api/analytics")
      ]);
      const overview = await overviewRes.json();
      const analytics = await analyticsRes.json();

      const sum = overview.summary;
      const metrics = [
        ["Sedang Live", fmtNum(sum.activeCount), sum.activeCount > 0 ? "is-live" : "is-muted"],
        ["Total Sesi", fmtNum(sum.totalSessions), sum.totalSessions === 0 ? "is-muted" : ""],
        ["Total Jam Tayang", fmtDur(sum.totalDurationSeconds), sum.totalDurationSeconds === 0 ? "is-muted" : ""],
        ["Rekor Peak Viewers", fmtNum(sum.highestPeakViewCount), sum.highestPeakViewCount === 0 ? "is-muted" : ""],
        ["Creator Terpantau", fmtNum(sum.trackedCreators), ""]
      ];
      document.getElementById("kpiGrid").innerHTML = metrics.map(([label, val, cls]) =>
        '<div class="metric-item"><div class="metric-label">' + label + '</div><div class="metric-val ' + cls + '">' + val + "</div></div>"
      ).join("");

      document.getElementById("activeSub").textContent = overview.activeSessions.length + " siaran aktif";
      const activeEl = document.getElementById("activeContainer");
      if (!overview.activeSessions.length) {
        activeEl.innerHTML =
          '<div class="live-idle-strip"><span class="dot dot-idle" aria-hidden="true"></span><span>Tidak ada streamer target yang sedang live saat ini.</span></div>';
      } else {
        activeEl.innerHTML = '<div class="live-grid">' + overview.activeSessions.map((s) => {
          const url = "https://www.idn.app/" + encodeURIComponent(s.creatorUsername) + "/live/" + encodeURIComponent(s.slug);
          const cover = s.imageUrl ? '<img class="live-cover" src="' + esc(s.imageUrl) + '" alt="Cover live" />' : "";
          const avatar = s.creatorAvatar ? '<img class="avatar" src="' + esc(s.creatorAvatar) + '" alt="Avatar" />' : "";
          return (
            '<a class="live-card" href="' + url + '" target="_blank" rel="noreferrer">' +
            cover +
            '<div class="live-body">' +
            '<div class="live-top">' +
            '<div class="creator-inline">' + avatar + "<span>@" + esc(s.creatorUsername) + "</span></div>" +
            '<span class="badge badge-live">LIVE</span>' +
            "</div>" +
            '<p class="live-title">' + esc(s.title || "Tanpa Judul") + "</p>" +
            '<div class="meta-row">' +
            "<span>View: " + fmtNum(s.lastViewCount) + "</span>" +
            "<span>Peak: " + fmtNum(s.peakViewCount) + "</span>" +
            "<span>" + fmtDur(s.durationSeconds) + "</span>" +
            "</div>" +
            "</div></a>"
          );
        }).join("") + "</div>";
      }

      renderPrimeTimeChart(analytics.hourlyPrimeTime || []);

      const calEl = document.getElementById("calendarContainer");
      if (!analytics.dailyCalendar || !analytics.dailyCalendar.length) {
        calEl.innerHTML = '<div class="inline-empty">Belum ada aktivitas harian terekam. Riwayat akan muncul di sini setiap kali ada sesi live.</div>';
      } else {
        calEl.innerHTML = '<div class="calendar-list">' + analytics.dailyCalendar.slice(0, 7).map((d) =>
          '<div class="calendar-row">' +
          '<span class="calendar-date">' + esc(d.date) + "</span>" +
          '<div class="calendar-metrics"><span>' + d.sessionCount + " sesi</span><span>" + fmtDur(d.totalDurationSeconds) + "</span><span>peak " + fmtNum(d.maxPeakViewCount) + "</span></div>" +
          "</div>"
        ).join("") + "</div>";
      }

      const creatorBody = document.getElementById("creatorRows");
      const creators = analytics.creatorLeaderboard || [];
      if (!creators.length) {
        creatorBody.innerHTML = '<tr><td colspan="7" style="color:#9aa4b8;">Belum ada creator terekam.</td></tr>';
      } else {
        creatorBody.innerHTML = creators.map((c) => {
          const deltaBadge = c.followerDelta && c.followerDelta !== 0
            ? ' <span class="badge badge-up">' + (c.followerDelta > 0 ? "+" : "") + fmtNum(c.followerDelta) + "</span>"
            : "";
          const followers = c.followerCount !== null ? fmtNum(c.followerCount) + deltaBadge : "-";
          const avatar = c.avatar ? '<img class="avatar" src="' + esc(c.avatar) + '" alt="" />' : "";
          return (
            "<tr>" +
            '<td><div class="creator-cell">' + avatar + '<div><div>' + esc(c.name) + '</div><div class="creator-handle">@' + esc(c.username) + "</div></div></div></td>" +
            '<td class="num">' + fmtNum(c.sessionCount) + "</td>" +
            '<td class="num">' + fmtDur(c.totalDurationSeconds) + "</td>" +
            '<td class="num">' + fmtNum(c.maxPeakViewCount) + "</td>" +
            '<td class="num">' + fmtNum(c.avgViewCount) + "</td>" +
            '<td class="num">' + followers + "</td>" +
            '<td style="padding-left:16px;">' + fmtDate(c.lastLiveAt) + "</td>" +
            "</tr>"
          );
        }).join("");
      }

      await loadSessions();
      document.getElementById("lastUpdated").textContent =
        "Diperbarui " + new Date().toLocaleTimeString("id-ID");
    }

    document.getElementById("refreshBtn").addEventListener("click", refreshAll);
    document.getElementById("statusFilter").addEventListener("change", loadSessions);
    document.getElementById("creatorFilter").addEventListener("input", loadSessions);
    document.getElementById("closeDialogBtn").addEventListener("click", () => {
      document.getElementById("sessionDialog").close();
    });

    refreshAll();
    setInterval(refreshAll, 30000);
  </script>
</body>
</html>`;
}

export function createDashboardRequestHandler(storage: TrackerStorage): http.RequestListener {
  const html = renderDashboardHtml();

  return (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const pathname = url.pathname;

    if (req.method !== "GET") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    if (pathname === "/" || pathname === "/index.html") {
      sendHtml(res, html);
      return;
    }

    if (pathname === "/api/health") {
      sendJson(res, 200, { ok: true, timestamp: new Date().toISOString() });
      return;
    }

    if (pathname === "/api/overview") {
      sendJson(res, 200, storage.getOverview());
      return;
    }

    if (pathname === "/api/analytics") {
      sendJson(res, 200, storage.getAnalytics());
      return;
    }

    if (pathname === "/api/creators") {
      sendJson(res, 200, storage.getCreatorsAnalytics());
      return;
    }

    if (pathname === "/api/sessions") {
      const status = url.searchParams.get("status") || undefined;
      const creator = url.searchParams.get("creator") || undefined;
      const limitParam = Number(url.searchParams.get("limit") || "50");
      const limit = Number.isFinite(limitParam) ? limitParam : 50;
      sendJson(res, 200, storage.getSessions({ status, creator, limit }));
      return;
    }

    if (pathname.startsWith("/api/sessions/")) {
      const slug = decodeURIComponent(pathname.slice("/api/sessions/".length));
      const detail = storage.getSessionDetail(slug);
      if (!detail) {
        sendJson(res, 404, { error: "Session not found" });
        return;
      }
      sendJson(res, 200, detail);
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  };
}

export function startDashboardServer(storage: TrackerStorage, config: AppConfig): http.Server {
  const server = http.createServer(createDashboardRequestHandler(storage));
  server.listen(config.dashboardPort, config.dashboardHost, () => {
    console.log(`[Dashboard] Analytics server aktif di http://${config.dashboardHost}:${config.dashboardPort}`);
  });
  return server;
}
