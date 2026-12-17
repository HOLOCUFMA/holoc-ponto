// ==========================================
// GERADOR DE DECLARAÇÃO OFICIAL (PDF 1 FOLHA A4) - HOLOC UFMA
// ==========================================
import {
    escaparHtml,
    formatarDataBr,
    formatarDataExtensoBr,
    formatarMinutosEmHoras,
    calcularMinutosSemSobreposicao,
    normalizarTexto,
    obterEquipesIntegrante
} from "../utils/helpers.js";

const NOMES_MESES = {
    "01": "Janeiro", "02": "Fevereiro", "03": "Março", "04": "Abril",
    "05": "Maio", "06": "Junho", "07": "Julho", "08": "Agosto",
    "09": "Setembro", "10": "Outubro", "11": "Novembro", "12": "Dezembro"
};

let obterEstadoAtual = () => ({});
let funcionarioDeclaracaoId = "";
let eventosInicializados = false;

// ==========================================
// 3 MODELOS OFICIAIS (Eixos V, III e II)
// ==========================================
function montarTextoDeclaracao(eixo, d) {
    const s = (v) => `<strong>${escaparHtml(v)}</strong>`;
    const base = `A Coordenação do <strong>Laboratório de Hospitalidade e Lazer (HOLOC)</strong>, vinculado ao Departamento de Turismo e Hotelaria (DETUH) e ao Centro de Ciências Sociais da Universidade Federal do Maranhão (UFMA), em São Luís – MA, declara`;

    if (eixo === "eixo_iii") {
        return `${base}, para fins de comprovação de participação em atividades e projetos de extensão, validação de atividades complementares na graduação (Eixo III — Atividades de Extensão), instrução de editais e atualização de Currículo Lattes, que ${s(d.nome)}, discente regularmente matriculado(a) sob o nº ${s(d.matricula)}, participou das ações de extensão desenvolvidas no âmbito deste laboratório na modalidade de ${s(d.vinculo)}, integrando a equipe de ${s(d.equipe)}, durante o período de ${s(d.periodo)}, tendo cumprido a carga horária total de ${s(d.cargaTotal)}, registradas no sistema de ponto eletrônico do HOLOC, conforme o demonstrativo mensal consolidado a seguir.`;
    }

    if (eixo === "eixo_ii") {
        return `${base}, para fins de comprovação de participação em atividades e projetos de pesquisa, validação de atividades complementares na graduação (Eixo II — Atividades de Pesquisa), instrução de editais e atualização de Currículo Lattes, que ${s(d.nome)}, discente regularmente matriculado(a) sob o nº ${s(d.matricula)}, participou das atividades de pesquisa desenvolvidas no âmbito deste laboratório na modalidade de ${s(d.vinculo)}, integrando a equipe de ${s(d.equipe)}, durante o período de ${s(d.periodo)}, tendo cumprido a carga horária total de ${s(d.cargaTotal)}, registradas no sistema de ponto eletrônico do HOLOC, conforme o demonstrativo mensal consolidado a seguir.`;
    }

    return `${base}, para fins de comprovação de participação em núcleo/laboratório institucionalizado e validação de atividades complementares na graduação (Eixo V — Outras Atividades Estabelecidas pelo Projeto Pedagógico), que ${s(d.nome)}, discente regularmente matriculado(a) sob o nº ${s(d.matricula)}, integrou regularmente as atividades deste laboratório na modalidade de ${s(d.vinculo)}, atuando na equipe de ${s(d.equipe)}, durante o período de ${s(d.periodo)}, tendo cumprido a carga horária total de ${s(d.cargaTotal)}, registradas no sistema de ponto eletrônico do HOLOC, conforme o demonstrativo mensal consolidado a seguir.`;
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

    document.getElementById("selectEixoDeclaracao")?.addEventListener("change", () => {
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

    const selEixo = document.getElementById("selectEixoDeclaracao");
    if (selEixo) {
        const eqsNorm = obterEquipesIntegrante(estado.funcionarios[funcId]).map((e) => normalizarTexto(e));
        if (eqsNorm.includes("extensao") && !eqsNorm.includes("pesquisa")) {
            selEixo.value = "eixo_iii";
        } else if (eqsNorm.includes("pesquisa") && !eqsNorm.includes("extensao")) {
            selEixo.value = "eixo_ii";
        } else {
            selEixo.value = "eixo_v";
        }
    }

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
            return `<option value="${escaparHtml(p.id)}">${escaparHtml(p.nome + sufixo)}</option>`;
        }).join("");

    select.value = ativoId && estado.periodos?.[ativoId] ? ativoId : "__TODOS__";
}

// ==========================================
// PREENCHIMENTO DA FOLHA A4 ÚNICA (SEM DIAS VÁLIDOS)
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
    const eixoSelecionado = document.getElementById("selectEixoDeclaracao")?.value || "eixo_v";

    // Filtra registros pela equipe correta de cada eixo (Eixo V soma tudo sem sobreposição)
    const registros = Object.values(estado.registros || {})
        .filter((r) => {
            if (!r || r.funcionarioId !== funcionarioDeclaracaoId) return false;
            if (!r.data || !r.horaEntrada || !r.horaSaida) return false;

            const eqRegNorm = normalizarTexto(r.categoria || func.categoria || "Extensão");
            if (eixoSelecionado === "eixo_iii" && !eqRegNorm.includes("extens")) return false;
            if (eixoSelecionado === "eixo_ii" && !eqRegNorm.includes("pesquisa")) return false;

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

    // Soma horas sem duplicar intervalos sobrepostos no mesmo dia
    const { totalMinutos: totalMinutosGeral, minutosPorDia } = calcularMinutosSemSobreposicao(registros);

    let primeiraData = "";
    let ultimaData = "";
    const mesesMap = new Map();

    Array.from(minutosPorDia.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .forEach(([dataIso, minsDia]) => {
            if (!primeiraData || dataIso < primeiraData) primeiraData = dataIso;
            if (!ultimaData || dataIso > ultimaData) ultimaData = dataIso;
            const mesChave = dataIso.slice(0, 7);
            mesesMap.set(mesChave, (mesesMap.get(mesChave) || 0) + minsDia);
        });

    const linhasTabela = Array.from(mesesMap.entries()).map(([mesChave, minsMes]) => {
        const [ano, mes] = mesChave.split("-");
        const rotuloMes = `${NOMES_MESES[mes] || mes}/${ano}`;
        return `
            <tr>
                <td>${escaparHtml(rotuloMes)}</td>
                <td>${escaparHtml(formatarMinutosEmHoras(minsMes))}</td>
            </tr>
        `;
    });

    if (linhasTabela.length > 0) {
        linhasTabela.push(`
            <tr style="background:#f1f5f9; font-weight:700;">
                <td>Total Geral</td>
                <td>${escaparHtml(formatarMinutosEmHoras(totalMinutosGeral))}</td>
            </tr>
        `);
    }

    const vinculoTexto = (func.vinculo || func.tipo || "").toLowerCase() === "bolsista"
        ? "Bolsista"
        : "Voluntário(a)";

    let periodoDescricao = "todo o vínculo cadastrado";
    if (periodoObj) {
        periodoDescricao = `${periodoObj.nome} (${formatarDataBr(periodoObj.dataInicio)} a ${formatarDataBr(periodoObj.dataFim)})`;
    } else if (primeiraData && ultimaData) {
        periodoDescricao = `${formatarDataBr(primeiraData)} a ${formatarDataBr(ultimaData)}`;
    }

    const equipeTexto = eixoSelecionado === "eixo_iii"
        ? "Extensão"
        : eixoSelecionado === "eixo_ii"
            ? "Pesquisa"
            : obterEquipesIntegrante(func).join(" / ");

    const paragrafoEl = document.getElementById("declTextoParagrafo");
    if (paragrafoEl) {
        paragrafoEl.innerHTML = montarTextoDeclaracao(eixoSelecionado, {
            nome: func.nome || "—",
            matricula: func.matricula || "Não informada",
            vinculo: vinculoTexto,
            equipe: equipeTexto,
            periodo: periodoDescricao,
            cargaTotal: formatarMinutosEmHoras(totalMinutosGeral)
        });
    }

    const tbody = document.getElementById("declTabelaCorpo");
    if (tbody) {
        tbody.innerHTML = linhasTabela.length > 0
            ? linhasTabela.join("")
            : `<tr><td colspan="2">Nenhum registro concluído nesta equipe/eixo para o período selecionado.</td></tr>`;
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

    const codigoVerificacao = `HOLOC-${hoje.getFullYear()}-${funcionarioDeclaracaoId.slice(-5).toUpperCase()}-${String(totalMinutosGeral).padStart(4, "0")}`;
    definirTexto("declCodigoVerificacao", codigoVerificacao);

    const btnImprimir = document.getElementById("btnImprimirDeclaracao");
    if (btnImprimir) {
        btnImprimir.disabled = totalMinutosGeral <= 0;
    }
}

function definirTexto(id, texto) {
    const el = document.getElementById(id);
    if (el) el.textContent = texto;
}
