// ==========================================
// ORQUESTRADOR PRINCIPAL DA APLICAÇÃO - HOLOC UFMA
// ==========================================
import {
    auth,
    db,
    ref,
    onValue,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
    DB_PATHS
} from "./config/firebase.js";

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
    obterFuncionarioSelecionadoId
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
        const categoriaNorm = normalizarNomeEquipe(f.categoria || f.equipe || f.area);
        const vinculoNorm = f.vinculo || f.tipo || "voluntario";

        funcionariosNorm[id] = {
            ...f,
            nome: nomeLimpo,
            categoria: categoriaNorm,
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
        atualizarAlertaTurnoAtivo(selecionadoId);
    };

    renderizarSeletorNomes(estado, () => {
        atualizarBotoesSelecao(obterFuncionarioSelecionadoId());
    });

    atualizarBotoesSelecao(obterFuncionarioSelecionadoId());
    renderizarQuadrosLaterais(estado, periodoQuadrosSelecionado);
    renderizarHistoricoPublico(estado);
    atualizarModalRendimentoPublico(estado);

    if (estado.usuarioAdmin) {
        renderizarPainelAdmin(estado);
        renderizarPainelRendimentoAdmin(estado);
    }
}

function atualizarBadgePresencaTempoReal() {
    const badgeEl = document.getElementById("badgePresencaTempoReal");
    const contadorEl = document.getElementById("contadorPresentesAgora");
    if (!badgeEl && !contadorEl) return;

    const hojeIso = obterDataLocalIso();
    const mapaPresentes = new Map();

    Object.values(estado.registros || {}).forEach((r) => {
        if (!r || r.data !== hojeIso || !r.horaEntrada || r.horaSaida) return;
        const chave = r.funcionarioId || normalizarTexto(r.nome || "");
        if (!chave || mapaPresentes.has(chave)) return;

        const func = r.funcionarioId ? estado.funcionarios?.[r.funcionarioId] : null;
        const nomeExibicao = (func?.nome || r.nome || "Integrante").trim();
        mapaPresentes.set(chave, {
            nome: nomeExibicao,
            horaEntrada: r.horaEntrada
        });
    });

    const listaPresentes = Array.from(mapaPresentes.values());
    if (contadorEl) {
        contadorEl.textContent = String(listaPresentes.length);
    }

    if (badgeEl) {
        badgeEl.classList.toggle("ativo", listaPresentes.length > 0);
        if (listaPresentes.length === 0) {
            badgeEl.title = "Nenhum integrante com turno aberto agora";
            badgeEl.innerHTML = `<span class="ponto-presenca"></span><span>Ninguém em turno no momento</span>`;
        } else {
            const nomesDetalhe = listaPresentes
                .map((p) => `${p.nome} (${p.horaEntrada})`)
                .join(", ");
            const resumoNomes = listaPresentes.map((p) => p.nome.split(" ")[0]).join(", ");
            badgeEl.title = `Em turno agora: ${nomesDetalhe}`;
            badgeEl.innerHTML = `<span class="ponto-presenca"></span><span><strong>${listaPresentes.length}</strong> presente(s): ${escaparHtml(resumoNomes)}</span>`;
        }
    }
}
function atualizarAlertaTurnoAtivo(funcId) {
    const alertaEl = document.getElementById("alertaTurnoAtivo");
    if (!alertaEl) return;

    if (!funcId) {
        alertaEl.style.display = "none";
        alertaEl.innerHTML = "";
        return;
    }

    const hojeIso = obterDataLocalIso();
    const registroAberto = Object.values(estado.registros || {}).find(
        (r) => r && r.funcionarioId === funcId && r.data === hojeIso && r.horaEntrada && !r.horaSaida
    );

    if (registroAberto) {
        alertaEl.style.display = "flex";
        alertaEl.innerHTML = `
            <span class="ponto-alerta-turno"></span>
            <span>Turno em andamento desde <strong>${escaparHtml(registroAberto.horaEntrada)}</strong>. Clique em <strong>Registrar Saída</strong> ao encerrar.</span>
        `;
    } else {
        alertaEl.style.display = "none";
        alertaEl.innerHTML = "";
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
// ALTERNÂNCIA DE VISIBILIDADE DE SENHA / PIN
// ==========================================
function inicializarBotoesOlhoSenha() {
    const alternarCampo = (botao, inputAlvo) => {
        if (!botao || !inputAlvo) return;
        botao.addEventListener("click", () => {
            const mostrando = inputAlvo.type === "text";
            inputAlvo.type = mostrando ? "password" : "text";
            botao.setAttribute("aria-pressed", String(!mostrando));
            botao.classList.toggle("senha-visivel", !mostrando);
        });
    };

    document.querySelectorAll("[data-toggle-senha]").forEach((btn) => {
        const alvoId = btn.getAttribute("data-toggle-senha");
        const input = alvoId
            ? document.getElementById(alvoId)
            : btn.parentElement?.querySelector("input");
        alternarCampo(btn, input);
    });

    const paresExplicito = [
        ["btnToggleSenhaPonto", "senhaFuncionario"],
        ["btnTogglePinPonto", "pinFuncionario"],
        ["btnToggleSenhaAdmin", "adminSenhaLogin"]
    ];

    paresExplicito.forEach(([btnId, inputId]) => {
        const btn = document.getElementById(btnId);
        const input = document.getElementById(inputId);
        if (btn && input && !btn.hasAttribute("data-toggle-senha")) {
            alternarCampo(btn, input);
        }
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
            renderizarPainelAdmin(estado);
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
            renderizarPainelAdmin(estado);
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