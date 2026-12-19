// ==========================================
// ÍCONES SVG ANIMADOS DAS 60 CONQUISTAS - HOLOC UFMA (v23)
// ==========================================
// Paleta baseada em tokens CSS (--c1, --c2, --glow) definidos por raridade.
// Precursores e Rato de Laboratório (Inalcançável) têm moldura circular com raios.
import { escaparHtml } from "../utils/helpers.js";

const HEX_FRAME = "<polygon class=\"p\" points=\"12,1.5 21,6.75 21,17.25 12,22.5 3,17.25 3,6.75\"/><polygon class=\"k\" points=\"12,4.6 18.3,8.3 18.3,15.7 12,19.4 5.7,15.7 5.7,8.3\"/>";

const ICONES_POR_ID = {
    "precursores": "<g class=\"rays\" stroke=\"var(--c1)\" stroke-width=\"1.1\" stroke-linecap=\"round\"><path d=\"M12 .8v2.6M12 20.6v2.6M.8 12h2.6M20.6 12h2.6M4 4l1.8 1.8M18.2 18.2 20 20M4 20l1.8-1.8M18.2 5.8 20 4\"/></g><circle cx=\"12\" cy=\"12\" r=\"8.6\" fill=\"#0b1220\" stroke=\"var(--c1)\" stroke-width=\"1.5\"/><path d=\"M12 4.2l1.7 6.1 6.1 1.7-6.1 1.7L12 19.8l-1.7-6.1L4.2 12l6.1-1.7z\" fill=\"var(--c2)\"/><circle cx=\"12\" cy=\"12\" r=\"1.7\" fill=\"var(--c1)\"/><path class=\"spark\" d=\"M20 2l.9 2.1L23 5l-2.1.9L20 8l-.9-2.1L17 5l2.1-.9z\" fill=\"#fff\"/>",
    "morador_holoc": "__HEX__<path class=\"q\" d=\"M12 5.800l6 5h-1.600V17H7.600v-6.200H6z\"/><rect class=\"k\" x=\"11\" y=\"13\" width=\"2\" height=\"4\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "corujao": "__HEX__<path class=\"q\" d=\"M7 8.500l2.5 1.200h5L17 8.500v6a5 5 0 0 1-10 0z\"/><circle class=\"k\" cx=\"9.8\" cy=\"12.3\" r=\"1.8\"/><circle class=\"k\" cx=\"14.2\" cy=\"12.3\" r=\"1.8\"/><circle class=\"p\" cx=\"9.8\" cy=\"12.3\" r=\".7\"/><circle class=\"p\" cx=\"14.2\" cy=\"12.3\" r=\".7\"/><path class=\"p\" d=\"M12 13.500l-.9 1.500h1.800z\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "madrugador": "__HEX__<path class=\"q\" d=\"M7.5 15.500a4.5 4.5 0 0 1 9 0z\"/><path class=\"s1\" d=\"M6 17.500h12M12 6.500v1.800M7.3 9.300l1.2 1.200M16.7 9.300l-1.2 1.2\"/>",
    "relogio_suico": "__HEX__<circle class=\"s2\" cx=\"12\" cy=\"12\" r=\"5\"/><path class=\"s1\" d=\"M12 7.8v.9M12 15.3v.9M7.8 12h.9M15.3 12h.9M12 12V9.8M12 12l2 1.2\"/>",
    "no_segundo": "__HEX__<circle class=\"s2\" cx=\"12\" cy=\"12\" r=\"3.6\"/><path class=\"s1\" d=\"M12 6v2.8M12 15.2V18M6 12h2.8M15.2 12H18\"/><circle class=\"q\" cx=\"12\" cy=\"12\" r=\"1\"/>",
    "dobradinha": "__HEX__<path class=\"s2\" d=\"M7.5 8.500L11 12l-3.5 3.5\"/><path class=\"s1\" d=\"M12.5 8.500L16 12l-3.5 3.5\"/>",
    "sextou": "__HEX__<path class=\"q\" d=\"M7.5 7h9L12 12.500z\"/><path class=\"s1\" d=\"M12 12.500v5M9.5 17.500h5\"/>",
    "segunda_braba": "__HEX__<path class=\"s1\" d=\"M8.5 12h7\"/><rect class=\"q\" x=\"6.8\" y=\"9.5\" width=\"2.2\" height=\"5\" rx=\".6\"/><rect class=\"q\" x=\"15\" y=\"9.5\" width=\"2.2\" height=\"5\" rx=\".6\"/>",
    "zero_esquecimento": "__HEX__<circle class=\"q\" cx=\"12\" cy=\"12\" r=\"4.8\"/><path d=\"M9.8 12.200l1.7 1.7 2.9-3.3\" fill=\"none\" stroke=\"#0b1220\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    "embalado": "__HEX__<path class=\"s2\" d=\"M6.8 15.500a5.5 5.5 0 1 1 10.4 0\"/><path class=\"s1\" d=\"M12 15l2.6-3.8\"/><circle class=\"p\" cx=\"12\" cy=\"15\" r=\"1.2\"/>",
    "presenca_firme": "__HEX__<path class=\"q\" d=\"M12 5.800a4.2 4.2 0 0 1 4.2 4.200c0 3-4.2 7.7-4.2 7.700S7.8 13 7.8 10A4.2 4.2 0 0 1 12 5.800z\"/><circle class=\"k\" cx=\"12\" cy=\"10\" r=\"1.6\"/>",
    "meta_em_dia": "__HEX__<rect class=\"s2\" x=\"8\" y=\"7.5\" width=\"8\" height=\"10\" rx=\"1.2\"/><rect class=\"p\" x=\"10.2\" y=\"6\" width=\"3.6\" height=\"2.4\" rx=\".8\"/><path class=\"s1\" d=\"M10 12.800l1.5 1.5 2.5-3\"/>",
    "semana_de_ouro": "__HEX__<path class=\"q\" d=\"M8.5 6.500h7V10a3.5 3.5 0 0 1-7 0z\"/><path class=\"s1\" d=\"M8.5 7.500H6.800c0 2 .8 3 2 3.200M15.5 7.500h1.700c0 2-.8 3-2 3.2\"/><rect class=\"q\" x=\"11.2\" y=\"13.5\" width=\"1.6\" height=\"2.3\"/><rect class=\"p\" x=\"9\" y=\"16\" width=\"6\" height=\"1.6\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "primeiro_passo": "__HEX__<ellipse class=\"q\" cx=\"12\" cy=\"14\" rx=\"2.6\" ry=\"3.4\"/><circle class=\"q\" cx=\"9.6\" cy=\"9.2\" r=\".9\"/><circle class=\"q\" cx=\"11.6\" cy=\"8.2\" r=\".9\"/><circle class=\"q\" cx=\"13.7\" cy=\"8.6\" r=\".9\"/>",
    "manha_holoc": "__HEX__<circle class=\"q\" cx=\"12\" cy=\"12\" r=\"2.8\"/><path class=\"s1\" d=\"M12 6.300v1.500M12 16.200v1.500M6.3 12h1.500M16.2 12h1.500M8 8l1 1M15 15l1 1M8 16l1-1M15 9l1-1\"/>",
    "tarde_holoc": "__HEX__<circle class=\"p\" cx=\"15\" cy=\"9\" r=\"2\"/><path class=\"q\" d=\"M8.5 16.500a2.8 2.8 0 0 1-.3-5.6 3.8 3.8 0 0 1 7.2 1 2.3 2.3 0 0 1 .1 4.600z\"/>",
    "duas_na_semana": "__HEX__<rect class=\"q\" x=\"6.8\" y=\"8.5\" width=\"1.8\" height=\"7\" rx=\".7\"/><rect class=\"q\" x=\"9.2\" y=\"8.5\" width=\"1.8\" height=\"7\" rx=\".7\"/><g class=\"p\" opacity=\".35\"><rect x=\"11.6\" y=\"8.5\" width=\"1.8\" height=\"7\" rx=\".7\"/><rect x=\"14\" y=\"8.5\" width=\"1.8\" height=\"7\" rx=\".7\"/><rect x=\"16.4\" y=\"8.5\" width=\"1.2\" height=\"7\" rx=\".6\"/></g>",
    "conta_fechada": "__HEX__<path class=\"s1\" d=\"M7.5 8.500h9M12 6.500v11M9.5 17.500h5\"/><path class=\"s2\" d=\"M8.5 8.500l-1.7 3.800h3.400zM15.5 8.500l-1.7 3.800h3.400z\"/>",
    "hora_extra": "__HEX__<circle class=\"s2\" cx=\"11\" cy=\"13\" r=\"4\"/><path class=\"s1\" d=\"M11 11v2l1.3.9\"/><path class=\"q\" d=\"M16 5.800h1.200v1.700h1.700v1.200h-1.700v1.700H16V8.700h-1.700V7.500H16z\"/>",
    "alem_do_expediente": "__HEX__<circle class=\"s2\" cx=\"10.2\" cy=\"12\" r=\"4\"/><path class=\"s1\" d=\"M10.2 9.800V12l1.5 1\"/><path class=\"s2\" d=\"M15 12h3.200M16.8 10.400l1.6 1.6-1.6 1.6\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "bateu_cartao": "__HEX__<rect class=\"s2\" x=\"7\" y=\"8\" width=\"10\" height=\"8\" rx=\"1.2\"/><rect class=\"q\" x=\"7\" y=\"10\" width=\"10\" height=\"1.8\"/><rect class=\"p\" x=\"8.6\" y=\"13.2\" width=\"2.2\" height=\"1.6\" rx=\".4\"/>",
    "largada": "__HEX__<path class=\"q\" d=\"M12 6.500a4 4 0 0 1 4 4v3l1 1.500H7l1-1.500v-3a4 4 0 0 1 4-4z\"/><path class=\"p\" d=\"M10.5 16.500a1.5 1.5 0 0 0 3 0z\"/>",
    "fechou_ciclo": "__HEX__<rect class=\"q\" x=\"8\" y=\"11\" width=\"8\" height=\"6\" rx=\"1.2\"/><path class=\"s1\" d=\"M9.8 11V9.500a2.2 2.2 0 0 1 4.4 0V11\"/><circle class=\"k\" cx=\"12\" cy=\"14\" r=\".9\"/>",
    "primeiro_do_dia": "__HEX__<path class=\"q\" d=\"M7.5 10h7v4a3 3 0 0 1-3 3h-1a3 3 0 0 1-3-3z\"/><path class=\"s2\" d=\"M14.5 11h1a1.6 1.6 0 0 1 0 3.200h-1\"/><path class=\"s1\" d=\"M10 6.500c-.6.8.6 1.4 0 2.300M12.5 6.500c-.6.8.6 1.4 0 2.3\"/>",
    "apaga_a_luz": "__HEX__<path class=\"s2\" d=\"M9 8.500a5 5 0 1 0 6 0\"/><path class=\"s1\" d=\"M12 6.500v5\"/>",
    "semana_cheia": "__HEX__<circle class=\"q\" cx=\"12\" cy=\"7.8\" r=\"1.5\"/><circle class=\"q\" cx=\"16\" cy=\"10.7\" r=\"1.5\"/><circle class=\"q\" cx=\"14.5\" cy=\"15.4\" r=\"1.5\"/><circle class=\"q\" cx=\"9.5\" cy=\"15.4\" r=\"1.5\"/><circle class=\"q\" cx=\"8\" cy=\"10.7\" r=\"1.5\"/><circle class=\"s1\" cx=\"12\" cy=\"12.4\" r=\"1.2\"/>",
    "os_3_turnos": "__HEX__<circle class=\"q\" cx=\"8.2\" cy=\"12\" r=\"2\"/><circle class=\"s2\" cx=\"12\" cy=\"12\" r=\"2\"/><path class=\"q\" d=\"M12 10a2 2 0 0 0 0 4z\"/><circle class=\"s1\" cx=\"15.8\" cy=\"12\" r=\"2\"/>",
    "dupla_jornada": "__HEX__<path class=\"s2\" d=\"M7 12h3.5l3.5-3.500h2M10.5 12l3.5 3.500h2\"/><circle class=\"q\" cx=\"16.8\" cy=\"8.5\" r=\"1.4\"/><circle class=\"q\" cx=\"16.8\" cy=\"15.5\" r=\"1.4\"/>",
    "tres_em_um": "__HEX__<g opacity=\".8\"><circle class=\"q\" cx=\"12\" cy=\"9.2\" r=\"2.8\"/><circle class=\"p\" cx=\"9.4\" cy=\"13.7\" r=\"2.8\"/><circle class=\"q\" cx=\"14.6\" cy=\"13.7\" r=\"2.8\"/></g><circle class=\"k\" cx=\"12\" cy=\"12.3\" r=\"1\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "plantao_fds": "__HEX__<path class=\"q\" d=\"M8.5 15v-3a3.5 3.5 0 0 1 7 0v3z\"/><rect class=\"p\" x=\"7.5\" y=\"15\" width=\"9\" height=\"2\" rx=\".8\"/><path class=\"s1\" d=\"M12 6.500v1.200M7.2 8.200l.9.9M16.8 8.200l-.9.9\"/>",
    "maratonista": "__HEX__<path class=\"s1\" d=\"M8 18V6\"/><path class=\"q\" d=\"M9.5 6.500h2.500v2.500H9.500zM14.5 6.500H17v2.500h-2.500zM12 9h2.500v2.500H12zM9.5 11.500H12V14H9.500z\"/><path class=\"p\" d=\"M12 6.500h2.500V9H12zM9.5 9H12v2.500H9.500zM14.5 9H17v2.500h-2.500zM12 11.500h2.500V14H12z\" opacity=\".5\"/>",
    "dias_10": "__HEX__<circle class=\"s2\" style=\"stroke-linecap:butt\" cx=\"12\" cy=\"12\" r=\"5\" pathLength=\"10\" stroke-dasharray=\".75 .25\"/><circle class=\"q\" cx=\"12\" cy=\"12\" r=\"1.7\"/>",
    "dias_25": "__HEX__<circle class=\"q\" cx=\"12\" cy=\"10.5\" r=\"3.6\"/><rect class=\"p\" x=\"11.2\" y=\"13.5\" width=\"1.6\" height=\"3.8\"/><path class=\"s1\" d=\"M8.5 17.500h7\"/>",
    "marco_25h": "__HEX__<path class=\"q\" d=\"M7.2 14.500h2v3h-2z\"/><path class=\"p\" opacity=\".35\" d=\"M10 12h2v5.500h-2zM12.8 9.500h2v8h-2zM15.6 7h2v10.500h-2z\"/>",
    "marco_50h": "__HEX__<path class=\"q\" d=\"M7.2 14.500h2v3h-2zM10 12h2v5.500h-2z\"/><path class=\"p\" opacity=\".35\" d=\"M12.8 9.500h2v8h-2zM15.6 7h2v10.500h-2z\"/>",
    "marco_100h": "__HEX__<path class=\"q\" d=\"M7.2 14.500h2v3h-2zM10 12h2v5.500h-2zM12.8 9.500h2v8h-2z\"/><path class=\"p\" opacity=\".35\" d=\"M15.6 7h2v10.500h-2z\"/>",
    "marco_150h": "__HEX__<path class=\"q\" d=\"M7.2 14.500h2v3h-2zM10 12h2v5.500h-2zM12.8 9.500h2v8h-2zM15.6 7h2v10.500h-2z\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "dono_da_noite": "__HEX__<path class=\"q\" d=\"M15.5 14.800A5 5 0 1 1 10.3 7a4.1 4.1 0 0 0 5.2 7.800z\"/><circle class=\"p\" cx=\"15.5\" cy=\"9\" r=\"1.1\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "abertura_de_ouro": "__HEX__<path class=\"q\" d=\"M8 6.500l6-1.200v13.400l-6-1.200z\"/><path class=\"s1\" d=\"M14 7h2.500v10H14\"/><circle class=\"k\" cx=\"12.2\" cy=\"12\" r=\".8\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "guardiao_chave": "__HEX__<circle class=\"s2\" cx=\"9.5\" cy=\"10\" r=\"2.6\"/><path class=\"s2\" d=\"M11.4 12l5.1 5.100M14.4 15l1.6-1.600M16.1 16.700l1.2-1.2\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "mais_pontual": "__HEX__<circle class=\"s2\" cx=\"12\" cy=\"13\" r=\"4.6\"/><rect class=\"p\" x=\"11\" y=\"5.6\" width=\"2\" height=\"1.6\"/><path class=\"s1\" d=\"M12 13v-2.8\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "dono_dobradinha": "__HEX__<circle class=\"q\" cx=\"10\" cy=\"12\" r=\"3.6\" opacity=\".35\"/><circle class=\"s2\" cx=\"10\" cy=\"12\" r=\"3.6\"/><circle class=\"s1\" cx=\"14\" cy=\"12\" r=\"3.6\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "no_topo": "__HEX__<path class=\"q\" d=\"M5.8 17.500l5-8.5 2.5 4 1.5-2 3.9 6.500z\"/><path class=\"s1\" d=\"M10.8 9V5.8\"/><path class=\"p\" d=\"M10.8 5.800h3l-1 1 1 1h-3z\"/><path class=\"spark q\" d=\"M20 2l1 2.200L23 5l-2 .8L20 8l-1-2.200L17 5l2-.8z\"/>",
    "recorde_dias": "__HEX__<rect class=\"s2\" x=\"7\" y=\"8\" width=\"10\" height=\"9\" rx=\"1.5\"/><path class=\"s1\" d=\"M9.5 6.500v2M14.5 6.500v2\"/><path class=\"q\" d=\"M12 10.200l.9 1.8 2 .3-1.45 1.4.35 2L12 14.700l-1.8.9.35-2L9.1 12.300l2-.3z\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "maior_sequencia": "__HEX__<path class=\"q\" d=\"M12 5.500c.5 2.5 3.5 3.8 3.5 7a3.5 3.5 0 0 1-7 0c0-1.2.6-2 1.2-2.7.2 1 .7 1.5 1.3 1.7-.2-2.3-.3-4 1-6z\"/><path class=\"p\" d=\"M12 16.500a1.5 1.5 0 0 1-1.5-1.500c0-.9.8-1.4 1.5-2.3.7.9 1.5 1.4 1.5 2.300a1.5 1.5 0 0 1-1.5 1.500z\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "maior_turno": "__HEX__<path class=\"s1\" d=\"M8.5 6.500h7M8.5 17.500h7\"/><path class=\"q\" d=\"M9 7c0 3 3 3.5 3 5s-3 2-3 5h6c0-3-3-3.5-3-5s3-2 3-5z\"/><path class=\"p\" d=\"M10.2 16.500h3.600L12 14.300z\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "colecionador": "__HEX__<rect class=\"q\" x=\"7\" y=\"7\" width=\"4.5\" height=\"4.5\" rx=\"1\"/><rect class=\"p\" x=\"12.5\" y=\"7\" width=\"4.5\" height=\"4.5\" rx=\"1\"/><rect class=\"p\" x=\"7\" y=\"12.5\" width=\"4.5\" height=\"4.5\" rx=\"1\"/><rect class=\"q\" x=\"12.5\" y=\"12.5\" width=\"4.5\" height=\"4.5\" rx=\"1\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "abriu_o_mes": "__HEX__<rect class=\"s2\" x=\"7\" y=\"8\" width=\"10\" height=\"8.5\" rx=\"1.5\"/><path class=\"s1\" d=\"M7 11h10M9.5 6.5v2M14.5 6.5v2\"/><rect class=\"p\" x=\"8.8\" y=\"12.6\" width=\"2.4\" height=\"2\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "primeira_meta": "__HEX__<circle class=\"s2\" cx=\"12\" cy=\"12\" r=\"4.8\"/><circle class=\"q\" cx=\"12\" cy=\"12\" r=\"1.9\"/><path class=\"s1\" d=\"M12 12l4.2-4.2\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "sprint_15h": "__HEX__<path class=\"q\" d=\"M13.2 5.8L8.5 12.5h3l-.9 5.7 4.9-7h-3.2z\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "pioneiro_fds": "__HEX__<rect class=\"q\" x=\"7\" y=\"9.5\" width=\"10\" height=\"7.5\" rx=\"1.2\"/><path class=\"s1\" d=\"M10 9.5V7.8h4v1.7\"/><rect class=\"k\" x=\"11\" y=\"12\" width=\"2\" height=\"1.8\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "estreou_periodo": "__HEX__<path class=\"s2\" d=\"M16.5 12a4.5 4.5 0 1 1-1.4-3.2\"/><path class=\"p\" d=\"M17 6.3v3.4h-3.400z\"/><circle class=\"q\" cx=\"12\" cy=\"12\" r=\"1.3\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "primeiro_25h": "__HEX__<circle class=\"s2\" cx=\"12\" cy=\"12\" r=\"4.8\"/><path class=\"q\" d=\"M12 12V7.2A4.8 4.8 0 0 1 16.8 12z\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "primeiro_50h": "__HEX__<circle class=\"s2\" cx=\"12\" cy=\"12\" r=\"4.8\"/><path class=\"q\" d=\"M12 7.2a4.8 4.8 0 0 1 0 9.6z\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "primeiro_100h": "__HEX__<circle class=\"q\" cx=\"12\" cy=\"12\" r=\"4.8\"/><path d=\"M12 9v3l2 1.2\" fill=\"none\" stroke=\"#0b1220\" stroke-width=\"1.5\" stroke-linecap=\"round\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "primeiro_150h": "__HEX__<circle class=\"s1\" cx=\"12\" cy=\"12\" r=\"5.5\"/><circle class=\"q\" cx=\"12\" cy=\"12\" r=\"3.2\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "veterano_holoc": "__HEX__<path class=\"q\" d=\"M12 5.7l5 1.8v4c0 3-2.1 4.9-5 6-2.9-1.1-5-3-5-6v-4z\"/><path d=\"M9.6 11.300l2.4 2.4 2.4-2.4\" fill=\"none\" stroke=\"#0b1220\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "lenda_holoc": "__HEX__<path class=\"s2\" style=\"stroke-width:1.9\" d=\"M12 12c-1-2-4.3-2.5-4.3 0s3.3 2 4.3 0 4.3-2.5 4.3 0-3.3 2-4.3 0z\"/><circle class=\"p\" cx=\"12\" cy=\"12\" r=\"1\"/><path class=\"spark q\" d=\"M20 2l1 2.2L23 5l-2 .8L20 8l-1-2.2L17 5l2-.8z\"/>",
    "rato_laboratorio": "<g class=\"rays\" stroke=\"var(--c1)\" stroke-width=\"1.1\" stroke-linecap=\"round\"><path d=\"M12 .8v2.6M12 20.6v2.6M.8 12h2.6M20.6 12h2.6M4 4l1.8 1.8M18.2 18.2 20 20M4 20l1.8-1.8M18.2 5.8 20 4\"/></g><circle cx=\"12\" cy=\"12\" r=\"8.6\" fill=\"#0b1220\" stroke=\"var(--c1)\" stroke-width=\"1.5\"/><circle cx=\"8.6\" cy=\"6.4\" r=\"2\" fill=\"var(--c1)\"/><circle cx=\"15.4\" cy=\"6.4\" r=\"2\" fill=\"var(--c1)\"/><path d=\"M10.2 7.6h3.6v1.6l3 5.2a2.1 2.1 0 0 1-1.8 3.2H9a2.1 2.1 0 0 1-1.8-3.2l3-5.2z\" fill=\"var(--c2)\"/><path d=\"M8.3 13.8h7.4l1 1.8a1 1 0 0 1-.9 1.5H8.2a1 1 0 0 1-.9-1.5z\" fill=\"var(--c1)\" opacity=\".9\"/><circle cx=\"11\" cy=\"11.5\" r=\".7\" fill=\"#0b1220\"/><circle cx=\"13.2\" cy=\"10.6\" r=\".5\" fill=\"#0b1220\"/><path class=\"spark\" d=\"M20 2l.9 2.1L23 5l-2.1.9L20 8l-.9-2.1L17 5l2.1-.9z\" fill=\"#fff\"/>",
};

const ID_POR_NOME = {
    "Precursores": "precursores",
    "Morador do HOLOC": "morador_holoc",
    "Corujão": "corujao",
    "Madrugador": "madrugador",
    "Relógio Suíço": "relogio_suico",
    "No Segundo": "no_segundo",
    "Dobradinha": "dobradinha",
    "Sextou?": "sextou",
    "Segunda Braba": "segunda_braba",
    "Zero Esquecimento": "zero_esquecimento",
    "Embalado": "embalado",
    "Presença Firme": "presenca_firme",
    "Meta em Dia": "meta_em_dia",
    "Semana de Ouro": "semana_de_ouro",
    "Primeiro Passo": "primeiro_passo",
    "Manhã no HOLOC": "manha_holoc",
    "Tarde no HOLOC": "tarde_holoc",
    "Duas na Semana": "duas_na_semana",
    "Conta Fechada": "conta_fechada",
    "Hora Extra": "hora_extra",
    "Além do Expediente": "alem_do_expediente",
    "Bateu Cartão": "bateu_cartao",
    "Largada": "largada",
    "Fechou o Ciclo": "fechou_ciclo",
    "Primeiro do Dia": "primeiro_do_dia",
    "Apaga a Luz": "apaga_a_luz",
    "Semana Cheia": "semana_cheia",
    "Os 3 Turnos": "os_3_turnos",
    "Dupla Jornada": "dupla_jornada",
    "Três em Um": "tres_em_um",
    "Plantão FDS": "plantao_fds",
    "Maratonista": "maratonista",
    "10 Dias Válidos": "dias_10",
    "25 Dias Válidos": "dias_25",
    "25 Horas": "marco_25h",
    "50 Horas": "marco_50h",
    "100 Horas": "marco_100h",
    "150 Horas": "marco_150h",
    "Dono da Noite": "dono_da_noite",
    "Abertura de Ouro": "abertura_de_ouro",
    "Guardião da Chave": "guardiao_chave",
    "Mais Pontual": "mais_pontual",
    "Dono da Dobradinha": "dono_dobradinha",
    "No Topo": "no_topo",
    "Recorde de Dias": "recorde_dias",
    "Maior Sequência": "maior_sequencia",
    "Maior Turno": "maior_turno",
    "Colecionador": "colecionador",
    "Abriu o Mês": "abriu_o_mes",
    "Primeira Meta": "primeira_meta",
    "Sprint de 15h": "sprint_15h",
    "Pioneiro do FDS": "pioneiro_fds",
    "Estreou o Período": "estreou_periodo",
    "Primeiro 25h": "primeiro_25h",
    "Primeiro 50h": "primeiro_50h",
    "Primeiro 100h": "primeiro_100h",
    "Primeiro 150h": "primeiro_150h",
    "Veterano do HOLOC": "veterano_holoc",
    "Lenda do HOLOC": "lenda_holoc",
    "Rato de Laboratório": "rato_laboratorio",
};

/**
 * Retorna o SVG animado da conquista usando os tokens CSS de raridade (--c1, --c2, --glow),
 * ou faz fallback seguro para o ícone de texto/emoji em conquistas manuais personalizadas.
 */
export function obterIconeSvgConquista(conquista) {
    const isObj = typeof conquista === "object" && conquista !== null;
    const rawId = isObj ? (conquista.id || "") : "";
    const nome = typeof conquista === "string" ? conquista : (conquista?.nome || "");
    const resolvedId = (rawId && ICONES_POR_ID[rawId])
        ? rawId
        : (ID_POR_NOME[nome] || (ICONES_POR_ID[nome] ? nome : ""));
    const rawBody = resolvedId ? ICONES_POR_ID[resolvedId] : "";

    if (!rawBody) {
        const iconeFallback = isObj ? (conquista.icone || "★") : "★";
        return escaparHtml(iconeFallback);
    }

    const corpo = rawBody.includes("__HEX__") ? rawBody.replace("__HEX__", HEX_FRAME) : rawBody;
    const isRato = resolvedId === "rato_laboratorio" || nome === "Rato de Laboratório";
    const extraClass = isRato ? " ico-rato" : (resolvedId === "precursores" ? " ico-prec" : "");
    const extraStyle = isRato ? ' style="--c2:#5eead4"' : "";

    return `<svg class="selo-svg${extraClass}"${extraStyle} viewBox="0 0 24 24" aria-hidden="true">${corpo}</svg>`;
}
