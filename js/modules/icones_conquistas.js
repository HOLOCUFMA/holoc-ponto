// ==========================================
// ÍCONES SVG ANIMADOS DAS 50 CONQUISTAS - HOLOC UFMA
// ==========================================
// Todos os SVGs usam currentColor para herdar automaticamente a cor dinâmica
// da raridade de cada selo (.selo-tier-*). Animações leves em CSS (.g, .a-*).
import { escaparHtml } from "../utils/helpers.js";

const C = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const ST = "M12 12V3a9 9 0 0 1";
const STAR = "f:M19 1.5l1.1 2.4 2.4 1.1-2.4 1.1L19 8.5l-1.1-2.4-2.4-1.1 2.4-1.1z";

// Formato: nome => [traço, preenchimento, parteAnimada, animacao, transformOrigin]
const ICONES_MAP = {
    "Precursores": ["M7 21V3", "M7 4h12l-3 4 3 4H7z", "", "fl"],
    "Morador do HOLOC": ["", "M12 3L2.5 11.5H5V20h5.5v-5.5h3V20H19v-8.5h2.5z", "", "pu"],
    "Corujão": ["", "M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z", "f:M18 3l.9 2.1L21 6l-2.1.9L18 9l-.9-2.1L15 6l2.1-.9z", "bl"],
    "Madrugador": ["M3 20h18M12 4.5v3M5.4 8.6l1.9 1.9M18.6 8.6l-1.9 1.9", "M7 19a5 5 0 0 1 10 0z", "", "pu"],
    "Relógio Suíço": [C(12, 12, 9), "", "s:M12 7v5l3.5 2", "hd"],
    "No Segundo": [C(12, 13.5, 7.5) + "M10 2.5h4M12 2.5V6", "", "s:M12 13.5V9.5", "hd", "12px 13.5px"],
    "Dobradinha": ["", "M3 4h13v7H3zM8 13h13v7H8z", "", "fl"],
    "Sextou?": ["M12 14v6M8 20h8", "M3 4h18l-9 10z", "", "sw"],
    "Segunda Braba": ["", "M13.5 2L4 14h6.5l-1 8L20 10h-6.5z", "", "pu"],
    "Zero Esquecimento": ["", "M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6zM7.5 12l1.6-1.6 2 2 4-4 1.6 1.6-5.6 5.6z", "", "pu"],
    "Embalado": ["", "M12 2c.8 3.6 6 5.4 6 11.5a6 6 0 0 1-12 0c0-2.8 1.6-4.2 2.8-6 .5 1.8 1.2 2.8 2.2 3.2C11 8.5 10.6 5 12 2z", "", "fl"],
    "Presença Firme": ["", "M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 4.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z", "", "fl"],
    "Meta em Dia": [C(12, 12, 9), C(12, 12, 4), "", "pu"],
    "Semana de Ouro": ["", "M7 2h4l1 5-3 1.5zM17 2h-4l-1 5 3 1.5z" + C(12, 15, 6.5) + C(12, 15, 3), "", "sw"],
    "Primeiro Passo": ["M5 12h12M13 7l5 5-5 5", "", "", "sl"],
    "Manhã no HOLOC": ["M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4", C(12, 12, 4), "", "sp"],
    "Tarde no HOLOC": ["M3 15h18M5.5 18.5h13M12 5v2.5M5.8 8.8L7.4 10.4M18.2 8.8l-1.6 1.6", "M7.5 14a4.5 4.5 0 0 1 9 0z", "", "fl"],
    "Duas na Semana": ["M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M8 3v4M16 3v4", C(9, 15, 1.5) + C(15, 15, 1.5), "", "pu"],
    "Conta Fechada": ["M12 3v18M6 21h12M4 8h16M6 8l-2 6h4zM18 8l-2 6h4z", "", "", "sw"],
    "Hora Extra": [C(11, 12, 7) + "M11 8v4l2.5 1.5", "", "s:M18 4v5M15.5 6.5h5", "pu"],
    "Além do Expediente": ["M6 3h12M6 21h12M7 3v3l5 6-5 6v3M17 3v3l-5 6 5 6v3", "", "s:M12 14v4", "fl"],
    "Bateu Cartão": ["", "M3 5h18v14H3z" + C(8.5, 11, 2.2) + "M13 9h5v2h-5zM13 13h5v2h-5zM5.5 15h6v1.5h-6z", "", "fl"],
    "Largada": ["", C(12, 12, 10) + "M10 8l6 4-6 4z", "", "pu"],
    "Fechou o Ciclo": ["M20 12a8 8 0 1 1-2.6-5.9", "M20.5 3v6.5H14z", "", "sp"],
    "Primeiro do Dia": ["M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M5 19l2-2", C(12, 12, 4.5), "", "sp"],
    "Apaga a Luz": ["", "M12 2a6.5 6.5 0 0 0-3.5 12c.5.5 1 1.2 1 2h5c0-.8.5-1.5 1-2A6.5 6.5 0 0 0 12 2zM9.5 18h5v1.5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2z", "", "bl"],
    "Semana Cheia": ["", "M7 2h2v3H7zM15 2h2v3h-2zM3 6h18v15H3zM6 11h3v3H6zM10.5 11h3v3h-3zM15 11h3v3h-3zM6 15.5h3v3H6zM10.5 15.5h3v3h-3z", "", "fl"],
    "Os 3 Turnos": ["M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5", "", "", "fl"],
    "Dupla Jornada": [C(9, 12, 6) + C(15, 12, 6), "", "", "pu"],
    "Três em Um": [C(12, 8, 5) + C(8, 15, 5) + C(16, 15, 5), "", "", "pu"],
    "Plantão FDS": ["M17 10h1.5a2.5 2.5 0 0 1 0 5H17M3 21.5h15", "M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z", "s:M8.5 2v3M12.5 2v3", "fl"],
    "Maratonista": ["M5 5l7 7-7 7M12 5l7 7-7 7", "", "", "sl"],
    "10 Dias Válidos": [C(12, 12, 9) + "M7.5 12.5l3 3 6-6.5", "", "", "pu"],
    "25 Dias Válidos": ["M2.5 13l4.5 4.5L15 8.5M10 16.5l1.5 1.5L21.5 7.5", "", "", "pu"],
    "25 Horas": [C(12, 12, 9), ST + " 9 9z", "", ""],
    "50 Horas": [C(12, 12, 9), ST + " 0 18z", "", ""],
    "100 Horas": [C(12, 12, 9), "M12 12V3a9 9 0 1 1-9 9z", "", ""],
    "150 Horas": [C(12, 12, 10.2), C(12, 12, 6.8), "", "pu"],
    "Dono da Noite": ["", "M4.5 3.5l3.5 2.5h8l3.5-2.5V13a7.5 7.5 0 0 1-15 0z" + C(9, 10, 2.3) + C(15, 10, 2.3) + "M12 12.5l1.4 2h-2.8z", "", "fl"],
    "Abertura de Ouro": ["M4 21h16M18 21V4h-5", "M6 3l8 2.5v14.5L6 22zM11 11.5h1.5v2H11z", "", "fl"],
    "Guardião da Chave": [C(8, 12, 4.5) + "M12.5 12H21M18 12v4M21 12v3.5", "", "", "sw"],
    "Mais Pontual": [C(12, 13, 7.5) + "M3 6l3-3M21 6l-3-3", "", "s:M12 9v4l2.5 1.5", "hd", "12px 13px"],
    "Dono da Dobradinha": ["M4 4h11v11H4z", "M9 9h11v11H9z", "", "fl"],
    "No Topo": ["M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3", "M7 3h10v6a5 5 0 0 1-10 0zM11 14h2v4h-2zM7 21v-2.5h10V21z", "", "fl"],
    "Recorde de Dias": ["", "M3 14h4v7H3zM10 9h4v12h-4zM17 3h4v18h-4z", "", "fl"],
    "Maior Sequência": ["M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1", "", "", "pu"],
    "Maior Turno": ["", "M6 2h12v2.5c0 3-3 4.5-4 7.5 1 3 4 4.5 4 7.5V22H6v-2.5c0-3 3-4.5 4-7.5-1-3-4-4.5-4-7.5z", "", "fl"],
    "Colecionador": ["", "M6 3h12l4 6-10 12L2 9zM12 17.5L7.8 10h8.4z", "", "pu"],
    "Abriu o Mês": ["M8 11V7a4 4 0 0 1 7.6-1.8", "M5 11h14v10H5zM11 14h2v4h-2z", "", "sw"],
    "Primeira Meta": ["", C(12, 9, 6.5) + C(12, 9, 2.8) + "M8.5 15.5L6 22l6-3 6 3-2.5-6.5z", "", "sw"],
    "Sprint de 15h": ["", "M12 2c4 2 6 6 5.5 11L15 16H9l-2.5-3C6 8 8 4 12 2zM9 17.5h6L14 22h-4z" + C(12, 9, 2), "", "fl"],
    "Pioneiro do FDS": ["", "M12 3l10 17H2zM12 11l3.5 9h-7z", "", "fl"],
    "Estreou o Período": ["", "M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z", "", "pu"],
    "Primeiro 25h": [C(10, 14, 8.2), "M10 14V6a8 8 0 0 1 8 8z", STAR, "bl"],
    "Primeiro 50h": [C(10, 14, 8.2), "M10 14V6a8 8 0 0 1 0 16z", STAR, "bl"],
    "Primeiro 100h": [C(10, 14, 8.2), "M10 14V6a8 8 0 1 1-8 8z", STAR, "bl"],
    "Primeiro 150h": [C(10, 14, 8.7), C(10, 14, 5), STAR, "bl"],
    "Veterano do HOLOC": ["", "M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6l8-3zm0 4.5l1.3 2.8 3 .4-2.2 2.1.5 3L12 13.8l-2.6 1.5.5-3-2.2-2.1 3-.4L12 7z", "", "pu"],
    "Lenda do HOLOC": ["M5 19h14M6 16l-2-8 5 4 3-6 3 6 5-4-2 8z", "", "f:M12 2.2l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z", "bl"],
    "Rato de Laboratório": ["M18.5 14c2 0 3 .8 3 2.2 0 1.4-1.2 2.3-2.8 2.3", "M7.5 8.5a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2zm7.2 0a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2zM5 13c0-3 3.2-5 7-5 3.6 0 6.8 2 6.8 5s-2.4 5-6.8 5C7.6 18 5 16 5 13zm3.6-1a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm-2.1 3.4l-2 .6m2-1.4l-2.2-.3", "", "sw"]
};

const st = (d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
const fl = (d) => `<path d="${d}"/>`;

/**
 * Retorna o SVG animado da conquista (usando currentColor para herdar a cor da raridade),
 * ou faz fallback seguro para o ícone de texto/emoji em conquistas manuais personalizadas.
 */
export function obterIconeSvgConquista(conquista) {
    const nome = typeof conquista === "string" ? conquista : (conquista?.nome || "");
    const def = ICONES_MAP[nome];
    if (!def) {
        const iconeFallback = typeof conquista === "object" ? (conquista?.icone || "★") : "★";
        return escaparHtml(iconeFallback);
    }

    const [S, F, A, a, o] = def;
    const envolver = (h) => a
        ? `<g class="g a-${a}"${o ? ` style="transform-origin:${o}"` : ""}>${h}</g>`
        : h;

    let corpo = (S ? st(S) : "") + (F ? fl(F) : "");
    if (A) {
        const parteAnim = A[0] === "s" ? st(A.slice(2)) : fl(A.slice(2));
        corpo += envolver(parteAnim);
    } else {
        corpo = envolver(corpo);
    }

    return `<svg class="selo-svg" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true">${corpo}</svg>`;
}
