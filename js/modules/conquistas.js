// ==========================================
// MÓDULO DE CONQUISTAS, SELOS E RARIDADE - HOLOC UFMA
// 50 conquistas automáticas + conquistas manuais (Firebase)
// ==========================================
import {
    normalizarTexto,
    obterDataLocalIso,
    formatarMinutosEmHoras,
    calcularMinutosRegistro,
    calcularMinutosSemSobreposicao,
    obterPeriodoPorData,
    obterVinculoPorData,
    obterMetasConfig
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
    if (fim <= ini) fim += 1440;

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
 * Classifica o selo de turno (tooltips estilo Steam, sem entregar fórmula).
 */
export function classificarTurnoComTooltip(minutosManha, minutosTarde, minutosNoite = 0, incluirMorador = false) {
    const temManha = minutosManha >= 30;
    const temTarde = minutosTarde >= 30;
    const temNoite = minutosNoite >= 30;

    if (incluirMorador && minutosManha >= 180 && minutosTarde >= 180 && minutosNoite >= 180) {
        return { rotulo: "Morador do HOLOC", classe: "morador", tooltip: "Já pode deixar a escova de dente no armário." };
    }
    if (temManha && temTarde && temNoite) {
        return { rotulo: "Manhã, Tarde e Noite", classe: "noite-combo", tooltip: "Praticamente viu o dia inteiro passar." };
    }
    if (temManha && temTarde) {
        return { rotulo: "Manhã e Tarde", classe: "integral", tooltip: "De ponta a ponta no expediente." };
    }
    if (temManha && temNoite) {
        return { rotulo: "Manhã e Noite", classe: "noite-combo", tooltip: "Pausa só para respirar." };
    }
    if (temTarde && temNoite) {
        return { rotulo: "Tarde e Noite", classe: "noite-combo", tooltip: "Estendeu até apagar as luzes." };
    }
    if (temNoite) {
        return { rotulo: "Noite", classe: "noite", tooltip: "Quando o campus silencia." };
    }
    if (temManha) {
        return { rotulo: "Manhã", classe: "manha", tooltip: "O café ainda está quente." };
    }
    if (temTarde) {
        return { rotulo: "Tarde", classe: "tarde", tooltip: "No ritmo do sol a pino." };
    }

    const maior = Math.max(minutosManha, minutosTarde, minutosNoite);
    if (maior <= 0) return { rotulo: "Sem turno", classe: "neutro", tooltip: "Nenhum turno recente registrado." };
    if (minutosNoite === maior) return { rotulo: "Noite", classe: "noite", tooltip: "Quando o campus silencia." };
    if (minutosManha === maior) return { rotulo: "Manhã", classe: "manha", tooltip: "O café ainda está quente." };
    return { rotulo: "Tarde", classe: "tarde", tooltip: "No ritmo do sol a pino." };
}

export function obterIntervaloSemanaPassada(dataRefIso = obterDataLocalIso()) {
    const [a, m, d] = dataRefIso.split("-").map(Number);
    const ref = new Date(a, m - 1, d);
    const dow = ref.getDay();
    const inicioSemanaAtual = new Date(ref);
    inicioSemanaAtual.setDate(ref.getDate() - dow);

    const inicioPassada = new Date(inicioSemanaAtual);
    inicioPassada.setDate(inicioSemanaAtual.getDate() - 7);

    const fimPassada = new Date(inicioSemanaAtual);
    fimPassada.setDate(inicioSemanaAtual.getDate() - 1);

    const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    return { inicio: fmt(inicioPassada), fim: fmt(fimPassada) };
}

export function calcularSeloTurnoSemanaPassada(funcId, estado, dataRefIso = obterDataLocalIso()) {
    const { inicio, fim } = obterIntervaloSemanaPassada(dataRefIso);
    let mManha = 0, mTarde = 0, mNoite = 0;

    Object.values(estado.registros || {}).forEach((r) => {
        if (!r || r.funcionarioId !== funcId || !r.data || !r.horaEntrada || !r.horaSaida) return;
        if (r.data < inicio || r.data > fim) return;
        const dist = distribuirMinutosPorTurno(r.horaEntrada, r.horaSaida);
        mManha += dist.manha;
        mTarde += dist.tarde;
        mNoite += dist.noite;
    });

    const total = mManha + mTarde + mNoite;
    return { ...classificarTurnoComTooltip(mManha, mTarde, mNoite, false), inicio, fim, totalMinutos: total };
}

/**
 * Níveis de raridade dinâmicos (8 níveis + 0% / Ninguém ainda).
 */
export const TIERS_FIXOS = {
    inalcancavel: { id: "inalcancavel", nome: "Inalcançável", ordem: 0 },
    unica:        { id: "unica",        nome: "Única",        ordem: 1 },
    eterna:       { id: "eterna",       nome: "Eterna",       ordem: 2 },
    mitica:       { id: "mitica",       nome: "Mítica",       ordem: 3 },
    lendaria:     { id: "lendaria",     nome: "Lendária",     ordem: 4 },
    epica:        { id: "epica",        nome: "Épica",        ordem: 5 },
    ultra_rara:   { id: "ultra_rara",   nome: "Ultra-rara",   ordem: 6 },
    rara:         { id: "rara",         nome: "Rara",         ordem: 7 },
    incomum:      { id: "incomum",      nome: "Incomum",      ordem: 8 },
    comum:        { id: "comum",        nome: "Comum",        ordem: 9 },
    ninguem:      { id: "ninguem",      nome: "Ninguém ainda", ordem: 10 }
};

export function calcularTierRaridade(percentual, fixaInalcancavel = false, exclusivaUnica = false, raridadeFixa = "") {
    if (fixaInalcancavel || raridadeFixa === "inalcancavel") return TIERS_FIXOS.inalcancavel;
    if (raridadeFixa && TIERS_FIXOS[raridadeFixa]) return TIERS_FIXOS[raridadeFixa];
    if (percentual <= 0) return TIERS_FIXOS.ninguem;
    if (exclusivaUnica) return TIERS_FIXOS.unica;
    if (percentual <= 5) return TIERS_FIXOS.mitica;
    if (percentual <= 12) return TIERS_FIXOS.lendaria;
    if (percentual <= 22) return TIERS_FIXOS.epica;
    if (percentual <= 35) return TIERS_FIXOS.ultra_rara;
    if (percentual <= 50) return TIERS_FIXOS.rara;
    if (percentual <= 70) return TIERS_FIXOS.incomum;
    return TIERS_FIXOS.comum;
}

// ==========================================
// CATÁLOGO OFICIAL: 50 CONQUISTAS AUTOMÁTICAS
// 1 Permanente + 22 Mensais (13 abertas + 5 coroas + 4 trancadas)
//              + 27 Período (17 abertas + 5 coroas + 5 trancadas)
// ==========================================
export const IDS_COROAS_DISPUTAVEIS = new Set([
    "dono_da_noite", "abertura_de_ouro", "guardiao_chave", "mais_pontual", "dono_dobradinha",
    "no_topo", "recorde_dias", "maior_sequencia", "maior_turno", "colecionador"
]);

export const IDS_COROAS_FIM_DE_DIA = new Set([
    "abertura_de_ouro", "guardiao_chave", "dono_dobradinha"
]);

const METAS_BARRA_PROGRESSO = [
    { id: "marco_25h", escopo: "periodo", alvo: 25 * 60, unidade: "h" },
    { id: "marco_50h", escopo: "periodo", alvo: 50 * 60, unidade: "h" },
    { id: "marco_100h", escopo: "periodo", alvo: 100 * 60, unidade: "h" },
    { id: "marco_150h", escopo: "periodo", alvo: 150 * 60, unidade: "h" },
    { id: "dias_10", escopo: "periodo", alvo: 10, unidade: "d" },
    { id: "dias_25", escopo: "periodo", alvo: 25, unidade: "d" },
    { id: "veterano_holoc", escopo: "vida", alvo: 500 * 60, unidade: "h" },
    { id: "lenda_holoc", escopo: "vida", alvo: 1000 * 60, unidade: "h" }
];

const IDS_BARRA_SET = new Set(METAS_BARRA_PROGRESSO.map((m) => m.id));

function formatarDataCurtaDiaMes(dataIso) {
    if (!dataIso || dataIso.length < 10) return "";
    const [, m, d] = dataIso.slice(0, 10).split("-");
    return `${d}/${m}`;
}

function calcularSnapshotLideresCoroas(regsMes, regsPeriodo, ativosIdsSet, diasSemFuncSet = null) {
    const noiteMes = new Map();
    const pontualMes = new Map();
    const dobradinhaMes = new Map();
    const qtdDiaMes = new Map();
    const horasPer = new Map();
    const regsPorFuncPer = new Map();
    const maiorTurnoPer = new Map();

    regsMes.forEach((r) => {
        if (!ativosIdsSet.has(r.funcionarioId)) return;
        const dist = distribuirMinutosPorTurno(r.horaEntrada, r.horaSaida);
        noiteMes.set(r.funcionarioId, (noiteMes.get(r.funcionarioId) || 0) + dist.noite);
        const entMin = parseMinutos(r.horaEntrada);
        if (entMin !== null && ((entMin >= 8 * 60 + 58 && entMin <= 9 * 60) || (entMin >= 12 * 60 + 58 && entMin <= 13 * 60))) {
            const k = r.funcionarioId;
            if (!pontualMes.has(k)) pontualMes.set(k, new Set());
            pontualMes.get(k).add(r.data);
        }
        const kd = `${r.funcionarioId}__${r.data}`;
        qtdDiaMes.set(kd, (qtdDiaMes.get(kd) || 0) + 1);
    });
    const pontualCntMes = new Map();
    pontualMes.forEach((set, fid) => pontualCntMes.set(fid, set.size));
    qtdDiaMes.forEach((cnt, kd) => {
        if (cnt >= 2) {
            const fid = kd.split("__")[0];
            dobradinhaMes.set(fid, (dobradinhaMes.get(fid) || 0) + 1);
        }
    });

    const primUltMes = contarPrimeiroEUltimoDoDia(regsMes, ativosIdsSet);

    regsPeriodo.forEach((r) => {
        if (!ativosIdsSet.has(r.funcionarioId)) return;
        if (!regsPorFuncPer.has(r.funcionarioId)) regsPorFuncPer.set(r.funcionarioId, []);
        regsPorFuncPer.get(r.funcionarioId).push(r);
        const dur = calcularMinutosRegistro(r);
        if (dur > (maiorTurnoPer.get(r.funcionarioId) || 0)) {
            maiorTurnoPer.set(r.funcionarioId, dur);
        }
    });

    const diasValidosPer = new Map();
    const seqUteisPer = new Map();
    regsPorFuncPer.forEach((arr, fid) => {
        const { totalMinutos, minutosPorDia } = calcularMinutosSemSobreposicao(arr);
        horasPer.set(fid, totalMinutos);
        const validos = new Set();
        minutosPorDia.forEach((m, dIso) => {
            if (m >= MINUTOS_DIA_VALIDO) validos.add(dIso);
        });
        diasValidosPer.set(fid, validos.size);
        seqUteisPer.set(fid, maiorSequenciaDiasUteis(validos, diasSemFuncSet));
    });

    return {
        dono_da_noite: liderUnico(noiteMes, 180)?.id || "",
        abertura_de_ouro: liderUnico(primUltMes.primeiros, 3)?.id || "",
        guardiao_chave: liderUnico(primUltMes.ultimos, 3)?.id || "",
        mais_pontual: liderUnico(pontualCntMes, 3)?.id || "",
        dono_dobradinha: liderUnico(dobradinhaMes, 3)?.id || "",
        no_topo: liderUnico(horasPer, 10 * 60)?.id || "",
        recorde_dias: liderUnico(diasValidosPer, 5)?.id || "",
        maior_sequencia: liderUnico(seqUteisPer, 4)?.id || "",
        maior_turno: liderUnico(maiorTurnoPer, 5 * 60)?.id || ""
    };
}

export const CATALOGO_CONQUISTAS = [
    // 1. PERMANENTE / INALCANÇÁVEL (1)
    { id: "precursores", raridadeFixa: "inalcancavel", nome: "Precursores", icone: "◆", tipo: "evento", tipoRotulo: "Evento único", fixaInalcancavel: true,
      tooltip: "Estava aqui quando tudo começou.",
      regraAdmin: "Lista fechada dos 15 primeiros integrantes (10, 11 e 12/11/2026)." },

    // 2. MENSAIS ABERTAS (13)
    { id: "morador_holoc", raridadeFixa: "lendaria", nome: "Morador do HOLOC", icone: "⌂", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Já pode deixar a escova de dente no armário.",
      regraAdmin: "≥ 3h (180 min) em cada um dos 3 turnos (Manhã, Tarde e Noite) no mês." },
    { id: "corujao", raridadeFixa: "lendaria", nome: "Corujão", icone: "☾", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "O relógio virou e você continuou aqui.",
      regraAdmin: "≥ 3h (180 min) acumuladas na Noite (19h–05h39) no período." },
    { id: "madrugador", raridadeFixa: "epica", nome: "Madrugador", icone: "☼", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Chegou antes da vassoura.",
      regraAdmin: "≥ 3 dias distintos com entrada entre 05:40 e 07:30 no mês." },
    { id: "relogio_suico", raridadeFixa: "epica", nome: "Relógio Suíço", icone: "◷", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Pontualidade de laboratório.",
      regraAdmin: "≥ 3 dias com entrada entre 08:58–09:00 ou 12:58–13:00 no mês." },
    { id: "no_segundo", raridadeFixa: "ultra_rara", nome: "No Segundo", icone: "◎", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Precisão cirúrgica.",
      regraAdmin: "≥ 1 entrada ou saída gravada com segundos exatamente :00 no mês (só conta registros com segundos)." },
    { id: "dobradinha", raridadeFixa: "rara", nome: "Dobradinha", icone: "⇄", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Voltou para o segundo round.",
      regraAdmin: "≥ 2 turnos separados (entrada e saída) no mesmo dia no mês." },
    { id: "sextou", raridadeFixa: "rara", nome: "Sextou?", icone: "★", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Nem todo mundo vai cedo para casa.",
      regraAdmin: "≥ 1 saída registrada em sexta-feira após as 18:00 no mês." },
    { id: "segunda_braba", raridadeFixa: "incomum", nome: "Segunda Braba", icone: "▲", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Começou a semana no gás.",
      regraAdmin: "Dia válido (≥ 3h) em pelo menos 3 segundas-feiras no mês." },
    { id: "zero_esquecimento", raridadeFixa: "incomum", nome: "Zero Esquecimento", icone: "✓", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Memória de elefante.",
      regraAdmin: "Pelo menos 3 registros fechados no mês e nenhuma Saída Auto." },
    { id: "embalado", raridadeFixa: "rara", nome: "Embalado", icone: "»", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Pegou o ritmo e não soltou.",
      regraAdmin: "≥ 4 dias úteis consecutivos válidos (≥ 3h) no mês." },
    { id: "presenca_firme", raridadeFixa: "incomum", nome: "Presença Firme", icone: "●", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Toda semana, lá estava.",
      regraAdmin: "≥ 1 dia válido (≥ 3h) em todas as semanas fechadas do mês (mín. 2)." },
    { id: "meta_em_dia", raridadeFixa: "incomum", nome: "Meta em Dia", icone: "⚡", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Constância silenciosa.",
      regraAdmin: "Cumpriu a meta semanal em ≥ 2 semanas seguidas no mês." },
    { id: "semana_de_ouro", raridadeFixa: "lendaria", nome: "Semana de Ouro", icone: "✦", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Impecável do início ao fim.",
      regraAdmin: "Cumpriu a meta semanal em todas as semanas fechadas do mês (mín. 3)." },

    // 3. PERÍODO ABERTAS (17)
    { id: "primeiro_passo", raridadeFixa: "comum", nome: "Primeiro Passo", icone: "▸", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Todo começo conta.",
      regraAdmin: "Concluiu o 1º registro completo (entrada + saída) no período." },
    { id: "manha_holoc", raridadeFixa: "comum", nome: "Manhã no HOLOC", icone: "☀", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Bom dia, laboratório.",
      regraAdmin: "Acumulou ≥ 1h (60 min) no turno da manhã (05:40–12:30) no mês." },
    { id: "tarde_holoc", raridadeFixa: "comum", nome: "Tarde no HOLOC", icone: "◐", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Movimento no meio do dia.",
      regraAdmin: "Acumulou ≥ 1h (60 min) no turno da tarde (12:31–18:59) no mês." },
    { id: "duas_na_semana", raridadeFixa: "comum", nome: "Duas na Semana", icone: "⇄", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Pegando o ritmo.",
      regraAdmin: "Compareceu em ≥ 2 dias diferentes na mesma semana no mês." },
    { id: "conta_fechada", raridadeFixa: "incomum", nome: "Conta Fechada", icone: "⚖", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Faltou num dia, recuperou em outro.",
      regraAdmin: "Faltou em dia regular da semana, compensou fora do expediente e bateu a meta semanal ajustada." },
    { id: "hora_extra", raridadeFixa: "epica", nome: "Hora Extra", icone: "+", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Passou do combinado — com folga.",
      regraAdmin: "Acumulou ≥ 10h extras reais (pós-compensação acima das metas semanais) no mês." },
    { id: "alem_do_expediente", raridadeFixa: "lendaria", nome: "Além do Expediente", icone: "⌛", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Quando o relógio vira detalhe.",
      regraAdmin: "Acumulou ≥ 40h extras reais (pós-compensação acima das metas semanais) no período." },
    { id: "bateu_cartao", raridadeFixa: "comum", nome: "Bateu Cartão", icone: "✓", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Primeira marca no caderno.",
      regraAdmin: "Completou o 1º turno válido (≥ 3h) no período." },
    { id: "largada", raridadeFixa: "comum", nome: "Largada", icone: "▸", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "A campainha mal tocou.",
      regraAdmin: "Pelo menos 1 registro concluído dentro dos 7 primeiros dias corridos do período." },
    { id: "fechou_ciclo", raridadeFixa: "incomum", nome: "Fechou o Ciclo", icone: "◂", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Ficou até o último capítulo.",
      regraAdmin: "Pelo menos 1 registro concluído dentro dos 7 últimos dias corridos do período." },
    { id: "primeiro_do_dia", raridadeFixa: "ultra_rara", nome: "Primeiro do Dia", icone: "☀", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "A sala ainda estava em silêncio.",
      regraAdmin: "1ª entrada no dia em ≥ 3 dias do período (só dias com ≥ 2 pessoas)." },
    { id: "apaga_a_luz", raridadeFixa: "ultra_rara", nome: "Apaga a Luz", icone: "◑", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Não esquece a chave.",
      regraAdmin: "Última saída no dia em ≥ 3 dias do período (só dias com ≥ 2 pessoas)." },
    { id: "semana_cheia", raridadeFixa: "rara", nome: "Semana Cheia", icone: "▤", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Cinco de cinco.",
      regraAdmin: "Registrou ponto em todos os 5 dias úteis (seg–sex) de uma semana no período." },
    { id: "os_3_turnos", raridadeFixa: "ultra_rara", nome: "Os 3 Turnos", icone: "◐", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Conhece todas as luzes da sala.",
      regraAdmin: "≥ 1h (60 min) em cada um dos 3 turnos (Manhã, Tarde e Noite) durante o período." },
    { id: "dupla_jornada", raridadeFixa: "ultra_rara", nome: "Dupla Jornada", icone: "◈", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Em duas frentes ao mesmo tempo.",
      regraAdmin: "Registros em ≥ 2 equipes diferentes no período." },
    { id: "tres_em_um", raridadeFixa: "lendaria", nome: "Três em Um", icone: "❖", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Está em todo lugar.",
      regraAdmin: "Registros em ≥ 3 equipes diferentes no período." },
    { id: "plantao_fds", raridadeFixa: "ultra_rara", nome: "Plantão FDS", icone: "♦", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Sábado e domingo também têm história.",
      regraAdmin: "≥ 1 registro em sábado ou domingo no período." },
    { id: "maratonista", raridadeFixa: "epica", nome: "Maratonista", icone: "▲", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "O tempo voou hoje.",
      regraAdmin: "≥ 6h (360 min) acumuladas em um único dia no período." },
    { id: "dias_10", raridadeFixa: "rara", nome: "10 Dias Válidos", icone: "◔", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Dez voltas completas.",
      regraAdmin: "≥ 10 dias distintos com ≥ 3h no período." },
    { id: "dias_25", raridadeFixa: "epica", nome: "25 Dias Válidos", icone: "◉", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Virou parte da paisagem.",
      regraAdmin: "≥ 25 dias distintos com ≥ 3h no período." },
    { id: "marco_25h", raridadeFixa: "incomum", nome: "25 Horas", icone: "◔", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Primeiras pegadas.",
      regraAdmin: "≥ 25h acumuladas no período (sem sobreposição)." },
    { id: "marco_50h", raridadeFixa: "rara", nome: "50 Horas", icone: "◑", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Já conhece cada tomada da sala.",
      regraAdmin: "≥ 50h acumuladas no período (sem sobreposição)." },
    { id: "marco_100h", raridadeFixa: "epica", nome: "100 Horas", icone: "●", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Patrimônio tombado do laboratório.",
      regraAdmin: "≥ 100h acumuladas no período (sem sobreposição)." },
    { id: "marco_150h", raridadeFixa: "lendaria", nome: "150 Horas", icone: "✦", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Já virou mobília do departamento.",
      regraAdmin: "≥ 150h acumuladas no período (sem sobreposição)." },

    // 4. COROAS DISPUTÁVEIS — 1 DONO POR VEZ (5 Mensais + 5 Período = 10)
    { id: "dono_da_noite", raridadeFixa: "mitica", nome: "Dono da Noite", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "A noite inteira tem o seu nome.",
      regraAdmin: "1 dono: maior tempo acumulado na Noite no mês (piso: 3h)." },
    { id: "abertura_de_ouro", raridadeFixa: "mitica", nome: "Abertura de Ouro", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "A porta só abre depois de você.",
      regraAdmin: "1 dono: mais vezes 1º a entrar no dia no mês em dias com ≥ 2 pessoas (piso: 3×)." },
    { id: "guardiao_chave", raridadeFixa: "mitica", nome: "Guardião da Chave", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "O último que fecha a tranca.",
      regraAdmin: "1 dono: mais vezes último a sair no dia no mês em dias com ≥ 2 pessoas (piso: 3×)." },
    { id: "mais_pontual", raridadeFixa: "mitica", nome: "Mais Pontual", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "Mais preciso que o relógio do servidor.",
      regraAdmin: "1 dono: mais entradas em 08:58–09:00 ou 12:58–13:00 no mês (piso: 3×)." },
    { id: "dono_dobradinha", raridadeFixa: "mitica", nome: "Dono da Dobradinha", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "Manhã, almoço e round dois.",
      regraAdmin: "1 dono: mais dias com 2 turnos separados no mês (piso: 3 dias)." },
    { id: "no_topo", raridadeFixa: "mitica", nome: "No Topo", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "Ninguém passou mais tempo por aqui.",
      regraAdmin: "1 dono: maior total de horas acumuladas no período (piso: 10h)." },
    { id: "recorde_dias", raridadeFixa: "mitica", nome: "Recorde de Dias", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "Raro é o dia em que não aparece.",
      regraAdmin: "1 dono: maior nº de dias válidos (≥ 3h) no período (piso: 5 dias)." },
    { id: "maior_sequencia", raridadeFixa: "mitica", nome: "Maior Sequência", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "Engatou uma marcha que ninguém alcançou.",
      regraAdmin: "1 dono: maior sequência de dias úteis seguidos válidos no período (piso: 4 dias)." },
    { id: "maior_turno", raridadeFixa: "mitica", nome: "Maior Turno", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "Um turno que virou lenda.",
      regraAdmin: "1 dono: maior turno contínuo único no período (piso: 5h)." },
    { id: "colecionador", raridadeFixa: "mitica", nome: "Colecionador", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "A vitrine inteira tem o seu nome.",
      regraAdmin: "1 dono: maior nº de conquistas diferentes no período (piso: 6, sem contar Precursores/Colecionador)." },

    // 5. TRANCADAS NO 1º A BATER (4 Mensais + 5 Período = 9)
    { id: "abriu_o_mes", raridadeFixa: "unica", exclusivaUnica: true, nome: "Abriu o Mês", icone: "★", tipo: "mensal", tipoRotulo: "1º · Mensal",
      tooltip: "O placar começou aqui.",
      regraAdmin: "Trancada: 1ª pessoa do mês a concluir um turno válido (≥ 3h)." },
    { id: "primeira_meta", raridadeFixa: "unica", exclusivaUnica: true, nome: "Primeira Meta", icone: "★", tipo: "mensal", tipoRotulo: "1º · Mensal",
      tooltip: "A primeira meta já tem dono.",
      regraAdmin: "Trancada: 1ª pessoa a cumprir a meta semanal na 1ª semana do mês." },
    { id: "sprint_15h", raridadeFixa: "unica", exclusivaUnica: true, nome: "Sprint de 15h", icone: "★", tipo: "mensal", tipoRotulo: "1º · Mensal",
      tooltip: "Arrancou na frente.",
      regraAdmin: "Trancada: 1ª pessoa a acumular 15h no mês." },
    { id: "pioneiro_fds", raridadeFixa: "unica", exclusivaUnica: true, nome: "Pioneiro do FDS", icone: "★", tipo: "mensal", tipoRotulo: "1º · Mensal",
      tooltip: "Abriu o expediente fora de hora.",
      regraAdmin: "Trancada: 1ª pessoa a registrar ponto em sábado ou domingo no mês." },
    { id: "estreou_periodo", raridadeFixa: "unica", exclusivaUnica: true, nome: "Estreou o Período", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Inaugurou o ciclo inteiro.",
      regraAdmin: "Trancada: 1ª pessoa a registrar entrada na data oficial de início do período." },
    { id: "primeiro_25h", raridadeFixa: "unica", exclusivaUnica: true, nome: "Primeiro 25h", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Cruzou a primeira fronteira na frente.",
      regraAdmin: "Trancada: 1ª pessoa do período a atingir 25h." },
    { id: "primeiro_50h", raridadeFixa: "unica", exclusivaUnica: true, nome: "Primeiro 50h", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Chegou à metade antes de todo mundo.",
      regraAdmin: "Trancada: 1ª pessoa do período a atingir 50h." },
    { id: "primeiro_100h", raridadeFixa: "unica", exclusivaUnica: true, nome: "Primeiro 100h", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Inaugurou o clube das 100h.",
      regraAdmin: "Trancada: 1ª pessoa do período a atingir 100h." },
    { id: "primeiro_150h", raridadeFixa: "unica", exclusivaUnica: true, nome: "Primeiro 150h", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Alcançou o topo antes de todos.",
      regraAdmin: "Trancada: 1ª pessoa do período a atingir 150h." },

    // 6. ETERNAS / VITALÍCIAS (2 — somam toda a história, nunca zeram)
    { id: "veterano_holoc", raridadeFixa: "eterna", fixaEterna: true, nome: "Veterano do HOLOC", icone: "🛡", tipo: "evento", tipoRotulo: "Eterna · Vitalícia",
      tooltip: "500 horas entre estas paredes.",
      regraAdmin: "Vitalícia: ≥ 500h acumuladas somando todos os períodos (nunca zera)." },
    { id: "lenda_holoc", raridadeFixa: "eterna", fixaEterna: true, nome: "Lenda do HOLOC", icone: "👑", tipo: "evento", tipoRotulo: "Eterna · Vitalícia",
      tooltip: "Se o laboratório fechar, ainda fica a sua marca.",
      regraAdmin: "Vitalícia: ≥ 1.000h acumuladas somando todos os períodos (nunca zera). Exibe a data do 1º ponto." }
];

// Helpers de datas/regras
function parseMinutos(hStr) {
    if (!hStr || !String(hStr).includes(":")) return null;
    const p = String(hStr).trim().split(":");
    const h = Number(p[0]), m = Number(p[1]);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
}

function temSegundoZeroReal(hStr) {
    const str = String(hStr || "").trim();
    return /^\d{2}:\d{2}:00$/.test(str);
}

function ehFimDeSemana(dataIso) {
    const [a, m, d] = dataIso.split("-").map(Number);
    const dow = new Date(a, m - 1, d).getDay();
    return dow === 0 || dow === 6;
}

function ehSexta(dataIso) {
    const [a, m, d] = dataIso.split("-").map(Number);
    return new Date(a, m - 1, d).getDay() === 5;
}

function ehSegunda(dataIso) {
    const [a, m, d] = dataIso.split("-").map(Number);
    return new Date(a, m - 1, d).getDay() === 1;
}

function diferencaDias(isoA, isoB) {
    const [a1, m1, d1] = isoA.split("-").map(Number);
    const [a2, m2, d2] = isoB.split("-").map(Number);
    return Math.round((new Date(a2, m2 - 1, d2) - new Date(a1, m1 - 1, d1)) / 86400000);
}

function ehDiaUtil(dataIso) {
    return !ehFimDeSemana(dataIso);
}

function ehDiaUtilEsperado(dataIso, diasSemFuncSet) {
    return ehDiaUtil(dataIso) && !(diasSemFuncSet && diasSemFuncSet.has(dataIso));
}

function somarDiaIso(dataIso, dias = 1) {
    const [a, m, d] = dataIso.split("-").map(Number);
    const dt = new Date(a, m - 1, d + dias);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function saoDiasUteisConsecutivos(dAnt, dAtual, diasSemFuncSet) {
    if (dAtual <= dAnt) return false;
    let cur = somarDiaIso(dAnt, 1);
    while (cur < dAtual) {
        if (ehDiaUtilEsperado(cur, diasSemFuncSet)) return false;
        cur = somarDiaIso(cur, 1);
    }
    return true;
}

function calcularExtrasECompensacao(func, regs, estado, diasSemFuncSet) {
    if (!regs || regs.length === 0) return { extrasMin: 0, compensouFora: false, maxDiasMesmaSem: 0 };
    const metasCfg = obterMetasConfig(estado);
    const porSemana = new Map();
    const diasPorSemana = new Map();

    regs.forEach((r) => {
        if (!r.data) return;
        const [a, m, d] = r.data.split("-").map(Number);
        const dt = new Date(a, m - 1, d);
        const dow = dt.getDay();
        const seg = new Date(dt);
        seg.setDate(dt.getDate() - (dow === 0 ? 6 : dow - 1));
        const chaveSem = `${seg.getFullYear()}-${String(seg.getMonth() + 1).padStart(2, "0")}-${String(seg.getDate()).padStart(2, "0")}`;
        if (!porSemana.has(chaveSem)) porSemana.set(chaveSem, []);
        porSemana.get(chaveSem).push(r);
        if (!diasPorSemana.has(chaveSem)) diasPorSemana.set(chaveSem, new Set());
        diasPorSemana.get(chaveSem).add(r.data);
    });

    let maxDiasMesmaSem = 0;
    diasPorSemana.forEach((setD) => { if (setD.size > maxDiasMesmaSem) maxDiasMesmaSem = setD.size; });

    let extrasMin = 0;
    let compensouFora = false;

    porSemana.forEach((arrSem, chaveSem) => {
        const vinc = obterVinculoPorData(func, chaveSem);
        const cfg = metasCfg[vinc] || metasCfg.voluntario;
        const diasRegSet = new Set(Array.isArray(cfg.diasRegulares) ? cfg.diasRegulares : [1, 2, 3, 4]);
        const minDiaVal = Math.max(60, Math.round((cfg.horasDiaMin || 3) * 60));
        const metaSemMin = Math.round((cfg.horasSemana || 6) * 60);
        const diasSemMeta = cfg.diasSemana || 2;

        // Conta feriados/recessos nos dias regulares daquela semana (seg..dom)
        let feriadosReg = 0;
        let diasRegDisp = 0;
        const [as, ms, ds] = chaveSem.split("-").map(Number);
        for (let i = 0; i < 7; i++) {
            const dt = new Date(as, ms - 1, ds + i);
            const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
            if (diasRegSet.has(dt.getDay())) {
                if (diasSemFuncSet && diasSemFuncSet.has(iso)) feriadosReg++;
                else diasRegDisp++;
            }
        }
        const metaMinAjust = Math.max(0, metaSemMin - feriadosReg * minDiaVal);
        const diasMetaAjust = Math.max(0, Math.min(diasSemMeta, diasRegDisp));

        const { totalMinutos, minutosPorDia } = calcularMinutosSemSobreposicao(arrSem);
        let diasVal = 0;
        let diasRegPres = 0;
        let diasForaPres = 0;
        minutosPorDia.forEach((m, iso) => {
            if (m >= minDiaVal) diasVal++;
            const [a, mm, dd] = iso.split("-").map(Number);
            const dow = new Date(a, mm - 1, dd).getDay();
            const ehReg = diasRegSet.has(dow) && !(diasSemFuncSet && diasSemFuncSet.has(iso));
            if (m > 0) {
                if (ehReg) diasRegPres++;
                else diasForaPres++;
            }
        });

        if (totalMinutos > metaMinAjust) {
            extrasMin += (totalMinutos - metaMinAjust);
        }
        if (metaMinAjust > 0 && totalMinutos >= metaMinAjust && diasRegPres < diasMetaAjust && diasForaPres > 0) {
            compensouFora = true;
        }
    });

    return { extrasMin, compensouFora, maxDiasMesmaSem };
}

function maiorSequenciaDiasUteis(setDatasValidas, diasSemFuncSet = null) {
    const uteis = Array.from(setDatasValidas).filter((d) => ehDiaUtilEsperado(d, diasSemFuncSet)).sort();
    if (uteis.length === 0) return 0;
    let max = 1, cur = 1;
    for (let i = 1; i < uteis.length; i++) {
        if (saoDiasUteisConsecutivos(uteis[i - 1], uteis[i], diasSemFuncSet)) {
            cur++;
            if (cur > max) max = cur;
        } else {
            cur = 1;
        }
    }
    return max;
}

function montarSemanasDoMes(mesIso) {
    const [anoStr, mesStr] = mesIso.split("-");
    const ano = parseInt(anoStr, 10);
    const mes = parseInt(mesStr, 10);
    const diasNoMes = new Date(ano, mes, 0).getDate();
    const semanas = [];
    let atual = [];
    for (let d = 1; d <= diasNoMes; d++) {
        const dt = new Date(ano, mes - 1, d);
        if (dt.getDay() === 0 && atual.length > 0) {
            semanas.push(atual);
            atual = [];
        }
        atual.push(`${anoStr}-${mesStr}-${String(d).padStart(2, "0")}`);
    }
    if (atual.length > 0) semanas.push(atual);
    return semanas;
}

function avaliarSemanasMes(func, regsMes, mesIso, hojeIso, metasCfg = null) {
    const { minutosPorDia } = calcularMinutosSemSobreposicao(regsMes);
    const semanas = montarSemanasDoMes(mesIso);

    let seq = 0, maiorSeq = 0;
    let fechadasTotal = 0, fechadasComDiaValido = 0, fechadasMetaCumprida = 0;
    let primeiraSemanaMetaCumprida = false;
    let dataFechouPrimeiraMeta = "";

    semanas.forEach((dias, idx) => {
        let minsSem = 0, validosSem = 0;
        dias.forEach((iso) => {
            const m = minutosPorDia.get(iso) || 0;
            minsSem += m;
            if (m >= MINUTOS_DIA_VALIDO) validosSem++;
        });
        const dataRefSem = dias[dias.length - 1] || `${mesIso}-01`;
        const vincSem = obterVinculoPorData(func, dataRefSem);
        const cfgSem = (metasCfg && metasCfg[vincSem]) || { horasSemana: vincSem === "bolsista" ? 12 : vincSem === "estagio" ? 20 : 6, diasSemana: vincSem === "bolsista" ? 4 : vincSem === "estagio" ? 5 : 2 };
        const metaMins = Math.round(cfgSem.horasSemana * 60);
        const metaDias = cfgSem.diasSemana;
        const metaOk = minsSem >= metaMins && validosSem >= metaDias;
        if (metaOk) {
            seq++;
            if (seq > maiorSeq) maiorSeq = seq;
            if (idx === 0) {
                primeiraSemanaMetaCumprida = true;
                // Data aproximada da conclusão = último dia com registro nessa semana
                const diasComReg = regsMes.filter((r) => dias.includes(r.data)).sort((a, b) => `${a.data} ${a.horaSaida}`.localeCompare(`${b.data} ${b.horaSaida}`));
                if (diasComReg.length > 0) dataFechouPrimeiraMeta = `${diasComReg[diasComReg.length - 1].data} ${diasComReg[diasComReg.length - 1].horaSaida}`;
            }
        } else {
            seq = 0;
        }
        const ultimoDia = dias[dias.length - 1];
        if (ultimoDia < hojeIso) {
            fechadasTotal++;
            if (validosSem >= 1) fechadasComDiaValido++;
            if (metaOk) fechadasMetaCumprida++;
        }
    });

    return {
        maiorSeq,
        fechadasTotal,
        fechadasComDiaValido,
        fechadasMetaCumprida,
        primeiraSemanaMetaCumprida,
        dataFechouPrimeiraMeta
    };
}

function contarPrimeiroEUltimoDoDia(registros, ativosIdsSet) {
    const porDia = new Map();
    registros.forEach((r) => {
        if (!ativosIdsSet.has(r.funcionarioId)) return;
        if (!porDia.has(r.data)) porDia.set(r.data, []);
        porDia.get(r.data).push(r);
    });
    const primeiros = new Map();
    const ultimos = new Map();
    porDia.forEach((regs) => {
        const uniqFuncs = new Set(regs.map((r) => r.funcionarioId));
        if (uniqFuncs.size < 2) return; // só conta dias com pelo menos 2 pessoas
        const ordEnt = [...regs].sort((a, b) => String(a.horaEntrada).localeCompare(String(b.horaEntrada)));
        const ordSai = [...regs].sort((a, b) => String(b.horaSaida).localeCompare(String(a.horaSaida)));
        const pId = ordEnt[0].funcionarioId;
        const uId = ordSai[0].funcionarioId;
        primeiros.set(pId, (primeiros.get(pId) || 0) + 1);
        ultimos.set(uId, (ultimos.get(uId) || 0) + 1);
    });
    return { primeiros, ultimos };
}

function acharPrimeiroAMarcaHoras(registrosOrdenados, ativosIdsSet, metaMinutos) {
    const acumulado = new Map();
    for (const r of registrosOrdenados) {
        if (!ativosIdsSet.has(r.funcionarioId)) continue;
        const mins = calcularMinutosRegistro(r);
        if (mins <= 0) continue;
        const novo = (acumulado.get(r.funcionarioId) || 0) + mins;
        acumulado.set(r.funcionarioId, novo);
        if (novo >= metaMinutos) return r.funcionarioId;
    }
    return null;
}

function liderUnico(mapaValores, piso) {
    let melhorId = null;
    let melhorVal = 0;
    mapaValores.forEach((val, id) => {
        if (val >= piso && val > melhorVal) {
            melhorVal = val;
            melhorId = id;
        }
    });
    return melhorId ? { id: melhorId, valor: melhorVal } : null;
}

/**
 * Calcula estatísticas completas das 50 conquistas automáticas + manuais.
 */
export function calcularEstatisticasConquistas(estado, mesIsoRef = "", opcoes = {}) {
    const modoRendimento = opcoes?.modoRendimento === true;
    const hojeIso = obterDataLocalIso();
    const diasSemFuncSet = new Set(Object.keys(estado.configuracoes?.diasSemFuncionamento || {}));
    const mesIso = mesIsoRef || hojeIso.slice(0, 7);

    const periodoAtivoId = obterPeriodoPorData(
        estado.periodos,
        hojeIso,
        estado.configuracoes?.periodoAtivoId || ""
    );
    const dataRefMes = `${mesIso}-15`;
    const periodoDoMesId = obterPeriodoPorData(estado.periodos, dataRefMes, "");
    const periodoRefId = modoRendimento ? periodoDoMesId : periodoAtivoId;
    const periodoObj = periodoRefId ? estado.periodos?.[periodoRefId] : null;

    const ativos = Object.entries(estado.funcionarios || {})
        .map(([id, f]) => ({ id, ...f }))
        .filter((f) => f && f.ativo !== false)
        .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
    const ativosIdsSet = new Set(ativos.map((f) => f.id));
    const ativosMap = new Map(ativos.map((f) => [f.id, f]));
    const totalAtivos = ativos.length;

    const todosRegistros = Object.values(estado.registros || {}).filter(
        (r) => r && r.funcionarioId && r.data && r.horaEntrada && r.horaSaida
    );
    const regsPorFunc = new Map();
    todosRegistros.forEach((r) => {
        if (!regsPorFunc.has(r.funcionarioId)) regsPorFunc.set(r.funcionarioId, []);
        regsPorFunc.get(r.funcionarioId).push(r);
    });

    const pertenceAoPeriodo = (r, pId, pObj) => {
        if (!pObj) return true;
        return r.periodoId === pId ||
            (pObj.dataInicio && pObj.dataFim && r.data >= pObj.dataInicio && r.data <= pObj.dataFim);
    };

    // Conjuntos globais do mês e do período (para coroas & trancadas)
    const regsMesGlobal = todosRegistros.filter((r) => {
        if (!ativosIdsSet.has(r.funcionarioId) || !r.data.startsWith(mesIso)) return false;
        if (!modoRendimento && periodoObj) return pertenceAoPeriodo(r, periodoAtivoId, periodoObj);
        return true;
    }).sort((a, b) => `${a.data} ${a.horaSaida}`.localeCompare(`${b.data} ${b.horaSaida}`));

    const regsPeriodoGlobal = todosRegistros.filter((r) => {
        if (!ativosIdsSet.has(r.funcionarioId)) return false;
        if (modoRendimento) {
            return r.data.startsWith(mesIso) || (periodoObj && pertenceAoPeriodo(r, periodoRefId, periodoObj) && r.data.slice(0, 7) <= mesIso);
        }
        return periodoObj ? pertenceAoPeriodo(r, periodoAtivoId, periodoObj) : true;
    }).sort((a, b) => `${a.data} ${a.horaSaida}`.localeCompare(`${b.data} ${b.horaSaida}`));

    // Combina catálogo automático (50) + personalizadas (Firebase)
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
            fixaInalcancavel: Boolean(c.inalcancavel) || c.raridadeFixa === "inalcancavel",
            raridadeFixa: c.raridadeFixa || (c.inalcancavel ? "inalcancavel" : ""),
            tooltip: String(c.tooltip || "Conquista especial do HOLOC.").trim(),
            regraAdmin: String(c.regraAdmin || "Atribuída manualmente pela coordenação.").trim(),
            periodoId: c.periodoId || "",
            mesIso: c.mesIso || "",
            ganhadoresIds: Array.isArray(c.ganhadores)
                ? c.ganhadores
                : Object.keys(c.ganhadores || {}).filter((k) => Boolean(c.ganhadores[k]))
        }));

    const personalizadasVisiveis = personalizadasRaw.filter((c) => {
        if (c.fixaInalcancavel || c.raridadeFixa === "eterna") return true;
        if (modoRendimento) {
            if (c.mesIso && c.mesIso === mesIso) return true;
            if (c.periodoId && periodoDoMesId && c.periodoId === periodoDoMesId) return true;
            return false;
        }
        if (!periodoAtivoId) return true;
        return c.periodoId === periodoAtivoId;
    });

    const catalogoCompleto = [...CATALOGO_CONQUISTAS, ...personalizadasVisiveis];

    const ganhadoresMap = new Map();
    const detalheExtraMap = new Map();
    catalogoCompleto.forEach((c) => ganhadoresMap.set(c.id, []));

    const conquistasPorFunc = new Map();
    ativos.forEach((f) => conquistasPorFunc.set(f.id, []));

    const adicionar = (funcId, conqId) => {
        const func = ativosMap.get(funcId);
        if (!func) return;
        const arr = ganhadoresMap.get(conqId);
        if (!arr || arr.some((g) => g.id === funcId)) return;
        arr.push({ id: func.id, nome: func.nome || "Integrante" });
        conquistasPorFunc.get(funcId)?.push(conqId);
    };

    // Mapas para coroas
    const noiteMesMap = new Map();
    const pontualMesMap = new Map();
    const dobradinhaMesMap = new Map();
    const horasPeriodoMap = new Map();
    const diasValidosPeriodoMap = new Map();
    const seqUteisPeriodoMap = new Map();
    const maiorTurnoPeriodoMap = new Map();

    const primUltMes = contarPrimeiroEUltimoDoDia(regsMesGlobal, ativosIdsSet);
    const primUltPeriodo = contarPrimeiroEUltimoDoDia(regsPeriodoGlobal, ativosIdsSet);

    let dataPrimeiraMetaVencedor = null; // { id, ts }

    ativos.forEach((func) => {
        // 1. Precursores (permanente)
        if (ehPrecursor(func.nome)) adicionar(func.id, "precursores");

        // 2. Personalizadas manuais
        personalizadasVisiveis.forEach((c) => {
            if (c.ganhadoresIds.includes(func.id)) adicionar(func.id, c.id);
        });

        const regsFunc = regsPorFunc.get(func.id) || [];

        // === RECORTE MENSAL ===
        const regsMes = regsFunc.filter((r) => {
            if (!r.data.startsWith(mesIso)) return false;
            if (!modoRendimento && periodoObj) return pertenceAoPeriodo(r, periodoAtivoId, periodoObj);
            return true;
        });

        let mManha = 0, mTarde = 0, mNoite = 0;
        const diasMadrugada = new Set();
        const diasPontuais = new Set();
        const diasSegundasValidas = new Set();
        let temNoSegundo = false, temSextou = false, temAuto = false;
        const qtdPorDiaMes = new Map();
        const { minutosPorDia: minsDiaMes } = calcularMinutosSemSobreposicao(regsMes);

        regsMes.forEach((r) => {
            const dist = distribuirMinutosPorTurno(r.horaEntrada, r.horaSaida);
            mManha += dist.manha;
            mTarde += dist.tarde;
            mNoite += dist.noite;

            const entMin = parseMinutos(r.horaEntrada);
            const saiMin = parseMinutos(r.horaSaida);
            if (entMin !== null && entMin >= TURNO_MANHA_INI && entMin <= 7 * 60 + 30) diasMadrugada.add(r.data);
            if (entMin !== null && ((entMin >= 8 * 60 + 58 && entMin <= 9 * 60) || (entMin >= 12 * 60 + 58 && entMin <= 13 * 60))) {
                diasPontuais.add(r.data);
            }
            if (temSegundoZeroReal(r.horaEntrada) || temSegundoZeroReal(r.horaSaida)) temNoSegundo = true;
            if (ehSexta(r.data) && saiMin !== null && saiMin >= 18 * 60) temSextou = true;
            if (r.ajusteAutomatico) temAuto = true;
            qtdPorDiaMes.set(r.data, (qtdPorDiaMes.get(r.data) || 0) + 1);
        });

        const diasValidosMes = new Set();
        minsDiaMes.forEach((m, dIso) => {
            if (m >= MINUTOS_DIA_VALIDO) {
                diasValidosMes.add(dIso);
                if (ehSegunda(dIso)) diasSegundasValidas.add(dIso);
            }
        });

        let diasDobradinhaMes = 0;
        qtdPorDiaMes.forEach((cnt) => { if (cnt >= 2) diasDobradinhaMes++; });

        const semAval = avaliarSemanasMes(func, regsMes, mesIso, hojeIso, obterMetasConfig(estado));
        if (semAval.primeiraSemanaMetaCumprida && semAval.dataFechouPrimeiraMeta) {
            if (!dataPrimeiraMetaVencedor || semAval.dataFechouPrimeiraMeta < dataPrimeiraMetaVencedor.ts) {
                dataPrimeiraMetaVencedor = { id: func.id, ts: semAval.dataFechouPrimeiraMeta };
            }
        }

        const extMes = calcularExtrasECompensacao(func, regsMes, estado, diasSemFuncSet);
        if (mManha >= 60) adicionar(func.id, "manha_holoc");
        if (mTarde >= 60) adicionar(func.id, "tarde_holoc");
        if (extMes.maxDiasMesmaSem >= 2) adicionar(func.id, "duas_na_semana");
        if (extMes.compensouFora) adicionar(func.id, "conta_fechada");
        if (extMes.extrasMin >= 10 * 60) adicionar(func.id, "hora_extra");
        if (mManha >= 180 && mTarde >= 180 && mNoite >= 180) adicionar(func.id, "morador_holoc");
        // corujao avaliado no recorte de período (v12)
        if (diasMadrugada.size >= 3) adicionar(func.id, "madrugador");
        if (diasPontuais.size >= 3) adicionar(func.id, "relogio_suico");
        if (temNoSegundo) adicionar(func.id, "no_segundo");
        if (diasDobradinhaMes >= 1) adicionar(func.id, "dobradinha");
        if (temSextou) adicionar(func.id, "sextou");
        if (diasSegundasValidas.size >= 3) adicionar(func.id, "segunda_braba");
        if (regsMes.length >= 3 && !temAuto) adicionar(func.id, "zero_esquecimento");
        if (maiorSequenciaDiasUteis(diasValidosMes, diasSemFuncSet) >= 4) adicionar(func.id, "embalado");
        if (semAval.fechadasTotal >= 2 && semAval.fechadasComDiaValido === semAval.fechadasTotal) adicionar(func.id, "presenca_firme");
        if (semAval.maiorSeq >= 2) adicionar(func.id, "meta_em_dia");
        if (semAval.fechadasTotal >= 3 && semAval.fechadasMetaCumprida === semAval.fechadasTotal) adicionar(func.id, "semana_de_ouro");

        noiteMesMap.set(func.id, mNoite);
        pontualMesMap.set(func.id, diasPontuais.size);
        dobradinhaMesMap.set(func.id, diasDobradinhaMes);

        // === RECORTE DE PERÍODO ===
        const regsPeriodo = modoRendimento
            ? regsFunc.filter((r) => r.data.startsWith(mesIso) || (periodoObj && pertenceAoPeriodo(r, periodoRefId, periodoObj) && r.data.slice(0, 7) <= mesIso))
            : (periodoObj ? regsFunc.filter((r) => pertenceAoPeriodo(r, periodoAtivoId, periodoObj)) : regsFunc);

        const { totalMinutos, minutosPorDia: minsDiaPer } = calcularMinutosSemSobreposicao(regsPeriodo);
        const diasValidosPer = new Set();
        let maxDiaMins = 0;
        minsDiaPer.forEach((m, dIso) => {
            if (m > maxDiaMins) maxDiaMins = m;
            if (m >= MINUTOS_DIA_VALIDO) diasValidosPer.add(dIso);
        });

        let pManha = 0, pTarde = 0, pNoite = 0;
        let maxTurnoUnico = 0;
        let temFds = false, temLargada = false, temFechou = false;
        const equipesSet = new Set();
        const diasUteisPorSem = new Map();

        regsPeriodo.forEach((r) => {
            const dist = distribuirMinutosPorTurno(r.horaEntrada, r.horaSaida);
            pManha += dist.manha;
            pTarde += dist.tarde;
            pNoite += dist.noite;

            const dur = calcularMinutosRegistro(r);
            if (dur > maxTurnoUnico) maxTurnoUnico = dur;

            if (ehFimDeSemana(r.data)) temFds = true;
            if (r.categoria) equipesSet.add(normalizarTexto(r.categoria));

            if (periodoObj?.dataInicio && diferencaDias(periodoObj.dataInicio, r.data) >= 0 && diferencaDias(periodoObj.dataInicio, r.data) <= 6) {
                temLargada = true;
            }
            if (periodoObj?.dataFim && diferencaDias(r.data, periodoObj.dataFim) >= 0 && diferencaDias(r.data, periodoObj.dataFim) <= 6) {
                temFechou = true;
            }
            if (ehDiaUtil(r.data)) {
                const [a, m, d] = r.data.split("-").map(Number);
                const dt = new Date(a, m - 1, d);
                const dow = dt.getDay();
                const seg = new Date(dt);
                seg.setDate(dt.getDate() - (dow - 1));
                const chaveSem = `${seg.getFullYear()}-${String(seg.getMonth() + 1).padStart(2, "0")}-${String(seg.getDate()).padStart(2, "0")}`;
                if (!diasUteisPorSem.has(chaveSem)) diasUteisPorSem.set(chaveSem, new Set());
                diasUteisPorSem.get(chaveSem).add(dow);
            }
        });

        let temSemanaCheia = false;
        diasUteisPorSem.forEach((setDow) => { if (setDow.size >= 5) temSemanaCheia = true; });

        const extPer = calcularExtrasECompensacao(func, regsPeriodo, estado, diasSemFuncSet);
        if (regsPeriodo.length >= 1) adicionar(func.id, "primeiro_passo");
        if (extPer.extrasMin >= 40 * 60) adicionar(func.id, "alem_do_expediente");
        if (diasValidosPer.size >= 1) adicionar(func.id, "bateu_cartao");
        if (temLargada) adicionar(func.id, "largada");
        if (temFechou) adicionar(func.id, "fechou_ciclo");
        if ((primUltPeriodo.primeiros.get(func.id) || 0) >= 3) adicionar(func.id, "primeiro_do_dia");
        if ((primUltPeriodo.ultimos.get(func.id) || 0) >= 3) adicionar(func.id, "apaga_a_luz");
        if (temSemanaCheia) adicionar(func.id, "semana_cheia");
        if (pManha >= 60 && pTarde >= 60 && pNoite >= 60) adicionar(func.id, "os_3_turnos");
        if (pNoite >= 180) adicionar(func.id, "corujao");
        if (equipesSet.size >= 2) adicionar(func.id, "dupla_jornada");
        if (equipesSet.size >= 3) adicionar(func.id, "tres_em_um");
        if (temFds) adicionar(func.id, "plantao_fds");
        if (maxDiaMins >= 360) adicionar(func.id, "maratonista");
        if (diasValidosPer.size >= 10) adicionar(func.id, "dias_10");
        if (diasValidosPer.size >= 25) adicionar(func.id, "dias_25");
        if (totalMinutos >= 25 * 60) adicionar(func.id, "marco_25h");
        if (totalMinutos >= 50 * 60) adicionar(func.id, "marco_50h");
        if (totalMinutos >= 100 * 60) adicionar(func.id, "marco_100h");
        if (totalMinutos >= 150 * 60) adicionar(func.id, "marco_150h");

        horasPeriodoMap.set(func.id, totalMinutos);
        diasValidosPeriodoMap.set(func.id, diasValidosPer.size);
        seqUteisPeriodoMap.set(func.id, maiorSequenciaDiasUteis(diasValidosPer, diasSemFuncSet));
        maiorTurnoPeriodoMap.set(func.id, maxTurnoUnico);
    });

    // === COROAS DISPUTÁVEIS (1 DONO POR VEZ) ===
    const cNoite = liderUnico(noiteMesMap, 180);
    if (cNoite) adicionar(cNoite.id, "dono_da_noite");

    const cAb = liderUnico(primUltMes.primeiros, 3);
    if (cAb) adicionar(cAb.id, "abertura_de_ouro");

    const cGu = liderUnico(primUltMes.ultimos, 3);
    if (cGu) adicionar(cGu.id, "guardiao_chave");

    const cPt = liderUnico(pontualMesMap, 3);
    if (cPt) adicionar(cPt.id, "mais_pontual");

    const cDob = liderUnico(dobradinhaMesMap, 3);
    if (cDob) adicionar(cDob.id, "dono_dobradinha");

    const cTopo = liderUnico(horasPeriodoMap, 10 * 60);
    if (cTopo) adicionar(cTopo.id, "no_topo");

    const cDias = liderUnico(diasValidosPeriodoMap, 5);
    if (cDias) adicionar(cDias.id, "recorde_dias");

    const cSeq = liderUnico(seqUteisPeriodoMap, 4);
    if (cSeq) adicionar(cSeq.id, "maior_sequencia");

    const cTurno = liderUnico(maiorTurnoPeriodoMap, 5 * 60);
    if (cTurno) {
        adicionar(cTurno.id, "maior_turno");
        detalheExtraMap.set("maior_turno", `Recorde: ${formatarMinutosEmHoras(cTurno.valor)}`);
    }

    // === TRANCADAS NO 1º A BATER (9) ===
    const pValidoMes = regsMesGlobal.find((r) => calcularMinutosRegistro(r) >= MINUTOS_DIA_VALIDO);
    if (pValidoMes) adicionar(pValidoMes.funcionarioId, "abriu_o_mes");

    if (dataPrimeiraMetaVencedor) adicionar(dataPrimeiraMetaVencedor.id, "primeira_meta");

    const p15hMes = acharPrimeiroAMarcaHoras(regsMesGlobal, ativosIdsSet, 15 * 60);
    if (p15hMes) adicionar(p15hMes, "sprint_15h");

    const pFdsMes = regsMesGlobal.find((r) => ehFimDeSemana(r.data));
    if (pFdsMes) adicionar(pFdsMes.funcionarioId, "pioneiro_fds");

    const pEstreouDia1 = periodoObj?.dataInicio
        ? regsPeriodoGlobal.find((r) => r.data === periodoObj.dataInicio && r.horaEntrada)
        : null;
    const pEstreou = pEstreouDia1 || regsPeriodoGlobal.find((r) => r.horaEntrada);
    if (pEstreou) adicionar(pEstreou.funcionarioId, "estreou_periodo");

    const p25 = acharPrimeiroAMarcaHoras(regsPeriodoGlobal, ativosIdsSet, 25 * 60);
    if (p25) adicionar(p25, "primeiro_25h");

    const p50 = acharPrimeiroAMarcaHoras(regsPeriodoGlobal, ativosIdsSet, 50 * 60);
    if (p50) adicionar(p50, "primeiro_50h");

    const p100 = acharPrimeiroAMarcaHoras(regsPeriodoGlobal, ativosIdsSet, 100 * 60);
    if (p100) adicionar(p100, "primeiro_100h");

    const p150 = acharPrimeiroAMarcaHoras(regsPeriodoGlobal, ativosIdsSet, 150 * 60);
    if (p150) adicionar(p150, "primeiro_150h");

    // 6. ETERNAS / VITALÍCIAS (somam TODOS os períodos da história, sem nunca zerar)
    const totalVidaMinMap = new Map();
    ativos.forEach((f) => {
        const porDia = new Map();
        let primeiraData = "";
        todosRegistros.forEach((r) => {
            if (!r || r.funcionarioId !== f.id || !r.data || !r.horaEntrada) return;
            if (!primeiraData || r.data < primeiraData) primeiraData = r.data;
            if (!r.horaSaida) return;
            if (!porDia.has(r.data)) porDia.set(r.data, []);
            porDia.get(r.data).push(r);
        });
        let totalVidaMin = 0;
        porDia.forEach((arrDia) => {
            const resDia = calcularMinutosSemSobreposicao(arrDia);
            totalVidaMin += (resDia?.totalMinutos || 0);
        });
        totalVidaMinMap.set(f.id, totalVidaMin);
        if (totalVidaMin >= 500 * 60) {
            adicionar(f.id, "veterano_holoc");
            if (!detalheExtraMap.has("veterano_holoc")) {
                detalheExtraMap.set("veterano_holoc", `Total: ${formatarMinutosEmHoras(totalVidaMin)}`);
            }
        }
        if (totalVidaMin >= 1000 * 60) {
            adicionar(f.id, "lenda_holoc");
            const dataFmt = primeiraData ? primeiraData.split("-").reverse().join("/") : "";
            const txt = dataFmt
                ? `1º ponto: ${dataFmt} · ${formatarMinutosEmHoras(totalVidaMin)}`
                : `Total: ${formatarMinutosEmHoras(totalVidaMin)}`;
            detalheExtraMap.set("lenda_holoc", txt);
        }
    });

    // Coroa Colecionador (calculada após todas as outras, excluindo Precursores e ela mesma)
    const qtdConqMap = new Map();
    conquistasPorFunc.forEach((ids, funcId) => {
        const cont = ids.filter((id) => id !== "precursores" && id !== "colecionador").length;
        qtdConqMap.set(funcId, cont);
    });
    const cCol = liderUnico(qtdConqMap, 6);
    if (cCol) {
        adicionar(cCol.id, "colecionador");
        detalheExtraMap.set("colecionador", `${cCol.valor} conquistas`);
    }

    // === SIMULAÇÃO CRONOLÓGICA DE FIM DE DIA PARA AS COROAS DISPUTÁVEIS ===
    // Fecha o cálculo sempre no fim de cada dia (r.data <= dIso) para evitar "roubo" falso no meio do turno aberto.
    const coroasInfoPorId = new Map();
    const coroasPerdidasPorFunc = new Map();
    ativos.forEach((f) => coroasPerdidasPorFunc.set(f.id, []));

    const nomesPorId = new Map(ativos.map((f) => [f.id, f.nome || "Integrante"]));
    const catById = new Map(catalogoCompleto.map((c) => [c.id, c]));

    const datasSimSet = new Set();
    regsPeriodoGlobal.forEach((r) => { if (r.data) datasSimSet.add(r.data); });
    regsMesGlobal.forEach((r) => { if (r.data) datasSimSet.add(r.data); });
    const datasSim = [...datasSimSet].sort();

    const histPorCoroa = new Map();
    const donoSimAnterior = new Map();
    const perdeuParaMap = new Map(); // `${conqId}__${funcId}` -> { tomadaPorId, tomadaPorNome, dataTroca }

    IDS_COROAS_DISPUTAVEIS.forEach((cid) => {
        histPorCoroa.set(cid, []);
        donoSimAnterior.set(cid, "");
    });

    datasSim.forEach((dIso) => {
        const rMesAte = regsMesGlobal.filter((r) => r.data <= dIso);
        const rPerAte = regsPeriodoGlobal.filter((r) => r.data <= dIso);
        const snap = calcularSnapshotLideresCoroas(rMesAte, rPerAte, ativosIdsSet, diasSemFuncSet);
        Object.entries(snap).forEach(([cid, novoDonoId]) => {
            const antId = donoSimAnterior.get(cid) || "";
            if (novoDonoId && novoDonoId !== antId) {
                if (antId) {
                    const entry = {
                        deId: antId,
                        deNome: nomesPorId.get(antId) || "Integrante",
                        paraId: novoDonoId,
                        paraNome: nomesPorId.get(novoDonoId) || "Integrante",
                        data: dIso
                    };
                    histPorCoroa.get(cid).push(entry);
                    perdeuParaMap.set(`${cid}__${antId}`, {
                        tomadaPorId: novoDonoId,
                        tomadaPorNome: entry.paraNome,
                        dataTroca: dIso
                    });
                }
                donoSimAnterior.set(cid, novoDonoId);
            }
        });
    });

    IDS_COROAS_DISPUTAVEIS.forEach((cid) => {
        const ganhadores = ganhadoresMap.get(cid) || [];
        const donoAtual = ganhadores[0] || null;
        const donoAtualId = donoAtual?.id || "";
        const donoAtualNome = donoAtual?.nome || "";
        const hist = histPorCoroa.get(cid) || [];
        // Última troca envolvendo o dono atual
        const ultimaTroca = [...hist].reverse().find((h) => h.paraId === donoAtualId) || null;
        coroasInfoPorId.set(cid, {
            donoAtualId,
            donoAtualNome,
            donoAnteriorId: ultimaTroca?.deId || "",
            donoAnteriorNome: ultimaTroca?.deNome || "",
            dataTroca: ultimaTroca?.data || "",
            dataTrocaBr: ultimaTroca ? formatarDataCurtaDiaMes(ultimaTroca.data) : "",
            historico: hist
        });

        // Registra coroas perdidas para qualquer ex-dono que não a detém hoje
        const exDonosIds = new Set(hist.map((h) => h.deId));
        exDonosIds.forEach((exId) => {
            if (exId === donoAtualId || !coroasPerdidasPorFunc.has(exId)) return;
            const infoPerda = perdeuParaMap.get(`${cid}__${exId}`);
            const cat = catById.get(cid);
            if (!cat) return;
            coroasPerdidasPorFunc.get(exId).push({
                id: cid,
                nome: cat.nome,
                icone: cat.icone,
                rarId: cat.raridadeFixa || "mitica",
                rar: (TIERS_FIXOS[cat.raridadeFixa] || TIERS_FIXOS.mitica).nome,
                tomadaPorId: infoPerda?.tomadaPorId || donoAtualId,
                tomadaPorNome: infoPerda?.tomadaPorNome || donoAtualNome,
                donoAtualId,
                donoAtualNome,
                dataTroca: infoPerda?.dataTroca || "",
                dataTrocaBr: infoPerda?.dataTroca ? formatarDataCurtaDiaMes(infoPerda.dataTroca) : ""
            });
        });
    });

    // Monta ranking ordenado da mais rara (Inalcançável fixa no topo) para a mais comum
    const lista = catalogoCompleto.map((cat) => {
        const ganhadores = ganhadoresMap.get(cat.id) || [];
        const qtd = ganhadores.length;
        const percentual = totalAtivos > 0 ? Math.round((qtd / totalAtivos) * 1000) / 10 : 0;
        const tier = calcularTierRaridade(percentual, cat.fixaInalcancavel, Boolean(cat.exclusivaUnica), cat.raridadeFixa || "");
        const disputavel = IDS_COROAS_DISPUTAVEIS.has(cat.id);
        const coroaInfo = disputavel ? (coroasInfoPorId.get(cat.id) || null) : null;
        return {
            ...cat,
            disputavel,
            coroaInfo,
            quantidade: qtd,
            totalAtivos,
            percentual,
            tier,
            detalheExtra: detalheExtraMap.get(cat.id) || "",
            ganhadores
        };
    }).sort((a, b) => {
        if (a.tier.ordem !== b.tier.ordem) return a.tier.ordem - b.tier.ordem;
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
                if (a.tier.ordem !== b.tier.ordem) return a.tier.ordem - b.tier.ordem;
                if (a.percentual !== b.percentual) return a.percentual - b.percentual;
                return a.nome.localeCompare(b.nome, "pt-BR");
            });
        conquistasDetalhadasPorFunc.set(funcId, items);
    });

    // === PROGRESSO "AINDA POR CONQUISTAR" (REGRAS ANTI-SPOILER) ===
    // 1) Barra numérica APENAS em marcos óbvios (25/50/100/150h, 10/25 dias, 500/1000h vitalícias).
    // 2) Coroas disputáveis não conquistadas mostram nome + dono atual (sem spoiler de regra/piso).
    // 3) Demais conquistas secretas aparecem como "???" sem barra nem dica de regra.
    // 4) Inalcançáveis e Únicas já tomadas no ciclo ficam fora.
    const progressoPorFunc = new Map();
    ativos.forEach((f) => {
        const conquistadasSet = new Set(conquistasPorFunc.get(f.id) || []);
        const minsPer = horasPeriodoMap.get(f.id) || 0;
        const diasPer = diasValidosPeriodoMap.get(f.id) || 0;
        const minsVida = totalVidaMinMap.get(f.id) || 0;

        const comBarra = [];
        METAS_BARRA_PROGRESSO.forEach((meta) => {
            if (conquistadasSet.has(meta.id)) return;
            const cat = mapaPorId.get(meta.id);
            if (!cat) return;
            const atual = meta.escopo === "vida" ? minsVida : (meta.unidade === "d" ? diasPer : minsPer);
            const pct = Math.max(0, Math.min(99, Math.round((atual / meta.alvo) * 100)));
            let txt = "";
            if (meta.unidade === "h") {
                const falta = Math.max(0, meta.alvo - atual);
                txt = `${formatarMinutosEmHoras(atual)} de ${Math.round(meta.alvo / 60)}h · faltam ${formatarMinutosEmHoras(falta)}`;
            } else {
                const falta = Math.max(0, meta.alvo - atual);
                txt = `${atual} de ${meta.alvo} dias · ${falta === 1 ? "falta 1 dia" : `faltam ${falta} dias`}`;
            }
            comBarra.push({
                id: cat.id,
                nome: cat.nome,
                icone: cat.icone,
                rarId: cat.tier.id,
                rar: cat.tier.nome,
                escopo: meta.escopo === "vida" ? "Eterna" : "Período",
                pct,
                txt
            });
        });

        const perdidasIds = new Set((coroasPerdidasPorFunc.get(f.id) || []).map((c) => c.id));
        const coroasEmDisputa = [];
        IDS_COROAS_DISPUTAVEIS.forEach((cid) => {
            if (conquistadasSet.has(cid) || perdidasIds.has(cid)) return;
            const cat = mapaPorId.get(cid);
            if (!cat) return;
            const info = coroasInfoPorId.get(cid);
            coroasEmDisputa.push({
                id: cat.id,
                nome: cat.nome,
                icone: cat.icone,
                rarId: cat.tier.id,
                rar: cat.tier.nome,
                donoAtualNome: info?.donoAtualNome || ""
            });
        });

        let secretasQtd = 0;
        lista.forEach((cat) => {
            if (conquistadasSet.has(cat.id)) return;
            if (cat.fixaInalcancavel || cat.tier.id === "inalcancavel") return;
            if (cat.exclusivaUnica && cat.quantidade > 0) return;
            if (cat.isCustom) return;
            if (IDS_BARRA_SET.has(cat.id)) return;
            if (IDS_COROAS_DISPUTAVEIS.has(cat.id)) return;
            secretasQtd++;
        });

        progressoPorFunc.set(f.id, {
            comBarra,
            coroasEmDisputa,
            secretasQtd
        });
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
        conquistasDetalhadasPorFunc,
        coroasInfoPorId,
        coroasPerdidasPorFunc,
        progressoPorFunc
    };
}
