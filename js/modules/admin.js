// ==========================================
// MÓDULO ADMINISTRATIVO - HOLOC PONTO UFMA
// ==========================================
import {
    db,
    auth,
    ref,
    set,
    push,
    update,
    remove,
    get,
    DB_PATHS
} from "../config/firebase.js";

import {
    escaparHtml,
    formatarDataBr,
    obterDataLocalIso,
    gerarIdentificadorTerminal,
    gerarHashSha256
} from "../utils/helpers.js";

import { registrarAuditoria, carregarLogsAuditoria } from "../services/auditoria.js";

export const ADMIN_UID = "HpXAqgOMXUeXoGl5005DO2Tmzbv2";
const LIMITE_FIREBASE_SPARK_BYTES = 1024 * 1024 * 1024; // 1 GB

let obterEstadoAtual = () => ({});
let eventosInicializados = false;

function obterEmailAdmin() {
    return auth.currentUser?.email || "Administrador";
}

// ==========================================
// INICIALIZAÇÃO DE EVENTOS DO PAINEL ADMIN
// ==========================================
export function inicializarEventosAdmin(getEstadoFn) {
    if (typeof getEstadoFn === "function") {
        obterEstadoAtual = getEstadoFn;
    }
    if (eventosInicializados) return;
    eventosInicializados = true;

    // Navegação entre abas do modal administrativo
    document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const alvoId = btn.getAttribute("data-admin-tab");
            document.querySelectorAll(".admin-tab-btn").forEach((b) => b.classList.remove("ativo"));
            document.querySelectorAll(".admin-tab-painel").forEach((p) => p.classList.remove("ativo"));

            btn.classList.add("ativo");
            document.getElementById(alvoId)?.classList.add("ativo");

            if (alvoId === "tabAuditoria") {
                renderizarLogsAuditoriaAdmin();
            } else if (alvoId === "tabSeguranca") {
                atualizarMedidorUsoFirebase();
            }
        });
    });

    // Aba Integrantes: cadastro e filtro
    document.getElementById("formNovoIntegrante")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        await cadastrarNovoIntegrante();
    });

    document.getElementById("adminBuscaIntegrante")?.addEventListener("input", () => {
        renderizarIntegrantesAdmin(obterEstadoAtual());
    });

    document.getElementById("tbodyAdminIntegrantes")?.addEventListener("click", async (e) => {
        const btn = e.target.closest("button[data-acao]");
        if (!btn) return;
        const acao = btn.getAttribute("data-acao");
        const id = btn.getAttribute("data-id");
        const estado = obterEstadoAtual();
        const nomeAtual = estado.funcionarios?.[id]?.nome || "Integrante";

        if (acao === "salvar-func") await salvarEdicaoIntegrante(id);
        if (acao === "arquivar-func") await alterarStatusIntegrante(id, false, nomeAtual);
        if (acao === "reativar-func") await alterarStatusIntegrante(id, true, nomeAtual);
        if (acao === "excluir-func") await excluirIntegrante(id, nomeAtual);
    });

    // Aba Registros: lançamento manual, filtros e ações na tabela
    document.getElementById("formRegistroManual")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        await lancarRegistroManual(obterEstadoAtual());
    });

    ["adminFiltroRegNome", "adminFiltroRegData"].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const ev = id === "adminFiltroRegNome" ? "input" : "change";
        el.addEventListener(ev, () => renderizarRegistrosAdmin(obterEstadoAtual()));
    });

    document.getElementById("tbodyAdminRegistros")?.addEventListener("click", async (e) => {
        const btn = e.target.closest("button[data-acao]");
        if (!btn) return;
        const acao = btn.getAttribute("data-acao");
        const id = btn.getAttribute("data-id");
        const estado = obterEstadoAtual();

        if (acao === "salvar-registro") await salvarEdicaoRegistro(id, estado);
        if (acao === "excluir-registro") await excluirRegistro(id, estado);
    });

    // Aba Períodos e Equipes
    document.getElementById("formNovoPeriodo")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        await criarNovoPeriodo();
    });

    document.getElementById("listaAdminPeriodos")?.addEventListener("click", async (e) => {
        const btn = e.target.closest("button[data-acao]");
        if (!btn) return;
        const acao = btn.getAttribute("data-acao");
        const id = btn.getAttribute("data-id");
        const nome = obterEstadoAtual().periodos?.[id]?.nome || id;

        if (acao === "ativar-periodo") await ativarPeriodo(id, nome);
        if (acao === "excluir-periodo") await excluirPeriodo(id, nome);
    });

    document.getElementById("formNovaCategoria")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        await criarNovaCategoria();
    });

    document.getElementById("listaAdminCategorias")?.addEventListener("click", async (e) => {
        const btn = e.target.closest("button[data-acao='excluir-categoria']");
        if (!btn) return;
        await excluirCategoria(btn.getAttribute("data-id"));
    });

    // Aba Segurança, GPS, Declaração, Terminais e Uso do Banco
    document.getElementById("btnCapturarGpsAtual")?.addEventListener("click", capturarGpsAtualParaFormulario);

    document.getElementById("formConfigSeguranca")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        await salvarConfiguracoesSeguranca();
    });

    document.getElementById("formAutorizarTerminalAtual")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        await autorizarTerminalAtual();
    });

    document.getElementById("listaTerminaisAutorizados")?.addEventListener("click", async (e) => {
        const btn = e.target.closest("button[data-acao='revogar-terminal']");
        if (!btn) return;
        await revogarTerminal(btn.getAttribute("data-id"));
    });

    document.getElementById("btnAtualizarUsoFirebase")?.addEventListener("click", async () => {
        await atualizarMedidorUsoFirebase();
    });

    // Aba Auditoria
    document.getElementById("btnAtualizarAuditoria")?.addEventListener("click", () => {
        renderizarLogsAuditoriaAdmin();
    });
}

// ==========================================
// RENDERIZAÇÃO PRINCIPAL DO PAINEL ADMIN
// ==========================================
export function renderizarPainelAdmin(estado) {
    if (!estado?.usuarioAdmin) return;

    renderizarIntegrantesAdmin(estado);
    renderizarRegistrosAdmin(estado);
    renderizarPeriodosECategoriasAdmin(estado);
    renderizarSegurancaETerminaisAdmin(estado);
    atualizarMedidorUsoFirebase();
    renderizarLogsAuditoriaAdmin();
}

// ==========================================
// 1. INTEGRANTES (COM MATRÍCULA)
// ==========================================
function obterListaCategorias(estado) {
    const base = ["Extensão", "Pesquisa"];
    const extras = Object.values(estado.categorias || {})
        .map((c) => (typeof c === "string" ? c : c?.nome))
        .filter(Boolean);
    return Array.from(new Set([...base, ...extras]));
}

function renderizarIntegrantesAdmin(estado) {
    const tbody = document.getElementById("tbodyAdminIntegrantes");
    const selectCatNovo = document.getElementById("novoFuncCategoria");
    if (!tbody) return;

    const categorias = obterListaCategorias(estado);
    if (selectCatNovo) {
        const anterior = selectCatNovo.value;
        selectCatNovo.innerHTML = categorias
            .map((cat) => `<option value="${escaparHtml(cat)}">${escaparHtml(cat)}</option>`)
            .join("");
        if (anterior && categorias.includes(anterior)) {
            selectCatNovo.value = anterior;
        }
    }

    const termoBusca = (document.getElementById("adminBuscaIntegrante")?.value || "")
        .trim()
        .toLowerCase();

    const lista = Object.entries(estado.funcionarios || {})
        .map(([id, f]) => ({ id, ...f }))
        .filter((f) => {
            if (!termoBusca) return true;
            const nomeMatch = (f.nome || "").toLowerCase().includes(termoBusca);
            const matMatch = String(f.matricula || "").toLowerCase().includes(termoBusca);
            return nomeMatch || matMatch;
        })
        .sort((a, b) => {
            if ((a.ativo !== false) !== (b.ativo !== false)) {
                return a.ativo !== false ? -1 : 1;
            }
            return (a.nome || "").localeCompare(b.nome || "", "pt-BR");
        });

    if (lista.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6">Nenhum integrante encontrado.</td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map((func) => {
        const ativo = func.ativo !== false;
        const vinculo = (func.vinculo || func.tipo || "voluntario").toLowerCase();
        const opcoesCat = categorias
            .map((cat) => `<option value="${escaparHtml(cat)}" ${func.categoria === cat ? "selected" : ""}>${escaparHtml(cat)}</option>`)
            .join("");

        return `
            <tr>
                <td style="text-align:left;">
                    <input type="text" id="editNome_${func.id}" value="${escaparHtml(func.nome || "")}" style="width:100%; min-width:180px;">
                </td>
                <td>
                    <input type="text" id="editMat_${func.id}" value="${escaparHtml(func.matricula || "")}" placeholder="Sem matrícula" style="width:100%; min-width:125px;">
                </td>
                <td>
                    <select id="editCat_${func.id}">${opcoesCat}</select>
                </td>
                <td>
                    <select id="editVinc_${func.id}">
                        <option value="voluntario" ${vinculo !== "bolsista" ? "selected" : ""}>Voluntário (6h/sem)</option>
                        <option value="bolsista" ${vinculo === "bolsista" ? "selected" : ""}>Bolsista (12h/sem)</option>
                    </select>
                </td>
                <td>
                    ${ativo
                        ? `<span class="badge-periodo-atual">Ativo</span>`
                        : `<span class="badge-arquivado">Arquivado</span>`
                    }
                </td>
                <td>
                    <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
                        <button type="button" class="btn-edit" data-acao="salvar-func" data-id="${func.id}">Salvar</button>
                        ${ativo
                            ? `<button type="button" class="btn-archive" data-acao="arquivar-func" data-id="${func.id}">Arquivar</button>`
                            : `<button type="button" class="btn-reativar" data-acao="reativar-func" data-id="${func.id}">Reativar</button>`
                        }
                        <button type="button" class="btn-del" data-acao="excluir-func" data-id="${func.id}">Excluir</button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

async function cadastrarNovoIntegrante() {
    const inputNome = document.getElementById("novoFuncNome");
    const inputMat = document.getElementById("novoFuncMatricula");
    const selectCat = document.getElementById("novoFuncCategoria");
    const selectVinc = document.getElementById("novoFuncVinculo");

    const nome = inputNome?.value.trim() || "";
    const matricula = inputMat?.value.trim() || "";
    const categoria = selectCat?.value || "Extensão";
    const vinculo = selectVinc?.value || "voluntario";

    if (!nome) return;

    const novoRef = push(ref(db, DB_PATHS.funcionarios));
    await set(novoRef, {
        nome,
        matricula,
        categoria,
        vinculo,
        ativo: true,
        criadoEm: new Date().toISOString()
    });

    if (inputNome) inputNome.value = "";
    if (inputMat) inputMat.value = "";

    const infoMat = matricula ? ` [Mat.: ${matricula}]` : "";
    await registrarAuditoria({
        acao: "INTEGRANTE_CADASTRADO",
        detalhes: `Novo integrante: ${nome}${infoMat} (${categoria} - ${vinculo})`,
        autor: obterEmailAdmin()
    });
}

async function salvarEdicaoIntegrante(funcId) {
    const nome = document.getElementById(`editNome_${funcId}`)?.value.trim() || "";
    const matricula = document.getElementById(`editMat_${funcId}`)?.value.trim() || "";
    const categoria = document.getElementById(`editCat_${funcId}`)?.value || "Extensão";
    const vinculo = document.getElementById(`editVinc_${funcId}`)?.value || "voluntario";

    if (!nome) {
        alert("O nome do integrante não pode ficar vazio.");
        return;
    }

    await update(ref(db, `${DB_PATHS.funcionarios}/${funcId}`), {
        nome,
        matricula,
        categoria,
        vinculo
    });

    const infoMat = matricula ? ` [Mat.: ${matricula}]` : "";
    await registrarAuditoria({
        acao: "INTEGRANTE_ATUALIZADO",
        detalhes: `Cadastro atualizado: ${nome}${infoMat} (${categoria} / ${vinculo})`,
        autor: obterEmailAdmin()
    });
}

async function alterarStatusIntegrante(funcId, ativo, nomeFunc) {
    await update(ref(db, `${DB_PATHS.funcionarios}/${funcId}`), { ativo });
    await registrarAuditoria({
        acao: ativo ? "INTEGRANTE_REATIVADO" : "INTEGRANTE_ARQUIVADO",
        detalhes: `${nomeFunc} foi ${ativo ? "reativado(a)" : "arquivado(a)"}`,
        autor: obterEmailAdmin()
    });
}

async function excluirIntegrante(funcId, nomeFunc) {
    if (!confirm(`Deseja excluir "${nomeFunc}"? Os registros antigos continuarão no histórico.`)) return;
    await remove(ref(db, `${DB_PATHS.funcionarios}/${funcId}`));
    await registrarAuditoria({
        acao: "INTEGRANTE_EXCLUIDO",
        detalhes: `Integrante excluído: ${nomeFunc}`,
        autor: obterEmailAdmin()
    });
}

// ==========================================
// 2. REGISTROS DE PONTO
// ==========================================
function calcularDuracaoTexto(entrada, saida) {
    if (!entrada || !saida) return "Em andamento";
    const paraSegundos = (h) => {
        const [hh = 0, mm = 0, ss = 0] = h.split(":").map(Number);
        return hh * 3600 + mm * 60 + ss;
    };
    const diff = paraSegundos(saida) - paraSegundos(entrada);
    if (diff <= 0) return "00h 00m";
    const horas = Math.floor(diff / 3600);
    const minutos = Math.floor((diff % 3600) / 60);
    return `${String(horas).padStart(2, "0")}h ${String(minutos).padStart(2, "0")}m`;
}

function renderizarRegistrosAdmin(estado) {
    const tbody = document.getElementById("tbodyAdminRegistros");
    const selectManual = document.getElementById("regManualFunc");
    if (!tbody) return;

    const funcionarios = Object.entries(estado.funcionarios || {})
        .map(([id, f]) => ({ id, ...f }))
        .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));

    if (selectManual) {
        const anterior = selectManual.value;
        selectManual.innerHTML = funcionarios
            .filter((f) => f.ativo !== false)
            .map((f) => `<option value="${f.id}">${escaparHtml(f.nome)}</option>`)
            .join("");
        if (anterior) selectManual.value = anterior;
    }

    const filtroNome = (document.getElementById("adminFiltroRegNome")?.value || "").trim().toLowerCase();
    const filtroData = document.getElementById("adminFiltroRegData")?.value || "";

    const lista = Object.entries(estado.registros || {})
        .map(([id, r]) => ({ id, ...r }))
        .filter((r) => {
            const func = estado.funcionarios?.[r.funcionarioId];
            const nome = (func ? func.nome : (r.nome || "")).toLowerCase();
            if (filtroNome && !nome.includes(filtroNome)) return false;
            if (filtroData && r.data !== filtroData) return false;
            return true;
        })
        .sort((a, b) => `${b.data} ${b.horaEntrada}`.localeCompare(`${a.data} ${a.horaEntrada}`))
        .slice(0, 120);

    if (lista.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6">Nenhum registro encontrado.</td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map((r) => {
        const func = estado.funcionarios?.[r.funcionarioId];
        const nome = func ? func.nome : (r.nome || "Integrante");

        return `
            <tr>
                <td><input type="date" id="regData_${r.id}" value="${escaparHtml(r.data || "")}"></td>
                <td style="text-align:left; font-weight:600;">${escaparHtml(nome)}</td>
                <td><input type="time" step="1" id="regEnt_${r.id}" value="${escaparHtml(r.horaEntrada || "")}"></td>
                <td><input type="time" step="1" id="regSai_${r.id}" value="${escaparHtml(r.horaSaida || "")}"></td>
                <td>${calcularDuracaoTexto(r.horaEntrada, r.horaSaida)}</td>
                <td>
                    <div style="display:flex; gap:6px; justify-content:center;">
                        <button type="button" class="btn-edit" data-acao="salvar-registro" data-id="${r.id}">Salvar</button>
                        <button type="button" class="btn-del" data-acao="excluir-registro" data-id="${r.id}">Excluir</button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

async function lancarRegistroManual(estado) {
    const funcId = document.getElementById("regManualFunc")?.value || "";
    const data = document.getElementById("regManualData")?.value || obterDataLocalIso();
    const horaEntrada = document.getElementById("regManualEntrada")?.value || "";
    const horaSaida = document.getElementById("regManualSaida")?.value || "";

    if (!funcId || !data || !horaEntrada) {
        alert("Selecione o integrante, a data e o horário de entrada.");
        return;
    }
    if (horaSaida && horaSaida < horaEntrada) {
        alert("O horário de saída não pode ser anterior à entrada.");
        return;
    }

    const func = estado.funcionarios?.[funcId];
    const novoRef = push(ref(db, DB_PATHS.registros));
    await set(novoRef, {
        funcionarioId: funcId,
        nome: func?.nome || "",
        categoria: func?.categoria || "",
        data,
        horaEntrada,
        horaSaida: horaSaida || "",
        periodoId: estado.configuracoes?.periodoAtivoId || "",
        ajusteManual: true,
        ajustadoPor: obterEmailAdmin()
    });

    await registrarAuditoria({
        acao: "REGISTRO_MANUAL_CRIADO",
        detalhes: `Lançamento manual para ${func?.nome || funcId} em ${formatarDataBr(data)} (${horaEntrada} - ${horaSaida || "em aberto"})`,
        autor: obterEmailAdmin()
    });
}

async function salvarEdicaoRegistro(regId, estado) {
    const data = document.getElementById(`regData_${regId}`)?.value || "";
    const horaEntrada = document.getElementById(`regEnt_${regId}`)?.value || "";
    const horaSaida = document.getElementById(`regSai_${regId}`)?.value || "";

    if (!data || !horaEntrada) {
        alert("Data e horário de entrada são obrigatórios.");
        return;
    }
    if (horaSaida && horaSaida < horaEntrada) {
        alert("O horário de saída não pode ser anterior à entrada.");
        return;
    }

    await update(ref(db, `${DB_PATHS.registros}/${regId}`), {
        data,
        horaEntrada,
        horaSaida: horaSaida || "",
        ajusteManual: true,
        ajustadoPor: obterEmailAdmin()
    });

    const reg = estado.registros?.[regId];
    const nome = estado.funcionarios?.[reg?.funcionarioId]?.nome || reg?.nome || regId;
    await registrarAuditoria({
        acao: "REGISTRO_EDITADO",
        detalhes: `Registro de ${nome} alterado para ${formatarDataBr(data)} (${horaEntrada} - ${horaSaida || "em aberto"})`,
        autor: obterEmailAdmin()
    });
}

async function excluirRegistro(regId, estado) {
    if (!confirm("Deseja realmente excluir este registro de ponto?")) return;
    const reg = estado.registros?.[regId];
    const nome = estado.funcionarios?.[reg?.funcionarioId]?.nome || reg?.nome || regId;

    await remove(ref(db, `${DB_PATHS.registros}/${regId}`));
    await registrarAuditoria({
        acao: "REGISTRO_EXCLUIDO",
        detalhes: `Registro excluído: ${nome} (${formatarDataBr(reg?.data || "")})`,
        autor: obterEmailAdmin()
    });
}

// ==========================================
// 3. PERÍODOS E EQUIPES
// ==========================================
function renderizarPeriodosECategoriasAdmin(estado) {
    const listaPer = document.getElementById("listaAdminPeriodos");
    const listaCat = document.getElementById("listaAdminCategorias");

    if (listaPer) {
        const ativoId = estado.configuracoes?.periodoAtivoId || "";
        const periodos = Object.entries(estado.periodos || {})
            .map(([id, p]) => ({ id, ...p }))
            .sort((a, b) => (b.dataInicio || "").localeCompare(a.dataInicio || ""));

        if (periodos.length === 0) {
            listaPer.innerHTML = `<p class="texto-ajuda-admin">Nenhum período cadastrado.</p>`;
        } else {
            listaPer.innerHTML = periodos.map((p) => {
                const isAtivo = p.id === ativoId;
                return `
                    <div class="item-periodo-admin">
                        <div>
                            <strong>${escaparHtml(p.nome)}</strong>
                            <span style="color:var(--texto-suave); margin-left:6px;">
                                (${formatarDataBr(p.dataInicio)} a ${formatarDataBr(p.dataFim)})
                            </span>
                            ${isAtivo ? `<span class="badge-periodo-atual">Ativo</span>` : ""}
                        </div>
                        <div style="display:flex; gap:6px;">
                            ${!isAtivo ? `<button type="button" class="btn-reativar" data-acao="ativar-periodo" data-id="${p.id}">Ativar</button>` : ""}
                            <button type="button" class="btn-del" data-acao="excluir-periodo" data-id="${p.id}">Excluir</button>
                        </div>
                    </div>
                `;
            }).join("");
        }
    }

    if (listaCat) {
        const fixas = ["Extensão", "Pesquisa"];
        const extras = Object.entries(estado.categorias || {});

        const htmlFixas = fixas.map((nome) => `
            <div class="card-config-item">
                <span><strong>${escaparHtml(nome)}</strong></span>
                <span style="font-size:0.75rem; color:var(--texto-suave);">Equipe padrão</span>
            </div>
        `).join("");

        const htmlExtras = extras.map(([id, val]) => {
            const nome = typeof val === "string" ? val : (val?.nome || "");
            if (!nome || fixas.includes(nome)) return "";
            return `
                <div class="card-config-item">
                    <span><strong>${escaparHtml(nome)}</strong></span>
                    <button type="button" class="btn-del" data-acao="excluir-categoria" data-id="${id}">Remover</button>
                </div>
            `;
        }).join("");

        listaCat.innerHTML = htmlFixas + htmlExtras;
    }
}

async function criarNovoPeriodo() {
    const nome = document.getElementById("novoPeriodoNome")?.value.trim() || "";
    const dataInicio = document.getElementById("novoPeriodoInicio")?.value || "";
    const dataFim = document.getElementById("novoPeriodoFim")?.value || "";

    if (!nome || !dataInicio || !dataFim) return;
    if (dataFim < dataInicio) {
        alert("A data de término não pode ser anterior à data de início.");
        return;
    }

    const novoRef = push(ref(db, DB_PATHS.periodos));
    await set(novoRef, { nome, dataInicio, dataFim });
    await update(ref(db, DB_PATHS.configuracoes), { periodoAtivoId: novoRef.key });

    document.getElementById("novoPeriodoNome").value = "";
    await registrarAuditoria({
        acao: "PERIODO_CRIADO",
        detalhes: `Período criado e ativado: ${nome} (${dataInicio} a ${dataFim})`,
        autor: obterEmailAdmin()
    });
}

async function ativarPeriodo(periodoId, nome) {
    await update(ref(db, DB_PATHS.configuracoes), { periodoAtivoId: periodoId });
    await registrarAuditoria({
        acao: "PERIODO_ATIVADO",
        detalhes: `Período ativo alterado para: ${nome}`,
        autor: obterEmailAdmin()
    });
}

async function excluirPeriodo(periodoId, nome) {
    if (!confirm(`Deseja excluir o período "${nome}"?`)) return;
    await remove(ref(db, `${DB_PATHS.periodos}/${periodoId}`));
    await registrarAuditoria({
        acao: "PERIODO_EXCLUIDO",
        detalhes: `Período removido: ${nome}`,
        autor: obterEmailAdmin()
    });
}

async function criarNovaCategoria() {
    const input = document.getElementById("novaCategoriaNome");
    const nome = input?.value.trim() || "";
    if (!nome) return;

    await set(push(ref(db, DB_PATHS.categorias)), { nome });
    input.value = "";
    await registrarAuditoria({
        acao: "EQUIPE_CRIADA",
        detalhes: `Equipe adicionada: ${nome}`,
        autor: obterEmailAdmin()
    });
}

async function excluirCategoria(catId) {
    await remove(ref(db, `${DB_PATHS.categorias}/${catId}`));
    await registrarAuditoria({
        acao: "EQUIPE_REMOVIDA",
        detalhes: `Equipe removida (${catId})`,
        autor: obterEmailAdmin()
    });
}

// ==========================================
// 4. SEGURANÇA, GPS, DECLARAÇÃO E TERMINAIS
// ==========================================
function renderizarSegurancaETerminaisAdmin(estado) {
    const cfg = estado.configuracoes || {};

    const checkGps = document.getElementById("cfgExigirGps");
    const latEl = document.getElementById("cfgLatLab");
    const lngEl = document.getElementById("cfgLngLab");
    const raioEl = document.getElementById("cfgRaioMetros");
    const assEl = document.getElementById("cfgAssinaturaCoord");
    const cargoEl = document.getElementById("cfgCargoCoord");

    if (checkGps) checkGps.checked = cfg.exigirGps !== false;
    if (latEl && document.activeElement !== latEl) latEl.value = cfg.latLab ?? "-2.532639";
    if (lngEl && document.activeElement !== lngEl) lngEl.value = cfg.lngLab ?? "-44.296639";
    if (raioEl && document.activeElement !== raioEl) raioEl.value = cfg.raioMetros ?? 150;
    if (assEl && document.activeElement !== assEl) assEl.value = cfg.assinaturaCoord || "";
    if (cargoEl && document.activeElement !== cargoEl) cargoEl.value = cfg.cargoCoord || "";

    const listaTerm = document.getElementById("listaTerminaisAutorizados");
    if (!listaTerm) return;

    const atualId = gerarIdentificadorTerminal();
    const terminais = Object.entries(estado.terminaisAutorizados || {});

    if (terminais.length === 0) {
        listaTerm.innerHTML = `<p class="texto-ajuda-admin">Nenhum computador fixo autorizado ainda.</p>`;
        return;
    }

    listaTerm.innerHTML = terminais.map(([id, t]) => {
        const isEste = id === atualId;
        return `
            <div class="item-terminal-admin">
                <div>
                    <strong>${escaparHtml(t.nome || "Terminal HOLOC")}</strong>
                    <span style="color:var(--texto-suave); font-size:0.76rem; margin-left:6px;">
                        (${escaparHtml(id.slice(0, 8))}...)
                    </span>
                    ${isEste ? `<span class="badge-terminal-atual">Este PC</span>` : ""}
                </div>
                <button type="button" class="btn-del" data-acao="revogar-terminal" data-id="${id}">Revogar</button>
            </div>
        `;
    }).join("");
}

function capturarGpsAtualParaFormulario() {
    if (!navigator.geolocation) {
        alert("Este navegador ou dispositivo não possui sensor de GPS.");
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (pos) => {
            const latEl = document.getElementById("cfgLatLab");
            const lngEl = document.getElementById("cfgLngLab");
            if (latEl) latEl.value = pos.coords.latitude.toFixed(6);
            if (lngEl) lngEl.value = pos.coords.longitude.toFixed(6);
            alert(`Coordenadas capturadas (precisão: ±${Math.round(pos.coords.accuracy)}m). Clique em "Salvar Configurações" para confirmar.`);
        },
        (err) => {
            alert(`Não foi possível obter a localização atual: ${err.message}`);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
}

async function salvarConfiguracoesSeguranca() {
    const exigirGps = document.getElementById("cfgExigirGps")?.checked !== false;
    const latLab = parseFloat(document.getElementById("cfgLatLab")?.value);
    const lngLab = parseFloat(document.getElementById("cfgLngLab")?.value);
    const raioMetros = parseInt(document.getElementById("cfgRaioMetros")?.value, 10) || 150;
    const novaSenha = document.getElementById("cfgNovaSenhaPonto")?.value.trim() || "";
    const assinaturaCoord = document.getElementById("cfgAssinaturaCoord")?.value.trim() || "";
    const cargoCoord = document.getElementById("cfgCargoCoord")?.value.trim() || "";

    if (Number.isNaN(latLab) || Number.isNaN(lngLab)) {
        alert("Informe coordenadas válidas de latitude e longitude.");
        return;
    }

    const payload = {
        exigirGps,
        latLab,
        lngLab,
        raioMetros,
        assinaturaCoord,
        cargoCoord
    };

    if (novaSenha) {
        payload.senhaSeguranca = novaSenha;
        payload.senhaSegurancaHash = await gerarHashSha256(novaSenha);
    }

    await update(ref(db, DB_PATHS.configuracoes), payload);
    if (document.getElementById("cfgNovaSenhaPonto")) {
        document.getElementById("cfgNovaSenhaPonto").value = "";
    }

    await registrarAuditoria({
        acao: "CONFIGURACOES_ATUALIZADAS",
        detalhes: `Configurações de GPS, assinatura${novaSenha ? " e senha" : ""} atualizadas`,
        autor: obterEmailAdmin()
    });
    alert("Configurações salvas com sucesso!");
}

async function autorizarTerminalAtual() {
    const input = document.getElementById("nomeTerminalAtualInput");
    const nome = input?.value.trim() || "Computador Laboratório HOLOC";
    const terminalId = gerarIdentificadorTerminal();

    await set(ref(db, `${DB_PATHS.terminaisAutorizados}/${terminalId}`), {
        nome,
        autorizadoPor: obterEmailAdmin(),
        autorizadoEm: new Date().toISOString(),
        userAgent: navigator.userAgent.slice(0, 120)
    });

    if (input) input.value = "";
    await registrarAuditoria({
        acao: "TERMINAL_AUTORIZADO",
        detalhes: `Terminal fixo autorizado: ${nome} (${terminalId.slice(0, 8)})`,
        autor: obterEmailAdmin()
    });
}

async function revogarTerminal(terminalId) {
    if (!confirm("Revogar a autorização deste computador?")) return;
    await remove(ref(db, `${DB_PATHS.terminaisAutorizados}/${terminalId}`));
    await registrarAuditoria({
        acao: "TERMINAL_REVOGADO",
        detalhes: `Terminal fixo revogado (${terminalId.slice(0, 8)})`,
        autor: obterEmailAdmin()
    });
}

// ==========================================
// 4B. MEDIDOR DE USO DO FIREBASE (1 GB)
// ==========================================
function estimarBytesNoJson(valor) {
    if (valor === undefined || valor === null) return 0;
    const jsonStr = JSON.stringify(valor);
    if (!jsonStr) return 0;
    return new Blob([jsonStr]).size;
}

function formatarTamanhoDados(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatarPercentualUso(bytes) {
    const pct = (bytes / LIMITE_FIREBASE_SPARK_BYTES) * 100;
    if (pct > 0 && pct < 0.001) return "<0.001%";
    return `${pct.toFixed(3)}%`;
}

async function atualizarMedidorUsoFirebase() {
    const totalEl = document.getElementById("textoUsoFirebaseTotal");
    const pontoEl = document.getElementById("legendaUsoPonto");
    const iaEl = document.getElementById("legendaUsoIa");
    const dispEl = document.getElementById("legendaUsoDisponivel");
    const barraPonto = document.getElementById("barraUsoPonto");
    const barraIa = document.getElementById("barraUsoIa");
    const btnAtualizar = document.getElementById("btnAtualizarUsoFirebase");

    if (!totalEl) return;

    if (btnAtualizar) {
        btnAtualizar.disabled = true;
        btnAtualizar.textContent = "Atualizando...";
    }

    try {
        const estado = obterEstadoAtual();
        const dadosPonto = {
            funcionarios: estado.funcionarios || {},
            registros: estado.registros || {},
            periodos: estado.periodos || {},
            categorias: estado.categorias || {},
            configuracoes: estado.configuracoes || {},
            terminaisAutorizados: estado.terminaisAutorizados || {}
        };
        const bytesPonto = estimarBytesNoJson(dadosPonto);

        let bytesIa = 0;
        try {
            const snapIa = await get(ref(db, "ia_holoc"));
            if (snapIa.exists()) {
                bytesIa = estimarBytesNoJson(snapIa.val());
            }
        } catch (_errIa) {
            bytesIa = 0;
        }

        const totalBytes = bytesPonto + bytesIa;
        const disponivelBytes = Math.max(0, LIMITE_FIREBASE_SPARK_BYTES - totalBytes);

        totalEl.textContent = `${formatarTamanhoDados(totalBytes)} / 1,00 GB (${formatarPercentualUso(totalBytes)})`;

        if (pontoEl) {
            pontoEl.textContent = `Sistema de Ponto: ${formatarTamanhoDados(bytesPonto)} (${formatarPercentualUso(bytesPonto)})`;
        }
        if (iaEl) {
            iaEl.textContent = `IA do HOLOC: ${formatarTamanhoDados(bytesIa)} (${formatarPercentualUso(bytesIa)})`;
        }
        if (dispEl) {
            dispEl.textContent = `Disponível: ${formatarTamanhoDados(disponivelBytes)}`;
        }

        const totalUsadoPct = Math.min(100, (totalBytes / LIMITE_FIREBASE_SPARK_BYTES) * 100);
        const larguraBarraMinima = totalBytes > 0 ? Math.max(0.8, totalUsadoPct) : 0;
        const proporcaoPonto = totalBytes > 0 ? (bytesPonto / totalBytes) : 0;
        const proporcaoIa = totalBytes > 0 ? (bytesIa / totalBytes) : 0;

        if (barraPonto) barraPonto.style.width = `${(larguraBarraMinima * proporcaoPonto).toFixed(2)}%`;
        if (barraIa) barraIa.style.width = `${(larguraBarraMinima * proporcaoIa).toFixed(2)}%`;
    } finally {
        if (btnAtualizar) {
            btnAtualizar.disabled = false;
            btnAtualizar.textContent = "Atualizar";
        }
    }
}

// ==========================================
// 5. AUDITORIA
// ==========================================
async function renderizarLogsAuditoriaAdmin() {
    const listaEl = document.getElementById("listaLogsAuditoria");
    if (!listaEl) return;

    const logs = await carregarLogsAuditoria(40);
    if (logs.length === 0) {
        listaEl.innerHTML = `<p class="texto-ajuda-admin">Nenhuma alteração registrada ainda.</p>`;
        return;
    }

    listaEl.innerHTML = logs.map((log) => {
        const dataFmt = log.dataHora
            ? new Date(log.dataHora).toLocaleString("pt-BR")
            : "-";
        return `
            <div class="item-auditoria-admin">
                <div>
                    <strong style="color:var(--pesquisa-claro);">${escaparHtml(log.acao || "AÇÃO")}</strong> —
                    <span>${escaparHtml(log.detalhes || "")}</span>
                </div>
                <span style="font-size:0.75rem; color:var(--texto-suave);">
                    ${escaparHtml(dataFmt)} · ${escaparHtml(log.autor || "Admin")}
                </span>
            </div>
        `;
    }).join("");
}