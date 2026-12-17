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
export function calcularTierRaridade(percentual, fixaInalcancavel = false, exclusivaUnica = false) {
    if (fixaInalcancavel) return { id: "inalcancavel", nome: "Inalcançável", ordem: 0 };
    if (percentual <= 0) return { id: "ninguem", nome: "Ninguém ainda", ordem: 1 };
    if (exclusivaUnica) return { id: "unica", nome: "Única", ordem: 2 };
    if (percentual <= 5) return { id: "mitica", nome: "Mítica", ordem: 3 };
    if (percentual <= 12) return { id: "lendaria", nome: "Lendária", ordem: 4 };
    if (percentual <= 22) return { id: "epica", nome: "Épica", ordem: 5 };
    if (percentual <= 35) return { id: "ultra_rara", nome: "Ultra-rara", ordem: 6 };
    if (percentual <= 50) return { id: "rara", nome: "Rara", ordem: 7 };
    if (percentual <= 70) return { id: "incomum", nome: "Incomum", ordem: 8 };
    return { id: "comum", nome: "Comum", ordem: 9 };
}

// ==========================================
// CATÁLOGO OFICIAL: 50 CONQUISTAS AUTOMÁTICAS
// 1 Permanente + 22 Mensais (13 abertas + 5 coroas + 4 trancadas)
//              + 27 Período (17 abertas + 5 coroas + 5 trancadas)
// ==========================================
export const CATALOGO_CONQUISTAS = [
    // 1. PERMANENTE / INALCANÇÁVEL (1)
    { id: "precursores", nome: "Precursores", icone: "◆", tipo: "evento", tipoRotulo: "Evento único", fixaInalcancavel: true,
      tooltip: "Estava aqui quando tudo começou.",
      regraAdmin: "Lista fechada dos 15 primeiros integrantes (10, 11 e 12/11/2026)." },

    // 2. MENSAIS ABERTAS (13)
    { id: "morador_holoc", nome: "Morador do HOLOC", icone: "⌂", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Já pode deixar a escova de dente no armário.",
      regraAdmin: "≥ 3h (180 min) em cada um dos 3 turnos (Manhã, Tarde e Noite) no mês." },
    { id: "corujao", nome: "Corujão", icone: "☾", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "O relógio virou e você continuou aqui.",
      regraAdmin: "≥ 3h (180 min) acumuladas na Noite (19h–05h39) no mês." },
    { id: "madrugador", nome: "Madrugador", icone: "☼", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Chegou antes da vassoura.",
      regraAdmin: "≥ 3 dias distintos com entrada entre 05:40 e 07:30 no mês." },
    { id: "relogio_suico", nome: "Relógio Suíço", icone: "◷", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Pontualidade de laboratório.",
      regraAdmin: "≥ 3 dias com entrada entre 08:58–09:00 ou 12:58–13:00 no mês." },
    { id: "no_segundo", nome: "No Segundo", icone: "◎", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Precisão cirúrgica.",
      regraAdmin: "≥ 1 entrada ou saída gravada com segundos exatamente :00 no mês (só conta registros com segundos)." },
    { id: "dobradinha", nome: "Dobradinha", icone: "⇄", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Voltou para o segundo round.",
      regraAdmin: "≥ 2 turnos separados (entrada e saída) no mesmo dia no mês." },
    { id: "sextou", nome: "Sextou?", icone: "★", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Nem todo mundo vai cedo para casa.",
      regraAdmin: "≥ 1 saída registrada em sexta-feira após as 18:00 no mês." },
    { id: "segunda_braba", nome: "Segunda Braba", icone: "▲", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Começou a semana no gás.",
      regraAdmin: "Dia válido (≥ 3h) em pelo menos 3 segundas-feiras no mês." },
    { id: "zero_esquecimento", nome: "Zero Esquecimento", icone: "✓", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Memória de elefante.",
      regraAdmin: "Pelo menos 3 registros fechados no mês e nenhuma Saída Auto." },
    { id: "embalado", nome: "Embalado", icone: "»", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Pegou o ritmo e não soltou.",
      regraAdmin: "≥ 4 dias úteis consecutivos válidos (≥ 3h) no mês." },
    { id: "presenca_firme", nome: "Presença Firme", icone: "●", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Toda semana, lá estava.",
      regraAdmin: "≥ 1 dia válido (≥ 3h) em todas as semanas fechadas do mês (mín. 2)." },
    { id: "meta_em_dia", nome: "Meta em Dia", icone: "⚡", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Constância silenciosa.",
      regraAdmin: "Cumpriu a meta semanal em ≥ 2 semanas seguidas no mês." },
    { id: "semana_de_ouro", nome: "Semana de Ouro", icone: "✦", tipo: "mensal", tipoRotulo: "Mensal",
      tooltip: "Impecável do início ao fim.",
      regraAdmin: "Cumpriu a meta semanal em todas as semanas fechadas do mês (mín. 2)." },

    // 3. PERÍODO ABERTAS (17)
    { id: "bateu_cartao", nome: "Bateu Cartão", icone: "✓", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Primeira marca no caderno.",
      regraAdmin: "Completou o 1º turno válido (≥ 3h) no período." },
    { id: "largada", nome: "Largada", icone: "▸", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "A campainha mal tocou.",
      regraAdmin: "Registrou ponto nos 7 primeiros dias do período." },
    { id: "fechou_ciclo", nome: "Fechou o Ciclo", icone: "◂", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Ficou até o último capítulo.",
      regraAdmin: "Registrou ponto nos 7 últimos dias do período." },
    { id: "primeiro_do_dia", nome: "Primeiro do Dia", icone: "☀", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "A sala ainda estava em silêncio.",
      regraAdmin: "1ª entrada no dia em ≥ 3 dias do período (só dias com ≥ 2 pessoas)." },
    { id: "apaga_a_luz", nome: "Apaga a Luz", icone: "◑", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Não esquece a chave.",
      regraAdmin: "Última saída no dia em ≥ 3 dias do período (só dias com ≥ 2 pessoas)." },
    { id: "semana_cheia", nome: "Semana Cheia", icone: "▤", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Cinco de cinco.",
      regraAdmin: "Registrou ponto em todos os 5 dias úteis (seg–sex) de uma semana no período." },
    { id: "os_3_turnos", nome: "Os 3 Turnos", icone: "◐", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Conhece todas as luzes da sala.",
      regraAdmin: "Passou por Manhã, Tarde e Noite ao menos 1 vez durante o período." },
    { id: "dupla_jornada", nome: "Dupla Jornada", icone: "◈", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Em duas frentes ao mesmo tempo.",
      regraAdmin: "Registros em ≥ 2 equipes diferentes no período." },
    { id: "tres_em_um", nome: "Três em Um", icone: "❖", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Está em todo lugar.",
      regraAdmin: "Registros em ≥ 3 equipes diferentes no período." },
    { id: "plantao_fds", nome: "Plantão FDS", icone: "♦", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Sábado e domingo também têm história.",
      regraAdmin: "≥ 1 registro em sábado ou domingo no período." },
    { id: "maratonista", nome: "Maratonista", icone: "▲", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "O tempo voou hoje.",
      regraAdmin: "≥ 6h (360 min) acumuladas em um único dia no período." },
    { id: "dias_10", nome: "10 Dias Válidos", icone: "◔", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Dez voltas completas.",
      regraAdmin: "≥ 10 dias distintos com ≥ 3h no período." },
    { id: "dias_25", nome: "25 Dias Válidos", icone: "◉", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Virou parte da paisagem.",
      regraAdmin: "≥ 25 dias distintos com ≥ 3h no período." },
    { id: "marco_25h", nome: "25 Horas", icone: "◔", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Primeiras pegadas.",
      regraAdmin: "≥ 25h acumuladas no período (sem sobreposição)." },
    { id: "marco_50h", nome: "50 Horas", icone: "◑", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Já conhece cada tomada da sala.",
      regraAdmin: "≥ 50h acumuladas no período (sem sobreposição)." },
    { id: "marco_100h", nome: "100 Horas", icone: "●", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Patrimônio tombado do laboratório.",
      regraAdmin: "≥ 100h acumuladas no período (sem sobreposição)." },
    { id: "marco_150h", nome: "150 Horas", icone: "✦", tipo: "periodo", tipoRotulo: "Período",
      tooltip: "Já virou mobília do departamento.",
      regraAdmin: "≥ 150h acumuladas no período (sem sobreposição)." },

    // 4. COROAS DISPUTÁVEIS — 1 DONO POR VEZ (5 Mensais + 5 Período = 10)
    { id: "dono_da_noite", exclusivaUnica: true, nome: "Dono da Noite", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "A noite inteira tem o seu nome.",
      regraAdmin: "1 dono: maior tempo acumulado na Noite no mês (piso: 3h)." },
    { id: "abertura_de_ouro", exclusivaUnica: true, nome: "Abertura de Ouro", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "A porta só abre depois de você.",
      regraAdmin: "1 dono: mais vezes 1º a entrar no dia no mês em dias com ≥ 2 pessoas (piso: 3×)." },
    { id: "guardiao_chave", exclusivaUnica: true, nome: "Guardião da Chave", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "O último que fecha a tranca.",
      regraAdmin: "1 dono: mais vezes último a sair no dia no mês em dias com ≥ 2 pessoas (piso: 3×)." },
    { id: "mais_pontual", exclusivaUnica: true, nome: "Mais Pontual", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "Mais preciso que o relógio do servidor.",
      regraAdmin: "1 dono: mais entradas em 08:58–09:00 ou 12:58–13:00 no mês (piso: 3×)." },
    { id: "dono_dobradinha", exclusivaUnica: true, nome: "Dono da Dobradinha", icone: "♛", tipo: "mensal", tipoRotulo: "Coroa · Mensal",
      tooltip: "Manhã, almoço e round dois.",
      regraAdmin: "1 dono: mais dias com 2 turnos separados no mês (piso: 3 dias)." },
    { id: "no_topo", exclusivaUnica: true, nome: "No Topo", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "Ninguém passou mais tempo por aqui.",
      regraAdmin: "1 dono: maior total de horas acumuladas no período (piso: 10h)." },
    { id: "recorde_dias", exclusivaUnica: true, nome: "Recorde de Dias", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "Raro é o dia em que não aparece.",
      regraAdmin: "1 dono: maior nº de dias válidos (≥ 3h) no período (piso: 5 dias)." },
    { id: "maior_sequencia", exclusivaUnica: true, nome: "Maior Sequência", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "Engatou uma marcha que ninguém alcançou.",
      regraAdmin: "1 dono: maior sequência de dias úteis seguidos válidos no período (piso: 4 dias)." },
    { id: "maior_turno", exclusivaUnica: true, nome: "Maior Turno", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "Um turno que virou lenda.",
      regraAdmin: "1 dono: maior turno contínuo único no período (piso: 5h)." },
    { id: "colecionador", exclusivaUnica: true, nome: "Colecionador", icone: "♛", tipo: "periodo", tipoRotulo: "Coroa · Período",
      tooltip: "A vitrine inteira tem o seu nome.",
      regraAdmin: "1 dono: maior nº de conquistas diferentes no período (piso: 6, sem contar Precursores/Colecionador)." },

    // 5. TRANCADAS NO 1º A BATER (4 Mensais + 5 Período = 9)
    { id: "abriu_o_mes", exclusivaUnica: true, nome: "Abriu o Mês", icone: "★", tipo: "mensal", tipoRotulo: "1º · Mensal",
      tooltip: "O placar começou aqui.",
      regraAdmin: "Trancada: 1ª pessoa do mês a concluir um turno válido (≥ 3h)." },
    { id: "primeira_meta", exclusivaUnica: true, nome: "Primeira Meta", icone: "★", tipo: "mensal", tipoRotulo: "1º · Mensal",
      tooltip: "A primeira meta já tem dono.",
      regraAdmin: "Trancada: 1ª pessoa a cumprir a meta semanal na 1ª semana do mês." },
    { id: "sprint_15h", exclusivaUnica: true, nome: "Sprint de 15h", icone: "★", tipo: "mensal", tipoRotulo: "1º · Mensal",
      tooltip: "Arrancou na frente.",
      regraAdmin: "Trancada: 1ª pessoa a acumular 15h no mês." },
    { id: "pioneiro_fds", exclusivaUnica: true, nome: "Pioneiro do FDS", icone: "★", tipo: "mensal", tipoRotulo: "1º · Mensal",
      tooltip: "Abriu o expediente fora de hora.",
      regraAdmin: "Trancada: 1ª pessoa a registrar ponto em sábado ou domingo no mês." },
    { id: "estreou_periodo", exclusivaUnica: true, nome: "Estreou o Período", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Inaugurou o ciclo inteiro.",
      regraAdmin: "Trancada: 1ª pessoa do período a concluir um turno válido (≥ 3h)." },
    { id: "primeiro_25h", exclusivaUnica: true, nome: "Primeiro 25h", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Cruzou a primeira fronteira na frente.",
      regraAdmin: "Trancada: 1ª pessoa do período a atingir 25h." },
    { id: "primeiro_50h", exclusivaUnica: true, nome: "Primeiro 50h", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Chegou à metade antes de todo mundo.",
      regraAdmin: "Trancada: 1ª pessoa do período a atingir 50h." },
    { id: "primeiro_100h", exclusivaUnica: true, nome: "Primeiro 100h", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Inaugurou o clube das 100h.",
      regraAdmin: "Trancada: 1ª pessoa do período a atingir 100h." },
    { id: "primeiro_150h", exclusivaUnica: true, nome: "Primeiro 150h", icone: "★", tipo: "periodo", tipoRotulo: "1º · Período",
      tooltip: "Alcançou o topo antes de todos.",
      regraAdmin: "Trancada: 1ª pessoa do período a atingir 150h." }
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

function maiorSequenciaDiasUteis(setDatasValidas) {
    const uteis = Array.from(setDatasValidas).filter(ehDiaUtil).sort();
    if (uteis.length === 0) return 0;
    let max = 1, cur = 1;
    for (let i = 1; i < uteis.length; i++) {
        const diff = diferencaDias(uteis[i - 1], uteis[i]);
        // Próximo dia útil: 1 dia depois, ou 3 dias depois se for sexta -> segunda
        const [a, m, d] = uteis[i - 1].split("-").map(Number);
        const dowAnt = new Date(a, m - 1, d).getDay();
        if (diff === 1 || (dowAnt === 5 && diff === 3)) {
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

function avaliarSemanasMes(func, regsMes, mesIso, hojeIso) {
    const isBolsista = (func?.vinculo || func?.tipo || "").toLowerCase() === "bolsista";
    const metaMins = isBolsista ? META_BOLSISTA_SEMANA : META_VOLUNTARIO_SEMANA;
    const metaDias = isBolsista ? DIAS_BOLSISTA_SEMANA : DIAS_VOLUNTARIO_SEMANA;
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
    const mesIso = mesIsoRef || hojeIso.slice(0, 7);

    const periodoAtivoId = obterPeriodoPorData(
        estado.periodos,
        hojeIso,
        estado.configuracoes?.periodoAtivoId || ""
    );
    const dataRefMes = `${mesIso}-15`;
    const periodoDoMesId = obterPeriodoPorData(estado.periodos, dataRefMes, periodoAtivoId);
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
            fixaInalcancavel: Boolean(c.inalcancavel),
            tooltip: String(c.tooltip || "Conquista especial do HOLOC.").trim(),
            regraAdmin: String(c.regraAdmin || "Atribuída manualmente pela coordenação.").trim(),
            periodoId: c.periodoId || "",
            mesIso: c.mesIso || "",
            ganhadoresIds: Array.isArray(c.ganhadores)
                ? c.ganhadores
                : Object.keys(c.ganhadores || {}).filter((k) => Boolean(c.ganhadores[k]))
        }));

    const personalizadasVisiveis = personalizadasRaw.filter((c) => {
        if (c.fixaInalcancavel) return true;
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

        const semAval = avaliarSemanasMes(func, regsMes, mesIso, hojeIso);
        if (semAval.primeiraSemanaMetaCumprida && semAval.dataFechouPrimeiraMeta) {
            if (!dataPrimeiraMetaVencedor || semAval.dataFechouPrimeiraMeta < dataPrimeiraMetaVencedor.ts) {
                dataPrimeiraMetaVencedor = { id: func.id, ts: semAval.dataFechouPrimeiraMeta };
            }
        }

        if (mManha >= 180 && mTarde >= 180 && mNoite >= 180) adicionar(func.id, "morador_holoc");
        if (mNoite >= 180) adicionar(func.id, "corujao");
        if (diasMadrugada.size >= 3) adicionar(func.id, "madrugador");
        if (diasPontuais.size >= 3) adicionar(func.id, "relogio_suico");
        if (temNoSegundo) adicionar(func.id, "no_segundo");
        if (diasDobradinhaMes >= 1) adicionar(func.id, "dobradinha");
        if (temSextou) adicionar(func.id, "sextou");
        if (diasSegundasValidas.size >= 3) adicionar(func.id, "segunda_braba");
        if (regsMes.length >= 3 && !temAuto) adicionar(func.id, "zero_esquecimento");
        if (maiorSequenciaDiasUteis(diasValidosMes) >= 4) adicionar(func.id, "embalado");
        if (semAval.fechadasTotal >= 2 && semAval.fechadasComDiaValido === semAval.fechadasTotal) adicionar(func.id, "presenca_firme");
        if (semAval.maiorSeq >= 2) adicionar(func.id, "meta_em_dia");
        if (semAval.fechadasTotal >= 2 && semAval.fechadasMetaCumprida === semAval.fechadasTotal) adicionar(func.id, "semana_de_ouro");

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

        if (diasValidosPer.size >= 1) adicionar(func.id, "bateu_cartao");
        if (temLargada) adicionar(func.id, "largada");
        if (temFechou) adicionar(func.id, "fechou_ciclo");
        if ((primUltPeriodo.primeiros.get(func.id) || 0) >= 3) adicionar(func.id, "primeiro_do_dia");
        if ((primUltPeriodo.ultimos.get(func.id) || 0) >= 3) adicionar(func.id, "apaga_a_luz");
        if (temSemanaCheia) adicionar(func.id, "semana_cheia");
        if (pManha > 0 && pTarde > 0 && pNoite > 0) adicionar(func.id, "os_3_turnos");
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
        seqUteisPeriodoMap.set(func.id, maiorSequenciaDiasUteis(diasValidosPer));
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

    const pValidoPer = regsPeriodoGlobal.find((r) => calcularMinutosRegistro(r) >= MINUTOS_DIA_VALIDO);
    if (pValidoPer) adicionar(pValidoPer.funcionarioId, "estreou_periodo");

    const p25 = acharPrimeiroAMarcaHoras(regsPeriodoGlobal, ativosIdsSet, 25 * 60);
    if (p25) adicionar(p25, "primeiro_25h");

    const p50 = acharPrimeiroAMarcaHoras(regsPeriodoGlobal, ativosIdsSet, 50 * 60);
    if (p50) adicionar(p50, "primeiro_50h");

    const p100 = acharPrimeiroAMarcaHoras(regsPeriodoGlobal, ativosIdsSet, 100 * 60);
    if (p100) adicionar(p100, "primeiro_100h");

    const p150 = acharPrimeiroAMarcaHoras(regsPeriodoGlobal, ativosIdsSet, 150 * 60);
    if (p150) adicionar(p150, "primeiro_150h");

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

    // Monta ranking ordenado da mais rara (Inalcançável fixa no topo) para a mais comum
    const lista = catalogoCompleto.map((cat) => {
        const ganhadores = ganhadoresMap.get(cat.id) || [];
        const qtd = ganhadores.length;
        const percentual = totalAtivos > 0 ? Math.round((qtd / totalAtivos) * 1000) / 10 : 0;
        const tier = calcularTierRaridade(percentual, cat.fixaInalcancavel, Boolean(cat.exclusivaUnica));
        return {
            ...cat,
            quantidade: qtd,
            totalAtivos,
            percentual,
            tier,
            detalheExtra: detalheExtraMap.get(cat.id) || "",
            ganhadores
        };
    }).sort((a, b) => {
        if (a.fixaInalcancavel !== b.fixaInalcancavel) return a.fixaInalcancavel ? -1 : 1;
        if (Boolean(a.exclusivaUnica) !== Boolean(b.exclusivaUnica)) return a.exclusivaUnica ? -1 : 1;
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
                if (Boolean(a.exclusivaUnica) !== Boolean(b.exclusivaUnica)) return a.exclusivaUnica ? -1 : 1;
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
