// ==========================================
// UTILITÁRIOS GERAIS E FORMATAÇÃO - HOLOC UFMA
// ==========================================

const CHAVE_STORAGE_TERMINAL = "holoc_ufma_terminal_uid";

// ==========================================
// 1. SANITIZAÇÃO E NORMALIZAÇÃO DE TEXTO
// ==========================================
export function escaparHtml(valor) {
    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function normalizarTexto(texto) {
    return String(texto ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

// ==========================================
// 2. DATAS E HORÁRIOS LOCAIS (BRASIL)
// ==========================================
export function obterDataLocalIso(dataRef = new Date()) {
    const ano = dataRef.getFullYear();
    const mes = String(dataRef.getMonth() + 1).padStart(2, "0");
    const dia = String(dataRef.getDate()).padStart(2, "0");
    return `${ano}-${mes}-${dia}`;
}

export function obterHoraLocalAtual(dataRef = new Date()) {
    const horas = String(dataRef.getHours()).padStart(2, "0");
    const minutos = String(dataRef.getMinutes()).padStart(2, "0");
    const segundos = String(dataRef.getSeconds()).padStart(2, "0");
    return `${horas}:${minutos}:${segundos}`;
}

function converterIsoParaDataLocal(dataIso) {
    if (!dataIso || typeof dataIso !== "string") return null;
    const partes = dataIso.slice(0, 10).split("-");
    if (partes.length !== 3) return null;

    const ano = Number(partes[0]);
    const mes = Number(partes[1]);
    const dia = Number(partes[2]);
    if (!ano || !mes || !dia) return null;

    // Meio-dia evita deslocamentos de fuso horário ao formatar
    return new Date(ano, mes - 1, dia, 12, 0, 0);
}

export function formatarDataBr(dataIso) {
    if (!dataIso || typeof dataIso !== "string") return "--/--/----";
    const partes = dataIso.slice(0, 10).split("-");
    if (partes.length !== 3) return dataIso;
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export function formatarDiaSemanaBr(dataIso) {
    const dataLocal = converterIsoParaDataLocal(dataIso);
    if (!dataLocal || Number.isNaN(dataLocal.getTime())) return "";

    const diaTexto = new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(dataLocal);
    return diaTexto.charAt(0).toUpperCase() + diaTexto.slice(1);
}

export function formatarDataExtensoBr(entrada = new Date()) {
    const dataObj = entrada instanceof Date
        ? entrada
        : converterIsoParaDataLocal(entrada);

    if (!dataObj || Number.isNaN(dataObj.getTime())) return "";

    return new Intl.DateTimeFormat("pt-BR", {
        day: "numeric",
        month: "long",
        year: "numeric"
    }).format(dataObj);
}

export function formatarDataHoraBr(valorIsoOuTs) {
    if (!valorIsoOuTs) return "—";
    const dataObj = new Date(valorIsoOuTs);
    if (Number.isNaN(dataObj.getTime())) return String(valorIsoOuTs);

    const dataStr = obterDataLocalIso(dataObj);
    const horaStr = obterHoraLocalAtual(dataObj).slice(0, 5);
    return `${formatarDataBr(dataStr)} às ${horaStr}`;
}

// ==========================================
// 3. CÁLCULO DE CARGA HORÁRIA E DURAÇÃO
// ==========================================
export function calcularMinutosRegistro(registro) {
    if (!registro || !registro.horaEntrada || !registro.horaSaida) return 0;

    const [hEnt, mEnt] = String(registro.horaEntrada).split(":").map(Number);
    const [hSai, mSai] = String(registro.horaSaida).split(":").map(Number);

    if (!Number.isFinite(hEnt) || !Number.isFinite(mEnt) || !Number.isFinite(hSai) || !Number.isFinite(mSai)) {
        return 0;
    }

    const totalEntrada = hEnt * 60 + mEnt;
    const totalSaida = hSai * 60 + mSai;
    return Math.max(0, totalSaida - totalEntrada);
}

export function formatarMinutosEmHoras(totalMinutos) {
    const minsLimpos = Math.max(0, Math.round(Number(totalMinutos) || 0));
    const horas = Math.floor(minsLimpos / 60);
    const minutosRestantes = minsLimpos % 60;
    return `${horas}h ${String(minutosRestantes).padStart(2, "0")}min`;
}

// ==========================================
// 4. GEOLOCALIZAÇÃO, HASH SHA-256 E TERMINAL
// ==========================================
export function calcularDistanciaMetros(latOrigem, lngOrigem, latDestino, lngDestino) {
    const raioTerraMetros = 6371000;
    const paraRadiano = (graus) => (graus * Math.PI) / 180;

    const deltaLat = paraRadiano(latDestino - latOrigem);
    const deltaLng = paraRadiano(lngDestino - lngOrigem);

    const termoA =
        Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
        Math.cos(paraRadiano(latOrigem)) *
        Math.cos(paraRadiano(latDestino)) *
        Math.sin(deltaLng / 2) *
        Math.sin(deltaLng / 2);

    const anguloCentral = 2 * Math.atan2(Math.sqrt(termoA), Math.sqrt(1 - termoA));
    return raioTerraMetros * anguloCentral;
}

export async function gerarHashSha256(texto) {
    const encoder = new TextEncoder();
    const dados = encoder.encode(String(texto ?? ""));
    const bufferHash = await window.crypto.subtle.digest("SHA-256", dados);
    const bytes = Array.from(new Uint8Array(bufferHash));
    return bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function gerarIdentificadorTerminal() {
    try {
        let token = localStorage.getItem(CHAVE_STORAGE_TERMINAL);
        if (!token) {
            token = (window.crypto && typeof window.crypto.randomUUID === "function")
                ? `term_${window.crypto.randomUUID()}`
                : `term_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
            localStorage.setItem(CHAVE_STORAGE_TERMINAL, token);
        }
        return token;
    } catch {
        return "";
    }
}

// ==========================================
// 5. MULTI-EQUIPE (ATÉ 3) E SOMA SEM SOBREPOSIÇÃO
// ==========================================
export function obterEquipesIntegrante(func) {
    if (!func || typeof func !== "object") return ["Extensão"];
    let lista = [];
    if (Array.isArray(func.equipes)) {
        lista = func.equipes;
    } else if (func.equipes && typeof func.equipes === "object") {
        lista = Object.values(func.equipes);
    }
    const limpas = Array.from(
        new Set(
            lista
                .map((e) => String(e || "").trim())
                .filter(Boolean)
        )
    ).slice(0, 3);

    if (limpas.length > 0) return limpas;
    const cat = String(func.categoria || func.equipe || "Extensão").trim();
    return [cat || "Extensão"];
}

// Funde intervalos [entrada, saida] sobrepostos no mesmo dia para evitar contagem dupla/tripla
export function calcularMinutosSemSobreposicao(registros) {
    const porDia = new Map();

    (registros || []).forEach((r) => {
        if (!r || !r.data || !r.horaEntrada || !r.horaSaida) return;
        const [hE, mE] = String(r.horaEntrada).split(":").map(Number);
        const [hS, mS] = String(r.horaSaida).split(":").map(Number);
        if (!Number.isFinite(hE) || !Number.isFinite(mE) || !Number.isFinite(hS) || !Number.isFinite(mS)) return;

        const ini = hE * 60 + mE;
        const fim = hS * 60 + mS;
        if (fim <= ini) return;

        if (!porDia.has(r.data)) porDia.set(r.data, []);
        porDia.get(r.data).push([ini, fim]);
    });

    let total = 0;
    const minutosPorDia = new Map();

    porDia.forEach((intervalos, dataIso) => {
        intervalos.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const fundidos = [intervalos[0].slice()];
        for (let i = 1; i < intervalos.length; i++) {
            const [ini, fim] = intervalos[i];
            const ultimo = fundidos[fundidos.length - 1];
            if (ini <= ultimo[1]) {
                ultimo[1] = Math.max(ultimo[1], fim);
            } else {
                fundidos.push([ini, fim]);
            }
        }
        let minsDia = 0;
        fundidos.forEach(([ini, fim]) => {
            minsDia += fim - ini;
        });
        minutosPorDia.set(dataIso, minsDia);
        total += minsDia;
    });

    return { totalMinutos: total, minutosPorDia };
}

/**
 * Retorna o ID do período que contém a data informada (dataInicio <= dataIso <= dataFim).
 * Em caso de sobreposição, prioriza periodoAtivoFallback; se nenhum casar, cai no fallback.
 */
export function obterPeriodoPorData(periodosMap, dataIso, periodoAtivoFallback = "") {
    if (!periodosMap || !dataIso) return periodoAtivoFallback || "";
    const candidatos = Object.entries(periodosMap).filter(
        ([, p]) => p && p.dataInicio && p.dataFim && dataIso >= p.dataInicio && dataIso <= p.dataFim
    );
    if (candidatos.length === 0) return periodoAtivoFallback || "";
    const preferido = candidatos.find(([id]) => id === periodoAtivoFallback);
    if (preferido) return preferido[0];
    candidatos.sort((a, b) => (b[1].dataInicio || "").localeCompare(a[1].dataInicio || ""));
    return candidatos[0][0];
}

/**
 * Retorna o vínculo vigente ("bolsista" ou "voluntario") de um integrante em uma data específica,
 * respeitando o historicoVinculo ordenado por dataInicio (sem alterar semanas passadas).
 */
const VINCULOS_VALIDOS = new Set(["bolsista", "voluntario", "estagio"]);

export function normalizarVinculo(v) {
    const raw = normalizarTexto(String(v || "voluntario"));
    if (raw === "bolsista") return "bolsista";
    if (raw === "estagio") return "estagio";
    return "voluntario";
}

export function obterVinculoPorData(func, dataIso = "") {
    const baseVinc = normalizarVinculo(func?.vinculo || func?.tipo || "voluntario");
    const hist = Array.isArray(func?.historicoVinculo) ? func.historicoVinculo : [];
    if (!dataIso || hist.length === 0) return baseVinc;

    const ordenado = hist
        .filter((h) => h && h.dataInicio && VINCULOS_VALIDOS.has(normalizarVinculo(h.vinculo)))
        .map((h) => ({ ...h, vinculo: normalizarVinculo(h.vinculo), vinculoAnterior: h.vinculoAnterior ? normalizarVinculo(h.vinculoAnterior) : "" }))
        .sort((a, b) => a.dataInicio.localeCompare(b.dataInicio));

    if (ordenado.length === 0) return baseVinc;

    let vigente = null;
    for (const h of ordenado) {
        if (h.dataInicio <= dataIso) vigente = h.vinculo;
    }
    if (vigente) return vigente;
    const primeiro = ordenado[0];
    if (primeiro.vinculoAnterior && VINCULOS_VALIDOS.has(primeiro.vinculoAnterior)) {
        return primeiro.vinculoAnterior;
    }
    return baseVinc;
}

/**
 * Retorna as metas de carga horária configuradas em configuracoes/metas,
 * com padrões seguros para Bolsista (12h/4d/3h), Voluntário (6h/2d/3h) e Estágio (20h/5d/4h).
 */
export function obterMetasConfig(estado) {
    const cfg = estado?.configuracoes?.metas || {};
    const numPos = (v, fb) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? n : fb;
    };
    const diasArr = (v, fb) => {
        if (!Array.isArray(v)) return [...fb];
        const clean = [...new Set(v.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))];
        return clean.length > 0 ? clean : [...fb];
    };
    return {
        bolsista: {
            rotulo: "Bolsista",
            horasSemana: numPos(cfg.bolsista?.horasSemana, 12),
            diasSemana: numPos(cfg.bolsista?.diasSemana, 4),
            horasDiaMin: numPos(cfg.bolsista?.horasDiaMin, 3),
            diasRegulares: diasArr(cfg.bolsista?.diasRegulares, [1, 2, 3, 4])
        },
        voluntario: {
            rotulo: "Voluntário",
            horasSemana: numPos(cfg.voluntario?.horasSemana, 6),
            diasSemana: numPos(cfg.voluntario?.diasSemana, 2),
            horasDiaMin: numPos(cfg.voluntario?.horasDiaMin, 3),
            diasRegulares: diasArr(cfg.voluntario?.diasRegulares, [1, 2, 3, 4])
        },
        estagio: {
            rotulo: "Estágio",
            horasSemana: numPos(cfg.estagio?.horasSemana, 20),
            diasSemana: numPos(cfg.estagio?.diasSemana, 5),
            horasDiaMin: numPos(cfg.estagio?.horasDiaMin, 4),
            diasRegulares: diasArr(cfg.estagio?.diasRegulares, [1, 2, 3, 4, 5])
        }
    };
}
