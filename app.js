// ==========================================
// CONFIGURAÇÃO DO FIREBASE
// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyBVXgtWCflU3lcnOF0hPa_xVgzHxLRJq3I",
    authDomain: "holocponto.firebaseapp.com",
    databaseURL: "https://holocponto-default-rtdb.firebaseio.com",
    projectId: "holocponto",
    storageBucket: "holocponto.firebasestorage.app",
    messagingSenderId: "956673310647",
    appId: "1:956673310647:web:10153381174019f0a27232"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {});

const db = firebase.database();
const dbFuncionarios = db.ref('funcionarios');
const dbRegistros = db.ref('registros');
const dbConfig = db.ref('configuracoes');
const dbCategorias = db.ref('categorias');
const dbPeriodos = db.ref('periodos');
const dbEventosConfig = db.ref('eventos/config');
const dbEventosParticipantes = db.ref('eventos/participantes');

const ADMIN_UID_AUTORIZADO = 'HpXAqgOMXUeXoGl5005DO2Tmzbv2';
const FUSO_HORARIO_OFICIAL = 'America/Fortaleza';
const TEMPO_INATIVIDADE_ADMIN_MS = 15 * 60 * 1000;

let listaFuncionarios = [];
let registros = [];
let listaCategorias = [];
let listaPeriodos = [];
let periodoSelecionadoPublico = 'atual';
const diasAbertosAdmin = new Set();

// Estado da tela de Rendimento Individual (Foco)
let integranteFocadoRendimento = null;
let mostrarSemanasFoco = false;
let mostrarBatidasFoco = false;
let urlNomeAplicado = false;

// Estado do Módulo de Credenciamento de Eventos
let configEventoAtual = {
    titulo: 'Credenciamento de Eventos HOLOC',
    subtitulo: 'Recepção e Controle de Presença (Sem restrição de GPS)',
    arteUrl: ''
};
let listaParticipantesEvento = [];
let filtroStatusEvento = 'todos';

const categoriasPadrao = [
    "Equipe de Pesquisa",
    "Equipe de Extensão",
    "Visitantes e Outros"
];

let SENHA_PONTO_ATUAL = 'holocufma';
let DICA_SENHA_ATUAL = 'A MESMA SENHA DOS COMPUTADORES';
let MINUTOS_ESQUECIMENTO_ATUAL = 30;
let RAIO_PERMITIDO_ATUAL = 800;

let saidaPendenteSemEntrada = null;
let timerAvisoEsquecimento = null;
let timerInatividadeAdmin = null;

const LOCAL_PERMITIDO = { lat: -2.532979, lng: -44.299507, raioMetros: 800 };

function escaparHTML(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function ehAdminAutenticado() {
    return !!(auth.currentUser && auth.currentUser.uid === ADMIN_UID_AUTORIZADO);
}

// ==========================================
// DATA E HORA FIXAS NO FUSO AMERICA/FORTALEZA
// ==========================================
function obterDataHoraFortaleza(dateObj = new Date()) {
    const fmtData = new Intl.DateTimeFormat('en-CA', {
        timeZone: FUSO_HORARIO_OFICIAL,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    const dataISO = fmtData.format(dateObj);
    const [ano, mes, dia] = dataISO.split('-');
    const dataBR = `${dia}/${mes}/${ano}`;

    const dataLocalRef = new Date(Number(ano), Number(mes) - 1, Number(dia));
    const diasSemana = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const diaSemana = diasSemana[dataLocalRef.getDay()];

    const fmtHora = new Intl.DateTimeFormat('pt-BR', {
        timeZone: FUSO_HORARIO_OFICIAL,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    });
    const horaStr = fmtHora.format(dateObj);

    return {
        dataISO,
        dataBR,
        diaSemana,
        dataFormatada: `${diaSemana}, ${dataBR}`,
        horaStr
    };
}

function obterHojeISO() {
    return obterDataHoraFortaleza().dataISO;
}

function formatarISOParaBR(isoStr) {
    if (!isoStr || !isoStr.includes('-')) return isoStr || '';
    const [ano, mes, dia] = isoStr.split('-');
    return `${dia}/${mes}/${ano}`;
}

function parseDataRegistroParaISO(dataStr) {
    if (!dataStr) return null;
    const parteData = dataStr.includes(', ') ? dataStr.split(', ')[1] : dataStr;
    const partes = parteData.trim().split('/');
    if (partes.length !== 3) return null;
    const [dia, mes, ano] = partes;
    return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function obterHojeFormatado() {
    return obterDataHoraFortaleza().dataFormatada;
}

// ==========================================
// SEGURANÇA DE SESSÃO E INATIVIDADE DO ADMIN
// ==========================================
function reiniciarTimerInatividadeAdmin() {
    if (timerInatividadeAdmin) clearTimeout(timerInatividadeAdmin);
    if (document.getElementById('painelAdmin').style.display === 'block' && ehAdminAutenticado()) {
        timerInatividadeAdmin = setTimeout(async () => {
            await auth.signOut();
            fecharAdmin();
            exibirMensagem('🔒 Sessão administrativa encerrada automaticamente após 15 minutos de inatividade.', 'erro');
        }, TEMPO_INATIVIDADE_ADMIN_MS);
    }
}

['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'].forEach(evt => {
    document.addEventListener(evt, () => {
        if (document.getElementById('painelAdmin').style.display === 'block') {
            reiniciarTimerInatividadeAdmin();
        }
    }, { passive: true });
});

auth.onAuthStateChanged((user) => {
    const labelEmail = document.getElementById('emailAdminLogado');
    if (user && user.uid === ADMIN_UID_AUTORIZADO) {
        if (labelEmail) labelEmail.textContent = user.email || 'Administrador HOLOC';
    } else {
        if (labelEmail) labelEmail.textContent = 'Desconectado';
        if (document.getElementById('painelAdmin').style.display === 'block') {
            fecharAdmin();
        }
    }
});

diasAbertosAdmin.add(obterHojeFormatado());

const inputDataNovoPeriodo = document.getElementById('dataNovoPeriodoAdmin');
if (inputDataNovoPeriodo) inputDataNovoPeriodo.value = obterHojeISO();

const inputMesRendimento = document.getElementById('mesRendimentoAdmin');
if (inputMesRendimento) inputMesRendimento.value = obterHojeISO().slice(0, 7);

// ==========================================
// GESTÃO DE PERÍODOS (SEMESTRES / FÉRIAS)
// ==========================================
function obterPeriodosOrdenados() {
    return [...listaPeriodos].sort((a, b) => {
        const diff = (Number(a.timestampInicio) || 0) - (Number(b.timestampInicio) || 0);
        if (diff !== 0) return diff;
        return (Number(a.criadoEm) || 0) - (Number(b.criadoEm) || 0);
    });
}

function registroAntesDe(r, periodo) {
    if (!periodo) return false;
    if (typeof r.timestamp === 'number' && !isNaN(r.timestamp)) {
        return r.timestamp < Number(periodo.timestampInicio);
    }
    const regISO = parseDataRegistroParaISO(r.data);
    if (!regISO || !periodo.dataInicioISO) return false;
    if (regISO < periodo.dataInicioISO) return true;
    if (regISO > periodo.dataInicioISO) return false;
    return periodo.dataCriacaoISO === regISO;
}

function filtrarRegistrosPorPeriodo(regs, filtroId) {
    const periodos = obterPeriodosOrdenados();
    if (periodos.length === 0 || filtroId === 'todos') {
        return regs;
    }

    const alvoId = (filtroId === 'atual') ? periodos[periodos.length - 1].id : filtroId;

    if (alvoId === 'anterior') {
        const primeiro = periodos[0];
        return regs.filter(r => registroAntesDe(r, primeiro));
    }

    const idx = periodos.findIndex(p => p.id === alvoId);
    if (idx === -1) return regs;

    const pAtual = periodos[idx];
    const pProximo = periodos[idx + 1] || null;

    return regs.filter(r => {
        const depoisDoInicio = !registroAntesDe(r, pAtual);
        const antesDoProximo = !pProximo || registroAntesDe(r, pProximo);
        return depoisDoInicio && antesDoProximo;
    });
}

function atualizarSeletoresDePeriodo() {
    const periodos = obterPeriodosOrdenados();
    const selectPub = document.getElementById('seletorPeriodoPublico');
    const selectExcel = document.getElementById('selectPeriodoExcel');
    const labelPub = document.getElementById('labelPeriodoAtivoPublico');
    const badgeAdmin = document.getElementById('badgePeriodoAtivoAdmin');

    if (periodos.length === 0) {
        if (labelPub) labelPub.textContent = 'Período: Geral (Todos os registros)';
        if (badgeAdmin) badgeAdmin.textContent = 'Geral (sem marcos)';
        if (selectPub) {
            selectPub.innerHTML = `<option value="todos">Todos os Registros</option>`;
            selectPub.value = 'todos';
        }
        if (selectExcel) {
            selectExcel.innerHTML = `<option value="todos">Todos os Registros (Geral)</option>`;
            selectExcel.value = 'todos';
        }
        return;
    }

    const periodoAtivo = periodos[periodos.length - 1];
    if (badgeAdmin) badgeAdmin.textContent = `Ativo: ${periodoAtivo.nome}`;

    let opcoesHTML = `<option value="atual">Atual: ${escaparHTML(periodoAtivo.nome)} (desde ${formatarISOParaBR(periodoAtivo.dataInicioISO)})</option>`;
    
    for (let i = periodos.length - 2; i >= 0; i--) {
        const p = periodos[i];
        const pSeguinte = periodos[i + 1];
        opcoesHTML += `<option value="${escaparHTML(p.id)}">${escaparHTML(p.nome)} (${formatarISOParaBR(p.dataInicioISO)} até ${formatarISOParaBR(pSeguinte.dataInicioISO)})</option>`;
    }

    const existeAnterior = registros.some(r => registroAntesDe(r, periodos[0]));
    if (existeAnterior) {
        opcoesHTML += `<option value="anterior">Período Anterior (antes de ${formatarISOParaBR(periodos[0].dataInicioISO)})</option>`;
    }

    opcoesHTML += `<option value="todos">Todos os Períodos (Acumulado Geral)</option>`;

    if (selectPub) {
        const prevVal = periodoSelecionadoPublico || 'atual';
        selectPub.innerHTML = opcoesHTML;
        const opcoesValidas = Array.from(selectPub.options).map(o => o.value);
        periodoSelecionadoPublico = opcoesValidas.includes(prevVal) ? prevVal : 'atual';
        selectPub.value = periodoSelecionadoPublico;
    }

    if (selectExcel) {
        const prevExcel = selectExcel.value || 'atual';
        selectExcel.innerHTML = opcoesHTML;
        const opcoesValidasEx = Array.from(selectExcel.options).map(o => o.value);
        selectExcel.value = opcoesValidasEx.includes(prevExcel) ? prevExcel : 'atual';
    }

    atualizarLabelPeriodoPublico();
}

function atualizarLabelPeriodoPublico() {
    const labelPub = document.getElementById('labelPeriodoAtivoPublico');
    if (!labelPub) return;
    const periodos = obterPeriodosOrdenados();
    if (periodos.length === 0) {
        labelPub.textContent = 'Período: Geral (Todos os registros)';
        return;
    }

    if (periodoSelecionadoPublico === 'todos') {
        labelPub.textContent = 'Visualizando: Todos os Períodos (Geral)';
    } else if (periodoSelecionadoPublico === 'anterior') {
        labelPub.textContent = `Visualizando: Período Anterior (antes de ${formatarISOParaBR(periodos[0].dataInicioISO)})`;
    } else if (periodoSelecionadoPublico === 'atual') {
        const ativo = periodos[periodos.length - 1];
        labelPub.textContent = `Período Atual: ${ativo.nome} (desde ${formatarISOParaBR(ativo.dataInicioISO)})`;
    } else {
        const p = periodos.find(item => item.id === periodoSelecionadoPublico);
        if (p) {
            labelPub.textContent = `Período Histórico: ${p.nome} (início em ${formatarISOParaBR(p.dataInicioISO)})`;
        }
    }
}

function aoMudarPeriodoPublico() {
    const selectPub = document.getElementById('seletorPeriodoPublico');
    periodoSelecionadoPublico = selectPub ? selectPub.value : 'atual';
    atualizarLabelPeriodoPublico();
    atualizarSelectFiltroDatas();
    atualizarTabelaPrincipal();
    atualizarPlacaresDeHoras();
}

function atualizarListaPeriodosAdmin() {
    const container = document.getElementById('listaPeriodosAdmin');
    if (!container) return;
    const periodos = obterPeriodosOrdenados();

    if (periodos.length === 0) {
        container.innerHTML = `<div style="font-size: 12px; color: var(--text-muted); font-style: italic; margin-top: 8px;">Nenhum período marcado ainda. Todos os registros estão sendo exibidos juntos.</div>`;
        return;
    }

    container.innerHTML = '';
    [...periodos].reverse().forEach((p, idxRev) => {
        const ehAtual = (idxRev === 0);
        const idxOriginal = periodos.findIndex(item => item.id === p.id);
        const pProximo = periodos[idxOriginal + 1] || null;
        const regsNoPeriodo = filtrarRegistrosPorPeriodo(registros, p.id);

        const div = document.createElement('div');
        div.className = `item-periodo-admin ${ehAtual ? 'ativo' : ''}`;

        const textoFim = pProximo ? `até ${formatarISOParaBR(pProximo.dataInicioISO)}` : 'até o momento';
        const badgeHtml = ehAtual ? `<span class="badge-periodo-atual">Ativo</span>` : '';

        const infoDiv = document.createElement('div');
        infoDiv.innerHTML = `
            <strong style="color: #fff;">${escaparHTML(p.nome)}</strong>${badgeHtml}<br>
            <span style="font-size: 11px; color: var(--text-secondary);">Início: ${formatarISOParaBR(p.dataInicioISO)} (${textoFim}) • <strong>${regsNoPeriodo.length}</strong> registro(s)</span>
        `;
        div.appendChild(infoDiv);

        const btnDel = document.createElement('button');
        btnDel.className = 'btn-del';
        btnDel.textContent = '🗑️';
        btnDel.title = 'Remover apenas este marco de período (não apaga registros)';
        btnDel.onclick = () => removerPeriodo(p.id, p.nome);
        div.appendChild(btnDel);

        container.appendChild(div);
    });
}

function iniciarNovoPeriodo() {
    const inputNome = document.getElementById('nomeNovoPeriodoAdmin');
    const inputData = document.getElementById('dataNovoPeriodoAdmin');
    const nome = normalizarNome(inputNome.value);
    const dataISO = inputData.value || obterHojeISO();

    if (!nome) {
        return alert('⚠️ Digite um nome para o novo período (ex: Férias 2026.2 ou Semestre 2027.1).');
    }

    const hojeISO = obterHojeISO();
    const timestampInicio = (dataISO === hojeISO)
        ? Date.now()
        : new Date(dataISO + 'T00:00:00-03:00').getTime();

    if (!confirm(`Deseja iniciar o período "${nome}" a partir de ${formatarISOParaBR(dataISO)}?\n\nOs registros anteriores continuarão salvos no histórico.`)) {
        return;
    }

    dbPeriodos.push({
        nome: nome,
        dataInicioISO: dataISO,
        dataCriacaoISO: hojeISO,
        timestampInicio: timestampInicio,
        criadoEm: Date.now()
    }).then(() => {
        inputNome.value = '';
        inputData.value = obterHojeISO();
        periodoSelecionadoPublico = 'atual';
        alert(`✅ Período "${nome}" iniciado com sucesso!`);
    }).catch(err => alert('❌ Erro de permissão ao salvar período: ' + err.message));
}

function removerPeriodo(id, nome) {
    if (confirm(`Deseja remover o marco do período "${nome}"?\n\nFique tranquilo: nenhum registro de ponto será apagado.`)) {
        dbPeriodos.child(id).remove().catch(err => alert('❌ Erro ao remover período: ' + err.message));
    }
}

// ==========================================
// SEÇÕES MINIMIZÁVEIS DO ADMIN
// ==========================================
function toggleSecaoAdmin(idSecao) {
    const sec = document.getElementById(idSecao);
    if (!sec) return;
    sec.classList.toggle('fechada');
    if (idSecao === 'secAdminHistorico' && !sec.classList.contains('fechada')) {
        atualizarTabelaAdmin();
    }
    if (idSecao === 'secAdminRendimento' && !sec.classList.contains('fechada')) {
        atualizarRendimentoIndividual();
    }
    if (idSecao === 'secAdminArquivados' && !sec.classList.contains('fechada')) {
        atualizarTabelaArquivados();
    }
}

function alternarTodasSecoesAdmin(fechar) {
    document.querySelectorAll('#painelAdmin .admin-secao').forEach(sec => {
        if (fechar) {
            sec.classList.add('fechada');
        } else {
            sec.classList.remove('fechada');
        }
    });
    if (!fechar) {
        atualizarTabelaAdmin();
        atualizarRendimentoIndividual();
        atualizarTabelaArquivados();
    }
}

function normalizarNome(str) {
    return (str || '').trim().replace(/\s+/g, ' ');
}

function padronizarEquipe(eq) {
    const limpa = normalizarNome(eq);
    if (limpa === 'Equipa de Extensão') return 'Equipe de Extensão';
    if (limpa === 'Equipa de Pesquisa') return 'Equipe de Pesquisa';
    return limpa;
}

function normalizarVinculo(vinculo, equipe) {
    const v = String(vinculo || '').trim().toLowerCase();
    if (v === 'voluntario' || v === 'voluntário') return 'voluntario';
    if (v === 'bolsista') return 'bolsista';
    if (padronizarEquipe(equipe) === 'Visitantes e Outros') return 'voluntario';
    return 'bolsista';
}

function formatarDuracaoLegivel(minutos) {
    const m = Number(minutos) || 30;
    if (m === 60) return '1 hora';
    if (m % 60 === 0) return `${m / 60} horas`;
    return `${m} minutos`;
}

function formatarDistanciaLegivel(metros) {
    const m = Math.round(metros);
    if (m >= 1000) {
        return `${m.toLocaleString('pt-BR')} metros (${(m / 1000).toFixed(2).replace('.', ',')} km)`;
    }
    return `${m} metros`;
}

function subtrairMinutosDeHora(horaStr, minutosParaSubtrair) {
    const partes = (horaStr || '00:00:00').split(':').map(Number);
    const h = partes[0] || 0;
    const m = partes[1] || 0;
    const s = partes[2] || 0;

    let totalSegundos = (h * 3600) + (m * 60) + s - ((Number(minutosParaSubtrair) || 30) * 60);
    totalSegundos = ((totalSegundos % 86400) + 86400) % 86400;

    const novaH = Math.floor(totalSegundos / 3600);
    const novoM = Math.floor((totalSegundos % 3600) / 60);
    const novoS = totalSegundos % 60;

    return `${String(novaH).padStart(2, '0')}:${String(novoM).padStart(2, '0')}:${String(novoS).padStart(2, '0')}`;
}

function calcularDistancia(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const p1 = lat1 * Math.PI / 180;
    const p2 = lat2 * Math.PI / 180;
    const deltaP = (lat2 - lat1) * Math.PI / 180;
    const deltaLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(deltaP / 2) * Math.sin(deltaP / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

const funcionariosPadrao = [
    { nome: "Maria Stefany Oliveira Costa", equipe: "Equipe de Extensão", vinculo: "bolsista", arquivado: false },
    { nome: "Leandro Gabriel Pimenta Dias Costa", equipe: "Equipe de Extensão", vinculo: "bolsista", arquivado: false },
    { nome: "Beatriz Trindade da Silva", equipe: "Equipe de Extensão", vinculo: "bolsista", arquivado: false },
    { nome: "João Henrique dos Santos Monteles", equipe: "Equipe de Extensão", vinculo: "bolsista", arquivado: false },
    { nome: "Maycon Silva de Araújo", equipe: "Equipe de Extensão", vinculo: "bolsista", arquivado: false },
    { nome: "Ronaldy Antônio Azevedo Souza", equipe: "Equipe de Extensão", vinculo: "bolsista", arquivado: false },
    { nome: "Ana Beatriz Barros Rodrigues", equipe: "Equipe de Extensão", vinculo: "bolsista", arquivado: false },
    { nome: "Marcos Vinicius Costa Araújo", equipe: "Equipe de Extensão", vinculo: "bolsista", arquivado: false },
    { nome: "Glauberson Victor Melo Portugal Parada", equipe: "Equipe de Pesquisa", vinculo: "bolsista", arquivado: false },
    { nome: "Cristiane Anne Araujo Silva Machado", equipe: "Equipe de Pesquisa", vinculo: "bolsista", arquivado: false },
    { nome: "Maria Madalena Lima Nascimento", equipe: "Equipe de Pesquisa", vinculo: "bolsista", arquivado: false },
    { nome: "Claudiane Ribeiro Pinto", equipe: "Equipe de Pesquisa", vinculo: "bolsista", arquivado: false },
    { nome: "André Felipe Leis Campos", equipe: "Equipe de Pesquisa", vinculo: "bolsista", arquivado: false },
    { nome: "Cristian", equipe: "Equipe de Pesquisa", vinculo: "bolsista", arquivado: false },
    { nome: "Katheryne", equipe: "Equipe de Pesquisa", vinculo: "bolsista", arquivado: false },
    { nome: "Visitante", equipe: "Visitantes e Outros", vinculo: "voluntario", arquivado: false }
];

dbConfig.on('value', (snapshot) => {
    const conf = snapshot.val();
    if (conf) {
        if (conf.senhaPonto) SENHA_PONTO_ATUAL = conf.senhaPonto;
        if (conf.dicaSenha) DICA_SENHA_ATUAL = conf.dicaSenha;
        if (conf.minutosEsquecimento) MINUTOS_ESQUECIMENTO_ATUAL = Number(conf.minutosEsquecimento) || 30;
        if (conf.raioMetros) RAIO_PERMITIDO_ATUAL = Number(conf.raioMetros) || 800;

        document.getElementById('novaSenhaPontoAdmin').value = SENHA_PONTO_ATUAL;
        document.getElementById('novaDicaSenhaAdmin').value = DICA_SENHA_ATUAL;
        document.getElementById('selectMinutosEsquecimento').value = String(MINUTOS_ESQUECIMENTO_ATUAL);
        document.getElementById('inputRaioMetrosAdmin').value = RAIO_PERMITIDO_ATUAL;
        document.getElementById('senhaPonto').placeholder = DICA_SENHA_ATUAL;

        const inputSenhaEv = document.getElementById('senhaEventoInput');
        if (inputSenhaEv) inputSenhaEv.placeholder = DICA_SENHA_ATUAL;

        const badgeRaio = document.getElementById('badgeRaioAdmin');
        if (badgeRaio) badgeRaio.textContent = `Raio: ${RAIO_PERMITIDO_ATUAL}m`;
        const badgeTempo = document.getElementById('badgeTempoEsquecimentoAdmin');
        if (badgeTempo) badgeTempo.textContent = `Esquecimento: ${formatarDuracaoLegivel(MINUTOS_ESQUECIMENTO_ATUAL)}`;
    } else if (ehAdminAutenticado()) {
        dbConfig.set({
            senhaPonto: SENHA_PONTO_ATUAL,
            dicaSenha: DICA_SENHA_ATUAL,
            minutosEsquecimento: MINUTOS_ESQUECIMENTO_ATUAL,
            raioMetros: RAIO_PERMITIDO_ATUAL
        });
    }
    restaurarSessaoEvento();
});

dbPeriodos.on('value', (snapshot) => {
    const data = snapshot.val();
    listaPeriodos = [];
    if (data) {
        for (let id in data) {
            if (data[id] && data[id].nome) {
                listaPeriodos.push({ id: id, ...data[id] });
            }
        }
    }
    atualizarSeletoresDePeriodo();
    atualizarListaPeriodosAdmin();
    atualizarSelectFiltroDatas();
    atualizarTabelaPrincipal();
    atualizarPlacaresDeHoras();
});

dbCategorias.on('value', (snapshot) => {
    const data = snapshot.val();
    if (!data) {
        if (ehAdminAutenticado()) {
            categoriasPadrao.forEach(cat => dbCategorias.push({ nome: cat }));
        }
        return;
    }
    listaCategorias = [];
    for (let id in data) {
        if (data[id] && data[id].nome) {
            const nomeOriginal = normalizarNome(data[id].nome);
            const nomePadronizado = padronizarEquipe(nomeOriginal);
            if (nomePadronizado !== nomeOriginal && ehAdminAutenticado()) {
                dbCategorias.child(id).update({ nome: nomePadronizado });
            }
            listaCategorias.push({ id: id, nome: nomePadronizado });
        }
    }
    atualizarSelectCategorias();
    atualizarListaCategoriasAdmin();
    atualizarTabelaGerirPessoas();
    atualizarPlacaresDeHoras();
});

dbFuncionarios.on('value', (snapshot) => {
    const data = snapshot.val();
    if (!data) {
        if (ehAdminAutenticado()) {
            funcionariosPadrao.forEach(f => dbFuncionarios.push(f));
        }
        return;
    }
    listaFuncionarios = [];
    for (let id in data) {
        const eqOriginal = normalizarNome(data[id].equipe);
        const eqPadronizada = padronizarEquipe(eqOriginal);
        if (eqPadronizada !== eqOriginal && ehAdminAutenticado()) {
            dbFuncionarios.child(id).update({ equipe: eqPadronizada });
        }
        listaFuncionarios.push({
            id: id,
            nome: normalizarNome(data[id].nome),
            equipe: eqPadronizada,
            vinculo: normalizarVinculo(data[id].vinculo, eqPadronizada),
            arquivado: !!data[id].arquivado
        });
    }
    const qtdAtivos = listaFuncionarios.filter(f => !f.arquivado).length;
    const qtdArquivados = listaFuncionarios.filter(f => f.arquivado).length;

    const badgePessoas = document.getElementById('badgeQtdPessoas');
    if (badgePessoas) badgePessoas.textContent = `${qtdAtivos} ativos`;

    const badgeArquivados = document.getElementById('badgeQtdArquivados');
    if (badgeArquivados) badgeArquivados.textContent = `${qtdArquivados} arquivados`;

    atualizarDropdowns();
    aplicarParametroNomeURL();
    atualizarListaCategoriasAdmin();
    atualizarTabelaPrincipal();
    atualizarPlacaresDeHoras();
    if (document.getElementById('painelAdmin').style.display === 'block') {
        atualizarRendimentoIndividual();
    }
});

dbRegistros.on('value', (snapshot) => {
    const data = snapshot.val();
    registros = [];
    if (data) {
        for (let id in data) {
            const reg = { id: id, ...data[id] };
            if (reg.equipe) {
                const eqPadronizada = padronizarEquipe(reg.equipe);
                if (eqPadronizada !== normalizarNome(reg.equipe) && ehAdminAutenticado()) {
                    dbRegistros.child(id).update({ equipe: eqPadronizada });
                    reg.equipe = eqPadronizada;
                }
            }
            registros.push(reg);
        }
    }
    const badgeReg = document.getElementById('badgeQtdRegistros');
    if (badgeReg) badgeReg.textContent = `${registros.length} registros`;

    atualizarSeletoresDePeriodo();
    atualizarListaPeriodosAdmin();
    atualizarSelectFiltroDatas();
    atualizarTabelaPrincipal();
    atualizarPlacaresDeHoras();
    atualizarDropdowns();
    verificarPendenciaSaidaAnterior();
    if (document.getElementById('painelAdmin').style.display === 'block') {
        atualizarTabelaAdmin();
        atualizarRendimentoIndividual();
    }
});

dbEventosConfig.on('value', (snapshot) => {
    const data = snapshot.val();
    if (data) {
        configEventoAtual = {
            titulo: data.titulo || 'Credenciamento de Eventos HOLOC',
            subtitulo: data.subtitulo || 'Recepção e Controle de Presença (Sem restrição de GPS)',
            arteUrl: data.arteUrl || ''
        };
    }
    aplicarVisualConfigEvento();
});

dbEventosParticipantes.on('value', (snapshot) => {
    const data = snapshot.val();
    listaParticipantesEvento = [];
    if (data) {
        for (const id in data) {
            if (data[id] && data[id].nome) {
                listaParticipantesEvento.push({ id, ...data[id] });
            }
        }
    }
    renderizarListaEvento();
});

// ==========================================
// NAVEGAÇÃO ENTRE ABAS PRINCIPAIS (PONTO / EVENTOS)
// ==========================================
function alternarAbaPrincipal(aba) {
    const abaPonto = document.getElementById('conteudoAbaPonto');
    const abaEventos = document.getElementById('conteudoAbaEventos');
    const btnPonto = document.getElementById('tabBtnPonto');
    const btnEventos = document.getElementById('tabBtnEventos');

    if (!abaPonto || !abaEventos) return;

    if (aba === 'eventos') {
        abaPonto.style.display = 'none';
        abaEventos.style.display = 'block';
        if (btnPonto) btnPonto.classList.remove('ativa');
        if (btnEventos) btnEventos.classList.add('ativa');
        restaurarSessaoEvento();
        renderizarListaEvento();
    } else {
        abaEventos.style.display = 'none';
        abaPonto.style.display = 'block';
        if (btnEventos) btnEventos.classList.remove('ativa');
        if (btnPonto) btnPonto.classList.add('ativa');
    }
}

// ==========================================
// CONTROLE DO SELETOR LADO A LADO + MOVIMENTO DAS LISTAS LATERAIS
// ==========================================
function toggleDropdownNome() {
    const painel = document.getElementById('painelDropdownNome');
    const trigger = document.getElementById('triggerNomeFuncionario');
    const layout = document.getElementById('layoutPrincipal');
    if (!painel || !trigger) return;

    const vaiAbrir = !painel.classList.contains('aberto');
    if (vaiAbrir) {
        painel.classList.add('aberto');
        trigger.classList.add('aberto');
        if (layout) layout.classList.add('seletor-aberto');
        trigger.setAttribute('aria-expanded', 'true');
        const inputFiltro = document.getElementById('filtroDropdownNome');
        if (inputFiltro) {
            inputFiltro.value = '';
            filtrarOpcoesDropdownNome();
        }
    } else {
        fecharDropdownNome();
    }
}

function fecharDropdownNome() {
    const painel = document.getElementById('painelDropdownNome');
    const trigger = document.getElementById('triggerNomeFuncionario');
    const layout = document.getElementById('layoutPrincipal');
    if (painel) painel.classList.remove('aberto');
    if (layout) layout.classList.remove('seletor-aberto');
    if (trigger) {
        trigger.classList.remove('aberto');
        trigger.setAttribute('aria-expanded', 'false');
    }
}

document.addEventListener('click', (e) => {
    const wrapper = document.getElementById('seletorNomeWrapper');
    if (wrapper && !wrapper.contains(e.target)) {
        fecharDropdownNome();
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        fecharDropdownNome();
    }
});

function filtrarOpcoesDropdownNome() {
    const inputFiltro = document.getElementById('filtroDropdownNome');
    const termo = normalizarNome(inputFiltro ? inputFiltro.value : '').toLowerCase();

    document.querySelectorAll('#painelDropdownNome .opcao-nome-btn').forEach(btn => {
        const nomeBtn = (btn.dataset.nome || '').toLowerCase();
        btn.style.display = (!termo || nomeBtn.includes(termo)) ? '' : 'none';
    });
}

function selecionarNomePrincipal(nome) {
    const nomeLimpo = normalizarNome(nome);
    const inputHidden = document.getElementById('nomeFuncionario');
    const textoEl = document.getElementById('textoNomeSelecionado');
    const tagEl = document.getElementById('tagEquipeSelecionada');

    if (inputHidden) inputHidden.value = nomeLimpo;

    if (!nomeLimpo) {
        if (textoEl) {
            textoEl.textContent = '-- Selecione o seu nome na lista --';
            textoEl.className = 'seletor-nome-texto placeholder';
        }
        if (tagEl) {
            tagEl.style.display = 'none';
            tagEl.textContent = '';
        }
    } else {
        const eq = descobrirEquipe(nomeLimpo) || 'Visitantes e Outros';
        if (textoEl) {
            textoEl.textContent = nomeLimpo;
            if (eq === 'Equipe de Extensão') {
                textoEl.className = 'seletor-nome-texto cor-extensao';
            } else if (eq === 'Equipe de Pesquisa') {
                textoEl.className = 'seletor-nome-texto cor-pesquisa';
            } else {
                textoEl.className = 'seletor-nome-texto cor-outros';
            }
        }
        if (tagEl) {
            tagEl.style.display = 'inline-block';
            if (eq === 'Equipe de Extensão') {
                tagEl.textContent = 'Extensão';
                tagEl.className = 'seletor-nome-tag-equipe tag-extensao';
            } else if (eq === 'Equipe de Pesquisa') {
                tagEl.textContent = 'Pesquisa';
                tagEl.className = 'seletor-nome-tag-equipe tag-pesquisa';
            } else {
                tagEl.textContent = eq;
                tagEl.className = 'seletor-nome-tag-equipe tag-outros';
            }
        }
    }

    document.querySelectorAll('#painelDropdownNome .opcao-nome-btn').forEach(btn => {
        btn.classList.toggle('selecionado', normalizarNome(btn.dataset.nome) === nomeLimpo && nomeLimpo !== '');
    });

    fecharDropdownNome();
    verificarPendenciaSaidaAnterior();
}

// ==========================================
// CONTROLE DO BOTÃO EXPANSÍVEL E FILTROS DO HISTÓRICO
// ==========================================
function toggleHistoricoPublico() {
    const btn = document.getElementById('btnToggleHistorico');
    const box = document.getElementById('containerHistoricoPublico');
    if (!btn || !box) return;

    const vaiAbrir = !box.classList.contains('aberto');
    box.classList.toggle('aberto', vaiAbrir);
    btn.classList.toggle('aberto', vaiAbrir);
    btn.setAttribute('aria-expanded', vaiAbrir ? 'true' : 'false');
}

function aoMudarDiaEspecificoHistorico() {
    const diaEsp = document.getElementById('filtroDataHistorico').value;
    if (diaEsp !== 'todos') {
        document.getElementById('filtroDataInicio').value = '';
        document.getElementById('filtroDataFim').value = '';
    }
    atualizarTabelaPrincipal();
}

function aoMudarIntervaloHistorico() {
    const ini = document.getElementById('filtroDataInicio').value;
    const fim = document.getElementById('filtroDataFim').value;
    if (ini || fim) {
        document.getElementById('filtroDataHistorico').value = 'todos';
    }
    atualizarTabelaPrincipal();
}

function limparFiltrosHistorico() {
    document.getElementById('buscaNome').value = '';
    document.getElementById('filtroDataHistorico').value = 'todos';
    document.getElementById('filtroDataInicio').value = '';
    document.getElementById('filtroDataFim').value = '';
    atualizarTabelaPrincipal();
}

// ==========================================
// AUTO-SELEÇÃO VIA URL (?nome=... / ?aba=eventos) DA IA DO HOLOC
// ==========================================
function aplicarParametroNomeURL() {
    if (urlNomeAplicado || listaFuncionarios.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const nomeParam = normalizarNome(params.get('nome'));
    if (!nomeParam) {
        urlNomeAplicado = true;
        return;
    }
    const alvoLower = nomeParam.toLowerCase();
    const encontrado = listaFuncionarios.find(f => !f.arquivado && normalizarNome(f.nome).toLowerCase() === alvoLower)
        || listaFuncionarios.find(f => !f.arquivado && normalizarNome(f.nome).toLowerCase().includes(alvoLower));

    if (encontrado) {
        selecionarNomePrincipal(normalizarNome(encontrado.nome));
    }
    urlNomeAplicado = true;
}

(function verificarParametroAbaURL() {
    const params = new URLSearchParams(window.location.search);
    if ((params.get('aba') || '').toLowerCase() === 'eventos') {
        alternarAbaPrincipal('eventos');
    }
})();

// ==========================================
// PRESENÇA AO VIVO & LEMBRETE DE SAÍDA PENDENTE
// ==========================================
function obterPresentesAgoraSet() {
    const hojeFormatado = obterHojeFormatado();
    const presentes = new Set();
    registros.forEach(r => {
        if (
            r.data === hojeFormatado &&
            r.entrada && r.entrada !== '--' &&
            (!r.saida || r.saida === '--')
        ) {
            presentes.add(normalizarNome(r.nome));
        }
    });
    return presentes;
}

function atualizarIndicadorPresencaHeader(presentesSet) {
    const badge = document.getElementById('badgePresentesAgora');
    const dot = document.getElementById('dotPresencaHeader');
    const texto = document.getElementById('textoPresentesAgora');
    if (!badge || !dot || !texto) return;

    const qtd = presentesSet.size;
    if (qtd === 0) {
        texto.textContent = '0 no HOLOC agora';
        dot.style.backgroundColor = '#64748b';
        dot.style.boxShadow = 'none';
        dot.style.animation = 'none';
        badge.title = 'Ninguém com entrada em aberto hoje no momento';
    } else {
        const nomes = Array.from(presentesSet).map(abreviarNome).join(', ');
        texto.textContent = `${qtd} ${qtd === 1 ? 'pessoa' : 'pessoas'} no HOLOC agora`;
        dot.style.backgroundColor = '#22c55e';
        dot.style.boxShadow = '0 0 8px rgba(34, 197, 94, 0.8)';
        dot.style.animation = 'pulsePresence 2s infinite';
        badge.title = `Presentes agora: ${nomes}`;
    }
}

function verificarPendenciaSaidaAnterior() {
    const inputNome = document.getElementById('nomeFuncionario');
    const box = document.getElementById('avisoSaidaPendente');
    const texto = document.getElementById('textoSaidaPendente');
    if (!inputNome || !box || !texto) return;

    const nomeSel = normalizarNome(inputNome.value);
    if (!nomeSel) {
        box.style.display = 'none';
        return;
    }

    const hojeFormatado = obterHojeFormatado();
    const pendente = [...registros].reverse().find(r =>
        normalizarNome(r.nome) === nomeSel &&
        r.data && r.data !== hojeFormatado &&
        r.entrada && r.entrada !== '--' &&
        (!r.saida || r.saida === '--')
    );

    if (pendente) {
        texto.innerHTML = `<strong>Lembrete:</strong> Você possui uma entrada em aberto no dia <strong>${escaparHTML(pendente.data)}</strong> (às ${escaparHTML(pendente.entrada)}) sem horário de saída. Avise a administração para ajustar, mas você pode registrar seu ponto de hoje normalmente.`;
        box.style.display = 'flex';
    } else {
        box.style.display = 'none';
    }
}

function obterTodasCategorias() {
    const setCats = new Set(categoriasPadrao);
    listaCategorias.forEach(c => { if (c.nome) setCats.add(padronizarEquipe(c.nome)); });
    listaFuncionarios.forEach(f => { if (f.equipe) setCats.add(padronizarEquipe(f.equipe)); });
    return Array.from(setCats);
}

function atualizarSelectCategorias() {
    const selectNovaPessoa = document.getElementById('novaEquipaPessoa');
    const selectFiltroRend = document.getElementById('filtroEquipeRendimento');
    const cats = obterTodasCategorias();

    if (selectNovaPessoa) {
        const valorAtual = selectNovaPessoa.value;
        selectNovaPessoa.innerHTML = cats.map(c => `<option value="${escaparHTML(c)}">${escaparHTML(c)}</option>`).join('');
        if (cats.includes(valorAtual)) selectNovaPessoa.value = valorAtual;
    }

    if (selectFiltroRend) {
        const valorRend = selectFiltroRend.value;
        const catsValidas = cats.filter(c => c !== 'Visitantes e Outros');
        selectFiltroRend.innerHTML = `<option value="todas">Todas as Equipes</option>` +
            catsValidas.map(c => `<option value="${escaparHTML(c)}">${escaparHTML(c)}</option>`).join('');
        if (valorRend === 'todas' || catsValidas.includes(valorRend)) {
            selectFiltroRend.value = valorRend;
        }
    }
}

function atualizarListaCategoriasAdmin() {
    const container = document.getElementById('listaCategoriasAdmin');
    const todas = obterTodasCategorias();
    const badgeCats = document.getElementById('badgeQtdCategorias');
    if (badgeCats) badgeCats.textContent = `${todas.length} categorias`;

    if (!container) return;
    container.innerHTML = '';

    todas.forEach(nomeCat => {
        const regCat = listaCategorias.find(c => padronizarEquipe(c.nome) === nomeCat);
        const podeExcluir = regCat && !categoriasPadrao.includes(nomeCat);
        const qtdPessoas = listaFuncionarios.filter(f => !f.arquivado && padronizarEquipe(f.equipe) === nomeCat).length;

        const div = document.createElement('div');
        div.className = 'tag-cat';

        const spanNome = document.createElement('span');
        spanNome.textContent = nomeCat;
        div.appendChild(spanNome);

        const spanQtd = document.createElement('span');
        spanQtd.className = 'badge-qtd';
        spanQtd.textContent = qtdPessoas;
        spanQtd.title = `${qtdPessoas} pessoa(s) ativa(s) nesta categoria`;
        div.appendChild(spanQtd);

        if (podeExcluir) {
            const btnDel = document.createElement('button');
            btnDel.textContent = '✕';
            btnDel.title = 'Remover categoria';
            btnDel.onclick = () => removerCategoria(regCat.id, nomeCat);
            div.appendChild(btnDel);
        }

        container.appendChild(div);
    });
}

function adicionarNovaCategoria() {
    const input = document.getElementById('novaCategoriaNome');
    const nomeCat = padronizarEquipe(input.value);
    if (!nomeCat) return alert('Digite o nome da nova categoria.');
    const existe = obterTodasCategorias().some(c => c.toLowerCase() === nomeCat.toLowerCase());
    if (existe) return alert('Essa categoria já existe!');
    dbCategorias.push({ nome: nomeCat })
        .then(() => {
            input.value = '';
            alert(`✅ Categoria "${nomeCat}" criada com sucesso!`);
        })
        .catch(err => alert('❌ Erro de permissão ao criar categoria: ' + err.message));
}

function removerCategoria(id, nomeCat) {
    const emUso = listaFuncionarios.some(f => padronizarEquipe(f.equipe) === nomeCat);
    if (emUso) {
        return alert(`⚠️ Existem pessoas vinculadas à categoria "${nomeCat}". Mude-as de categoria antes de excluir.`);
    }
    if (confirm(`Deseja remover a categoria "${nomeCat}"?`)) {
        dbCategorias.child(id).remove().catch(err => alert('❌ Erro ao remover categoria: ' + err.message));
    }
}

function editarNomePessoa(idPessoa, nomeAntigo, inputEl) {
    const novoNome = normalizarNome(inputEl.value);
    inputEl.value = novoNome;
    if (!novoNome) {
        inputEl.value = nomeAntigo;
        return alert('⚠️ O nome não pode ficar em branco!');
    }
    if (novoNome === normalizarNome(nomeAntigo)) return;

    const duplicado = listaFuncionarios.some(p => p.id !== idPessoa && normalizarNome(p.nome).toLowerCase() === novoNome.toLowerCase());
    if (duplicado) {
        inputEl.value = nomeAntigo;
        return alert('⚠️ Já existe outra pessoa com esse nome na lista!');
    }

    dbFuncionarios.child(idPessoa).update({ nome: novoNome });

    registros.forEach(r => {
        if (normalizarNome(r.nome) === normalizarNome(nomeAntigo)) {
            dbRegistros.child(r.id).update({ nome: novoNome });
        }
    });

    alert(`✅ Nome atualizado para "${novoNome}"!`);
}

function alterarCategoriaPessoa(idPessoa, nomePessoa, novaEquipe) {
    const equipeLimpa = padronizarEquipe(novaEquipe);
    dbFuncionarios.child(idPessoa).update({ equipe: equipeLimpa });

    registros.forEach(r => {
        if (normalizarNome(r.nome) === normalizarNome(nomePessoa) && padronizarEquipe(r.equipe) !== equipeLimpa) {
            dbRegistros.child(r.id).update({ equipe: equipeLimpa });
        }
    });
}

function alterarVinculoPessoa(idPessoa, novoVinculo) {
    const vincLimpo = (novoVinculo === 'voluntario') ? 'voluntario' : 'bolsista';
    dbFuncionarios.child(idPessoa).update({ vinculo: vincLimpo })
        .catch(err => alert('❌ Erro ao atualizar vínculo: ' + err.message));
}

function alternarArquivoPessoa(idPessoa, nomePessoa, estadoAtualArquivado) {
    const novoEstado = !estadoAtualArquivado;
    const acaoTxt = novoEstado ? 'arquivar' : 'reativar';
    if (!confirm(`Deseja ${acaoTxt} ${nomePessoa}?\n\n${novoEstado ? 'A pessoa deixará de aparecer nas listas e no seletor da tela inicial, mas todo o histórico e horas anteriores permanecem preservados.' : 'A pessoa voltará a aparecer na lista diária de chamada e nos placares da tela inicial.'}`)) {
        return;
    }
    dbFuncionarios.child(idPessoa).update({ arquivado: novoEstado })
        .catch(err => alert('❌ Erro ao atualizar status: ' + err.message));
}

function atualizarSelectFiltroDatas() {
    const selectFiltro = document.getElementById('filtroDataHistorico');
    const valorAtual = selectFiltro.value;
    const regsPeriodo = filtrarRegistrosPorPeriodo(registros, periodoSelecionadoPublico);

    const datasSet = new Set();
    regsPeriodo.forEach(r => { if (r.data) datasSet.add(r.data); });

    let html = '<option value="todos">Todos os Dias</option>';
    Array.from(datasSet).reverse().forEach(d => {
        html += `<option value="${escaparHTML(d)}">${escaparHTML(d)}</option>`;
    });

    selectFiltro.innerHTML = html;
    selectFiltro.value = datasSet.has(valorAtual) ? valorAtual : 'todos';
}

function abreviarNome(nomeCompleto) {
    const partes = normalizarNome(nomeCompleto).split(' ');
    if (partes.length === 1) return partes[0];
    return `${partes[0]} ${partes[partes.length - 1]}`;
}

function calcularMinutos(entrada, saida) {
    if (!entrada || !saida || entrada === '--' || saida === '--') return 0;
    const [h1, m1] = entrada.split(':').map(Number);
    const [h2, m2] = saida.split(':').map(Number);
    const minEntrada = (h1 * 60) + (m1 || 0);
    const minSaida = (h2 * 60) + (m2 || 0);
    let diff = minSaida - minEntrada;
    if (diff < 0) diff += 24 * 60;
    return diff;
}

function calcularMinutosManhaTarde(entrada, saida) {
    if (!entrada || !saida || entrada === '--' || saida === '--') {
        return { manha: 0, tarde: 0 };
    }
    const [h1, m1] = entrada.split(':').map(Number);
    const [h2, m2] = saida.split(':').map(Number);
    const minEnt = (h1 * 60) + (m1 || 0);
    const minSai = (h2 * 60) + (m2 || 0);
    const MEIO_DIA = 12 * 60;
    const FIM_DIA = 24 * 60;

    if (minSai >= minEnt) {
        const manha = Math.max(0, Math.min(minSai, MEIO_DIA) - Math.max(minEnt, 0));
        const tarde = Math.max(0, Math.min(minSai, FIM_DIA) - Math.max(minEnt, MEIO_DIA));
        return { manha, tarde };
    }

    const manha1 = Math.max(0, MEIO_DIA - minEnt);
    const tarde1 = FIM_DIA - Math.max(minEnt, MEIO_DIA);
    const manha2 = Math.min(minSai, MEIO_DIA);
    const tarde2 = Math.max(0, minSai - MEIO_DIA);
    return { manha: manha1 + manha2, tarde: tarde1 + tarde2 };
}

function formatarMinutosParaHoras(totalMinutos) {
    if (totalMinutos === 0) return "0H00M";
    const h = Math.floor(totalMinutos / 60);
    const m = totalMinutos % 60;
    return `${String(h).padStart(2, '0')}H${String(m).padStart(2, '0')}M`;
}

function formatarHorasLimpo(totalMinutos) {
    if (!totalMinutos || totalMinutos <= 0) return '0h';
    const h = Math.floor(totalMinutos / 60);
    const m = totalMinutos % 60;
    if (m === 0) return `${String(h).padStart(2, '0')}h`;
    return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
}

function atualizarPlacaresDeHoras() {
    const ulExt = document.getElementById('listaHorasExtensao');
    const ulPesq = document.getElementById('listaHorasPesquisa');
    const txtDataExt = document.getElementById('dataRangeExtensao');
    const txtDataPesq = document.getElementById('dataRangePesquisa');
    const extrasContainer = document.getElementById('quadrosExtrasContainer');

    if (!ulExt || !ulPesq) return;

    ulExt.innerHTML = '';
    ulPesq.innerHTML = '';
    if (extrasContainer) extrasContainer.innerHTML = '';

    const presentesSet = obterPresentesAgoraSet();
    atualizarIndicadorPresencaHeader(presentesSet);

    const regsPeriodo = filtrarRegistrosPorPeriodo(registros, periodoSelecionadoPublico);

    const datas = regsPeriodo.map(r => r.data).filter(d => d).map(d => {
        const parts = d.split(', ')[1];
        if (!parts) return null;
        const [dia, mes, ano] = parts.split('/');
        return { original: d, dateObj: new Date(ano, mes - 1, dia) };
    }).filter(d => d !== null).sort((a, b) => a.dateObj - b.dateObj);

    let strIntervalo = listaPeriodos.length > 0 && periodoSelecionadoPublico !== 'todos'
        ? "Sem registros neste período"
        : "Sem registros";

    if (datas.length > 0) {
        const primeira = datas[0].original.split(', ')[1];
        const ultima = datas[datas.length - 1].original.split(', ')[1];
        strIntervalo = `De ${primeira} até ${ultima}`;
    }

    if (txtDataExt) txtDataExt.innerText = strIntervalo;
    if (txtDataPesq) txtDataPesq.innerText = strIntervalo;

    const mapasMinutos = {};
    listaFuncionarios.forEach(f => {
        const nomeNorm = normalizarNome(f.nome);
        const eq = padronizarEquipe(f.equipe);
        mapasMinutos[nomeNorm] = {
            equipe: eq,
            vinculo: normalizarVinculo(f.vinculo, eq),
            minutos: 0,
            arquivado: !!f.arquivado
        };
    });

    regsPeriodo.forEach(r => {
        const nomeNorm = normalizarNome(r.nome);
        if (!nomeNorm) return;
        const pessoaCad = listaFuncionarios.find(f => normalizarNome(f.nome) === nomeNorm);
        let eq = (pessoaCad ? padronizarEquipe(pessoaCad.equipe) : null) || padronizarEquipe(r.equipe) || 'Visitantes e Outros';
        let vinc = pessoaCad ? normalizarVinculo(pessoaCad.vinculo, eq) : normalizarVinculo(null, eq);
        const ehArq = pessoaCad ? !!pessoaCad.arquivado : false;
        if (!mapasMinutos[nomeNorm]) {
            mapasMinutos[nomeNorm] = { equipe: eq, vinculo: vinc, minutos: 0, arquivado: ehArq };
        }
        mapasMinutos[nomeNorm].equipe = eq;
        mapasMinutos[nomeNorm].vinculo = vinc;
        mapasMinutos[nomeNorm].arquivado = ehArq;
        mapasMinutos[nomeNorm].minutos += calcularMinutos(r.entrada, r.saida);
    });

    const funcList = Object.keys(mapasMinutos)
        .map(n => ({ nome: n, ...mapasMinutos[n] }))
        .filter(f => !f.arquivado);

    const listExt = funcList.filter(f => f.equipe === 'Equipe de Extensão').sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
    const listPes = funcList.filter(f => f.equipe === 'Equipe de Pesquisa').sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));

    function criarItemPlacar(p, i) {
        const li = document.createElement('li');
        const online = presentesSet.has(p.nome);
        const ehBolsista = (p.vinculo === 'bolsista');
        if (online) li.classList.add('ativo-agora');
        li.title = `${p.nome} • ${ehBolsista ? 'Bolsista' : 'Voluntário'}${online ? ' (Presente no HOLOC agora)' : ''}`;
        li.style.animationDelay = `${i * 0.04}s`;
        const dotHtml = online ? `<span class="dot-online"></span>` : '';
        const bolsistaHtml = ehBolsista ? `<span class="selo-bolsista-ico" title="Bolsista">★</span>` : '';
        li.innerHTML = `<span class="nome-wrap">${dotHtml}<span class="nome">${escaparHTML(abreviarNome(p.nome))}</span>${bolsistaHtml}</span> <span class="horas">${formatarMinutosParaHoras(p.minutos)}</span>`;
        return li;
    }

    if (listExt.length === 0) {
        ulExt.innerHTML = `<li class="vazio" style="justify-content:center;">Nenhum integrante</li>`;
    } else {
        listExt.forEach((p, i) => ulExt.appendChild(criarItemPlacar(p, i)));
    }

    if (listPes.length === 0) {
        ulPesq.innerHTML = `<li class="vazio" style="justify-content:center;">Nenhum integrante</li>`;
    } else {
        listPes.forEach((p, i) => ulPesq.appendChild(criarItemPlacar(p, i)));
    }

    if (extrasContainer) {
        const categoriasExtras = obterTodasCategorias().filter(c =>
            c !== 'Equipe de Extensão' && c !== 'Equipe de Pesquisa' && c !== 'Visitantes e Outros'
        );

        categoriasExtras.forEach(catNome => {
            const membrosCat = funcList
                .filter(f => f.equipe === catNome)
                .sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));

            if (membrosCat.length === 0) return;

            const card = document.createElement('div');
            card.className = 'quadro-lateral quadro-extra';
            card.style.opacity = '1';

            const headerDiv = document.createElement('div');
            headerDiv.className = 'quadro-header';

            const pill = document.createElement('span');
            pill.className = 'badge-equipe-pill';
            pill.textContent = catNome;
            headerDiv.appendChild(pill);

            const sub = document.createElement('div');
            sub.className = 'data-range';
            sub.textContent = strIntervalo;
            headerDiv.appendChild(sub);

            card.appendChild(headerDiv);

            const ul = document.createElement('ul');
            ul.className = 'lista-horas';
            membrosCat.forEach((p, i) => ul.appendChild(criarItemPlacar(p, i)));

            card.appendChild(ul);
            extrasContainer.appendChild(card);
        });
    }
}

function atualizarDropdowns() {
    const inputPrincipal = document.getElementById('nomeFuncionario');
    const selectAdmin = document.getElementById('adminNomeFuncionario');
    const prevPrincipal = normalizarNome(inputPrincipal ? inputPrincipal.value : '');
    const prevAdmin = selectAdmin ? selectAdmin.value : '';

    const listaExtEl = document.getElementById('listaDropdownExtensao');
    const listaPesqEl = document.getElementById('listaDropdownPesquisa');
    const boxOutrosEl = document.getElementById('boxDropdownOutros');
    const listaOutrosEl = document.getElementById('listaDropdownOutros');

    const presentesSet = obterPresentesAgoraSet();

    let htmlAdmin = '<option value="">-- Selecione o integrante --</option>';
    const gruposAtivos = {};
    const gruposTodos = {};

    listaFuncionarios.forEach(f => {
        const eq = padronizarEquipe(f.equipe) || 'Visitantes e Outros';
        const nomeNorm = normalizarNome(f.nome);
        if (!f.arquivado) {
            if (!gruposAtivos[eq]) gruposAtivos[eq] = [];
            gruposAtivos[eq].push(nomeNorm);
        }
        if (!gruposTodos[eq]) gruposTodos[eq] = [];
        gruposTodos[eq].push({ nome: nomeNorm, arquivado: !!f.arquivado });
    });

    for (let eq in gruposAtivos) {
        gruposAtivos[eq].sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));
    }

    function criarBotaoOpcao(nome, classeCor) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `opcao-nome-btn ${classeCor}`;
        btn.dataset.nome = nome;
        if (prevPrincipal === nome) btn.classList.add('selecionado');

        const online = presentesSet.has(nome);
        btn.title = online ? `${nome} (Presente no HOLOC agora)` : nome;

        if (online) {
            const dot = document.createElement('span');
            dot.className = 'dot-online';
            btn.appendChild(dot);
        }

        const spanTxt = document.createElement('span');
        spanTxt.className = 'nome-opt-texto';
        spanTxt.textContent = nome;
        btn.appendChild(spanTxt);

        btn.onclick = () => selecionarNomePrincipal(nome);
        return btn;
    }

    if (listaExtEl) {
        listaExtEl.innerHTML = '';
        const nomesExt = gruposAtivos['Equipe de Extensão'] || [];
        if (nomesExt.length === 0) {
            listaExtEl.innerHTML = '<div class="vazio-coluna-dropdown">Nenhum integrante ativo</div>';
        } else {
            nomesExt.forEach(n => listaExtEl.appendChild(criarBotaoOpcao(n, 'extensao')));
        }
    }

    if (listaPesqEl) {
        listaPesqEl.innerHTML = '';
        const nomesPesq = gruposAtivos['Equipe de Pesquisa'] || [];
        if (nomesPesq.length === 0) {
            listaPesqEl.innerHTML = '<div class="vazio-coluna-dropdown">Nenhum integrante ativo</div>';
        } else {
            nomesPesq.forEach(n => listaPesqEl.appendChild(criarBotaoOpcao(n, 'pesquisa')));
        }
    }

    if (boxOutrosEl && listaOutrosEl) {
        listaOutrosEl.innerHTML = '';
        const outrasEquipes = Object.keys(gruposAtivos)
            .filter(eq => eq !== 'Equipe de Extensão' && eq !== 'Equipe de Pesquisa')
            .sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));

        let qtdOutros = 0;
        outrasEquipes.forEach(eq => {
            (gruposAtivos[eq] || []).forEach(n => {
                listaOutrosEl.appendChild(criarBotaoOpcao(n, 'outros'));
                qtdOutros++;
            });
        });

        boxOutrosEl.style.display = qtdOutros > 0 ? 'block' : 'none';
    }

    for (let equipe in gruposTodos) {
        gruposTodos[equipe].sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
        htmlAdmin += `<optgroup label="${escaparHTML(equipe)}">`;
        gruposTodos[equipe].forEach(item => {
            const sufixo = item.arquivado ? ' (Arquivado)' : '';
            htmlAdmin += `<option value="${escaparHTML(item.nome)}">${escaparHTML(item.nome)}${sufixo}</option>`;
        });
        htmlAdmin += `</optgroup>`;
    }

    if (selectAdmin) {
        selectAdmin.innerHTML = htmlAdmin;
        if (prevAdmin) selectAdmin.value = prevAdmin;
    }

    if (prevPrincipal && listaFuncionarios.length > 0) {
        const aindaAtivo = listaFuncionarios.some(f => !f.arquivado && normalizarNome(f.nome) === prevPrincipal);
        selecionarNomePrincipal(aindaAtivo ? prevPrincipal : '');
    }

    atualizarTabelaGerirPessoas();
}

function atualizarTabelaGerirPessoas() {
    const tbody = document.getElementById('tabelaGerirPessoas');
    if (!tbody) return;
    tbody.innerHTML = '';

    const listaAtivos = [...listaFuncionarios]
        .filter(p => !p.arquivado)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
    const cats = obterTodasCategorias();

    if (listaAtivos.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="vazio">Nenhum integrante ativo cadastrado.</td></tr>`;
    } else {
        listaAtivos.forEach(pessoa => {
            const tr = document.createElement('tr');

            const tdNome = document.createElement('td');
            tdNome.style.textAlign = 'left';
            const inputNome = document.createElement('input');
            inputNome.type = 'text';
            inputNome.className = 'input-nome-inline';
            inputNome.value = pessoa.nome;
            inputNome.title = 'Clique para editar o nome';
            inputNome.onchange = () => editarNomePessoa(pessoa.id, pessoa.nome, inputNome);
            inputNome.onkeydown = (e) => { if (e.key === 'Enter') inputNome.blur(); };
            tdNome.appendChild(inputNome);
            tr.appendChild(tdNome);

            const tdCat = document.createElement('td');
            const selectCat = document.createElement('select');
            selectCat.className = 'select-equipe-inline';
            cats.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c;
                opt.textContent = c;
                if (padronizarEquipe(pessoa.equipe) === c) opt.selected = true;
                selectCat.appendChild(opt);
            });
            selectCat.onchange = () => alterarCategoriaPessoa(pessoa.id, pessoa.nome, selectCat.value);
            tdCat.appendChild(selectCat);
            tr.appendChild(tdCat);

            const tdVinc = document.createElement('td');
            const selectVinc = document.createElement('select');
            selectVinc.className = 'select-equipe-inline';
            const vincAtual = normalizarVinculo(pessoa.vinculo, pessoa.equipe);
            selectVinc.innerHTML = `
                <option value="bolsista" ${vincAtual === 'bolsista' ? 'selected' : ''}>★ Bolsista</option>
                <option value="voluntario" ${vincAtual === 'voluntario' ? 'selected' : ''}>Voluntário</option>
            `;
            selectVinc.onchange = () => alterarVinculoPessoa(pessoa.id, selectVinc.value);
            tdVinc.appendChild(selectVinc);
            tr.appendChild(tdVinc);

            const tdAcoes = document.createElement('td');
            tdAcoes.style.whiteSpace = 'nowrap';

            const btnEdit = document.createElement('button');
            btnEdit.className = 'btn-edit';
            btnEdit.textContent = '✏️';
            btnEdit.title = 'Editar Nome';
            btnEdit.onclick = () => { inputNome.focus(); inputNome.select(); };
            tdAcoes.appendChild(btnEdit);

            const btnArq = document.createElement('button');
            btnArq.className = 'btn-archive';
            btnArq.textContent = '📦 Arquivar';
            btnArq.title = 'Mover para a aba Integrantes Arquivados (oculta da chamada sem apagar pontos)';
            btnArq.onclick = () => alternarArquivoPessoa(pessoa.id, pessoa.nome, false);
            tdAcoes.appendChild(btnArq);

            const btnDel = document.createElement('button');
            btnDel.className = 'btn-del';
            btnDel.textContent = '🗑️';
            btnDel.title = 'Remover permanentemente da Lista';
            btnDel.onclick = () => removerPessoa(pessoa.id, pessoa.nome);
            tdAcoes.appendChild(btnDel);

            tr.appendChild(tdAcoes);
            tbody.appendChild(tr);
        });
    }

    atualizarTabelaArquivados();
}

function atualizarTabelaArquivados() {
    const tbody = document.getElementById('tabelaArquivadosAdmin');
    const badgeArq = document.getElementById('badgeQtdArquivados');
    if (!tbody) return;
    tbody.innerHTML = '';

    const listaArq = [...listaFuncionarios]
        .filter(p => p.arquivado)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));

    if (badgeArq) {
        badgeArq.textContent = `${listaArq.length} ${listaArq.length === 1 ? 'arquivado' : 'arquivados'}`;
    }

    if (listaArq.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="vazio">Nenhum integrante arquivado no momento.</td></tr>`;
        return;
    }

    listaArq.forEach(pessoa => {
        const tr = document.createElement('tr');
        const eq = padronizarEquipe(pessoa.equipe);
        const vinc = normalizarVinculo(pessoa.vinculo, eq);

        const tdNome = document.createElement('td');
        tdNome.style.textAlign = 'left';
        tdNome.style.paddingLeft = '12px';
        tdNome.innerHTML = `<strong>${escaparHTML(pessoa.nome)}</strong> <span class="badge-arquivado">Arquivado</span>`;
        tr.appendChild(tdNome);

        const tdCat = document.createElement('td');
        tdCat.style.color = 'var(--text-secondary)';
        tdCat.textContent = eq;
        tr.appendChild(tdCat);

        const tdVinc = document.createElement('td');
        tdVinc.innerHTML = `<span class="tag-vinculo-limpa ${vinc === 'bolsista' ? 'bolsista' : 'voluntario'}">${vinc === 'bolsista' ? '★ Bolsista' : 'Voluntário'}</span>`;
        tr.appendChild(tdVinc);

        const tdAcoes = document.createElement('td');
        tdAcoes.style.whiteSpace = 'nowrap';

        const btnReativar = document.createElement('button');
        btnReativar.className = 'btn-reativar';
        btnReativar.textContent = '♻️ Voltar à Lista';
        btnReativar.title = 'Reativar integrante na lista diária de chamada';
        btnReativar.onclick = () => alternarArquivoPessoa(pessoa.id, pessoa.nome, true);
        tdAcoes.appendChild(btnReativar);

        const btnDel = document.createElement('button');
        btnDel.className = 'btn-del';
        btnDel.textContent = '🗑️ Apagar';
        btnDel.title = 'Apagar cadastro definitivamente';
        btnDel.onclick = () => removerPessoa(pessoa.id, pessoa.nome);
        tdAcoes.appendChild(btnDel);

        tr.appendChild(tdAcoes);
        tbody.appendChild(tr);
    });
}

function adicionarNovaPessoa() {
    const nome = normalizarNome(document.getElementById('novoNomePessoa').value);
    const equipe = padronizarEquipe(document.getElementById('novaEquipaPessoa').value);
    const vinculo = normalizarVinculo(document.getElementById('novoVinculoPessoa').value, equipe);
    if (!nome) return alert('Por favor, escreva o nome da pessoa.');
    if (listaFuncionarios.some(p => normalizarNome(p.nome).toLowerCase() === nome.toLowerCase())) return alert('Esta pessoa já está na lista (verifique também os arquivados)!');
    dbFuncionarios.push({ nome: nome, equipe: equipe, vinculo: vinculo, arquivado: false })
        .then(() => {
            document.getElementById('novoNomePessoa').value = '';
            alert(`✅ ${nome} adicionado(a) com sucesso!`);
        })
        .catch(err => alert('❌ Erro de permissão ao adicionar pessoa: ' + err.message));
}

function removerPessoa(id, nome) {
    if (confirm(`Tem certeza que deseja apagar ${nome} permanentemente do cadastro?\n\nOs registros antigos de ponto continuam no histórico, mas o nome sai do cadastro.`)) {
        dbFuncionarios.child(id).remove().catch(err => alert('❌ Erro ao remover pessoa: ' + err.message));
    }
}

function descobrirEquipe(nomeBuscado) {
    const alvo = normalizarNome(nomeBuscado);
    const pessoa = listaFuncionarios.find(p => normalizarNome(p.nome) === alvo);
    return pessoa ? padronizarEquipe(pessoa.equipe) : null;
}

function atualizarTabelaPrincipal() {
    const tbody = document.getElementById('tabelaPrincipal');
    const termoBusca = normalizarNome(document.getElementById('buscaNome').value).toLowerCase();
    const filtroDataSelecionada = document.getElementById('filtroDataHistorico').value;
    const dataInicioISO = document.getElementById('filtroDataInicio').value;
    const dataFimISO = document.getElementById('filtroDataFim').value;
    const badgeQtdPub = document.getElementById('badgeQtdHistoricoPublico');
    const resumoBox = document.getElementById('resumoFiltroHistorico');

    tbody.innerHTML = '';

    const regsPeriodo = filtrarRegistrosPorPeriodo(registros, periodoSelecionadoPublico);
    if (badgeQtdPub) badgeQtdPub.textContent = regsPeriodo.length;

    let registrosFiltrados = regsPeriodo.filter(r => r.nome && r.nome.toLowerCase().includes(termoBusca));

    if (filtroDataSelecionada !== 'todos') {
        registrosFiltrados = registrosFiltrados.filter(r => r.data === filtroDataSelecionada);
    }

    if (dataInicioISO || dataFimISO) {
        registrosFiltrados = registrosFiltrados.filter(r => {
            const iso = parseDataRegistroParaISO(r.data);
            if (!iso) return false;
            if (dataInicioISO && iso < dataInicioISO) return false;
            if (dataFimISO && iso > dataFimISO) return false;
            return true;
        });
    }

    const temFiltroAtivo = termoBusca.length > 0 || filtroDataSelecionada !== 'todos' || Boolean(dataInicioISO) || Boolean(dataFimISO);
    if (resumoBox) {
        if (temFiltroAtivo && registrosFiltrados.length > 0) {
            const diasUnicos = new Set(registrosFiltrados.map(r => r.data).filter(Boolean)).size;
            const totalMin = registrosFiltrados.reduce((acc, r) => acc + calcularMinutos(r.entrada, r.saida), 0);
            const tituloFiltro = termoBusca ? `Busca: "${escaparHTML(document.getElementById('buscaNome').value.trim())}"` : 'Filtro aplicado';
            resumoBox.style.display = 'flex';
            resumoBox.innerHTML = `
                <span>${tituloFiltro} • <strong>${diasUnicos}</strong> ${diasUnicos === 1 ? 'dia encontrado' : 'dias encontrados'} (${registrosFiltrados.length} ${registrosFiltrados.length === 1 ? 'registro' : 'registros'})</span>
                <span style="font-family: 'JetBrains Mono', monospace;">Total: ${formatarMinutosParaHoras(totalMin)}</span>
            `;
        } else {
            resumoBox.style.display = 'none';
        }
    }

    if (registrosFiltrados.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" class="vazio">Nenhum registro encontrado para os filtros selecionados.</td></tr>`;
        return;
    }

    const gruposPorData = {};
    registrosFiltrados.forEach(r => {
        const diaKey = r.data || "Data Não Especificada";
        if (!gruposPorData[diaKey]) gruposPorData[diaKey] = [];
        gruposPorData[diaKey].push(r);
    });

    const datasOrdenadas = Object.keys(gruposPorData).sort((a, b) => {
        const isoA = parseDataRegistroParaISO(a) || '';
        const isoB = parseDataRegistroParaISO(b) || '';
        return isoB.localeCompare(isoA);
    });

    const hojeFormatado = obterHojeFormatado();
    const expandirTodosFiltrados = temFiltroAtivo;

    datasOrdenadas.forEach((data, indexDia) => {
        const eAberto = expandirTodosFiltrados || (data === hojeFormatado);

        const trDia = document.createElement('tr');
        trDia.className = 'tr-dia-header';
        trDia.innerHTML = `<td colspan="3"><span class="toggle-icon ${eAberto ? '' : 'fechado'}">▼</span> ${escaparHTML(data)}</td>`;

        trDia.onclick = function () {
            const icon = this.querySelector('.toggle-icon');
            const linhasDesteDia = document.querySelectorAll(`.grupo-dia-${indexDia}`);
            if (!linhasDesteDia.length) return;
            let estaEscondido = linhasDesteDia[0].style.display === 'none';

            linhasDesteDia.forEach(linha => { linha.style.display = estaEscondido ? '' : 'none'; });
            if (estaEscondido) { icon.classList.remove('fechado'); } else { icon.classList.add('fechado'); }
        };
        tbody.appendChild(trDia);

        const registrosDoDia = gruposPorData[data];
        const gruposPorEquipe = {};
        registrosDoDia.forEach(r => {
            const eq = descobrirEquipe(r.nome) || padronizarEquipe(r.equipe) || 'Visitantes e Outros';
            if (!gruposPorEquipe[eq]) gruposPorEquipe[eq] = [];
            gruposPorEquipe[eq].push(r);
        });

        const ordemEquipes = ['Equipe de Pesquisa', 'Equipe de Extensão', 'Visitantes e Outros'];
        const equipesPresentes = Object.keys(gruposPorEquipe).sort((a, b) => {
            let posA = ordemEquipes.indexOf(a); let posB = ordemEquipes.indexOf(b);
            if (posA === -1) posA = 99; if (posB === -1) posB = 99;
            if (posA !== posB) return posA - posB;
            return a.localeCompare(b, 'pt', { sensitivity: 'base' });
        });

        equipesPresentes.forEach(eq => {
            const trEq = document.createElement('tr');
            trEq.className = `tr-equipe-header grupo-dia-${indexDia}`;
            if (!eAberto) trEq.style.display = 'none';
            trEq.innerHTML = `<td colspan="3" style="text-align: left;">${escaparHTML(eq)}</td>`;
            tbody.appendChild(trEq);

            gruposPorEquipe[eq].sort((a, b) =>
                normalizarNome(a.nome).localeCompare(normalizarNome(b.nome), 'pt', { sensitivity: 'base' })
            );

            gruposPorEquipe[eq].forEach(registro => {
                const tr = document.createElement('tr');
                tr.className = `grupo-dia-${indexDia}`;
                if (!eAberto) tr.style.display = 'none';

                const tagAuto = registro.entradaAuto ? `<span class="badge-auto" title="Entrada lançada automaticamente por esquecimento">auto</span>` : '';

                tr.innerHTML = `
                    <td style="text-align: left; padding-left: 28px;"><strong>${escaparHTML(normalizarNome(registro.nome))}</strong></td>
                    <td class="hora">${escaparHTML(registro.entrada || "--")}${tagAuto}</td>
                    <td class="hora">${escaparHTML(registro.saida || "--")}</td>
                `;
                tbody.appendChild(tr);
            });
        });
    });
}

// ==========================================
// RENDIMENTO INDIVIDUAL • LISTA LIMPA & FOCO NO INTEGRANTE
// (Turno padrão = 3h / 180 min • Bolsista 12h/sem • Voluntário 6h/sem)
// ==========================================
function gerarSemanasDoMes(mesYYYYMM) {
    if (!mesYYYYMM || !mesYYYYMM.includes('-')) return [];
    const [anoStr, mesStr] = mesYYYYMM.split('-');
    const ano = Number(anoStr);
    const mes = Number(mesStr);
    const ultimoDia = new Date(ano, mes, 0).getDate();

    const semanas = [];
    let semanaAtual = null;

    for (let dia = 1; dia <= ultimoDia; dia++) {
        const dt = new Date(ano, mes - 1, dia);
        const dow = dt.getDay();
        const iso = `${anoStr}-${mesStr}-${String(dia).padStart(2, '0')}`;
        const br = `${String(dia).padStart(2, '0')}/${mesStr}`;

        if (!semanaAtual || dow === 1) {
            if (semanaAtual) semanas.push(semanaAtual);
            semanaAtual = {
                numero: semanas.length + 1,
                inicioISO: iso,
                fimISO: iso,
                inicioBR: br,
                fimBR: br,
                diasISO: [],
                diasUteisCount: 0
            };
        }
        semanaAtual.fimISO = iso;
        semanaAtual.fimBR = br;
        semanaAtual.diasISO.push(iso);
        if (dow >= 1 && dow <= 5) {
            semanaAtual.diasUteisCount++;
        }
    }
    if (semanaAtual) semanas.push(semanaAtual);

    semanas.forEach(s => {
        s.metaDiasBolsista = s.diasUteisCount >= 3 ? 4 : Math.max(1, Math.min(4, s.diasUteisCount));
        s.metaDiasVoluntario = s.diasUteisCount >= 3 ? 2 : Math.max(1, Math.min(2, s.diasUteisCount));
    });

    return semanas;
}

function horaParaMinutosDoDia(horaStr) {
    if (!horaStr || horaStr === '--' || !horaStr.includes(':')) return null;
    const [h, m] = horaStr.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return null;
    return (h * 60) + m;
}

function minutosDoDiaParaHora(minTotal) {
    if (minTotal === null || minTotal === undefined || isNaN(minTotal)) return '--:--';
    const arred = Math.round(minTotal);
    const h = Math.floor(arred / 60) % 24;
    const m = arred % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function abrirFocoIntegrante(nomePessoa) {
    integranteFocadoRendimento = normalizarNome(nomePessoa);
    mostrarSemanasFoco = false;
    mostrarBatidasFoco = false;
    atualizarRendimentoIndividual();
}

function voltarListaRendimento() {
    integranteFocadoRendimento = null;
    mostrarSemanasFoco = false;
    mostrarBatidasFoco = false;
    atualizarRendimentoIndividual();
}

function alterarMesFoco(novoMes) {
    if (!novoMes) return;
    const inputPrincipal = document.getElementById('mesRendimentoAdmin');
    if (inputPrincipal) inputPrincipal.value = novoMes;
    atualizarRendimentoIndividual();
}

function navegarMesFoco(delta) {
    const inputPrincipal = document.getElementById('mesRendimentoAdmin');
    const atual = (inputPrincipal && inputPrincipal.value) ? inputPrincipal.value : obterHojeISO().slice(0, 7);
    const [anoStr, mesStr] = atual.split('-');
    const dt = new Date(Number(anoStr), Number(mesStr) - 1 + delta, 1);
    const novoAno = dt.getFullYear();
    const novoMes = String(dt.getMonth() + 1).padStart(2, '0');
    alterarMesFoco(`${novoAno}-${novoMes}`);
}

function toggleSemanasFoco() {
    mostrarSemanasFoco = !mostrarSemanasFoco;
    const box = document.getElementById('boxSemanasFoco');
    const btn = document.getElementById('btnToggleSemanasFoco');
    if (box) box.classList.toggle('aberto', mostrarSemanasFoco);
    if (btn) btn.classList.toggle('ativo', mostrarSemanasFoco);
}

function toggleBatidasFoco() {
    mostrarBatidasFoco = !mostrarBatidasFoco;
    const box = document.getElementById('boxBatidasFoco');
    const btn = document.getElementById('btnToggleBatidasFoco');
    if (box) box.classList.toggle('aberto', mostrarBatidasFoco);
    if (btn) btn.classList.toggle('ativo', mostrarBatidasFoco);
}

function atualizarRendimentoIndividual() {
    const container = document.getElementById('containerRendimentoIndividual');
    const resumoGeral = document.getElementById('resumoGeralRendimento');
    const barraFiltros = document.getElementById('barraFiltrosRendimento');
    const badgeHeader = document.getElementById('badgeRendimentoAdmin');
    if (!container) return;

    const mesSel = document.getElementById('mesRendimentoAdmin')?.value || obterHojeISO().slice(0, 7);
    const filtroEq = document.getElementById('filtroEquipeRendimento')?.value || 'todas';
    const filtroVinc = document.getElementById('filtroVinculoRendimento')?.value || 'todos';
    const termoBusca = normalizarNome(document.getElementById('buscaRendimentoAdmin')?.value || '').toLowerCase();

    const semanasMes = gerarSemanasDoMes(mesSel);
    const hojeISO = obterHojeISO();
    const [anoM, mesM] = mesSel.split('-');

    let idxSemanaAtual = semanasMes.findIndex(s => hojeISO >= s.inicioISO && hojeISO <= s.fimISO);
    if (idxSemanaAtual === -1) idxSemanaAtual = Math.max(0, semanasMes.length - 1);

    const todosAtivos = listaFuncionarios
        .filter(f => !f.arquivado && padronizarEquipe(f.equipe) !== 'Visitantes e Outros')
        .map(f => {
            const nomeNorm = normalizarNome(f.nome);
            const eq = padronizarEquipe(f.equipe);
            const vinc = normalizarVinculo(f.vinculo, eq);
            return { nome: nomeNorm, equipe: eq, vinculo: vinc };
        })
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));

    if (integranteFocadoRendimento) {
        const pessoa = todosAtivos.find(p => p.nome === integranteFocadoRendimento);
        if (!pessoa) {
            integranteFocadoRendimento = null;
        } else {
            if (barraFiltros) barraFiltros.style.display = 'none';
            if (resumoGeral) resumoGeral.style.display = 'none';
            if (badgeHeader) badgeHeader.textContent = `Perfil Individual • ${mesM}/${anoM}`;

            renderizarPainelFocoIntegrante(container, pessoa, mesSel, semanasMes, idxSemanaAtual, hojeISO);
            return;
        }
    }

    if (barraFiltros) barraFiltros.style.display = 'grid';
    if (resumoGeral) resumoGeral.style.display = 'grid';

    const mapaMinutosDia = {};
    registros.forEach(r => {
        const iso = parseDataRegistroParaISO(r.data);
        if (!iso || !iso.startsWith(mesSel)) return;
        const nomeNorm = normalizarNome(r.nome);
        if (!nomeNorm) return;
        if (!mapaMinutosDia[nomeNorm]) mapaMinutosDia[nomeNorm] = {};
        mapaMinutosDia[nomeNorm][iso] = (mapaMinutosDia[nomeNorm][iso] || 0) + calcularMinutos(r.entrada, r.saida);
    });

    const integrantes = todosAtivos.filter(p => {
        if (filtroEq !== 'todas' && p.equipe !== filtroEq) return false;
        if (filtroVinc !== 'todos' && p.vinculo !== filtroVinc) return false;
        if (termoBusca && !p.nome.toLowerCase().includes(termoBusca)) return false;
        return true;
    });

    if (badgeHeader) {
        badgeHeader.textContent = `${mesM}/${anoM} • ${integrantes.length} ativos`;
    }

    let totalAtingiramMes = 0;
    let totalEmAndamento = 0;
    let totalAbaixo = 0;
    const mesEmCurso = mesSel >= hojeISO.slice(0, 7);

    if (integrantes.length === 0) {
        if (resumoGeral) resumoGeral.innerHTML = '';
        container.innerHTML = `<div class="vazio">Nenhum integrante encontrado para os filtros selecionados.</div>`;
        return;
    }

    const itensHtml = integrantes.map(pessoa => {
        const ehBolsista = pessoa.vinculo === 'bolsista';
        const diasPessoa = mapaMinutosDia[pessoa.nome] || {};

        let metaDiasMes = 0;
        let diasValidosMes = 0;
        let minutosMes = 0;

        semanasMes.forEach(sem => {
            const metaDiasSem = ehBolsista ? sem.metaDiasBolsista : sem.metaDiasVoluntario;
            metaDiasMes += metaDiasSem;
            sem.diasISO.forEach(dISO => {
                const mDia = diasPessoa[dISO] || 0;
                if (mDia > 0) {
                    minutosMes += mDia;
                    if (mDia >= 180) diasValidosMes++;
                }
            });
        });

        const metaMinMes = metaDiasMes * 180;
        const atingiuMes = diasValidosMes >= metaDiasMes && minutosMes >= metaMinMes;

        let statusClasse = 'abaixo';
        let statusTexto = 'Abaixo';
        if (atingiuMes) {
            statusClasse = 'ok';
            statusTexto = 'Meta atingida';
            totalAtingiramMes++;
        } else if (mesEmCurso) {
            statusClasse = 'andamento';
            statusTexto = 'Em andamento';
            totalEmAndamento++;
        } else {
            totalAbaixo++;
        }

        const corNome = pessoa.equipe === 'Equipe de Extensão'
            ? 'var(--cor-extensao)'
            : (pessoa.equipe === 'Equipe de Pesquisa' ? 'var(--cor-pesquisa)' : '#7dd3fc');

        return `
            <div class="item-integrante-rendimento" onclick="abrirFocoIntegrante('${escaparHTML(pessoa.nome).replace(/'/g, "\\'")}')" title="Clique para abrir o painel individual de ${escaparHTML(pessoa.nome)}">
                <div class="item-integrante-esq">
                    <span class="item-integrante-nome" style="color: ${corNome};">${escaparHTML(pessoa.nome)}</span>
                    <span class="tag-vinculo-limpa ${ehBolsista ? 'bolsista' : 'voluntario'}">${ehBolsista ? '★ Bolsista' : 'Voluntário'}</span>
                </div>
                <div class="item-integrante-dir">
                    <span class="item-integrante-horas">${formatarHorasLimpo(minutosMes)} / ${formatarHorasLimpo(metaMinMes)}</span>
                    <span class="status-limpo ${statusClasse}"><span class="ponto-status"></span>${statusTexto}</span>
                    <span class="seta-abrir-foco">→</span>
                </div>
            </div>
        `;
    }).join('');

    if (resumoGeral) {
        resumoGeral.innerHTML = `
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Semanas</div>
                <div class="kpi-valor">${semanasMes.length}</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo" style="color:#6ee7b7;">Meta Atingida</div>
                <div class="kpi-valor" style="color:#6ee7b7;">${totalAtingiramMes}</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo" style="color:#fcd34d;">Em Andamento</div>
                <div class="kpi-valor" style="color:#fcd34d;">${totalEmAndamento}</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo" style="color:#fca5a5;">Abaixo</div>
                <div class="kpi-valor" style="color:#fca5a5;">${totalAbaixo}</div>
            </div>
        `;
    }

    container.innerHTML = `<div class="lista-integrantes-rendimento">${itensHtml}</div>`;
}

function renderizarPainelFocoIntegrante(container, pessoa, mesSel, semanasMes, idxSemanaAtual, hojeISO) {
    const ehBolsista = pessoa.vinculo === 'bolsista';
    const [anoStr, mesStr] = mesSel.split('-');
    const mesEmCurso = mesSel >= hojeISO.slice(0, 7);

    const regsMes = registros
        .filter(r => normalizarNome(r.nome) === pessoa.nome && (parseDataRegistroParaISO(r.data) || '').startsWith(mesSel))
        .map(r => ({
            ...r,
            iso: parseDataRegistroParaISO(r.data),
            minutos: calcularMinutos(r.entrada, r.saida)
        }))
        .sort((a, b) => (a.iso || '').localeCompare(b.iso || ''));

    const mapaDia = {};
    regsMes.forEach(r => {
        if (!r.iso) return;
        if (!mapaDia[r.iso]) mapaDia[r.iso] = { minutos: 0, regs: [] };
        mapaDia[r.iso].minutos += r.minutos;
        mapaDia[r.iso].regs.push(r);
    });

    let metaDiasMes = 0;
    let diasValidosMes = 0;
    let diasPresentesMes = 0;
    let minutosMes = 0;
    let metaMinEsperadaAteHoje = 0;

    const detalhesSemanas = semanasMes.map((sem, idx) => {
        const metaDiasSem = ehBolsista ? sem.metaDiasBolsista : sem.metaDiasVoluntario;
        const metaMinSem = metaDiasSem * 180;

        let diasPresSem = 0;
        let diasValSem = 0;
        let minSem = 0;

        sem.diasISO.forEach(dISO => {
            const infoD = mapaDia[dISO];
            if (infoD && infoD.minutos > 0) {
                diasPresSem++;
                minSem += infoD.minutos;
                if (infoD.minutos >= 180) diasValSem++;
            }
        });

        metaDiasMes += metaDiasSem;
        diasPresentesMes += diasPresSem;
        diasValidosMes += diasValSem;
        minutosMes += minSem;

        if (!mesEmCurso || idx <= idxSemanaAtual) {
            metaMinEsperadaAteHoje += metaMinSem;
        }

        const semCumprida = diasValSem >= metaDiasSem && minSem >= metaMinSem;
        const semFuturaOuAtual = hojeISO <= sem.fimISO;

        return {
            ...sem,
            metaDiasSem,
            metaMinSem,
            diasPresSem,
            diasValSem,
            minSem,
            semCumprida,
            semFuturaOuAtual
        };
    });

    const metaMinMes = metaDiasMes * 180;
    const atingiuMes = diasValidosMes >= metaDiasMes && minutosMes >= metaMinMes;

    let statusClasse = 'abaixo';
    let statusTexto = 'Abaixo da meta';
    if (atingiuMes) {
        statusClasse = 'ok';
        statusTexto = 'Meta atingida';
    } else if (mesEmCurso) {
        statusClasse = 'andamento';
        statusTexto = 'Em andamento';
    }

    const seteDiasAtrasDate = new Date(hojeISO + 'T12:00:00-03:00');
    seteDiasAtrasDate.setDate(seteDiasAtrasDate.getDate() - 6);
    const seteDiasAtrasISO = obterDataHoraFortaleza(seteDiasAtrasDate).dataISO;

    let regsUltimaSemana = mesEmCurso
        ? regsMes.filter(r => r.iso >= seteDiasAtrasISO && r.iso <= hojeISO)
        : [];
    let labelJanelaChegada = 'Últimos 7 dias';

    if (regsUltimaSemana.length === 0 && regsMes.length > 0) {
        const ultimoISO = regsMes[regsMes.length - 1].iso;
        const semUlt = detalhesSemanas.find(s => ultimoISO >= s.inicioISO && ultimoISO <= s.fimISO);
        if (semUlt) {
            regsUltimaSemana = regsMes.filter(r => r.iso >= semUlt.inicioISO && r.iso <= semUlt.fimISO);
            labelJanelaChegada = `Sem ${semUlt.numero} (${semUlt.inicioBR}–${semUlt.fimBR})`;
        }
    }

    const entradasUltSem = regsUltimaSemana.map(r => horaParaMinutosDoDia(r.entrada)).filter(v => v !== null);
    const saidasUltSem = regsUltimaSemana.map(r => horaParaMinutosDoDia(r.saida)).filter(v => v !== null);
    const entradasMes = regsMes.map(r => horaParaMinutosDoDia(r.entrada)).filter(v => v !== null);

    const mediaChegadaUltSem = entradasUltSem.length > 0
        ? minutosDoDiaParaHora(entradasUltSem.reduce((a, b) => a + b, 0) / entradasUltSem.length)
        : '--:--';
    const mediaSaidaUltSem = saidasUltSem.length > 0
        ? minutosDoDiaParaHora(saidasUltSem.reduce((a, b) => a + b, 0) / saidasUltSem.length)
        : '--:--';
    const mediaChegadaMes = entradasMes.length > 0
        ? minutosDoDiaParaHora(entradasMes.reduce((a, b) => a + b, 0) / entradasMes.length)
        : '--:--';

    const nomesDiasCurtos = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const nomesDiasCompletos = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const statsDiaSemana = [0, 1, 2, 3, 4, 5, 6].map(dow => ({
        dow,
        curto: nomesDiasCurtos[dow],
        completo: nomesDiasCompletos[dow],
        idas: 0,
        minutos: 0
    }));

    Object.keys(mapaDia).forEach(dISO => {
        const info = mapaDia[dISO];
        if (!info || info.minutos <= 0) return;
        const [a, m, d] = dISO.split('-').map(Number);
        const dow = new Date(a, m - 1, d).getDay();
        statsDiaSemana[dow].idas += 1;
        statsDiaSemana[dow].minutos += info.minutos;
    });

    const diasExibirGrafico = statsDiaSemana[0].minutos > 0
        ? statsDiaSemana
        : statsDiaSemana.slice(1);

    const diaMaisFrequenteObj = [...statsDiaSemana]
        .filter(d => d.idas > 0)
        .sort((a, b) => (b.idas - a.idas) || (b.minutos - a.minutos))[0] || null;

    const saldoMinutos = minutosMes - metaMinEsperadaAteHoje;
    const saldoTexto = saldoMinutos >= 0
        ? `+${formatarHorasLimpo(saldoMinutos)} acima do esperado`
        : `-${formatarHorasLimpo(Math.abs(saldoMinutos))} pendentes até agora`;

    const semanasDecorridas = mesEmCurso ? Math.max(1, idxSemanaAtual + 1) : semanasMes.length;
    const projecaoMin = Math.round((minutosMes / semanasDecorridas) * semanasMes.length);
    const mediaMinPorDia = diasPresentesMes > 0 ? Math.round(minutosMes / diasPresentesMes) : 0;

    let minManhaTotal = 0;
    let minTardeTotal = 0;
    let qtdManhaEntrada = 0;
    let qtdTardeEntrada = 0;
    let maiorTurno = null;
    let menorTurno = null;
    let qtdGPS = 0;
    let qtdManual = 0;
    let qtdAuto = 0;
    let qtdSemSaida = 0;

    regsMes.forEach(r => {
        const minEnt = horaParaMinutosDoDia(r.entrada);
        if (minEnt !== null) {
            if (minEnt < 12 * 60) qtdManhaEntrada++;
            else qtdTardeEntrada++;
        }

        if (r.minutos > 0) {
            const { manha, tarde } = calcularMinutosManhaTarde(r.entrada, r.saida);
            minManhaTotal += manha;
            minTardeTotal += tarde;
        }

        if (r.entradaAuto) qtdAuto++;
        else if (r.manualAdmin) qtdManual++;
        else qtdGPS++;

        if (!r.saida || r.saida === '--') qtdSemSaida++;

        if (r.minutos > 0) {
            const dataCurta = r.iso ? `${r.iso.slice(8, 10)}/${r.iso.slice(5, 7)}` : '';
            if (!maiorTurno || r.minutos > maiorTurno.minutos) {
                maiorTurno = { minutos: r.minutos, data: dataCurta };
            }
            if (!menorTurno || r.minutos < menorTurno.minutos) {
                menorTurno = { minutos: r.minutos, data: dataCurta };
            }
        }
    });

    const totalMinTurnos = minManhaTotal + minTardeTotal;
    const totalEntradasTurnos = qtdManhaEntrada + qtdTardeEntrada;
    let pctManha = 0;
    let pctTarde = 0;
    let textoTurnos = 'Sem registros';

    if (totalMinTurnos > 0) {
        pctManha = Math.round((minManhaTotal / totalMinTurnos) * 100);
        pctTarde = 100 - pctManha;
        textoTurnos = `${pctManha}% Manhã (${formatarHorasLimpo(minManhaTotal)}) • ${pctTarde}% Tarde (${formatarHorasLimpo(minTardeTotal)})`;
    } else if (totalEntradasTurnos > 0) {
        pctManha = Math.round((qtdManhaEntrada / totalEntradasTurnos) * 100);
        pctTarde = 100 - pctManha;
        textoTurnos = `${pctManha}% Manhã • ${pctTarde}% Tarde (em aberto)`;
    }

    const ultimoReg = regsMes[regsMes.length - 1] || null;
    let textoUltimoPonto = 'Nenhum neste mês';
    if (ultimoReg && ultimoReg.iso) {
        const dataCurta = `${ultimoReg.iso.slice(8, 10)}/${ultimoReg.iso.slice(5, 7)}`;
        if (ultimoReg.iso === hojeISO) {
            textoUltimoPonto = `Hoje (${dataCurta})`;
        } else {
            const diffDias = Math.round((new Date(hojeISO + 'T12:00:00') - new Date(ultimoReg.iso + 'T12:00:00')) / 86400000);
            textoUltimoPonto = diffDias > 0 ? `Há ${diffDias}d (${dataCurta})` : dataCurta;
        }
    }

    const maxMinDiaSemana = Math.max(...diasExibirGrafico.map(d => d.minutos), 60);
    const barrasDiasHtml = diasExibirGrafico.map(d => {
        const alturaPx = d.minutos > 0 ? Math.max(8, Math.round((d.minutos / maxMinDiaSemana) * 96)) : 2;
        const ehTop = diaMaisFrequenteObj && d.dow === diaMaisFrequenteObj.dow && d.minutos > 0;
        const corBarra = ehTop ? '#fbbf24' : (d.minutos > 0 ? '#38bdf8' : 'rgba(255,255,255,0.08)');
        return `
            <div class="coluna-barra-item" title="${d.completo}: ${d.idas} presença(s) • ${formatarHorasLimpo(d.minutos)}">
                <span class="barra-valor-topo">${d.minutos > 0 ? formatarHorasLimpo(d.minutos) : ''}</span>
                <div class="barra-trilho">
                    <div class="barra-preenchimento" style="height: ${alturaPx}px; background-color: ${corBarra};"></div>
                </div>
            </div>
        `;
    }).join('');

    const labelsDiasHtml = diasExibirGrafico.map(d => {
        const ehTop = diaMaisFrequenteObj && d.dow === diaMaisFrequenteObj.dow && d.minutos > 0;
        return `<span class="grafico-eixo-label ${ehTop ? 'destaque' : ''}">${d.curto}</span>`;
    }).join('');

    const metaSemRef = (ehBolsista ? 12 : 6) * 60;
    const maxMinSemana = Math.max(metaSemRef * 1.25, ...detalhesSemanas.map(s => s.minSem), 60);
    const bottomLinhaMeta = Math.min(94, Math.round((metaSemRef / maxMinSemana) * 96));

    const barrasSemanasHtml = detalhesSemanas.map(s => {
        const alturaPx = s.minSem > 0 ? Math.max(8, Math.round((s.minSem / maxMinSemana) * 96)) : 2;
        const corSem = s.semCumprida ? '#10b981' : (s.semFuturaOuAtual ? '#f59e0b' : '#ef4444');
        return `
            <div class="coluna-barra-item" title="Semana ${s.numero} (${s.inicioBR}–${s.fimBR}): ${formatarHorasLimpo(s.minSem)} • ${s.diasValSem}/${s.metaDiasSem} dias ≥3h">
                <span class="barra-valor-topo">${s.minSem > 0 ? formatarHorasLimpo(s.minSem) : ''}</span>
                <div class="barra-trilho">
                    <div class="barra-preenchimento" style="height: ${alturaPx}px; background-color: ${corSem};"></div>
                </div>
            </div>
        `;
    }).join('');

    const labelsSemanasHtml = detalhesSemanas.map((s, idx) => {
        const ehAtual = mesEmCurso && idx === idxSemanaAtual;
        return `<span class="grafico-eixo-label ${ehAtual ? 'destaque' : ''}">S${s.numero}</span>`;
    }).join('');

    const anoNum = Number(anoStr);
    const mesNum = Number(mesStr);
    const primeiroDiaSemana = new Date(anoNum, mesNum - 1, 1).getDay();
    const ultimoDiaMes = new Date(anoNum, mesNum, 0).getDate();

    let celulasCalHtml = '';
    for (let i = 0; i < primeiroDiaSemana; i++) {
        celulasCalHtml += `<div class="celula-dia-cal vazio"></div>`;
    }
    for (let dia = 1; dia <= ultimoDiaMes; dia++) {
        const dISO = `${anoStr}-${mesStr}-${String(dia).padStart(2, '0')}`;
        const infoD = mapaDia[dISO];
        let classeCor = '';
        let tooltip = `${String(dia).padStart(2, '0')}/${mesStr}: Sem registro`;
        if (infoD && infoD.minutos > 0) {
            classeCor = infoD.minutos >= 180 ? 'valido' : 'curto';
            const horarios = infoD.regs.map(r => `${r.entrada}→${r.saida}`).join(', ');
            tooltip = `${String(dia).padStart(2, '0')}/${mesStr}: ${formatarHorasLimpo(infoD.minutos)} (${horarios})`;
        }
        const classeHoje = dISO === hojeISO ? ' hoje' : '';
        celulasCalHtml += `<div class="celula-dia-cal ${classeCor}${classeHoje}" title="${escaparHTML(tooltip)}">${dia}</div>`;
    }

    const cardsSemanasHtml = detalhesSemanas.map(s => {
        const corSem = s.semCumprida ? '#6ee7b7' : (s.semFuturaOuAtual ? '#fcd34d' : '#fca5a5');
        const dotCor = s.semCumprida ? '#10b981' : (s.semFuturaOuAtual ? '#f59e0b' : '#ef4444');
        const diasMenores = s.diasPresSem - s.diasValSem;
        const obsDiaMenor = diasMenores > 0 ? `<div style="color:#fca5a5; font-size:10.5px; margin-top:3px;">${diasMenores} dia(s) &lt; 3h</div>` : '';
        return `
            <div class="card-semana-mini ${s.semCumprida ? 'cumprida' : ''}">
                <div style="display:flex; justify-content:space-between; align-items:center; font-weight:600; color:var(--text-secondary); margin-bottom:4px;">
                    <span>Sem ${s.numero} • ${s.inicioBR}–${s.fimBR}</span>
                    <span style="width:6px; height:6px; border-radius:50%; background:${dotCor};"></span>
                </div>
                <div style="font-family:'JetBrains Mono', monospace; color:${corSem}; font-weight:700; font-size:12.5px;">
                    ${formatarHorasLimpo(s.minSem)} <span style="color:var(--text-muted); font-weight:500;">/ ${formatarHorasLimpo(s.metaMinSem)}</span>
                </div>
                <div style="color:var(--text-muted); margin-top:2px;">
                    ${s.diasValSem}/${s.metaDiasSem} dias ≥3h
                </div>
                ${obsDiaMenor}
            </div>
        `;
    }).join('');

    let extratoBatidasHtml = '';
    if (regsMes.length === 0) {
        extratoBatidasHtml = `<div class="vazio" style="padding: 12px;">Nenhum ponto registrado em ${mesStr}/${anoStr}.</div>`;
    } else {
        const linhasBatidas = [...regsMes].reverse().map(r => {
            const origem = r.entradaAuto ? 'Auto' : (r.manualAdmin ? 'Manual' : 'GPS');
            return `
                <tr>
                    <td style="text-align:left; padding-left:12px;">${escaparHTML(r.data)}</td>
                    <td class="hora">${escaparHTML(r.entrada || '--')}</td>
                    <td class="hora">${escaparHTML(r.saida || '--')}</td>
                    <td style="font-family:'JetBrains Mono', monospace; font-weight:600;">${r.minutos > 0 ? formatarHorasLimpo(r.minutos) : '--'}</td>
                    <td style="font-size:11px; color:var(--text-secondary);">${origem}</td>
                </tr>
            `;
        }).join('');

        extratoBatidasHtml = `
            <div class="tabela-wrapper">
                <table>
                    <thead>
                        <tr>
                            <th style="text-align:left; padding-left:12px;">Data</th>
                            <th>Entrada</th>
                            <th>Saída</th>
                            <th>Duração</th>
                            <th>Origem</th>
                        </tr>
                    </thead>
                    <tbody>${linhasBatidas}</tbody>
                </table>
            </div>
        `;
    }

    const corNome = pessoa.equipe === 'Equipe de Extensão'
        ? 'var(--cor-extensao)'
        : (pessoa.equipe === 'Equipe de Pesquisa' ? 'var(--cor-pesquisa)' : '#7dd3fc');
    const equipeCurta = pessoa.equipe.replace('Equipe de ', '');

    container.innerHTML = `
        <div class="painel-foco-individual">
            <div class="foco-header-bar">
                <button type="button" class="btn-voltar-lista-rendimento" onclick="voltarListaRendimento()">← Voltar para a lista</button>
                <div class="foco-pessoa-info">
                    <span class="foco-pessoa-nome" style="color: ${corNome};">${escaparHTML(pessoa.nome)}</span>
                    <span class="tag-vinculo-limpa ${ehBolsista ? 'bolsista' : 'voluntario'}">${ehBolsista ? '★ Bolsista' : 'Voluntário'}</span>
                    <span class="foco-pill-meta">${escaparHTML(equipeCurta)}</span>
                    <div class="foco-seletor-mes" title="Trocar mês deste integrante">
                        <button type="button" class="btn-nav-mes" onclick="navegarMesFoco(-1)" title="Mês anterior">◀</button>
                        <input type="month" value="${escaparHTML(mesSel)}" onchange="alterarMesFoco(this.value)" aria-label="Selecionar mês">
                        <button type="button" class="btn-nav-mes" onclick="navegarMesFoco(1)" title="Próximo mês">▶</button>
                    </div>
                    <span class="status-limpo ${statusClasse}"><span class="ponto-status"></span>${statusTexto}</span>
                </div>
            </div>

            <div class="foco-kpis-grid">
                <div class="card-foco-kpi">
                    <div class="foco-kpi-label">Média de Chegada</div>
                    <div class="foco-kpi-principal" style="color: #93c5fd;">${mediaChegadaUltSem}</div>
                    <div class="foco-kpi-sub">${labelJanelaChegada}${mediaSaidaUltSem !== '--:--' ? ` • Saída ~${mediaSaidaUltSem}` : ''}<br>Média do mês: <strong>${mediaChegadaMes}</strong></div>
                </div>

                <div class="card-foco-kpi">
                    <div class="foco-kpi-label">Dia Mais Frequente</div>
                    <div class="foco-kpi-principal" style="color: #fbbf24;">${diaMaisFrequenteObj ? diaMaisFrequenteObj.completo : 'Sem presenças'}</div>
                    <div class="foco-kpi-sub">${diaMaisFrequenteObj ? `${diaMaisFrequenteObj.idas} ${diaMaisFrequenteObj.idas === 1 ? 'ida' : 'idas'} neste dia • ${formatarHorasLimpo(diaMaisFrequenteObj.minutos)}` : 'Nenhuma batida no mês'}</div>
                </div>

                <div class="card-foco-kpi">
                    <div class="foco-kpi-label">Acumulado no Mês</div>
                    <div class="foco-kpi-principal">${formatarHorasLimpo(minutosMes)} <span style="font-size:13px; color:var(--text-muted); font-weight:500;">/ ${formatarHorasLimpo(metaMinMes)}</span></div>
                    <div class="foco-kpi-sub">${saldoTexto}<br>Projeção do mês: <strong>~${formatarHorasLimpo(projecaoMin)}</strong></div>
                </div>

                <div class="card-foco-kpi">
                    <div class="foco-kpi-label">Dias Válidos (≥3h)</div>
                    <div class="foco-kpi-principal" style="color: #6ee7b7;">${diasValidosMes} <span style="font-size:13px; color:var(--text-muted); font-weight:500;">/ ${metaDiasMes} dias</span></div>
                    <div class="foco-kpi-sub">${diasPresentesMes} ${diasPresentesMes === 1 ? 'presença total' : 'presenças totais'}<br>Média: <strong>${formatarHorasLimpo(mediaMinPorDia)}/dia</strong></div>
                </div>
            </div>

            <div class="foco-graficos-grid">
                <div class="card-grafico-foco">
                    <div class="grafico-titulo-row">
                        <span class="grafico-titulo">📊 Horas por Dia da Semana</span>
                        <span class="grafico-legenda-mini">Amarelo = dia mais frequente</span>
                    </div>
                    <div class="grafico-barras-area">
                        ${barrasDiasHtml}
                    </div>
                    <div class="grafico-eixo-x">
                        ${labelsDiasHtml}
                    </div>
                </div>

                <div class="card-grafico-foco">
                    <div class="grafico-titulo-row">
                        <span class="grafico-titulo">📈 Evolução Semanal</span>
                        <span class="grafico-legenda-mini">Meta: ${ehBolsista ? '12h' : '6h'}/sem</span>
                    </div>
                    <div class="grafico-barras-area">
                        <div class="linha-meta-grafico" style="bottom: ${bottomLinhaMeta}px;">
                            <span>Meta ${ehBolsista ? '12h' : '6h'}</span>
                        </div>
                        ${barrasSemanasHtml}
                    </div>
                    <div class="grafico-eixo-x">
                        ${labelsSemanasHtml}
                    </div>
                </div>
            </div>

            <div class="foco-insights-grid">
                <div class="card-calendario-foco">
                    <div class="grafico-titulo-row" style="margin-bottom: 10px;">
                        <span class="grafico-titulo">🗓️ Frequência no Mês (${mesStr}/${anoStr})</span>
                        <span class="grafico-legenda-mini">Passe o mouse no dia</span>
                    </div>
                    <div class="calendario-dias-semana">
                        <span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>
                    </div>
                    <div class="calendario-grid-mes">
                        ${celulasCalHtml}
                    </div>
                    <div class="legenda-calendario-foco">
                        <span><i class="quadrado-legenda" style="background: rgba(16, 185, 129, 0.45);"></i> ≥ 3h (Válido)</span>
                        <span><i class="quadrado-legenda" style="background: rgba(245, 158, 11, 0.45);"></i> &lt; 3h</span>
                        <span><i class="quadrado-legenda" style="background: rgba(255, 255, 255, 0.06);"></i> Sem ponto</span>
                    </div>
                </div>

                <div class="card-resumo-foco">
                    <div class="grafico-titulo-row" style="margin-bottom: 12px;">
                        <span class="grafico-titulo">🧭 Raio-X de Rotina</span>
                    </div>
                    <div class="lista-detalhes-resumo">
                        <div>
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12px;">
                                <span style="color:var(--text-secondary);">Turnos (Manhã vs. Tarde)</span>
                                <strong style="color:#f8fafc; text-align:right;">${textoTurnos}</strong>
                            </div>
                            <div class="barra-turno-split">
                                <div class="turno-manha-fill" style="width: ${pctManha}%;"></div>
                                <div class="turno-tarde-fill" style="width: ${pctTarde}%;"></div>
                            </div>
                        </div>

                        <div class="linha-detalhe-foco">
                            <span style="color:var(--text-secondary);">Maior / Menor turno</span>
                            <strong style="font-family:'JetBrains Mono', monospace; font-size:12px; color:#f8fafc;">
                                ${maiorTurno ? `${formatarHorasLimpo(maiorTurno.minutos)} (${maiorTurno.data}) • ${formatarHorasLimpo(menorTurno.minutos)} (${menorTurno.data})` : '--'}
                            </strong>
                        </div>

                        <div class="linha-detalhe-foco">
                            <span style="color:var(--text-secondary);">Última presença</span>
                            <strong style="color:#f8fafc;">${textoUltimoPonto}</strong>
                        </div>

                        <div class="linha-detalhe-foco">
                            <span style="color:var(--text-secondary);">Origem das batidas</span>
                            <strong style="color:#f8fafc;">${qtdGPS} GPS • ${qtdManual} manual • ${qtdAuto} auto${qtdSemSaida > 0 ? ` <span style="color:#fca5a5;">(${qtdSemSaida} sem saída)</span>` : ''}</strong>
                        </div>
                    </div>
                </div>
            </div>

            <div class="foco-acoes-extras">
                <button type="button" class="btn-foco-secundario ${mostrarSemanasFoco ? 'ativo' : ''}" id="btnToggleSemanasFoco" onclick="toggleSemanasFoco()">
                    📅 Ver semanas (${detalhesSemanas.length})
                </button>
                <button type="button" class="btn-foco-secundario ${mostrarBatidasFoco ? 'ativo' : ''}" id="btnToggleBatidasFoco" onclick="toggleBatidasFoco()">
                    📋 Ver batidas do mês (${regsMes.length})
                </button>
            </div>

            <div class="box-expansivel-foco ${mostrarSemanasFoco ? 'aberto' : ''}" id="boxSemanasFoco">
                <div class="grid-semanas-detalhe">${cardsSemanasHtml}</div>
            </div>

            <div class="box-expansivel-foco ${mostrarBatidasFoco ? 'aberto' : ''}" id="boxBatidasFoco">
                ${extratoBatidasHtml}
            </div>
        </div>
    `;
}

function exibirMensagem(texto, tipo = 'sucesso') {
    const divMsg = document.getElementById('mensagemFeedback');
    divMsg.classList.remove('sucesso', 'erro', 'radar-gps');
    divMsg.classList.add(tipo);
    divMsg.innerText = texto;

    divMsg.style.display = 'none';
    void divMsg.offsetWidth;
    divMsg.style.display = 'block';

    if (tipo !== 'radar-gps') { setTimeout(() => { divMsg.style.display = 'none'; }, 6000); }
}

function exibirAvisoGrandeEsquecimento(nome, entradaCalculada, minutosCreditados) {
    const box = document.getElementById('avisoEsquecimentoGrande');
    const texto = document.getElementById('textoAvisoEsquecimento');
    const barra = document.getElementById('barraProgressoAviso');
    const duracaoTxt = formatarDuracaoLegivel(minutosCreditados);

    texto.innerHTML = `<strong>${escaparHTML(nome)}</strong>, você não colocou o horário de entrada hoje e vai receber apenas <strong>${duracaoTxt}</strong> neste registro (entrada lançada automaticamente às <strong>${escaparHTML(entradaCalculada)}</strong>).<br><span style="font-size: 12.5px; opacity: 0.9;">Caso tenha clicado em Saída por engano, avise a administração.</span>`;

    if (timerAvisoEsquecimento) clearTimeout(timerAvisoEsquecimento);

    box.style.display = 'none';
    barra.classList.remove('animar');
    void box.offsetWidth;

    box.style.display = 'block';
    barra.classList.add('animar');
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });

    timerAvisoEsquecimento = setTimeout(() => {
        box.style.display = 'none';
        barra.classList.remove('animar');
    }, 5000);
}

function registrarPonto(tipo) {
    const inputNome = document.getElementById('nomeFuncionario');
    const nome = normalizarNome(inputNome.value);
    if (!nome) { exibirMensagem('Por favor, selecione o seu nome na lista.', 'erro'); return; }

    const senhaInserida = document.getElementById('senhaPonto').value;
    if (senhaInserida !== SENHA_PONTO_ATUAL) { exibirMensagem('Senha incorreta!', 'erro'); return; }

    if (!navigator.geolocation) { exibirMensagem('Seu navegador ou aparelho não suporta GPS.', 'erro'); return; }

    exibirMensagem(`Verificando sua localização por satélite...`, 'radar-gps');

    const raioPermitido = Number(RAIO_PERMITIDO_ATUAL) || LOCAL_PERMITIDO.raioMetros;

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const latAtual = position.coords.latitude;
            const lngAtual = position.coords.longitude;
            const precisaoGPS = Math.round(position.coords.accuracy || 0);
            const distancia = calcularDistancia(latAtual, lngAtual, LOCAL_PERMITIDO.lat, LOCAL_PERMITIDO.lng);

            if (distancia > raioPermitido) {
                exibirMensagem(`BLOQUEADO: Você está a ${Math.round(distancia)}m da sede (limite permitido: ${raioPermitido}m).`, 'erro');
                return;
            }
            processarRegistroPonto(nome, tipo, {
                precisaoGPS,
                distanciaSede: Math.round(distancia)
            });
        },
        (error) => {
            let msg = 'Erro no GPS: Ligue a localização e dê permissão ao navegador.';
            if (error.code === 3) msg = 'O GPS demorou muito a responder. Tente novamente.';
            exibirMensagem(msg, 'erro');
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
}

function processarRegistroPonto(nome, tipo, metaGPS = {}) {
    const nomeLimpo = normalizarNome(nome);
    const { dataFormatada, horaStr } = obterDataHoraFortaleza();

    const registrosHojePessoa = registros.filter(r =>
        normalizarNome(r.nome) === nomeLimpo &&
        r.data === dataFormatada
    );

    const registroAbertoHoje = registrosHojePessoa.find(r =>
        r.entrada && r.entrada !== '--' &&
        (!r.saida || r.saida === '--')
    );

    const registroConcluidoHoje = registrosHojePessoa.find(r =>
        r.entrada && r.entrada !== '--' &&
        r.saida && r.saida !== '--'
    );

    if (tipo === 'Entrada') {
        if (registroAbertoHoje) {
            exibirMensagem(`Você já registrou sua Entrada hoje às ${registroAbertoHoje.entrada}. Quando encerrar, clique em Registrar Saída.`, 'erro');
            return;
        }
        if (registroConcluidoHoje || registrosHojePessoa.length > 0) {
            const entTxt = registroConcluidoHoje ? registroConcluidoHoje.entrada : '--';
            const saiTxt = registroConcluidoHoje ? registroConcluidoHoje.saida : '--';
            exibirMensagem(`Você já concluiu seu registro de hoje (Entrada: ${entTxt} | Saída: ${saiTxt}). É permitido apenas uma entrada e uma saída por dia.`, 'erro');
            return;
        }

        dbRegistros.push({
            nome: nomeLimpo,
            equipe: descobrirEquipe(nomeLimpo) || 'Visitantes e Outros',
            data: dataFormatada,
            entrada: horaStr,
            saida: '--',
            precisaoGPS: metaGPS.precisaoGPS || null,
            distanciaSede: metaGPS.distanciaSede || null,
            timestamp: Date.now()
        });

        exibirMensagem(`Entrada de ${nomeLimpo} registrada às ${horaStr}!`, 'sucesso');
        selecionarNomePrincipal('');
        document.getElementById('senhaPonto').value = '';
        return;
    }

    if (registroAbertoHoje) {
        const dadosSaida = { saida: horaStr };
        if (metaGPS.precisaoGPS) dadosSaida.precisaoSaidaGPS = metaGPS.precisaoGPS;
        dbRegistros.child(registroAbertoHoje.id).update(dadosSaida);
        exibirMensagem(`Saída de ${nomeLimpo} registrada às ${horaStr}!`, 'sucesso');
        selecionarNomePrincipal('');
        document.getElementById('senhaPonto').value = '';
        return;
    }

    if (registroConcluidoHoje || registrosHojePessoa.length > 0) {
        const entTxt = registroConcluidoHoje ? registroConcluidoHoje.entrada : '--';
        const saiTxt = registroConcluidoHoje ? registroConcluidoHoje.saida : '--';
        exibirMensagem(`Você já registrou sua Entrada e Saída hoje (${entTxt} às ${saiTxt}). Não é possível registrar outra saída no mesmo dia.`, 'erro');
        return;
    }

    document.getElementById('mensagemFeedback').style.display = 'none';
    const duracaoTxt = formatarDuracaoLegivel(MINUTOS_ESQUECIMENTO_ATUAL);
    saidaPendenteSemEntrada = {
        nome: nomeLimpo,
        dataFormatada: dataFormatada,
        horaStr: horaStr,
        metaGPS: metaGPS
    };
    document.getElementById('textoModalConfirmacaoSaida').innerHTML =
        `<strong>${escaparHTML(nomeLimpo)}</strong>, você não registrou horário de Entrada hoje.<br><br>` +
        `Se confirmar a Saída agora, o sistema lançará sua entrada automaticamente <strong>${duracaoTxt} antes</strong> da saída (creditando apenas <strong>${duracaoTxt}</strong> no dia e encerrando seu ponto de hoje).<br><br>` +
        `Deseja marcar o horário de saída mesmo assim?`;
    document.getElementById('modalConfirmacaoSaida').classList.add('active');
}

function fecharModalConfirmacaoSaida() {
    saidaPendenteSemEntrada = null;
    document.getElementById('modalConfirmacaoSaida').classList.remove('active');
}

function confirmarSaidaSemEntrada() {
    if (!saidaPendenteSemEntrada) return;
    const { nome, dataFormatada, horaStr, metaGPS } = saidaPendenteSemEntrada;
    fecharModalConfirmacaoSaida();

    const jaTemRegistroHoje = registros.some(r =>
        normalizarNome(r.nome) === normalizarNome(nome) &&
        r.data === dataFormatada
    );
    if (jaTemRegistroHoje) {
        exibirMensagem(`Você já possui um registro de ponto hoje. Apenas um registro por dia é permitido.`, 'erro');
        return;
    }

    const minutosCred = Number(MINUTOS_ESQUECIMENTO_ATUAL) || 30;
    const entradaCalculada = subtrairMinutosDeHora(horaStr, minutosCred);

    dbRegistros.push({
        nome: nome,
        equipe: descobrirEquipe(nome) || 'Visitantes e Outros',
        data: dataFormatada,
        entrada: entradaCalculada,
        saida: horaStr,
        entradaAuto: true,
        minutosCreditados: minutosCred,
        precisaoGPS: (metaGPS && metaGPS.precisaoGPS) || null,
        distanciaSede: (metaGPS && metaGPS.distanciaSede) || null,
        timestamp: Date.now()
    });

    selecionarNomePrincipal('');
    document.getElementById('senhaPonto').value = '';
    exibirAvisoGrandeEsquecimento(nome, entradaCalculada, minutosCred);
}

function salvarRaioLocalizacao() {
    const novoRaio = Math.round(Number(document.getElementById('inputRaioMetrosAdmin').value));
    if (!novoRaio || novoRaio < 10) {
        return alert("❌ Digite um raio válido (mínimo de 10 metros).");
    }
    dbConfig.update({ raioMetros: novoRaio }).then(() => {
        RAIO_PERMITIDO_ATUAL = novoRaio;
        alert(`✅ Raio de localização atualizado para ${formatarDistanciaLegivel(novoRaio)}!`);
    }).catch(err => alert("❌ Erro de permissão ao salvar raio: " + err.message));
}

function testarLocalizacaoAdmin() {
    const boxResultado = document.getElementById('resultadoTesteGPS');
    if (!navigator.geolocation) {
        boxResultado.className = 'resultado-teste-gps fora';
        boxResultado.style.display = 'block';
        boxResultado.innerHTML = '❌ <strong>Navegador incompatível:</strong> Este navegador não suporta geolocalização.';
        return;
    }

    boxResultado.className = 'resultado-teste-gps carregando';
    boxResultado.style.display = 'block';
    boxResultado.innerHTML = '📡 <strong>Consultando localização deste aparelho...</strong> Aguarde até 15 segundos.';

    const raioConfigurado = Number(document.getElementById('inputRaioMetrosAdmin').value) || Number(RAIO_PERMITIDO_ATUAL) || 800;

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            const precisao = Math.round(position.coords.accuracy || 0);
            const distancia = calcularDistancia(lat, lng, LOCAL_PERMITIDO.lat, LOCAL_PERMITIDO.lng);
            const dentroDoRaio = distancia <= raioConfigurado;

            boxResultado.className = `resultado-teste-gps ${dentroDoRaio ? 'dentro' : 'fora'}`;

            if (dentroDoRaio) {
                boxResultado.innerHTML =
                    `✅ <strong>APROVADO! Este aparelho está dentro da área permitida.</strong><br>` +
                    `• <strong>Distância até o HOLOC:</strong> ${formatarDistanciaLegivel(distancia)}<br>` +
                    `• <strong>Raio configurado:</strong> ${formatarDistanciaLegivel(raioConfigurado)} (sobram ${Math.round(raioConfigurado - distancia)}m)<br>` +
                    `• <strong>Margem de precisão do aparelho:</strong> ±${precisao} metros<br>` +
                    `• <strong>Coordenadas lidas:</strong> <code>${lat.toFixed(6)}, ${lng.toFixed(6)}</code>`;
            } else {
                const raioSugerido = Math.ceil((distancia + 100) / 50) * 50;
                boxResultado.innerHTML =
                    `❌ <strong>BLOQUEADO! Este aparelho está fora do raio atual.</strong><br>` +
                    `• <strong>Distância até o HOLOC:</strong> ${formatarDistanciaLegivel(distancia)}<br>` +
                    `• <strong>Raio configurado:</strong> ${formatarDistanciaLegivel(raioConfigurado)} (passou ${Math.round(distancia - raioConfigurado)}m do limite)<br>` +
                    `• <strong>Margem de precisão do aparelho:</strong> ±${precisao} metros<br>` +
                    `• <strong>Coordenadas lidas:</strong> <code>${lat.toFixed(6)}, ${lng.toFixed(6)}</code><br>` +
                    `<span style="display:inline-block; margin-top:6px; color:#fde047;">💡 <strong>Dica:</strong> Se você está dentro do HOLOC agora, mude o raio acima para pelo menos <strong>${raioSugerido} metros</strong> para este computador passar.</span>`;
            }
        },
        (error) => {
            let motivo = 'Ligue a localização do Windows/celular e permita o acesso no navegador.';
            if (error.code === 1) motivo = 'Permissão negada no navegador. Clique no ícone de cadeado/ajustes ao lado do endereço do site e mude Localização para "Permitir".';
            if (error.code === 2) motivo = 'Posição indisponível. Verifique se os Serviços de Localização do Windows estão ativados.';
            if (error.code === 3) motivo = 'Tempo esgotado (15s) ao tentar obter a localização. Tente novamente.';

            boxResultado.className = 'resultado-teste-gps fora';
            boxResultado.innerHTML = `❌ <strong>Não foi possível obter a localização:</strong><br>${motivo}`;
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
}

function salvarNovasSenhas() {
    const p = document.getElementById('novaSenhaPontoAdmin').value.trim();
    const d = document.getElementById('novaDicaSenhaAdmin').value.trim();
    const m = Number(document.getElementById('selectMinutosEsquecimento').value) || 30;
    const r = Math.round(Number(document.getElementById('inputRaioMetrosAdmin').value)) || RAIO_PERMITIDO_ATUAL || 800;

    if (!p || !d) return alert("❌ Os campos de senha do ponto e dica não podem ficar vazios!");
    if (r < 10) return alert("❌ O raio de distância deve ser de no mínimo 10 metros!");
    if (confirm("Tem certeza que deseja salvar as alterações de senha e regras?")) {
        dbConfig.update({
            senhaPonto: p,
            dicaSenha: d,
            minutosEsquecimento: m,
            raioMetros: r
        }).then(() => {
            alert("✅ Configurações salvas com sucesso!");
        }).catch(err => alert("❌ Erro de permissão ao salvar configurações: " + err.message));
    }
}

function abrirPainelAdminLogado() {
    fecharModalAdmin();
    const labelEmail = document.getElementById('emailAdminLogado');
    if (labelEmail && auth.currentUser) {
        labelEmail.textContent = auth.currentUser.email || 'Administrador HOLOC';
    }
    integranteFocadoRendimento = null;
    document.getElementById('areaPublica').style.display = 'none';
    document.getElementById('painelAdmin').style.display = 'block';
    alternarTodasSecoesAdmin(true);
    atualizarListaPeriodosAdmin();
    atualizarTabelaGerirPessoas();
    atualizarTabelaAdmin();
    atualizarRendimentoIndividual();
    reiniciarTimerInatividadeAdmin();
}

async function abrirModalAdmin() {
    if (ehAdminAutenticado()) {
        abrirPainelAdminLogado();
        return;
    }
    if (auth.currentUser) {
        await auth.signOut();
    }
    document.getElementById('inputEmailModal').value = '';
    document.getElementById('inputSenhaModal').value = '';
    const erroBox = document.getElementById('erroLoginAdmin');
    erroBox.style.display = 'none';
    erroBox.textContent = '';
    document.getElementById('modalSenha').classList.add('active');
    setTimeout(() => document.getElementById('inputEmailModal').focus(), 100);
}

function fecharModalAdmin() { document.getElementById('modalSenha').classList.remove('active'); }

async function verificarSenhaAdmin() {
    const email = document.getElementById('inputEmailModal').value.trim();
    const senha = document.getElementById('inputSenhaModal').value;
    const erroBox = document.getElementById('erroLoginAdmin');
    const btnEntrar = document.getElementById('btnEntrarAdmin');

    erroBox.style.display = 'none';

    if (!email || !senha) {
        erroBox.textContent = 'Preencha o e-mail e a senha de administrador.';
        erroBox.style.display = 'block';
        return;
    }

    btnEntrar.disabled = true;
    btnEntrar.textContent = 'Verificando...';

    try {
        const cred = await auth.signInWithEmailAndPassword(email, senha);
        if (cred.user.uid !== ADMIN_UID_AUTORIZADO) {
            await auth.signOut();
            erroBox.textContent = 'Esta conta não possui permissão de administrador.';
            erroBox.style.display = 'block';
            return;
        }
        abrirPainelAdminLogado();
    } catch (error) {
        let msg = 'Não foi possível entrar. Verifique seus dados.';
        if (error.code === 'auth/invalid-email') msg = 'Formato de e-mail inválido.';
        else if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
            msg = 'E-mail ou senha incorretos.';
        } else if (error.code === 'auth/too-many-requests') {
            msg = 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
        } else if (error.code === 'auth/network-request-failed') {
            msg = 'Sem conexão com a internet para validar o login.';
        }
        erroBox.textContent = msg;
        erroBox.style.display = 'block';
    } finally {
        btnEntrar.disabled = false;
        btnEntrar.textContent = 'Entrar';
    }
}

document.getElementById('inputEmailModal').addEventListener('keyup', function (e) {
    if (e.key === 'Enter') document.getElementById('inputSenhaModal').focus();
});
document.getElementById('inputSenhaModal').addEventListener('keyup', function (e) {
    if (e.key === 'Enter') verificarSenhaAdmin();
});

function fecharAdmin() {
    if (timerInatividadeAdmin) clearTimeout(timerInatividadeAdmin);
    document.getElementById('painelAdmin').style.display = 'none';
    document.getElementById('areaPublica').style.display = 'block';
    atualizarTabelaPrincipal();
    atualizarPlacaresDeHoras();
}

async function sairContaAdmin() {
    await auth.signOut();
    fecharAdmin();
    exibirMensagem('Sessão de administrador encerrada.', 'sucesso');
}

function atualizarTabelaAdmin() {
    const tbody = document.getElementById('tabelaAdmin');
    const inputBuscaAdmin = document.getElementById('buscaNomeAdmin');
    const termoBusca = inputBuscaAdmin ? inputBuscaAdmin.value.toLowerCase().trim() : '';
    tbody.innerHTML = '';

    const registrosFiltrados = [...registros].reverse().filter(r =>
        !termoBusca || (r.nome && r.nome.toLowerCase().includes(termoBusca))
    );

    if (registrosFiltrados.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="vazio">Nenhum registro encontrado.</td></tr>`;
        return;
    }

    const gruposPorData = {};
    registrosFiltrados.forEach(r => {
        const diaKey = r.data || 'Data Não Especificada';
        if (!gruposPorData[diaKey]) gruposPorData[diaKey] = [];
        gruposPorData[diaKey].push(r);
    });

    const hojeFormatado = obterHojeFormatado();
    if (diasAbertosAdmin.size === 0) {
        diasAbertosAdmin.add(hojeFormatado);
    }

    Object.keys(gruposPorData).forEach((dataDia, idxDia) => {
        const regsDoDia = gruposPorData[dataDia];
        const aberto = termoBusca.length > 0 || diasAbertosAdmin.has(dataDia);

        const trDia = document.createElement('tr');
        trDia.className = 'tr-admin-dia-header';
        trDia.innerHTML = `
            <td colspan="5">
                <span class="toggle-icon ${aberto ? '' : 'fechado'}">▼</span>
                ${escaparHTML(dataDia)}
                <span style="font-size: 11px; color: var(--text-secondary); font-weight: normal; margin-left: 8px;">(${regsDoDia.length} ${regsDoDia.length === 1 ? 'registro' : 'registros'})</span>
            </td>
        `;

        trDia.onclick = function () {
            const icon = this.querySelector('.toggle-icon');
            const linhas = tbody.querySelectorAll(`.admin-grupo-dia-${idxDia}`);
            const vaiAbrir = !diasAbertosAdmin.has(dataDia);

            if (vaiAbrir) {
                diasAbertosAdmin.add(dataDia);
                icon.classList.remove('fechado');
            } else {
                diasAbertosAdmin.delete(dataDia);
                icon.classList.add('fechado');
            }
            linhas.forEach(linha => { linha.style.display = vaiAbrir ? '' : 'none'; });
        };
        tbody.appendChild(trDia);

        regsDoDia.forEach(r => {
            const avisoAutoAdmin = r.entradaAuto
                ? `<br><span style="font-size:10px; color:#fca5a5;">⚠️ Entrada automática (${formatarDuracaoLegivel(r.minutosCreditados || 30)})</span>`
                : '';
            const infoGPSAdmin = r.precisaoGPS
                ? `<span style="font-size:10px; color:#7dd3fc; margin-left:6px;">(GPS ±${Number(r.precisaoGPS)}m)</span>`
                : '';
            const tr = document.createElement('tr');
            tr.className = `admin-grupo-dia-${idxDia}`;
            if (!aberto) tr.style.display = 'none';

            tr.innerHTML = `
                <td style="text-align: left; padding-left: 16px;"><strong>${escaparHTML(normalizarNome(r.nome))}</strong><br><span style="font-size:10px; color:var(--text-secondary);">${escaparHTML(descobrirEquipe(r.nome) || padronizarEquipe(r.equipe))}</span>${infoGPSAdmin}${avisoAutoAdmin}</td>
                <td><input type="text" value="${escaparHTML(r.data)}" onchange="editarRegistro('${escaparHTML(r.id)}', 'data', this.value)"></td>
                <td style="width: 85px;"><input type="text" value="${escaparHTML(r.entrada)}" onchange="editarRegistro('${escaparHTML(r.id)}', 'entrada', this.value)"></td>
                <td style="width: 85px;"><input type="text" value="${escaparHTML(r.saida)}" onchange="editarRegistro('${escaparHTML(r.id)}', 'saida', this.value)"></td>
                <td></td>
            `;
            const btnDel = document.createElement('button');
            btnDel.className = 'btn-del';
            btnDel.textContent = '🗑️';
            btnDel.title = 'Apagar Registro';
            btnDel.onclick = () => excluirRegistro(r.id, r.nome);
            tr.lastElementChild.appendChild(btnDel);

            tbody.appendChild(tr);
        });
    });
}

function editarRegistro(id, campo, novoValor) {
    const updateData = {};
    updateData[campo] = novoValor.trim();
    if (campo === 'entrada') updateData.entradaAuto = false;
    dbRegistros.child(id).update(updateData).catch(err => alert('❌ Erro ao editar registro: ' + err.message));
}

function excluirRegistro(id, nome) {
    if (confirm(`Tem certeza que deseja apagar o registro de ${nome}?`)) {
        dbRegistros.child(id).remove().catch(err => alert('❌ Erro ao excluir registro: ' + err.message));
    }
}

function adicionarRegistroManual() {
    const nome = normalizarNome(document.getElementById('adminNomeFuncionario').value);
    const dataRaw = document.getElementById('adminData').value;
    const entrada = document.getElementById('adminEntrada').value || '--';
    const saida = document.getElementById('adminSaida').value || '--';

    if (!nome || !dataRaw) return alert('Selecione o nome e a data!');
    const horaRef = (entrada && entrada !== '--') ? entrada : '12:00';
    const dateObj = new Date(`${dataRaw}T${horaRef.length === 5 ? horaRef + ':00' : horaRef}-03:00`);
    const { dataFormatada } = obterDataHoraFortaleza(dateObj);

    dbRegistros.push({
        nome: nome,
        equipe: descobrirEquipe(nome) || 'Visitantes e Outros',
        data: dataFormatada,
        entrada: entrada,
        saida: saida,
        manualAdmin: true,
        timestamp: dateObj.getTime()
    }).then(() => {
        alert('✅ Registro manual adicionado!');
        document.getElementById('adminNomeFuncionario').value = '';
        document.getElementById('adminData').value = '';
    }).catch(err => alert('❌ Erro ao adicionar registro: ' + err.message));
}

function limparHistorico() {
    if (registros.length === 0) {
        return alert('O histórico já está vazio.');
    }

    const confirmacao = prompt(
        `🚨 ATENÇÃO: Você está prestes a apagar todos os ${registros.length} registros do sistema!\n\n` +
        `Um arquivo de backup (.json) será baixado automaticamente no seu computador antes da limpeza.\n\n` +
        `Para confirmar, digite APAGAR em letras maiúsculas:`
    );

    if (confirmacao !== 'APAGAR') {
        return alert('Operação cancelada. Nenhum registro foi apagado.');
    }

    const { dataISO, horaStr } = obterDataHoraFortaleza();
    const backupObj = {
        sistema: 'Sistema de Chamada e Ponto - HOLOC UFMA',
        exportadoEm: `${dataISO} ${horaStr} (America/Fortaleza)`,
        totalRegistros: registros.length,
        periodos: listaPeriodos,
        funcionarios: listaFuncionarios,
        registros: registros
    };

    const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: 'application/json;charset=utf-8' });
    saveAs(blob, `Backup_HOLOC_${dataISO}_${horaStr.replace(/:/g, '-')}.json`);

    dbRegistros.remove()
        .then(() => alert('🗑️ Backup baixado com sucesso e histórico limpo!'))
        .catch(err => alert('❌ Erro ao apagar histórico: ' + err.message));
}

function sanitizarCelulaExcel(valor) {
    const texto = String(valor ?? '');
    if (/^[=+\-@\t\r]/.test(texto)) {
        return `'${texto}`;
    }
    return texto;
}

async function exportarExcelFormatado() {
    const selectExcel = document.getElementById('selectPeriodoExcel');
    const filtroExcel = selectExcel ? selectExcel.value : 'atual';
    const regsParaExportar = filtrarRegistrosPorPeriodo(registros, filtroExcel);

    if (regsParaExportar.length === 0) return alert('Não há registros no período selecionado para exportar!');

    const datasSet = new Set(); regsParaExportar.forEach(r => { if (r.data) datasSet.add(r.data); });

    const datasArray = Array.from(datasSet).map(dStr => {
        const parts = dStr.split(', ');
        const [dia, mes, ano] = parts[1].split('/');
        return { original: dStr, diaSemana: parts[0].split('-')[0].toUpperCase(), dataCurta: parts[1], objData: new Date(ano, mes - 1, dia) };
    }).sort((a, b) => a.objData - b.objData);

    const dataInicioStr = datasArray[0].dataCurta;
    const dataFimStr = datasArray[datasArray.length - 1].dataCurta;
    const periodosOrd = obterPeriodosOrdenados();
    let tituloPeriodoExcel = '';
    if (periodosOrd.length > 0 && filtroExcel !== 'todos') {
        if (filtroExcel === 'atual') {
            tituloPeriodoExcel = ` - ${periodosOrd[periodosOrd.length - 1].nome.toUpperCase()}`;
        } else if (filtroExcel === 'anterior') {
            tituloPeriodoExcel = ' - PERÍODO ANTERIOR';
        } else {
            const pEsc = periodosOrd.find(p => p.id === filtroExcel);
            if (pEsc) tituloPeriodoExcel = ` - ${pEsc.nome.toUpperCase()}`;
        }
    }
    const intervaloStr = `( DE ${dataInicioStr} ATÉ ${dataFimStr}${tituloPeriodoExcel} )`;

    const workbook = new ExcelJS.Workbook(); const worksheet = workbook.addWorksheet('Frequência');
    const colunas = [{ width: 40 }, { width: 5 }, { width: 5 }];
    datasArray.forEach(() => colunas.push({ width: 18 }));
    colunas.push({ width: 16 });
    worksheet.columns = colunas;

    const row1 = worksheet.addRow(['HOLOC', '', '', sanitizarCelulaExcel(intervaloStr)]); worksheet.mergeCells('A1:C1');
    row1.font = { size: 16, bold: true }; row1.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };

    function deveIncluirNoExcel(pessoa) {
        if (!pessoa.arquivado) return true;
        const nomeNorm = normalizarNome(pessoa.nome);
        return regsParaExportar.some(r => normalizarNome(r.nome) === nomeNorm);
    }

    function adicionarSecaoExcel(tituloSecao, corHeaderHex, membrosLista) {
        const rowYellow = worksheet.addRow(['', '', '']);
        const rowTitle = worksheet.addRow([sanitizarCelulaExcel(tituloSecao.toUpperCase()), '', '']);
        worksheet.mergeCells(`A${rowTitle.number}:C${rowTitle.number}`);

        datasArray.forEach((d, i) => {
            rowYellow.getCell(i + 4).value = 'DATA: ' + d.dataCurta;
            rowTitle.getCell(i + 4).value = d.diaSemana;
        });

        const colTotalIdx = datasArray.length + 4;
        rowYellow.getCell(colTotalIdx).value = 'ACUMULADO';
        rowTitle.getCell(colTotalIdx).value = 'TOTAL';

        rowYellow.eachCell({ includeEmpty: true }, (cell) => {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
            cell.alignment = { horizontal: 'center' };
        });

        rowTitle.eachCell({ includeEmpty: true }, (cell) => {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: corHeaderHex } };
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.alignment = { horizontal: 'center' };
        });
        rowTitle.getCell(1).alignment = { horizontal: 'left' };

        membrosLista.sort((a, b) => normalizarNome(a.nome).localeCompare(normalizarNome(b.nome), 'pt', { sensitivity: 'base' })).forEach(p => {
            const nomePessoaNorm = normalizarNome(p.nome);
            const rowDados = [sanitizarCelulaExcel(nomePessoaNorm), '', ''];
            let totalMinutosPessoa = 0;

            datasArray.forEach(d => {
                const regsDia = regsParaExportar.filter(r => normalizarNome(r.nome) === nomePessoaNorm && r.data === d.original);
                if (regsDia.length > 0) {
                    const minDia = regsDia.reduce((acc, r) => acc + calcularMinutos(r.entrada, r.saida), 0);
                    totalMinutosPessoa += minDia;
                    rowDados.push(formatarMinutosParaHoras(minDia));
                } else {
                    rowDados.push('');
                }
            });

            rowDados.push(formatarMinutosParaHoras(totalMinutosPessoa));

            const r = worksheet.addRow(rowDados);
            r.getCell(1).font = { size: 11 };
            for (let i = 4; i <= rowDados.length; i++) {
                r.getCell(i).alignment = { horizontal: 'center' };
            }
            r.getCell(colTotalIdx).font = { size: 11, bold: true };
        });
    }

    const membrosExtensao = listaFuncionarios.filter(p => padronizarEquipe(p.equipe) === 'Equipe de Extensão' && deveIncluirNoExcel(p));
    adicionarSecaoExcel('EXTENSÃO', 'FFFF0000', membrosExtensao);

    worksheet.addRow([]);

    const membrosPesquisa = listaFuncionarios.filter(p => padronizarEquipe(p.equipe) === 'Equipe de Pesquisa' && deveIncluirNoExcel(p));
    adicionarSecaoExcel('PESQUISA', 'FF548235', membrosPesquisa);

    const categoriasExtras = obterTodasCategorias().filter(c =>
        c !== 'Equipe de Extensão' && c !== 'Equipe de Pesquisa' && c !== 'Visitantes e Outros'
    );

    categoriasExtras.forEach(catNome => {
        const membrosExtra = listaFuncionarios.filter(p => padronizarEquipe(p.equipe) === catNome && deveIncluirNoExcel(p));
        if (membrosExtra.length > 0) {
            worksheet.addRow([]);
            adicionarSecaoExcel(catNome, 'FF0288D1', membrosExtra);
        }
    });

    const nomesJaListados = new Set(
        listaFuncionarios
            .filter(p => padronizarEquipe(p.equipe) !== 'Visitantes e Outros')
            .map(p => normalizarNome(p.nome))
    );
    const nomesOutrosComRegistro = new Set();
    regsParaExportar.forEach(r => {
        const n = normalizarNome(r.nome);
        if (n && !nomesJaListados.has(n)) nomesOutrosComRegistro.add(n);
    });

    if (nomesOutrosComRegistro.size > 0) {
        worksheet.addRow([]);
        const listaOutros = Array.from(nomesOutrosComRegistro).map(n => ({ nome: n }));
        adicionarSecaoExcel('VISITANTES / OUTROS', 'FF595959', listaOutros);
    }

    const hojeArq = obterDataHoraFortaleza().dataBR.replace(/\//g, '-');
    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `Frequencia_HOLOC_${hojeArq}.xlsx`);
}

// ==========================================
// MÓDULO DE CREDENCIAMENTO DE EVENTOS (SEM GPS)
// ==========================================
function aoDigitarSenhaEvento() {
    const input = document.getElementById('senhaEventoInput');
    if (!input) return;
    if (input.value === SENHA_PONTO_ATUAL) {
        sessionStorage.setItem('holoc_evento_senha_ok', SENHA_PONTO_ATUAL);
    }
}

function restaurarSessaoEvento() {
    const input = document.getElementById('senhaEventoInput');
    const salva = sessionStorage.getItem('holoc_evento_senha_ok');
    if (input && salva === SENHA_PONTO_ATUAL && !input.value) {
        input.value = SENHA_PONTO_ATUAL;
    }
}

function verificarAcessoEvento() {
    if (ehAdminAutenticado()) return true;
    const input = document.getElementById('senhaEventoInput');
    const digitada = input ? input.value : '';
    if (digitada === SENHA_PONTO_ATUAL) {
        sessionStorage.setItem('holoc_evento_senha_ok', SENHA_PONTO_ATUAL);
        return true;
    }
    alert(`🔒 Digite a senha da recepção (mesma senha do Ponto: "${DICA_SENHA_ATUAL}") para realizar esta ação.`);
    if (input) input.focus();
    return false;
}

function aplicarVisualConfigEvento() {
    const tituloEl = document.getElementById('tituloEventoExibido');
    const subtituloEl = document.getElementById('subtituloEventoExibido');
    const wrapperBanner = document.getElementById('wrapperBannerEvento');
    const imgBanner = document.getElementById('bannerEventoImg');

    if (tituloEl) tituloEl.textContent = configEventoAtual.titulo;
    if (subtituloEl) subtituloEl.textContent = configEventoAtual.subtitulo;

    if (wrapperBanner && imgBanner) {
        if (configEventoAtual.arteUrl) {
            imgBanner.src = configEventoAtual.arteUrl;
            wrapperBanner.style.display = 'block';
        } else {
            imgBanner.src = '';
            wrapperBanner.style.display = 'none';
        }
    }

    const inTit = document.getElementById('inputTituloEventoAdmin');
    const inSub = document.getElementById('inputSubtituloEventoAdmin');
    const inUrl = document.getElementById('inputArteUrlEventoAdmin');
    if (inTit) inTit.value = configEventoAtual.titulo;
    if (inSub) inSub.value = configEventoAtual.subtitulo;
    if (inUrl) inUrl.value = configEventoAtual.arteUrl;
}

function togglePainelEngrenagemEvento() {
    const painel = document.getElementById('painelEngrenagemEvento');
    if (!painel) return;
    const vaiAbrir = painel.style.display === 'none';
    if (vaiAbrir && !verificarAcessoEvento()) return;
    painel.style.display = vaiAbrir ? 'block' : 'none';
}

function carregarArquivoArteEvento(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const img = new Image();
        img.onload = function () {
            const canvas = document.createElement('canvas');
            const maxLargura = 1100;
            const escala = img.width > maxLargura ? (maxLargura / img.width) : 1;
            canvas.width = Math.round(img.width * escala);
            canvas.height = Math.round(img.height * escala);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            const dataUrlComprimida = canvas.toDataURL('image/jpeg', 0.8);
            const inUrl = document.getElementById('inputArteUrlEventoAdmin');
            if (inUrl) inUrl.value = dataUrlComprimida;
            alert('✅ Imagem carregada! Clique em "Salvar Arte e Informações" para aplicar.');
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function salvarConfiguracaoEvento() {
    if (!verificarAcessoEvento()) return;

    const titulo = normalizarNome(document.getElementById('inputTituloEventoAdmin').value) || 'Credenciamento de Eventos HOLOC';
    const subtitulo = normalizarNome(document.getElementById('inputSubtituloEventoAdmin').value) || 'Recepção e Controle de Presença (Sem restrição de GPS)';
    const arteUrl = (document.getElementById('inputArteUrlEventoAdmin').value || '').trim();

    dbEventosConfig.set({
        titulo,
        subtitulo,
        arteUrl,
        atualizadoEm: Date.now()
    }).then(() => {
        alert('✅ Arte e dados do evento atualizados com sucesso!');
    }).catch(err => alert('❌ Erro ao salvar configuração do evento: ' + err.message));
}

function normalizarTextoBusca(str) {
    return normalizarNome(str)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function mudarFiltroStatusEvento(novoFiltro, btnEl) {
    filtroStatusEvento = novoFiltro;
    document.querySelectorAll('.pill-filtro-evento').forEach(b => b.classList.remove('ativo'));
    if (btnEl) btnEl.classList.add('ativo');
    renderizarListaEvento();
}

function limparBuscaEvento() {
    const input = document.getElementById('buscaParticipanteEvento');
    if (input) input.value = '';
    renderizarListaEvento();
}

function renderizarListaEvento() {
    const container = document.getElementById('listaParticipantesEvento');
    const kpiTotal = document.getElementById('kpiEventoTotal');
    const kpiPres = document.getElementById('kpiEventoPresentes');
    const kpiPend = document.getElementById('kpiEventoPendentes');
    const inputBusca = document.getElementById('buscaParticipanteEvento');
    const btnLimpar = document.getElementById('btnLimparBuscaEvento');

    const total = listaParticipantesEvento.length;
    const presentes = listaParticipantesEvento.filter(p => !!p.presente).length;
    const pendentes = total - presentes;

    if (kpiTotal) kpiTotal.textContent = total;
    if (kpiPres) kpiPres.textContent = presentes;
    if (kpiPend) kpiPend.textContent = pendentes;

    if (!container) return;

    const termo = normalizarTextoBusca(inputBusca ? inputBusca.value : '');
    if (btnLimpar) btnLimpar.style.display = termo ? 'block' : 'none';

    const filtrados = listaParticipantesEvento
        .filter(p => {
            if (filtroStatusEvento === 'presentes' && !p.presente) return false;
            if (filtroStatusEvento === 'pendentes' && p.presente) return false;
            if (!termo) return true;
            const nomeNorm = normalizarTextoBusca(p.nome);
            const emailNorm = normalizarTextoBusca(p.email);
            return nomeNorm.includes(termo) || emailNorm.includes(termo);
        })
        .sort((a, b) => normalizarNome(a.nome).localeCompare(normalizarNome(b.nome), 'pt', { sensitivity: 'base' }));

    if (filtrados.length === 0) {
        container.innerHTML = `<div class="vazio">Nenhum participante encontrado.</div>`;
        return;
    }

    container.innerHTML = filtrados.map(p => {
        const origem = p.origem || 'Pré-inscrito';
        const acaoHtml = p.presente
            ? `<div class="status-credenciado-wrap">
                   <span class="tag-credenciado-ok">✅ Credenciado (${escaparHTML(p.horaCredenciamento || '')})</span>
                   <button type="button" class="btn-desfazer-checkin" onclick="alternarPresencaEvento('${escaparHTML(p.id)}', false)">Desfazer</button>
               </div>`
            : `<button type="button" class="btn-acao-checkin" onclick="alternarPresencaEvento('${escaparHTML(p.id)}', true)">🎟️ Credenciar</button>`;

        return `
            <div class="item-participante-evento ${p.presente ? 'presente' : ''}">
                <div>
                    <div class="participante-nome">
                        ${escaparHTML(p.nome)}
                        <span class="badge-origem-evento">${escaparHTML(origem)}</span>
                    </div>
                    <div class="participante-meta">${escaparHTML(p.email || 'Sem e-mail informado')}</div>
                </div>
                <div>${acaoHtml}</div>
            </div>
        `;
    }).join('');
}

function alternarPresencaEvento(id, marcarPresente) {
    if (!verificarAcessoEvento()) return;

    const { dataBR, horaStr } = obterDataHoraFortaleza();
    const dados = marcarPresente
        ? { presente: true, horaCredenciamento: `${dataBR} às ${horaStr}`, timestampCredenciamento: Date.now() }
        : { presente: false, horaCredenciamento: '', timestampCredenciamento: null };

    dbEventosParticipantes.child(id).update(dados)
        .catch(err => alert('❌ Erro ao atualizar credenciamento: ' + err.message));
}

function cadastrarPresencialEvento() {
    if (!verificarAcessoEvento()) return;

    const inputNome = document.getElementById('eventoNovoNome');
    const inputEmail = document.getElementById('eventoNovoEmail');
    const nome = normalizarNome(inputNome ? inputNome.value : '');
    const email = (inputEmail ? inputEmail.value : '').trim().toLowerCase();

    if (!nome) return alert('⚠️ Digite o nome completo do participante.');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return alert('⚠️ Digite um e-mail válido.');
    }

    const existente = listaParticipantesEvento.find(p =>
        (p.email && p.email.toLowerCase() === email) ||
        normalizarTextoBusca(p.nome) === normalizarTextoBusca(nome)
    );

    const { dataBR, horaStr } = obterDataHoraFortaleza();

    if (existente) {
        if (existente.presente) {
            return alert(`ℹ️ ${existente.nome} já está credenciado(a) (${existente.horaCredenciamento}).`);
        }
        dbEventosParticipantes.child(existente.id).update({
            presente: true,
            email: existente.email || email,
            horaCredenciamento: `${dataBR} às ${horaStr}`,
            timestampCredenciamento: Date.now()
        }).then(() => {
            inputNome.value = '';
            inputEmail.value = '';
            alert(`✅ ${existente.nome} já estava na lista e foi credenciado(a)!`);
        });
        return;
    }

    dbEventosParticipantes.push({
        nome,
        email,
        origem: 'Presencial',
        presente: true,
        horaCredenciamento: `${dataBR} às ${horaStr}`,
        timestampCredenciamento: Date.now(),
        criadoEm: Date.now()
    }).then(() => {
        inputNome.value = '';
        inputEmail.value = '';
    }).catch(err => alert('❌ Erro ao cadastrar participante: ' + err.message));
}

function lerArquivoCsvEvento(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const textarea = document.getElementById('textareaCsvEvento');
        if (textarea) textarea.value = e.target.result || '';
    };
    reader.readAsText(file, 'UTF-8');
}

function importarInscritosEvento() {
    if (!verificarAcessoEvento()) return;

    const textarea = document.getElementById('textareaCsvEvento');
    const conteudo = (textarea ? textarea.value : '').trim();
    if (!conteudo) return alert('⚠️ Selecione um arquivo CSV ou cole a lista de nomes e e-mails.');

    const linhas = conteudo.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const emailsExistentes = new Set(listaParticipantesEvento.map(p => (p.email || '').toLowerCase()).filter(Boolean));
    const nomesExistentes = new Set(listaParticipantesEvento.map(p => normalizarTextoBusca(p.nome)));

    let adicionados = 0;
    let ignorados = 0;

    linhas.forEach((linha, index) => {
        const separador = linha.includes(';') ? ';' : ',';
        const colunas = linha.split(separador).map(c => c.replace(/^"|"$/g, '').trim());
        const nome = normalizarNome(colunas[0] || '');
        const email = (colunas[1] || '').toLowerCase();

        if (!nome) return;
        if (index === 0 && (normalizarTextoBusca(nome) === 'nome' || normalizarTextoBusca(nome) === 'nome completo')) {
            return;
        }

        const chaveNome = normalizarTextoBusca(nome);
        if ((email && emailsExistentes.has(email)) || nomesExistentes.has(chaveNome)) {
            ignorados++;
            return;
        }

        if (email) emailsExistentes.add(email);
        nomesExistentes.add(chaveNome);
        adicionados++;

        dbEventosParticipantes.push({
            nome,
            email,
            origem: 'Pré-inscrito',
            presente: false,
            horaCredenciamento: '',
            criadoEm: Date.now()
        });
    });

    if (textarea) textarea.value = '';
    const fileInput = document.getElementById('inputCsvEvento');
    if (fileInput) fileInput.value = '';

    alert(`✅ Importação concluída!\n• Novos inscritos adicionados: ${adicionados}\n• Duplicados ignorados: ${ignorados}`);
}

function exportarCsvCredenciados() {
    if (listaParticipantesEvento.length === 0) {
        return alert('Não há participantes na lista do evento para exportar.');
    }

    const linhas = ['Nome;E-mail;Origem;Status;Horario Credenciamento'];
    [...listaParticipantesEvento]
        .sort((a, b) => normalizarNome(a.nome).localeCompare(normalizarNome(b.nome), 'pt', { sensitivity: 'base' }))
        .forEach(p => {
            const status = p.presente ? 'Presente' : 'Ausente';
            linhas.push(`"${sanitizarCelulaExcel(p.nome)}";"${sanitizarCelulaExcel(p.email || '')}";"${p.origem || 'Pré-inscrito'}";"${status}";"${p.horaCredenciamento || ''}"`);
        });

    const blob = new Blob(['\uFEFF' + linhas.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const hojeArq = obterDataHoraFortaleza().dataBR.replace(/\//g, '-');
    saveAs(blob, `Credenciamento_HOLOC_${hojeArq}.csv`);
}

function resetarEventoCompleto() {
    if (!verificarAcessoEvento()) return;

    const confirmacao = prompt(
        `🚨 ATENÇÃO: Você vai apagar todos os ${listaParticipantesEvento.length} participantes e resetar a arte do evento.\n\n` +
        `Um backup (.json) será baixado automaticamente antes de limpar.\n\n` +
        `Digite RESETAR para confirmar:`
    );

    if (confirmacao !== 'RESETAR') {
        return alert('Operação cancelada.');
    }

    const { dataISO, horaStr } = obterDataHoraFortaleza();
    const backup = {
        evento: configEventoAtual,
        exportadoEm: `${dataISO} ${horaStr} (America/Fortaleza)`,
        participantes: listaParticipantesEvento
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
    saveAs(blob, `Backup_Evento_HOLOC_${dataISO}_${horaStr.replace(/:/g, '-')}.json`);

    Promise.all([
        dbEventosParticipantes.remove(),
        dbEventosConfig.set({
            titulo: 'Credenciamento de Eventos HOLOC',
            subtitulo: 'Recepção e Controle de Presença (Sem restrição de GPS)',
            arteUrl: ''
        })
    ]).then(() => {
        alert('✅ Evento resetado com sucesso e backup salvo!');
    }).catch(err => alert('❌ Erro ao resetar evento: ' + err.message));
}
