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