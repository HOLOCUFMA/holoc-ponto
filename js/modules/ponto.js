// ==========================================
// MÓDULO DE REGISTRO DE PONTO (ENTRADA E SAÍDA) - HOLOC UFMA
// ==========================================
import {
    db,
    ref,
    push,
    set,
    update,
    serverTimestamp,
    DB_PATHS
} from "../config/firebase.js";

import {
    escaparHtml,
    formatarDataBr,
    obterDataLocalIso,
    obterHoraLocalAtual,
    normalizarTexto,
    calcularMinutosRegistro,
    formatarMinutosEmHoras,
    obterEquipesIntegrante,
    obterPeriodoPorData
} from "../utils/helpers.js";

import {
    validarSenhaSeguranca,
    isSessaoSenhaLiberada,
    liberarSessaoSenha60s,
    verificarLocalizacaoOuTerminal,
    isTerminalAtualAutorizado
} from "../services/seguranca.js";
import { calcularEstatisticasConquistas, IDS_COROAS_FIM_DE_DIA } from "./conquistas.js";
import { exibirToastConquistasDesbloqueadas } from "./notificacoes_conquistas.js";

let funcionarioSelecionadoId = "";
let equipeFiltroDropdown = "TODAS";
let equipeBatidaAtual = "";
let dropdownAberto = false;
let feedbackTimeoutId = null;
let processandoBatida = false;
let callbackSelecaoGlobal = null;

export function obterFuncionarioSelecionadoId() {
    return funcionarioSelecionadoId;
}

// ==========================================
// 1. BADGE DE STATUS DO TERMINAL / GPS NO TOPO
// ==========================================
export function atualizarStatusTerminalBadge(estado) {
    const badge = document.getElementById("badgeTerminalStatus");
    const texto = document.getElementById("textoTerminalStatus");
    if (!badge || !texto) return;

    const terminal = isTerminalAtualAutorizado(estado);
    if (terminal) {
        badge.classList.add("autorizado");
        texto.textContent = `Terminal autorizado (${terminal.nome || "Lab HOLOC"})`;
        badge.title = `Computador autorizado: ${terminal.nome || "Terminal HOLOC"}`;
        return;
    }

    if (estado?.configuracoes?.exigirGps === false) {
        badge.classList.add("autorizado");
        texto.textContent = "Verificação de GPS livre";
        badge.title = "A verificação estrita por GPS está desativada pela coordenação";
        return;
    }

    badge.classList.remove("autorizado");
    texto.textContent = "Verificação por GPS ativa";
    badge.title = "Dispositivo externo: o ponto validará sua localização no laboratório";
}

// ==========================================
// 2. SELETOR EXPANSÍVEL DE INTEGRANTES POR EQUIPE
// ==========================================
function obterEquipesDisponiveisDropdown(estado, ativos) {
    const base = ["Extensão", "Pesquisa"];
    const dasCategorias = Object.values(estado.categorias || {})
        .map((c) => (typeof c === "string" ? c : c?.nome))
        .filter(Boolean);
    const dosAtivos = ativos.flatMap((f) => obterEquipesIntegrante(f)).filter(Boolean);

    return Array.from(new Set([...base, ...dasCategorias, ...dosAtivos]));
}

function classeEquipeDropdown(nomeEquipe) {
    const norm = normalizarTexto(nomeEquipe);
    if (norm === "extensao") return "extensao";
    if (norm === "pesquisa") return "pesquisa";
    return "outros";
}

function renderizarAbasEquipeDropdown(estado, ativos) {
    const container = document.getElementById("abasEquipeDropdown");
    if (!container) return;

    const equipes = obterEquipesDisponiveisDropdown(estado, ativos);
    if (equipeFiltroDropdown !== "TODAS" && equipeFiltroDropdown !== "__MULTI__" && !equipes.some((eq) => normalizarTexto(eq) === normalizarTexto(equipeFiltroDropdown))) {
        equipeFiltroDropdown = "TODAS";
    }

    const qtdMulti = ativos.filter((f) => obterEquipesIntegrante(f).length > 1).length;
    const opcoes = [
        { valor: "TODAS", rotulo: `Todas (${ativos.length})`, classe: "" },
        ...equipes.map((eq) => {
            const qtd = ativos.filter((f) =>
                obterEquipesIntegrante(f).some((e) => normalizarTexto(e) === normalizarTexto(eq))
            ).length;
            return {
                valor: eq,
                rotulo: `${eq} (${qtd})`,
                classe: classeEquipeDropdown(eq)
            };
        }),
        ...(qtdMulti > 0 ? [{ valor: "__MULTI__", rotulo: `Multi-equipe (${qtdMulti})`, classe: "outros" }] : [])
    ];

    container.innerHTML = opcoes.map((op) => {
        const ativo = op.valor === "TODAS"
            ? equipeFiltroDropdown === "TODAS"
            : normalizarTexto(op.valor) === normalizarTexto(equipeFiltroDropdown);

        return `
            <button type="button"
                    class="btn-aba-equipe-dropdown ${op.classe} ${ativo ? "ativo" : ""}"
                    data-equipe-dropdown="${escaparHtml(op.valor)}">
                ${escaparHtml(op.rotulo)}
            </button>
        `;
    }).join("");

    container.querySelectorAll("[data-equipe-dropdown]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            equipeFiltroDropdown = btn.getAttribute("data-equipe-dropdown") || "TODAS";
            renderizarSeletorNomes(estado);
            document.getElementById("buscaDropdownNome")?.focus();
        });
    });
}

export function renderizarSeletorNomes(estado, onSelecaoMudou) {
    if (typeof onSelecaoMudou === "function") {
        callbackSelecaoGlobal = onSelecaoMudou;
    }

    const listaUl = document.getElementById("listaOpcoesNomes");
    if (!listaUl) return;

    const todosAtivos = Object.entries(estado.funcionarios || {})
        .map(([id, f]) => ({ id, ...f }))
        .filter((f) => f.ativo !== false)
        .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));

    renderizarAbasEquipeDropdown(estado, todosAtivos);

    const termoBusca = normalizarTexto(document.getElementById("buscaDropdownNome")?.value || "");
    const filtrados = todosAtivos.filter((f) => {
        const eqs = obterEquipesIntegrante(f);
        if (equipeFiltroDropdown === "__MULTI__" && eqs.length < 2) {
            return false;
        } else if (
            equipeFiltroDropdown !== "TODAS" &&
            equipeFiltroDropdown !== "__MULTI__" &&
            !eqs.some((e) => normalizarTexto(e) === normalizarTexto(equipeFiltroDropdown))
        ) {
            return false;
        }
        if (termoBusca && !normalizarTexto(f.nome || "").includes(termoBusca)) {
            return false;
        }
        return true;
    });

    if (funcionarioSelecionadoId && (!estado.funcionarios?.[funcionarioSelecionadoId] || estado.funcionarios[funcionarioSelecionadoId].ativo === false)) {
        funcionarioSelecionadoId = "";
    }

    const hojeIso = obterDataLocalIso();
    const onlineSet = new Set();
    Object.values(estado.registros || {}).forEach((r) => {
        if (r && r.data === hojeIso && r.horaEntrada && !r.horaSaida && r.funcionarioId) {
            onlineSet.add(r.funcionarioId);
        }
    });

    if (filtrados.length === 0) {
        listaUl.innerHTML = `<li style="padding:10px; text-align:center; color:var(--texto-suave); font-size:0.84rem;">Nenhum integrante encontrado nesta equipe</li>`;
    } else {
        listaUl.innerHTML = filtrados.map((m) => {
            const eqs = obterEquipesIntegrante(m);
            const cat = (equipeFiltroDropdown !== "TODAS" && equipeFiltroDropdown !== "__MULTI__")
                ? (eqs.find((e) => normalizarTexto(e) === normalizarTexto(equipeFiltroDropdown)) || eqs[0])
                : eqs.join(" · ");
            const norm = normalizarTexto(equipeFiltroDropdown !== "TODAS" && equipeFiltroDropdown !== "__MULTI__" ? equipeFiltroDropdown : eqs[0]);
            const corClasse = norm === "pesquisa" ? "cor-pesquisa" : norm === "extensao" ? "cor-extensao" : "cor-outros";
            const online = onlineSet.has(m.id);
            const selecionado = m.id === funcionarioSelecionadoId;

            return `
                <li>
                    <button type="button"
                            class="opcao-nome-item"
                            data-selecionar-func="${m.id}"
                            style="${selecionado ? "border-color: var(--pesquisa-claro); background: rgba(20, 184, 166, 0.12);" : ""}">
                        <span style="display:flex; align-items:center; gap:6px; min-width:0;">
                            ${online ? `<span class="dot-online" title="Presente agora no laboratório"></span>` : ""}
                            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escaparHtml(m.nome)}</span>
                        </span>
                        <span class="${corClasse}" style="font-size:0.74rem; font-weight:700; flex-shrink:0;">
                            ${escaparHtml(cat)}
                        </span>
                    </button>
                </li>
            `;
        }).join("");

        listaUl.querySelectorAll("[data-selecionar-func]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const id = btn.getAttribute("data-selecionar-func") || "";
                selecionarFuncionario(id, estado);
            });
        });
    }

    atualizarPainelIntegranteSelecionado(estado);
}

export function limparSelecaoFuncionario(estado) {
    funcionarioSelecionadoId = "";
    equipeBatidaAtual = "Extensão";
    const senhaEl = document.getElementById("senhaPonto");
    if (senhaEl) senhaEl.value = "";
    const feedbackEl = document.getElementById("feedbackPonto");
    if (feedbackEl) {
        feedbackEl.textContent = "";
        feedbackEl.className = "feedback-ponto";
    }
    atualizarPainelIntegranteSelecionado(estado);
    fecharDropdownNomes();
    if (typeof callbackSelecaoGlobal === "function") {
        callbackSelecaoGlobal("");
    }
}

export function selecionarFuncionario(funcId, estado) {
    funcionarioSelecionadoId = funcId;
    const func = estado?.funcionarios?.[funcId];
    const eqs = obterEquipesIntegrante(func);
    if (equipeFiltroDropdown !== "TODAS" && equipeFiltroDropdown !== "__MULTI__") {
        const achada = eqs.find((e) => normalizarTexto(e) === normalizarTexto(equipeFiltroDropdown));
        equipeBatidaAtual = achada || eqs[0];
    } else {
        equipeBatidaAtual = eqs[0];
    }
    atualizarPainelIntegranteSelecionado(estado);
    fecharDropdownNomes();

    if (typeof callbackSelecaoGlobal === "function") {
        callbackSelecaoGlobal(funcionarioSelecionadoId);
    }
}

function atualizarPainelIntegranteSelecionado(estado) {
    const textoTrigger = document.getElementById("textoNomeSelecionado");
    const cardStatus = document.getElementById("cardStatusIntegrante");
    const nomeCard = document.getElementById("nomeIntegranteCard");
    const catCard = document.getElementById("categoriaIntegranteCard");
    const statusPill = document.getElementById("statusTurnoCard");
    const alertaAbertaEl = document.getElementById("alertaBatidaAberta");
    const btnEntrada = document.getElementById("btnRegistrarEntrada");
    const btnSaida = document.getElementById("btnRegistrarSaida");
    const btnDeclaracao = document.getElementById("btnAbrirDeclaracaoPublica");

    const func = funcionarioSelecionadoId ? estado.funcionarios?.[funcionarioSelecionadoId] : null;

    const btnLimpar = document.getElementById("btnLimparNomeSelecionado");
    if (btnLimpar) btnLimpar.hidden = !func;
    const triggerEl = document.getElementById("seletorNomeTrigger");
    if (triggerEl) triggerEl.classList.toggle("tem-selecao", Boolean(func));

    if (!func) {
        if (textoTrigger) {
            textoTrigger.textContent = "Selecione seu nome na lista...";
            textoTrigger.classList.add("placeholder-seletor");
        }
        if (cardStatus) cardStatus.style.display = "none";
        if (alertaAbertaEl) alertaAbertaEl.style.display = "none";
        if (btnEntrada) btnEntrada.disabled = true;
        if (btnSaida) btnSaida.disabled = true;
        if (btnDeclaracao) btnDeclaracao.disabled = true;
        return;
    }

    if (textoTrigger) {
        textoTrigger.textContent = func.nome || "Integrante";
        textoTrigger.classList.remove("placeholder-seletor");
    }

    const eqsFunc = obterEquipesIntegrante(func);
    if (!equipeBatidaAtual || !eqsFunc.some((e) => normalizarTexto(e) === normalizarTexto(equipeBatidaAtual))) {
        equipeBatidaAtual = eqsFunc[0];
    }

    if (cardStatus) cardStatus.style.display = "flex";
    if (nomeCard) nomeCard.textContent = func.nome || "—";
    if (catCard) catCard.textContent = eqsFunc.length > 1 ? `Equipe do ponto: ${equipeBatidaAtual}` : eqsFunc[0];

    const boxSelEq = document.getElementById("boxSeletorEquipeBatida");
    const selEq = document.getElementById("selectEquipeBatida");
    if (boxSelEq && selEq) {
        if (eqsFunc.length > 1) {
            boxSelEq.style.display = "flex";
            selEq.innerHTML = eqsFunc.map((eq) =>
                `<option value="${escaparHtml(eq)}" ${normalizarTexto(eq) === normalizarTexto(equipeBatidaAtual) ? "selected" : ""}>${escaparHtml(eq)}</option>`
            ).join("");
            selEq.onchange = () => {
                equipeBatidaAtual = selEq.value || eqsFunc[0];
                if (catCard) catCard.textContent = `Equipe do ponto: ${equipeBatidaAtual}`;
            };
        } else {
            boxSelEq.style.display = "none";
        }
    }
    if (btnDeclaracao) btnDeclaracao.disabled = false;

    // Verifica registros em aberto do integrante
    const hojeIso = obterDataLocalIso();
    const registrosAbertos = Object.values(estado.registros || {})
        .filter((r) => r && r.funcionarioId === funcionarioSelecionadoId && r.horaEntrada && !r.horaSaida)
        .sort((a, b) => `${b.data} ${b.horaEntrada}`.localeCompare(`${a.data} ${a.horaEntrada}`));

    const abertoHoje = registrosAbertos.find((r) => r.data === hojeIso);
    const abertoAnterior = registrosAbertos.find((r) => r.data !== hojeIso);

    if (alertaAbertaEl) {
        if (abertoAnterior) {
            const horaFmt = abertoAnterior.horaEntrada ? abertoAnterior.horaEntrada.slice(0, 5) : "--:--";
            alertaAbertaEl.textContent = `Atenção: existe uma entrada em aberto do dia ${formatarDataBr(abertoAnterior.data)} às ${horaFmt} sem registro de saída. Avise a coordenação para ajustar.`;
            alertaAbertaEl.style.display = "block";
        } else {
            alertaAbertaEl.textContent = "";
            alertaAbertaEl.style.display = "none";
        }
    }

    if (abertoHoje) {
        if (statusPill) {
            statusPill.textContent = `Em turno desde ${abertoHoje.horaEntrada.slice(0, 5)}`;
            statusPill.classList.remove("pendente");
            statusPill.classList.add("ativo");
        }
        if (btnEntrada) btnEntrada.disabled = true;
        if (btnSaida) btnSaida.disabled = false;
    } else {
        if (statusPill) {
            statusPill.classList.remove("ativo");
            if (abertoAnterior) {
                statusPill.classList.add("pendente");
                statusPill.textContent = `Saída pendente (${formatarDataBr(abertoAnterior.data)})`;
            } else {
                statusPill.classList.remove("pendente");
                statusPill.textContent = "Aguardando entrada";
            }
        }
        if (btnEntrada) btnEntrada.disabled = false;
        if (btnSaida) btnSaida.disabled = true;
    }
}

export function alternarDropdownNomes() {
    if (dropdownAberto) {
        fecharDropdownNomes();
    } else {
        abrirDropdownNomes();
    }
}

export function abrirDropdownNomes() {
    const painel = document.getElementById("painelDropdownNome");
    const trigger = document.getElementById("seletorNomeTrigger");
    if (!painel || !trigger) return;

    dropdownAberto = true;
    painel.classList.add("aberto");
    trigger.classList.add("aberto");
    trigger.setAttribute("aria-expanded", "true");

    const buscaInput = document.getElementById("buscaDropdownNome");
    if (buscaInput) {
        buscaInput.removeAttribute("readonly");
        if (buscaInput.value && buscaInput.value.includes("@")) {
            buscaInput.value = "";
            buscaInput.dispatchEvent(new Event("input", { bubbles: true }));
        }
        setTimeout(() => buscaInput.focus(), 40);
    }
}

export function fecharDropdownNomes() {
    const painel = document.getElementById("painelDropdownNome");
    const trigger = document.getElementById("seletorNomeTrigger");
    if (!painel || !trigger) return;

    dropdownAberto = false;
    painel.classList.remove("aberto");
    trigger.classList.remove("aberto");
    trigger.setAttribute("aria-expanded", "false");
    const buscaInput = document.getElementById("buscaDropdownNome");
    if (buscaInput) buscaInput.setAttribute("readonly", "readonly");
}

// ==========================================
// 3. FEEDBACK VISUAL NA TELA CENTRAL
// ==========================================
export function exibirFeedbackPonto(mensagem, tipo = "sucesso", duracaoMs = 5500) {
    const box = document.getElementById("feedbackPonto");
    if (!box) return;

    if (feedbackTimeoutId) {
        clearTimeout(feedbackTimeoutId);
        feedbackTimeoutId = null;
    }

    box.className = `feedback-ponto ${tipo}`;
    box.textContent = mensagem;

    if (duracaoMs > 0) {
        feedbackTimeoutId = setTimeout(() => {
            box.textContent = "";
            box.className = "feedback-ponto";
        }, duracaoMs);
    }
}

// ==========================================
// 4. REGISTRAR ENTRADA E REGISTRAR SAÍDA
// ==========================================
export async function registrarEntrada(estado) {
    if (processandoBatida) return;

    if (!funcionarioSelecionadoId) {
        exibirFeedbackPonto("Selecione o seu nome antes de registrar a entrada.", "erro");
        abrirDropdownNomes();
        return;
    }

    const func = estado.funcionarios?.[funcionarioSelecionadoId];
    if (!func || func.ativo === false) {
        exibirFeedbackPonto("Integrante não encontrado ou inativo.", "erro");
        return;
    }

    processandoBatida = true;
    try {
        const inputSenha = document.getElementById("senhaPonto");
        const senhaDigitada = inputSenha?.value || "";
        const senhaOk = await validarSenhaSeguranca(senhaDigitada, estado.configuracoes);

        if (!senhaOk) {
            exibirFeedbackPonto("Senha do laboratório incorreta. Verifique com a equipe.", "erro");
            inputSenha?.focus();
            return;
        }

        liberarSessaoSenha60s();
        if (inputSenha) inputSenha.value = "";

        const localCheck = await verificarLocalizacaoOuTerminal(estado, (msgStatus) => {
            exibirFeedbackPonto(msgStatus, "radar-gps", 0);
        });

        if (!localCheck.autorizado) {
            exibirFeedbackPonto(localCheck.motivo, "erro", 7500);
            return;
        }

        const hojeIso = obterDataLocalIso();
        const horaAtual = obterHoraLocalAtual();

        const registrosFunc = Object.values(estado.registros || {})
            .filter((r) => r && r.funcionarioId === funcionarioSelecionadoId && r.horaEntrada && !r.horaSaida);

        const abertoHoje = registrosFunc.find((r) => r.data === hojeIso);
        if (abertoHoje) {
            exibirFeedbackPonto(
                `Você já registrou entrada hoje às ${abertoHoje.horaEntrada.slice(0, 5)}.`,
                "erro",
                6000
            );
            return;
        }

        const abertoAnterior = registrosFunc.find((r) => r.data !== hojeIso);

        const eqsFunc = obterEquipesIntegrante(func);
        const equipeParaGravar = (equipeBatidaAtual && eqsFunc.some((e) => normalizarTexto(e) === normalizarTexto(equipeBatidaAtual)))
            ? equipeBatidaAtual
            : eqsFunc[0];

        const novoRef = push(ref(db, DB_PATHS.registros));
        const dadosEntrada = {
            funcionarioId: funcionarioSelecionadoId,
            nome: func.nome || "",
            categoria: equipeParaGravar,
            data: hojeIso,
            horaEntrada: horaAtual,
            horaSaida: "",
            periodoId: obterPeriodoPorData(estado.periodos, hojeIso, estado.configuracoes?.periodoAtivoId || ""),
            metodoLocalizacao: localCheck.metodo,
            terminalId: localCheck.terminalId || "",
            criadoEmServidor: serverTimestamp()
        };
        await set(novoRef, dadosEntrada);
        checarNovasConquistasPosBatida(estado, novoRef.key, { ...dadosEntrada, criadoEmServidor: Date.now() }, funcionarioSelecionadoId, func.nome || "");

        if (abertoAnterior) {
            exibirFeedbackPonto(
                `Entrada registrada às ${horaAtual.slice(0, 5)}! Lembrete: ficou pendente a saída do dia ${formatarDataBr(abertoAnterior.data)} — avise a coordenação.`,
                "info",
                8000
            );
        } else {
            exibirFeedbackPonto(
                `Entrada registrada com sucesso para ${func.nome} às ${horaAtual.slice(0, 5)}!`,
                "sucesso",
                5500
            );
        }
    } catch (err) {
        console.error("Erro ao registrar entrada:", err);
        exibirFeedbackPonto("Falha ao registrar entrada. Verifique sua conexão.", "erro");
    } finally {
        processandoBatida = false;
    }
}

export async function registrarSaida(estado) {
    if (processandoBatida) return;

    if (!funcionarioSelecionadoId) {
        exibirFeedbackPonto("Selecione o seu nome antes de registrar a saída.", "erro");
        abrirDropdownNomes();
        return;
    }

    const func = estado.funcionarios?.[funcionarioSelecionadoId];
    if (!func) {
        exibirFeedbackPonto("Integrante não encontrado.", "erro");
        return;
    }

    processandoBatida = true;
    try {
        const inputSenha = document.getElementById("senhaPonto");
        const senhaDigitada = inputSenha?.value || "";
        const senhaOk = await validarSenhaSeguranca(senhaDigitada, estado.configuracoes);

        if (!senhaOk) {
            exibirFeedbackPonto("Senha do laboratório incorreta.", "erro");
            inputSenha?.focus();
            return;
        }

        liberarSessaoSenha60s();
        if (inputSenha) inputSenha.value = "";

        const localCheck = await verificarLocalizacaoOuTerminal(estado, (msgStatus) => {
            exibirFeedbackPonto(msgStatus, "radar-gps", 0);
        });

        if (!localCheck.autorizado) {
            exibirFeedbackPonto(localCheck.motivo, "erro", 7500);
            return;
        }

        const hojeIso = obterDataLocalIso();
        const horaAtual = obterHoraLocalAtual();

        const entradasAbertas = Object.entries(estado.registros || {})
            .filter(([, r]) => r && r.funcionarioId === funcionarioSelecionadoId && r.horaEntrada && !r.horaSaida)
            .sort((a, b) => `${b[1].data} ${b[1].horaEntrada}`.localeCompare(`${a[1].data} ${a[1].horaEntrada}`));

        if (entradasAbertas.length === 0) {
            exibirFeedbackPonto("Nenhuma entrada em aberto encontrada para este integrante.", "erro");
            return;
        }

        const [regId, regAberto] = entradasAbertas[0];

        if (regAberto.data !== hojeIso) {
            exibirFeedbackPonto(
                `Saída bloqueada: sua entrada em aberto é do dia ${formatarDataBr(regAberto.data)}. Solicite o fechamento à coordenação.`,
                "erro",
                7000
            );
            return;
        }

        if (horaAtual < regAberto.horaEntrada) {
            exibirFeedbackPonto("O horário atual é anterior ao horário de entrada registrado.", "erro");
            return;
        }

        await update(ref(db, `${DB_PATHS.registros}/${regId}`), {
            horaSaida: horaAtual,
            metodoSaida: localCheck.metodo,
            saidaEmServidor: serverTimestamp()
        });
        checarNovasConquistasPosBatida(estado, regId, { ...regAberto, horaSaida: horaAtual, metodoSaida: localCheck.metodo }, funcionarioSelecionadoId, func.nome || "");

        const minutosTurno = calcularMinutosRegistro({
            horaEntrada: regAberto.horaEntrada,
            horaSaida: horaAtual
        });

        exibirFeedbackPonto(
            `Saída registrada para ${func.nome} às ${horaAtual.slice(0, 5)} (${formatarMinutosEmHoras(minutosTurno)} neste turno)!`,
            "sucesso",
            6000
        );
    } catch (err) {
        console.error("Erro ao registrar saída:", err);
        exibirFeedbackPonto("Falha ao registrar saída. Verifique sua conexão.", "erro");
    } finally {
        processandoBatida = false;
    }
}

export function isJanelaSenhaAtiva() {
    return isSessaoSenhaLiberada();
}

function checarNovasConquistasPosBatida(estadoAntes, registroId, registroNovo, funcId, nomeFunc) {
    try {
        const statsAntes = calcularEstatisticasConquistas(estadoAntes);
        const antesIds = new Set(
            (statsAntes.conquistasDetalhadasPorFunc.get(funcId) || []).map((c) => c.id)
        );
        const estadoDepois = {
            ...estadoAntes,
            registros: {
                ...(estadoAntes.registros || {}),
                [registroId]: registroNovo
            }
        };
        const statsDepois = calcularEstatisticasConquistas(estadoDepois);
        const depoisLista = statsDepois.conquistasDetalhadasPorFunc.get(funcId) || [];
        const novas = depoisLista
            .filter((c) => !antesIds.has(c.id))
            .map((c) => {
                if (c.disputavel && !IDS_COROAS_FIM_DE_DIA.has(c.id)) {
                    const infoAntes = statsAntes.coroasInfoPorId?.get(c.id);
                    if (infoAntes?.donoAtualId && infoAntes.donoAtualId !== funcId) {
                        return { ...c, roubadaDeNome: infoAntes.donoAtualNome || "" };
                    }
                }
                return c;
            });
        if (novas.length > 0) {
            setTimeout(() => exibirToastConquistasDesbloqueadas(novas, nomeFunc), 650);
        }
    } catch (e) {
        console.warn("Aviso ao checar novas conquistas:", e);
    }
}
