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
  <style>
    :root {
      --bg: #0c0e13;
      --surface: #13161e;
      --surface-alt: #191d27;
      --border: #252b38;
      --text: #eef1f7;
      --muted: #929bb0;
      --accent: #e02424;
      --accent-soft: rgba(224, 36, 36, 0.14);
      --ok: #10b981;
      --ok-soft: rgba(16, 185, 129, 0.14);
      --slate: #64748b;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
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
      max-width: 1240px;
      margin: 0 auto;
      padding: 24px 20px 48px;
    }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 24px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-mark {
      width: 36px;
      height: 36px;
      border-radius: 8px;
      background: var(--accent-soft);
      border: 1px solid rgba(224, 36, 36, 0.4);
      display: grid;
      place-items: center;
      color: var(--accent);
    }
    .brand h1 {
      margin: 0;
      font-size: 1.15rem;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
    .brand p {
      margin: 2px 0 0;
      font-size: 0.82rem;
      color: var(--muted);
    }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 0.82rem;
      font-weight: 500;
      cursor: pointer;
    }
    .btn:hover { background: var(--surface-alt); }
    .status-pill {
      font-size: 0.78rem;
      color: var(--muted);
      font-family: var(--mono);
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
      gap: 12px;
      margin-bottom: 28px;
    }
    .kpi {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
    }
    .kpi-label {
      font-size: 0.76rem;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .kpi-val {
      margin-top: 6px;
      font-size: 1.55rem;
      font-weight: 700;
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
    }
    .section {
      margin-bottom: 30px;
    }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      margin-bottom: 12px;
    }
    .section-title {
      margin: 0;
      font-size: 0.96rem;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .section-sub {
      font-size: 0.8rem;
      color: var(--muted);
    }
    .live-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 14px;
    }
    .live-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .live-cover {
      width: 100%;
      height: 150px;
      object-fit: cover;
      background: #1d222f;
      display: block;
    }
    .live-body {
      padding: 12px 14px;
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
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .badge-live {
      background: var(--accent-soft);
      color: #ff6b6b;
      border: 1px solid rgba(224, 36, 36, 0.35);
    }
    .badge-ended {
      background: rgba(100, 116, 139, 0.16);
      color: #cbd5e1;
      border: 1px solid rgba(100, 116, 139, 0.35);
    }
    .badge-up {
      background: var(--ok-soft);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.3);
    }
    .creator-inline {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .avatar {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      object-fit: cover;
      background: #232836;
      flex-shrink: 0;
    }
    .live-title {
      font-size: 0.9rem;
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
      gap: 10px;
      font-size: 0.78rem;
      color: var(--muted);
      font-family: var(--mono);
    }
    .two-col {
      display: grid;
      grid-template-columns: 1.2fr 1fr;
      gap: 16px;
    }
    @media (max-width: 920px) {
      .two-col { grid-template-columns: 1fr; }
    }
    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px;
    }
    .table-wrap {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.83rem;
    }
    th, td {
      text-align: left;
      padding: 9px 10px;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }
    th {
      color: var(--muted);
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    td.num, th.num {
      text-align: right;
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
    }
    tr.clickable:hover {
      background: var(--surface-alt);
      cursor: pointer;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    select, input {
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 0.82rem;
    }
    .empty {
      padding: 24px;
      border: 1px dashed var(--border);
      border-radius: 10px;
      text-align: center;
      color: var(--muted);
      font-size: 0.86rem;
    }
    .calendar-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: 8px;
    }
    .day-cell {
      background: var(--surface-alt);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 10px;
    }
    .day-date {
      font-size: 0.74rem;
      font-family: var(--mono);
      color: var(--muted);
    }
    .day-stat {
      margin-top: 4px;
      font-size: 0.85rem;
      font-weight: 600;
    }
    dialog {
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
      max-width: 720px;
      width: calc(100% - 32px);
    }
    dialog::backdrop {
      background: rgba(0, 0, 0, 0.72);
    }
    .modal-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 14px;
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
            <circle cx="12" cy="12" r="3"/>
          </svg>
        </div>
        <div>
          <h1>IDN Live Tracker &amp; Analytics</h1>
          <p>Histori siaran, tren jam tayang, peak viewers, dan pertumbuhan follower creator</p>
        </div>
      </div>
      <div class="toolbar">
        <span id="lastUpdated" class="status-pill">Memuat...</span>
        <button id="refreshBtn" class="btn" type="button">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 12a9 9 0 1 1-2.64-6.36"/>
            <polyline points="21 3 21 9 15 9"/>
          </svg>
          Muat Ulang
        </button>
      </div>
    </header>

    <section class="kpi-grid" id="kpiGrid"></section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">Sedang Live Sekarang</h2>
        <span class="section-sub" id="activeSub">0 siaran aktif</span>
      </div>
      <div id="activeContainer"></div>
    </section>

    <section class="section two-col">
      <div class="panel">
        <div class="section-head">
          <h2 class="section-title">Tren Jam Prime-Time (00-23)</h2>
          <span class="section-sub">Jumlah sesi &amp; rata-rata viewers per jam mulai</span>
        </div>
        <div id="primeTimeChart"></div>
      </div>
      <div class="panel">
        <div class="section-head">
          <h2 class="section-title">Kalender Aktivitas Harian</h2>
          <span class="section-sub">30 hari terakhir terekam</span>
        </div>
        <div id="calendarContainer"></div>
      </div>
    </section>

    <section class="section panel">
      <div class="section-head">
        <h2 class="section-title">Statistik Performa Creator</h2>
        <span class="section-sub">Frekuensi live, total jam, peak viewers, dan follower</span>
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
              <th>Terakhir Live</th>
            </tr>
          </thead>
          <tbody id="creatorRows"></tbody>
        </table>
      </div>
    </section>

    <section class="section panel">
      <div class="section-head">
        <h2 class="section-title">Riwayat Sesi Siaran</h2>
        <div class="filters">
          <select id="statusFilter">
            <option value="">Semua Status</option>
            <option value="live">Live</option>
            <option value="ended">Selesai</option>
          </select>
          <input id="creatorFilter" type="search" placeholder="Filter username creator..." />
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
              <th>Mulai</th>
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
      const maxSessions = Math.max(1, ...items.map((i) => i.sessionCount));
      const w = 620;
      const h = 190;
      const padL = 24;
      const padB = 24;
      const chartW = w - padL - 10;
      const chartH = h - padB - 14;
      const barW = chartW / 24;

      const bars = items.map((item, idx) => {
        const barH = Math.round((item.sessionCount / maxSessions) * chartH);
        const x = padL + idx * barW + 2;
        const y = chartH - barH + 8;
        const label = String(item.hour).padStart(2, "0");
        const fill = item.sessionCount > 0 ? "#e02424" : "#242a38";
        const text = idx % 3 === 0
          ? '<text x="' + (x + (barW - 4) / 2) + '" y="' + (h - 6) + '" fill="#929bb0" font-size="10" text-anchor="middle">' + label + '</text>'
          : "";
        return (
          '<g><title>' + label + ':00 | ' + item.sessionCount + ' sesi | avg ' + fmtNum(item.avgViewCount) + ' view</title>' +
          '<rect x="' + x + '" y="' + y + '" width="' + Math.max(4, barW - 4) + '" height="' + Math.max(2, barH) + '" rx="2" fill="' + fill + '" />' +
          text + '</g>'
        );
      }).join("");

      container.innerHTML =
        '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="190" role="img" aria-label="Grafik jam prime-time">' +
        bars +
        "</svg>";
    }

    function renderSampleCurve(samples) {
      if (!samples || samples.length === 0) {
        return '<div class="empty">Belum ada sampel polling penonton untuk sesi ini.</div>';
      }
      const w = 640;
      const h = 210;
      const padL = 44;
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
        '<line x1="' + padL + '" y1="' + (padT + ch) + '" x2="' + (w - padR) + '" y2="' + (padT + ch) + '" stroke="#2a3142" />' +
        '<text x="4" y="' + (padT + 10) + '" fill="#929bb0" font-size="11">' + fmtNum(maxV) + "</text>" +
        '<text x="4" y="' + (padT + ch) + '" fill="#929bb0" font-size="11">0</text>' +
        '<polyline fill="none" stroke="#e02424" stroke-width="2.5" points="' + points + '" />' +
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
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#929bb0;">Belum ada data sesi yang sesuai.</td></tr>';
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
          "<td>" + esc(s.title || "-") + "</td>" +
          "<td>" + esc(s.categoryName || "-") + "</td>" +
          '<td class="num">' + fmtDur(s.durationSeconds) + "</td>" +
          '<td class="num">' + fmtNum(s.peakViewCount) + "</td>" +
          '<td class="num">' + fmtNum(s.avgViewCount) + "</td>" +
          "<td>" + fmtDate(s.liveAt) + "</td>" +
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
      document.getElementById("kpiGrid").innerHTML = [
        ["Sedang Live", fmtNum(sum.activeCount)],
        ["Total Sesi", fmtNum(sum.totalSessions)],
        ["Total Jam Tayang", fmtDur(sum.totalDurationSeconds)],
        ["Rekor Peak Viewers", fmtNum(sum.highestPeakViewCount)],
        ["Creator Terpantau", fmtNum(sum.trackedCreators)]
      ].map(([label, val]) =>
        '<div class="kpi"><div class="kpi-label">' + label + '</div><div class="kpi-val">' + val + "</div></div>"
      ).join("");

      document.getElementById("activeSub").textContent = overview.activeSessions.length + " siaran aktif";
      const activeEl = document.getElementById("activeContainer");
      if (!overview.activeSessions.length) {
        activeEl.innerHTML = '<div class="empty">Saat ini tidak ada streamer target yang sedang live.</div>';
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
        calEl.innerHTML = '<div class="empty">Belum ada riwayat harian terekam.</div>';
      } else {
        calEl.innerHTML = '<div class="calendar-grid">' + analytics.dailyCalendar.slice(0, 12).map((d) =>
          '<div class="day-cell"><div class="day-date">' + esc(d.date) + '</div>' +
          '<div class="day-stat">' + d.sessionCount + " sesi</div>" +
          '<div class="day-date">' + fmtDur(d.totalDurationSeconds) + " | peak " + fmtNum(d.maxPeakViewCount) + "</div></div>"
        ).join("") + "</div>";
      }

      const creatorBody = document.getElementById("creatorRows");
      const creators = analytics.creatorLeaderboard || [];
      if (!creators.length) {
        creatorBody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#929bb0;">Belum ada creator terekam.</td></tr>';
      } else {
        creatorBody.innerHTML = creators.map((c) => {
          const deltaBadge = c.followerDelta && c.followerDelta !== 0
            ? ' <span class="badge badge-up">' + (c.followerDelta > 0 ? "+" : "") + fmtNum(c.followerDelta) + "</span>"
            : "";
          const followers = c.followerCount !== null ? fmtNum(c.followerCount) + deltaBadge : "-";
          return (
            "<tr>" +
            "<td>" + esc(c.name) + " (<code>@" + esc(c.username) + "</code>)</td>" +
            '<td class="num">' + fmtNum(c.sessionCount) + "</td>" +
            '<td class="num">' + fmtDur(c.totalDurationSeconds) + "</td>" +
            '<td class="num">' + fmtNum(c.maxPeakViewCount) + "</td>" +
            '<td class="num">' + fmtNum(c.avgViewCount) + "</td>" +
            '<td class="num">' + followers + "</td>" +
            "<td>" + fmtDate(c.lastLiveAt) + "</td>" +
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
