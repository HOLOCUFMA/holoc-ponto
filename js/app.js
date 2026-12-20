// ==========================================
// ORQUESTRADOR PRINCIPAL DA APLICAÇÃO - HOLOC UFMA
// ==========================================
import {
    auth,
    db,
    ref,
    update,
    onValue,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
    DB_PATHS
} from "./config/firebase.js";

import { obterIconeSvgConquista } from "./modules/icones_conquistas.js";
import { CATALOGO_CONQUISTAS } from "./modules/conquistas.js";
import {
    escaparHtml,
    formatarDataExtensoBr,
    obterHoraLocalAtual,
    obterDataLocalIso,
    normalizarTexto
} from "./utils/helpers.js";

import {
    atualizarStatusTerminalBadge,
    renderizarSeletorNomes,
    alternarDropdownNomes,
    fecharDropdownNomes,
    registrarEntrada,
    registrarSaida,
    obterFuncionarioSelecionadoId,
    limparSelecaoFuncionario
} from "./modules/ponto.js";

import {
    renderizarQuadrosLaterais,
    renderizarHistoricoPublico,
    alternarGrupoDiaHistorico,
    limparFiltrosHistoricoPublico
} from "./modules/historico.js";

import {
    renderizarPainelRendimentoAdmin,
    abrirModalMeuRendimento,
    fecharModalMeuRendimento,
    atualizarModalRendimentoPublico,
    resetarEstadoFocoAdmin
} from "./modules/rendimento.js";

import {
    abrirModalDeclaracao,
    fecharModalDeclaracao,
    inicializarEventosDeclaracao
} from "./modules/declaracao.js";

import {
    ADMIN_UID,
    inicializarEventosAdmin,
    renderizarPainelAdmin
} from "./modules/admin.js";

// ==========================================
// ESTADO GLOBAL REATIVO DO SISTEMA
// ==========================================
const dadosBrutos = {
    funcionarios: {},
    registros: {}
};

const estado = {
    funcionarios: {},
    registros: {},
    periodos: {},
    categorias: {},
    configuracoes: {},
    terminaisAutorizados: {},
    conquistasPersonalizadas: {},
    usuarioAdmin: null
};

let periodoQuadrosSelecionado = "";

// ==========================================
// NORMALIZAÇÃO RETROATIVA DE DADOS DO FIREBASE
// ==========================================
function normalizarNomeEquipe(valorBruto) {
    const texto = String(valorBruto || "").trim();
    if (!texto) return "Extensão";
    const norm = normalizarTexto(texto);
    if (norm.includes("pesquisa")) return "Pesquisa";
    if (norm.includes("extens")) return "Extensão";
    return texto;
}

function normalizarDataRegistro(dataBruta) {
    const str = String(dataBruta || "").trim();
    if (!str) return "";
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
        return str.slice(0, 10);
    }
    const matchBr = str.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (matchBr) {
        return `${matchBr[3]}-${matchBr[2]}-${matchBr[1]}`;
    }
    return str;
}

function reconstruirEstadoNormalizado() {
    const funcionariosNorm = {};
    const mapaNomeParaId = new Map();

    Object.entries(dadosBrutos.funcionarios || {}).forEach(([id, f]) => {
        if (!f || typeof f !== "object") return;
        const nomeLimpo = String(f.nome || "").trim();
        let equipesBrutas = [];
        if (Array.isArray(f.equipes)) {
            equipesBrutas = f.equipes;
        } else if (f.equipes && typeof f.equipes === "object") {
            equipesBrutas = Object.values(f.equipes);
        }
        const equipesNorm = Array.from(
            new Set(
                (equipesBrutas.length > 0 ? equipesBrutas : [f.categoria || f.equipe || f.area])
                    .map((eq) => normalizarNomeEquipe(eq))
                    .filter(Boolean)
            )
        ).slice(0, 3);
        const categoriaNorm = equipesNorm[0] || "Extensão";
        const vinculoNorm = f.vinculo || f.tipo || "voluntario";

        funcionariosNorm[id] = {
            ...f,
            nome: nomeLimpo,
            categoria: categoriaNorm,
            equipes: equipesNorm.length > 0 ? equipesNorm : [categoriaNorm],
            vinculo: vinculoNorm
        };

        if (nomeLimpo) {
            mapaNomeParaId.set(normalizarTexto(nomeLimpo), id);
        }
    });

    const registrosNorm = {};
    Object.entries(dadosBrutos.registros || {}).forEach(([id, r]) => {
        if (!r || typeof r !== "object") return;
        const nomeReg = String(r.nome || "").trim();
        let funcId = r.funcionarioId || "";

        if (!funcId && nomeReg) {
            funcId = mapaNomeParaId.get(normalizarTexto(nomeReg)) || "";
        }

        const funcObj = funcId ? funcionariosNorm[funcId] : null;
        const categoriaNorm = normalizarNomeEquipe(
            r.categoria || r.equipe || funcObj?.categoria || "Extensão"
        );

        registrosNorm[id] = {
            ...r,
            funcionarioId: funcId,
            nome: nomeReg || funcObj?.nome || "",
            categoria: categoriaNorm,
            data: normalizarDataRegistro(r.data),
            horaEntrada: String(r.horaEntrada ?? r.entrada ?? "").trim(),
            horaSaida: String(r.horaSaida ?? r.saida ?? "").trim()
        };
    });

    estado.funcionarios = funcionariosNorm;
    estado.registros = registrosNorm;
}

// ==========================================
// INICIALIZAÇÃO
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    iniciarRelogioDigital();
    inicializarBotoesOlhoSenha();
    registrarEventosInterface();
    inicializarEventosDeclaracao(() => estado);
    inicializarEventosAdmin(() => estado);
    conectarListenersFirebase();
    monitorarAutenticacaoAdmin();
});

// ==========================================
// 1. RELÓGIO DIGITAL EM TEMPO REAL
// ==========================================
function iniciarRelogioDigital() {
    const atualizar = () => {
        const agora = new Date();
        const horaEl = document.getElementById("relogioHoraAtual");
        const dataEl = document.getElementById("relogioDataAtual");

        if (horaEl) horaEl.textContent = obterHoraLocalAtual(agora);
        if (dataEl) dataEl.textContent = formatarDataExtensoBr(agora);
    };

    atualizar();
    setInterval(atualizar, 1000);
}

// ==========================================
// 2. CONEXÃO EM TEMPO REAL COM O FIREBASE
// ==========================================
function conectarListenersFirebase() {
    const sincronizarNo = (caminho, chaveEstado) => {
        onValue(ref(db, caminho), (snapshot) => {
            const valor = snapshot.exists() ? (snapshot.val() || {}) : {};

            if (chaveEstado === "funcionarios" || chaveEstado === "registros") {
                dadosBrutos[chaveEstado] = valor;
                reconstruirEstadoNormalizado();
                if (chaveEstado === "registros") {
                    verificarSaidasAutomaticas20h(estado.registros);
                }
            } else {
                estado[chaveEstado] = valor;
            }

            atualizarInterfaceCompleta();
        }, (erro) => {
            console.error(`Erro ao sincronizar ${chaveEstado}:`, erro);
        });
    };

    sincronizarNo(DB_PATHS.funcionarios, "funcionarios");
    sincronizarNo(DB_PATHS.registros, "registros");
    sincronizarNo(DB_PATHS.periodos, "periodos");
    sincronizarNo(DB_PATHS.categorias, "categorias");
    sincronizarNo(DB_PATHS.configuracoes, "configuracoes");
    sincronizarNo(DB_PATHS.terminaisAutorizados, "terminaisAutorizados");
    sincronizarNo(DB_PATHS.conquistasPersonalizadas, "conquistasPersonalizadas");
}

function atualizarInterfaceCompleta() {
    atualizarStatusTerminalBadge(estado);
    atualizarBadgePresencaTempoReal();
    preencherSeletorPeriodoQuadros();

    const atualizarBotoesSelecao = (selecionadoId) => {
        const btnDecl = document.getElementById("btnAbrirDeclaracaoPublica");
        const btnRend = document.getElementById("btnAbrirMeuRendimento");
        if (btnDecl) btnDecl.disabled = !selecionadoId;
        if (btnRend) btnRend.disabled = !selecionadoId;
    };

    renderizarSeletorNomes(estado, () => {
        atualizarBotoesSelecao(obterFuncionarioSelecionadoId());
    });

    atualizarBotoesSelecao(obterFuncionarioSelecionadoId());
    renderizarQuadrosLaterais(estado, periodoQuadrosSelecionado);
    renderizarHistoricoPublico(estado);
    atualizarModalRendimentoPublico(estado);

    if (estado.usuarioAdmin) {
        renderizarPainelAdmin(estado, { atualizarExtras: false });
        renderizarPainelRendimentoAdmin(estado);
    }
}

function atualizarBadgePresencaTempoReal() {
    const badgeEl = document.getElementById("badgePresencaAgora");
    const textoEl = document.getElementById("textoPresencaAgora");
    if (!badgeEl && !textoEl) return;

    const hojeIso = obterDataLocalIso();
    const mapaPresentes = new Map();

    Object.values(estado.registros || {}).forEach((r) => {
        if (!r || r.data !== hojeIso || !r.horaEntrada || r.horaSaida || !r.funcionarioId) return;
        const func = estado.funcionarios?.[r.funcionarioId];
        if (!func || func.ativo === false) return;
        if (mapaPresentes.has(r.funcionarioId)) return;

        mapaPresentes.set(r.funcionarioId, {
            nome: (func.nome || r.nome || "Integrante").trim(),
            horaEntrada: r.horaEntrada
        });
    });

    const listaPresentes = Array.from(mapaPresentes.values());
    const total = listaPresentes.length;

    if (textoEl) {
        textoEl.textContent = `${total} no HOLOC agora`;
    }

    if (badgeEl) {
        badgeEl.classList.toggle("ativo", total > 0);
        if (total === 0) {
            badgeEl.title = "Nenhum integrante com turno em aberto agora no HOLOC";
        } else {
            const detalhes = listaPresentes
                .map((p) => `${p.nome} (${p.horaEntrada.slice(0, 5)})`)
                .join(" • ");
            badgeEl.title = `No HOLOC agora: ${detalhes}`;
        }
    }
}

function preencherSeletorPeriodoQuadros() {
    const select = document.getElementById("filtroPeriodoQuadros");
    if (!select) return;

    const valorAnterior = select.value || periodoQuadrosSelecionado;
    const periodos = Object.entries(estado.periodos || {})
        .map(([id, p]) => ({ id, ...p }))
        .sort((a, b) => (b.dataInicio || "").localeCompare(a.dataInicio || ""));

    const ativoId = estado.configuracoes?.periodoAtivoId || "";

    select.innerHTML =
        `<option value="">Período ativo automático</option>` +
        `<option value="__TODOS__">Todos os períodos acumulados</option>` +
        periodos.map((p) => {
            const marcaAtivo = p.id === ativoId ? " (Ativo)" : "";
            return `<option value="${p.id}">${escaparHtml(p.nome + marcaAtivo)}</option>`;
        }).join("");

    if (valorAnterior) {
        select.value = valorAnterior;
    }
}

// ==========================================
// ALTERNÂNCIA DE VISIBILIDADE DE SENHA
// ==========================================
function inicializarBotoesOlhoSenha() {
    document.querySelectorAll("[data-toggle-senha]").forEach((btn) => {
        if (btn.dataset.toggleVinculado === "1") return;
        const alvoId = btn.getAttribute("data-toggle-senha");
        const input = alvoId
            ? document.getElementById(alvoId)
            : btn.parentElement?.querySelector("input");

        if (!input) return;
        btn.dataset.toggleVinculado = "1";

        btn.addEventListener("click", () => {
            const mostrando = input.type === "text";
            const proximoMostrar = !mostrando;
            input.type = proximoMostrar ? "text" : "password";
            btn.setAttribute("aria-pressed", String(proximoMostrar));
            btn.title = proximoMostrar ? "Ocultar senha" : "Mostrar senha";

            const olhoAberto = btn.querySelector(".icone-olho-aberto");
            const olhoFechado = btn.querySelector(".icone-olho-fechado");
            if (olhoAberto) olhoAberto.style.display = proximoMostrar ? "none" : "";
            if (olhoFechado) olhoFechado.style.display = proximoMostrar ? "" : "none";
        });
    });
}

// ==========================================
// 3. AUTENTICAÇÃO DO ADMINISTRADOR
// ==========================================
function monitorarAutenticacaoAdmin() {
    onAuthStateChanged(auth, async (user) => {
        const btnAdmin = document.getElementById("btnAbrirAdmin");

        if (user && user.uid === ADMIN_UID) {
            estado.usuarioAdmin = user;
            if (btnAdmin) btnAdmin.classList.add("admin-logado");
            renderizarPainelAdmin(estado, { atualizarExtras: true });
            renderizarPainelRendimentoAdmin(estado);
            return;
        }

        if (user && user.uid !== ADMIN_UID) {
            await signOut(auth);
        }

        estado.usuarioAdmin = null;
        if (btnAdmin) btnAdmin.classList.remove("admin-logado");
        fecharModalPorId("modalPainelAdmin");
    });
}

// ==========================================
// 4. EVENTOS DA INTERFACE PÚBLICA E MODAIS
// ==========================================
function registrarEventosInterface() {
    // Seletor expansível de nomes
    document.getElementById("seletorNomeTrigger")?.addEventListener("click", (e) => {
        e.stopPropagation();
        alternarDropdownNomes();
    });

    document.getElementById("buscaDropdownNome")?.addEventListener("input", () => {
        renderizarSeletorNomes(estado);
    });

    document.addEventListener("click", (e) => {
        const trigger = document.getElementById("seletorNomeTrigger");
        const painel = document.getElementById("painelDropdownNome");
        if (trigger && painel && !trigger.contains(e.target) && !painel.contains(e.target)) {
            fecharDropdownNomes();
        }
    });

    // Botões de Entrada e Saída
    document.getElementById("btnRegistrarEntrada")?.addEventListener("click", () => {
        registrarEntrada(estado);
    });

    document.getElementById("btnRegistrarSaida")?.addEventListener("click", () => {
        registrarSaida(estado);
    });

    // Modal Público: Meu Rendimento
    document.getElementById("btnAbrirMeuRendimento")?.addEventListener("click", () => {
        const funcId = obterFuncionarioSelecionadoId();
        if (funcId) abrirModalMeuRendimento(funcId, estado);
    });

    document.getElementById("btnFecharModalRendimento")?.addEventListener("click", () => {
        fecharModalMeuRendimento();
    });

    // Modal Público: Declaração Oficial (PDF)
    document.getElementById("btnAbrirDeclaracaoPublica")?.addEventListener("click", () => {
        const funcId = obterFuncionarioSelecionadoId();
        abrirModalDeclaracao(funcId, estado);
    });

    window.addEventListener("holoc:abrir-declaracao", (e) => {
        const funcId = e.detail?.funcId || obterFuncionarioSelecionadoId();
        fecharModalMeuRendimento();
        abrirModalDeclaracao(funcId, estado);
    });

    document.getElementById("btnFecharModalDeclaracao")?.addEventListener("click", () => {
        fecharModalDeclaracao();
    });

    // Seletor de Período dos Quadros Laterais
    document.getElementById("filtroPeriodoQuadros")?.addEventListener("change", (e) => {
        const val = e.target.value;
        periodoQuadrosSelecionado = val === "__TODOS__" ? "" : val;
        if (val === "__TODOS__") {
            renderizarQuadrosLaterais({ ...estado, configuracoes: { ...estado.configuracoes, periodoAtivoId: "" } }, "");
        } else {
            renderizarQuadrosLaterais(estado, periodoQuadrosSelecionado);
        }
    });

    // Filtros e agrupamento do Histórico Público
    ["filtroHistNome", "filtroHistCategoria", "filtroHistPeriodo", "filtroHistData"].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const evento = id === "filtroHistNome" ? "input" : "change";
        el.addEventListener(evento, () => renderizarHistoricoPublico(estado));
    });

    document.getElementById("btnLimparFiltrosHistorico")?.addEventListener("click", () => {
        limparFiltrosHistoricoPublico(estado);
    });

    document.getElementById("tbodyHistoricoPublico")?.addEventListener("click", (e) => {
        const linhaDia = e.target.closest("tr[data-dia-toggle]");
        if (linhaDia) {
            alternarGrupoDiaHistorico(linhaDia.getAttribute("data-dia-toggle"));
        }
    });

    // Acesso e Login Administrativo
    document.getElementById("btnAbrirAdmin")?.addEventListener("click", () => {
        if (estado.usuarioAdmin) {
            resetarEstadoFocoAdmin();
            renderizarPainelAdmin(estado, { atualizarExtras: false });
            renderizarPainelRendimentoAdmin(estado);
            abrirModalPorId("modalPainelAdmin");
        } else {
            abrirModalPorId("modalLoginAdmin");
            setTimeout(() => document.getElementById("adminEmailLogin")?.focus(), 50);
        }
    });

    document.getElementById("btnFecharLoginAdmin")?.addEventListener("click", () => {
        fecharModalPorId("modalLoginAdmin");
    });

    document.getElementById("formLoginAdmin")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("adminEmailLogin")?.value.trim() || "";
        const senha = document.getElementById("adminSenhaLogin")?.value || "";
        const erroEl = document.getElementById("erroLoginAdmin");

        if (erroEl) erroEl.style.display = "none";

        try {
            const cred = await signInWithEmailAndPassword(auth, email, senha);
            if (cred.user.uid !== ADMIN_UID) {
                await signOut(auth);
                throw new Error("Conta sem permissão administrativa.");
            }
            e.target.reset();
            fecharModalPorId("modalLoginAdmin");
            abrirModalPorId("modalPainelAdmin");
        } catch (err) {
            if (erroEl) {
                erroEl.textContent = "E-mail ou senha inválidos, ou usuário sem acesso administrativo.";
                erroEl.style.display = "block";
            }
        }
    });

    document.getElementById("btnFecharPainelAdmin")?.addEventListener("click", () => {
        fecharModalPorId("modalPainelAdmin");
    });

    document.getElementById("btnSairAdmin")?.addEventListener("click", async () => {
        await signOut(auth);
        fecharModalPorId("modalPainelAdmin");
    });

    // Fechar modais ao clicar fora ou pressionar ESC
    document.querySelectorAll(".modal-overlay").forEach((overlay) => {
        overlay.addEventListener("click", (e) => {
            if (e.target === overlay) {
                if (overlay.id === "modalMeuRendimento") {
                    fecharModalMeuRendimento();
                } else {
                    overlay.classList.remove("aberto");
                }
            }
        });
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            fecharDropdownNomes();
            fecharModalMeuRendimento();
            document.querySelectorAll(".modal-overlay.aberto").forEach((m) => m.classList.remove("aberto"));
        }
    });
}

function abrirModalPorId(id) {
    document.getElementById(id)?.classList.add("aberto");
}

function fecharModalPorId(id) {
    document.getElementById(id)?.classList.remove("aberto");
}

// ==========================================
// SAÍDA AUTOMÁTICA APÓS 20H EM ABERTO
// ==========================================
const idsSaidaAutoEmProcessamento = new Set();

function verificarSaidasAutomaticas20h(registros) {
    const agoraMs = Date.now();
    const LIMITE_MS = 20 * 60 * 60 * 1000;

    Object.entries(registros || {}).forEach(([regId, r]) => {
        if (!r || !r.data || !r.horaEntrada || r.horaSaida) return;
        if (idsSaidaAutoEmProcessamento.has(regId)) return;

        const horaNorm = r.horaEntrada.length === 5 ? `${r.horaEntrada}:00` : r.horaEntrada.slice(0, 8);
        const dtEntrada = new Date(`${r.data}T${horaNorm}`);
        if (Number.isNaN(dtEntrada.getTime())) return;

        if ((agoraMs - dtEntrada.getTime()) < LIMITE_MS) return;

        const [hhStr = "0"] = horaNorm.split(":");
        const horaEntradaNum = Number(hhStr);
        const alvoSaida = horaEntradaNum < 12 ? "11:30:00" : "15:30:00";
        const horaSaidaFinal = horaNorm < alvoSaida ? alvoSaida : horaNorm;

        idsSaidaAutoEmProcessamento.add(regId);
        update(ref(db, `${DB_PATHS.registros}/${regId}`), {
            horaSaida: horaSaidaFinal,
            ajusteAutomatico: true,
            metodoSaida: "auto_20h"
        }).catch((err) => {
            console.warn("Falha ao aplicar saída automática 20h:", regId, err);
            idsSaidaAutoEmProcessamento.delete(regId);
        });
    });
}

// ==========================================
// TOOLTIP FLUTUANTE DOS SELOS & MODAL DE TODAS AS CONQUISTAS (+N)
// ==========================================
(function inicializarTooltipEModalSelos() {
    let tipEl = null;
    let modalEl = null;

    function esc(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function garantirTooltip() {
        if (tipEl) return tipEl;
        tipEl = document.createElement("div");
        tipEl.id = "holocSeloTooltip";
        tipEl.className = "holoc-selo-tooltip";
        tipEl.setAttribute("role", "tooltip");
        document.body.appendChild(tipEl);
        return tipEl;
    }

    function posicionar(x, y) {
        if (!tipEl) return;
        const pad = 12;
        const rect = tipEl.getBoundingClientRect();
        let left = x + 14;
        let top = y - rect.height - 12;
        if (left + rect.width > window.innerWidth - pad) left = window.innerWidth - rect.width - pad;
        if (left < pad) left = pad;
        if (top < pad) top = y + 18;
        if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - rect.height - pad);
        tipEl.style.left = `${left}px`;
        tipEl.style.top = `${top}px`;
    }

    function mostrarTooltip(alvo, clientX, clientY) {
        const el = garantirTooltip();
        const item = {
            nome: alvo.getAttribute("data-selo-nome") || "",
            rar: alvo.getAttribute("data-selo-rar") || "",
            rarId: alvo.getAttribute("data-selo-rar-id") || "comum",
            desc: alvo.getAttribute("data-selo-desc") || "",
            qtd: alvo.getAttribute("data-selo-qtd") || "",
            extra: alvo.getAttribute("data-selo-extra") || "",
            disp: alvo.getAttribute("data-selo-disp") === "1",
            tomada: alvo.getAttribute("data-selo-tomada") || "",
            tipo: alvo.getAttribute("data-selo-tipo") || ""
        };
        const dispBadge = item.disp ? `<span class="tip-disp-pill">♛ Em disputa</span>` : "";
        const tipoBadge = item.tipo ? `<span class="tip-tipo-pill">${esc(item.tipo)}</span>` : "";
        const extraParts = [item.extra, item.tomada, item.disp ? "Pode mudar de dono" : ""].filter(Boolean);
        const extraHtml = extraParts.length ? `<div class="holoc-tip-extra">${esc(extraParts.join(" · "))}</div>` : "";
        const qtdHtml = item.qtd ? `<div class="holoc-tip-qtd">${esc(item.qtd)}</div>` : "";
        el.className = "holoc-selo-tooltip visivel";
        el.innerHTML = `
            <div class="holoc-tip-card tip-rar-${esc(item.rarId)}">
                <div class="holoc-tip-topo">
                    <strong class="holoc-tip-nome">${esc(item.nome)}</strong>
                    <span class="holoc-tip-rar">${esc(item.rar)}</span>
                </div>
                ${(dispBadge || tipoBadge) ? `<div class="holoc-tip-subbadges">${dispBadge}${tipoBadge}</div>` : ""}
                <div class="holoc-tip-desc">${esc(item.desc)}</div>
                ${(extraHtml || qtdHtml) ? `<div class="holoc-tip-rodape">${extraHtml}${qtdHtml}</div>` : ""}
            </div>
        `;
        const r = alvo.getBoundingClientRect();
        posicionar(clientX ?? r.left + r.width / 2, clientY ?? r.top);
    }

    function esconderTooltip() {
        if (tipEl) tipEl.classList.remove("visivel");
    }

    function fecharModal() {
        if (modalEl) {
            modalEl.remove();
            modalEl = null;
        }
    }

    const TIER_ORDEM_MODAL = [
        { id: "inalcancavel", nome: "Inalcançáveis" },
        { id: "unica",        nome: "Únicas · 1º a bater" },
        { id: "eterna",       nome: "Eternas · Vitalícias" },
        { id: "mitica",       nome: "Míticas" },
        { id: "lendaria",     nome: "Lendárias" },
        { id: "epica",        nome: "Épicas" },
        { id: "ultra_rara",   nome: "Ultra-raras" },
        { id: "rara",         nome: "Raras" },
        { id: "incomum",      nome: "Incomuns" },
        { id: "comum",        nome: "Comuns" }
    ];

    function abrirModalTodas(data) {
        fecharModal();
        esconderTooltip();
        modalEl = document.createElement("div");
        modalEl.className = "modal-conq-overlay";
        modalEl.setAttribute("role", "dialog");
        modalEl.setAttribute("aria-modal", "true");

        const itens = Array.isArray(data.itens) ? data.itens : [];
        const coroasPerdidas = Array.isArray(data.coroasPerdidas) ? data.coroasPerdidas : [];
        const progresso = data.progresso || { comBarra: [], coroasEmDisputa: [], secretasQtd: 0 };
        const qtdCoroas = itens.filter((i) => i.disp).length;

        const raridadesPresentes = TIER_ORDEM_MODAL.filter((t) => itens.some((i) => (i.rarId || "comum") === t.id));
        let rarFiltro = "todas";
        let tipoFiltro = "todos";
        const gruposFechados = new Set();

        const renderConteudo = () => {
            const filtrados = itens.filter((i) => {
                if (rarFiltro !== "todas" && (i.rarId || "comum") !== rarFiltro) return false;
                if (tipoFiltro === "coroa" && !i.disp) return false;
                if (tipoFiltro === "mensal" && i.tipo !== "mensal" && !(i.disp && (i.tipoRotulo || "").toLowerCase().includes("mensal"))) return false;
                if (tipoFiltro === "periodo" && i.tipo !== "periodo" && !(i.disp && (i.tipoRotulo || "").toLowerCase().includes("período"))) return false;
                if (tipoFiltro === "eterna" && (i.rarId || "") !== "eterna") return false;
                if (tipoFiltro === "evento" && i.tipo !== "evento") return false;
                if (tipoFiltro === "manual" && i.tipo !== "manual") return false;
                return true;
            });

            const gruposHtml = TIER_ORDEM_MODAL.map((t) => {
                const arr = filtrados.filter((i) => (i.rarId || "comum") === t.id);
                if (arr.length === 0) return "";
                const fechado = gruposFechados.has(t.id);
                const cardsHtml = arr.map((item) => {
                    const dispBadge = item.disp ? `<span class="cm-disp-pill">♛ Em disputa</span>` : "";
                    const tipoBadgeCard = item.tipoRotulo ? `<span class="tip-tipo-pill">${esc(item.tipoRotulo)}</span>` : "";
                    const trocaTxt = item.disp
                        ? (item.tomadaDe
                            ? `Tomada de ${item.tomadaDe.split(" ")[0]}${item.dataTrocaBr ? ` em ${item.dataTrocaBr}` : ""}`
                            : "Primeiro dono do ciclo")
                        : "";
                    const trocaHtml = trocaTxt ? `<div class="cm-troca-linha">♛ ${esc(trocaTxt)} · pode mudar de dono</div>` : "";
                    const extraHtml = item.extra ? `<div class="holoc-tip-extra">${esc(item.extra)}</div>` : "";
                    const qtdHtml = item.qtd ? `<div class="holoc-tip-qtd">${esc(item.qtd)}</div>` : "";
                    return `
                        <div class="conq-modal-item cm-card tip-rar-${esc(item.rarId || "comum")}">
                            <div class="cm-medalha-wrap">
                                <span class="selo selo-icone-only cm-medalha-grande selo-tier-${esc(item.rarId || "comum")}"><i>${obterIconeSvgConquista(item)}</i></span>
                            </div>
                            <div class="cm-card-corpo">
                                <div class="conq-modal-topo">
                                    <strong class="cm-card-nome">${esc(item.nome)}</strong>
                                    <div class="holoc-tip-badges">${dispBadge}${tipoBadgeCard}<span class="holoc-tip-rar">${esc(item.rar)}</span></div>
                                </div>
                                <div class="holoc-tip-desc">${esc(item.desc)}</div>
                                ${trocaHtml}
                                ${(extraHtml || qtdHtml) ? `<div class="holoc-tip-rodape">${extraHtml}${qtdHtml}</div>` : ""}
                            </div>
                        </div>
                    `;
                }).join("");

                return `
                    <section class="cm-grupo tip-rar-${t.id}${fechado ? " fechado" : ""}" data-grupo-rar="${t.id}">
                        <button type="button" class="cm-grupo-header" data-toggle-grupo="${t.id}">
                            <span class="cm-grupo-dot"></span>
                            <span class="cm-grupo-titulo">${esc(t.nome)}</span>
                            <span class="cm-grupo-qtd">${arr.length}</span>
                            <span class="cm-grupo-chev">${fechado ? "▸" : "▾"}</span>
                        </button>
                        <div class="cm-grupo-itens">${cardsHtml}</div>
                    </section>
                `;
            }).join("");

            const vazioHtml = !gruposHtml
                ? `<div class="cm-vazio">Nenhuma conquista para este filtro.</div>`
                : "";

            // Seção: Coroas perdidas
            let perdidasHtml = "";
            if (coroasPerdidas.length > 0) {
                const abertoPerd = !gruposFechados.has("__perdidas");
                const rowsPerd = coroasPerdidas.map((cp) => {
                    const primeiroTomador = (cp.tomadaPorNome || cp.donoAtualNome || "outro integrante").split(" ")[0];
                    const primeiroAtual = (cp.donoAtualNome || "").split(" ")[0];
                    const mudouDepois = cp.donoAtualId && cp.tomadaPorId && cp.donoAtualId !== cp.tomadaPorId;
                    const infoPerda = `Tomada por ${primeiroTomador}${cp.dataTrocaBr ? ` em ${cp.dataTrocaBr}` : ""}${mudouDepois ? ` · hoje com ${primeiroAtual}` : ""}`;
                    return `
                        <div class="cm-perdida-item">
                            <span class="selo selo-icone-only cm-medalha-perdida selo-tier-${esc(cp.rarId || "mitica")}"><i>${obterIconeSvgConquista(cp)}</i></span>
                            <div class="cm-card-corpo">
                                <div class="conq-modal-topo">
                                    <strong class="cm-card-nome">${esc(cp.nome)}</strong>
                                    <span class="cm-perdida-pill">Perdida</span>
                                </div>
                                <div class="cm-perdida-txt">${esc(infoPerda)}</div>
                            </div>
                        </div>
                    `;
                }).join("");
                perdidasHtml = `
                    <section class="cm-grupo cm-grupo-perdidas${abertoPerd ? "" : " fechado"}">
                        <button type="button" class="cm-grupo-header" data-toggle-grupo="__perdidas">
                            <span class="cm-grupo-dot cm-dot-perdida"></span>
                            <span class="cm-grupo-titulo">Coroas perdidas</span>
                            <span class="cm-grupo-qtd">${coroasPerdidas.length}</span>
                            <span class="cm-grupo-chev">${abertoPerd ? "▾" : "▸"}</span>
                        </button>
                        <div class="cm-grupo-itens">${rowsPerd}</div>
                    </section>
                `;
            }

            // Seção: Ainda por conquistar (anti-spoiler)
            const comBarra = Array.isArray(progresso.comBarra) ? progresso.comBarra : [];
            const coroasEmDisp = Array.isArray(progresso.coroasEmDisputa) ? progresso.coroasEmDisputa : [];
            const secretasQtd = Number(progresso.secretasQtd || 0);
            const totalPend = comBarra.length + coroasEmDisp.length + secretasQtd;
            let pendentesHtml = "";
            if (totalPend > 0) {
                const abertoPend = !gruposFechados.has("__pendentes");
                const barrasRows = comBarra.map((b) => `
                    <div class="cm-prog-item tip-rar-${esc(b.rarId || "comum")}">
                        <div class="cm-prog-topo">
                            <span class="selo selo-icone-only cm-medalha-sm selo-tier-${esc(b.rarId || "comum")}"><i>${obterIconeSvgConquista(b)}</i></span>
                            <div class="cm-prog-info">
                                <div class="cm-prog-linha">
                                    <strong>${esc(b.nome)}</strong>
                                    <span class="cm-prog-escopo">${esc(b.escopo)}</span>
                                </div>
                                <div class="cm-barra-trilha"><div class="cm-barra-fill" style="width:${b.pct}%"></div></div>
                                <div class="cm-prog-txt">${esc(b.txt)}</div>
                            </div>
                        </div>
                    </div>
                `).join("");

                const coroasDispRows = coroasEmDisp.map((cd) => {
                    const donoTxt = cd.donoAtualNome ? `Com ${cd.donoAtualNome.split(" ")[0]}` : "Sem dono ainda";
                    return `
                        <div class="cm-disp-pendente tip-rar-${esc(cd.rarId || "mitica")}">
                            <span class="selo selo-icone-only cm-medalha-sm cm-medalha-apagada selo-tier-${esc(cd.rarId || "mitica")}"><i>${obterIconeSvgConquista(cd)}</i></span>
                            <div class="cm-card-corpo">
                                <div class="conq-modal-topo">
                                    <strong class="cm-card-nome">${esc(cd.nome)}</strong>
                                    <span class="cm-disp-pill">♛ Em disputa</span>
                                </div>
                                <div class="cm-prog-txt">${esc(donoTxt)}</div>
                            </div>
                        </div>
                    `;
                }).join("");

                const secretaRow = secretasQtd > 0 ? `
                    <div class="cm-secreta-box">
                        <span class="cm-secreta-ico">?</span>
                        <div>
                            <strong>+${secretasQtd} conquista(s) secreta(s) (???)</strong>
                            <div class="cm-prog-txt">Continue registrando no HOLOC para descobrir.</div>
                        </div>
                    </div>
                ` : "";

                pendentesHtml = `
                    <section class="cm-grupo cm-grupo-pendentes${abertoPend ? "" : " fechado"}">
                        <button type="button" class="cm-grupo-header" data-toggle-grupo="__pendentes">
                            <span class="cm-grupo-dot cm-dot-pend"></span>
                            <span class="cm-grupo-titulo">Ainda por conquistar</span>
                            <span class="cm-grupo-qtd">${totalPend}</span>
                            <span class="cm-grupo-chev">${abertoPend ? "▾" : "▸"}</span>
                        </button>
                        <div class="cm-grupo-itens">
                            ${barrasRows}
                            ${coroasDispRows}
                            ${secretaRow}
                        </div>
                    </section>
                `;
            }

            const body = modalEl.querySelector(".modal-conq-lista");
            if (body) body.innerHTML = gruposHtml + vazioHtml + perdidasHtml + pendentesHtml;
            modalEl.querySelectorAll("[data-rar-chip]").forEach((ch) => {
                ch.classList.toggle("ativo", ch.getAttribute("data-rar-chip") === rarFiltro);
            });
        };

        const chipsHtml = [
            `<button type="button" class="cm-chip ativo" data-rar-chip="todas">Todas (${itens.length})</button>`,
            ...raridadesPresentes.map((t) => {
                const cnt = itens.filter((i) => (i.rarId || "comum") === t.id).length;
                return `<button type="button" class="cm-chip tip-rar-${t.id}" data-rar-chip="${t.id}">${esc(t.nome.split(" · ")[0])} (${cnt})</button>`;
            })
        ].join("");

        const subPartes = [
            `${data.total || itens.length} conquista(s)`,
            qtdCoroas > 0 ? `${qtdCoroas} em disputa` : "",
            coroasPerdidas.length > 0 ? `${coroasPerdidas.length} perdida(s)` : "",
            data.periodoNome ? data.periodoNome : ""
        ].filter(Boolean);

        modalEl.innerHTML = `
            <div class="modal-conq-caixa modal-conq-caixa-pro">
                <div class="modal-conq-header">
                    <div>
                        <h3>${esc(data.membro || "Integrante")}</h3>
                        <div class="modal-conq-sub">${esc(subPartes.join(" · "))}</div>
                    </div>
                    <button type="button" class="modal-conq-fechar" aria-label="Fechar">✕</button>
                </div>
                <div class="cm-filtros">
                    <div class="cm-chips">${chipsHtml}</div>
                    <select class="cm-tipo-select" aria-label="Filtrar por tipo">
                        <option value="todos">Todos os tipos</option>
                        <option value="coroa">♛ Coroas (em disputa)</option>
                        <option value="eterna">Eternas (vitalícias)</option>
                        <option value="mensal">Mensais</option>
                        <option value="periodo">Período</option>
                        <option value="evento">Evento único</option>
                        <option value="manual">Manual</option>
                    </select>
                </div>
                <div class="modal-conq-lista"></div>
            </div>
        `;

        modalEl.addEventListener("click", (ev) => {
            if (ev.target === modalEl || ev.target.closest(".modal-conq-fechar")) {
                fecharModal();
                return;
            }
            const chip = ev.target.closest("[data-rar-chip]");
            if (chip) {
                rarFiltro = chip.getAttribute("data-rar-chip") || "todas";
                renderConteudo();
                return;
            }
            const toggle = ev.target.closest("[data-toggle-grupo]");
            if (toggle) {
                const gid = toggle.getAttribute("data-toggle-grupo");
                if (gruposFechados.has(gid)) gruposFechados.delete(gid);
                else gruposFechados.add(gid);
                renderConteudo();
            }
        });
        modalEl.querySelector(".cm-tipo-select")?.addEventListener("change", (ev) => {
            tipoFiltro = ev.target.value || "todos";
            renderConteudo();
        });

        renderConteudo();
        document.body.appendChild(modalEl);
    }

    document.addEventListener("mouseover", (e) => {
        const alvo = e.target.closest?.("[data-selo-nome]");
        if (alvo) mostrarTooltip(alvo, e.clientX, e.clientY);
    });
    document.addEventListener("mousemove", (e) => {
        if (tipEl?.classList.contains("visivel")) posicionar(e.clientX, e.clientY);
    });
    document.addEventListener("mouseout", (e) => {
        const alvo = e.target.closest?.("[data-selo-nome]");
        if (alvo && !alvo.contains(e.relatedTarget)) esconderTooltip();
    });
    document.addEventListener("focusin", (e) => {
        const alvo = e.target.closest?.("[data-selo-nome]");
        if (alvo) mostrarTooltip(alvo);
    });
    document.addEventListener("focusout", (e) => {
        if (e.target.closest?.("[data-selo-nome]")) esconderTooltip();
    });
    document.addEventListener("click", (e) => {
        const btn = e.target.closest?.("[data-selo-modal]");
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        try {
            const payload = JSON.parse(btn.getAttribute("data-selo-modal"));
            abrirModalTodas(payload);
        } catch (_) {}
    });
    const modalHist = document.getElementById("modalHistoricoFrequencia");
    const abrirHist = () => {
        if (modalHist) modalHist.classList.add("aberto");
    };
    const fecharHist = () => {
        if (modalHist) modalHist.classList.remove("aberto");
    };
    document.getElementById("btnLimparNomeSelecionado")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        limparSelecaoFuncionario(estado);
    });
    document.getElementById("btnAbrirModalHistorico")?.addEventListener("click", abrirHist);
    document.getElementById("btnFecharModalHistorico")?.addEventListener("click", fecharHist);
    modalHist?.addEventListener("click", (ev) => {
        if (ev.target === modalHist) fecharHist();
    });


    // Modal Catálogo de Conquistas (recolhível por raridade)
    const TIERS_CATALOGO = [
        { id: "inalcancavel", nome: "Inalcançável", sub: "encerrada para sempre" },
        { id: "unica", nome: "Única", sub: "só o primeiro leva" },
        { id: "eterna", nome: "Eterna", sub: "metas de vida" },
        { id: "mitica", nome: "Mítica", sub: "coroas disputáveis" },
        { id: "lendaria", nome: "Lendária", sub: "" },
        { id: "epica", nome: "Épica", sub: "" },
        { id: "ultra_rara", nome: "Ultra-rara", sub: "" },
        { id: "rara", nome: "Rara", sub: "" },
        { id: "incomum", nome: "Incomum", sub: "" },
        { id: "comum", nome: "Comum", sub: "" }
    ];
    const modalCat = document.getElementById("modalCatalogoConquistas");
    const btnAbrirCat = document.getElementById("btnAbrirModalCatalogoConquistas");
    const btnFecharCat = document.getElementById("btnFecharModalCatalogo");
    const inputCatBusca = document.getElementById("filtroCatBusca");
    const selCatEscopo = document.getElementById("filtroCatEscopo");
    const chipsCatEl = document.getElementById("catChipsRaridade");
    const listaCatEl = document.getElementById("listaCatalogoConquistas");
    const subtituloCatEl = document.getElementById("subtituloModalCatalogo");
    const resumoCatEl = document.getElementById("resumoCatalogoConquistas");
    let catRarFiltro = "todas";

    const obterItensCatalogo = () => {
        const autoItens = CATALOGO_CONQUISTAS.map((c) => {
            const rarId = c.raridadeFixa || "comum";
            const isCoroa = Boolean(c.disputavel || (c.tipoRotulo || "").toLowerCase().includes("coroa"));
            const tipoChave = isCoroa
                ? "coroa"
                : (rarId === "eterna" ? "eterna" : (c.tipo || "periodo"));
            return {
                id: c.id,
                nome: c.nome,
                icone: c.icone || "★",
                rarId,
                escopoRotulo: c.tipoRotulo || (c.tipo === "mensal" ? "Mensal" : "Período"),
                tipoChave,
                desc: c.tooltip || ""
            };
        });
        const customItens = Object.entries(estado.conquistasPersonalizadas || {})
            .filter(([, c]) => c && c.nome && c.ativa !== false)
            .map(([id, c]) => {
                const rarId = c.raridadeFixa || (c.fixaInalcancavel ? "inalcancavel" : "incomum");
                return {
                    id: `custom_${id}`,
                    nome: c.nome,
                    icone: c.icone || "★",
                    rarId,
                    escopoRotulo: c.fixaInalcancavel ? "Evento único" : "Manual",
                    tipoChave: c.fixaInalcancavel ? "evento" : "manual",
                    desc: c.tooltip || c.descricao || "Conquista especial do HOLOC."
                };
            });
        return [...autoItens, ...customItens];
    };

    const renderCatalogo = () => {
        if (!listaCatEl || !chipsCatEl) return;
        const todos = obterItensCatalogo();
        if (resumoCatEl) {
            resumoCatEl.textContent = `${todos.length} medalhas · 10 raridades`;
        }
        if (subtituloCatEl) {
            subtituloCatEl.textContent = `${todos.length} conquistas por raridade (clique no cabeçalho de um grupo para expandir ou recolher)`;
        }
        const busca = normalizarTexto(inputCatBusca?.value || "");
        const escopo = selCatEscopo?.value || "todos";

        chipsCatEl.innerHTML = [
            `<button type="button" class="cm-chip${catRarFiltro === "todas" ? " ativo" : ""}" data-cat-rar="todas">Todas (${todos.length})</button>`,
            ...TIERS_CATALOGO.map((t) => {
                const qtd = todos.filter((i) => i.rarId === t.id).length;
                if (!qtd) return "";
                return `<button type="button" class="cm-chip tip-rar-${t.id}${catRarFiltro === t.id ? " ativo" : ""}" data-cat-rar="${t.id}">${esc(t.nome)} (${qtd})</button>`;
            })
        ].join("");

        chipsCatEl.querySelectorAll("[data-cat-rar]").forEach((btn) => {
            btn.addEventListener("click", () => {
                catRarFiltro = btn.getAttribute("data-cat-rar") || "todas";
                renderCatalogo();
            });
        });

        const filtrados = todos.filter((i) => {
            if (catRarFiltro !== "todas" && i.rarId !== catRarFiltro) return false;
            if (escopo !== "todos") {
                if (escopo === "mensal" && !i.escopoRotulo.toLowerCase().includes("mensal")) return false;
                else if (escopo === "periodo" && !i.escopoRotulo.toLowerCase().includes("período") && i.tipoChave !== "periodo") return false;
                else if (escopo !== "mensal" && escopo !== "periodo" && i.tipoChave !== escopo) return false;
            }
            if (busca && !normalizarTexto(`${i.nome} ${i.desc} ${i.escopoRotulo}`).includes(busca)) return false;
            return true;
        });

        if (filtrados.length === 0) {
            listaCatEl.innerHTML = `<div class="cat-vazio">Nenhuma conquista encontrada para esse filtro.</div>`;
            return;
        }

        const autoExpandir = Boolean(busca || catRarFiltro !== "todas" || escopo !== "todos");
        listaCatEl.innerHTML = TIERS_CATALOGO.map((t) => {
            const grupo = filtrados.filter((i) => i.rarId === t.id);
            if (!grupo.length) return "";
            const aberto = autoExpandir || t.id === "inalcancavel";
            const linhas = grupo.map((item) => `
                <div class="cat-row tip-rar-${esc(item.rarId)}">
                    <div class="cat-col-nome">
                        <span class="selo selo-icone-only cat-med selo-tier-${esc(item.rarId)}"><i>${obterIconeSvgConquista(item)}</i></span>
                        <strong>${esc(item.nome)}</strong>
                    </div>
                    <div class="cat-col-escopo">
                        <span class="tip-tipo-pill cat-escopo-pill">${esc(item.escopoRotulo)}</span>
                    </div>
                    <div class="cat-col-desc">${item.desc ? `“${esc(item.desc)}”` : ""}</div>
                </div>
            `).join("");
            return `
                <details class="cat-grupo tip-rar-${t.id}"${aberto ? " open" : ""}>
                    <summary>
                        <span class="cat-g-nome">${esc(t.nome)}</span>
                        <small>(${grupo.length} ${grupo.length === 1 ? "conquista" : "conquistas"})</small>
                        ${t.sub ? `<span class="cat-g-tag">${esc(t.sub)}</span>` : ""}
                    </summary>
                    ${linhas}
                </details>
            `;
        }).join("");
    };

    const abrirCat = () => {
        if (!modalCat) return;
        renderCatalogo();
        modalCat.classList.add("aberto");
    };
    const fecharCat = () => {
        if (modalCat) modalCat.classList.remove("aberto");
    };
    btnAbrirCat?.addEventListener("click", abrirCat);
    btnFecharCat?.addEventListener("click", fecharCat);
    modalCat?.addEventListener("click", (ev) => {
        if (ev.target === modalCat) fecharCat();
    });
    inputCatBusca?.addEventListener("input", renderCatalogo);
    selCatEscopo?.addEventListener("change", renderCatalogo);

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { fecharModal(); fecharHist(); fecharCat(); }
    });
    window.addEventListener("scroll", esconderTooltip, true);
})();
