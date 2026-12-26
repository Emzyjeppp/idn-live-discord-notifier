import http from "node:http";
import type { AppConfig } from "../types.js";
import type { Jkt48ConnectService } from "./jkt48connect.js";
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
      --surface: #151922;
      --surface-hover: #1b202b;
      --border: #252b36;
      --border-strong: #394150;
      --text: #f4f6fa;
      --muted: #a7b0c0;
      --dim: #788296;
      --accent: #f3124a;
      --accent-soft: rgba(243, 18, 74, 0.14);
      --ok: #22c55e;
      --ok-soft: rgba(34, 197, 94, 0.14);
      --warning: #f59e0b;
      --compare: #3b82f6;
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
    .btn:hover { background: var(--surface-hover); border-color: var(--accent); }
    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #fff;
      font-weight: 600;
    }
    .btn-primary:hover { background: #d80f41; border-color: #d80f41; }
    .btn:focus-visible, select:focus-visible, input:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    /* Open Metric Strip (No card grid) */
    .metric-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 1px;
      background: var(--border);
      border-top: 1px solid var(--border);
      border-bottom: 1px solid var(--border);
      margin-bottom: 36px;
    }
    @media (max-width: 820px) {
      .metric-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .metric-item {
      background: var(--bg);
      padding: 16px 18px;
    }
    .metric-label {
      font-size: 0.8rem;
      color: var(--muted);
      font-weight: 500;
    }
    .metric-val {
      margin-top: 6px;
      font-size: 1.65rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
      color: var(--text);
    }
    .metric-sub {
      margin-top: 4px;
      font-size: 0.74rem;
      color: var(--muted);
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
    }
    .metric-val.is-muted {
      color: var(--dim);
    }
    .metric-val.is-live {
      color: var(--accent);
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
    .member-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 12px;
    }
    .member-card {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-width: 0;
      padding: 13px;
      color: var(--text);
      text-align: left;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      cursor: pointer;
      transition: border-color 160ms var(--ease), background 160ms var(--ease), transform 160ms var(--ease);
    }
    .member-card:hover {
      background: var(--surface-hover);
      border-color: var(--border-strong);
      transform: translateY(-1px);
    }
    .member-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .member-card .avatar { width: 42px; height: 42px; }
    .member-card-copy { display: grid; gap: 4px; min-width: 0; }
    .member-card-name { font-size: 0.9rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
    .member-card-meta { font-size: 0.76rem; color: var(--muted); }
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
      background: var(--surface-hover);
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
      background: var(--surface-hover);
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
      color: var(--accent);
    }
    .badge-ended {
      background: var(--surface-hover);
      color: var(--muted);
    }
    .badge-up {
      background: var(--ok-soft);
      color: var(--ok);
    }
    .record-kind {
      display: inline-flex;
      padding: 4px 9px;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
      font-size: 0.74rem;
      font-weight: 600;
      white-space: nowrap;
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
    .member-profile-hero { display: flex; align-items: center; gap: 16px; margin-bottom: 20px; }
    .member-profile-hero img { width: 76px; height: 76px; border-radius: 12px; object-fit: cover; background: var(--bg); }
    .member-profile-hero h3 { margin: 0 0 5px; font-size: 1.2rem; }
    .member-profile-nick { color: var(--muted); font-size: 0.86rem; }
    .member-profile-bio { margin: 0 0 18px; color: var(--text); line-height: 1.6; white-space: pre-wrap; }
    .member-profile-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .member-profile-item { min-width: 0; padding: 10px 12px; border: 1px solid var(--border); border-radius: 7px; background: var(--bg); }
    .member-profile-label { margin-bottom: 4px; color: var(--muted); font-size: 0.7rem; }
    .member-profile-value { overflow-wrap: anywhere; font-size: 0.84rem; }
    .member-profile-value a { color: var(--compare); }
    .member-profile-section { margin-top: 18px; }
    .member-profile-section h4 { margin: 0 0 9px; font-size: 0.82rem; color: var(--muted); }
    .member-profile-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .member-profile-stat { min-width: 0; padding: 10px 12px; border: 1px solid var(--border); border-radius: 7px; background: var(--bg); }
    .member-profile-stat-label { margin-bottom: 4px; color: var(--muted); font-size: 0.7rem; }
    .member-profile-stat-value { overflow-wrap: anywhere; font-size: 0.84rem; }
    .member-profile-links { display: flex; flex-wrap: wrap; gap: 8px; }
    .member-profile-link { display: inline-flex; padding: 8px 11px; color: var(--compare); background: var(--bg); border: 1px solid var(--border); border-radius: 7px; text-decoration: none; font-size: 0.82rem; }
    .member-profile-wide { grid-column: 1 / -1; }
    @media (max-width: 560px) {
      .member-profile-grid { grid-template-columns: 1fr; }
      .member-profile-wide { grid-column: auto; }
    }
    .modal-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 16px;
    }
    .modal-stats-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
      margin-top: 18px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
    }
    @media (max-width: 640px) {
      .modal-stats-grid { grid-template-columns: 1fr; }
    }
    .modal-stat-title {
      margin: 0 0 8px;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--muted);
    }
    .stat-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .stat-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 7px 10px;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      font-size: 0.8rem;
    }
    .stat-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .stat-val {
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
      color: var(--muted);
      flex-shrink: 0;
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
        <button id="refreshBtn" class="btn btn-primary" type="button">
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

    <section class="section section-ruled">
      <div class="section-head">
        <div>
          <h2 class="section-title">JKT48Connect</h2>
          <span class="section-sub" id="jkcStatus">Memuat data tambahan...</span>
        </div>
        <div class="filters">
          <select id="jkcView" aria-label="Jenis data JKT48Connect">
            <option value="members">Profil member</option>
            <option value="live">Live lintas platform</option>
            <option value="recent">Riwayat dan leaderboard viewers</option>
            <option value="weekly">Rekap mingguan</option>
            <option value="records">Rekor live</option>
            <option value="social">Update sosial member</option>
            <option value="agenda">Jadwal, event, berita, ulang tahun</option>
          </select>
          <select id="jkcPlatform" aria-label="Filter platform">
            <option value="">Semua platform</option>
            <option value="idn">IDN Live</option>
            <option value="showroom">Showroom</option>
            <option value="youtube">YouTube</option>
          </select>
          <select id="jkcGeneration" aria-label="Filter generasi">
            <option value="">Semua generasi</option>
          </select>
          <input id="jkcSearch" type="search" placeholder="Cari member..." aria-label="Cari data JKT48Connect" />
        </div>
      </div>
      <div id="jkcContainer" class="table-wrap"></div>
    </section>

    <section class="section two-col">
      <div>
        <div class="section-head">
          <h2 class="section-title">Tren Jam Prime-Time (00-23)</h2>
          <span class="section-sub">Sesi mulai (pink) · rata-rata viewers (biru)</span>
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
              <th class="num">Komentar</th>
              <th class="num">Gift</th>
              <th class="num">Total Gold</th>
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
              <th class="num">Komentar</th>
              <th class="num">Gift</th>
              <th class="num">Gold</th>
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
    <div id="modalChatStats"></div>
  </dialog>

  <dialog id="memberDialog">
    <div class="modal-head">
      <div>
        <h3 id="memberDialogTitle" style="margin:0;font-size:1rem;">Profil member</h3>
        <div id="memberDialogStatus" class="section-sub" style="margin-top:4px;"></div>
      </div>
      <button id="closeMemberDialogBtn" class="btn" type="button">Tutup</button>
    </div>
    <div id="memberDialogContent"></div>
  </dialog>

  <script>
    const GOLD_TO_IDR_RATE = 1666;
    const fmtNum = (n) => Number(n || 0).toLocaleString("id-ID");
    const fmtGold = (n) => fmtNum(n) + "G";
    const fmtIdrFromGold = (n) => "est. Rp" + fmtNum(Math.round(Number(n || 0) * GOLD_TO_IDR_RATE));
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
      const maxAvgViewers = Math.max(0, ...items.map((i) => i.avgViewCount));
      const w = 620;
      const h = 180;
      const padL = 28;
      const padR = 42;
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
          (val ? '<text x="' + (padL - 6) + '" y="' + (y + 3) + '" fill="#667085" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="end">' + val + "</text>" : "") +
          (ratio === 1 && maxAvgViewers > 0 ? '<text x="' + (w - 2) + '" y="' + (y + 3) + '" fill="#3b82f6" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="end">' + fmtNum(maxAvgViewers) + "</text>" : "") +
          (ratio === 0 && maxAvgViewers > 0 ? '<text x="' + (w - 2) + '" y="' + (y + 3) + '" fill="#3b82f6" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="end">0</text>' : "")
        );
      }).join("");

      const bars = items.map((item, idx) => {
        const barH = item.sessionCount > 0 ? Math.max(4, Math.round((item.sessionCount / maxSessions) * chartH)) : 2;
        const x = padL + idx * barW + 2;
        const y = padT + chartH - barH;
        const label = String(item.hour).padStart(2, "0");
        const fill = item.sessionCount > 0 ? "#f3124a" : "#252b36";
        const text = idx % 3 === 0
          ? '<text x="' + (x + (barW - 4) / 2) + '" y="' + (h - 6) + '" fill="#9aa4b8" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="middle">' + label + '</text>'
          : "";
        return (
          '<g><title>' + label + ':00 | ' + item.sessionCount + ' sesi | avg ' + fmtNum(item.avgViewCount) + ' view</title>' +
          '<rect x="' + x + '" y="' + y + '" width="' + Math.max(4, barW - 4) + '" height="' + barH + '" rx="2" fill="' + fill + '" />' +
          text + '</g>'
        );
      }).join("");

      const avgViewPoints = items.map((item, idx) => {
        const x = padL + idx * barW + barW / 2;
        const y = padT + chartH - (item.avgViewCount / Math.max(1, maxAvgViewers)) * chartH;
        return x.toFixed(1) + "," + y.toFixed(1);
      }).join(" ");
      const avgViewLine = maxAvgViewers > 0
        ? '<polyline fill="none" stroke="#3b82f6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' + avgViewPoints + '" />'
        : "";

      const emptyNote = totalSessions === 0
        ? '<text x="' + (padL + chartW / 2) + '" y="' + (padT + chartH / 2) + '" fill="#9aa4b8" font-size="12" text-anchor="middle">Belum ada sesi live terekam — grafik terisi otomatis setelah siaran pertama.</text>'
        : "";

      container.innerHTML =
        '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="180" role="img" aria-label="Grafik jam prime-time">' +
        gridLines + bars + avgViewLine + emptyNote +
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
        '<polyline fill="none" stroke="#f3124a" stroke-width="2.2" points="' + points + '" />' +
        "</svg>" +
        '<div class="meta-row" style="margin-top:8px;">' +
        "<span>Sampel: " + samples.length + "</span>" +
        "<span>Min: " + fmtNum(minV) + "</span>" +
        "<span>Peak: " + fmtNum(maxV) + "</span>" +
        "</div>"
      );
    }

    function renderModalChatStats(session) {
      const hasChatStats = session.commentCount != null || session.totalGiftCount != null || session.totalGold != null;
      if (!hasChatStats) {
        return '<div class="inline-empty" style="margin-top:14px;">Data chatroom (komentar, gift, dan gold) tidak dilacak untuk sesi ini.</div>';
      }

      const topGiftsHtml = session.topGifts && session.topGifts.length
        ? '<div class="stat-list">' + session.topGifts.map((g, idx) =>
            '<div class="stat-row">' +
            '<span class="stat-name">' + (idx + 1) + ". " + esc(g.name) + " (x" + fmtNum(g.count) + ")</span>" +
            '<span class="stat-val">' + fmtGold(g.totalGold) + "</span>" +
            "</div>"
          ).join("") + "</div>"
        : '<div class="section-sub">Belum ada gift terekam.</div>';

      const topGiftersHtml = session.topGifters && session.topGifters.length
        ? '<div class="stat-list">' + session.topGifters.map((g, idx) =>
            '<div class="stat-row">' +
            '<span class="stat-name">' + (idx + 1) + ". " + esc(g.name) + "</span>" +
            '<span class="stat-val">' + fmtGold(g.totalGold) + "</span>" +
            "</div>"
          ).join("") + "</div>"
        : '<div class="section-sub">Belum ada gifter terekam.</div>';

      return (
        '<div class="modal-stats-grid">' +
        '<div><h4 class="modal-stat-title">Top Gift</h4>' + topGiftsHtml + "</div>" +
        '<div><h4 class="modal-stat-title">Top Gifter</h4>' + topGiftersHtml + "</div>" +
        "</div>"
      );
    }

    async function openSessionModal(slug) {
      const dialog = document.getElementById("sessionDialog");
      const res = await fetch("/api/sessions/" + encodeURIComponent(slug));
      if (!res.ok) return;
      const data = await res.json();
      const s = data.session;
      const chatMeta = (s.commentCount != null || s.totalGiftCount != null || s.totalGold != null)
        ? " | Komentar " + fmtNum(s.commentCount) + " | Gift " + fmtNum(s.totalGiftCount) + " | Gold " + fmtGold(s.totalGold) + " (" + fmtIdrFromGold(s.totalGold) + ")"
        : "";
      document.getElementById("modalTitle").textContent = s.creatorName + " - " + (s.title || s.slug);
      document.getElementById("modalMeta").textContent =
        "@" + s.creatorUsername + " | Durasi " + fmtDur(s.durationSeconds) + " | Peak " + fmtNum(s.peakViewCount) + " | Avg " + fmtNum(s.avgViewCount) + chatMeta;
      document.getElementById("modalChart").innerHTML = renderSampleCurve(data.samples);
      document.getElementById("modalChatStats").innerHTML = renderModalChatStats(s);
      dialog.showModal();
    }

    async function loadSessions() {
      const status = document.getElementById("statusFilter").value;
      const creator = document.getElementById("creatorFilter").value.trim();
      const params = new URLSearchParams({ limit: "40" });
      if (status) params.set("status", status);
      if (creator) params.set("creator", creator);

      const res = await fetch("/api/sessions?" + params.toString(), { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const sessions = await res.json();
      const tbody = document.getElementById("sessionRows");

      if (!sessions.length) {
        tbody.innerHTML = '<tr><td colspan="11" style="color:#9aa4b8;">Belum ada sesi siaran yang terekam.</td></tr>';
        return;
      }

      tbody.innerHTML = sessions.map((s) => {
        const badge = s.status === "live"
          ? '<span class="badge badge-live">LIVE</span>'
          : '<span class="badge badge-ended">SELESAI</span>';
        const commentsCell = s.commentCount != null ? fmtNum(s.commentCount) : "-";
        const giftsCell = s.totalGiftCount != null ? fmtNum(s.totalGiftCount) : "-";
        const goldCell = s.totalGold != null ? fmtGold(s.totalGold) : "-";
        const goldTitle = s.totalGold != null ? ' title="' + esc(fmtIdrFromGold(s.totalGold)) + '"' : "";
        return (
          '<tr class="clickable" data-slug="' + esc(s.slug) + '">' +
          "<td>" + badge + "</td>" +
          "<td>@" + esc(s.creatorUsername) + "</td>" +
          '<td class="truncate">' + esc(s.title || "-") + "</td>" +
          "<td>" + esc(s.categoryName || "-") + "</td>" +
          '<td class="num">' + fmtDur(s.durationSeconds) + "</td>" +
          '<td class="num">' + fmtNum(s.peakViewCount) + "</td>" +
          '<td class="num">' + fmtNum(s.avgViewCount) + "</td>" +
          '<td class="num">' + commentsCell + "</td>" +
          '<td class="num">' + giftsCell + "</td>" +
          '<td class="num"' + goldTitle + ">" + goldCell + "</td>" +
          '<td style="padding-left:16px;">' + fmtDate(s.liveAt) + "</td>" +
          "</tr>"
        );
      }).join("");

      for (const row of tbody.querySelectorAll("tr[data-slug]")) {
        row.addEventListener("click", () => openSessionModal(row.dataset.slug));
      }
    }

    let jkcSnapshot = null;

    function jkcRows(value) {
      if (Array.isArray(value)) return value;
      if (!value || typeof value !== "object") return [];
      for (const key of ["data", "items", "results", "members", "streams", "live", "now_live", "idn_lives", "recent", "recents", "theater", "events", "event", "news", "birthday", "records", "updates", "posts", "tweets", "stories", "top_gifters", "gifters", "gifts", "top_gifts", "leaderboard", "podium"]) {
        const nested = value[key];
        if (Array.isArray(nested)) return nested;
        if (nested && typeof nested === "object") {
          for (const nestedKey of ["data", "items", "results", "members", "streams", "live", "now_live", "idn_lives", "recent", "recents", "theater", "events", "event", "news", "birthday", "records", "updates", "posts", "tweets", "stories", "top_gifters", "gifters", "gifts", "top_gifts", "leaderboard", "podium"]) {
            if (Array.isArray(nested[nestedKey])) return nested[nestedKey];
          }
        }
      }
      return [];
    }

    function jkcValue(item, keys, fallback = "") {
      for (const key of keys) {
        const value = item && item[key];
        if (value !== undefined && value !== null && value !== "") return value;
      }
      return fallback;
    }

    function jkcMemberName(item) {
      const member = item && (item.member || item.creator || item.member_info);
      return jkcValue(item, ["name", "member_name", "creator_name", "member_username", "creator_username"],
        typeof member === "string" ? member :
        member && jkcValue(member, ["name", "full_name", "member_name"], "Tanpa nama"));
    }

    function jkcPlatform(item) {
      return String(jkcValue(item, ["platform", "type", "live_type", "source"], "")).toLowerCase();
    }

    function jkcMatches(item, includePlatform) {
      const query = document.getElementById("jkcSearch").value.trim().toLowerCase();
      const generation = document.getElementById("jkcGeneration").value.toLowerCase();
      const platform = document.getElementById("jkcPlatform").value.toLowerCase();
      const serialized = JSON.stringify(item).toLowerCase();
      const itemGeneration = String(jkcValue(item, ["generation", "gen"], "")).toLowerCase();
      return (!query || serialized.includes(query)) &&
        (!generation || itemGeneration.includes(generation)) &&
        (!includePlatform || !platform || jkcPlatform(item).includes(platform));
    }

    function jkcTable(headers, rows) {
      if (!rows.length) return '<div class="inline-empty">Tidak ada data yang cocok dengan filter ini.</div>';
      return '<table><thead><tr>' + headers.map((h) => "<th>" + h + "</th>").join("") +
        '</tr></thead><tbody>' + rows.join("") + "</tbody></table>";
    }

    function jkcProfileRecord(payload) {
      let record = payload;
      for (let depth = 0; depth < 3 && record && typeof record === "object" && !Array.isArray(record); depth += 1) {
        const nested = record.member || record.profile || record.data || record.result;
        if (!nested || typeof nested !== "object" || Array.isArray(nested)) break;
        record = nested;
      }
      return record && typeof record === "object" && !Array.isArray(record) ? record : {};
    }

    function jkcIsHttpUrl(value) {
      if (typeof value !== "string") return false;
      const normalized = value.toLowerCase();
      return normalized.startsWith("http://") || normalized.startsWith("https://");
    }

    function jkcProfileDate(value, includeTime = false) {
      if (!value) return "";
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return "";
      return date.toLocaleString("id-ID", includeTime
        ? { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
        : { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" });
    }

    function jkcProfileDuration(value) {
      const raw = Number(value);
      if (!Number.isFinite(raw) || raw <= 0) return "";
      let seconds = Math.round(raw / 1000);
      const hours = Math.floor(seconds / 3600);
      seconds %= 3600;
      const minutes = Math.floor(seconds / 60);
      return (hours ? hours + "j " : "") + minutes + "m";
    }

    async function openJkcMember(memberId, button) {
      const dialog = document.getElementById("memberDialog");
      const titleEl = document.getElementById("memberDialogTitle");
      const statusEl = document.getElementById("memberDialogStatus");
      const content = document.getElementById("memberDialogContent");
      const cachedMembers = jkcRows((jkcSnapshot && jkcSnapshot.resources || {}).members);
      const selected = cachedMembers.find((item) => String(jkcValue(item, ["url", "slug", "_id", "id"], "")) === String(memberId));
      titleEl.textContent = selected ? jkcMemberName(selected) : "Profil member";
      statusEl.textContent = "Memuat biografi...";
      content.innerHTML = '<div class="inline-empty">Sedang mengambil profil lengkap dari JKT48Connect.</div>';
      dialog.showModal();
      if (!memberId) {
        statusEl.textContent = "Profil detail tidak tersedia";
        content.innerHTML = '<div class="inline-empty">API tidak memberikan ID atau slug untuk member ini.</div>';
        return;
      }

      if (button) button.disabled = true;
      try {
        const profilePayload = await fetchDashboardJson("/api/jkt48connect/member/" + encodeURIComponent(memberId), 12000);
        const profile = jkcProfileRecord(profilePayload);
        const name = jkcValue(profile, ["name", "full_name", "member_name"], selected ? jkcMemberName(selected) : "Profil member");
        const image = jkcValue(profile, ["img", "img_alt", "image", "avatar", "photo"], selected ? jkcValue(selected, ["img", "img_alt", "image", "avatar", "photo"], "") : "");
        const nickname = jkcValue(profile, ["nickname"], Array.isArray(profile.nicknames) ? profile.nicknames.join(", ") : selected ? (selected.nicknames || []).join(", ") : "");
        const status = jkcValue(profile, ["status"], profile.is_graduate ? "Alumni" : "Member aktif");
        const bio = jkcValue(profile, ["bio", "biography", "description", "about", "profile_description", "jikosokai"], "");
        const birthday = jkcProfileDate(jkcValue(profile, ["birthdate", "birthday", "birth_date"], ""));
        const facts = [
          ["Status", status], ["Ulang tahun", birthday],
          ["Tinggi badan", jkcValue(profile, ["height"], "")],
          ["Golongan darah", jkcValue(profile, ["bloodType", "blood_type"], "")],
          ["Generasi", jkcValue(profile, ["generation", "gen"], "")]
        ].filter(([, value]) => value);
        const fields = facts.map(([label, value]) => '<div class="member-profile-item"><div class="member-profile-label">' + esc(label) + '</div><div class="member-profile-value">' + esc(String(value)) + "</div></div>").join("");
        const stats = profile.stats && typeof profile.stats === "object" ? profile.stats : {};
        const totalLive = stats.total_live && typeof stats.total_live === "object" ? stats.total_live : {};
        const mostGift = stats.most_gift && typeof stats.most_gift === "object" ? stats.most_gift : {};
        const longestLive = stats.longest_live && typeof stats.longest_live === "object" ? stats.longest_live : {};
        const lastLive = stats.last_live && typeof stats.last_live === "object" ? stats.last_live : {};
        const lastLiveDate = lastLive.date && typeof lastLive.date === "object" ? lastLive.date : {};
        const lastStart = jkcProfileDate(lastLiveDate.start, true);
        const lastEnd = jkcProfileDate(lastLiveDate.end, true);
        const statFacts = [
          ["Total siaran", [totalLive.showroom != null ? "SHOWROOM " + fmtNum(totalLive.showroom) : "", totalLive.idn != null ? "IDN " + fmtNum(totalLive.idn) : ""].filter(Boolean).join(" · ")],
          ["Gift terbanyak", mostGift.gift != null ? fmtNum(mostGift.gift) : ""],
          ["Siaran terlama", jkcProfileDuration(longestLive.duration)],
          ["Siaran terakhir", lastStart ? lastStart + (lastEnd ? " – " + lastEnd + " WIB" : " WIB") : ""]
        ].filter(([, value]) => value);
        const statMarkup = statFacts.map(([label, value]) => '<div class="member-profile-stat"><div class="member-profile-stat-label">' + esc(label) + '</div><div class="member-profile-stat-value">' + esc(String(value)) + "</div></div>").join("");
        const socials = (Array.isArray(profile.socials) ? profile.socials : []).filter((item) => item && jkcIsHttpUrl(item.url));
        const socialMarkup = socials.map((item) => '<a class="member-profile-link" href="' + esc(item.url) + '" target="_blank" rel="noreferrer">' + esc(item.title || "Media sosial") + " ↗</a>").join("");
        titleEl.textContent = name;
        statusEl.textContent = "Profil lengkap dari JKT48Connect";
        content.innerHTML = '<div class="member-profile-hero">' + (image ? '<img src="' + esc(image) + '" alt="" />' : "") +
          '<div><h3>' + esc(name) + '</h3><div class="member-profile-nick">' + esc(nickname ? "" + nickname : status) + "</div></div></div>" +
          (bio ? '<p class="member-profile-bio">' + esc(bio) + "</p>" : '<p class="member-profile-bio section-sub">Bio resmi belum tersedia dari API.</p>') +
          (fields ? '<div class="member-profile-grid">' + fields + "</div>" : "") +
          (statMarkup ? '<section class="member-profile-section"><h4>Statistik siaran</h4><div class="member-profile-stats">' + statMarkup + "</div></section>" : "") +
          (socialMarkup ? '<section class="member-profile-section"><h4>Tautan</h4><div class="member-profile-links">' + socialMarkup + "</div></section>" : "");
      } catch (error) {
        statusEl.textContent = "Profil gagal dimuat";
        content.innerHTML = '<div class="inline-empty">' + esc(error.message || "Gagal mengambil profil member") + "</div>";
      } finally {
        if (button) button.disabled = false;
      }
    }

    function renderJkc(snapshot) {
      const status = document.getElementById("jkcStatus");
      const container = document.getElementById("jkcContainer");
      if (!snapshot || !snapshot.enabled) {
        status.textContent = "API key belum terbaca; data tambahan tidak aktif.";
        container.innerHTML = '<div class="inline-empty">Pastikan JKT48CONNECT_API_KEY tersimpan di environment server lalu mulai ulang aplikasi.</div>';
        return;
      }

      jkcSnapshot = snapshot;
      const resources = snapshot.resources || {};
      const errors = snapshot.errors || {};
      const failed = Object.keys(errors).length;
      status.textContent = "Cache server aktif" + (snapshot.fetchedAt ? " · diperbarui " + fmtDate(snapshot.fetchedAt) : "") +
        (failed ? " · " + failed + " endpoint gagal" : "");

      const view = document.getElementById("jkcView").value;
      const generationSelect = document.getElementById("jkcGeneration");
      if (view === "members") {
        const members = jkcRows(resources.members);
        const generations = Array.from(new Set(members.map((m) => String(jkcValue(m, ["generation", "gen"], ""))).filter(Boolean))).sort();
        const previousGeneration = generationSelect.value;
        generationSelect.innerHTML = '<option value="">Semua generasi</option>' + generations.map((g) => '<option value="' + esc(g) + '">' + esc(g) + "</option>").join("");
        if (generations.includes(previousGeneration)) generationSelect.value = previousGeneration;
        document.getElementById("jkcPlatform").hidden = true;
        const shown = members.filter((m) => jkcMatches(m, false));
        container.innerHTML = '<div class="member-grid">' + shown.map((m) => {
          const image = jkcValue(m, ["img", "image", "avatar", "photo"], "");
          const avatar = image ? '<img class="avatar" src="' + esc(image) + '" alt="" />' : "";
          const nickname = jkcValue(m, ["nickname"], Array.isArray(m.nicknames) ? m.nicknames.join(", ") : "");
          const statusText = jkcValue(m, ["status"], m.is_graduate ? "Alumni" : "Member aktif");
          const memberId = jkcValue(m, ["url", "slug", "_id", "id"], "");
          return '<button class="member-card" type="button" data-member="' + esc(memberId) + '">' + avatar +
            '<span class="member-card-copy"><span class="member-card-name">' + esc(jkcMemberName(m)) + '</span>' +
            '<span class="member-card-meta">' + esc(nickname ? "" + nickname + " · " + statusText : statusText) + "</span></span></button>";
        }).join("") + "</div>";
        for (const button of container.querySelectorAll(".member-card")) {
          button.addEventListener("click", () => openJkcMember(button.dataset.member, button));
        }
        return;
      }

      generationSelect.innerHTML = '<option value="">Semua generasi</option>';
      document.getElementById("jkcPlatform").hidden = view !== "live" && view !== "recent" && view !== "social";
      if (view === "live" || view === "recent") {
        const resource = view === "live" ? "live" : "recent";
        const streams = jkcRows(resources[resource]).filter((item) => jkcMatches(item, true));
        if (view === "live") {
          container.innerHTML = jkcTable(["Member", "Platform", "Judul", "Viewers", "Mulai"], streams.map((s) =>
            "<tr><td>" + esc(jkcMemberName(s)) + "</td><td>" + esc(jkcPlatform(s) || "-") + "</td>" +
            "<td>" + esc(jkcValue(s, ["title", "room_title"], "-")) + "</td>" +
            "<td>" + fmtNum(jkcValue(s, ["viewer_count", "view_count", "current_viewers"], 0)) + "</td>" +
            "<td>" + esc(fmtDate(jkcValue(s, ["started_at", "start_time", "live_at"], ""))) + "</td></tr>"
          ));
          return;
        }

        streams.sort((a, b) => Number(jkcValue(b, ["peak_viewers", "peak_view_count", "peak_viewer_count", "peak_viewer"], 0)) -
          Number(jkcValue(a, ["peak_viewers", "peak_view_count", "peak_viewer_count", "peak_viewer"], 0)));
        container.innerHTML = jkcTable(["Rank", "Member", "Platform", "Peak viewers", "Durasi", "Gift detail", "Replay"], streams.map((s, index) => {
          const dataId = jkcValue(s, ["data_id", "dataId", "id", "stream_id", "slug"], "");
          return "<tr><td>" + (index + 1) + "</td><td>" + esc(jkcMemberName(s)) + "</td>" +
            "<td>" + esc(jkcPlatform(s) || "-") + "</td><td>" + fmtNum(jkcValue(s, ["peak_viewers", "peak_view_count", "peak_viewer_count", "peak_viewer"], 0)) + "</td>" +
            "<td>" + esc(jkcValue(s, ["duration", "duration_text"], "-")) + "</td>" +
            "<td>" + (dataId ? '<button class="btn jkc-detail" type="button" data-id="' + esc(dataId) + '">Lihat gift</button>' : "-") + "</td>" +
            "<td>" + (dataId ? '<button class="btn jkc-replay" type="button" data-id="' + esc(dataId) + '">Cek replay</button>' : "-") + "</td></tr>";
        }));
        for (const button of container.querySelectorAll(".jkc-detail")) {
          button.addEventListener("click", async () => {
            button.disabled = true;
            try {
              const response = await fetch("/api/jkt48connect/recent/" + encodeURIComponent(button.dataset.id));
              const detail = await response.json();
              if (!response.ok) throw new Error(detail.error || "Detail gift gagal dimuat");
              const entries = jkcRows(detail.top_gifters || detail.gifters || detail.gifts || detail.data || detail);
              const giftRows = entries.slice(0, 15).map((g, idx) => "<tr><td>" + (idx + 1) + "</td><td>" +
                esc(jkcValue(g, ["name", "username", "sender_name", "gifter_name"],
                  g.sender && jkcValue(g.sender, ["name", "username"], "-"))) + "</td><td>" +
                esc(jkcValue(g, ["gift_name", "gift", "type"], g.gift && jkcValue(g.gift, ["name", "title"], "-"))) + "</td><td>" +
                fmtNum(jkcValue(g, ["total_gold", "gold", "gold_value", "value", "count"], 0)) + "</td></tr>");
              const title = jkcValue(detail, ["title", "name"], "Gift leaderboard siaran");
              const dialog = document.getElementById("sessionDialog");
              document.getElementById("modalTitle").textContent = title;
              document.getElementById("modalMeta").textContent = "Data gift dari JKT48Connect";
              document.getElementById("modalChart").innerHTML = "";
              document.getElementById("modalChatStats").innerHTML = jkcTable(["Rank", "Pengirim", "Gift", "Gold/nilai"], giftRows);
              dialog.showModal();
            } catch (error) {
              document.getElementById("jkcStatus").textContent = error.message;
            } finally {
              button.disabled = false;
            }
          });
        }
        for (const button of container.querySelectorAll(".jkc-replay")) {
          button.addEventListener("click", async () => {
            button.disabled = true;
            try {
              const detail = await fetchDashboardJson("/api/jkt48connect/archive/" + encodeURIComponent(button.dataset.id));
              const archive = jkcProfileRecord(detail);
              const recordings = Array.isArray(archive.recordings) ? archive.recordings : [];
              const recording = archive.recording && typeof archive.recording === "object" ? archive.recording : {};
              const urls = [...recordings.map((item) => jkcValue(item, ["player_url", "stream_url", "url"], "")), jkcValue(recording, ["stream_url", "player_url", "url"], ""), jkcValue(archive, ["player_url", "replay_url", "stream_url"], "")].filter(jkcIsHttpUrl);
              const dialog = document.getElementById("sessionDialog");
              document.getElementById("modalTitle").textContent = jkcValue(archive, ["title", "name"], "Replay siaran");
              document.getElementById("modalMeta").textContent = "Arsip dari JKT48Connect";
              document.getElementById("modalChart").innerHTML = "";
              document.getElementById("modalChatStats").innerHTML = urls.length
                ? '<div class="member-profile-links">' + urls.map((url, index) => '<a class="member-profile-link" href="' + esc(url) + '" target="_blank" rel="noreferrer">Buka replay ' + (index + 1) + ' ↗</a>').join("") + "</div>"
                : '<div class="inline-empty">Replay belum tersedia untuk sesi ini.</div>';
              dialog.showModal();
            } catch (error) {
              document.getElementById("jkcStatus").textContent = "Replay gagal dimuat: " + error.message;
            } finally {
              button.disabled = false;
            }
          });
        }
        return;
      }

      if (view === "social") {
        const social = resources.social || {};
        const updates = ["x", "instagram", "tiktok"].flatMap((platform) => jkcRows(social[platform]).map((item) => ({ platform, item })));
        const shown = updates.filter(({ item }) => jkcMatches(item, true));
        container.innerHTML = jkcTable(["Platform", "Member", "Update", "Waktu", "Tautan"], shown.map(({ platform, item }) => {
          const link = jkcValue(item, ["url", "permalink", "post_url", "tweet_url", "link"], "");
          return "<tr><td>" + esc(platform === "x" ? "X" : platform === "instagram" ? "Instagram" : "TikTok") + "</td>" +
            "<td>" + esc(jkcMemberName(item)) + "</td>" +
            '<td class="truncate">' + esc(jkcValue(item, ["text", "caption", "title", "description"], "Update baru")) + "</td>" +
            "<td>" + esc(fmtDate(jkcValue(item, ["created_at", "published_at", "timestamp", "date"], ""))) + "</td>" +
            "<td>" + (jkcIsHttpUrl(link) ? '<a class=\"member-profile-link\" href=\"' + esc(link) + '\" target=\"_blank\" rel=\"noreferrer\">Buka ↗</a>' : "-") + "</td></tr>";
        }));
        return;
      }

      if (view === "weekly") {
        if (errors.weekly) {
          container.innerHTML = '<div class="inline-empty">Rekap mingguan tidak tersedia: API JKT48Connect menolak akses (HTTP 401). Periksa API key atau izin endpoint.</div>';
          return;
        }
        const weekly = jkcRows(resources.weekly).filter((item) => jkcMatches(item, false));
        container.innerHTML = jkcTable(["Rank", "Member", "Platform", "Live", "Durasi", "Viewers", "Gift"], weekly.map((item, index) =>
          "<tr><td>" + esc(jkcValue(item, ["rank", "position"], index + 1)) + "</td><td>" + esc(jkcMemberName(item)) + "</td>" +
          "<td>" + esc(jkcPlatform(item) || "-") + "</td><td>" + fmtNum(jkcValue(item, ["total_live", "live_count", "lives", "count"], 0)) + "</td>" +
          "<td>" + esc(jkcValue(item, ["duration", "total_duration", "duration_text"], "-")) + "</td>" +
          "<td>" + fmtNum(jkcValue(item, ["viewers", "total_viewers", "peak_viewers", "views"], 0)) + "</td>" +
          "<td>" + fmtNum(jkcValue(item, ["gift", "total_gift", "gift_total", "total_gold"], 0)) + "</td></tr>"
        ));
        return;
      }

      if (view === "records") {
        const records = jkcRows(resources.records).filter((item) => jkcMatches(item, false));
        container.innerHTML = jkcTable(["Rekor", "Member", "Nilai", "Tanggal"], records.map((item) => {
          const parser = String(jkcValue(item, ["parser"], "")).toLowerCase();
          const rawValue = jkcValue(item, ["value"], null);
          const numericValue = Number(rawValue);
          let displayValue = rawValue == null ? "-" : String(rawValue);
          if (rawValue != null && Number.isFinite(numericValue)) {
            if (parser === "duration") displayValue = fmtDur(Math.round(numericValue / 1000));
            else if (parser === "viewer") displayValue = fmtNum(numericValue) + " penonton";
            else if (parser === "gift") displayValue = fmtNum(numericValue) + " Gold";
            else displayValue = fmtNum(numericValue);
          }
          const image = jkcValue(item, ["img", "image", "avatar"], "");
          const name = jkcMemberName(item) || "Tanpa nama";
          return '<tr><td><span class="record-kind">' + esc(jkcValue(item, ["title", "key"], "Rekor")) + "</span></td>" +
            '<td><div class="creator-cell">' + (image ? '<img class="avatar" src="' + esc(image) + '" alt="" />' : "") +
            "<span>" + esc(name) + "</span></div></td>" +
            '<td class="num">' + esc(displayValue) + "</td><td>" + esc(fmtDate(jkcValue(item, ["date"], ""))) + "</td></tr>";
        }));
        return;
      }

      const agenda = [
        ["Theater", jkcRows(resources.theater)], ["Event", jkcRows(resources.events)],
        ["Berita", jkcRows(resources.news)], ["Ulang tahun", jkcRows(resources.birthday)],
        ["Jadwal berikutnya", jkcRows(resources.upcoming && resources.upcoming.next_schedule)],
        ["Live berikutnya", jkcRows(resources.upcoming && resources.upcoming.next_live)],
        ["IDN Live Plus", jkcRows(resources.upcoming && resources.upcoming.idnplus)],
        ["Ulang tahun terdekat", jkcRows(resources.upcoming && resources.upcoming.next_birthday)]
      ].flatMap(([kind, values]) => values.map((item) => ({ kind, item })));
      const filteredAgenda = agenda.filter(({ item }) => jkcMatches(item, false));
      container.innerHTML = jkcTable(["Jenis", "Judul/member", "Tanggal", "Info"], filteredAgenda.map(({ kind, item }) =>
        "<tr><td>" + esc(kind) + "</td><td>" + esc(jkcValue(item, ["title", "name", "member_name", "setlist"], "-")) + "</td>" +
        "<td>" + esc(fmtDate(jkcValue(item, ["date", "show_date", "published_at", "birthday"], ""))) + "</td>" +
        "<td class=\\\"truncate\\\">" + esc(jkcValue(item, ["description", "team", "status", "url"], "-")) + "</td></tr>"
      ));
    }

    async function fetchDashboardJson(path, timeoutMs = 10000) {
      const response = await fetch(path, { signal: AbortSignal.timeout(timeoutMs) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "HTTP " + response.status);
      return payload;
    }

    async function loadJkt48Connect() {
      try {
        renderJkc(await fetchDashboardJson("/api/jkt48connect", 30000));
      } catch (error) {
        document.getElementById("jkcStatus").textContent = "Data JKT48Connect gagal dimuat: " + error.message;
        document.getElementById("jkcContainer").innerHTML =
          '<div class="inline-empty">Data riwayat dan statistik lokal tetap tersedia. Coba Muat Ulang untuk mengambil data tambahan lagi.</div>';
      }
    }

    let refreshInProgress = false;
    async function refreshAll() {
      if (refreshInProgress) return;
      refreshInProgress = true;
      const refreshButton = document.getElementById("refreshBtn");
      const lastUpdated = document.getElementById("lastUpdated");
      refreshButton.disabled = true;
      lastUpdated.textContent = "Memuat data lokal...";
      void loadJkt48Connect();
      try {
      const [overview, analytics] = await Promise.all([
        fetchDashboardJson("/api/overview"),
        fetchDashboardJson("/api/analytics")
      ]);

      const sum = overview.summary;
      const metrics = [
        ["Sedang Live", fmtNum(sum.activeCount), sum.activeCount > 0 ? "is-live" : "is-muted", ""],
        ["Total Sesi", fmtNum(sum.totalSessions), sum.totalSessions === 0 ? "is-muted" : "", ""],
        ["Total Jam Tayang", fmtDur(sum.totalDurationSeconds), sum.totalDurationSeconds === 0 ? "is-muted" : "", ""],
        ["Rekor Peak Viewers", fmtNum(sum.highestPeakViewCount), sum.highestPeakViewCount === 0 ? "is-muted" : "", ""],
        ["Creator Terpantau", fmtNum(sum.trackedCreators), "", ""],
        ["Total Komentar", fmtNum(sum.totalComments), sum.totalComments === 0 ? "is-muted" : "", ""],
        ["Total Gift", fmtNum(sum.totalGiftCount), sum.totalGiftCount === 0 ? "is-muted" : "", ""],
        ["Total Gold", fmtGold(sum.totalGold), sum.totalGold === 0 ? "is-muted" : "", sum.totalGold > 0 ? fmtIdrFromGold(sum.totalGold) : ""]
      ];
      document.getElementById("kpiGrid").innerHTML = metrics.map(([label, val, cls, sub]) =>
        '<div class="metric-item"><div class="metric-label">' + label + '</div><div class="metric-val ' + cls + '">' + val + "</div>" +
        (sub ? '<div class="metric-sub">' + esc(sub) + "</div>" : "") +
        "</div>"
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
            (s.commentCount != null ? "<span>Komentar: " + fmtNum(s.commentCount) + "</span>" : "") +
            (s.totalGiftCount != null ? "<span>Gift: " + fmtNum(s.totalGiftCount) + "</span>" : "") +
            (s.totalGold != null ? "<span>Gold: " + fmtGold(s.totalGold) + "</span>" : "") +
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
        creatorBody.innerHTML = '<tr><td colspan="10" style="color:#9aa4b8;">Belum ada creator terekam.</td></tr>';
      } else {
        creatorBody.innerHTML = creators.map((c) => {
          const deltaBadge = c.followerDelta && c.followerDelta !== 0
            ? ' <span class="badge badge-up">' + (c.followerDelta > 0 ? "+" : "") + fmtNum(c.followerDelta) + "</span>"
            : "";
          const followers = c.followerCount !== null ? fmtNum(c.followerCount) + deltaBadge : "-";
          const avatar = c.avatar ? '<img class="avatar" src="' + esc(c.avatar) + '" alt="" />' : "";
          const goldTitle = c.totalGold > 0 ? ' title="' + esc(fmtIdrFromGold(c.totalGold)) + '"' : "";
          return (
            "<tr>" +
            '<td><div class="creator-cell">' + avatar + '<div><div>' + esc(c.name) + '</div><div class="creator-handle">@' + esc(c.username) + "</div></div></div></td>" +
            '<td class="num">' + fmtNum(c.sessionCount) + "</td>" +
            '<td class="num">' + fmtDur(c.totalDurationSeconds) + "</td>" +
            '<td class="num">' + fmtNum(c.maxPeakViewCount) + "</td>" +
            '<td class="num">' + fmtNum(c.avgViewCount) + "</td>" +
            '<td class="num">' + fmtNum(c.totalComments) + "</td>" +
            '<td class="num">' + fmtNum(c.totalGiftCount) + "</td>" +
            '<td class="num"' + goldTitle + ">" + fmtGold(c.totalGold) + "</td>" +
            '<td class="num">' + followers + "</td>" +
            '<td style="padding-left:16px;">' + fmtDate(c.lastLiveAt) + "</td>" +
            "</tr>"
          );
        }).join("");
      }

      await loadSessions();
      lastUpdated.textContent = "Diperbarui " + new Date().toLocaleTimeString("id-ID");
      } catch (error) {
        lastUpdated.textContent = "Gagal memuat data lokal: " + error.message;
      } finally {
        refreshInProgress = false;
        refreshButton.disabled = false;
      }
    }

    document.getElementById("refreshBtn").addEventListener("click", refreshAll);
    document.getElementById("statusFilter").addEventListener("change", loadSessions);
    document.getElementById("creatorFilter").addEventListener("input", loadSessions);
    document.getElementById("jkcView").addEventListener("change", () => renderJkc(jkcSnapshot));
    document.getElementById("jkcPlatform").addEventListener("change", () => renderJkc(jkcSnapshot));
    document.getElementById("jkcGeneration").addEventListener("change", () => renderJkc(jkcSnapshot));
    document.getElementById("jkcSearch").addEventListener("input", () => renderJkc(jkcSnapshot));
    document.getElementById("closeDialogBtn").addEventListener("click", () => {
      document.getElementById("sessionDialog").close();
    });
    document.getElementById("closeMemberDialogBtn").addEventListener("click", () => {
      document.getElementById("memberDialog").close();
    });

    refreshAll();
    setInterval(refreshAll, 30000);
  </script>
</body>
</html>`;
}

export function createDashboardRequestHandler(
  storage: TrackerStorage,
  jkt48Connect?: Jkt48ConnectService
): http.RequestListener {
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

    if (pathname === "/api/jkt48connect") {
      if (!jkt48Connect) {
        sendJson(res, 200, { enabled: false, fetchedAt: null, resources: {}, errors: {} });
        return;
      }
      void jkt48Connect.getSnapshot().then((snapshot) => sendJson(res, 200, snapshot)).catch((error) => {
        sendJson(res, 502, { error: error instanceof Error ? error.message : "JKT48Connect request failed" });
      });
      return;
    }

    if (pathname.startsWith("/api/jkt48connect/member/")) {
      const memberId = decodeURIComponent(pathname.slice("/api/jkt48connect/member/".length));
      if (!jkt48Connect) {
        sendJson(res, 503, { error: "Integrasi JKT48Connect belum dikonfigurasi." });
        return;
      }
      void jkt48Connect.getMemberDetail(memberId).then((detail) => sendJson(res, 200, detail)).catch((error) => {
        sendJson(res, 502, { error: error instanceof Error ? error.message : "JKT48Connect request failed" });
      });
      return;
    }

    if (pathname.startsWith("/api/jkt48connect/recent/")) {
      const dataId = decodeURIComponent(pathname.slice("/api/jkt48connect/recent/".length));
      if (!jkt48Connect) {
        sendJson(res, 503, { error: "Integrasi JKT48Connect belum dikonfigurasi." });
        return;
      }
      void jkt48Connect.getRecentDetail(dataId).then((detail) => sendJson(res, 200, detail)).catch((error) => {
        sendJson(res, 502, { error: error instanceof Error ? error.message : "JKT48Connect request failed" });
      });
      return;
    }

    if (pathname.startsWith("/api/jkt48connect/archive/")) {
      const dataId = decodeURIComponent(pathname.slice("/api/jkt48connect/archive/".length));
      if (!jkt48Connect) {
        sendJson(res, 503, { error: "Integrasi JKT48Connect belum dikonfigurasi." });
        return;
      }
      void jkt48Connect.getRecentArchive(dataId).then((detail) => sendJson(res, 200, detail)).catch((error) => {
        sendJson(res, 502, { error: error instanceof Error ? error.message : "JKT48Connect request failed" });
      });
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

export function startDashboardServer(
  storage: TrackerStorage,
  config: AppConfig,
  jkt48Connect?: Jkt48ConnectService
): http.Server {
  const server = http.createServer(createDashboardRequestHandler(storage, jkt48Connect));
  server.listen(config.dashboardPort, config.dashboardHost, () => {
    console.log(`[Dashboard] Analytics server aktif di http://${config.dashboardHost}:${config.dashboardPort}`);
  });
  return server;
}
