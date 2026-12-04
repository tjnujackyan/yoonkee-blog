import {
  buildIpReport,
  collectClientContext,
  fetchIpBundle,
  maskIpText,
  probeWebRtc,
} from "./ip-intel-core.js";

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const INLINE_FLAGS = {
  US: `<svg viewBox="0 0 24 17"><rect width="24" height="17" fill="#b22234"/><path d="M0 2.6h24M0 5.2h24M0 7.8h24M0 10.4h24M0 13h24M0 15.6h24" stroke="#fff" stroke-width="1.3"/><rect width="10.5" height="9.1" fill="#3c3b6e"/><g fill="#fff"><circle cx="2" cy="2" r=".7"/><circle cx="5.2" cy="2" r=".7"/><circle cx="8.4" cy="2" r=".7"/><circle cx="3.6" cy="4.5" r=".7"/><circle cx="6.8" cy="4.5" r=".7"/><circle cx="2" cy="7" r=".7"/><circle cx="5.2" cy="7" r=".7"/><circle cx="8.4" cy="7" r=".7"/></g></svg>`,
  CN: `<svg viewBox="0 0 24 17"><rect width="24" height="17" fill="#de2910"/><polygon points="4.5,2.2 5.3,4.7 7.9,4.7 5.8,6.2 6.6,8.7 4.5,7.1 2.4,8.7 3.2,6.2 1.1,4.7 3.7,4.7" fill="#ffde00"/><g fill="#ffde00"><circle cx="9.6" cy="2.2" r=".8"/><circle cx="11.2" cy="4" r=".8"/><circle cx="11.2" cy="6.5" r=".8"/><circle cx="9.6" cy="8.3" r=".8"/></g></svg>`,
  HK: `<svg viewBox="0 0 24 17"><rect width="24" height="17" fill="#de2910"/><circle cx="12" cy="8.5" r="4.2" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="3.2 2"/></svg>`,
  TW: `<svg viewBox="0 0 24 17"><rect width="24" height="17" fill="#fe0000"/><rect width="12" height="8.5" fill="#000095"/><circle cx="6" cy="4.25" r="2.2" fill="#fff"/></svg>`,
  JP: `<svg viewBox="0 0 24 17"><rect width="24" height="17" fill="#fff"/><circle cx="12" cy="8.5" r="4.6" fill="#bc002d"/></svg>`,
  KR: `<svg viewBox="0 0 24 17"><rect width="24" height="17" fill="#fff"/><circle cx="12" cy="8.5" r="4.2" fill="#cd2e3a"/><path d="M7.8 8.5a4.2 4.2 0 0 0 8.4 0 2.1 2.1 0 0 0-4.2 0 2.1 2.1 0 0 1-4.2 0z" fill="#0047a0"/></svg>`,
  SG: `<svg viewBox="0 0 24 17"><rect width="24" height="8.5" fill="#ef3340"/><rect y="8.5" width="24" height="8.5" fill="#fff"/><circle cx="5.6" cy="4.3" r="2.6" fill="#fff"/><circle cx="6.5" cy="4.3" r="2.3" fill="#ef3340"/></svg>`,
  GB: `<svg viewBox="0 0 24 17"><rect width="24" height="17" fill="#012169"/><path d="M0 0l24 17M24 0L0 17" stroke="#fff" stroke-width="3"/><path d="M0 0l24 17M24 0L0 17" stroke="#c8102e" stroke-width="1.4"/><path d="M12 0v17M0 8.5h24" stroke="#fff" stroke-width="4.8"/><path d="M12 0v17M0 8.5h24" stroke="#c8102e" stroke-width="2.8"/></svg>`,
  DE: `<svg viewBox="0 0 24 17"><rect width="24" height="5.7" fill="#000"/><rect y="5.7" width="24" height="5.7" fill="#dd0000"/><rect y="11.4" width="24" height="5.6" fill="#ffce00"/></svg>`,
  FR: `<svg viewBox="0 0 24 17"><rect width="8" height="17" fill="#002395"/><rect x="8" width="8" height="17" fill="#fff"/><rect x="16" width="8" height="17" fill="#ed2939"/></svg>`,
  NL: `<svg viewBox="0 0 24 17"><rect width="24" height="5.7" fill="#ae1c28"/><rect y="5.7" width="24" height="5.7" fill="#fff"/><rect y="11.4" width="24" height="5.6" fill="#21468b"/></svg>`,
  CA: `<svg viewBox="0 0 24 17"><rect width="6" height="17" fill="#d80621"/><rect x="6" width="12" height="17" fill="#fff"/><rect x="18" width="6" height="17" fill="#d80621"/><polygon points="12,4 13.8,8.5 12,8 12,12.5 11.4,12.5 11.4,8 10.2,8.5" fill="#d80621"/></svg>`,
  AU: `<svg viewBox="0 0 24 17"><rect width="24" height="17" fill="#00008b"/><path d="M0 0l12 8.5M12 0L0 8.5" stroke="#fff" stroke-width="2"/><path d="M6 0v8.5M0 4.25h12" stroke="#fff" stroke-width="2.6"/><path d="M6 0v8.5M0 4.25h12" stroke="#c8102e" stroke-width="1.4"/><circle cx="6" cy="13" r="1.4" fill="#fff"/><circle cx="18" cy="5" r="1" fill="#fff"/><circle cx="18" cy="12" r="1.1" fill="#fff"/></svg>`,
  RU: `<svg viewBox="0 0 24 17"><rect width="24" height="5.7" fill="#fff"/><rect y="5.7" width="24" height="5.7" fill="#0039a6"/><rect y="11.4" width="24" height="5.6" fill="#d52b1e"/></svg>`,
};

function flagBadge(code, w = 18) {
  const cc = String(code || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return "";
  const h = Math.round((w * 17) / 24);
  if (INLINE_FLAGS[cc]) {
    const uri = `data:image/svg+xml,${encodeURIComponent(INLINE_FLAGS[cc].replace("<svg ", `<svg xmlns='http://www.w3.org/2000/svg' `))}`;
    return `<img class="ip-flag-svg" src="${uri}" width="${w}" height="${h}" alt="${cc}" />`;
  }
  return `<span style="font-family:var(--mono);font-size:11px;opacity:0.75">[${esc(cc)}]</span>`;
}

function toneClass(tone) {
  if (tone === "green") return "ip-tone-green";
  if (tone === "amber") return "ip-tone-amber";
  if (tone === "red") return "ip-tone-red";
  return "";
}

function meterColor(score) {
  if (score >= 85) return "#15803d";
  if (score >= 60) return "#b45309";
  return "#b91c1c";
}

let activeController = null;

function mountIpPage() {
  const root = document.querySelector("[data-ip-app]");
  if (!root || root.dataset.ipMounted === "1") return;
  root.dataset.ipMounted = "1";

  if (activeController) activeController.abort();
  activeController = new AbortController();
  const { signal } = activeController;

  const dotEl = root.querySelector("[data-ip-dot]");
  const statusEl = root.querySelector("[data-ip-status]");
  const formEl = root.querySelector("[data-ip-form]");
  const inputEl = root.querySelector("[data-ip-input]");
  const selfBtn = root.querySelector("[data-ip-self]");
  const maskBtn = root.querySelector("[data-ip-mask]");
  const refreshBtn = root.querySelector("[data-ip-refresh]");
  const heroZone = root.querySelector("[data-hero-zone]");
  const lensBody = root.querySelector("[data-lens-body]");
  const detailZone = root.querySelector("[data-detail-zone]");

  const client = collectClientContext();
  const state = {
    queryIp: new URLSearchParams(location.search).get("ip")?.trim() || "",
    masked: false,
    lensTab: "narrative",
    report: null,
  };

  function renderHero() {
    const rep = state.report;
    if (!rep) return;
    const shownIp = maskIpText(rep.ip, state.masked);
    const scoreCls = toneClass(rep.grade.tone);
    const scoreSummary =
      rep.fullCount === 4
        ? `${rep.grade.short} · 四维无扣分`
        : `${rep.grade.short} · ${rep.fullCount}/4 项满分`;

    heroZone.innerHTML = `
      <div class="ip-hero-left">
        <div class="ip-addr-row">
          ${flagBadge(rep.cc, 26)}
          <span class="ip-addr">${esc(shownIp)}</span>
          <button type="button" class="ip-copy-trigger" data-copy-ip>复制</button>
        </div>
        <p class="ip-loc-line">
          ${esc(rep.countryNameZh)}${rep.regionCity ? ` · ${esc(rep.regionCity)}` : ""} · ${esc(rep.timezone)} · ${esc(rep.version)}
        </p>
        <ul class="ip-traits">
          ${rep.tags
            .map(
              (t) => `<li>
                <i class="ip-dot-tone is-${t.tone}" aria-hidden="true"></i>
                <span>${esc(t.text)}</span>
              </li>`,
            )
            .join("")}
        </ul>
      </div>

      <div class="ip-hero-score">
        <div class="ip-score-figure">
          <span class="ip-score-num ${scoreCls}">${rep.totalScore}</span>
          <span class="ip-score-max">/ 100</span>
        </div>
        <p class="ip-score-caption">${esc(scoreSummary)}</p>
      </div>
    `;
  }

  function renderLens() {
    const rep = state.report;
    if (!rep) return;
    const shownIp = maskIpText(rep.ip, state.masked);
    const accessDesc = rep.isDualIsp ? "家庭宽带" : rep.l2Role.kind === "hosting" ? "云或数据中心网段" : "专线/机构网络";
    const routeDesc = rep.isNative ? "原生 IP" : "广播 IP";
    const localFlag = client.localCc ? `${flagBadge(client.localCc, 15)} ` : "";
    const tzDiffStr = rep.tzDiffHours === 0 ? "与出口一致" : `与出口差 ${Math.abs(rep.tzDiffHours)} 小时`;

    const rtcPhrase = !rep.isSelf
      ? "指定外部地址查询"
      : rep.webrtcLeak
        ? `WebRTC 检出异网段候选 (${maskIpText(rep.rtcIps[0], state.masked)})`
        : "WebRTC 未见异网段暴露";

    if (state.lensTab === "narrative") {
      lensBody.innerHTML = `
        <p class="ip-prose">
          正通过 <u class="ip-u u-edge">${flagBadge(rep.cc, 16)} ${esc(rep.countryNameZh)}的${esc(accessDesc)}（${esc(routeDesc)}）</u> 发起请求，路由归属
          <u class="ip-u u-db">${esc(rep.asName)}${rep.asnNum ? ` (AS${rep.asnNum})` : ""}</u>；浏览器自报为
          <u class="ip-u u-ua">${esc(client.label)}</u>，${rep.tzDiffHours === 0 ? "本地时钟位于" : "但本地时钟停在"}
          <u class="ip-u u-ua">${localFlag}${esc(client.localTz)}（${esc(tzDiffStr)}）</u>，<u class="ip-u u-rtc">${esc(rtcPhrase)}</u>。
        </p>

        <ul class="ip-ai-row" aria-label="AI 平台可用状态">
          ${rep.aiList
            .map((a) => {
              const dot = a.status === "supported" ? "is-green" : a.status === "partial" ? "is-amber" : "is-red";
              return `<li>
                <i class="ip-dot-tone ${dot}" aria-hidden="true"></i>
                <strong>${esc(a.name)}</strong>
                <span class="ai-state">${esc(a.label)}</span>
              </li>`;
            })
            .join("")}
        </ul>

        <div class="ip-source-key" aria-hidden="true">
          <span class="u-edge">边缘出口</span>
          <span class="u-db">RIR 与路由库</span>
          <span class="u-ua">浏览器环境</span>
          <span class="u-rtc">本地探测</span>
        </div>
      `;
      return;
    }

    if (state.lensTab === "topo") {
      const coloStr = rep.edge?.colo ? ` · 接入点 ${rep.edge.colo}` : "";
      lensBody.innerHTML = `
        <div class="ip-hops">
          <div class="ip-hop">
            <span class="ip-hop-step">本地终端</span>
            <strong>${esc(client.label)}</strong>
            <p>${esc(client.localTz)}（${esc(tzDiffStr)}）<br/>${esc(client.lang)} · ${esc(rtcPhrase)}</p>
          </div>
          <div class="ip-hop">
            <span class="ip-hop-step">公网出口</span>
            <strong>${flagBadge(rep.cc, 16)} ${esc(shownIp)}</strong>
            <p>${rep.asnNum ? `AS${rep.asnNum} · ` : ""}${esc(rep.asName)}<br/>${esc(rep.countryNameZh)}${rep.regionCity ? ` · ${esc(rep.regionCity)}` : ""}${esc(coloStr)}</p>
          </div>
          <div class="ip-hop">
            <span class="ip-hop-step">服务地区准入</span>
            <strong>纯净度 ${rep.totalScore} / 100</strong>
            <p>${rep.aiList.map((a) => `${esc(a.name)} ${esc(a.label)}`).join(" · ")}</p>
          </div>
        </div>
      `;
      return;
    }

    const snapshot = {
      ip: shownIp,
      country: `${rep.cc} (${rep.countryNameZh})`,
      timezone: rep.timezone,
      localTimezone: client.localTz,
      timezoneDeltaHours: rep.tzDiffHours,
      client: client.label,
      asn: rep.asnNum ? `AS${rep.asnNum} ${rep.asName}` : rep.asName,
      whoisOrg: rep.layer2Org,
      cidr: rep.layer2Cidr,
      rdns: maskIpText(rep.rdns, state.masked) || null,
      score: rep.totalScore,
      ai: Object.fromEntries(rep.aiList.map((a) => [a.id, a.status])),
    };
    lensBody.innerHTML = `
      <div class="ip-raw-wrap">
        <button type="button" class="ip-copy-trigger ip-raw-copy" data-copy-json>复制 JSON</button>
        <pre class="ip-raw-pre">${esc(JSON.stringify(snapshot, null, 2))}</pre>
      </div>
    `;
  }

  function renderDetails() {
    const rep = state.report;
    if (!rep) return;
    const shownRdns = maskIpText(rep.rdns, state.masked);
    const abuseLabels = ["极低", "低", "中等", "偏高", "极高"];
    const shareTitles = ["< 20 台 · 家宽独享池", "20+ 台 · 专线子网", "100+ 台 · 云或机房段", "1000+ 台 · 共享代理", "10000+ 台 · 公共网关"];

    detailZone.innerHTML = `
      <div>
        <h3 class="ip-col-title">归属与路由穿透</h3>
        <dl class="ip-dl">
          <div class="ip-dl-row">
            <dt>一层 ASN</dt>
            <dd>
              <span class="ip-dl-main">${rep.asnNum ? `AS${rep.asnNum} · ` : ""}${esc(rep.asName)}</span>
              <span class="ip-dl-tag ${toneClass(rep.l1Role.tone)}">${esc(rep.l1Role.label)}</span>
            </dd>
          </div>
          <div class="ip-dl-row">
            <dt>二层网段</dt>
            <dd>
              <span class="ip-dl-main">${esc(rep.layer2Org)}${rep.layer2Cidr ? ` (${esc(rep.layer2Cidr)})` : ""}</span>
              <span class="ip-dl-tag ${toneClass(rep.l2Role.tone)}">${esc(rep.l2Role.label)}</span>
            </dd>
          </div>
          <div class="ip-dl-row">
            <dt>网段注册地</dt>
            <dd>
              <span class="ip-dl-main">${flagBadge(rep.netCountry, 15)} ${esc(rep.netCountryZh)} (${esc(rep.netCountry || "-")})</span>
              <span class="ip-dl-tag ${rep.netConsistent ? "ip-tone-green" : "ip-tone-amber"}">${rep.netConsistent ? "与定位一致" : "跨区广播段"}</span>
            </dd>
          </div>
          <div class="ip-dl-row">
            <dt>ASN 注册地</dt>
            <dd>
              <span class="ip-dl-main">${flagBadge(rep.asnCountry, 15)} ${esc(rep.asnCountryZh)} (${esc(rep.asnCountry || "-")})</span>
              <span class="ip-dl-tag ${rep.asnConsistent ? "ip-tone-green" : "ip-tone-amber"}">${rep.asnConsistent ? "与定位一致" : "跨国宣告"}</span>
            </dd>
          </div>
          <div class="ip-dl-row">
            <dt>反向解析</dt>
            <dd>
              <span class="ip-dl-main mono">${esc(shownRdns || "未配置 PTR")}</span>
              <span class="ip-dl-tag ${toneClass(rep.rdnsBadge.tone)}">${esc(rep.rdnsBadge.text)}</span>
            </dd>
          </div>
          <div class="ip-dl-row">
            <dt>网段历史</dt>
            <dd><span class="ip-dl-main">${esc(rep.historyText)}</span></dd>
          </div>
          <div class="ip-dl-row">
            <dt>网络规模</dt>
            <dd>
              <span class="ip-dl-main">${esc(rep.scaleType)}</span>
              ${
                rep.asnNum
                  ? `<a class="ip-ext" href="https://bgp.he.net/AS${rep.asnNum}" target="_blank" rel="noopener noreferrer">AS${rep.asnNum} 档案 ↗</a>`
                  : ""
              }
            </dd>
          </div>
        </dl>
      </div>

      <div>
        <h3 class="ip-col-title">纯净度与网段特征</h3>
        <div class="ip-meters">
          ${rep.dims
            .map((d) => {
              const c = meterColor(d.score);
              return `<div class="ip-meter">
                <div class="ip-meter-head">
                  <span>${esc(d.name)}</span>
                  <strong style="color:${c}">${d.score}</strong>
                </div>
                <div class="ip-meter-line">
                  <div class="ip-meter-fill" style="width:${d.score}%;background:${c}"></div>
                </div>
                <div class="ip-meter-note">${esc(d.note)}</div>
              </div>`;
            })
            .join("")}
        </div>

        <dl class="ip-dl">
          <div class="ip-dl-row">
            <dt>流量倾向</dt>
            <dd>
              <span class="ip-dl-main">人 ${rep.humanPct}% · 机 ${rep.botPct}%</span>
              <span class="ip-dl-tag">${esc(rep.infoRatio)}</span>
            </dd>
          </div>
          <div class="ip-dl-row">
            <dt>滥用风险</dt>
            <dd>
              <span class="ip-dl-main ${rep.abuseIdx <= 1 ? "ip-tone-green" : "ip-tone-amber"}">${abuseLabels[rep.abuseIdx]}</span>
              <span class="ip-dl-tag">${rep.dims[2].score === 100 ? "公开威胁库 0 命中" : esc(rep.dims[2].note)}</span>
            </dd>
          </div>
          <div class="ip-dl-row">
            <dt>共享规模</dt>
            <dd><span class="ip-dl-main">${shareTitles[rep.shareIdx]}</span></dd>
          </div>
        </dl>
      </div>

      <p class="ip-sheet-foot" style="grid-column: 1 / -1">
        数据实时聚合自 ipforai.cc、RIPEstat (RIR WHOIS / BGP) 与 PeeringDB。${esc(rep.disclaimer)}
      </p>
    `;
  }

  async function runCheck(targetIp = "") {
    state.queryIp = targetIp.trim();
    if (inputEl) inputEl.value = state.queryIp;
    if (selfBtn) selfBtn.hidden = !state.queryIp;
    dotEl?.classList.add("is-busy");
    if (statusEl) statusEl.textContent = state.queryIp ? `正在查询 ${state.queryIp} …` : "正在检测当前网络出口…";

    const url = new URL(location.href);
    if (state.queryIp) url.searchParams.set("ip", state.queryIp);
    else url.searchParams.delete("ip");
    history.replaceState(null, "", url);

    try {
      const [bundle, rtc] = await Promise.all([
        fetchIpBundle(state.queryIp),
        !state.queryIp ? probeWebRtc() : Promise.resolve({ supported: false, ips: [] }),
      ]);
      if (signal.aborted) return;
      state.report = buildIpReport(bundle, client, rtc);
      dotEl?.classList.remove("is-busy");
      const label = state.report.isSelf ? "当前出口" : `查询地址 ${maskIpText(state.report.ip, state.masked)}`;
      if (statusEl) statusEl.textContent = `${label} · 耗时 ${state.report.elapsedMs}ms`;
      renderHero();
      renderLens();
      renderDetails();
    } catch (err) {
      if (signal.aborted) return;
      dotEl?.classList.remove("is-busy");
      if (statusEl) statusEl.textContent = `查询未完成：${err?.message || err}`;
    }
  }

  formEl?.addEventListener("submit", (e) => {
    e.preventDefault();
    runCheck(inputEl?.value || "");
  }, { signal });

  selfBtn?.addEventListener("click", () => runCheck(""), { signal });
  refreshBtn?.addEventListener("click", () => runCheck(state.queryIp), { signal });

  maskBtn?.addEventListener("click", () => {
    state.masked = !state.masked;
    maskBtn.setAttribute("aria-pressed", String(state.masked));
    maskBtn.textContent = state.masked ? "显示" : "打码";
    renderHero();
    renderLens();
    renderDetails();
  }, { signal });

  root.querySelectorAll("[data-view-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.lensTab = tab.dataset.viewTab;
      root.querySelectorAll("[data-view-tab]").forEach((b) => {
        const on = b === tab;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      renderLens();
    }, { signal });
  });

  root.addEventListener("click", async (e) => {
    const copyIpBtn = e.target.closest("[data-copy-ip]");
    if (copyIpBtn && state.report) {
      await navigator.clipboard?.writeText(state.report.ip);
      copyIpBtn.textContent = "已复制";
      setTimeout(() => { copyIpBtn.textContent = "复制"; }, 1500);
      return;
    }
    const copyJsonBtn = e.target.closest("[data-copy-json]");
    if (copyJsonBtn && state.report) {
      const pre = lensBody.querySelector("pre")?.textContent || "";
      await navigator.clipboard?.writeText(pre);
      copyJsonBtn.textContent = "已复制";
      setTimeout(() => { copyJsonBtn.textContent = "复制 JSON"; }, 1500);
    }
  }, { signal });

  runCheck(state.queryIp);
}

document.addEventListener("astro:page-load", mountIpPage);
if (document.readyState !== "loading") mountIpPage();
else document.addEventListener("DOMContentLoaded", mountIpPage, { once: true });
