// ==========================================
// SERVIÇO DE SEGURANÇA, GPS E TERMINAIS - HOLOC UFMA
// ==========================================
import {
    calcularDistanciaMetros,
    gerarIdentificadorTerminal,
    gerarHashSha256
} from "../utils/helpers.js";

const DURACAO_JANELA_SENHA_MS = 60 * 1000;
const LAT_HOLOC_PADRAO = -2.532639;
const LNG_HOLOC_PADRAO = -44.296639;
const RAIO_METROS_PADRAO = 150;

let expiraJanelaSenhaEm = 0;
let intervaloContadorSenha = null;

// ==========================================
// 1. VALIDAÇÃO DE SENHA E JANELA ATIVA DE 60s
// ==========================================
export function isSessaoSenhaLiberada() {
    return Date.now() < expiraJanelaSenhaEm;
}

export function liberarSessaoSenha60s() {
    expiraJanelaSenhaEm = Date.now() + DURACAO_JANELA_SENHA_MS;
    atualizarUiContadorSenha();

    if (intervaloContadorSenha) {
        clearInterval(intervaloContadorSenha);
    }

    intervaloContadorSenha = setInterval(() => {
        if (!isSessaoSenhaLiberada()) {
            encerrarSessaoSenha60s();
            return;
        }
        atualizarUiContadorSenha();
    }, 500);
}

export function encerrarSessaoSenha60s() {
    expiraJanelaSenhaEm = 0;
    if (intervaloContadorSenha) {
        clearInterval(intervaloContadorSenha);
        intervaloContadorSenha = null;
    }
    atualizarUiContadorSenha();
}

function atualizarUiContadorSenha() {
    const badge = document.getElementById("badgeSessaoSenha60s");
    const contadorEl = document.getElementById("contadorSenha60s");
    const inputSenha = document.getElementById("senhaPonto");

    const ativa = isSessaoSenhaLiberada();
    if (!ativa) {
        if (badge) badge.style.display = "none";
        if (inputSenha) {
            inputSenha.placeholder = "Digite a senha do laboratório";
        }
        return;
    }

    const segundosRestantes = Math.max(1, Math.ceil((expiraJanelaSenhaEm - Date.now()) / 1000));
    if (badge) badge.style.display = "inline-flex";
    if (contadorEl) contadorEl.textContent = `${segundosRestantes}s`;
    if (inputSenha) {
        inputSenha.placeholder = `Sessão liberada (${segundosRestantes}s restantes)`;
    }
}

export async function validarSenhaSeguranca(senhaDigitada, configuracoes = {}) {
    if (isSessaoSenhaLiberada()) {
        return true;
    }

    const senhaLimpa = String(senhaDigitada || "").trim();
    if (!senhaLimpa) {
        return false;
    }

    const hashConfigurado = String(configuracoes?.senhaSegurancaHash || "").trim();
    const senhaPlanaConfigurada = String(configuracoes?.senhaSeguranca || "").trim();

    if (hashConfigurado) {
        const hashDigitado = await gerarHashSha256(senhaLimpa);
        if (hashDigitado === hashConfigurado) {
            return true;
        }
    }

    if (senhaPlanaConfigurada) {
        return senhaLimpa === senhaPlanaConfigurada;
    }

    // Fallback inicial caso nenhuma senha tenha sido salva no banco ainda
    return senhaLimpa === "holoc";
}

// ==========================================
// 2. IDENTIFICAÇÃO DE TERMINAL FIXO AUTORIZADO
// ==========================================
export function isTerminalAtualAutorizado(estado) {
    const terminalId = gerarIdentificadorTerminal();
    if (!terminalId) return null;

    const registroTerminal = estado?.terminaisAutorizados?.[terminalId];
    return registroTerminal ? { id: terminalId, ...registroTerminal } : null;
}

// ==========================================
// 3. VERIFICAÇÃO DE PERÍMETRO GPS (2 ETAPAS)
// ==========================================
export async function verificarLocalizacaoOuTerminal(estado, onStatusMudou) {
    const terminal = isTerminalAtualAutorizado(estado);
    if (terminal) {
        return {
            autorizado: true,
            metodo: "terminal_autorizado",
            terminalId: terminal.id
        };
    }

    const cfg = estado?.configuracoes || {};
    if (cfg.exigirGps === false) {
        return {
            autorizado: true,
            metodo: "gps_dispensado"
        };
    }

    if (!navigator.geolocation) {
        return {
            autorizado: false,
            metodo: "gps_indisponivel",
            motivo: "Este dispositivo não possui suporte a GPS e não está cadastrado como terminal fixo do HOLOC."
        };
    }

    const latAlvo = Number.isFinite(Number(cfg.latLab)) ? Number(cfg.latLab) : LAT_HOLOC_PADRAO;
    const lngAlvo = Number.isFinite(Number(cfg.lngLab)) ? Number(cfg.lngLab) : LNG_HOLOC_PADRAO;
    const raioPermitido = Math.max(10, Number(cfg.raioMetros) || RAIO_METROS_PADRAO);

    try {
        if (typeof onStatusMudou === "function") {
            onStatusMudou("Verificando localização GPS no perímetro do HOLOC...");
        }

        // Etapa 1: Leitura rápida com tolerância curta de cache
        const primeiraLeitura = await obterPosicaoGps({
            enableHighAccuracy: true,
            timeout: 8000,
            maximumAge: 15000
        });

        const distEtapa1 = calcularDistanciaMetros(
            primeiraLeitura.coords.latitude,
            primeiraLeitura.coords.longitude,
            latAlvo,
            lngAlvo
        );

        if (distEtapa1 <= raioPermitido) {
            return {
                autorizado: true,
                metodo: "gps_validado",
                distanciaMetros: Math.round(distEtapa1)
            };
        }

        // Etapa 2: Recalibração sem cache caso a primeira leitura esteja fora do raio
        if (typeof onStatusMudou === "function") {
            onStatusMudou("Refinando sinal de GPS em alta precisão...");
        }

        const segundaLeitura = await obterPosicaoGps({
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        });

        const distEtapa2 = calcularDistanciaMetros(
            segundaLeitura.coords.latitude,
            segundaLeitura.coords.longitude,
            latAlvo,
            lngAlvo
        );

        if (distEtapa2 <= raioPermitido) {
            return {
                autorizado: true,
                metodo: "gps_validado_etapa2",
                distanciaMetros: Math.round(distEtapa2)
            };
        }

        return {
            autorizado: false,
            metodo: "fora_do_perimetro",
            motivo: `Localização fora da área permitida (${Math.round(distEtapa2)}m do HOLOC; limite: ${raioPermitido}m). Aproxime-se do laboratório ou utilize um computador autorizado.`
        };
    } catch (erroGps) {
        return {
            autorizado: false,
            metodo: "erro_gps",
            motivo: traduzirErroGeolocalizacao(erroGps)
        };
    }
}

function obterPosicaoGps(opcoes) {
    return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, opcoes);
    });
}

function traduzirErroGeolocalizacao(erro) {
    if (!erro || typeof erro.code !== "number") {
        return "Não foi possível confirmar sua localização GPS. Ative o GPS do aparelho e tente novamente.";
    }

    if (erro.code === 1) {
        return "Permissão de localização negada. Libere o acesso ao GPS no navegador para registrar o ponto.";
    }
    if (erro.code === 2) {
        return "Sinal de GPS indisponível no momento. Verifique se a localização do dispositivo está ativada.";
    }
    if (erro.code === 3) {
        return "Tempo esgotado ao buscar o sinal de GPS. Tente novamente perto de uma área aberta ou use o PC do laboratório.";
    }
    return "Falha ao verificar localização GPS.";
}