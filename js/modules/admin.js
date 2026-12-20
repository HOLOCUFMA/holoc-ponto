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
    DB_PATHS,
    ADMIN_UID_AUTORIZADO
} from "../config/firebase.js";

import {
    escaparHtml,
    formatarDataBr,
    formatarDataExtensoBr,
    formatarMinutosEmHoras,
    calcularMinutosRegistro,
    calcularMinutosSemSobreposicao,
    obterEquipesIntegrante,
    normalizarTexto,
    obterDataLocalIso,
    gerarIdentificadorTerminal,
    gerarHashSha256,
    obterPeriodoPorData,
    obterMetasConfig,
    normalizarVinculo
} from "../utils/helpers.js";

import { registrarAuditoria, carregarLogsAuditoria } from "../services/auditoria.js";
import { calcularEstatisticasConquistas } from "./conquistas.js";
import { obterIconeSvgConquista } from "./icones_conquistas.js";

export const ADMIN_UID = ADMIN_UID_AUTORIZADO;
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
            } else if (alvoId === "tabConquistas") {
                renderizarConquistasAdmin(obterEstadoAtual());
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

    document.getElementById("btnGerarRelatorioPeriodo")?.addEventListener("click", () => {
        abrirModalExportarPdfFrequencia(obterEstadoAtual());
    });

    document.getElementById("btnExportarBackupJson")?.addEventListener("click", () => {
        exportarBackupJsonAdmin(obterEstadoAtual());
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

    document.getElementById("formMetasVinculo")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const ler = (id, fb) => {
            const v = Number(document.getElementById(id)?.value);
            return Number.isFinite(v) && v >= 0 ? v : fb;
        };
        const lerDias = (prefix, fb) => {
            const marcados = Array.from(document.querySelectorAll(`input[data-meta-dia="${prefix}"]:checked`))
                .map((el) => Number(el.value))
                .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
            return marcados.length > 0 ? marcados : fb;
        };
        const metas = {
            bolsista: {
                horasSemana: ler("metaBolHorasSem", 12),
                diasSemana: ler("metaBolDiasSem", 4),
                horasDiaMin: ler("metaBolHorasDia", 3),
                diasRegulares: lerDias("bolsista", [1, 2, 3, 4])
            },
            voluntario: {
                horasSemana: ler("metaVolHorasSem", 6),
                diasSemana: ler("metaVolDiasSem", 2),
                horasDiaMin: ler("metaVolHorasDia", 3),
                diasRegulares: lerDias("voluntario", [1, 2, 3, 4])
            },
            estagio: {
                horasSemana: ler("metaEstHorasSem", 20),
                diasSemana: ler("metaEstDiasSem", 5),
                horasDiaMin: ler("metaEstHorasDia", 4),
                diasRegulares: lerDias("estagio", [1, 2, 3, 4, 5])
            }
        };
        await update(ref(db, DB_PATHS.configuracoes), { metas });
        await registrarAuditoria({
            acao: "METAS_CARGA_HORARIA_ATUALIZADAS",
            detalhes: `Bolsista: ${metas.bolsista.horasSemana}h/${metas.bolsista.diasSemana}d (${metas.bolsista.horasDiaMin}h/dia) | Voluntário: ${metas.voluntario.horasSemana}h/${metas.voluntario.diasSemana}d (${metas.voluntario.horasDiaMin}h/dia) | Estágio: ${metas.estagio.horasSemana}h/${metas.estagio.diasSemana}d (${metas.estagio.horasDiaMin}h/dia)`,
            autor: obterEmailAdmin()
        });
        const fb = document.getElementById("feedbackMetasVinculo");
        if (fb) {
            fb.textContent = "✓ Metas salvas com sucesso!";
            fb.style.color = "#2dd4bf";
            setTimeout(() => { fb.textContent = ""; }, 3500);
        }
    });

    // Eventos do mini-calendário de Dias sem Funcionamento (v18)
    const moverMesDsf = (delta) => {
        const [a, m] = obterMesDsfAtual().split("-").map(Number);
        const dt = new Date(a, m - 1 + delta, 1);
        mesDsfAtual = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
        renderizarDiasSemFuncAdmin(obterEstadoAtual());
    };
    document.getElementById("btnDsfMesAnt")?.addEventListener("click", () => moverMesDsf(-1));
    document.getElementById("btnDsfMesProx")?.addEventListener("click", () => moverMesDsf(1));

    const gerarIntervaloDsf = (ini, fim) => {
        if (!ini) return [];
        if (!fim || fim <= ini) return [ini];
        const res = [];
        const [a1, m1, d1] = ini.split("-").map(Number);
        const dt = new Date(a1, m1 - 1, d1);
        const [a2, m2, d2] = fim.split("-").map(Number);
        const dtFim = new Date(a2, m2 - 1, d2);
        let guard = 0;
        while (dt <= dtFim && guard < 180) {
            res.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`);
            dt.setDate(dt.getDate() + 1);
            guard++;
        }
        return res;
    };

    document.getElementById("dsfCalendarioGrid")?.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-dsf-data]");
        if (!btn) return;
        const dIso = btn.getAttribute("data-dsf-data");
        if (datasDsfSelecionadas.has(dIso)) datasDsfSelecionadas.delete(dIso);
        else datasDsfSelecionadas.add(dIso);
        selecionarDataDsf(dIso, obterEstadoAtual());
    });

    document.getElementById("dsfDataInput")?.addEventListener("change", (e) => {
        const dIso = e.target.value;
        if (dIso && dIso.length === 10) {
            mesDsfAtual = dIso.slice(0, 7);
            datasDsfSelecionadas.add(dIso);
            selecionarDataDsf(dIso, obterEstadoAtual());
        }
    });

    document.getElementById("btnDsfAplicarIntervalo")?.addEventListener("click", () => {
        const ini = document.getElementById("dsfDataInput")?.value || "";
        const fim = document.getElementById("dsfDataFimInput")?.value || "";
        if (!ini) return;
        const lista = gerarIntervaloDsf(ini, fim);
        lista.forEach((d) => datasDsfSelecionadas.add(d));
        mesDsfAtual = ini.slice(0, 7);
        dataDsfSelecionada = ini;
        renderizarDiasSemFuncAdmin(obterEstadoAtual());
    });

    document.getElementById("btnDsfLimparSel")?.addEventListener("click", () => {
        datasDsfSelecionadas.clear();
        dataDsfSelecionada = "";
        const inpFim = document.getElementById("dsfDataFimInput");
        if (inpFim) inpFim.value = "";
        renderizarDiasSemFuncAdmin(obterEstadoAtual());
    });

    document.getElementById("formDiaSemFunc")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const ini = document.getElementById("dsfDataInput")?.value || "";
        const fim = document.getElementById("dsfDataFimInput")?.value || "";
        const tipo = document.getElementById("dsfTipoSelect")?.value || "Feriado";
        const motivo = document.getElementById("dsfMotivoInput")?.value.trim() || "";
        const alvoSet = new Set(datasDsfSelecionadas);
        if (ini && fim && fim >= ini) {
            gerarIntervaloDsf(ini, fim).forEach((d) => alvoSet.add(d));
        } else if (alvoSet.size === 0 && ini) {
            alvoSet.add(ini);
        }
        const alvos = Array.from(alvoSet).sort();
        if (alvos.length === 0 || !motivo) return;
        const estado = obterEstadoAtual();
        const mapa = { ...(estado.configuracoes?.diasSemFuncionamento || {}) };
        const agoraIso = new Date().toISOString();
        alvos.forEach((dIso) => {
            mapa[dIso] = { tipo, motivo, criadoEm: agoraIso };
        });
        await update(ref(db, DB_PATHS.configuracoes), { diasSemFuncionamento: mapa });
        await registrarAuditoria({
            acao: "DIA_SEM_FUNCIONAMENTO_MARCADO",
            detalhes: `${alvos.length === 1 ? formatarDataBr(alvos[0]) : `${alvos.length} dia(s) (${formatarDataBr(alvos[0])} a ${formatarDataBr(alvos[alvos.length - 1])})`} — ${tipo}: ${motivo}`,
            autor: obterEmailAdmin()
        });
        const fb = document.getElementById("feedbackDsf");
        if (fb) {
            fb.textContent = alvos.length === 1 ? "✓ Dia salvo!" : `✓ ${alvos.length} dias salvos!`;
            fb.style.color = "#2dd4bf";
            setTimeout(() => { fb.textContent = ""; }, 3500);
        }
        datasDsfSelecionadas.clear();
        const inpFim = document.getElementById("dsfDataFimInput");
        if (inpFim) inpFim.value = "";
        renderizarDiasSemFuncAdmin({ ...estado, configuracoes: { ...estado.configuracoes, diasSemFuncionamento: mapa } });
    });

    const removerDataDsf = async (dataIso) => {
        if (!dataIso) return;
        await removerDatasDsf([dataIso]);
    };

    const removerDatasDsf = async (listaDatas) => {
        const estado = obterEstadoAtual();
        const mapa = { ...(estado.configuracoes?.diasSemFuncionamento || {}) };
        const removidas = listaDatas.filter((d) => Boolean(mapa[d]));
        if (removidas.length === 0) return;
        removidas.forEach((d) => delete mapa[d]);
        await update(ref(db, DB_PATHS.configuracoes), { diasSemFuncionamento: mapa });
        await registrarAuditoria({
            acao: "DIA_SEM_FUNCIONAMENTO_REMOVIDO",
            detalhes: removidas.length === 1
                ? `${formatarDataBr(removidas[0])}`
                : `${removidas.length} dia(s) removidos`,
            autor: obterEmailAdmin()
        });
        const fb = document.getElementById("feedbackDsf");
        if (fb) {
            fb.textContent = removidas.length === 1 ? "Marcação removida." : `${removidas.length} marcações removidas.`;
            fb.style.color = "#94a3b8";
            setTimeout(() => { fb.textContent = ""; }, 3000);
        }
        datasDsfSelecionadas.clear();
        renderizarDiasSemFuncAdmin({ ...estado, configuracoes: { ...estado.configuracoes, diasSemFuncionamento: mapa } });
    };

    document.getElementById("btnDsfRemover")?.addEventListener("click", async () => {
        const alvos = datasDsfSelecionadas.size > 0
            ? Array.from(datasDsfSelecionadas)
            : (dataDsfSelecionada ? [dataDsfSelecionada] : []);
        await removerDatasDsf(alvos);
    });

    document.getElementById("listaDiasSemFunc")?.addEventListener("click", async (e) => {
        const btnRem = e.target.closest("button[data-dsf-rem-ini]");
        if (btnRem) {
            const ini = btnRem.getAttribute("data-dsf-rem-ini");
            const fim = btnRem.getAttribute("data-dsf-rem-fim") || ini;
            await removerDatasDsf(gerarIntervaloDsf(ini, fim));
            return;
        }
        const btnEd = e.target.closest("button[data-dsf-edit-ini]");
        if (btnEd) {
            const ini = btnEd.getAttribute("data-dsf-edit-ini");
            const fim = btnEd.getAttribute("data-dsf-edit-fim") || ini;
            const estado = obterEstadoAtual();
            const info = estado?.configuracoes?.diasSemFuncionamento?.[ini] || {};
            mesDsfAtual = ini.slice(0, 7);
            datasDsfSelecionadas.clear();
            gerarIntervaloDsf(ini, fim).forEach((d) => datasDsfSelecionadas.add(d));
            dataDsfSelecionada = ini;
            const inpIni = document.getElementById("dsfDataInput");
            const inpFim = document.getElementById("dsfDataFimInput");
            const selTipo = document.getElementById("dsfTipoSelect");
            const inpMot = document.getElementById("dsfMotivoInput");
            if (inpIni) inpIni.value = ini;
            if (inpFim) inpFim.value = fim !== ini ? fim : "";
            if (selTipo && info.tipo) selTipo.value = info.tipo;
            if (inpMot) inpMot.value = info.motivo || "";
            renderizarDiasSemFuncAdmin(estado);
        }
    });

    document.getElementById("listaAdminCategorias")?.addEventListener("click", async (e) => {
        const btnToggle = e.target.closest("button[data-acao='toggle-quadro']");
        if (btnToggle) {
            const norm = btnToggle.getAttribute("data-norm");
            const estado = obterEstadoAtual();
            const ocultos = { ...(estado.configuracoes?.quadrosOcultos || {}) };
            if (ocultos[norm]) {
                delete ocultos[norm];
            } else {
                ocultos[norm] = true;
            }
            await update(ref(db, DB_PATHS.configuracoes), { quadrosOcultos: ocultos });
            return;
        }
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
export function renderizarPainelAdmin(estado, opcoes = {}) {
    if (!estado?.usuarioAdmin) return;

    renderizarIntegrantesAdmin(estado);
    renderizarRegistrosAdmin(estado);
    renderizarPeriodosECategoriasAdmin(estado);
    renderizarSegurancaETerminaisAdmin(estado);

    if (opcoes.atualizarExtras === true) {
        atualizarMedidorUsoFirebase();
        renderizarLogsAuditoriaAdmin();
        renderizarConquistasAdmin(estado);
    }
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
        selectCatNovo.title = "Equipe principal (use as caixas na tabela para marcar até 3 equipes)";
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
        const equipesAtuais = obterEquipesIntegrante(func);
        const opcoesCat = categorias
            .map((cat) => {
                const checked = equipesAtuais.some((e) => normalizarTexto(e) === normalizarTexto(cat)) ? "checked" : "";
                return `<label style="display:inline-flex; align-items:center; gap:4px; font-size:0.78rem; margin-right:6px; white-space:nowrap;">
                    <input type="checkbox" name="editEq_${func.id}" value="${escaparHtml(cat)}" ${checked}>
                    ${escaparHtml(cat)}
                </label>`;
            })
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
                    <div id="editCatBox_${func.id}" style="display:flex; flex-wrap:wrap; justify-content:center; gap:2px;">${opcoesCat}</div>
                </td>
                <td>
                    <div style="display:flex; flex-direction:column; gap:4px; align-items:center;">
                        <select id="editVinc_${func.id}">
                            <option value="voluntario" ${normalizarVinculo(vinculo) === "voluntario" ? "selected" : ""}>Voluntário</option>
                            <option value="bolsista" ${normalizarVinculo(vinculo) === "bolsista" ? "selected" : ""}>Bolsista</option>
                            <option value="estagio" ${normalizarVinculo(vinculo) === "estagio" ? "selected" : ""}>Estágio</option>
                        </select>
                        <input type="date" id="editVincData_${func.id}" title="Data de vigência caso altere o vínculo (mantém semanas anteriores intactas)" style="font-size:0.72rem; padding:3px 5px; max-width:138px;">
                    </div>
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
        equipes: [categoria],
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
    const marcadas = Array.from(
        document.querySelectorAll(`input[name="editEq_${funcId}"]:checked`)
    ).map((el) => el.value);

    if (marcadas.length === 0) {
        alert("Selecione pelo menos 1 equipe para o integrante.");
        return;
    }
    if (marcadas.length > 3) {
        alert("Cada integrante pode participar de no máximo 3 equipes simultâneas.");
        return;
    }

    const categoria = marcadas[0];
    const vinculo = document.getElementById(`editVinc_${funcId}`)?.value || "voluntario";

    if (!nome) {
        alert("O nome do integrante não pode ficar vazio.");
        return;
    }

    const funcAtual = obterEstadoAtual().funcionarios?.[funcId] || {};
    const vincAnterior = normalizarVinculo(funcAtual.vinculo || funcAtual.tipo || "voluntario");
    const dataVigencia = document.getElementById(`editVincData_${funcId}`)?.value || obterDataLocalIso();
    let historicoVinculo = Array.isArray(funcAtual.historicoVinculo) ? [...funcAtual.historicoVinculo] : [];
    if (vinculo !== vincAnterior) {
        historicoVinculo = historicoVinculo.filter((h) => h && h.dataInicio !== dataVigencia);
        historicoVinculo.push({
            dataInicio: dataVigencia,
            vinculo,
            vinculoAnterior: vincAnterior
        });
        historicoVinculo.sort((a, b) => (a.dataInicio || "").localeCompare(b.dataInicio || ""));
    }

    await update(ref(db, `${DB_PATHS.funcionarios}/${funcId}`), {
        nome,
        matricula,
        categoria,
        equipes: marcadas,
        vinculo,
        historicoVinculo
    });

    const infoMat = matricula ? ` [Mat.: ${matricula}]` : "";
    await registrarAuditoria({
        acao: "INTEGRANTE_ATUALIZADO",
        detalhes: `Cadastro atualizado: ${nome}${infoMat} (${marcadas.join(", ")} / ${vinculo})`,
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
        periodoId: obterPeriodoPorData(estado.periodos, data, estado.configuracoes?.periodoAtivoId || ""),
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
        const ativoId = obterPeriodoPorData(estado.periodos, obterDataLocalIso(), estado.configuracoes?.periodoAtivoId || "");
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

        const ocultosMap = estado.configuracoes?.quadrosOcultos || {};
        const htmlFixas = fixas.map((nome) => {
            const norm = normalizarTexto(nome);
            const oculto = Boolean(ocultosMap[norm]);
            return `
            <div class="card-config-item">
                <span><strong>${escaparHtml(nome)}</strong> <span style="font-size:0.72rem; color:var(--texto-suave);">${oculto ? "(Oculto)" : "(Visível)"}</span></span>
                <button type="button" class="btn-secundario-mini" data-acao="toggle-quadro" data-norm="${escaparHtml(norm)}">${oculto ? "Mostrar quadro" : "Ocultar quadro"}</button>
            </div>
        `;
        }).join("");

        const htmlExtras = extras.map(([id, val]) => {
            const nome = typeof val === "string" ? val : (val?.nome || "");
            if (!nome || fixas.includes(nome)) return "";
            const norm = normalizarTexto(nome);
            const oculto = Boolean(ocultosMap[norm]);
            return `
                <div class="card-config-item">
                    <span><strong>${escaparHtml(nome)}</strong> <span style="font-size:0.72rem; color:var(--texto-suave);">${oculto ? "(Oculto)" : "(Visível)"}</span></span>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn-secundario-mini" data-acao="toggle-quadro" data-norm="${escaparHtml(norm)}">${oculto ? "Mostrar" : "Ocultar"}</button>
                        <button type="button" class="btn-del" data-acao="excluir-categoria" data-id="${id}">Remover</button>
                    </div>
                </div>
            `;
        }).join("");

        listaCat.innerHTML = htmlFixas + htmlExtras;
    }

    const metasCfg = obterMetasConfig(estado);
    const setVal = (id, v) => {
        const el = document.getElementById(id);
        if (el && document.activeElement !== el) el.value = String(v);
    };
    setVal("metaBolHorasSem", metasCfg.bolsista.horasSemana);
    setVal("metaBolDiasSem", metasCfg.bolsista.diasSemana);
    setVal("metaBolHorasDia", metasCfg.bolsista.horasDiaMin);
    setVal("metaVolHorasSem", metasCfg.voluntario.horasSemana);
    setVal("metaVolDiasSem", metasCfg.voluntario.diasSemana);
    setVal("metaVolHorasDia", metasCfg.voluntario.horasDiaMin);
    setVal("metaEstHorasSem", metasCfg.estagio.horasSemana);
    setVal("metaEstDiasSem", metasCfg.estagio.diasSemana);
    setVal("metaEstHorasDia", metasCfg.estagio.horasDiaMin);
    const setDias = (prefix, arr) => {
        const setD = new Set(Array.isArray(arr) ? arr.map(Number) : []);
        document.querySelectorAll(`input[data-meta-dia="${prefix}"]`).forEach((el) => {
            el.checked = setD.has(Number(el.value));
        });
    };
    setDias("bolsista", metasCfg.bolsista.diasRegulares);
    setDias("voluntario", metasCfg.voluntario.diasRegulares);
    setDias("estagio", metasCfg.estagio.diasRegulares);
    renderizarDiasSemFuncAdmin(estado);
}

let mesDsfAtual = "";
let dataDsfSelecionada = "";
const datasDsfSelecionadas = new Set();

function obterMesDsfAtual() {
    if (!mesDsfAtual) mesDsfAtual = obterDataLocalIso().slice(0, 7);
    return mesDsfAtual;
}

function selecionarDataDsf(dataIso, estado) {
    dataDsfSelecionada = dataIso;
    const inpData = document.getElementById("dsfDataInput");
    const selTipo = document.getElementById("dsfTipoSelect");
    const inpMotivo = document.getElementById("dsfMotivoInput");
    const btnRem = document.getElementById("btnDsfRemover");
    const info = estado?.configuracoes?.diasSemFuncionamento?.[dataIso] || null;
    if (inpData) inpData.value = dataIso;
    if (info) {
        if (selTipo) selTipo.value = info.tipo || "Feriado";
        if (inpMotivo) inpMotivo.value = info.motivo || "";
        if (btnRem) btnRem.style.display = "inline-flex";
    } else {
        if (inpMotivo) inpMotivo.value = "";
        if (btnRem) btnRem.style.display = "none";
    }
    renderizarDiasSemFuncAdmin(estado);
}

function renderizarDiasSemFuncAdmin(estado) {
    const grid = document.getElementById("dsfCalendarioGrid");
    const titulo = document.getElementById("dsfMesTitulo");
    const lista = document.getElementById("listaDiasSemFunc");
    if (!grid || !titulo || !lista) return;

    const mesIso = obterMesDsfAtual();
    const [ano, mes] = mesIso.split("-").map(Number);
    const nomesMes = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    titulo.textContent = `${nomesMes[mes - 1]} / ${ano}`;

    const mapa = estado?.configuracoes?.diasSemFuncionamento || {};
    const primDow = new Date(ano, mes - 1, 1).getDay();
    const totalDias = new Date(ano, mes, 0).getDate();

    let cells = "";
    for (let i = 0; i < primDow; i++) {
        cells += `<span class="dsf-dia-vazio"></span>`;
    }
    for (let d = 1; d <= totalDias; d++) {
        const dIso = `${ano}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const dow = new Date(ano, mes - 1, d).getDay();
        const marcado = mapa[dIso];
        const cls = [
            "dsf-dia-btn",
            (dow === 0 || dow === 6) ? "fds" : "",
            marcado ? "marcado" : "",
            (datasDsfSelecionadas.has(dIso) || dataDsfSelecionada === dIso) ? "selecionado" : ""
        ].filter(Boolean).join(" ");
        const tip = marcado ? `${marcado.tipo || "Sem funcionamento"}: ${marcado.motivo || ""}` : `Marcar ${formatarDataBr(dIso)}`;
        cells += `<button type="button" class="${cls}" data-dsf-data="${dIso}" title="${escaparHtml(tip)}">${d}</button>`;
    }
    grid.innerHTML = cells;
    const selInfo = document.getElementById("dsfSelecaoInfo");
    const btnSalvar = document.getElementById("btnDsfSalvar");
    const btnLimpar = document.getElementById("btnDsfLimparSel");
    const btnRem = document.getElementById("btnDsfRemover");
    const qtdSel = datasDsfSelecionadas.size;
    if (selInfo) {
        selInfo.textContent = qtdSel > 0
            ? `${qtdSel} dia(s) selecionado(s) no calendário.`
            : "Clique em um ou mais dias no calendário ou use De / Até.";
    }
    if (btnSalvar) {
        btnSalvar.textContent = qtdSel > 1 ? `Marcar ${qtdSel} dias` : "Marcar dia sem funcionamento";
    }
    if (btnLimpar) btnLimpar.style.display = qtdSel > 0 ? "inline-flex" : "none";
    const algumMarcado = Array.from(datasDsfSelecionadas).some((d) => Boolean(mapa[d]));
    if (btnRem) {
        btnRem.style.display = (algumMarcado || (dataDsfSelecionada && mapa[dataDsfSelecionada])) ? "inline-flex" : "none";
        btnRem.textContent = qtdSel > 1 && algumMarcado ? "Remover selecionados" : "Remover marcação";
    }

    const marcados = Object.entries(mapa)
        .filter(([, v]) => v && (v.motivo || v.tipo))
        .sort(([a], [b]) => a.localeCompare(b));

    const ehDiaSeguinteIso = (aIso, bIso) => {
        const [a, m, d] = aIso.split("-").map(Number);
        const dt = new Date(a, m - 1, d + 1);
        const prox = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        return prox === bIso;
    };

    const grupos = [];
    marcados.forEach(([dIso, info]) => {
        const tipo = String(info.tipo || "Sem expediente").trim();
        const motivo = String(info.motivo || "").trim();
        const ult = grupos[grupos.length - 1];
        if (ult && ult.tipo === tipo && ult.motivo === motivo && ehDiaSeguinteIso(ult.fim, dIso)) {
            ult.fim = dIso;
            ult.qtd += 1;
        } else {
            grupos.push({ inicio: dIso, fim: dIso, tipo, motivo, qtd: 1 });
        }
    });
    grupos.reverse();

    if (grupos.length === 0) {
        lista.innerHTML = `<div class="dsf-vazio">Nenhum dia sem funcionamento marcado ainda.</div>`;
    } else {
        lista.innerHTML = grupos.map((g) => {
            const tituloData = g.inicio === g.fim
                ? formatarDataBr(g.inicio)
                : `${formatarDataBr(g.inicio)} a ${formatarDataBr(g.fim)} (${g.qtd} dias)`;
            return `
            <div class="dsf-item">
                <div class="dsf-item-meta">
                    <strong>${tituloData} · ${escaparHtml(g.tipo)}</strong>
                    <span>${escaparHtml(g.motivo)}</span>
                </div>
                <div class="dsf-item-acoes">
                    <button type="button" class="dsf-acao-btn" data-dsf-edit-ini="${g.inicio}" data-dsf-edit-fim="${g.fim}">Editar</button>
                    <button type="button" class="dsf-acao-btn dsf-acao-rem" data-dsf-rem-ini="${g.inicio}" data-dsf-rem-fim="${g.fim}">Remover</button>
                </div>
            </div>`;
        }).join("");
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
    const jaTemAtivo = Boolean(obterEstadoAtual().configuracoes?.periodoAtivoId);
    if (!jaTemAtivo) {
        await update(ref(db, DB_PATHS.configuracoes), { periodoAtivoId: novoRef.key });
    }

    document.getElementById("novoPeriodoNome").value = "";
    await registrarAuditoria({
        acao: "PERIODO_CRIADO",
        detalhes: `Período criado${jaTemAtivo ? "" : " e ativado"}: ${nome} (${dataInicio} a ${dataFim})`,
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
    if (obterEstadoAtual().configuracoes?.periodoAtivoId === periodoId) {
        await update(ref(db, DB_PATHS.configuracoes), { periodoAtivoId: "" });
    }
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
        payload.senhaSeguranca = null;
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

// ==========================================
// 6. RELATÓRIO CONSOLIDADO DO PERÍODO (PDF HORIZONTAL)
// ==========================================
const NOMES_MESES_REL = {
    "01": "Janeiro", "02": "Fevereiro", "03": "Março", "04": "Abril",
    "05": "Maio", "06": "Junho", "07": "Julho", "08": "Agosto",
    "09": "Setembro", "10": "Outubro", "11": "Novembro", "12": "Dezembro"
};
const DIAS_SEM_CURTO = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];

function obterDiaSemanaCurto(dataIso) {
    const dt = new Date(`${dataIso}T12:00:00`);
    return Number.isNaN(dt.getTime()) ? "" : (DIAS_SEM_CURTO[dt.getDay()] || "");
}

function exportarBackupJsonAdmin(estado) {
    const agora = new Date();
    const dataStr = obterDataLocalIso();
    const horaStr = `${String(agora.getHours()).padStart(2, "0")}${String(agora.getMinutes()).padStart(2, "0")}`;
    const payload = {
        sistema: "HOLOC Ponto UFMA",
        exportadoEm: agora.toISOString(),
        dados: {
            funcionarios: estado.funcionarios || {},
            registros: estado.registros || {},
            periodos: estado.periodos || {},
            categorias: estado.categorias || {},
            conquistasPersonalizadas: estado.conquistasPersonalizadas || {},
            configuracoes: estado.configuracoes || {}
        }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `holoc-ponto-backup-${dataStr}-${horaStr}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function abrirModalExportarPdfFrequencia(estado) {
    document.getElementById("modalExportarPdfFrequencia")?.remove();

    const hojeIso = obterDataLocalIso();
    const ativoId = obterPeriodoPorData(estado.periodos, hojeIso, estado.configuracoes?.periodoAtivoId || "");
    const periodos = Object.entries(estado.periodos || {})
        .map(([id, p]) => ({ id, ...p }))
        .sort((a, b) => (b.dataInicio || "").localeCompare(a.dataInicio || ""));
    const equipes = obterListaCategorias(estado);

    const optPeriodos = periodos.map((p) => {
        const sel = p.id === ativoId ? " selected" : "";
        const tag = p.id === ativoId ? " (Ativo)" : "";
        return `<option value="${escaparHtml(p.id)}"${sel}>${escaparHtml((p.nome || p.id) + tag)}</option>`;
    }).join("") + `<option value="__TODOS__">Todos os períodos acumulados</option>`;

    const optEquipes = `<option value="__TODAS__">Todas as equipes</option>` +
        equipes.map((eq) => `<option value="${escaparHtml(eq)}">${escaparHtml(eq)}</option>`).join("");

    const overlay = document.createElement("div");
    overlay.id = "modalExportarPdfFrequencia";
    overlay.className = "modal-pdf-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.innerHTML = `
        <div class="modal-pdf-caixa">
            <div class="modal-pdf-header">
                <h3>Exportar Frequência (PDF Horizontal)</h3>
                <button type="button" class="modal-conq-fechar" id="btnFecharModalPdf" aria-label="Fechar">✕</button>
            </div>
            <div class="modal-pdf-campos">
                <div class="campo-grupo">
                    <label for="modalRelPeriodoSelect">Período</label>
                    <select id="modalRelPeriodoSelect">${optPeriodos}</select>
                </div>
                <div class="campo-grupo">
                    <label for="modalRelEquipeSelect">Equipe</label>
                    <select id="modalRelEquipeSelect">${optEquipes}</select>
                </div>
            </div>
            <div class="modal-pdf-acoes">
                <button type="button" class="btn-secundario-mini" id="btnCancelarModalPdf">Cancelar</button>
                <button type="button" class="btn-admin-primary" id="btnConfirmarExportarPdf">Gerar PDF</button>
            </div>
        </div>
    `;

    const fechar = () => overlay.remove();
    overlay.addEventListener("click", (ev) => {
        if (ev.target === overlay) fechar();
    });
    document.body.appendChild(overlay);
    overlay.querySelector("#btnFecharModalPdf")?.addEventListener("click", fechar);
    overlay.querySelector("#btnCancelarModalPdf")?.addEventListener("click", fechar);
    overlay.querySelector("#btnConfirmarExportarPdf")?.addEventListener("click", () => {
        const periodoSel = overlay.querySelector("#modalRelPeriodoSelect")?.value || "__TODOS__";
        const equipeSel = overlay.querySelector("#modalRelEquipeSelect")?.value || "__TODAS__";
        fechar();
        gerarRelatorioFrequenciaPeriodoPdf(estado, periodoSel, equipeSel);
    });
}

function gerarRelatorioFrequenciaPeriodoPdf(estado, periodoIdArg, equipeFiltroArg) {
    const periodoId = periodoIdArg || "__TODOS__";
    const equipeFiltro = equipeFiltroArg || "__TODAS__";
    const periodoObj = periodoId !== "__TODOS__" ? estado.periodos?.[periodoId] : null;

    const registros = Object.values(estado.registros || {}).filter((r) => {
        if (!r || !r.data || !r.funcionarioId || !r.horaEntrada) return false;
        if (!periodoObj) return true;
        const porId = r.periodoId === periodoId;
        const porIntervalo = Boolean(
            periodoObj.dataInicio && periodoObj.dataFim &&
            r.data >= periodoObj.dataInicio && r.data <= periodoObj.dataFim
        );
        return porId || porIntervalo;
    });

    if (registros.length === 0) {
        alert("Nenhum registro encontrado para o período selecionado.");
        return;
    }

    // Coleta todas as datas com atividade agrupadas por mês (AAAA-MM)
    const datasPorMes = new Map();
    registros.forEach((r) => {
        const mesChave = r.data.slice(0, 7);
        if (!datasPorMes.has(mesChave)) datasPorMes.set(mesChave, new Set());
        datasPorMes.get(mesChave).add(r.data);
    });
    const mesesOrdenados = Array.from(datasPorMes.keys()).sort();

    // Indexa minutos por (integrante + equipe + dia) para separar horas exatas de cada equipe
    const minutosPorFuncEqDia = new Map();
    registros.forEach((r) => {
        if (!r.horaSaida) return;
        const mins = calcularMinutosRegistro(r);
        const eqNorm = normalizarTexto(r.categoria || estado.funcionarios?.[r.funcionarioId]?.categoria || "Extensão");
        const chave = `${r.funcionarioId}__${eqNorm}__${r.data}`;
        minutosPorFuncEqDia.set(chave, (minutosPorFuncEqDia.get(chave) || 0) + mins);
    });

    // Mapa de quem teve registros em cada equipe dentro do período (inclui quem já saiu da equipe)
    const idsComRegistroPorEquipe = new Map();
    registros.forEach((r) => {
        if (!r.funcionarioId) return;
        const eqNorm = normalizarTexto(r.categoria || estado.funcionarios?.[r.funcionarioId]?.categoria || "Extensão");
        if (!idsComRegistroPorEquipe.has(eqNorm)) idsComRegistroPorEquipe.set(eqNorm, new Set());
        idsComRegistroPorEquipe.get(eqNorm).add(r.funcionarioId);
    });

    const todosFuncs = Object.entries(estado.funcionarios || {})
        .map(([id, f]) => ({ id, ...f }))
        .filter((f) => {
            const ativo = f.ativo !== false;
            const eqsAtuaisNorm = obterEquipesIntegrante(f).map((e) => normalizarTexto(e));
            if (equipeFiltro === "__TODAS__") {
                return ativo || registros.some((r) => r.funcionarioId === f.id);
            }
            const filtroNorm = normalizarTexto(equipeFiltro);
            const estaNaEquipe = ativo && eqsAtuaisNorm.includes(filtroNorm);
            const teveRegistroNaEquipe = Boolean(idsComRegistroPorEquipe.get(filtroNorm)?.has(f.id));
            return estaNaEquipe || teveRegistroNaEquipe;
        })
        .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));

    if (todosFuncs.length === 0) {
        alert("Nenhum integrante ativo encontrado para a equipe selecionada.");
        return;
    }

    const equipesUnicas = equipeFiltro !== "__TODAS__"
        ? [equipeFiltro]
        : Array.from(new Set(todosFuncs.flatMap((f) => obterEquipesIntegrante(f))));
    const tituloPeriodo = periodoObj ? periodoObj.nome : "Todos os Períodos";
    const intervaloTexto = periodoObj
        ? `${formatarDataBr(periodoObj.dataInicio)} a ${formatarDataBr(periodoObj.dataFim)}`
        : "Histórico completo acumulado";

    const diasSemFuncMap = estado.configuracoes?.diasSemFuncionamento || {};
    const siglaTipoDsf = (tipo) => {
        const t = normalizarTexto(tipo || "");
        if (t.includes("feriado")) return "FER";
        if (t.includes("recesso")) return "REC";
        if (t.includes("manut")) return "MAN";
        return "—";
    };

    // Inclui também meses que tenham dias sem funcionamento dentro do período
    const mesesComDsf = new Set(mesesOrdenados);
    Object.keys(diasSemFuncMap).forEach((dIso) => {
        if (!dIso || dIso.length < 7) return;
        if (periodoObj?.dataInicio && dIso < periodoObj.dataInicio) return;
        if (periodoObj?.dataFim && dIso > periodoObj.dataFim) return;
        mesesComDsf.add(dIso.slice(0, 7));
    });
    const mesesFinais = Array.from(mesesComDsf).sort();

    let secoesMesHtml = "";
    mesesFinais.forEach((mesChave) => {
        const [ano, mes] = mesChave.split("-");
        const nomeMes = `${NOMES_MESES_REL[mes] || mes} / ${ano}`;
        const datasBaseMes = new Set(datasPorMes.get(mesChave) || []);
        const dsfDoMes = Object.keys(diasSemFuncMap)
            .filter((dIso) => dIso.startsWith(`${mesChave}-`) &&
                (!periodoObj?.dataInicio || dIso >= periodoObj.dataInicio) &&
                (!periodoObj?.dataFim || dIso <= periodoObj.dataFim))
            .sort();
        dsfDoMes.forEach((dIso) => datasBaseMes.add(dIso));

        equipesUnicas.forEach((nomeEq) => {
            const normEq = normalizarTexto(nomeEq);
            const membrosEq = todosFuncs.filter((f) => {
                const eqsAtuaisNorm = obterEquipesIntegrante(f).map((e) => normalizarTexto(e));
                const estaAgora = f.ativo !== false && eqsAtuaisNorm.includes(normEq);
                const teveRegistro = Boolean(idsComRegistroPorEquipe.get(normEq)?.has(f.id));
                return estaAgora || teveRegistro;
            });
            if (membrosEq.length === 0) return;

            // Filtra dias por equipe: mantém apenas dias em que >= 1 integrante daquela equipe foi
            // OU dias marcados pela gerência em diasSemFuncionamento (exibidos como neutros).
            const datasMesEq = Array.from(datasBaseMes)
                .filter((d) => Boolean(diasSemFuncMap[d]) || membrosEq.some((m) => (minutosPorFuncEqDia.get(`${m.id}__${normEq}__${d}`) || 0) > 0))
                .sort();
            if (datasMesEq.length === 0) return;

            const clsEq = normEq === "pesquisa" ? "pesquisa" : normEq === "extensao" ? "extensao" : "outros";

            const cabecalhosDias = datasMesEq.map((d) => {
                const diaMes = `${d.slice(8, 10)}/${d.slice(5, 7)}`;
                const clsDsf = diasSemFuncMap[d] ? ` class="th-dsf"` : "";
                return `<th${clsDsf}><span class="dia-sem">${obterDiaSemanaCurto(d)}</span><span class="dia-dt">${diaMes}</span></th>`;
            }).join("");

            const linhas = membrosEq.map((m) => {
                let minsMes = 0;
                const celulas = datasMesEq.map((d) => {
                    const mins = minutosPorFuncEqDia.get(`${m.id}__${normEq}__${d}`) || 0;
                    minsMes += mins;
                    const dsf = diasSemFuncMap[d];
                    if (dsf && mins === 0) {
                        const sig = siglaTipoDsf(dsf.tipo);
                        return `<td class="td-dsf"><span class="q-pres neutro" title="${escaparHtml(`${dsf.tipo}: ${dsf.motivo}`)}">${sig}</span></td>`;
                    }
                    const presente = mins > 0;
                    return `<td><span class="q-pres ${presente ? "verde" : "vermelho"}">${presente ? "P" : "F"}</span></td>`;
                }).join("");

                const eqsAtuaisNorm = obterEquipesIntegrante(m).map((e) => normalizarTexto(e));
                const saiuDesta = m.ativo === false || !eqsAtuaisNorm.includes(normEq);
                const tagSaida = saiuDesta
                    ? (m.ativo === false
                        ? ` <span style="font-size:6.8pt; color:#b91c1c; font-weight:700;">(Arquivado)</span>`
                        : ` <span style="font-size:6.8pt; color:#b45309; font-weight:700;">(Saiu desta equipe)</span>`)
                    : "";

                return `
                    <tr>
                        <td class="col-nome">${escaparHtml(m.nome)}${tagSaida}</td>
                        ${celulas}
                        <td class="col-total">${escaparHtml(formatarMinutosEmHoras(minsMes))}</td>
                    </tr>
                `;
            }).join("");

            const dsfRodapeItens = datasMesEq
                .filter((d) => Boolean(diasSemFuncMap[d]))
                .map((d) => {
                    const info = diasSemFuncMap[d];
                    const diaMes = `${d.slice(8, 10)}/${d.slice(5, 7)}`;
                    return `<span><strong>${diaMes} (${siglaTipoDsf(info.tipo)})</strong> · ${escaparHtml(info.tipo || "Sem expediente")}${info.motivo ? ` — ${escaparHtml(info.motivo)}` : ""}</span>`;
                });
            const rodapeDsfHtml = dsfRodapeItens.length > 0
                ? `<div class="rodape-dsf"><strong>Dias sem funcionamento:</strong> ${dsfRodapeItens.join(" &nbsp;|&nbsp; ")}</div>`
                : "";

            secoesMesHtml += `
                <section class="bloco-mes-equipe">
                    <div class="eq-header ${clsEq}">
                        <strong>${escaparHtml(nomeEq)} — ${escaparHtml(nomeMes)}</strong>
                        <span>${membrosEq.length} integrante(s)</span>
                    </div>
                    <table class="tbl-freq">
                        <thead>
                            <tr>
                                <th class="col-nome">Nome Completo</th>
                                ${cabecalhosDias}
                                <th class="col-total">Subtotal</th>
                            </tr>
                        </thead>
                        <tbody>${linhas}</tbody>
                    </table>
                    ${rodapeDsfHtml}
                </section>
            `;
        });
    });

    // Página final: Resumo Geral do Período (sem contagem dupla de horários sobrepostos)
    const linhasResumo = todosFuncs.map((m) => {
        const regsM = registros.filter((r) => {
            if (r.funcionarioId !== m.id || !r.horaSaida) return false;
            if (equipeFiltro === "__TODAS__") return true;
            return normalizarTexto(r.categoria || m.categoria || "Extensão") === normalizarTexto(equipeFiltro);
        });
        const { totalMinutos: totalMins, minutosPorDia: mapDias } = calcularMinutosSemSobreposicao(regsM);
        let diasValidos = 0;
        mapDias.forEach((mins) => {
            if (mins >= 180) diasValidos += 1;
        });
        const eqsAtuaisNorm = obterEquipesIntegrante(m).map((e) => normalizarTexto(e));
        const saiuFiltro = equipeFiltro !== "__TODAS__" && (m.ativo === false || !eqsAtuaisNorm.includes(normalizarTexto(equipeFiltro)));
        const tagResumo = m.ativo === false
            ? ` <span style="font-size:6.8pt; color:#b91c1c; font-weight:700;">(Arquivado)</span>`
            : saiuFiltro
                ? ` <span style="font-size:6.8pt; color:#b45309; font-weight:700;">(Saiu desta equipe)</span>`
                : "";
        const eqRotulo = equipeFiltro === "__TODAS__"
            ? obterEquipesIntegrante(m).join(" / ")
            : equipeFiltro;
        return `
            <tr>
                <td class="col-nome">${escaparHtml(m.nome)}${tagResumo}</td>
                <td>${escaparHtml(eqRotulo)}</td>
                <td>${diasValidos}</td>
                <td>${regsM.length}</td>
                <td class="col-total">${escaparHtml(formatarMinutosEmHoras(totalMins))}</td>
            </tr>
        `;
    }).join("");

    const nomeCoord = escaparHtml(estado.configuracoes?.assinaturaCoord?.trim() || "Coordenação do HOLOC / UFMA");
    const cargoCoord = escaparHtml(estado.configuracoes?.cargoCoord?.trim() || "Laboratório de Hospitalidade e Lazer · DETUH / UFMA");
    const logoUrl = new URL("./imagens/logo.svg", window.location.href).href;

    const htmlDoc = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Frequência do Período — ${escaparHtml(tituloPeriodo)}</title>
<style>
  @page { size: A4 landscape; margin: 11mm 11mm 13mm 11mm; }
  *, *::before, *::after { box-sizing: border-box; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; color-adjust: exact !important; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; font-size: 9pt; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  .cabecalho { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f3d3e; padding-bottom: 8px; margin-bottom: 12px; }
  .cab-esq { display: flex; align-items: center; gap: 10px; }
  .logo-badge { background: #0f172a; padding: 5px 8px; border-radius: 5px; display: inline-flex; align-items: center; }
  .logo-badge img { height: 34px; width: auto; display: block; }
  h1 { font-size: 14pt; color: #0f3d3e; margin: 0; }
  .sub { font-size: 8.5pt; color: #475569; margin: 2px 0 0 0; }
  .legenda { display: flex; gap: 12px; font-size: 8.5pt; color: #334155; }
  .leg-i { display: inline-flex; align-items: center; gap: 4px; }
  .leg-q { width: 11px; height: 11px; border-radius: 2px; display: inline-block; }
  .leg-q.verde { background: #16a34a; border: 1px solid #15803d; }
  .leg-q.vermelho { background: #dc2626; border: 1px solid #b91c1c; }
  .leg-q.neutro { background: #e2e8f0; border: 1px solid #94a3b8; }
  .bloco-mes-equipe { margin-bottom: 14px; page-break-after: always; break-after: page; }
  .eq-header { display: flex; justify-content: space-between; padding: 6px 10px; border-radius: 4px 4px 0 0; font-size: 10pt; border: 1px solid #cbd5e1; border-bottom: none; }
  .eq-header.extensao { background: #fffbeb; border-color: #fcd34d; color: #92400e; }
  .eq-header.pesquisa { background: #f0fdfa; border-color: #5eead4; color: #115e59; }
  .eq-header.outros { background: #f1f5f9; border-color: #cbd5e1; color: #334155; }
  table.tbl-freq { width: 100%; border-collapse: collapse; table-layout: fixed; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  table.tbl-freq th, table.tbl-freq td { border: 1px solid #cbd5e1; padding: 4px 2px; text-align: center; vertical-align: middle; font-size: 8pt; }
  table.tbl-freq th { background: #f1f5f9; font-weight: 700; }
  table.tbl-freq th.col-nome, table.tbl-freq td.col-nome { width: 205px; text-align: left; padding: 4px 7px; font-weight: 600; font-size: 8pt; overflow-wrap: break-word; }
  table.tbl-freq th.col-total, table.tbl-freq td.col-total { width: 72px; font-weight: 700; background: #f8fafc; color: #0f3d3e; }
  .dia-sem { display: block; font-size: 7pt; color: #334155; }
  .dia-dt { display: block; font-size: 7pt; font-weight: 400; color: #475569; }
  .th-dsf { background: #e2e8f0 !important; color: #475569 !important; }
  .td-dsf { background: #f1f5f9 !important; }
  .q-pres { display: inline-flex; align-items: center; justify-content: center; min-width: 19px; height: 17px; padding: 0 3px; border-radius: 3px; font-weight: 800; font-size: 7.2pt; color: #fff; }
  .q-pres.verde { background: #16a34a; border: 1px solid #15803d; color: #ffffff; }
  .q-pres.vermelho { background: #dc2626; border: 1px solid #b91c1c; color: #ffffff; }
  .q-pres.neutro { background: #e2e8f0; border: 1px solid #94a3b8; color: #475569; font-size: 6.2pt; }
  .rodape-dsf { margin-top: 6px; padding: 5px 9px; background: #f8fafc; border: 1px solid #cbd5e1; border-left: 3px solid #64748b; border-radius: 3px; font-size: 7.5pt; color: #334155; }
  @media print {
    .q-pres.verde { color: #15803d !important; background: #dcfce7 !important; border: 1.2px solid #16a34a !important; }
    .q-pres.vermelho { color: #b91c1c !important; background: #fee2e2 !important; border: 1.2px solid #dc2626 !important; }
    .q-pres.neutro { color: #475569 !important; background: #e2e8f0 !important; border: 1px solid #94a3b8 !important; }
  }
  .assinatura { margin-top: 28px; display: flex; justify-content: space-between; align-items: flex-end; }
  .traco { width: 270px; border-top: 1px solid #111827; margin-bottom: 4px; }
  .acoes-tela { margin-bottom: 12px; display: flex; justify-content: flex-end; gap: 8px; }
  .acoes-tela button { background: #0f3d3e; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; }
  @media print { .acoes-tela { display: none !important; } }
</style>
</head>
<body>
  <div class="acoes-tela">
    <button type="button" id="btnImprimirFreqPdf">Imprimir / Salvar como PDF</button>
  </div>
  <header class="cabecalho">
    <div class="cab-esq">
      <span class="logo-badge"><img src="${logoUrl}" alt="HOLOC"></span>
      <div>
        <h1>Frequência do Período — ${escaparHtml(tituloPeriodo)}</h1>
        <p class="sub">Laboratório de Hospitalidade e Lazer (HOLOC) · DETUH / UFMA · ${escaparHtml(intervaloTexto)}</p>
      </div>
    </div>
    <div class="legenda">
      <span class="leg-i"><i class="leg-q verde"></i> Presente (P)</span>
      <span class="leg-i"><i class="leg-q vermelho"></i> Ausente (F)</span>
      <span class="leg-i"><i class="leg-q neutro"></i> Sem funcionamento</span>
    </div>
  </header>

  ${secoesMesHtml}

  <section>
    <div class="eq-header outros">
      <strong>Resumo Geral do Período — ${escaparHtml(tituloPeriodo)}</strong>
      <span>${todosFuncs.length} integrante(s)</span>
    </div>
    <table class="tbl-freq">
      <thead>
        <tr>
          <th class="col-nome">Nome Completo</th>
          <th>Equipe</th>
          <th>Dias Válidos (≥ 3h)</th>
          <th>Turnos Concluídos</th>
          <th class="col-total">Total de Horas</th>
        </tr>
      </thead>
      <tbody>${linhasResumo}</tbody>
    </table>
    <div class="assinatura">
      <div style="font-size:8pt; color:#475569;">Emitido em São Luís – MA, ${escaparHtml(formatarDataExtensoBr(new Date()))}.</div>
      <div style="text-align:center;">
        <div class="traco"></div>
        <strong>${nomeCoord}</strong><br>
        <span style="font-size:8pt; color:#475569;">${cargoCoord}</span>
      </div>
    </div>
  </section>
</body>
</html>`;

    const janela = window.open("", "_blank");
    if (!janela) {
        alert("O navegador bloqueou a janela do relatório. Permita pop-ups para este site e tente novamente.");
        return;
    }
    janela.document.open();
    janela.document.write(htmlDoc);
    janela.document.close();
    janela.document.getElementById("btnImprimirFreqPdf")?.addEventListener("click", () => {
        janela.focus();
        janela.print();
    });
}

// ==========================================
// 7. ABA CONQUISTAS E RARIDADE (ADMIN)
// ==========================================
let filtroTipoConqAdmin = "todas";
let buscaConqAdmin = "";
let mesConqAdmin = "";

function renderizarConquistasAdmin(estado) {
    const container = document.getElementById("adminConquistasContainer");
    if (!container) return;

    const mesAtualIso = obterDataLocalIso().slice(0, 7);
    const mesesDisponiveisSet = new Set([mesAtualIso]);
    Object.values(estado.registros || {}).forEach((r) => {
        if (r?.data && r.data.length >= 7) mesesDisponiveisSet.add(r.data.slice(0, 7));
    });
    const mesesDisponiveis = Array.from(mesesDisponiveisSet).sort().reverse();
    const mesRef = mesConqAdmin && mesesDisponiveisSet.has(mesConqAdmin) ? mesConqAdmin : "";
    const stats = mesRef
        ? calcularEstatisticasConquistas(estado, mesRef, { modoRendimento: true })
        : calcularEstatisticasConquistas(estado);
    const termo = normalizarTexto(buscaConqAdmin);

    const ativosOrdenados = Object.entries(estado.funcionarios || {})
        .map(([id, f]) => ({ id, ...f }))
        .filter((f) => f && f.ativo !== false)
        .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));

    const filtradas = stats.lista.filter((c) => {
        if (filtroTipoConqAdmin === "ninguem") {
            if (c.fixaInalcancavel || c.quantidade > 0) return false;
        } else if (filtroTipoConqAdmin !== "todas" && c.tipo !== filtroTipoConqAdmin) {
            return false;
        }
        if (termo) {
            const matchConq = normalizarTexto(c.nome).includes(termo) ||
                normalizarTexto(c.tooltip).includes(termo) ||
                normalizarTexto(c.tier.nome).includes(termo);
            const matchGanhador = c.ganhadores.some((g) => normalizarTexto(g.nome).includes(termo));
            if (!matchConq && !matchGanhador) return false;
        }
        return true;
    });

    const cardsHtml = filtradas.length === 0
        ? `<p class="texto-ajuda-admin" style="padding:14px 0;">Nenhuma conquista encontrada para os filtros aplicados.</p>`
        : filtradas.map((c) => {
            const barraCor = `var(--rar-${c.tier.id}, #94a3b8)`;
            const largura = c.totalAtivos > 0 ? Math.min(100, c.percentual) : 0;

            let corpoExpandidoHtml = "";
            if (c.isCustom) {
                const idsAtuais = new Set(c.ganhadoresIds || []);
                const checkboxesEdit = ativosOrdenados.map((f) => `
                    <label class="conq-check-item">
                        <input type="checkbox" name="editConqGanh_${c.firebaseId}" value="${f.id}" ${idsAtuais.has(f.id) ? "checked" : ""}>
                        <span>${escaparHtml(f.nome)}</span>
                    </label>
                `).join("");
                corpoExpandidoHtml = `
                    <strong>Ganhadores (${c.quantidade}) — marque/desmarque e salve:</strong>
                    <div class="conq-check-grid" style="margin-top:8px;">${checkboxesEdit}</div>
                    <div style="display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;">
                        <button type="button" class="btn-reativar" data-conq-salvar="${c.firebaseId}">Salvar ganhadores</button>
                        <button type="button" class="btn-del" data-conq-excluir="${c.firebaseId}" data-conq-nome="${escaparHtml(c.nome)}">Excluir conquista</button>
                    </div>
                `;
            } else {
                const listaGanhadoresHtml = c.ganhadores.length === 0
                    ? `<p class="texto-ajuda-admin" style="margin:6px 0 0;">Nenhum integrante ativo alcançou ainda.</p>`
                    : `<ul class="conq-ganhadores-lista">${c.ganhadores.map((g) => `<li>${escaparHtml(g.nome)}</li>`).join("")}</ul>`;
                corpoExpandidoHtml = `
                    <strong>Quem conquistou (${c.quantidade}):</strong>
                    ${listaGanhadoresHtml}
                `;
            }

            return `
                <details class="conq-admin-card raridade-${c.tier.id}">
                    <summary class="conq-admin-summary">
                        <div class="conq-admin-esq">
                            <div class="conq-admin-meta">
                                <div class="conq-admin-titulo-linha">
                                    <span class="selo selo-tier-${c.tier.id}" tabindex="0" data-selo-nome="${escaparHtml(c.nome)}" data-selo-rar="${escaparHtml(c.tier.nome)}" data-selo-rar-id="${c.tier.id}" data-selo-desc="${escaparHtml(c.tooltip)}" data-selo-qtd="${c.quantidade} ${c.quantidade === 1 ? "pessoa" : "pessoas"} (${String(c.percentual.toFixed(1)).replace(".0", "")}%)" data-selo-extra="${escaparHtml(c.detalheExtra || "")}" data-selo-tipo="${escaparHtml(c.tipoRotulo || "")}"><i>${obterIconeSvgConquista(c)}</i><span>${escaparHtml(c.nome)}</span></span>
                                    <span class="conq-tier-pill raridade-${c.tier.id}">${escaparHtml(c.tier.nome)}</span>
                                    <span class="conq-tipo-pill">${escaparHtml(c.tipoRotulo)}</span>
                                </div>
                                <div class="conq-admin-frase">“${escaparHtml(c.tooltip)}”</div>
                                <div class="conq-admin-regra"><strong>Regra (Admin):</strong> ${escaparHtml(c.regraAdmin)}</div>
                            </div>
                        </div>
                        <div class="conq-admin-dir">
                            <div class="conq-admin-num">${c.quantidade} / ${c.totalAtivos}</div>
                            <div class="conq-admin-pct">${c.percentual.toFixed(1).replace(".0", "")}%</div>
                            <div class="conq-barra-bg">
                                <div class="conq-barra-fill" style="width:${largura}%; background:${barraCor};"></div>
                            </div>
                        </div>
                    </summary>
                    <div class="conq-admin-expandido">
                        ${corpoExpandidoHtml}
                    </div>
                </details>
            `;
        }).join("");

    const filtros = [
        ["todas", "Todas"],
        ["ninguem", `Ninguém ainda (${stats.qtdNinguem})`],
        ["evento", "Evento único / Inalcançável"],
        ["mensal", "Mensais"],
        ["periodo", "Período"]
    ];

    const checksNovoHtml = ativosOrdenados.map((f) => `
        <label class="conq-check-item">
            <input type="checkbox" name="novaConqGanhadores" value="${f.id}">
            <span>${escaparHtml(f.nome)}</span>
        </label>
    `).join("");

    container.innerHTML = `
        <div class="conq-resumo-grid">
            <div class="conq-resumo-card">
                <span class="conq-resumo-label">Integrantes ativos</span>
                <strong class="conq-resumo-valor">${stats.totalAtivos}</strong>
                <span class="conq-resumo-sub">Base de cálculo dinâmica</span>
            </div>
            <div class="conq-resumo-card">
                <span class="conq-resumo-label">Total de conquistas</span>
                <strong class="conq-resumo-valor">${stats.totalConquistas}</strong>
                <span class="conq-resumo-sub">Período: ${escaparHtml(stats.periodoAtivoNome)}</span>
            </div>
            <div class="conq-resumo-card conq-resumo-card-clicavel" data-conq-filtro="ninguem" title="Clique para filtrar apenas conquistas sem ganhadores">
                <span class="conq-resumo-label">Ninguém ainda (0%)</span>
                <strong class="conq-resumo-valor">${stats.qtdNinguem}</strong>
                <span class="conq-resumo-sub">Exceto Inalcançável, reiniciam por período</span>
            </div>
        </div>

        <details class="conq-criar-box" hidden style="display:none;">
            <summary class="conq-criar-summary">+ Criar Conquista Manual (ex.: Baú do Tesouro, Evento Especial)</summary>
            <form id="formNovaConquistaManual" class="conq-criar-form">
                <div class="conq-criar-campos">
                    <input type="text" id="novaConqNome" placeholder="Nome da conquista (ex.: Caçadores do Tesouro)" required maxlength="40">
                    <input type="text" id="novaConqIcone" placeholder="Ícone (ex.: ★, 🏆, ◆)" value="🏆" maxlength="4" style="max-width:110px;">
                    <input type="text" id="novaConqTooltip" placeholder="Frase misteriosa (tooltip estilo Steam)" required maxlength="90">
                    <input type="text" id="novaConqRegra" placeholder="Nota interna (visível só no Admin)" maxlength="120">
                    <select id="novaConqRaridade" class="conq-ciclo-select" title="Raridade fixa da conquista manual">
                        <option value="inalcancavel">Inalcançável (permanente)</option>
                        <option value="unica">Única</option>
                        <option value="eterna">Eterna (vitalícia)</option>
                        <option value="mitica">Mítica</option>
                        <option value="lendaria" selected>Lendária</option>
                        <option value="epica">Épica</option>
                        <option value="ultra_rara">Ultra-rara</option>
                        <option value="rara">Rara</option>
                        <option value="incomum">Incomum</option>
                        <option value="comum">Comum</option>
                    </select>
                </div>
                <label class="conq-check-perm">
                    <input type="checkbox" id="novaConqInalcancavel">
                    <span><strong>Inalcançável (permanente)</strong> — nunca reinicia na troca de período ou férias</span>
                </label>
                <div class="conq-check-bloco">
                    <span class="texto-ajuda-admin" style="display:block; margin-bottom:6px;">Selecione quem ganhou esta conquista:</span>
                    <div class="conq-check-grid">${checksNovoHtml}</div>
                </div>
                <div style="margin-top:10px;">
                    <button type="submit" class="btn-admin-primary">Salvar Conquista Manual</button>
                </div>
            </form>
        </details>

        <div class="conq-toolbar">
            <div class="conq-filtros-pills">
                ${filtros.map(([id, rot]) => `
                    <button type="button" class="conq-filtro-btn ${filtroTipoConqAdmin === id ? "ativo" : ""}" data-conq-filtro="${id}">${rot}</button>
                `).join("")}
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                <select id="adminMesConquistaSelect" class="conq-ciclo-select" title="Consultar mês/ciclo das conquistas">
                    <option value="">Ciclo ativo atual</option>
                    ${mesesDisponiveis.map((m) => {
                        const [ano, mm] = m.split("-");
                        const rot = `${mm}/${ano}`;
                        const sel = mesRef === m ? " selected" : "";
                        return `<option value="${escaparHtml(m)}"${sel}>Mês ${escaparHtml(rot)}</option>`;
                    }).join("")}
                </select>
                <input type="text" id="adminBuscaConquista" class="conq-busca-input" placeholder="Buscar conquista ou integrante..." value="${escaparHtml(buscaConqAdmin)}" autocomplete="off">
            </div>
        </div>

        <div class="conq-admin-lista">
            ${cardsHtml}
        </div>
    `;

    // Criar nova conquista manual
    document.getElementById("formNovaConquistaManual")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const nome = document.getElementById("novaConqNome")?.value.trim() || "";
        const icone = document.getElementById("novaConqIcone")?.value.trim() || "🏆";
        const tooltip = document.getElementById("novaConqTooltip")?.value.trim() || "";
        const regraAdmin = document.getElementById("novaConqRegra")?.value.trim() || "Atribuída manualmente pela coordenação.";
        const raridadeFixa = document.getElementById("novaConqRaridade")?.value || "lendaria";
        const inalcancavel = Boolean(document.getElementById("novaConqInalcancavel")?.checked) || raridadeFixa === "inalcancavel";
        const ganhadores = Array.from(container.querySelectorAll('input[name="novaConqGanhadores"]:checked')).map((el) => el.value);

        if (!nome || !tooltip) return;

        try {
            const st = obterEstadoAtual();
            const hojeIso = obterDataLocalIso();
            const mesIso = hojeIso.slice(0, 7);
            const periodoId = obterPeriodoPorData(st.periodos, hojeIso, st.configuracoes?.periodoAtivoId || "");
            const novoRef = push(ref(db, DB_PATHS.conquistasPersonalizadas));
            await set(novoRef, {
                nome,
                icone,
                tooltip,
                regraAdmin,
                inalcancavel,
                raridadeFixa,
                ganhadores,
                periodoId,
                mesIso,
                criadoEm: hojeIso
            });
            await registrarAuditoria({
                acao: "CONQUISTA_CRIADA",
                detalhes: `Conquista manual "${nome}" criada (${ganhadores.length} ganhador(es)${inalcancavel ? ", permanente" : ""}).`,
                autor: obterEmailAdmin()
            });
            renderizarConquistasAdmin(obterEstadoAtual());
        } catch (err) {
            console.error("Erro ao criar conquista manual:", err);
            alert("Não foi possível salvar no Firebase. Confira se você já atualizou as regras com o nó conquistasPersonalizadas.");
        }
    });

    document.getElementById("adminMesConquistaSelect")?.addEventListener("change", (ev) => {
        mesConqAdmin = ev.target.value || "";
        renderizarConquistasAdmin(obterEstadoAtual());
    });

    // Salvar ganhadores / excluir conquista manual
    container.querySelectorAll("button[data-conq-salvar]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const fid = btn.getAttribute("data-conq-salvar");
            const marcados = Array.from(container.querySelectorAll(`input[name="editConqGanh_${fid}"]:checked`)).map((el) => el.value);
            try {
                await update(ref(db, `${DB_PATHS.conquistasPersonalizadas}/${fid}`), { ganhadores: marcados });
                await registrarAuditoria({
                    acao: "CONQUISTA_ATUALIZADA",
                    detalhes: `Ganhadores atualizados (${marcados.length}) na conquista ${fid}.`,
                    autor: obterEmailAdmin()
                });
                renderizarConquistasAdmin(obterEstadoAtual());
            } catch (err) {
                console.error("Erro ao atualizar ganhadores:", err);
                alert("Erro ao salvar ganhadores. Verifique as regras do Firebase.");
            }
        });
    });

    container.querySelectorAll("button[data-conq-excluir]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const fid = btn.getAttribute("data-conq-excluir");
            const nome = btn.getAttribute("data-conq-nome") || fid;
            if (!confirm(`Deseja realmente excluir a conquista manual "${nome}"?`)) return;
            try {
                await remove(ref(db, `${DB_PATHS.conquistasPersonalizadas}/${fid}`));
                await registrarAuditoria({
                    acao: "CONQUISTA_EXCLUIDA",
                    detalhes: `Conquista manual "${nome}" removida.`,
                    autor: obterEmailAdmin()
                });
                renderizarConquistasAdmin(obterEstadoAtual());
            } catch (err) {
                console.error("Erro ao excluir conquista:", err);
                alert("Erro ao excluir conquista. Verifique as regras do Firebase.");
            }
        });
    });

    container.querySelectorAll("button[data-conq-filtro]").forEach((btn) => {
        btn.addEventListener("click", () => {
            filtroTipoConqAdmin = btn.getAttribute("data-conq-filtro") || "todas";
            renderizarConquistasAdmin(obterEstadoAtual());
        });
    });

    const inputBusca = document.getElementById("adminBuscaConquista");
    if (inputBusca) {
        inputBusca.addEventListener("input", (e) => {
            const pos = e.target.selectionStart || 0;
            buscaConqAdmin = e.target.value;
            renderizarConquistasAdmin(obterEstadoAtual());
            const novoInput = document.getElementById("adminBuscaConquista");
            if (novoInput) {
                novoInput.focus();
                try { novoInput.setSelectionRange(pos, pos); } catch (_) {}
            }
        });
    }
}
