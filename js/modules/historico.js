// ==========================================
// MÓDULO DE QUADROS LATERAIS E HISTÓRICO PÚBLICO - HOLOC UFMA
// ==========================================
import {
    escaparHtml,
    formatarDataBr,
    formatarDiaSemanaBr,
    obterDataLocalIso,
    formatarMinutosEmHoras,
    calcularMinutosRegistro,
    normalizarTexto,
    obterEquipesIntegrante,
    obterPeriodoPorData
} from "../utils/helpers.js";
import { calcularEstatisticasConquistas } from "./conquistas.js";
import { obterIconeSvgConquista } from "./icones_conquistas.js";

const diasExpandidos = new Set([obterDataLocalIso()]);

// ==========================================
// 1. QUADROS LATERAIS (EXTENSÃO E PESQUISA)
// ==========================================
export function renderizarQuadrosLaterais(estado, periodoSelecionadoId) {
    const hojeIso = obterDataLocalIso();
    const registros = Object.values(estado.registros || {});
    const funcionarios = Object.entries(estado.funcionarios || {})
        .map(([id, f]) => ({ id, ...f }));

    // Identifica quem está com ponto em aberto hoje (presente no laboratório agora)
    const presentesAgoraSet = new Set();
    registros.forEach((r) => {
        if (r && r.data === hojeIso && r.horaEntrada && !r.horaSaida && r.funcionarioId) {
            presentesAgoraSet.add(r.funcionarioId);
        }
    });

    // Determina o período de referência para somar as horas nos quadros
    const periodoId = periodoSelecionadoId || obterPeriodoPorData(estado.periodos, hojeIso, estado.configuracoes?.periodoAtivoId || "");
    const periodoObj = periodoId ? estado.periodos?.[periodoId] : null;

    // Calcula minutos separados por (integrante + equipe do registro) para nunca duplicar horas
    const minutosPorFuncEquipe = {};
    registros.forEach((r) => {
        if (!r || !r.funcionarioId || !r.horaEntrada || !r.horaSaida) return;
        if (periodoObj) {
            const pertence = r.periodoId === periodoId ||
                (periodoObj.dataInicio && periodoObj.dataFim && r.data >= periodoObj.dataInicio && r.data <= periodoObj.dataFim);
            if (!pertence) return;
        }
        const mins = calcularMinutosRegistro(r);
        if (mins > 0) {
            const eqNorm = normalizarTexto(r.categoria || "Extensão");
            const chave = `${r.funcionarioId}__${eqNorm}`;
            minutosPorFuncEquipe[chave] = (minutosPorFuncEquipe[chave] || 0) + mins;
        }
    });

    // Resumo rápido de hoje no card abaixo dos botões de ponto
    const resumoHojeEl = document.getElementById("resumoHistHoje");
    if (resumoHojeEl) {
        const qtdHoje = registros.filter((r) => r && r.data === hojeIso).length;
        resumoHojeEl.textContent = qtdHoje === 0
            ? "Hoje · nenhum registro ainda"
            : `Hoje · ${qtdHoje} registro${qtdHoje > 1 ? "s" : ""}`;
    }

    // Coleta todas as equipes cadastradas (Extensão, Pesquisa, extras como Estágio) respeitando quadros ocultos
    const nomesEquipes = new Map();
    ["Extensão", "Pesquisa"].forEach((n) => nomesEquipes.set(normalizarTexto(n), n));
    Object.values(estado.categorias || {}).forEach((val) => {
        const n = typeof val === "string" ? val.trim() : String(val?.nome || "").trim();
        if (n) nomesEquipes.set(normalizarTexto(n), n);
    });
    const ocultosMap = estado.configuracoes?.quadrosOcultos || {};
    const equipesVisiveis = Array.from(nomesEquipes.entries())
        .filter(([norm]) => !ocultosMap[norm])
        .map(([norm, nome]) => ({ norm, nome }));

    const ativos = funcionarios.filter((f) => f.ativo !== false);
    const ordenarMembros = (a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        if (b.minutos !== a.minutos) return b.minutos - a.minutos;
        return (a.nome || "").localeCompare(b.nome || "", "pt-BR");
    };

    const statsConq = calcularEstatisticasConquistas(estado);
    const gridContainer = document.getElementById("gridQuadrosEquipes");
    if (!gridContainer) return;

    const totalVis = equipesVisiveis.length;
    if (totalVis === 0) {
        gridContainer.innerHTML = `<div class="card-painel" style="padding:18px; text-align:center; color:var(--texto-suave);">Nenhum quadro visível. Reative em Administração → Períodos e Equipes.</div>`;
        return;
    }

    gridContainer.innerHTML = equipesVisiveis.map(({ norm, nome }, idx) => {
        const membros = ativos
            .filter((f) => obterEquipesIntegrante(f).map((e) => normalizarTexto(e)).includes(norm))
            .map((f) => ({
                ...f,
                minutos: minutosPorFuncEquipe[`${f.id}__${norm}`] || 0,
                online: presentesAgoraSet.has(f.id)
            }))
            .sort(ordenarMembros);

        const isExt = norm === "extensao";
        const isPesq = norm === "pesquisa";
        const isEstagio = norm === "estagio";
        const paletaExtra = [
            { cor: "#a855f7", clara: "#d8b4fe", bg: "rgba(168, 85, 247, 0.14)", bd: "rgba(192, 132, 252, 0.45)" },
            { cor: "#38bdf8", clara: "#7dd3fc", bg: "rgba(56, 189, 248, 0.14)", bd: "rgba(125, 211, 252, 0.45)" },
            { cor: "#ec4899", clara: "#f9a8d4", bg: "rgba(236, 72, 153, 0.14)", bd: "rgba(244, 114, 182, 0.45)" },
            { cor: "#84cc16", clara: "#bef264", bg: "rgba(132, 204, 22, 0.14)",  bd: "rgba(163, 230, 53, 0.45)" },
            { cor: "#818cf8", clara: "#c7d2fe", bg: "rgba(129, 140, 248, 0.14)", bd: "rgba(165, 180, 252, 0.45)" },
            { cor: "#fb7185", clara: "#fda4af", bg: "rgba(251, 113, 133, 0.14)", bd: "rgba(253, 164, 175, 0.45)" }
        ];
        const ehExtra = !isExt && !isPesq;
        const extraIdx = ehExtra
            ? equipesVisiveis.slice(0, idx).filter((e) => e.norm !== "extensao" && e.norm !== "pesquisa").length
            : 0;
        const pExtra = ehExtra ? paletaExtra[extraIdx % paletaExtra.length] : null;
        const styleExtra = pExtra
            ? ` style="--extra-cor:${pExtra.cor};--extra-clara:${pExtra.clara};--extra-bg:${pExtra.bg};--extra-bd:${pExtra.bd};"`
            : "";
        const classeQuadro = isExt ? "quadro-extensao" : isPesq ? "quadro-pesquisa" : "quadro-extra-paleta";
        const classeTag = isExt ? "extensao" : isPesq ? "pesquisa" : "extra-paleta";
        const classeCorNome = isExt ? "cor-extensao" : isPesq ? "cor-pesquisa" : "cor-extra-paleta";
        const spanTotal = (totalVis >= 3 && totalVis % 2 === 1 && idx === totalVis - 1) ? " quadro-largura-total" : "";
        const listaHtml = gerarHtmlListaQuadro(membros, classeCorNome, statsConq);

        return `
            <article class="card-painel quadro-equipe ${classeQuadro}${spanTotal}"${styleExtra}>
                <div class="quadro-cabecalho">
                    <div>
                        <span class="etiqueta-equipe ${classeTag}">${escaparHtml(nome)}</span>
                        <h2>Quadro de Horas · ${escaparHtml(nome)}</h2>
                    </div>
                    <span class="contador-membros-quadro">${membros.length}</span>
                </div>
                <div class="lista-quadro-scroll">${listaHtml}</div>
            </article>
        `;
    }).join("");
}

function gerarHtmlListaQuadro(membros, classeCorNome, statsConq) {
    if (membros.length === 0) {
        return `
            <ul>
                <li class="item-quadro-membro" style="justify-content:center; color:var(--texto-suave); font-style:italic;">
                    Nenhum integrante nesta equipe
                </li>
            </ul>
        `;
    }

    const itensHtml = membros.map((m) => {
        const isBolsista = (m.vinculo || m.tipo || "").toLowerCase() === "bolsista";
        const todasConqs = statsConq?.conquistasDetalhadasPorFunc?.get(m.id) || [];
        const coroasPerdidas = statsConq?.coroasPerdidasPorFunc?.get(m.id) || [];
        const progresso = statsConq?.progressoPorFunc?.get(m.id) || { comBarra: [], coroasEmDisputa: [], secretasQtd: 0 };
        const conqsVis = todasConqs.slice(0, 4);
        const conqsExtras = todasConqs.slice(4);
        const fmtPct = (v) => String(v.toFixed(1)).replace(".0", "");
        const selosBadges = conqsVis.map((c, idx) => {
            const qtdTxt = `${c.quantidade} ${c.quantidade === 1 ? "pessoa" : "pessoas"} (${fmtPct(c.percentual)}%)`;
            const classeDestaque = idx === 0 ? " selo-icone-destaque" : "";
            const dispAttr = c.disputavel ? ` data-selo-disp="1"` : "";
            const tomadaTxt = (c.disputavel && c.coroaInfo?.donoAnteriorNome)
                ? `Tomada de ${c.coroaInfo.donoAnteriorNome.split(" ")[0]}${c.coroaInfo.dataTrocaBr ? ` em ${c.coroaInfo.dataTrocaBr}` : ""}`
                : "";
            const tomadaAttr = tomadaTxt ? ` data-selo-tomada="${escaparHtml(tomadaTxt)}"` : "";
            return `<span class="selo selo-icone-only${classeDestaque} selo-tier-${c.tier.id}" tabindex="0" aria-label="${escaparHtml(c.nome)}" data-selo-nome="${escaparHtml(c.nome)}" data-selo-rar="${escaparHtml(c.tier.nome)}" data-selo-rar-id="${c.tier.id}" data-selo-desc="${escaparHtml(c.tooltip)}" data-selo-qtd="${escaparHtml(qtdTxt)}" data-selo-extra="${escaparHtml(c.detalheExtra || "")}" data-selo-tipo="${escaparHtml(c.tipoRotulo || "")}"${dispAttr}${tomadaAttr}><i>${obterIconeSvgConquista(c)}</i></span>`;
        }).join("");

        const payload = JSON.stringify({
            membro: m.nome,
            periodoNome: statsConq?.periodoAtivoNome || "Ciclo atual",
            total: todasConqs.length,
            itens: todasConqs.map((c) => ({
                id: c.id,
                nome: c.nome,
                icone: c.icone,
                rar: c.tier.nome,
                rarId: c.tier.id,
                rarOrd: c.tier.ordem,
                tipo: c.disputavel ? "coroa" : (c.isCustom ? "manual" : (c.tier.id === "eterna" ? "eterna" : (c.tipo || "periodo"))),
                tipoRotulo: c.tipoRotulo || "",
                disp: Boolean(c.disputavel),
                desc: c.tooltip,
                qtd: `${c.quantidade} ${c.quantidade === 1 ? "pessoa" : "pessoas"} (${fmtPct(c.percentual)}%)`,
                extra: c.detalheExtra || "",
                tomadaDe: (c.disputavel && c.coroaInfo?.donoAnteriorNome) ? c.coroaInfo.donoAnteriorNome : "",
                dataTrocaBr: (c.disputavel && c.coroaInfo?.dataTrocaBr) ? c.coroaInfo.dataTrocaBr : ""
            })),
            coroasPerdidas,
            progresso
        });

        let maisHtml = "";
        if (conqsExtras.length > 0) {
            maisHtml = `<button type="button" class="selo-mais-pill" title="Ver todas as conquistas" data-selo-modal="${escaparHtml(payload)}">+${conqsExtras.length}</button>`;
        } else if (todasConqs.length > 0 || coroasPerdidas.length > 0 || (progresso.comBarra?.length > 0)) {
            maisHtml = `<button type="button" class="selo-mais-pill selo-mais-ver" title="Ver conquistas e progresso" data-selo-modal="${escaparHtml(payload)}">▾</button>`;
        }
        const selosHtml = (todasConqs.length > 0 || coroasPerdidas.length > 0)
            ? `<div class="quadro-selos-linha">${selosBadges}${maisHtml}</div>`
            : "";
        return `
            <li class="item-quadro-membro item-quadro-com-selos">
                <div class="quadro-membro-topo">
                    <div class="quadro-membro-ident">
                        ${m.online ? `<span class="dot-online" title="Presente agora no laboratório"></span>` : ""}
                        <span class="${classeCorNome} quadro-membro-nome">
                            ${escaparHtml(m.nome)}
                        </span>
                        ${isBolsista ? `<span class="quadro-estrela-bolsista" title="Bolsista (12h/sem)">★</span>` : ""}
                    </div>
                    <span class="badge-horas-lateral">${escaparHtml(formatarMinutosEmHoras(m.minutos))}</span>
                </div>
                ${selosHtml}
            </li>
        `;
    }).join("");

    return `<ul>${itensHtml}</ul>`;
}

// ==========================================
// 2. HISTÓRICO PÚBLICO AGRUPADO POR DATA E FILTROS
// ==========================================
function formatarHoraComSegundos(horaBruta) {
    const str = String(horaBruta || "").trim();
    if (!str) return "—";
    if (/^\d{2}:\d{2}:\d{2}/.test(str)) return str.slice(0, 8);
    if (/^\d{2}:\d{2}$/.test(str)) return `${str}:00`;
    return str;
}

function resolverNomePeriodoRegistro(reg, periodosMap) {
    if (reg.periodoId && periodosMap?.[reg.periodoId]?.nome) {
        return periodosMap[reg.periodoId].nome;
    }
    if (reg.data && periodosMap) {
        const encontrado = Object.values(periodosMap).find(
            (p) => p && p.dataInicio && p.dataFim && reg.data >= p.dataInicio && reg.data <= p.dataFim
        );
        if (encontrado?.nome) return encontrado.nome;
    }
    return "—";
}

export function renderizarHistoricoPublico(estado) {
    const tbody = document.getElementById("tbodyHistoricoPublico");
    if (!tbody) return;

    preencherOpcoesFiltrosHistorico(estado);

    const termoBusca = normalizarTexto(document.getElementById("filtroHistNome")?.value || "");
    const filtroCat = document.getElementById("filtroHistCategoria")?.value || "";
    const filtroPeriodo = document.getElementById("filtroHistPeriodo")?.value || "";
    const filtroData = document.getElementById("filtroHistData")?.value || "";

    const periodoObj = filtroPeriodo ? estado.periodos?.[filtroPeriodo] : null;

    const filtrados = Object.entries(estado.registros || {})
        .map(([id, r]) => {
            const func = estado.funcionarios?.[r.funcionarioId];
            return {
                id,
                ...r,
                nomeExibicao: func ? func.nome : (r.nome || "Integrante"),
                categoriaExibicao: r.categoria || (func ? func.categoria : "Sem equipe"),
                isMultiEquipe: func ? obterEquipesIntegrante(func).length > 1 : false,
                periodoExibicao: resolverNomePeriodoRegistro(r, estado.periodos)
            };
        })
        .filter((r) => {
            if (!r.data || !r.horaEntrada) return false;
            if (termoBusca && !normalizarTexto(r.nomeExibicao).includes(termoBusca)) return false;
            if (filtroCat === "__MULTI__" && !r.isMultiEquipe) return false;
            if (filtroCat && filtroCat !== "__MULTI__" && normalizarTexto(r.categoriaExibicao) !== normalizarTexto(filtroCat)) return false;
            if (filtroData && r.data !== filtroData) return false;
            if (periodoObj) {
                const pertence = r.periodoId === filtroPeriodo ||
                    (periodoObj.dataInicio && periodoObj.dataFim && r.data >= periodoObj.dataInicio && r.data <= periodoObj.dataFim);
                if (!pertence) return false;
            }
            return true;
        })
        .sort((a, b) => `${b.data} ${b.horaEntrada}`.localeCompare(`${a.data} ${a.horaEntrada}`));

    if (filtrados.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="color:var(--texto-suave); padding:18px;">Nenhum registro encontrado para os filtros aplicados.</td></tr>`;
        return;
    }

    // Agrupa por data (máximo de 200 registros mais recentes para manter fluidez)
    const gruposPorData = new Map();
    filtrados.slice(0, 200).forEach((r) => {
        if (!gruposPorData.has(r.data)) gruposPorData.set(r.data, []);
        gruposPorData.get(r.data).push(r);
    });

    let html = "";
    gruposPorData.forEach((itensDia, dataIso) => {
        const recolhido = !diasExpandidos.has(dataIso);
        const diaSemana = formatarDiaSemanaBr(dataIso);

        html += `
            <tr class="tr-dia-header" data-dia-toggle="${escaparHtml(dataIso)}">
                <td colspan="6">
                    <span class="toggle-icon ${recolhido ? "fechado" : ""}">▼</span>
                    ${escaparHtml(formatarDataBr(dataIso))} — ${escaparHtml(diaSemana)}
                    <span style="font-weight:500; color:var(--texto-suave); margin-left:8px;">(${itensDia.length} registro${itensDia.length > 1 ? "s" : ""})</span>
                </td>
            </tr>
        `;

        itensDia.forEach((r) => {
            const mins = r.horaSaida ? calcularMinutosRegistro(r) : 0;
            const duracaoTexto = r.horaSaida ? formatarMinutosEmHoras(mins) : "Em andamento";
            const catNorm = normalizarTexto(r.categoriaExibicao);
            const classeCor = catNorm === "extensao"
                ? "cor-extensao"
                : catNorm === "pesquisa"
                    ? "cor-pesquisa"
                    : "cor-outros";

            html += `
                <tr data-dia-item="${escaparHtml(dataIso)}" style="${recolhido ? "display:none;" : ""}">
                    <td style="text-align:left; font-weight:600;">
                        ${escaparHtml(r.nomeExibicao)}
                        ${r.ajusteManual ? `<span class="badge-auto" title="Ajustado pela coordenação">Ajustado</span>` : ""}
                        ${r.ajusteAutomatico ? `<span class="badge-auto" title="Saída preenchida automaticamente após 20h sem registro">Saída Auto</span>` : ""}
                    </td>
                    <td class="${classeCor}" style="font-weight:600;">${escaparHtml(r.categoriaExibicao)}</td>
                    <td style="color:var(--texto-secundario);">${escaparHtml(r.periodoExibicao)}</td>
                    <td style="font-variant-numeric:tabular-nums;">${escaparHtml(formatarHoraComSegundos(r.horaEntrada))}</td>
                    <td style="font-variant-numeric:tabular-nums;">${r.horaSaida ? escaparHtml(formatarHoraComSegundos(r.horaSaida)) : "—"}</td>
                    <td style="font-variant-numeric:tabular-nums; font-weight:600;">${escaparHtml(duracaoTexto)}</td>
                </tr>
            `;
        });
    });

    tbody.innerHTML = html;
}

function preencherOpcoesFiltrosHistorico(estado) {
    const selectCat = document.getElementById("filtroHistCategoria");
    const selectPeriodo = document.getElementById("filtroHistPeriodo");

    if (selectCat) {
        const valorAtual = selectCat.value;
        const cats = new Set(["Extensão", "Pesquisa"]);
        Object.values(estado.categorias || {}).forEach((c) => {
            const nome = typeof c === "string" ? c : c?.nome;
            if (nome) cats.add(nome);
        });
        Object.values(estado.funcionarios || {}).forEach((f) => {
            if (f?.categoria) cats.add(f.categoria);
        });

        selectCat.innerHTML = `<option value="">Todas as equipes</option>` +
            `<option value="__MULTI__">Multi-equipe (2+ equipes)</option>` +
            Array.from(cats).map((c) => `<option value="${escaparHtml(c)}">${escaparHtml(c)}</option>`).join("");
        if (valorAtual) selectCat.value = valorAtual;
    }

    if (selectPeriodo) {
        const valorAtual = selectPeriodo.value;
        const periodos = Object.entries(estado.periodos || {})
            .map(([id, p]) => ({ id, ...p }))
            .sort((a, b) => (b.dataInicio || "").localeCompare(a.dataInicio || ""));

        selectPeriodo.innerHTML = `<option value="">Todos os períodos</option>` +
            periodos.map((p) => `<option value="${p.id}">${escaparHtml(p.nome)}</option>`).join("");
        if (valorAtual) selectPeriodo.value = valorAtual;
    }
}

export function alternarGrupoDiaHistorico(dataIso) {
    if (!dataIso) return;
    const vaiRecolher = diasExpandidos.has(dataIso);
    if (vaiRecolher) {
        diasExpandidos.delete(dataIso);
    } else {
        diasExpandidos.add(dataIso);
    }

    const header = document.querySelector(`tr[data-dia-toggle="${CSS.escape(dataIso)}"] .toggle-icon`);
    if (header) header.classList.toggle("fechado", vaiRecolher);

    document.querySelectorAll(`tr[data-dia-item="${CSS.escape(dataIso)}"]`).forEach((tr) => {
        tr.style.display = vaiRecolher ? "none" : "";
    });
}

export function limparFiltrosHistoricoPublico(estado) {
    const nomeEl = document.getElementById("filtroHistNome");
    const catEl = document.getElementById("filtroHistCategoria");
    const perEl = document.getElementById("filtroHistPeriodo");
    const dataEl = document.getElementById("filtroHistData");

    if (nomeEl) nomeEl.value = "";
    if (catEl) catEl.value = "";
    if (perEl) perEl.value = "";
    if (dataEl) dataEl.value = "";

    renderizarHistoricoPublico(estado);
}