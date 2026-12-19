// ==========================================
// NOTIFICAÇÕES RÁPIDAS DE CONQUISTA (TOAST NO CANTO) - HOLOC UFMA
// Todas as 10 raridades ficam no canto superior direito, sem bloquear a tela.
// ==========================================
import { escaparHtml } from "../utils/helpers.js";
import { obterIconeSvgConquista } from "./icones_conquistas.js";

const CONFIG_RAR = {
    comum:        { dur: 2800, cols: [],                                                              n: 0,  sh: "c", v: 0,   g: 0,    s: 0 },
    incomum:      { dur: 2900, cols: [],                                                              n: 0,  sh: "c", v: 0,   g: 0,    s: 0 },
    rara:         { dur: 3200, cols: ["#3b82f6", "#bfdbfe"],                                          n: 10, sh: "c", v: 2.5, g: 0.05, s: 2.3 },
    ultra_rara:   { dur: 3400, cols: ["#22d3ee", "#cffafe"],                                          n: 16, sh: "d", v: 3.0, g: 0.05, s: 2.8 },
    epica:        { dur: 3800, cols: ["#a855f7", "#f3e8ff"],                                          n: 26, sh: "d", v: 3.8, g: 0.04, s: 3.4 },
    lendaria:     { dur: 4000, cols: ["#f59e0b", "#fef3c7"],                                          n: 36, sh: "s", v: 4.5, g: 0.09, s: 4.2, up: 1.8 },
    mitica:       { dur: 4200, cols: ["#ec4899", "#fff1f7"],                                          n: 42, sh: "s", v: 5.0, g: 0.04, s: 4.5 },
    eterna:       { dur: 4400, cols: ["#818cf8", "#67e8f9"],                                          n: 46, sh: "s", v: 5.0, g: 0.03, s: 4.5 },
    unica:        { dur: 4400, cols: ["#a3e635", "#bef264", "#f7fee7"],                               n: 48, sh: "s", v: 5.2, g: 0.02, s: 4.6 },
    inalcancavel: { dur: 4800, cols: ["#ff3d6e", "#ffd166", "#fff3c4", "#8b5cf6", "#22d3ee"],         n: 56, sh: "s", v: 5.6, g: 0.05, s: 4.8 }
};

const ORDEM_RAR = {
    inalcancavel: 0, unica: 1, eterna: 2, mitica: 3, lendaria: 4,
    epica: 5, ultra_rara: 6, rara: 7, incomum: 8, comum: 9, ninguem: 10
};

let wrapEl = null;
let canvasEl = null;
let ctx = null;
let particulas = [];
let rafId = 0;
let timerFechar = null;
let timerLimpar = null;

function garantirElementos() {
    if (!wrapEl) {
        wrapEl = document.createElement("div");
        wrapEl.id = "holocConqToast";
        wrapEl.className = "hc-toast-wrap";
        wrapEl.setAttribute("role", "status");
        wrapEl.setAttribute("aria-live", "polite");
        wrapEl.addEventListener("click", fecharToastAtual);
        document.body.appendChild(wrapEl);
    }
    if (!canvasEl) {
        canvasEl = document.createElement("canvas");
        canvasEl.id = "holocConqCanvas";
        canvasEl.className = "hc-toast-canvas";
        document.body.appendChild(canvasEl);
        ctx = canvasEl.getContext("2d");
        redimensionarCanvas();
        window.addEventListener("resize", redimensionarCanvas);
    }
}

function redimensionarCanvas() {
    if (!canvasEl || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasEl.width = window.innerWidth * dpr;
    canvasEl.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function dispararParticulas(x, y, cfg) {
    if (!cfg || !cfg.cols || cfg.cols.length === 0 || !ctx) return;
    for (let i = 0; i < cfg.n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const vel = cfg.v * (0.35 + Math.random() * 0.8);
        particulas.push({
            x, y,
            vx: Math.cos(ang) * vel,
            vy: Math.sin(ang) * vel - (cfg.up || 0),
            g: cfg.g,
            l: 0,
            L: 48 + Math.random() * 34,
            s: cfg.s * (0.6 + Math.random() * 0.75),
            c: cfg.cols[i % cfg.cols.length],
            sh: cfg.sh,
            r: Math.random() * 6,
            w: (Math.random() - 0.5) * 0.22
        });
    }
    if (!rafId) rafId = requestAnimationFrame(animarParticulas);
}

function animarParticulas() {
    if (!ctx) return;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particulas = particulas.filter((p) => p.l < p.L);
    for (const p of particulas) {
        p.l++;
        p.vx *= 0.98;
        p.vy = p.vy * 0.98 + p.g;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.w;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(0, 1 - p.l / p.L);
        ctx.fillStyle = p.c;
        ctx.beginPath();
        const s = p.s;
        if (p.sh === "c") {
            ctx.arc(0, 0, s * 0.6, 0, Math.PI * 2);
        } else if (p.sh === "d") {
            ctx.moveTo(0, -s); ctx.lineTo(s * 0.6, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.6, 0);
        } else {
            ctx.moveTo(0, -s * 1.5); ctx.lineTo(s * 0.28, -s * 0.28); ctx.lineTo(s * 1.5, 0);
            ctx.lineTo(s * 0.28, s * 0.28); ctx.lineTo(0, s * 1.5); ctx.lineTo(-s * 0.28, s * 0.28);
            ctx.lineTo(-s * 1.5, 0); ctx.lineTo(-s * 0.28, -s * 0.28);
        }
        ctx.fill();
        ctx.restore();
    }
    if (particulas.length > 0) {
        rafId = requestAnimationFrame(animarParticulas);
    } else {
        rafId = 0;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
}

function ringHtml(delay = 0, scale = 2.4) {
    return `<i class="hc-ring" style="--d:${delay}s;--s:${scale}"></i>`;
}
function beamHtml(ang, delay = 0) {
    return `<i class="hc-bm" style="--a:${ang}deg;--d:${delay}s"></i>`;
}
function cracksMiniHtml() {
    let paths = "";
    for (let k = 0; k < 7; k++) {
        const a = k * 51 + 10;
        const r1 = 18, r2 = 34;
        const x1 = Math.cos(a * Math.PI / 180) * r1;
        const y1 = Math.sin(a * Math.PI / 180) * r1;
        const x2 = Math.cos((a + (k % 2 ? 10 : -10)) * Math.PI / 180) * r2;
        const y2 = Math.sin((a + (k % 2 ? 10 : -10)) * Math.PI / 180) * r2;
        paths += `<path style="--d:${(k * 0.04).toFixed(2)}s" d="M0 0L${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`;
    }
    return `<svg class="hc-cr" viewBox="-42 -42 84 84" aria-hidden="true">${paths}</svg>`;
}

function efeitosPorRaridade(rarId) {
    switch (rarId) {
        case "incomum": return ringHtml(0, 2.0);
        case "rara": return ringHtml(0, 2.2) + ringHtml(0.18, 1.8);
        case "ultra_rara": return ringHtml(0, 2.4) + ringHtml(0.2, 1.9);
        case "epica": return ringHtml(0, 2.4) + ringHtml(0.22, 2.8);
        case "lendaria": return `<i class="hc-rays"></i>` + ringHtml(0.1, 2.4);
        case "mitica": return beamHtml(0) + beamHtml(90, 0.08) + ringHtml(0, 2.6);
        case "eterna": return `<i class="hc-rays"></i>` + beamHtml(45) + beamHtml(135, 0.1) + ringHtml(0, 2.6);
        case "unica": return `<i class="hc-rays"></i>` + beamHtml(0) + beamHtml(45, 0.06) + beamHtml(90, 0.12) + beamHtml(135, 0.18) + ringHtml(0.1, 2.6);
        case "inalcancavel": return cracksMiniHtml() + ringHtml(0.2, 2.8);
        default: return "";
    }
}

export function fecharToastAtual() {
    clearTimeout(timerFechar);
    clearTimeout(timerLimpar);
    if (!wrapEl) return;
    wrapEl.classList.add("saindo");
    timerLimpar = setTimeout(() => {
        if (wrapEl) {
            wrapEl.className = "hc-toast-wrap";
            wrapEl.innerHTML = "";
        }
    }, 280);
}

/**
 * Exibe um toast rápido no canto superior direito para 1 ou mais conquistas
 * recém-desbloqueadas pela pessoa que acabou de bater ponto.
 */
export function exibirToastConquistasDesbloqueadas(conquistasNovas, nomePessoa) {
    if (!Array.isArray(conquistasNovas) || conquistasNovas.length === 0) return;

    const ordenadas = [...conquistasNovas].sort((a, b) => {
        const oa = ORDEM_RAR[a?.tier?.id] ?? 9;
        const ob = ORDEM_RAR[b?.tier?.id] ?? 9;
        return oa - ob;
    });

    garantirElementos();
    clearTimeout(timerFechar);
    clearTimeout(timerLimpar);

    const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const topo = ordenadas[0];
    const rarTopo = topo?.tier?.id || "comum";
    const cfg = CONFIG_RAR[rarTopo] || CONFIG_RAR.comum;

    if (ordenadas.length === 1) {
        const c = topo;
        const fx = reduzido ? "" : efeitosPorRaridade(rarTopo);
        wrapEl.className = `hc-toast-wrap visivel hc-rar-${rarTopo}`;
        wrapEl.innerHTML = `
            <div class="hc-toast-card hc-ent-${rarTopo}" style="--dur:${cfg.dur}ms" title="Clique para fechar">
                <div class="hc-mw">
                    <div class="hc-md">${obterIconeSvgConquista(c)}</div>
                    ${fx ? `<div class="hc-fx">${fx}</div>` : ""}
                </div>
                <div class="hc-tx">
                    <small class="hc-k">${c.roubadaDeNome ? "♛ Coroa tomada!" : "Conquista desbloqueada"}</small>
                    <strong class="hc-titulo">${escaparHtml(c.nome)}</strong>
                    <span class="hc-rar-txt">${escaparHtml(c.tier?.nome || "")}${c.roubadaDeNome ? ` · tomada de ${escaparHtml(c.roubadaDeNome.split(" ")[0])}` : ""}</span>
                    <span class="hc-who">${escaparHtml(nomePessoa || "")}</span>
                </div>
                <i class="hc-pb"></i>
            </div>
        `;
    } else {
        const durLista = Math.min(5200, cfg.dur + (ordenadas.length - 1) * 350);
        const linhasHtml = ordenadas.slice(0, 6).map((c, idx) => {
            const rid = c?.tier?.id || "comum";
            return `
                <div class="hc-lr hc-rar-${rid}" style="--i:${idx}">
                    <div class="hc-mw hc-mw-sm"><div class="hc-md">${obterIconeSvgConquista(c)}</div></div>
                    <div class="hc-tx">
                        <strong class="hc-lr-nome">${escaparHtml(c.nome)}</strong>
                        <span class="hc-rar-txt">${escaparHtml(c.tier?.nome || "")}${c.roubadaDeNome ? ` · ♛ de ${escaparHtml(c.roubadaDeNome.split(" ")[0])}` : ""}</span>
                    </div>
                </div>
            `;
        }).join("");
        const sobra = ordenadas.length > 6 ? `<span class="hc-who">+${ordenadas.length - 6} outra(s)</span>` : "";

        wrapEl.className = `hc-toast-wrap visivel hc-rar-${rarTopo}`;
        wrapEl.innerHTML = `
            <div class="hc-toast-card hc-toast-lista" style="--dur:${durLista}ms" title="Clique para fechar">
                <small class="hc-k">${ordenadas.length} conquistas desbloqueadas · ${escaparHtml((nomePessoa || "").split(" ")[0])}</small>
                <div class="hc-lst">${linhasHtml}</div>
                ${sobra}
                <i class="hc-pb"></i>
            </div>
        `;
    }

    if (!reduzido && cfg.cols.length > 0) {
        setTimeout(() => {
            const medalha = wrapEl?.querySelector(".hc-mw");
            if (!medalha) return;
            const r = medalha.getBoundingClientRect();
            dispararParticulas(r.left + r.width / 2, r.top + r.height / 2, cfg);
        }, 240);
    }

    const tempoFinal = ordenadas.length === 1 ? cfg.dur : Math.min(5200, cfg.dur + (ordenadas.length - 1) * 350);
    timerFechar = setTimeout(fecharToastAtual, tempoFinal);
}
