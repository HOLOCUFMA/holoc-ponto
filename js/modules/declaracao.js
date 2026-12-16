// ==========================================
// GERADOR DE DECLARAÇÃO OFICIAL (PDF) - HOLOC UFMA
// ==========================================
import {
    escaparHtml,
    formatarDataBr,
    formatarDataExtensoBr,
    formatarMinutosEmHoras,
    calcularMinutosRegistro
} from "../utils/helpers.js";

let obterEstadoAtual = () => ({});
let funcionarioDeclaracaoId = "";
let eventosInicializados = false;

const DIAS_SEMANA = [
    "Domingo",
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado"
];

function obterDiaSemanaPtBr(dataIso) {
    if (!dataIso || !dataIso.includes("-")) return "—";
    const dt = new Date(`${dataIso}T12:00:00`);
    if (Number.isNaN(dt.getTime())) return "—";
    return DIAS_SEMANA[dt.getDay()] || "—";
}

// ==========================================
// INICIALIZAÇÃO DE EVENTOS
// ==========================================
export function inicializarEventosDeclaracao(getEstadoFn) {
    if (typeof getEstadoFn === "function") {
        obterEstadoAtual = getEstadoFn;
    }
    if (eventosInicializados) return;
    eventosInicializados = true;

    document.getElementById("selectPeriodoDeclaracao")?.addEventListener("change", () => {
        renderizarConteudoDeclaracao();
    });

    document.getElementById("btnImprimirDeclaracao")?.addEventListener("click", () => {
        window.print();
    });
}

// ==========================================
// ABERTURA E FECHAMENTO DO MODAL
// ==========================================
export function abrirModalDeclaracao(funcId, estadoParam) {
    const modal = document.getElementById("modalDeclaracao");
    const estado = estadoParam || obterEstadoAtual();
    if (!modal || !funcId || !estado?.funcionarios?.[funcId]) return;

    funcionarioDeclaracaoId = funcId;
    preencherSeletorPeriodosDeclaracao(estado);
    renderizarConteudoDeclaracao(estado);
    modal.classList.add("aberto");
}

export function fecharModalDeclaracao() {
    document.getElementById("modalDeclaracao")?.classList.remove("aberto");
}

function preencherSeletorPeriodosDeclaracao(estado) {
    const select = document.getElementById("selectPeriodoDeclaracao");
    if (!select) return;

    const ativoId = estado.configuracoes?.periodoAtivoId || "";
    const periodos = Object.entries(estado.periodos || {})
        .map(([id, p]) => ({ id, ...p }))
        .sort((a, b) => (b.dataInicio || "").localeCompare(a.dataInicio || ""));

    select.innerHTML =
        `<option value="__TODOS__">Todos os períodos registrados</option>` +
        periodos.map((p) => {
            const sufixo = p.id === ativoId ? " (Ativo)" : "";
            return `<option value="${p.id}">${escaparHtml(p.nome + sufixo)}</option>`;
        }).join("");

    select.value = ativoId && estado.periodos?.[ativoId] ? ativoId : "__TODOS__";
}

// ==========================================
// PREENCHIMENTO DA FOLHA A4 DA DECLARAÇÃO
// ==========================================
function renderizarConteudoDeclaracao(estadoParam) {
    const estado = estadoParam || obterEstadoAtual();
    const func = estado.funcionarios?.[funcionarioDeclaracaoId];
    if (!func) return;

    const selectPeriodo = document.getElementById("selectPeriodoDeclaracao");
    const periodoEscolhidoId = selectPeriodo?.value || "__TODOS__";
    const periodoObj = periodoEscolhidoId !== "__TODOS__"
        ? estado.periodos?.[periodoEscolhidoId]
        : null;

    const registros = Object.values(estado.registros || {})
        .filter((r) => {
            if (!r || r.funcionarioId !== funcionarioDeclaracaoId) return false;
            if (!r.horaEntrada || !r.horaSaida) return false;
            if (!periodoObj) return true;

            const porId = r.periodoId === periodoEscolhidoId;
            const porIntervalo = Boolean(
                periodoObj.dataInicio &&
                periodoObj.dataFim &&
                r.data >= periodoObj.dataInicio &&
                r.data <= periodoObj.dataFim
            );
            return porId || porIntervalo;
        })
        .sort((a, b) => `${a.data} ${a.horaEntrada}`.localeCompare(`${b.data} ${b.horaEntrada}`));

    let totalMinutos = 0;
    let primeiraData = "";
    let ultimaData = "";

    const linhasTabela = registros.map((r) => {
        const mins = calcularMinutosRegistro(r);
        totalMinutos += mins;

        if (r.data) {
            if (!primeiraData || r.data < primeiraData) primeiraData = r.data;
            if (!ultimaData || r.data > ultimaData) ultimaData = r.data;
        }

        return `
            <tr>
                <td>${escaparHtml(formatarDataBr(r.data))}</td>
                <td>${escaparHtml(obterDiaSemanaPtBr(r.data))}</td>
                <td>${escaparHtml(r.horaEntrada)}</td>
                <td>${escaparHtml(r.horaSaida)}</td>
                <td>${escaparHtml(formatarMinutosEmHoras(mins))}</td>
            </tr>
        `;
    });

    const vinculoTexto = (func.vinculo || func.tipo || "").toLowerCase() === "bolsista"
        ? "Bolsista"
        : "Voluntário(a)";

    let periodoDescricao = "todo o vínculo cadastrado";
    if (periodoObj) {
        periodoDescricao = `${periodoObj.nome} (${formatarDataBr(periodoObj.dataInicio)} a ${formatarDataBr(periodoObj.dataFim)})`;
    } else if (primeiraData && ultimaData) {
        periodoDescricao = `${formatarDataBr(primeiraData)} a ${formatarDataBr(ultimaData)}`;
    }

    const qtdTurnos = registros.length;
    const turnosTexto = `${qtdTurnos} ${qtdTurnos === 1 ? "turno registrado" : "turnos registrados"}`;

    definirTexto("declNomeIntegrante", func.nome || "—");
    definirTexto("declVinculoIntegrante", vinculoTexto);
    definirTexto("declEquipeIntegrante", func.categoria || "Extensão / Pesquisa");
    definirTexto("declPeriodoTexto", periodoDescricao);
    definirTexto("declTotalHoras", formatarMinutosEmHoras(totalMinutos));
    definirTexto("declTotalTurnos", turnosTexto);

    const tbody = document.getElementById("declTabelaCorpo");
    if (tbody) {
        tbody.innerHTML = linhasTabela.length > 0
            ? linhasTabela.join("")
            : `<tr><td colspan="5">Nenhum turno concluído encontrado para o período selecionado.</td></tr>`;
    }

    const hoje = new Date();
    definirTexto("declDataEmissao", formatarDataExtensoBr(hoje));
    definirTexto(
        "declNomeCoord",
        estado.configuracoes?.assinaturaCoord?.trim() || "Coordenação do HOLOC / UFMA"
    );
    definirTexto(
        "declCargoCoord",
        estado.configuracoes?.cargoCoord?.trim() || "Laboratório de Hospitalidade e Lazer · DETUH / UFMA"
    );

    const codigoVerificacao = `HOLOC-${hoje.getFullYear()}-${funcionarioDeclaracaoId.slice(-5).toUpperCase()}-${String(totalMinutos).padStart(4, "0")}`;
    definirTexto("declCodigoVerificacao", codigoVerificacao);

    const btnImprimir = document.getElementById("btnImprimirDeclaracao");
    if (btnImprimir) {
        btnImprimir.disabled = qtdTurnos === 0;
    }
}

function definirTexto(id, texto) {
    const el = document.getElementById(id);
    if (el) el.textContent = texto;
}