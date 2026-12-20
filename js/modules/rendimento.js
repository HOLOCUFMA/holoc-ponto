// ==========================================
// MÓDULO DE RENDIMENTO INDIVIDUAL E METAS - HOLOC UFMA
// ==========================================
import {
    escaparHtml,
    formatarDataBr,
    obterDataLocalIso,
    formatarMinutosEmHoras,
    calcularMinutosRegistro,
    normalizarTexto,
    obterVinculoPorData,
    obterMetasConfig
} from "../utils/helpers.js";
import { classificarTurnoComTooltip, calcularSeloTurnoSemanaPassada, calcularEstatisticasConquistas } from "./conquistas.js";
import { obterIconeSvgConquista } from "./icones_conquistas.js";

// Regras operacionais oficiais do HOLOC (Dezembro/2026)
const MINUTOS_DIA_VALIDO = 180;      // 3h mínimas para validar o dia
const META_BOLSISTA_SEMANA = 720;    // 12h/semana (4 dias válidos)
const META_VOLUNTARIO_SEMANA = 360;  // 6h/semana (2 dias válidos)
const DIAS_BOLSISTA_SEMANA = 4;
const DIAS_VOLUNTARIO_SEMANA = 2;

let mesRendimentoAdmin = obterDataLocalIso().slice(0, 7);
let focoIntegranteAdminId = "";
let mesRendimentoPublico = obterDataLocalIso().slice(0, 7);
let funcionarioPublicoAtualId = "";

export function obterMetasVinculo(func, dataRefIso = "", estado = null) {
    const vinc = obterVinculoPorData(func, dataRefIso);
    const metasCfg = obterMetasConfig(estado);
    const cfg = metasCfg[vinc] || metasCfg.voluntario;
    const isBolsista = vinc === "bolsista";
    const fmtH = (v) => String(v).replace(".0", "");
    return {
        vinculo: vinc,
        isBolsista,
        rotuloVinculo: cfg.rotulo,
        minutosSemanaMeta: Math.round(cfg.horasSemana * 60),
        minutosDiaValido: Math.round(cfg.horasDiaMin * 60),
        diasSemanaMeta: cfg.diasSemana,
        diasRegulares: Array.isArray(cfg.diasRegulares) ? cfg.diasRegulares : [1, 2, 3, 4],
        horasSemanaTexto: `${fmtH(cfg.horasSemana)}h/sem`
    };
}

function classificarTurnoPredominante(minutosManha, minutosTarde, minutosNoite = 0) {
    return classificarTurnoComTooltip(minutosManha, minutosTarde, minutosNoite, true);
}
export function calcularMetricasMensaisIntegrante(funcId, mesIso, estado) {
    const func = estado.funcionarios?.[funcId];
    const metas = obterMetasVinculo(func, `${mesIso || obterDataLocalIso().slice(0, 7)}-28`, estado);
    const [anoStr, mesStr] = (mesIso || obterDataLocalIso().slice(0, 7)).split("-");
    const ano = parseInt(anoStr, 10);
    const mes = parseInt(mesStr, 10);
    const totalDiasMes = new Date(ano, mes, 0).getDate();
    const primeiroDiaSemana = new Date(ano, mes - 1, 1).getDay();

    const registrosMes = Object.values(estado.registros || {}).filter((r) => {
        return r && r.funcionarioId === funcId && r.data && r.data.startsWith(`${anoStr}-${mesStr}`) && r.horaEntrada && r.horaSaida;
    });

    const minutosPorDia = {};
    const turnosPorDia = {};
    let minutosTotais = 0;
    let minutosManha = 0;
    let minutosTarde = 0;
    let minutosNoite = 0;
    let totalBatidas = 0;

    const sobreposicao = (ini, fim, jIni, jFim) => Math.max(0, Math.min(fim, jFim) - Math.max(ini, jIni));

    registrosMes.forEach((r) => {
        const mins = calcularMinutosRegistro(r);
        if (mins <= 0) return;

        totalBatidas += 1;
        minutosTotais += mins;
        minutosPorDia[r.data] = (minutosPorDia[r.data] || 0) + mins;

        const [hEnt, mEnt] = r.horaEntrada.split(":").map(Number);
        const [hSai, mSai] = r.horaSaida.split(":").map(Number);
        const entTotal = (hEnt || 0) * 60 + (mEnt || 0);
        const saiTotal = (hSai || 0) * 60 + (mSai || 0);

        // Faixas: Noite madrugada (00:00-05:39), Manhã (05:40-12:30), Tarde (12:31-18:59), Noite (19:00-23:59)
        const INICIO_MANHA = 5 * 60 + 40;   // 05:40
        const FIM_MANHA = 12 * 60 + 30;     // 12:30
        const INICIO_NOITE = 19 * 60;       // 19:00

        const dNoite = sobreposicao(entTotal, saiTotal, 0, INICIO_MANHA) + sobreposicao(entTotal, saiTotal, INICIO_NOITE, 24 * 60);
        const dManha = sobreposicao(entTotal, saiTotal, INICIO_MANHA, FIM_MANHA);
        const dTarde = sobreposicao(entTotal, saiTotal, FIM_MANHA, INICIO_NOITE);
        minutosNoite += dNoite;
        minutosManha += dManha;
        minutosTarde += dTarde;
        if (!turnosPorDia[r.data]) turnosPorDia[r.data] = { manha: 0, tarde: 0, noite: 0 };
        turnosPorDia[r.data].manha += dManha;
        turnosPorDia[r.data].tarde += dTarde;
        turnosPorDia[r.data].noite += dNoite;
    });
    // Agrupa os dias do mês em semanas de calendário (com desconto de feriados/recessos e compensação de horas extras)
    const diasSemFuncSet = new Set(Object.keys(estado?.configuracoes?.diasSemFuncionamento || {}));
    const diasRegSet = new Set(metas.diasRegulares || [1, 2, 3, 4]);
    const minDiaVal = metas.minutosDiaValido > 0 ? metas.minutosDiaValido : MINUTOS_DIA_VALIDO;

    const semanasMap = new Map();
    let diasValidosTotal = 0;
    let diasCurtosTotal = 0;

    for (let dia = 1; dia <= totalDiasMes; dia++) {
        const diaPad = String(dia).padStart(2, "0");
        const dataIso = `${anoStr}-${mesStr}-${diaPad}`;
        const dow = new Date(ano, mes - 1, dia).getDay();
        const minsDia = minutosPorDia[dataIso] || 0;
        const ehRegular = diasRegSet.has(dow);
        const ehSemFunc = diasSemFuncSet.has(dataIso);

        if (minsDia >= minDiaVal) {
            diasValidosTotal += 1;
        } else if (minsDia > 0) {
            diasCurtosTotal += 1;
        }

        const indiceSemana = Math.floor((dia - 1 + primeiroDiaSemana) / 7) + 1;
        if (!semanasMap.has(indiceSemana)) {
            semanasMap.set(indiceSemana, {
                numero: indiceSemana,
                diaInicio: diaPad,
                diaFim: diaPad,
                minutos: 0,
                diasValidos: 0,
                feriadosRegulares: 0,
                diasRegDisponiveis: 0,
                diasRegPresentes: 0,
                diasForaRegulares: 0
            });
        }
        const sem = semanasMap.get(indiceSemana);
        sem.diaFim = diaPad;
        sem.minutos += minsDia;
        if (ehRegular && ehSemFunc) sem.feriadosRegulares += 1;
        if (ehRegular && !ehSemFunc) sem.diasRegDisponiveis += 1;
        if (ehRegular && !ehSemFunc && minsDia > 0) sem.diasRegPresentes += 1;
        if ((!ehRegular || ehSemFunc) && minsDia > 0) sem.diasForaRegulares += 1;
        if (minsDia >= minDiaVal) {
            sem.diasValidos += 1;
        }
    }

    let minutosRegularesTotal = 0;
    let minutosExtrasTotal = 0;

    const semanas = Array.from(semanasMap.values()).map((s) => {
        // Cada semana usa o vínculo vigente naquela própria semana (via historicoVinculo)
        const dataRefSem = `${anoStr}-${mesStr}-${s.diaFim}`;
        const metasSem = obterMetasVinculo(func, dataRefSem, estado);
        const minDiaSem = metasSem.minutosDiaValido > 0 ? metasSem.minutosDiaValido : minDiaVal;
        const descontoMin = s.feriadosRegulares * minDiaSem;
        const metaMinAjust = Math.max(0, metasSem.minutosSemanaMeta - descontoMin);
        const diasMetaAjust = Math.max(0, Math.min(metasSem.diasSemanaMeta, s.diasRegDisponiveis));
        // Compensação: bater as horas ajustadas da semana já cumpre a meta mesmo em menos dias
        const metaCumprida = metaMinAjust === 0
            ? true
            : (s.minutos >= metaMinAjust);
        const minutosRegulares = Math.min(s.minutos, metaMinAjust);
        const minutosExtras = Math.max(0, s.minutos - metaMinAjust);
        minutosRegularesTotal += minutosRegulares;
        minutosExtrasTotal += minutosExtras;
        const compensouFora = metaCumprida && s.diasRegPresentes < diasMetaAjust && s.diasForaRegulares > 0;
        return {
            ...s,
            vinculoSemana: metasSem.vinculo,
            metaMinAjust,
            diasMetaAjust,
            minutosRegulares,
            minutosExtras,
            compensouFora,
            metaCumprida
        };
    });

    const metaMensalEstimada = metas.minutosSemanaMeta * 4;
    const percentualMensal = metaMensalEstimada > 0
        ? Math.min(100, Math.round((minutosTotais / metaMensalEstimada) * 100))
        : 0;

    const turnoInfo = classificarTurnoPredominante(minutosManha, minutosTarde, minutosNoite);

    return {
        anoStr,
        mesStr,
        totalDiasMes,
        primeiroDiaSemana,
        metas,
        minutosPorDia,
        minutosTotais,
        minutosRegularesTotal,
        minutosExtrasTotal,
        minutosManha,
        minutosTarde,
        minutosNoite,
        turnoInfo,
        totalBatidas,
        diasValidosTotal,
        diasCurtosTotal,
        semanas,
        metaMensalEstimada,
        percentualMensal,
        turnosPorDia,
        diasSemFuncMap: estado?.configuracoes?.diasSemFuncionamento || {}
    };
}
// ==========================================
// CÁLCULO DE SEMANAS RESTANTES DO PERÍODO ATIVO
// ==========================================
function calcularResumoPeriodoAtivo(estado) {
    const periodoId = estado?.configuracoes?.periodoAtivoId || "";
    const periodo = periodoId ? estado?.periodos?.[periodoId] : null;
    if (!periodo || !periodo.dataFim) return null;

    const hojeIso = obterDataLocalIso();
    const dataHoje = new Date(`${hojeIso}T00:00:00`);
    const dataFim = new Date(`${periodo.dataFim}T00:00:00`);

    if (Number.isNaN(dataHoje.getTime()) || Number.isNaN(dataFim.getTime())) {
        return null;
    }

    const diffMs = dataFim.getTime() - dataHoje.getTime();
    const diasRestantes = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    const semanasRestantes = diasRestantes > 0 ? Math.ceil(diasRestantes / 7) : 0;

    return {
        nome: periodo.nome || "Período Ativo",
        dataInicio: periodo.dataInicio || "",
        dataFim: periodo.dataFim,
        diasRestantes,
        semanasRestantes,
        encerrado: diasRestantes < 0
    };
}

// ==========================================
// VISÃO GERAL DE RENDIMENTO NO PAINEL ADMIN
// ==========================================
let filtroTextoAdmin = "";
let filtroEquipeAdmin = "";
let filtroVinculoAdmin = "";
let filtroMetaAdmin = "";
export function renderizarPainelRendimentoAdmin(estado, containerId = "adminRendimentoContainer") {
    const container = document.getElementById(containerId);
    if (!container) return;

    const inputBuscaAtivo = document.activeElement?.id === "rendFiltroBuscaInput";
    const posCursorInicio = inputBuscaAtivo ? document.activeElement.selectionStart : null;
    const posCursorFim = inputBuscaAtivo ? document.activeElement.selectionEnd : null;

    // Se um integrante específico foi aberto, exibe o painel de foco individual
    if (focoIntegranteAdminId && estado.funcionarios?.[focoIntegranteAdminId]) {
        renderizarFocoIntegrante(focoIntegranteAdminId, mesRendimentoAdmin, estado, containerId, true);
        return;
    }
    focoIntegranteAdminId = "";

    const ativos = Object.entries(estado.funcionarios || {})
        .map(([id, f]) => ({ id, ...f }))
        .filter((f) => f.ativo !== false);

    // Coleta equipes disponíveis para o seletor de filtro
    const equipesSet = new Set(["Extensão", "Pesquisa"]);
    ativos.forEach((f) => {
        if (f.categoria) equipesSet.add(f.categoria.trim());
    });

    const baseFiltrados = ativos.filter((f) => {
        const metas = obterMetasVinculo(f);
        if (filtroTextoAdmin && !normalizarTexto(f.nome || "").includes(normalizarTexto(filtroTextoAdmin))) {
            return false;
        }
        if (filtroEquipeAdmin && (f.categoria || "Extensão").trim() !== filtroEquipeAdmin) {
            return false;
        }
        if (filtroVinculoAdmin === "bolsista" && !metas.isBolsista) return false;
        if (filtroVinculoAdmin === "voluntario" && metas.isBolsista) return false;
        return true;
    });

    // Calcula métricas individuais e aplica o filtro rápido de meta semanal
    const cardsDados = baseFiltrados
        .map((func) => {
            const metricas = calcularMetricasMensaisIntegrante(func.id, mesRendimentoAdmin, estado);
            const semanasComAtividade = metricas.semanas.filter((s) => s.minutos > 0 || s.metaCumprida);
            const ultimaSemana = semanasComAtividade.length > 0
                ? semanasComAtividade[semanasComAtividade.length - 1]
                : metricas.semanas[0];

            return { func, metricas, ultimaSemana };
        })
        .filter(({ ultimaSemana }) => {
            if (filtroMetaAdmin === "meta_ok") return Boolean(ultimaSemana?.metaCumprida);
            if (filtroMetaAdmin === "pendente") return !ultimaSemana?.metaCumprida;
            return true;
        });

    let somaMinutosTodos = 0;
    let totalDiasValidosTodos = 0;
    let totalMetaCumpridaAtual = 0;

    cardsDados.forEach(({ metricas, ultimaSemana }) => {
        somaMinutosTodos += metricas.minutosTotais;
        totalDiasValidosTodos += metricas.diasValidosTotal;
        if (ultimaSemana?.metaCumprida) {
            totalMetaCumpridaAtual += 1;
        }
    });
    const opcoesEquipeHtml = `<option value="">Todas as equipes</option>` +
        Array.from(equipesSet).map((eq) =>
            `<option value="${escaparHtml(eq)}" ${filtroEquipeAdmin === eq ? "selected" : ""}>${escaparHtml(eq)}</option>`
        ).join("");

    // Agrupa os cards por equipe
    const grupos = new Map();
    grupos.set("Extensão", []);
    grupos.set("Pesquisa", []);

    cardsDados.forEach((item) => {
        const cat = (item.func.categoria || "Extensão").trim();
        const norm = normalizarTexto(cat);
        if (norm === "extensao") {
            grupos.get("Extensão").push(item);
        } else if (norm === "pesquisa") {
            grupos.get("Pesquisa").push(item);
        } else {
            if (!grupos.has(cat)) grupos.set(cat, []);
            grupos.get(cat).push(item);
        }
    });

    let gruposHtml = "";
    grupos.forEach((lista, nomeEquipe) => {
        if (lista.length === 0) return;

        lista.sort((a, b) => b.metricas.minutosTotais - a.metricas.minutosTotais);
        const norm = normalizarTexto(nomeEquipe);
        const classeEquipe = norm === "extensao"
            ? "equipe-extensao"
            : norm === "pesquisa"
                ? "equipe-pesquisa"
                : "equipe-outros";
        const classeCor = norm === "extensao"
            ? "cor-extensao"
            : norm === "pesquisa"
                ? "cor-pesquisa"
                : "cor-outros";
                const cardsHtml = lista.map(({ func, metricas }) => {
            const pct = metricas.percentualMensal;
            const classeBarra = pct >= 100 ? "ok" : pct > 0 ? "andamento" : "neutro";
            const semanasOk = metricas.semanas.filter((s) => s.metaCumprida).length;
            const totalSemanas = metricas.semanas.length;
            const classeSemanas = semanasOk > 0 ? "ok" : pct > 0 ? "andamento" : "neutro";

            return `
                <article class="item-integrante-rendimento ${classeEquipe}" data-abrir-foco-func="${func.id}">
                    <div class="bloco-integrante-topo">
                        <div class="item-integrante-nome">${escaparHtml(func.nome)}</div>
                        <span class="tag-vinculo-limpa ${metricas.metas.isBolsista ? "bolsista" : "voluntario"}">
                            ${escaparHtml(metricas.metas.rotuloVinculo)} · ${escaparHtml(metricas.metas.horasSemanaTexto)}
                        </span>
                    </div>

                    <div class="bloco-horas-linha">
                        <span class="bloco-horas-valor">${escaparHtml(formatarMinutosEmHoras(metricas.minutosTotais))}</span>
                        <span class="bloco-horas-meta">Meta est.: ${escaparHtml(formatarMinutosEmHoras(metricas.metaMensalEstimada))}</span>
                    </div>

                    <div class="bloco-barra-trilho">
                        <div class="bloco-barra-fill ${classeBarra}" style="width: ${pct}%;"></div>
                    </div>

                    <div class="bloco-integrante-rodape">
                        <span class="badge-turno-card ${metricas.turnoInfo.classe}">
                            ${escaparHtml(metricas.turnoInfo.rotulo)}
                        </span>
                        <div class="bloco-rodape-dir">
                            <span class="badge-semanas-ok ${classeSemanas}" title="${metricas.diasValidosTotal} dia(s) válidos ≥ 3h">
                                <span class="ponto-status"></span>
                                ${semanasOk}/${totalSemanas} sem. OK
                            </span>
                            <svg class="seta-card-detalhe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                                <path d="M9 18l6-6-6-6"/>
                            </svg>
                        </div>
                    </div>
                </article>
            `;
        }).join("");

        gruposHtml += `
            <section>
                <div class="grupo-equipe-header">
                    <span class="${classeCor}">${escaparHtml(nomeEquipe)}</span>
                    <span class="grupo-equipe-qtd">${lista.length} integrante(s)</span>
                </div>
                <div class="grid-blocos-rendimento">
                    ${cardsHtml}
                </div>
            </section>
        `;
    });
    const resumoPeriodo = calcularResumoPeriodoAtivo(estado);
    const bannerPeriodoHtml = resumoPeriodo
        ? `
            <div class="banner-periodo-restante">
                <span>
                    Período ativo: <strong>${escaparHtml(resumoPeriodo.nome)}</strong>
                    (até ${escaparHtml(formatarDataBr(resumoPeriodo.dataFim))})
                </span>
                <span>
                    ${resumoPeriodo.encerrado
                        ? `<strong>Período encerrado</strong>`
                        : `Restam <strong>${resumoPeriodo.semanasRestantes} semana(s)</strong> (${resumoPeriodo.diasRestantes} dia(s))`
                    }
                </span>
            </div>
        `
        : "";

    container.innerHTML = `
        ${bannerPeriodoHtml}

        <div class="filtros-rendimento-grid">
            <div class="campo-filtro-rend">
                <label for="rendFiltroMesInput">Mês de Referência</label>
                <input type="month" id="rendFiltroMesInput" value="${escaparHtml(mesRendimentoAdmin)}">
            </div>
            <div class="campo-filtro-rend">
                <label for="rendFiltroBuscaInput">Buscar Integrante</label>
                <input type="text" id="rendFiltroBuscaInput" value="${escaparHtml(filtroTextoAdmin)}" placeholder="Nome do discente...">
            </div>
            <div class="campo-filtro-rend">
                <label for="rendFiltroEquipeSelect">Equipe</label>
                <select id="rendFiltroEquipeSelect">${opcoesEquipeHtml}</select>
            </div>
            <div class="campo-filtro-rend">
                <label for="rendFiltroVinculoSelect">Vínculo</label>
                <select id="rendFiltroVinculoSelect">
                    <option value="">Todos os vínculos</option>
                    <option value="bolsista" ${filtroVinculoAdmin === "bolsista" ? "selected" : ""}>Bolsistas (12h/sem)</option>
                    <option value="voluntario" ${filtroVinculoAdmin === "voluntario" ? "selected" : ""}>Voluntários (6h/sem)</option>
                </select>
            </div>
            <div class="campo-filtro-rend">
                <label for="rendFiltroMetaSelect">Meta Semanal</label>
                <select id="rendFiltroMetaSelect">
                    <option value="">Todas as metas</option>
                    <option value="meta_ok" ${filtroMetaAdmin === "meta_ok" ? "selected" : ""}>Meta semanal OK</option>
                    <option value="pendente" ${filtroMetaAdmin === "pendente" ? "selected" : ""}>Meta semanal pendente</option>
                </select>
            </div>
        </div>
        <div class="resumo-geral-rendimento">
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Carga Horária Consolidada</div>
                <div class="kpi-valor">${escaparHtml(formatarMinutosEmHoras(somaMinutosTodos))}</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Dias Válidos (≥ 3h) no Mês</div>
                <div class="kpi-valor">${totalDiasValidosTodos} dia(s)</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Integrantes Exibidos</div>
                <div class="kpi-valor">${cardsDados.length} <small style="font-size:0.78rem; color:var(--texto-suave); font-weight:600;">(${totalMetaCumpridaAtual} com meta recente OK)</small></div>
            </div>
        </div>

        <div class="grupos-rendimento-container">
            ${gruposHtml || `<p style="color:var(--texto-suave); font-size:0.86rem;">Nenhum integrante encontrado para os filtros selecionados.</p>`}
        </div>
    `;

    // Eventos dos filtros e clique nos cards
    document.getElementById("rendFiltroMesInput")?.addEventListener("change", (e) => {
        mesRendimentoAdmin = e.target.value || obterDataLocalIso().slice(0, 7);
        renderizarPainelRendimentoAdmin(estado, containerId);
    });

    document.getElementById("rendFiltroBuscaInput")?.addEventListener("input", (e) => {
        filtroTextoAdmin = e.target.value || "";
        renderizarPainelRendimentoAdmin(estado, containerId);
    });

    document.getElementById("rendFiltroEquipeSelect")?.addEventListener("change", (e) => {
        filtroEquipeAdmin = e.target.value || "";
        renderizarPainelRendimentoAdmin(estado, containerId);
    });

    document.getElementById("rendFiltroVinculoSelect")?.addEventListener("change", (e) => {
        filtroVinculoAdmin = e.target.value || "";
        renderizarPainelRendimentoAdmin(estado, containerId);
    });

    document.getElementById("rendFiltroMetaSelect")?.addEventListener("change", (e) => {
        filtroMetaAdmin = e.target.value || "";
        renderizarPainelRendimentoAdmin(estado, containerId);
    });

    container.querySelectorAll("[data-abrir-foco-func]").forEach((card) => {
        card.addEventListener("click", () => {
            focoIntegranteAdminId = card.getAttribute("data-abrir-foco-func") || "";
            renderizarPainelRendimentoAdmin(estado, containerId);
        });
    });

    if (inputBuscaAtivo) {
        const novoInputBusca = document.getElementById("rendFiltroBuscaInput");
        if (novoInputBusca) {
            novoInputBusca.focus();
            if (typeof posCursorInicio === "number" && typeof posCursorFim === "number") {
                novoInputBusca.setSelectionRange(posCursorInicio, posCursorFim);
            }
        }
    }
}
// ==========================================
// PAINEL DE FOCO INDIVIDUAL (ADMIN E PÚBLICO)
// ==========================================
export function renderizarFocoIntegrante(funcId, mesIso, estado, containerId, isModoAdmin = true) {
    const container = document.getElementById(containerId);
    const func = estado.funcionarios?.[funcId];
    if (!container || !func) return;

    const metricas = calcularMetricasMensaisIntegrante(funcId, mesIso, estado);
    // Total vitalício no HOLOC (todos os registros concluídos, sem sobreposição)
    const paraMinVida = (hhmm) => {
        const [h, m] = String(hhmm || "").split(":").map(Number);
        if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
        return h * 60 + m;
    };
    const regsVidaPorDia = new Map();
    Object.values(estado.registros || {}).forEach((r) => {
        if (!r || r.funcionarioId !== funcId || !r.data || !r.horaEntrada || !r.horaSaida) return;
        const ini = paraMinVida(r.horaEntrada);
        let fim = paraMinVida(r.horaSaida);
        if (ini === null || fim === null) return;
        if (fim < ini) fim += 1440;
        if (fim <= ini) return;
        if (!regsVidaPorDia.has(r.data)) regsVidaPorDia.set(r.data, []);
        regsVidaPorDia.get(r.data).push([ini, fim]);
    });
    let totalVidaMin = 0;
    const datasVida = Array.from(regsVidaPorDia.keys()).sort();
    datasVida.forEach((d) => {
        const ivs = regsVidaPorDia.get(d).sort((a, b) => a[0] - b[0]);
        let [ci, cf] = ivs[0];
        for (let i = 1; i < ivs.length; i++) {
            const [ni, nf] = ivs[i];
            if (ni <= cf) cf = Math.max(cf, nf);
            else { totalVidaMin += (cf - ci); ci = ni; cf = nf; }
        }
        totalVidaMin += (cf - ci);
    });
    const subTotalVida = datasVida.length > 0
        ? `Desde ${formatarDataBr(datasVida[0])} · ${datasVida.length} dia(s)`
        : "Nenhum registro concluído";

    const semanasOk = metricas.semanas.filter((s) => s.metaCumprida).length;
    const totalSemanas = metricas.semanas.length;

    const totalTurnosMin = metricas.minutosManha + metricas.minutosTarde + (metricas.minutosNoite || 0);
    const pctManha = totalTurnosMin > 0 ? Math.round((metricas.minutosManha / totalTurnosMin) * 100) : 0;
    const pctNoite = totalTurnosMin > 0 ? Math.round(((metricas.minutosNoite || 0) / totalTurnosMin) * 100) : 0;
    const pctTarde = totalTurnosMin > 0 ? Math.max(0, 100 - pctManha - pctNoite) : 0;

    const barraSuperiorHtml = isModoAdmin
        ? `
            <div class="foco-voltar-row animar-entrada-foco">
                <button type="button" class="btn-voltar-lista-rendimento" data-rend-nav="voltar">
                    <svg class="seta-voltar-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                        <path d="M15 18l-6-6 6-6"/>
                    </svg>
                    Voltar para todos os integrantes
                </button>
            </div>
        `
        : `
            <div class="foco-voltar-row animar-entrada-foco">
                <span class="foco-pill-meta">Regra oficial: ≥ 3h/dia · Meta ${escaparHtml(metricas.metas.horasSemanaTexto)}</span>
                <button type="button" class="btn-admin-primary" data-rend-nav="declaracao">
                    Gerar Declaração Oficial (PDF)
                </button>
            </div>
        `;

    const semanasCardsHtml = metricas.semanas.map((sem) => `
        <div class="card-semana-mini ${sem.metaCumprida ? "cumprida" : ""}">
            <div class="semana-mini-titulo">
                Semana ${sem.numero} (${sem.diaInicio}/${metricas.mesStr} a ${sem.diaFim}/${metricas.mesStr})
            </div>
            <div class="semana-mini-sub">
                ${escaparHtml(formatarMinutosEmHoras(sem.minutos))} · ${sem.diasValidos}/${metricas.metas.diasSemanaMeta} dia(s) ≥ 3h
                ${sem.metaCumprida ? "· OK" : ""}
            </div>
        </div>
    `).join("");
    container.innerHTML = `
        ${barraSuperiorHtml}

        ${(() => {
            const mesAtualIso = obterDataLocalIso().slice(0, 7);
            const seloTurnoExibir = mesIso === mesAtualIso
                ? calcularSeloTurnoSemanaPassada(funcId, estado)
                : metricas.turnoInfo;
            const rotuloTurnoPeriodo = mesIso === mesAtualIso ? "semana passada" : "mês";
            const statsConq = calcularEstatisticasConquistas(estado, mesIso, { modoRendimento: true });
            const conqsFunc = statsConq.conquistasDetalhadasPorFunc.get(funcId) || [];
            const conqsHtml = conqsFunc.length > 0
                ? `<div class="foco-conquistas-row">${conqsFunc.map((c) => `
                    <span class="selo selo-tier-${c.tier.id}" tabindex="0" data-selo-nome="${escaparHtml(c.nome)}" data-selo-rar="${escaparHtml(c.tier.nome)}" data-selo-rar-id="${c.tier.id}" data-selo-desc="${escaparHtml(c.tooltip)}" data-selo-qtd="${c.quantidade} ${c.quantidade === 1 ? "pessoa" : "pessoas"} (${String(c.percentual.toFixed(1)).replace(".0", "")}%)" data-selo-extra="${escaparHtml(c.detalheExtra || "")}" data-selo-tipo="${escaparHtml(c.tipoRotulo || "")}"><i>${obterIconeSvgConquista(c)}</i><span>${escaparHtml(c.nome)}</span></span>
                `).join("")}</div>`
                : "";
            return `
        <div class="foco-header-bar animar-entrada-foco animar-delay-1">
            <div class="foco-pessoa-info-col">
                <div class="foco-pessoa-info">
                    <h3 class="foco-pessoa-nome">${escaparHtml(func.nome)}</h3>
                    <span class="tag-vinculo-limpa ${metricas.metas.isBolsista ? "bolsista" : "voluntario"}">
                        ${escaparHtml(metricas.metas.rotuloVinculo)}
                    </span>
                    <span class="foco-pill-meta">${escaparHtml(func.categoria || "Extensão")}</span>
                    <span class="badge-turno-card ${seloTurnoExibir.classe}" title="Turno (${rotuloTurnoPeriodo}): ${escaparHtml(seloTurnoExibir.tooltip || "")}">${escaparHtml(seloTurnoExibir.rotulo)}</span>
                    <span class="foco-pill-meta">Meta: ${escaparHtml(metricas.metas.horasSemanaTexto)} (${metricas.metas.diasSemanaMeta} dias ≥ 3h)</span>
                </div>
                ${conqsHtml}
            </div>`;
        })()}

            <div class="foco-seletor-mes">
                <button type="button" class="btn-nav-mes" data-rend-nav="prev" title="Mês anterior">‹</button>
                <span class="foco-mes-badge">${escaparHtml(formatarMesAnoTitulo(mesIso))}</span>
                <button type="button" class="btn-nav-mes" data-rend-nav="next" title="Próximo mês">›</button>
            </div>
        </div>

        <div class="foco-kpis-grid animar-entrada-foco animar-delay-2">
            <div class="card-foco-kpi">
                <div class="foco-kpi-label">Horas Cumpridas no Mês</div>
                <div class="foco-kpi-principal teal">${escaparHtml(formatarMinutosEmHoras(metricas.minutosTotais))}</div>
                <div class="foco-kpi-sub">${metricas.percentualMensal}% da meta mensal estimada (<span style="white-space:nowrap;">${escaparHtml(formatarMinutosEmHoras(metricas.metaMensalEstimada))}</span>)</div>
            </div>

            <div class="card-foco-kpi">
                <div class="foco-kpi-label">Dias Válidos (≥ 3h)</div>
                <div class="foco-kpi-principal amber">${metricas.diasValidosTotal} dia(s)</div>
                <div class="foco-kpi-sub">${metricas.diasCurtosTotal} dia(s) abaixo de 3h no mês</div>
            </div>

            <div class="card-foco-kpi">
                <div class="foco-kpi-label">Semanas com Meta Cumprida</div>
                <div class="foco-kpi-principal white">${semanasOk} de ${totalSemanas}</div>
                <div class="foco-kpi-sub">Exigência: ${escaparHtml(metricas.metas.horasSemanaTexto)} e ${metricas.metas.diasSemanaMeta} dias válidos</div>
            </div>

            <div class="card-foco-kpi card-foco-kpi-vida">
                <div class="foco-kpi-label">Total no HOLOC</div>
                <div class="foco-kpi-principal eterna">${escaparHtml(formatarMinutosEmHoras(totalVidaMin))}</div>
                <div class="foco-kpi-sub">${escaparHtml(subTotalVida)}</div>
            </div>
        </div>

        <div class="foco-graficos-grid animar-entrada-foco animar-delay-3">
            ${construirHtmlGraficoSemanas(metricas)}
            ${construirHtmlCalendarioMes(metricas)}
        </div>

        <div class="foco-insights-grid animar-entrada-foco animar-delay-4">
            <div class="card-resumo-foco">
                <div class="grafico-titulo-row">
                    <span>Distribuição por Turno</span>
                    <span class="grafico-titulo-meta">Manhã · Tarde · Noite</span>
                </div>
                <div class="linha-detalhe-foco" style="flex-wrap:wrap; gap:6px 14px;">
                    <span>Manhã (05h40–12h30): <strong>${escaparHtml(formatarMinutosEmHoras(metricas.minutosManha))}</strong> (${pctManha}%)</span>
                    <span>Tarde (12h31–18h59): <strong>${escaparHtml(formatarMinutosEmHoras(metricas.minutosTarde))}</strong> (${pctTarde}%)</span>
                    <span>Noite (19h–05h39): <strong>${escaparHtml(formatarMinutosEmHoras(metricas.minutosNoite || 0))}</strong> (${pctNoite}%)</span>
                </div>
                <div class="barra-turno-split">
                    <div class="turno-manha-fill" style="width: ${pctManha}%;"></div>
                    <div class="turno-tarde-fill" style="width: ${pctTarde}%;"></div>
                    <div class="turno-noite-fill" style="width: ${pctNoite}%;"></div>
                </div>
                <div class="linha-batidas-rodape">
                    <span>Total de turnos concluídos no mês</span>
                    <strong>${metricas.totalBatidas} registro(s)</strong>
                </div>
            </div>

            <div class="card-resumo-foco">
                <div class="grafico-titulo-row">
                    <span>Detalhamento Semanal</span>
                    <span class="grafico-titulo-meta">Resumo por semana</span>
                </div>
                <div class="grid-semanas-detalhe">
                    ${semanasCardsHtml}
                </div>
            </div>
        </div>
    `;
    // Eventos de navegação e ações
    container.querySelector("[data-rend-nav=\"voltar\"]")?.addEventListener("click", () => {
        focoIntegranteAdminId = "";
        renderizarPainelRendimentoAdmin(estado, containerId);
    });

    container.querySelector("[data-rend-nav=\"prev\"]")?.addEventListener("click", () => {
        const novoMes = deslocarMesIso(mesIso, -1);
        if (isModoAdmin) {
            mesRendimentoAdmin = novoMes;
            renderizarFocoIntegrante(funcId, mesRendimentoAdmin, estado, containerId, true);
        } else {
            mesRendimentoPublico = novoMes;
            renderizarFocoIntegrante(funcId, mesRendimentoPublico, estado, containerId, false);
        }
    });

    container.querySelector("[data-rend-nav=\"next\"]")?.addEventListener("click", () => {
        const novoMes = deslocarMesIso(mesIso, 1);
        if (isModoAdmin) {
            mesRendimentoAdmin = novoMes;
            renderizarFocoIntegrante(funcId, mesRendimentoAdmin, estado, containerId, true);
        } else {
            mesRendimentoPublico = novoMes;
            renderizarFocoIntegrante(funcId, mesRendimentoPublico, estado, containerId, false);
        }
    });

    container.querySelector("[data-rend-nav=\"declaracao\"]")?.addEventListener("click", () => {
        window.dispatchEvent(new CustomEvent("holoc:abrir-declaracao", { detail: { funcId } }));
    });
}
function construirHtmlGraficoSemanas(metricas) {
    const metaSemMin = metricas.metas.minutosSemanaMeta || 360;
    const maiorValorSem = metricas.semanas.reduce((acc, item) => Math.max(acc, item.minutos), 0);
    const tetoEscala = Math.max(metaSemMin * 1.25, maiorValorSem, 60);
    const linhaMetaPct = Math.min(94, Math.round((metaSemMin / tetoEscala) * 100));

    const colunasHtml = metricas.semanas.map((sem) => {
        const pctAltura = sem.minutos > 0
            ? Math.max(6, Math.min(100, Math.round((sem.minutos / tetoEscala) * 100)))
            : 0;
        const corPreenchimento = sem.metaCumprida
            ? "var(--pesquisa-claro)"
            : sem.minutos > 0
                ? "var(--extensao-claro)"
                : "rgba(148, 163, 184, 0.2)";
        const labelTopo = sem.minutos > 0
            ? `${(sem.minutos / 60).toFixed(1).replace(".0", "")}h`
            : "0h";

        return `
            <div class="coluna-barra-item" title="Semana ${sem.numero}: ${escaparHtml(formatarMinutosEmHoras(sem.minutos))} (${sem.diasValidos} dia(s) ≥ 3h)">
                <span class="barra-valor-topo">${escaparHtml(labelTopo)}</span>
                <div class="barra-trilho">
                    <div class="barra-preenchimento" style="height: ${pctAltura}%; background: ${corPreenchimento};"></div>
                </div>
            </div>
        `;
    }).join("");

    const eixoXHtml = metricas.semanas.map((sem) => `
        <span class="${sem.metaCumprida ? "sem-destaque" : ""}">Sem ${sem.numero}</span>
    `).join("");

    return `
        <div class="card-grafico-foco">
            <div class="grafico-titulo-row">
                <span>Evolução Semanal no Mês</span>
                <span class="grafico-titulo-meta">Meta: ${escaparHtml(metricas.metas.horasSemanaTexto)}</span>
            </div>
            <div class="grafico-barras-area">
                <div class="linha-meta-grafico" style="bottom: ${linhaMetaPct}%;" title="Meta (${escaparHtml(metricas.metas.horasSemanaTexto)})"></div>
                ${colunasHtml}
            </div>
            <div class="grafico-eixo-x">
                ${eixoXHtml}
            </div>
        </div>
    `;
}
function construirHtmlCalendarioMes(metricas) {
    const diasSemanaCabecalho = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    const hojeIso = obterDataLocalIso();

    const cabecalhoHtml = diasSemanaCabecalho
        .map((sigla) => `<span>${sigla}</span>`)
        .join("");

    let celulasHtml = "";
    for (let vazio = 0; vazio < metricas.primeiroDiaSemana; vazio++) {
        celulasHtml += `<div class="celula-dia-cal" style="opacity: 0.2;"></div>`;
    }

    for (let dia = 1; dia <= metricas.totalDiasMes; dia++) {
        const diaStr = String(dia).padStart(2, "0");
        const chaveData = `${metricas.anoStr}-${metricas.mesStr}-${diaStr}`;
        const minsNoDia = metricas.minutosPorDia[chaveData] || 0;
        const dsf = metricas.diasSemFuncMap?.[chaveData] || null;
        const [aC, mC, dC] = chaveData.split("-").map(Number);
        const dowC = new Date(aC, mC - 1, dC).getDay();
        const diasRegSetCal = new Set(metricas.metas?.diasRegulares || [1, 2, 3, 4]);
        const ehDiaNaoRegular = !diasRegSetCal.has(dowC);
        const trn = metricas.turnosPorDia?.[chaveData] || null;

        let classeStatus = "";
        if (minsNoDia >= (metricas.metas?.minutosDiaValido || MINUTOS_DIA_VALIDO)) {
            classeStatus = "valido";
        } else if (minsNoDia > 0) {
            classeStatus = "curto";
        } else if (ehDiaNaoRegular) {
            classeStatus = "sem-expediente";
        } else if (dsf) {
            classeStatus = "sem-func";
        }

        const nomesTurnosDia = [];
        let dotsHtml = "";
        if (minsNoDia > 0 && trn) {
            const dots = [];
            if (trn.manha > 0) { nomesTurnosDia.push("Manhã"); dots.push('<i class="cal-tdot manha"></i>'); }
            if (trn.tarde > 0) { nomesTurnosDia.push("Tarde"); dots.push('<i class="cal-tdot tarde"></i>'); }
            if (trn.noite > 0) { nomesTurnosDia.push("Noite"); dots.push('<i class="cal-tdot noite"></i>'); }
            if (dots.length > 0) dotsHtml = `<span class="cal-turnos-dots">${dots.join("")}</span>`;
        }

        const classeHoje = chaveData === hojeIso ? "hoje" : "";
        let dicaDia = "";
        if (minsNoDia > 0) {
            const tTxt = nomesTurnosDia.length ? ` · ${nomesTurnosDia.join(", ")}` : "";
            dicaDia = `${formatarDataBr(chaveData)}: ${formatarMinutosEmHoras(minsNoDia)}${tTxt}${dsf ? ` (${dsf.tipo || "Sem funcionamento"}${dsf.motivo ? ` — ${dsf.motivo}` : ""})` : ""}`;
        } else if (ehDiaNaoRegular) {
            dicaDia = `${formatarDataBr(chaveData)}: Sem expediente${dsf ? ` (${dsf.tipo || ""}${dsf.motivo ? ` — ${dsf.motivo}` : ""})` : ""}`;
        } else if (dsf) {
            dicaDia = `${formatarDataBr(chaveData)}: ${dsf.tipo || "Sem funcionamento"}${dsf.motivo ? ` — ${dsf.motivo}` : ""}`;
        } else {
            dicaDia = `${formatarDataBr(chaveData)}: Sem registro`;
        }

        celulasHtml += `
            <div class="celula-dia-cal ${classeStatus} ${classeHoje}" title="${escaparHtml(dicaDia)}">
                <span>${dia}</span>${dotsHtml}
            </div>
        `;
    }

    return `
        <div class="card-calendario-foco">
            <div class="grafico-titulo-row">
                <span>Mapa Mensal de Frequência</span>
                <span class="grafico-titulo-meta">${metricas.diasValidosTotal} dia(s) válido(s)</span>
            </div>

            <div class="calendario-dias-semana" style="margin-bottom: 6px;">
                ${cabecalhoHtml}
            </div>

            <div class="calendario-grid-mes">
                ${celulasHtml}
            </div>

            <div class="legenda-calendario-foco">
                <span>
                    <i class="quadrado-legenda" style="background: rgba(20, 184, 166, 0.35); border: 1px solid var(--pesquisa-claro);"></i>
                    Dia válido (≥ 3h)
                </span>
                <span>
                    <i class="quadrado-legenda" style="background: rgba(245, 158, 11, 0.35); border: 1px solid var(--extensao-claro);"></i>
                    Turno parcial (&lt; 3h)
                </span>
                <span>
                    <i class="quadrado-legenda" style="background: rgba(100, 116, 139, 0.25); border: 1px dashed rgba(148, 163, 184, 0.65);"></i>
                    Sem funcionamento
                </span>
                <span>
                    <i class="quadrado-legenda" style="background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(248, 113, 113, 0.42);"></i>
                    Sem expediente
                </span>
                <span class="leg-turnos-dots">
                    <i class="cal-tdot manha"></i> Manhã
                    <i class="cal-tdot tarde"></i> Tarde
                    <i class="cal-tdot noite"></i> Noite
                </span>
            </div>
        </div>
    `;
}
// ==========================================
// MODAL PÚBLICO: MEU RENDIMENTO INDIVIDUAL
// ==========================================
export function abrirModalMeuRendimento(funcId, estado) {
    const modal = document.getElementById("modalMeuRendimento");
    if (!modal || !funcId || !estado?.funcionarios?.[funcId]) return;

    funcionarioPublicoAtualId = funcId;
    mesRendimentoPublico = obterDataLocalIso().slice(0, 7);

    renderizarFocoIntegrante(
        funcionarioPublicoAtualId,
        mesRendimentoPublico,
        estado,
        "conteudoModalRendimentoPublico",
        false
    );

    modal.classList.add("aberto");
}

export function fecharModalMeuRendimento() {
    const modal = document.getElementById("modalMeuRendimento");
    if (modal) modal.classList.remove("aberto");
    funcionarioPublicoAtualId = "";
}

export function atualizarModalRendimentoPublico(estado) {
    const modal = document.getElementById("modalMeuRendimento");
    if (!modal || !modal.classList.contains("aberto") || !funcionarioPublicoAtualId) return;

    if (!estado?.funcionarios?.[funcionarioPublicoAtualId]) {
        fecharModalMeuRendimento();
        return;
    }

    renderizarFocoIntegrante(
        funcionarioPublicoAtualId,
        mesRendimentoPublico,
        estado,
        "conteudoModalRendimentoPublico",
        false
    );
}
// ==========================================
// AUXILIARES DE NAVEGAÇÃO MENSAL
// ==========================================
const NOMES_MESES_PT = {
    "01": "Janeiro",
    "02": "Fevereiro",
    "03": "Março",
    "04": "Abril",
    "05": "Maio",
    "06": "Junho",
    "07": "Julho",
    "08": "Agosto",
    "09": "Setembro",
    "10": "Outubro",
    "11": "Novembro",
    "12": "Dezembro"
};

function formatarMesAnoTitulo(mesIso) {
    if (!mesIso || !mesIso.includes("-")) return "Mês Atual";
    const [ano, mes] = mesIso.split("-");
    const nomeMes = NOMES_MESES_PT[mes] || mes;
    return `${nomeMes} de ${ano}`;
}

function deslocarMesIso(mesIso, variacaoMeses) {
    const base = (mesIso && mesIso.includes("-"))
        ? mesIso
        : obterDataLocalIso().slice(0, 7);
    const [anoStr, mesStr] = base.split("-");
    const anoNum = parseInt(anoStr, 10) || new Date().getFullYear();
    const mesNum = parseInt(mesStr, 10) || (new Date().getMonth() + 1);

    const dataRef = new Date(anoNum, (mesNum - 1) + variacaoMeses, 1);
    const anoFinal = dataRef.getFullYear();
    const mesFinal = String(dataRef.getMonth() + 1).padStart(2, "0");
    return `${anoFinal}-${mesFinal}`;
}

export function resetarEstadoFocoAdmin() {
    focoIntegranteAdminId = "";
    mesRendimentoAdmin = obterDataLocalIso().slice(0, 7);
}