// ==========================================
// MÓDULO DE CONQUISTAS, SELOS E RARIDADE - HOLOC UFMA
// ==========================================
import {
    normalizarTexto,
    obterDataLocalIso,
    calcularMinutosRegistro,
    calcularMinutosSemSobreposicao,
    obterPeriodoPorData
} from "../utils/helpers.js";

// Lista fechada dos 15 primeiros integrantes (10, 11 e 12/11/2026) — conquista única "Precursores"
const PRECURSORES_NOMES_NORMALIZADOS = new Set([
    "ana beatriz costa e costa",
    "andre felipe leis campos",
    "beatriz trindade da silva",
    "cristiane anne araujo silva machado",
    "edson bruno oliveira",
    "glauberson victor melo portugal parada",
    "joao henrique dos santos monteles",
    "larissa serra conder",
    "leandro gabriel pimenta dias costa",
    "marcos vinicius costa araujo",
    "maria madalena lima nascimento",
    "maria stefany oliveira costa",
    "maycon silva de araujo",
    "sabrina teles araujo",
    "yasmin rayanne silva moreira"
]);

// Turnos oficiais do HOLOC (em minutos desde 00:00)
const TURNO_MANHA_INI = 5 * 60 + 40;   // 05:40
const TURNO_MANHA_FIM = 12 * 60 + 30;  // 12:30
const TURNO_TARDE_INI = 12 * 60 + 31;  // 12:31
const TURNO_TARDE_FIM = 18 * 60 + 59;  // 18:59
const TURNO_NOITE_INI = 19 * 60;       // 19:00

const MINUTOS_DIA_VALIDO = 180;
const META_BOLSISTA_SEMANA = 720;
const META_VOLUNTARIO_SEMANA = 360;
const DIAS_BOLSISTA_SEMANA = 4;
const DIAS_VOLUNTARIO_SEMANA = 2;

export function ehPrecursor(nome) {
    return PRECURSORES_NOMES_NORMALIZADOS.has(normalizarTexto(nome || ""));
}

/**
 * Distribui os minutos de um registro entre os 3 turnos oficiais:
 * Manhã (05:40–12:30), Tarde (12:31–18:59) e Noite (19:00–05:39).
 */
export function distribuirMinutosPorTurno(horaEntrada, horaSaida) {
    const parseMin = (hStr) => {
        if (!hStr || !String(hStr).includes(":")) return null;
        const [h, m] = String(hStr).slice(0, 5).split(":").map(Number);
        if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
        return h * 60 + m;
    };

    const ini = parseMin(horaEntrada);
    let fim = parseMin(horaSaida);
    if (ini === null || fim === null) return { manha: 0, tarde: 0, noite: 0 };
    if (fim <= ini) fim += 1440; // vira a meia-noite

    let manha = 0;
    let tarde = 0;
    let noite = 0;

    for (let t = ini; t < fim; t++) {
        const mod = ((t % 1440) + 1440) % 1440;
        if (mod >= TURNO_MANHA_INI && mod <= TURNO_MANHA_FIM) {
            manha++;
        } else if (mod >= TURNO_TARDE_INI && mod <= TURNO_TARDE_FIM) {
            tarde++;
        } else if (mod >= TURNO_NOITE_INI || mod < TURNO_MANHA_INI) {
            noite++;
        }
    }
    return { manha, tarde, noite };
}

/**
 * Classifica o selo de turno com base nos minutos acumulados nos 3 turnos.
 * Tooltips no estilo Steam: não entregam a fórmula exata.
 */
export function classificarTurnoComTooltip(minutosManha, minutosTarde, minutosNoite = 0, incluirMorador = false) {
    const temManha = minutosManha >= 30;
    const temTarde = minutosTarde >= 30;
    const temNoite = minutosNoite >= 30;

    // Selo raro mensal: >= 3h (180 min) em cada um dos 3 turnos
    if (incluirMorador && minutosManha >= 180 && minutosTarde >= 180 && minutosNoite >= 180) {
        return {
            rotulo: "Morador do HOLOC",
            classe: "morador",
            tooltip: "Já pode deixar a escova de dente no armário."
        };
    }
    if (temManha && temTarde && temNoite) {
        return {
            rotulo: "Manhã, Tarde e Noite",
            classe: "noite-combo",
            tooltip: "Praticamente viu o dia inteiro passar."
        };
    }
    if (temManha && temTarde) {
        return {
            rotulo: "Manhã e Tarde",
            classe: "integral",
            tooltip: "De ponta a ponta no expediente."
        };
    }
    if (temManha && temNoite) {
        return {
            rotulo: "Manhã e Noite",
            classe: "noite-combo",
            tooltip: "Pausa só para respirar."
        };
    }
    if (temTarde && temNoite) {
        return {
            rotulo: "Tarde e Noite",
            classe: "noite-combo",
            tooltip: "Estendeu até apagar as luzes."
        };
    }
    if (temNoite) {
        return {
            rotulo: "Noite",
            classe: "noite",
            tooltip: "Quando o campus silencia."
        };
    }
    if (temManha) {
        return {
            rotulo: "Manhã",
            classe: "manha",
            tooltip: "O café ainda está quente."
        };
    }
    if (temTarde) {
        return {
            rotulo: "Tarde",
            classe: "tarde",
            tooltip: "No ritmo do sol a pino."
        };
    }

    const maior = Math.max(minutosManha, minutosTarde, minutosNoite);
    if (maior <= 0) {
        return { rotulo: "Sem turno", classe: "neutro", tooltip: "Nenhum turno recente registrado." };
    }
    if (minutosNoite === maior) {
        return { rotulo: "Noite", classe: "noite", tooltip: "Quando o campus silencia." };
    }
    if (minutosManha === maior) {
        return { rotulo: "Manhã", classe: "manha", tooltip: "O café ainda está quente." };
    }
    return { rotulo: "Tarde", classe: "tarde", tooltip: "No ritmo do sol a pino." };
}

/**
 * Calcula o intervalo dom–sáb da semana passada fechada em relação a dataRefIso.
 */
export function obterIntervaloSemanaPassada(dataRefIso = obterDataLocalIso()) {
    const [a, m, d] = dataRefIso.split("-").map(Number);
    const ref = new Date(a, m - 1, d);
    const dow = ref.getDay(); // 0=dom, 6=sáb
    const inicioSemanaAtual = new Date(ref);
    inicioSemanaAtual.setDate(ref.getDate() - dow);

    const inicioPassada = new Date(inicioSemanaAtual);
    inicioPassada.setDate(inicioSemanaAtual.getDate() - 7);

    const fimPassada = new Date(inicioSemanaAtual);
    fimPassada.setDate(inicioSemanaAtual.getDate() - 1);

    const fmt = (dt) => {
        const yy = dt.getFullYear();
        const mm = String(dt.getMonth() + 1).padStart(2, "0");
        const dd = String(dt.getDate()).padStart(2, "0");
        return `${yy}-${mm}-${dd}`;
    };

    return { inicio: fmt(inicioPassada), fim: fmt(fimPassada) };
}

/**
 * Retorna o selo de turno dinâmico baseado exclusivamente na semana passada fechada.
 */
export function calcularSeloTurnoSemanaPassada(funcId, estado, dataRefIso = obterDataLocalIso()) {
    const { inicio, fim } = obterIntervaloSemanaPassada(dataRefIso);
    let mManha = 0;
    let mTarde = 0;
    let mNoite = 0;

    Object.values(estado.registros || {}).forEach((r) => {
        if (!r || r.funcionarioId !== funcId || !r.data || !r.horaEntrada || !r.horaSaida) return;
        if (r.data < inicio || r.data > fim) return;
        const dist = distribuirMinutosPorTurno(r.horaEntrada, r.horaSaida);
        mManha += dist.manha;
        mTarde += dist.tarde;
        mNoite += dist.noite;
    });

    const total = mManha + mTarde + mNoite;
    const selo = classificarTurnoComTooltip(mManha, mTarde, mNoite, false);
    return { ...selo, inicio, fim, totalMinutos: total };
}

/**
 * Níveis de raridade dinâmicos (ajustados automaticamente ao total de integrantes ativos).
 */
export function calcularTierRaridade(percentual, fixaInalcancavel = false) {
    if (fixaInalcancavel) {
        return { id: "inalcancavel", nome: "Inalcançável", ordem: 0 };
    }
    if (percentual <= 0) {
        return { id: "ninguem", nome: "Ninguém ainda", ordem: 1 };
    }
    if (percentual <= 5) {
        return { id: "mitica", nome: "Mítica", ordem: 2 };
    }
    if (percentual <= 12) {
        return { id: "lendaria", nome: "Lendária", ordem: 3 };
    }
    if (percentual <= 22) {
        return { id: "epica", nome: "Épica", ordem: 4 };
    }
    if (percentual <= 35) {
        return { id: "ultra_rara", nome: "Ultra-rara", ordem: 5 };
    }
    if (percentual <= 50) {
        return { id: "rara", nome: "Rara", ordem: 6 };
    }
    if (percentual <= 70) {
        return { id: "incomum", nome: "Incomum", ordem: 7 };
    }
    return { id: "comum", nome: "Comum", ordem: 8 };
}

// Catálogo oficial de conquistas do HOLOC
export const CATALOGO_CONQUISTAS = [
    {
        id: "precursores",
        nome: "Precursores",
        icone: "❖",
        tipo: "evento",
        tipoRotulo: "Evento único",
        fixaInalcancavel: true,
        tooltip: "Estava aqui quando tudo começou.",
        regraAdmin: "Lista fechada dos 15 primeiros integrantes que registraram ponto nos dias 10, 11 e 12/11/2026."
    },
    {
        id: "morador_holoc",
        nome: "Morador do HOLOC",
        icone: "⌂",
        tipo: "mensal",
        tipoRotulo: "Mensal",
        fixaInalcancavel: false,
        tooltip: "Já pode deixar a escova de dente no armário.",
        regraAdmin: "≥ 3h (180 min) em cada um dos 3 turnos (Manhã, Tarde e Noite) no mês atual."
    },
    {
        id: "corujao",
        nome: "Corujão",
        icone: "☾",
        tipo: "mensal",
        tipoRotulo: "Mensal",
        fixaInalcancavel: false,
        tooltip: "O relógio virou e você continuou aqui.",
        regraAdmin: "≥ 3h (180 min) acumuladas no turno da Noite (19h–05h39) no mês atual."
    },
    {
        id: "madrugador",
        nome: "Madrugador",
        icone: "☼",
        tipo: "mensal",
        tipoRotulo: "Mensal",
        fixaInalcavel: false,
        tooltip: "Chegou antes da vassoura.",
        regraAdmin: "Pelo menos 3 dias distintos com entrada entre 05h40 e 07h30 no mês atual."
    },
    {
        id: "meta_em_dia",
        nome: "Meta em Dia",
        icone: "⚡",
        tipo: "mensal",
        tipoRotulo: "Mensal",
        fixaInalcavel: false,
        tooltip: "Constância silenciosa.",
        regraAdmin: "Cumpriu a meta semanal (horas e dias válidos ≥ 3h) em pelo menos 2 semanas seguidas no mês atual."
    },
    {
        id: "marco_100h",
        nome: "100 Horas",
        icone: "●",
        tipo: "periodo",
        tipoRotulo: "Período",
        fixaInalcancavel: false,
        tooltip: "Patrimônio tombado do laboratório.",
        regraAdmin: "≥ 100h acumuladas no período ativo (sem sobreposição de horários)."
    },
    {
        id: "marco_50h",
        nome: "50 Horas",
        icone: "◑",
        tipo: "periodo",
        tipoRotulo: "Período",
        fixaInalcancavel: false,
        tooltip: "Já conhece cada tomada da sala.",
        regraAdmin: "≥ 50h acumuladas no período ativo (sem sobreposição de horários)."
    },
    {
        id: "marco_25h",
        nome: "25 Horas",
        icone: "◔",
        tipo: "periodo",
        tipoRotulo: "Período",
        fixaInalcancavel: false,
        tooltip: "Primeiras pegadas.",
        regraAdmin: "≥ 25h acumuladas no período ativo (sem sobreposição de horários)."
    }
];

function verificarSemanasConsecutivasMeta(func, registrosMes, mesIso) {
    const [anoStr, mesStr] = mesIso.split("-");
    const ano = parseInt(anoStr, 10);
    const mes = parseInt(mesStr, 10);
    const diasNoMes = new Date(ano, mes, 0).getDate();

    const isBolsista = (func?.vinculo || func?.tipo || "").toLowerCase() === "bolsista";
    const metaMins = isBolsista ? META_BOLSISTA_SEMANA : META_VOLUNTARIO_SEMANA;
    const metaDias = isBolsista ? DIAS_BOLSISTA_SEMANA : DIAS_VOLUNTARIO_SEMANA;

    const { minutosPorDia } = calcularMinutosSemSobreposicao(registrosMes);

    let semanaAtual = [];
    const semanas = [];
    for (let d = 1; d <= diasNoMes; d++) {
        const dt = new Date(ano, mes - 1, d);
        if (dt.getDay() === 0 && semanaAtual.length > 0) {
            semanas.push(semanaAtual);
            semanaAtual = [];
        }
        semanaAtual.push(`${anoStr}-${mesStr}-${String(d).padStart(2, "0")}`);
    }
    if (semanaAtual.length > 0) semanas.push(semanaAtual);

    let seq = 0;
    let maiorSeq = 0;
    semanas.forEach((dias) => {
        let minsSem = 0;
        let validosSem = 0;
        dias.forEach((iso) => {
            const m = minutosPorDia.get(iso) || 0;
            minsSem += m;
            if (m >= MINUTOS_DIA_VALIDO) validosSem++;
        });
        if (minsSem >= metaMins && validosSem >= metaDias) {
            seq++;
            if (seq > maiorSeq) maiorSeq = seq;
        } else {
            seq = 0;
        }
    });

    return maiorSeq;
}

/**
 * Calcula estatísticas completas de todas as conquistas sobre os integrantes ATIVOS.
 */
/**
 * Calcula estatísticas completas de todas as conquistas sobre os integrantes ATIVOS.
 * - Nos quadros laterais e Admin (modoRendimento: false):
 *   Todas as conquistas (exceto Inalcançável) reiniciam a cada novo período ou férias.
 * - Na aba de Rendimento (modoRendimento: true):
 *   Preserva o histórico exato de quais conquistas cada integrante teve naquele mês.
 */
export function calcularEstatisticasConquistas(estado, mesIsoRef = "", opcoes = {}) {
    const modoRendimento = opcoes?.modoRendimento === true;
    const hojeIso = obterDataLocalIso();
    const mesIso = mesIsoRef || hojeIso.slice(0, 7);

    // Determina período de referência
    const periodoAtivoId = obterPeriodoPorData(
        estado.periodos,
        hojeIso,
        estado.configuracoes?.periodoAtivoId || ""
    );
    const dataRefMes = `${mesIso}-15`;
    const periodoDoMesId = obterPeriodoPorData(
        estado.periodos,
        dataRefMes,
        periodoAtivoId
    );
    const periodoRefId = modoRendimento ? periodoDoMesId : periodoAtivoId;
    const periodoObj = periodoRefId ? estado.periodos?.[periodoRefId] : null;

    const ativos = Object.entries(estado.funcionarios || {})
        .map(([id, f]) => ({ id, ...f }))
        .filter((f) => f && f.ativo !== false)
        .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));

    const totalAtivos = ativos.length;
    const todosRegistros = Object.values(estado.registros || {}).filter(
        (r) => r && r.funcionarioId && r.data && r.horaEntrada && r.horaSaida
    );

    const regsPorFunc = new Map();
    todosRegistros.forEach((r) => {
        if (!regsPorFunc.has(r.funcionarioId)) regsPorFunc.set(r.funcionarioId, []);
        regsPorFunc.get(r.funcionarioId).push(r);
    });

    // Combina catálogo automático + conquistas personalizadas do Firebase
    const personalizadasRaw = Object.entries(estado.conquistasPersonalizadas || {})
        .filter(([, c]) => c && c.nome)
        .map(([id, c]) => ({
            id: `custom_${id}`,
            firebaseId: id,
            isCustom: true,
            nome: String(c.nome || "").trim(),
            icone: String(c.icone || "★").trim() || "★",
            tipo: c.inalcancavel ? "evento" : "periodo",
            tipoRotulo: c.inalcancavel ? "Manual · Permanente" : "Manual · Período",
            fixaInalcancavel: Boolean(c.inalcancavel),
            tooltip: String(c.tooltip || "Conquista especial do HOLOC.").trim(),
            regraAdmin: String(c.regraAdmin || "Atribuída manualmente pela coordenação.").trim(),
            periodoId: c.periodoId || "",
            mesIso: c.mesIso || "",
            ganhadoresIds: Array.isArray(c.ganhadores)
                ? c.ganhadores
                : Object.keys(c.ganhadores || {}).filter((k) => Boolean(c.ganhadores[k]))
        }));

    // Filtra conquistas personalizadas visíveis no recorte atual
    const personalizadasVisiveis = personalizadasRaw.filter((c) => {
        if (c.fixaInalcancavel) return true; // permanente nunca reinicia
        if (modoRendimento) {
            // Preserva histórico na aba de Rendimento (mês ou período daquele mês)
            if (c.mesIso && c.mesIso === mesIso) return true;
            if (c.periodoId && periodoDoMesId && c.periodoId === periodoDoMesId) return true;
            return false;
        }
        // Nos quadros laterais e Admin: só mostra as do período ativo (reinicia em novo período/férias)
        if (!periodoAtivoId) return true;
        return c.periodoId === periodoAtivoId;
    });

    const catalogoCompleto = [...CATALOGO_CONQUISTAS, ...personalizadasVisiveis];

    // Mapa conquistaId -> array de { id, nome }
    const ganhadoresMap = new Map();
    catalogoCompleto.forEach((c) => ganhadoresMap.set(c.id, []));

    // Mapa funcId -> array de conquistaId ganhas
    const conquistasPorFunc = new Map();
    ativos.forEach((f) => conquistasPorFunc.set(f.id, []));

    const adicionar = (func, conqId) => {
        ganhadoresMap.get(conqId)?.push({ id: func.id, nome: func.nome || "Integrante" });
        conquistasPorFunc.get(func.id)?.push(conqId);
    };

    const pertenceAoPeriodo = (r, pId, pObj) => {
        if (!pObj) return true;
        return r.periodoId === pId ||
            (pObj.dataInicio && pObj.dataFim && r.data >= pObj.dataInicio && r.data <= pObj.dataFim);
    };

    ativos.forEach((func) => {
        // 1. Precursores (lista fixa permanente — nunca reinicia)
        if (ehPrecursor(func.nome)) {
            adicionar(func, "precursores");
        }

        // 2. Conquistas personalizadas manuais
        personalizadasVisiveis.forEach((c) => {
            if (c.ganhadoresIds.includes(func.id)) {
                adicionar(func, c.id);
            }
        });

        const regsFunc = regsPorFunc.get(func.id) || [];

        // 3. Registros mensais (no modo ao vivo, também restringe ao período atual para reiniciar em novo período/férias)
        const regsMes = regsFunc.filter((r) => {
            if (!r.data.startsWith(mesIso)) return false;
            if (!modoRendimento && periodoObj) {
                return pertenceAoPeriodo(r, periodoAtivoId, periodoObj);
            }
            return true;
        });

        let mManha = 0;
        let mTarde = 0;
        let mNoite = 0;
        const diasMadrugada = new Set();

        regsMes.forEach((r) => {
            const dist = distribuirMinutosPorTurno(r.horaEntrada, r.horaSaida);
            mManha += dist.manha;
            mTarde += dist.tarde;
            mNoite += dist.noite;

            const [hE, mE] = String(r.horaEntrada).slice(0, 5).split(":").map(Number);
            if (Number.isFinite(hE) && Number.isFinite(mE)) {
                const entMin = hE * 60 + mE;
                if (entMin >= TURNO_MANHA_INI && entMin <= 7 * 60 + 30) {
                    diasMadrugada.add(r.data);
                }
            }
        });

        if (mManha >= 180 && mTarde >= 180 && mNoite >= 180) {
            adicionar(func, "morador_holoc");
        }
        if (mNoite >= 180) {
            adicionar(func, "corujao");
        }
        if (diasMadrugada.size >= 3) {
            adicionar(func, "madrugador");
        }
        if (verificarSemanasConsecutivasMeta(func, regsMes, mesIso) >= 2) {
            adicionar(func, "meta_em_dia");
        }

        // 4. Marcos de horas no período (reinicia a cada novo período/férias)
        const regsPeriodo = modoRendimento
            ? regsFunc.filter((r) => r.data.startsWith(mesIso) || (periodoObj && pertenceAoPeriodo(r, periodoRefId, periodoObj) && r.data.slice(0, 7) <= mesIso))
            : (periodoObj ? regsFunc.filter((r) => pertenceAoPeriodo(r, periodoAtivoId, periodoObj)) : regsFunc);

        const { totalMinutos } = calcularMinutosSemSobreposicao(regsPeriodo);
        if (totalMinutos >= 25 * 60) adicionar(func, "marco_25h");
        if (totalMinutos >= 50 * 60) adicionar(func, "marco_50h");
        if (totalMinutos >= 100 * 60) adicionar(func, "marco_100h");
    });

    // Monta ranking ordenado da mais rara (Inalcançável fixa no topo) para a mais comum
    const lista = catalogoCompleto.map((cat) => {
        const ganhadores = ganhadoresMap.get(cat.id) || [];
        const qtd = ganhadores.length;
        const percentual = totalAtivos > 0 ? Math.round((qtd / totalAtivos) * 1000) / 10 : 0;
        const tier = calcularTierRaridade(percentual, cat.fixaInalcancavel);
        return {
            ...cat,
            quantidade: qtd,
            totalAtivos,
            percentual,
            tier,
            ganhadores
        };
    }).sort((a, b) => {
        if (a.fixaInalcancavel !== b.fixaInalcancavel) return a.fixaInalcancavel ? -1 : 1;
        if (a.percentual !== b.percentual) return a.percentual - b.percentual;
        return a.nome.localeCompare(b.nome, "pt-BR");
    });

    const mapaPorId = new Map();
    lista.forEach((item) => mapaPorId.set(item.id, item));

    const conquistasDetalhadasPorFunc = new Map();
    conquistasPorFunc.forEach((ids, funcId) => {
        const items = ids
            .map((id) => mapaPorId.get(id))
            .filter(Boolean)
            .sort((a, b) => {
                if (a.fixaInalcancavel !== b.fixaInalcancavel) return a.fixaInalcancavel ? -1 : 1;
                return a.percentual - b.percentual;
            });
        conquistasDetalhadasPorFunc.set(funcId, items);
    });

    const qtdNinguem = lista.filter((c) => !c.fixaInalcancavel && c.quantidade === 0).length;

    return {
        mesIso,
        periodoAtivoId,
        periodoAtivoNome: periodoObj?.nome || "Todos os registros",
        totalAtivos,
        totalConquistas: lista.length,
        qtdNinguem,
        lista,
        mapaPorId,
        conquistasDetalhadasPorFunc
    };
}
