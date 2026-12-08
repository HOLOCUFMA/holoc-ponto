/* ==========================================
   CONFIGURAÇÃO FIREBASE - HOLOC UFMA
   ========================================== */
const firebaseConfig = {
    apiKey: "AIzaSyBVXgtWCflU3lcnOF0hPa_xVgzHxLRJq3I",
    authDomain: "holocponto.firebaseapp.com",
    databaseURL: "https://holocponto-default-rtdb.firebaseio.com",
    projectId: "holocponto",
    storageBucket: "holocponto.firebasestorage.app",
    messagingSenderId: "956673310647",
    appId: "1:956673310647:web:10153381174019f0a27232"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.database();

/* ==========================================
   REFERÊNCIAS DO BANCO DE DADOS
   ========================================== */
const dbFuncionarios = db.ref('funcionarios');
const dbCategorias = db.ref('categorias');
const dbPeriodos = db.ref('periodos');
const dbConfig = db.ref('configuracoes');
const dbRegistros = db.ref('registros');
const dbEventos = db.ref('eventos');
const dbEventosConfig = db.ref('eventos/config');
const dbEventosParticipantes = db.ref('eventos/participantes');

/* ==========================================
   CONSTANTES, ÍCONES SVG E ESTADO GLOBAL
   ========================================== */
const FUSO_HORARIO = 'America/Fortaleza';
const COORDENADAS_PADRAO_HOLOC = {
    lat: -2.5332,
    lng: -44.2965
};
const TEMPO_INATIVIDADE_ADMIN_MS = 15 * 60 * 1000; // 15 minutos
const COTA_FIREBASE_SPARK_BYTES = 1024 * 1024 * 1024; // 1 GB
const NOS_SISTEMA_PONTO = ['funcionarios', 'categorias', 'periodos', 'configuracoes', 'registros', 'eventos'];

const SVG_ESTRELA = '<svg class="ico-svg" width="10" height="10" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
const SVG_SETA_DIREITA = '<svg class="ico-svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
const SVG_SETA_ESQUERDA = '<svg class="ico-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>';
const SVG_FECHAR = '<svg class="ico-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
const SVG_SALVAR = '<svg class="ico-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>';
const SVG_ARQUIVAR = '<svg class="ico-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="21 8 21 21 3 21 3 8"></polyline><rect x="1" y="3" width="22" height="5"></rect><line x1="10" y1="12" x2="14" y2="12"></line></svg>';
const SVG_LIXEIRA = '<svg class="ico-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';
const SVG_LISTA = '<svg class="ico-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect></svg>';
const SVG_CHECK = '<svg class="ico-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';

let listaFuncionarios = [];
let listaCategorias = ['Extensão', 'Pesquisa', 'Visitantes'];
let listaPeriodos = [];
let listaRegistros = [];
let snapshotBrutoRegistros = null;

let configuracoes = {
    senhaPonto: 'holoc2026',
    dicaSenha: 'A MESMA SENHA DOS COMPUTADORES',
    minutosEsquecimento: 30,
    raioMetros: 800,
    latBase: COORDENADAS_PADRAO_HOLOC.lat,
    lngBase: COORDENADAS_PADRAO_HOLOC.lng
};

let periodoPublicoSelecionado = 'todos';
let periodoAtivoSistemaId = 'todos';
let diasFechadosPublico = {};
let saidaSemEntradaPendente = null;
let timerAvisoEsquecimento = null;
let timerInatividadeAdmin = null;
let timerDebounceStorage = null;

// Estado do Painel de Foco (Rendimento Individual)
let integranteFocoAtual = null;
let mesFocoAtual = '';
let mesRendimentoDefinidoManualmente = false;

// Estado do Módulo de Eventos
let configEventoAtual = {
    titulo: 'Credenciamento de Eventos HOLOC',
    subtitulo: 'Recepção e Controle de Presença (Sem restrição de GPS)',
    arteUrl: ''
};
let listaParticipantesEvento = [];
let filtroStatusEventoAtual = 'todos';

/* ==========================================
   UTILITÁRIOS DE DATA, HORA E FORMATAÇÃO
   ========================================== */
function escaparHTML(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normalizarTexto(texto) {
    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function resolverVinculoFuncionario(f) {
    if (!f || typeof f !== 'object') return 'voluntario';
    if (f.bolsista === true || f.isBolsista === true) return 'bolsista';
    const raw = normalizarTexto(f.vinculo || f.tipo || f.cargo || f.categoriaVinculo || '');
    if (raw.includes('bolsista')) return 'bolsista';
    return 'voluntario';
}

function obterDataHoraFortaleza(dataBase = new Date()) {
    const partes = new Intl.DateTimeFormat('en-CA', {
        timeZone: FUSO_HORARIO,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    }).formatToParts(dataBase);

    const map = {};
    partes.forEach(p => {
        if (p.type !== 'literal') map[p.type] = p.value;
    });

    const horaAjustada = map.hour === '24' ? '00' : map.hour;
    const iso = `${map.year}-${map.month}-${map.day}`;
    const dataBR = `${map.day}/${map.month}/${map.year}`;
    const hora = `${horaAjustada}:${map.minute}:${map.second}`;
    const mesAno = `${map.year}-${map.month}`;

    return { iso, dataBR, hora, mesAno };
}

function extrairISODoRegistro(raw, chavesAncestrais = []) {
    const candidatos = [
        raw?.iso,
        raw?.dataISO,
        raw?.data_iso,
        raw?.data,
        raw?.date,
        raw?.dia,
        ...chavesAncestrais
    ];

    for (const c of candidatos) {
        if (c === null || c === undefined || c === '') continue;

        if (typeof c === 'number' && c > 1000000000) {
            const ms = c < 100000000000 ? c * 1000 : c;
            return obterDataHoraFortaleza(new Date(ms)).iso;
        }

        const limpo = String(c).trim();

        const mISO = limpo.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
        if (mISO) {
            return `${mISO[1]}-${mISO[2].padStart(2, '0')}-${mISO[3].padStart(2, '0')}`;
        }

        const mBR = limpo.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
        if (mBR) {
            const ano = mBR[3].length === 2 ? `20${mBR[3]}` : mBR[3];
            return `${ano}-${mBR[2].padStart(2, '0')}-${mBR[1].padStart(2, '0')}`;
        }
    }

    const ts = raw?.timestamp || raw?.createdAt || raw?.dataHora || raw?.horaRegistro;
    if (typeof ts === 'number' && ts > 1000000000) {
        const ms = ts < 100000000000 ? ts * 1000 : ts;
        return obterDataHoraFortaleza(new Date(ms)).iso;
    }

    return '';
}

function extrairHoraDeCampo(valor) {
    if (valor === null || valor === undefined || valor === '') return '';
    if (typeof valor === 'number' && valor > 1000000000) {
        const ms = valor < 100000000000 ? valor * 1000 : valor;
        return obterDataHoraFortaleza(new Date(ms)).hora;
    }
    const str = String(valor).trim();
    if (!str || str === '-' || normalizarTexto(str) === 'em aberto') return '';
    const matchHora = str.match(/(\d{1,2}:\d{2}(?::\d{2})?)/);
    if (matchHora) {
        const partes = matchHora[1].split(':');
        const h = partes[0].padStart(2, '0');
        const m = partes[1].padStart(2, '0');
        const s = (partes[2] || '00').padStart(2, '0');
        return `${h}:${m}:${s}`;
    }
    return str;
}

function ehObjetoRegistroFolha(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    const chaves = Object.keys(obj);
    const indicadores = [
        'nome', 'funcionario', 'integrante', 'pessoa', 'usuario', 'colaborador',
        'funcionarioId', 'idFuncionario', 'pessoaId',
        'entrada', 'horaEntrada', 'hora_entrada', 'checkin',
        'saida', 'horaSaida', 'hora_saida', 'checkout',
        'hora', 'horario', 'tipo', 'acao', 'minutos', 'duracao'
    ];
    return chaves.some(k => indicadores.includes(k));
}

function coletarFolhasRegistros(no, caminho = [], acumulador = []) {
    if (!no || typeof no !== 'object') return acumulador;

    if (ehObjetoRegistroFolha(no)) {
        acumulador.push({
            id: caminho.join('/'),
            chavesAncestrais: caminho.slice(0, -1),
            raw: no
        });
        return acumulador;
    }

    if (caminho.length >= 4) return acumulador;

    Object.entries(no).forEach(([chave, filho]) => {
        if (filho && typeof filho === 'object') {
            coletarFolhasRegistros(filho, [...caminho, chave], acumulador);
        }
    });

    return acumulador;
}

function processarRegistrosBrutos(val) {
    if (!val || typeof val !== 'object') return [];

    const mapaIdParaNome = {};
    listaFuncionarios.forEach(f => {
        mapaIdParaNome[f.id] = f.nome;
    });

    const folhas = coletarFolhasRegistros(val);
    const registrosCompletos = [];
    const batidasIndividuais = [];

    folhas.forEach(({ id, chavesAncestrais, raw }) => {
        const idRef = raw.funcionarioId || raw.idFuncionario || raw.pessoaId || raw.uid || '';
        let nome = String(
            raw.nome || raw.funcionario || raw.integrante || raw.pessoa || raw.usuario || raw.colaborador || ''
        ).trim();

        if (!nome && idRef && mapaIdParaNome[idRef]) {
            nome = mapaIdParaNome[idRef];
        }
        if (!nome) {
            const ancestralPessoa = chavesAncestrais.find(c => mapaIdParaNome[c]);
            if (ancestralPessoa) nome = mapaIdParaNome[ancestralPessoa];
        }

        const iso = extrairISODoRegistro(raw, chavesAncestrais);

        // Verifica se é batida individual (ex: { nome, data, hora, tipo: 'Entrada' })
        if (raw.tipo && !raw.entrada && !raw.horaEntrada && !raw.hora_entrada) {
            const horaBatida = extrairHoraDeCampo(raw.hora || raw.horario || raw.timestamp);
            const tipoNorm = normalizarTexto(raw.tipo);
            batidasIndividuais.push({
                id,
                nome,
                iso,
                hora: horaBatida,
                isSaida: tipoNorm.includes('saida'),
                autoGerado: Boolean(raw.autoGerado)
            });
            return;
        }

        const entrada = extrairHoraDeCampo(raw.entrada || raw.horaEntrada || raw.hora_entrada || raw.checkin || raw.hora);
        const saida = extrairHoraDeCampo(raw.saida || raw.horaSaida || raw.hora_saida || raw.checkout);

        const minBruto = Number(raw.minutos ?? raw.duracaoMinutos ?? raw.duracao ?? 0);
        const minutos = saida
            ? (minBruto > 0 ? minBruto : calcularMinutos(entrada, saida))
            : 0;

        if (!nome && !entrada) return;

        registrosCompletos.push({
            id,
            nome,
            iso,
            data: raw.data || formatarDataBR(iso),
            entrada,
            saida,
            minutos,
            autoGerado: Boolean(raw.autoGerado)
        });
    });

    // Pareia batidas individuais caso o banco tenha salvo Entrada e Saída como documentos separados
    if (batidasIndividuais.length > 0) {
        batidasIndividuais.sort((a, b) => {
            const c1 = (a.iso || '').localeCompare(b.iso || '');
            if (c1 !== 0) return c1;
            return (a.hora || '').localeCompare(b.hora || '');
        });

        const abertos = {};
        batidasIndividuais.forEach(b => {
            const chave = `${normalizarTexto(b.nome)}__${b.iso}`;
            if (!b.isSaida) {
                if (abertos[chave]) {
                    registrosCompletos.push(abertos[chave]);
                }
                abertos[chave] = {
                    id: b.id,
                    nome: b.nome,
                    iso: b.iso,
                    data: formatarDataBR(b.iso),
                    entrada: b.hora,
                    saida: '',
                    minutos: 0,
                    autoGerado: b.autoGerado
                };
            } else if (abertos[chave]) {
                const reg = abertos[chave];
                reg.saida = b.hora;
                reg.minutos = calcularMinutos(reg.entrada, b.hora);
                registrosCompletos.push(reg);
                delete abertos[chave];
            } else {
                registrosCompletos.push({
                    id: b.id,
                    nome: b.nome,
                    iso: b.iso,
                    data: formatarDataBR(b.iso),
                    entrada: b.hora,
                    saida: b.hora,
                    minutos: Number(configuracoes.minutosEsquecimento) || 30,
                    autoGerado: true
                });
            }
        });

        Object.values(abertos).forEach(reg => registrosCompletos.push(reg));
    }

    return registrosCompletos.sort((a, b) => {
        const cmpData = (b.iso || '').localeCompare(a.iso || '');
        if (cmpData !== 0) return cmpData;
        return (b.entrada || '').localeCompare(a.entrada || '');
    });
}

function formatarDataBR(iso) {
    if (!iso || !iso.includes('-')) return iso || '';
    const [ano, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${ano}`;
}

function converterHorarioParaSegundos(horario) {
    if (!horario || typeof horario !== 'string') return null;
    const limpo = horario.trim();
    if (!limpo || limpo === '-' || normalizarTexto(limpo) === 'em aberto') return null;
    const partes = limpo.split(':').map(Number);
    if (partes.length < 2 || partes.some(isNaN)) return null;
    const h = partes[0] || 0;
    const m = partes[1] || 0;
    const s = partes[2] || 0;
    return h * 3600 + m * 60 + s;
}

function calcularMinutos(entrada, saida) {
    const segIni = converterHorarioParaSegundos(entrada);
    const segFim = converterHorarioParaSegundos(saida);
    if (segIni === null || segFim === null) return 0;

    let diffSeg = segFim - segIni;
    if (diffSeg < 0) diffSeg += 24 * 3600;
    return Math.max(0, Math.round(diffSeg / 60));
}

function formatarMinutosHoras(minutosTotal) {
    const min = Math.max(0, Math.round(Number(minutosTotal) || 0));
    const h = Math.floor(min / 60);
    const m = min % 60;
    return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
}

function obterClasseEquipe(equipe) {
    const norm = normalizarTexto(equipe);
    if (norm.includes('extensao')) return 'extensao';
    if (norm.includes('pesquisa')) return 'pesquisa';
    return 'outros';
}

/* ==========================================
   MONITOR DE ARMAZENAMENTO FIREBASE (1 GB)
   ========================================== */
function calcularBytesObjetoJSON(obj) {
    if (obj === null || obj === undefined) return 0;
    try {
        const str = JSON.stringify(obj);
        if (typeof TextEncoder !== 'undefined') {
            return new TextEncoder().encode(str).length;
        }
        return unescape(encodeURIComponent(str)).length;
    } catch (e) {
        return 0;
    }
}

function formatarBytesStorage(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(2).replace('.', ',')} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} GB`;
}

function formatarPercentualStorage(pct) {
    return `${pct.toFixed(2).replace('.', ',')}%`;
}

function agendarAtualizacaoStorageAdmin() {
    const painelAdm = document.getElementById('painelAdmin');
    if (!painelAdm || painelAdm.style.display === 'none') return;

    clearTimeout(timerDebounceStorage);
    timerDebounceStorage = setTimeout(() => {
        atualizarMonitorArmazenamentoFirebase();
    }, 600);
}

async function atualizarMonitorArmazenamentoFirebase() {
    const resumoEl = document.getElementById('resumoStorageTotal');
    const segPonto = document.getElementById('segStoragePonto');
    const segIA = document.getElementById('segStorageIA');
    const segLivre = document.getElementById('segStorageLivre');
    const legPonto = document.getElementById('legendaStoragePonto');
    const legIA = document.getElementById('legendaStorageIA');
    const legLivre = document.getElementById('legendaStorageLivre');
    const btnRefresh = document.getElementById('btnAtualizarStorage');

    if (!resumoEl) return;

    if (btnRefresh) btnRefresh.disabled = true;
    resumoEl.textContent = 'Calculando...';

    let bytesPonto = 0;
    let bytesIA = 0;

    try {
        const snapRaiz = await db.ref('/').once('value');
        const dadosRaiz = snapRaiz.val() || {};

        Object.entries(dadosRaiz).forEach(([chave, valor]) => {
            const tamanhoNo = calcularBytesObjetoJSON({ [chave]: valor });
            if (NOS_SISTEMA_PONTO.includes(chave)) {
                bytesPonto += tamanhoNo;
            } else {
                bytesIA += tamanhoNo;
            }
        });
    } catch (erroRaiz) {
        bytesPonto = calcularBytesObjetoJSON({
            funcionarios: listaFuncionarios,
            categorias: listaCategorias,
            periodos: listaPeriodos,
            configuracoes,
            registros: listaRegistros,
            eventos: { config: configEventoAtual, participantes: listaParticipantesEvento }
        });

        const nosIaConhecidos = ['groq_stats', 'ia_holoc', 'assistente', 'conversas', 'instagram_posts', 'knowledge_base'];
        for (const noIa of nosIaConhecidos) {
            try {
                const snap = await db.ref(noIa).once('value');
                if (snap.exists()) {
                    bytesIA += calcularBytesObjetoJSON({ [noIa]: snap.val() });
                }
            } catch (_) {
                // Ignora nó inacessível
            }
        }
    } finally {
        if (btnRefresh) btnRefresh.disabled = false;
    }

    const totalUsado = bytesPonto + bytesIA;
    const bytesLivres = Math.max(0, COTA_FIREBASE_SPARK_BYTES - totalUsado);

    const pctPonto = (bytesPonto / COTA_FIREBASE_SPARK_BYTES) * 100;
    const pctIA = (bytesIA / COTA_FIREBASE_SPARK_BYTES) * 100;
    const pctLivre = Math.max(0, 100 - pctPonto - pctIA);

    const larguraPonto = bytesPonto > 0 ? Math.max(1.5, Math.min(97, pctPonto)) : 0;
    const larguraIA = bytesIA > 0 ? Math.max(1.5, Math.min(97 - larguraPonto, pctIA)) : 0;
    const larguraLivre = Math.max(0, 100 - larguraPonto - larguraIA);

    if (segPonto) segPonto.style.width = `${larguraPonto}%`;
    if (segIA) segIA.style.width = `${larguraIA}%`;
    if (segLivre) segLivre.style.width = `${larguraLivre}%`;

    if (resumoEl) {
        resumoEl.textContent = `${formatarBytesStorage(totalUsado)} / 1,00 GB (${formatarPercentualStorage(pctPonto + pctIA)})`;
    }
    if (legPonto) {
        legPonto.textContent = `Sistema de Ponto: ${formatarBytesStorage(bytesPonto)} (${formatarPercentualStorage(pctPonto)})`;
    }
    if (legIA) {
        legIA.textContent = `IA do HOLOC: ${formatarBytesStorage(bytesIA)} (${formatarPercentualStorage(pctIA)})`;
    }
    if (legLivre) {
        legLivre.textContent = `Disponível: ${formatarBytesStorage(bytesLivres)} (${formatarPercentualStorage(pctLivre)})`;
    }
}

/* ==========================================
   NAVEGAÇÃO ENTRE ABAS PRINCIPAIS
   ========================================== */
function alternarAbaPrincipal(aba) {
    const abaPonto = document.getElementById('conteudoAbaPonto');
    const abaEventos = document.getElementById('conteudoAbaEventos');
    const btnPonto = document.getElementById('tabBtnPonto');
    const btnEventos = document.getElementById('tabBtnEventos');

    const isEventos = aba === 'eventos';
    if (abaPonto) abaPonto.style.display = isEventos ? 'none' : 'block';
    if (abaEventos) abaEventos.style.display = isEventos ? 'block' : 'none';
    if (btnPonto) btnPonto.classList.toggle('ativa', !isEventos);
    if (btnEventos) btnEventos.classList.toggle('ativa', isEventos);
}

/* ==========================================
   LISTENERS EM TEMPO REAL (FIREBASE)
   ========================================== */
function reconstruirRegistrosEAtualizar() {
    listaRegistros = processarRegistrosBrutos(snapshotBrutoRegistros);
    atualizarSelectDatasHistorico();
    atualizarTudoInterface();
}

function iniciarListenersFirebase() {
    dbConfig.on('value', snapshot => {
        const val = snapshot.val() || {};
        configuracoes = {
            ...configuracoes,
            ...val,
            minutosEsquecimento: Number(val.minutosEsquecimento) || 30,
            raioMetros: Number(val.raioMetros) || 800,
            latBase: val.latBase !== undefined ? Number(val.latBase) : COORDENADAS_PADRAO_HOLOC.lat,
            lngBase: val.lngBase !== undefined ? Number(val.lngBase) : COORDENADAS_PADRAO_HOLOC.lng
        };

        const inputSenhaPonto = document.getElementById('senhaPonto');
        const inputSenhaEvento = document.getElementById('senhaEventoInput');
        if (inputSenhaPonto && configuracoes.dicaSenha) {
            inputSenhaPonto.placeholder = configuracoes.dicaSenha;
        }
        if (inputSenhaEvento && configuracoes.dicaSenha) {
            inputSenhaEvento.placeholder = configuracoes.dicaSenha;
        }

        atualizarCamposConfigAdmin();
        agendarAtualizacaoStorageAdmin();
    });

    dbCategorias.on('value', snapshot => {
        const val = snapshot.val();
        if (val) {
            const lista = Object.values(val)
                .map(item => (typeof item === 'string' ? item : item?.nome))
                .filter(Boolean);
            listaCategorias = lista.length ? lista : ['Extensão', 'Pesquisa', 'Visitantes'];
        } else {
            listaCategorias = ['Extensão', 'Pesquisa', 'Visitantes'];
        }
        atualizarSelectsCategorias();
        renderizarCategoriasAdmin();
        atualizarTudoInterface();
        agendarAtualizacaoStorageAdmin();
    });

    dbPeriodos.on('value', snapshot => {
        const val = snapshot.val() || {};
        listaPeriodos = Object.entries(val).map(([id, p]) => ({
            id,
            ...p,
            inicio: extrairISODoRegistro({ iso: p.inicio, data: p.inicio }) || p.inicio || ''
        })).sort((a, b) => (b.inicio || '').localeCompare(a.inicio || ''));

        const ativo = listaPeriodos.find(p => p.ativo);
        periodoAtivoSistemaId = ativo ? ativo.id : 'todos';

        if (periodoPublicoSelecionado === 'todos' && ativo) {
            periodoPublicoSelecionado = ativo.id;
        }

        atualizarSelectsPeriodos();
        renderizarPeriodosAdmin();
        atualizarTudoInterface();
        agendarAtualizacaoStorageAdmin();
    });

    dbFuncionarios.on('value', snapshot => {
        const val = snapshot.val() || {};
        listaFuncionarios = Object.entries(val).map(([id, f]) => ({
            id,
            nome: String(f.nome || '').trim(),
            equipe: String(f.equipe || 'Extensão').trim(),
            vinculo: resolverVinculoFuncionario(f),
            arquivado: Boolean(f.arquivado)
        })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

        if (snapshotBrutoRegistros) {
            listaRegistros = processarRegistrosBrutos(snapshotBrutoRegistros);
            atualizarSelectDatasHistorico();
        }

        atualizarDropdownNomes();
        atualizarSelectsFuncionariosAdmin();
        renderizarTabelasPessoasAdmin();
        atualizarTudoInterface();
        agendarAtualizacaoStorageAdmin();
    });

    dbRegistros.on('value', async snapshot => {
        let val = snapshot.val();

        // Fallback caso os registros estejam em outro nó na raiz (ex: 'pontos' ou 'historico')
        if (!val) {
            const nosAlternativos = ['pontos', 'ponto', 'historico', 'batidas', 'registros_ponto'];
            for (const nomeNo of nosAlternativos) {
                try {
                    const snapAlt = await db.ref(nomeNo).once('value');
                    if (snapAlt.exists()) {
                        val = snapAlt.val();
                        break;
                    }
                } catch (_) {
                    // Ignora
                }
            }
        }

        snapshotBrutoRegistros = val || {};
        reconstruirRegistrosEAtualizar();
        agendarAtualizacaoStorageAdmin();
    });

    dbEventosConfig.on('value', snapshot => {
        const val = snapshot.val() || {};
        configEventoAtual = {
            titulo: val.titulo || 'Credenciamento de Eventos HOLOC',
            subtitulo: val.subtitulo || 'Recepção e Controle de Presença (Sem restrição de GPS)',
            arteUrl: val.arteUrl || ''
        };
        aplicarConfigEventoNaInterface();
        agendarAtualizacaoStorageAdmin();
    });

    dbEventosParticipantes.on('value', snapshot => {
        const val = snapshot.val() || {};
        listaParticipantesEvento = Object.entries(val).map(([id, p]) => ({
            id,
            nome: p.nome || '',
            email: p.email || '',
            presente: Boolean(p.presente),
            horaCheckin: p.horaCheckin || '',
            origem: p.origem || 'Lista'
        })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

        renderizarListaEvento();
        agendarAtualizacaoStorageAdmin();
    });
}

function atualizarTudoInterface() {
    atualizarQuadrosHorasLaterais();
    atualizarBadgePresencaAgora();
    atualizarTabelaPrincipal();
    atualizarTabelaAdmin();
    atualizarRendimentoIndividual();
}

/* ==========================================
   FILTRAGEM DE REGISTROS POR PERÍODO
   ========================================== */
function obterRegistrosFiltradosPorPeriodo(periodoId) {
    if (!periodoId || periodoId === 'todos') {
        return [...listaRegistros];
    }

    const idx = listaPeriodos.findIndex(p => p.id === periodoId);
    if (idx === -1) return [...listaRegistros];

    const periodoAlvo = listaPeriodos[idx];
    const dataInicio = periodoAlvo.inicio || '0000-00-00';
    const periodoSeguinte = idx > 0 ? listaPeriodos[idx - 1] : null;
    const dataFimExclusiva = periodoSeguinte ? periodoSeguinte.inicio : '9999-12-31';

    return listaRegistros.filter(r => {
        const iso = r.iso || '';
        return iso >= dataInicio && iso < dataFimExclusiva;
    });
}

function atualizarSelectsPeriodos() {
    const selPublico = document.getElementById('seletorPeriodoPublico');
    const selExcel = document.getElementById('selectPeriodoExcel');
    const labelAtivo = document.getElementById('labelPeriodoAtivoPublico');
    const badgeAdmin = document.getElementById('badgePeriodoAtivoAdmin');

    const opcoesHtml = [
        '<option value="todos">Todos os Registros</option>',
        ...listaPeriodos.map(p => {
            const sufixo = p.ativo ? ' (Ativo)' : '';
            return `<option value="${escaparHTML(p.id)}">${escaparHTML(p.nome)}${sufixo}</option>`;
        })
    ].join('');

    if (selPublico) {
        selPublico.innerHTML = opcoesHtml;
        if ([...selPublico.options].some(o => o.value === periodoPublicoSelecionado)) {
            selPublico.value = periodoPublicoSelecionado;
        }
    }

    if (selExcel) {
        selExcel.innerHTML = opcoesHtml;
        if (periodoAtivoSistemaId && [...selExcel.options].some(o => o.value === periodoAtivoSistemaId)) {
            selExcel.value = periodoAtivoSistemaId;
        }
    }

    const periodoAtualObj = listaPeriodos.find(p => p.id === periodoPublicoSelecionado);
    if (labelAtivo) {
        labelAtivo.textContent = periodoAtualObj
            ? `Período: ${periodoAtualObj.nome} (desde ${formatarDataBR(periodoAtualObj.inicio)})`
            : 'Período: Geral (Todos os registros)';
    }

    const periodoSistemaObj = listaPeriodos.find(p => p.id === periodoAtivoSistemaId);
    if (badgeAdmin) {
        badgeAdmin.textContent = periodoSistemaObj
            ? periodoSistemaObj.nome
            : 'Geral (sem marcos)';
    }
}

function aoMudarPeriodoPublico() {
    const sel = document.getElementById('seletorPeriodoPublico');
    periodoPublicoSelecionado = sel ? sel.value : 'todos';
    atualizarSelectsPeriodos();
    atualizarQuadrosHorasLaterais();
    atualizarTabelaPrincipal();
}

/* ==========================================
   QUADROS LATERAIS E PRESENÇA EM TEMPO REAL
   ========================================== */
function atualizarBadgePresencaAgora() {
    const { iso: hojeISO } = obterDataHoraFortaleza();
    const presentesHoje = listaRegistros.filter(r => r.iso === hojeISO && !r.saida);
    const nomesUnicos = [...new Set(presentesHoje.map(r => r.nome))];

    const dot = document.getElementById('dotPresencaHeader');
    const texto = document.getElementById('textoPresentesAgora');

    if (texto) {
        texto.textContent = nomesUnicos.length === 1
            ? '1 no HOLOC agora'
            : `${nomesUnicos.length} no HOLOC agora`;
    }
    if (dot) {
        dot.style.backgroundColor = nomesUnicos.length > 0 ? '#22c55e' : '#6b7280';
        dot.style.boxShadow = nomesUnicos.length > 0 ? '0 0 8px #22c55e' : 'none';
    }
}

function atualizarQuadrosHorasLaterais() {
    const { iso: hojeISO } = obterDataHoraFortaleza();
    const registrosPeriodo = obterRegistrosFiltradosPorPeriodo(periodoPublicoSelecionado);

    const mapaMinutos = {};
    const presentesAgoraSet = new Set();

    registrosPeriodo.forEach(r => {
        const chaveNome = normalizarTexto(r.nome);
        if (!chaveNome) return;
        if (!mapaMinutos[chaveNome]) mapaMinutos[chaveNome] = 0;
        if (r.saida) {
            mapaMinutos[chaveNome] += r.minutos || 0;
        } else if (r.iso === hojeISO) {
            presentesAgoraSet.add(chaveNome);
        }
    });

    const periodoObj = listaPeriodos.find(p => p.id === periodoPublicoSelecionado);
    const textoRange = periodoObj
        ? `Desde ${formatarDataBR(periodoObj.inicio)}`
        : 'Acumulado geral';

    const rangeExt = document.getElementById('dataRangeExtensao');
    const rangePesq = document.getElementById('dataRangePesquisa');
    if (rangeExt) rangeExt.textContent = textoRange;
    if (rangePesq) rangePesq.textContent = textoRange;

    const ativos = listaFuncionarios.filter(f => !f.arquivado);
    const extensao = ativos.filter(f => obterClasseEquipe(f.equipe) === 'extensao');
    const pesquisa = ativos.filter(f => obterClasseEquipe(f.equipe) === 'pesquisa');
    const outros = ativos.filter(f => obterClasseEquipe(f.equipe) === 'outros');

    renderizarListaLateral('listaHorasExtensao', extensao, mapaMinutos, presentesAgoraSet);
    renderizarListaLateral('listaHorasPesquisa', pesquisa, mapaMinutos, presentesAgoraSet);

    const containerExtras = document.getElementById('quadrosExtrasContainer');
    if (containerExtras) {
        if (!outros.length) {
            containerExtras.innerHTML = '';
        } else {
            const grupos = {};
            outros.forEach(p => {
                const eq = p.equipe || 'Outros';
                if (!grupos[eq]) grupos[eq] = [];
                grupos[eq].push(p);
            });

            containerExtras.innerHTML = Object.entries(grupos).map(([nomeEquipe, membros]) => {
                const itensHtml = membros.map(m => montarItemLateralHTML(m, mapaMinutos, presentesAgoraSet)).join('');
                return `
                    <aside class="quadro-lateral quadro-extra">
                        <div class="quadro-header">
                            <span class="badge-equipe-pill">${escaparHTML(nomeEquipe.toUpperCase())}</span>
                            <div class="data-range">${escaparHTML(textoRange)}</div>
                        </div>
                        <ul class="lista-horas">${itensHtml}</ul>
                    </aside>
                `;
            }).join('');
        }
    }
}

function renderizarListaLateral(ulId, membros, mapaMinutos, presentesAgoraSet) {
    const ul = document.getElementById(ulId);
    if (!ul) return;

    if (!membros.length) {
        ul.innerHTML = '<li class="vazio" style="justify-content:center;">Nenhum integrante ativo</li>';
        return;
    }

    ul.innerHTML = membros
        .map(m => montarItemLateralHTML(m, mapaMinutos, presentesAgoraSet))
        .join('');
}

function montarItemLateralHTML(membro, mapaMinutos, presentesAgoraSet) {
    const chaveNome = normalizarTexto(membro.nome);
    const totalMin = mapaMinutos[chaveNome] || 0;
    const online = presentesAgoraSet.has(chaveNome);
    const isBolsista = membro.vinculo === 'bolsista';

    return `
        <li class="${online ? 'ativo-agora' : ''}">
            <div class="nome-wrap">
                ${online ? '<span class="dot-online" title="Presente no HOLOC agora"></span>' : ''}
                ${isBolsista ? `<span class="selo-bolsista-ico" title="Bolsista">${SVG_ESTRELA}</span>` : ''}
                <span class="nome" title="${escaparHTML(membro.nome)}">${escaparHTML(membro.nome)}</span>
            </div>
            <span class="horas">${formatarMinutosHoras(totalMin)}</span>
        </li>
    `;
}

/* ==========================================
   SELETOR CUSTOMIZADO DE NOMES
   ========================================== */
function atualizarDropdownNomes() {
    const ativos = listaFuncionarios.filter(f => !f.arquivado);
    const filtro = normalizarTexto(document.getElementById('filtroDropdownNome')?.value || '');
    const selecionadoAtual = document.getElementById('nomeFuncionario')?.value || '';

    const filtrados = filtro
        ? ativos.filter(f => normalizarTexto(f.nome).includes(filtro))
        : ativos;

    const ext = filtrados.filter(f => obterClasseEquipe(f.equipe) === 'extensao');
    const pesq = filtrados.filter(f => obterClasseEquipe(f.equipe) === 'pesquisa');
    const outros = filtrados.filter(f => obterClasseEquipe(f.equipe) === 'outros');

    const renderOpcoes = (lista, classe) => {
        if (!lista.length) {
            return '<div class="vazio-coluna-dropdown">Nenhum nome encontrado</div>';
        }
        return lista.map(p => {
            const sel = p.nome === selecionadoAtual ? 'selecionado' : '';
            const seloBolsista = p.vinculo === 'bolsista'
                ? `<span class="selo-bolsista-ico" title="Bolsista">${SVG_ESTRELA}</span>`
                : '';
            return `
                <button type="button" class="opcao-nome-btn ${classe} ${sel}" data-nome="${escaparHTML(p.nome)}">
                    ${seloBolsista}
                    <span class="nome-opt-texto">${escaparHTML(p.nome)}</span>
                </button>
            `;
        }).join('');
    };

    const elExt = document.getElementById('listaDropdownExtensao');
    const elPesq = document.getElementById('listaDropdownPesquisa');
    const elOutros = document.getElementById('listaDropdownOutros');
    const boxOutros = document.getElementById('boxDropdownOutros');

    if (elExt) elExt.innerHTML = renderOpcoes(ext, 'extensao');
    if (elPesq) elPesq.innerHTML = renderOpcoes(pesq, 'pesquisa');
    if (elOutros) elOutros.innerHTML = renderOpcoes(outros, 'outros');
    if (boxOutros) boxOutros.style.display = outros.length ? 'block' : 'none';

    if (selecionadoAtual) {
        const pessoaSel = listaFuncionarios.find(f => f.nome === selecionadoAtual);
        const tagEl = document.getElementById('tagEquipeSelecionada');
        if (pessoaSel && tagEl) {
            const classe = obterClasseEquipe(pessoaSel.equipe);
            tagEl.textContent = pessoaSel.vinculo === 'bolsista'
                ? `${pessoaSel.equipe} • Bolsista`
                : pessoaSel.equipe;
            tagEl.className = `seletor-nome-tag-equipe tag-${classe}`;
        }
    }
}

function toggleDropdownNome(forcarEstado) {
    const painel = document.getElementById('painelDropdownNome');
    const trigger = document.getElementById('triggerNomeFuncionario');
    if (!painel || !trigger) return;

    const abrir = typeof forcarEstado === 'boolean'
        ? forcarEstado
        : !painel.classList.contains('aberto');

    painel.classList.toggle('aberto', abrir);
    trigger.classList.toggle('aberto', abrir);
    trigger.setAttribute('aria-expanded', String(abrir));

    if (abrir) {
        const inputBusca = document.getElementById('filtroDropdownNome');
        if (inputBusca) {
            inputBusca.value = '';
            atualizarDropdownNomes();
            setTimeout(() => inputBusca.focus(), 50);
        }
    }
}

function filtrarOpcoesDropdownNome() {
    atualizarDropdownNomes();
}

function selecionarNomeDropdown(nome) {
    const pessoa = listaFuncionarios.find(f => f.nome === nome);
    const inputHidden = document.getElementById('nomeFuncionario');
    const textoEl = document.getElementById('textoNomeSelecionado');
    const tagEl = document.getElementById('tagEquipeSelecionada');

    if (inputHidden) inputHidden.value = nome;

    if (textoEl && pessoa) {
        const classe = obterClasseEquipe(pessoa.equipe);
        textoEl.textContent = pessoa.nome;
        textoEl.className = `seletor-nome-texto cor-${classe}`;
    }

    if (tagEl && pessoa) {
        const classe = obterClasseEquipe(pessoa.equipe);
        tagEl.textContent = pessoa.vinculo === 'bolsista'
            ? `${pessoa.equipe} • Bolsista`
            : pessoa.equipe;
        tagEl.className = `seletor-nome-tag-equipe tag-${classe}`;
        tagEl.style.display = 'inline-block';
    }

    toggleDropdownNome(false);
    atualizarDropdownNomes();
    verificarPendenciasSaidaAnteriores(nome);
}

document.addEventListener('click', e => {
    const btnOpcao = e.target.closest('.opcao-nome-btn');
    if (btnOpcao && btnOpcao.dataset.nome) {
        selecionarNomeDropdown(btnOpcao.dataset.nome);
        return;
    }

    const wrapper = document.getElementById('seletorNomeWrapper');
    const painel = document.getElementById('painelDropdownNome');
    if (wrapper && painel && painel.classList.contains('aberto') && !wrapper.contains(e.target)) {
        toggleDropdownNome(false);
    }
});

function verificarPendenciasSaidaAnteriores(nome) {
    const aviso = document.getElementById('avisoSaidaPendente');
    const texto = document.getElementById('textoSaidaPendente');
    if (!aviso || !texto) return;

    const { iso: hojeISO } = obterDataHoraFortaleza();
    const chaveNome = normalizarTexto(nome);
    const pendentes = listaRegistros.filter(r => normalizarTexto(r.nome) === chaveNome && !r.saida && r.iso < hojeISO);

    if (pendentes.length > 0) {
        const maisRecente = pendentes[0];
        texto.innerHTML = `<strong>Atenção, ${escaparHTML(nome)}:</strong> há uma entrada em aberto no dia <strong>${formatarDataBR(maisRecente.iso)}</strong> (às ${escaparHTML(maisRecente.entrada)}) sem saída registrada.`;
        aviso.style.display = 'flex';
    } else {
        aviso.style.display = 'none';
    }
}

/* ==========================================
   GEOLOCALIZAÇÃO (GPS) E REGISTRO DE PONTO
   ========================================== */
function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function obterPosicaoGPS() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error('Geolocalização não suportada neste navegador.'));
            return;
        }
        navigator.geolocation.getCurrentPosition(
            pos => resolve(pos.coords),
            err => reject(err),
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
        );
    });
}

function exibirFeedbackPonto(mensagem, tipo = 'sucesso') {
    const box = document.getElementById('mensagemFeedback');
    if (!box) return;
    box.textContent = mensagem;
    box.className = `mensagem-feedback ${tipo}`;
    box.style.display = 'block';
}

function exibirAvisoEsquecimento(htmlMensagem) {
    const box = document.getElementById('avisoEsquecimentoGrande');
    const texto = document.getElementById('textoAvisoEsquecimento');
    const barra = document.getElementById('barraProgressoAviso');
    if (!box || !texto || !barra) return;

    texto.innerHTML = htmlMensagem;
    box.style.display = 'block';

    barra.classList.remove('animar');
    void barra.offsetWidth;
    barra.classList.add('animar');

    clearTimeout(timerAvisoEsquecimento);
    timerAvisoEsquecimento = setTimeout(() => {
        box.style.display = 'none';
    }, 5000);
}

async function registrarPonto(tipo) {
    const nome = (document.getElementById('nomeFuncionario')?.value || '').trim();
    const senhaDigitada = (document.getElementById('senhaPonto')?.value || '').trim();

    if (!nome) {
        exibirFeedbackPonto('Selecione o seu nome na lista antes de registrar o ponto.', 'erro');
        return;
    }

    if (!senhaDigitada || senhaDigitada !== String(configuracoes.senhaPonto || '').trim()) {
        exibirFeedbackPonto('Senha de segurança incorreta. Verifique o Caps Lock e tente novamente.', 'erro');
        return;
    }

    exibirFeedbackPonto('Verificando localização GPS no HOLOC...', 'radar-gps');

    try {
        const coords = await obterPosicaoGPS();
        const distancia = calcularDistanciaMetros(
            coords.latitude,
            coords.longitude,
            configuracoes.latBase,
            configuracoes.lngBase
        );

        if (distancia > configuracoes.raioMetros) {
            exibirFeedbackPonto(
                `Você está a ${Math.round(distancia)}m do HOLOC (limite permitido: ${configuracoes.raioMetros}m). Aproxime-se do laboratório para registrar o ponto.`,
                'erro'
            );
            return;
        }

        await processarRegistroPonto(nome, tipo);
    } catch (erro) {
        const msg = erro.code === 1
            ? 'Permissão de localização negada. Ative o GPS do aparelho para bater o ponto.'
            : 'Não foi possível obter sua localização GPS. Verifique se o GPS está ativo.';
        exibirFeedbackPonto(msg, 'erro');
    }
}

async function processarRegistroPonto(nome, tipo) {
    const { iso: hojeISO, dataBR, hora } = obterDataHoraFortaleza();
    const chaveNome = normalizarTexto(nome);
    const registrosHoje = listaRegistros.filter(r => normalizarTexto(r.nome) === chaveNome && r.iso === hojeISO);
    const registroAbertoHoje = registrosHoje.find(r => !r.saida);

    if (tipo === 'Entrada') {
        if (registroAbertoHoje) {
            exibirFeedbackPonto(
                `Você já possui uma entrada em aberto hoje às ${registroAbertoHoje.entrada}. Registre a saída antes de iniciar outro turno.`,
                'erro'
            );
            return;
        }

        await dbRegistros.push({
            nome,
            iso: hojeISO,
            data: dataBR,
            entrada: hora,
            saida: '',
            minutos: 0
        });

        document.getElementById('senhaPonto').value = '';
        exibirFeedbackPonto(`Entrada registrada para ${nome} às ${hora}.`, 'sucesso');
        return;
    }

    if (registroAbertoHoje) {
        const minutos = calcularMinutos(registroAbertoHoje.entrada, hora);
        await dbRegistros.child(registroAbertoHoje.id).update({
            saida: hora,
            minutos
        });

        document.getElementById('senhaPonto').value = '';
        exibirFeedbackPonto(
            `Saída registrada para ${nome} às ${hora} (Duração: ${formatarMinutosHoras(minutos)}).`,
            'sucesso'
        );
        return;
    }

    const minCredito = Number(configuracoes.minutosEsquecimento) || 30;
    saidaSemEntradaPendente = { nome, hojeISO, dataBR, hora, minCredito };

    const textoModal = document.getElementById('textoModalConfirmacaoSaida');
    if (textoModal) {
        textoModal.innerHTML = `Não encontramos uma <strong>Entrada</strong> aberta hoje para <strong>${escaparHTML(nome)}</strong>.<br><br>Deseja registrar a saída às <strong>${hora}</strong> com crédito automático de <strong>${minCredito} minutos</strong>?`;
    }
    document.getElementById('modalConfirmacaoSaida')?.classList.add('active');
}

function fecharModalConfirmacaoSaida() {
    saidaSemEntradaPendente = null;
    document.getElementById('modalConfirmacaoSaida')?.classList.remove('active');
}

async function confirmarSaidaSemEntrada() {
    if (!saidaSemEntradaPendente) return;
    const { nome, hojeISO, dataBR, hora, minCredito } = saidaSemEntradaPendente;
    fecharModalConfirmacaoSaida();

    const segSaida = converterHorarioParaSegundos(hora) || 0;
    const segEntradaEst = Math.max(0, segSaida - minCredito * 60);
    const hEst = String(Math.floor(segEntradaEst / 3600)).padStart(2, '0');
    const mEst = String(Math.floor((segEntradaEst % 3600) / 60)).padStart(2, '0');
    const sEst = String(segEntradaEst % 60).padStart(2, '0');
    const entradaEstimada = `${hEst}:${mEst}:${sEst}`;

    await dbRegistros.push({
        nome,
        iso: hojeISO,
        data: dataBR,
        entrada: entradaEstimada,
        saida: hora,
        minutos: minCredito,
        autoGerado: true
    });

    document.getElementById('senhaPonto').value = '';
    exibirFeedbackPonto(`Saída registrada para ${nome} às ${hora}.`, 'sucesso');
    exibirAvisoEsquecimento(
        `<strong>Saída sem entrada registrada:</strong> foram creditados <strong>${minCredito} minutos</strong> para ${escaparHTML(nome)}. Lembre-se de registrar a entrada ao chegar ao HOLOC.`
    );
}

/* ==========================================
   HISTÓRICO PÚBLICO EXPANSÍVEL
   ========================================== */
function toggleHistoricoPublico() {
    const container = document.getElementById('containerHistoricoPublico');
    const btn = document.getElementById('btnToggleHistorico');
    if (!container || !btn) return;

    const aberto = container.classList.toggle('aberto');
    btn.classList.toggle('aberto', aberto);
    btn.setAttribute('aria-expanded', String(aberto));
}

function atualizarSelectDatasHistorico() {
    const select = document.getElementById('filtroDataHistorico');
    if (!select) return;

    const valorAtual = select.value;
    const datasUnicas = [...new Set(listaRegistros.map(r => r.iso).filter(Boolean))]
        .sort((a, b) => b.localeCompare(a));

    select.innerHTML = [
        '<option value="todos">Todos os Dias</option>',
        ...datasUnicas.map(iso => `<option value="${iso}">${formatarDataBR(iso)}</option>`)
    ].join('');

    if ([...select.options].some(o => o.value === valorAtual)) {
        select.value = valorAtual;
    }
}

function aoMudarDiaEspecificoHistorico() {
    const dia = document.getElementById('filtroDataHistorico')?.value;
    if (dia && dia !== 'todos') {
        const ini = document.getElementById('filtroDataInicio');
        const fim = document.getElementById('filtroDataFim');
        if (ini) ini.value = '';
        if (fim) fim.value = '';
    }
    atualizarTabelaPrincipal();
}

function aoMudarIntervaloHistorico() {
    const ini = document.getElementById('filtroDataInicio')?.value;
    const fim = document.getElementById('filtroDataFim')?.value;
    if (ini || fim) {
        const selDia = document.getElementById('filtroDataHistorico');
        if (selDia) selDia.value = 'todos';
    }
    atualizarTabelaPrincipal();
}

function limparFiltrosHistorico() {
    const busca = document.getElementById('buscaNome');
    const dia = document.getElementById('filtroDataHistorico');
    const ini = document.getElementById('filtroDataInicio');
    const fim = document.getElementById('filtroDataFim');
    if (busca) busca.value = '';
    if (dia) dia.value = 'todos';
    if (ini) ini.value = '';
    if (fim) fim.value = '';
    atualizarTabelaPrincipal();
}

function atualizarTabelaPrincipal() {
    const tbody = document.getElementById('tabelaPrincipal');
    const badgeQtd = document.getElementById('badgeQtdHistoricoPublico');
    const resumoBox = document.getElementById('resumoFiltroHistorico');
    if (!tbody) return;

    const basePeriodo = obterRegistrosFiltradosPorPeriodo(periodoPublicoSelecionado);
    const busca = normalizarTexto(document.getElementById('buscaNome')?.value || '');
    const diaEspecifico = document.getElementById('filtroDataHistorico')?.value || 'todos';
    const dataInicio = document.getElementById('filtroDataInicio')?.value || '';
    const dataFim = document.getElementById('filtroDataFim')?.value || '';

    const filtrados = basePeriodo.filter(r => {
        if (busca && !normalizarTexto(r.nome).includes(busca)) return false;
        if (diaEspecifico !== 'todos' && r.iso !== diaEspecifico) return false;
        if (dataInicio && (r.iso || '') < dataInicio) return false;
        if (dataFim && (r.iso || '') > dataFim) return false;
        return true;
    });

    if (badgeQtd) badgeQtd.textContent = String(filtrados.length);

    const temFiltroAtivo = Boolean(busca || diaEspecifico !== 'todos' || dataInicio || dataFim);
    if (resumoBox) {
        if (temFiltroAtivo) {
            const totalMin = filtrados.reduce((acc, r) => acc + (r.saida ? (r.minutos || 0) : 0), 0);
            resumoBox.style.display = 'flex';
            resumoBox.innerHTML = `
                <span><strong>${filtrados.length}</strong> registro(s) encontrado(s)</span>
                <span>Total acumulado: <strong>${formatarMinutosHoras(totalMin)}</strong></span>
            `;
        } else {
            resumoBox.style.display = 'none';
        }
    }

    if (!filtrados.length) {
        tbody.innerHTML = '<tr><td colspan="3" class="vazio">Nenhum registro encontrado para os filtros atuais.</td></tr>';
        return;
    }

    const gruposPorDia = {};
    filtrados.forEach(r => {
        const chave = r.iso || 'Sem data';
        if (!gruposPorDia[chave]) gruposPorDia[chave] = [];
        gruposPorDia[chave].push(r);
    });

    const diasOrdenados = Object.keys(gruposPorDia).sort((a, b) => b.localeCompare(a));
    const mapaEquipes = {};
    listaFuncionarios.forEach(f => { mapaEquipes[normalizarTexto(f.nome)] = f.equipe; });

    let html = '';
    diasOrdenados.forEach(iso => {
        const regsDia = gruposPorDia[iso];
        const fechado = Boolean(diasFechadosPublico[iso]);
        html += `
            <tr class="tr-dia-header" onclick="toggleGrupoDiaPublico('${iso}')">
                <td colspan="3">
                    <span class="toggle-icon ${fechado ? 'fechado' : ''}">▼</span>
                    ${formatarDataBR(iso)} (${regsDia.length} registro${regsDia.length > 1 ? 's' : ''})
                </td>
            </tr>
        `;

        if (!fechado) {
            regsDia.forEach(r => {
                const eq = mapaEquipes[normalizarTexto(r.nome)] || '';
                const corClasse = eq ? `cor-${obterClasseEquipe(eq)}` : '';
                const badgeAuto = r.autoGerado ? '<span class="badge-auto" title="Saída sem entrada registrada">Auto</span>' : '';
                html += `
                    <tr>
                        <td style="text-align: left; padding-left: 16px;" class="${corClasse}">
                            <strong>${escaparHTML(r.nome)}</strong>${badgeAuto}
                        </td>
                        <td class="hora">${escaparHTML(r.entrada || '--:--')}</td>
                        <td class="hora">${r.saida ? escaparHTML(r.saida) : '<span style="color:#22c55e;">Em aberto</span>'}</td>
                    </tr>
                `;
            });
        }
    });

    tbody.innerHTML = html;
}

function toggleGrupoDiaPublico(iso) {
    diasFechadosPublico[iso] = !diasFechadosPublico[iso];
    atualizarTabelaPrincipal();
}

/* ==========================================
   MÓDULO DE CREDENCIAMENTO DE EVENTOS
   ========================================== */
function aplicarConfigEventoNaInterface() {
    const tituloEl = document.getElementById('tituloEventoExibido');
    const subEl = document.getElementById('subtituloEventoExibido');
    const wrapperBanner = document.getElementById('wrapperBannerEvento');
    const bannerImg = document.getElementById('bannerEventoImg');

    if (tituloEl) tituloEl.textContent = configEventoAtual.titulo;
    if (subEl) subEl.textContent = configEventoAtual.subtitulo;

    if (wrapperBanner && bannerImg) {
        if (configEventoAtual.arteUrl) {
            bannerImg.src = configEventoAtual.arteUrl;
            wrapperBanner.style.display = 'block';
        } else {
            bannerImg.src = '';
            wrapperBanner.style.display = 'none';
        }
    }

    const inTitulo = document.getElementById('inputTituloEventoAdmin');
    const inSub = document.getElementById('inputSubtituloEventoAdmin');
    const inUrl = document.getElementById('inputArteUrlEventoAdmin');
    if (inTitulo) inTitulo.value = configEventoAtual.titulo;
    if (inSub) inSub.value = configEventoAtual.subtitulo;
    if (inUrl) inUrl.value = configEventoAtual.arteUrl;
}

function togglePainelEngrenagemEvento() {
    const painel = document.getElementById('painelEngrenagemEvento');
    if (!painel) return;
    const visivel = painel.style.display !== 'none';
    painel.style.display = visivel ? 'none' : 'block';
}

function validarSenhaRecepcaoEvento() {
    const senha = (document.getElementById('senhaEventoInput')?.value || '').trim();
    if (!senha || senha !== String(configuracoes.senhaPonto || '').trim()) {
        alert('Informe a senha de recepção correta antes de realizar alterações no evento.');
        document.getElementById('senhaEventoInput')?.focus();
        return false;
    }
    return true;
}

function aoDigitarSenhaEvento() {
    // Mantido para compatibilidade com oninput no HTML
}

function carregarArquivoArteEvento(event) {
    const arquivo = event.target?.files?.[0];
    if (!arquivo) return;

    const leitor = new FileReader();
    leitor.onload = e => {
        const img = new Image();
        img.onload = () => {
            const maxLargura = 850;
            let largura = img.width;
            let altura = img.height;

            if (largura > maxLargura) {
                altura = Math.round((altura * maxLargura) / largura);
                largura = maxLargura;
            }

            const canvas = document.createElement('canvas');
            canvas.width = largura;
            canvas.height = altura;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, largura, altura);

            const base64Comprimido = canvas.toDataURL('image/jpeg', 0.65);
            const inUrl = document.getElementById('inputArteUrlEventoAdmin');
            if (inUrl) inUrl.value = base64Comprimido;
        };
        img.src = e.target.result;
    };
    leitor.readAsDataURL(arquivo);
}

async function salvarConfiguracaoEvento() {
    if (!validarSenhaRecepcaoEvento()) return;

    const titulo = (document.getElementById('inputTituloEventoAdmin')?.value || '').trim() || 'Credenciamento de Eventos HOLOC';
    const subtitulo = (document.getElementById('inputSubtituloEventoAdmin')?.value || '').trim() || 'Recepção e Controle de Presença';
    const arteUrl = (document.getElementById('inputArteUrlEventoAdmin')?.value || '').trim();

    await dbEventosConfig.set({ titulo, subtitulo, arteUrl });
    alert('Informações e arte do evento atualizadas com sucesso!');
}

function lerArquivoCsvEvento(event) {
    const arquivo = event.target?.files?.[0];
    if (!arquivo) return;

    const leitor = new FileReader();
    leitor.onload = e => {
        const textarea = document.getElementById('textareaCsvEvento');
        if (textarea) textarea.value = e.target.result || '';
    };
    leitor.readAsText(arquivo, 'UTF-8');
}

async function importarInscritosEvento() {
    if (!validarSenhaRecepcaoEvento()) return;

    const texto = (document.getElementById('textareaCsvEvento')?.value || '').trim();
    if (!texto) {
        alert('Cole uma lista ou envie um arquivo CSV com Nome e E-mail.');
        return;
    }

    const linhas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let importados = 0;

    for (const linha of linhas) {
        const separador = linha.includes(';') ? ';' : ',';
        const partes = linha.split(separador).map(p => p.replace(/^"|"$/g, '').trim());
        const nome = partes[0] || '';
        const email = partes[1] || '';

        if (!nome || normalizarTexto(nome) === 'nome') continue;

        await dbEventosParticipantes.push({
            nome,
            email,
            presente: false,
            horaCheckin: '',
            origem: 'Importado'
        });
        importados++;
    }

    document.getElementById('textareaCsvEvento').value = '';
    alert(`${importados} participante(s) importado(s) para a lista do evento.`);
}

async function cadastrarPresencialEvento() {
    if (!validarSenhaRecepcaoEvento()) return;

    const inputNome = document.getElementById('eventoNovoNome');
    const inputEmail = document.getElementById('eventoNovoEmail');
    const nome = (inputNome?.value || '').trim();
    const email = (inputEmail?.value || '').trim();

    if (!nome) {
        alert('Informe o nome completo do participante.');
        inputNome?.focus();
        return;
    }

    const { hora } = obterDataHoraFortaleza();
    await dbEventosParticipantes.push({
        nome,
        email,
        presente: true,
        horaCheckin: hora,
        origem: 'Presencial'
    });

    if (inputNome) inputNome.value = '';
    if (inputEmail) inputEmail.value = '';
}

async function credenciarParticipanteEvento(id) {
    if (!validarSenhaRecepcaoEvento()) return;
    const { hora } = obterDataHoraFortaleza();
    await dbEventosParticipantes.child(id).update({
        presente: true,
        horaCheckin: hora
    });
}

async function desfazerCheckinEvento(id) {
    if (!validarSenhaRecepcaoEvento()) return;
    await dbEventosParticipantes.child(id).update({
        presente: false,
        horaCheckin: ''
    });
}

function mudarFiltroStatusEvento(filtro, btn) {
    filtroStatusEventoAtual = filtro;
    document.querySelectorAll('.pill-filtro-evento').forEach(b => b.classList.remove('ativo'));
    if (btn) btn.classList.add('ativo');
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
    const kpiPresentes = document.getElementById('kpiEventoPresentes');
    const kpiPendentes = document.getElementById('kpiEventoPendentes');
    const btnLimpar = document.getElementById('btnLimparBuscaEvento');

    const total = listaParticipantesEvento.length;
    const presentes = listaParticipantesEvento.filter(p => p.presente).length;
    const pendentes = total - presentes;

    if (kpiTotal) kpiTotal.textContent = String(total);
    if (kpiPresentes) kpiPresentes.textContent = String(presentes);
    if (kpiPendentes) kpiPendentes.textContent = String(pendentes);

    if (!container) return;

    const termoRaw = document.getElementById('buscaParticipanteEvento')?.value || '';
    const termo = normalizarTexto(termoRaw);
    if (btnLimpar) btnLimpar.style.display = termoRaw ? 'block' : 'none';

    const filtrados = listaParticipantesEvento.filter(p => {
        if (filtroStatusEventoAtual === 'presentes' && !p.presente) return false;
        if (filtroStatusEventoAtual === 'pendentes' && p.presente) return false;
        if (termo) {
            const alvo = `${normalizarTexto(p.nome)} ${normalizarTexto(p.email)}`;
            if (!alvo.includes(termo)) return false;
        }
        return true;
    });

    if (!filtrados.length) {
        container.innerHTML = '<div class="vazio">Nenhum participante encontrado na lista.</div>';
        return;
    }

    container.innerHTML = filtrados.map(p => `
        <div class="item-participante-evento ${p.presente ? 'presente' : ''}">
            <div>
                <div class="participante-nome">
                    ${escaparHTML(p.nome)}
                    <span class="badge-origem-evento">${escaparHTML(p.origem || 'Lista')}</span>
                </div>
                <div class="participante-meta">${escaparHTML(p.email || 'Sem e-mail informado')}</div>
            </div>
            <div>
                ${p.presente
                    ? `<div class="status-credenciado-wrap">
                           <span class="tag-credenciado-ok btn-texto-ico">${SVG_CHECK} <span>Credenciado às ${escaparHTML(p.horaCheckin)}</span></span>
                           <button type="button" class="btn-desfazer-checkin" onclick="desfazerCheckinEvento('${p.id}')">Desfazer</button>
                       </div>`
                    : `<button type="button" class="btn-acao-checkin" onclick="credenciarParticipanteEvento('${p.id}')">Credenciar</button>`
                }
            </div>
        </div>
    `).join('');
}

function exportarCsvCredenciados() {
    const linhas = ['Nome;Email;Status;Horario_Credenciamento;Origem'];
    listaParticipantesEvento.forEach(p => {
        linhas.push([
            `"${(p.nome || '').replace(/"/g, '""')}"`,
            `"${(p.email || '').replace(/"/g, '""')}"`,
            p.presente ? 'Presente' : 'Ausente',
            p.horaCheckin || '-',
            p.origem || 'Lista'
        ].join(';'));
    });

    const blob = new Blob(['\uFEFF' + linhas.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const { iso } = obterDataHoraFortaleza();
    saveAs(blob, `Credenciamento_HOLOC_${iso}.csv`);
}

async function resetarEventoCompleto() {
    if (!validarSenhaRecepcaoEvento()) return;

    if (!confirm('Tem certeza que deseja baixar um backup e apagar TODOS os dados do evento atual?')) {
        return;
    }

    const backup = {
        exportadoEm: obterDataHoraFortaleza(),
        config: configEventoAtual,
        participantes: listaParticipantesEvento
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
    saveAs(blob, `Backup_Evento_HOLOC_${backup.exportadoEm.iso}.json`);

    await dbEventosParticipantes.remove();
    await dbEventosConfig.set({
        titulo: 'Credenciamento de Eventos HOLOC',
        subtitulo: 'Recepção e Controle de Presença (Sem restrição de GPS)',
        arteUrl: ''
    });
    alert('Evento encerrado, backup baixado e lista reiniciada!');
}

/* ==========================================
   AUTENTICAÇÃO E SESSÃO DO PAINEL ADMIN
   ========================================== */
function abrirModalAdmin() {
    const user = auth.currentUser;
    if (user) {
        exibirPainelAdmin(user);
        return;
    }
    const erroEl = document.getElementById('erroLoginAdmin');
    if (erroEl) erroEl.style.display = 'none';
    document.getElementById('modalSenha')?.classList.add('active');
    setTimeout(() => document.getElementById('inputEmailModal')?.focus(), 60);
}

function fecharModalAdmin() {
    document.getElementById('modalSenha')?.classList.remove('active');
}

async function verificarSenhaAdmin() {
    const email = (document.getElementById('inputEmailModal')?.value || '').trim();
    const senha = document.getElementById('inputSenhaModal')?.value || '';
    const erroEl = document.getElementById('erroLoginAdmin');
    const btn = document.getElementById('btnEntrarAdmin');

    if (!email || !senha) {
        if (erroEl) {
            erroEl.textContent = 'Preencha o e-mail e a senha de administrador.';
            erroEl.style.display = 'block';
        }
        return;
    }

    if (btn) btn.disabled = true;
    try {
        const cred = await auth.signInWithEmailAndPassword(email, senha);
        document.getElementById('inputSenhaModal').value = '';
        fecharModalAdmin();
        exibirPainelAdmin(cred.user);
    } catch (err) {
        if (erroEl) {
            erroEl.textContent = 'Credenciais inválidas ou acesso não autorizado.';
            erroEl.style.display = 'block';
        }
    } finally {
        if (btn) btn.disabled = false;
    }
}

function exibirPainelAdmin(user) {
    const areaPub = document.getElementById('areaPublica');
    const painelAdm = document.getElementById('painelAdmin');
    const emailTag = document.getElementById('emailAdminLogado');

    if (areaPub) areaPub.style.display = 'none';
    if (painelAdm) painelAdm.style.display = 'block';
    if (emailTag) emailTag.textContent = user?.email || 'Administrador';

    const inputMes = document.getElementById('mesRendimentoAdmin');
    if (inputMes && !inputMes.value) {
        inputMes.value = obterDataHoraFortaleza().mesAno;
    }

    atualizarTudoInterface();
    atualizarMonitorArmazenamentoFirebase();
    iniciarMonitorInatividadeAdmin();
}

function fecharAdmin() {
    const areaPub = document.getElementById('areaPublica');
    const painelAdm = document.getElementById('painelAdmin');
    if (painelAdm) painelAdm.style.display = 'none';
    if (areaPub) areaPub.style.display = 'block';
    clearTimeout(timerInatividadeAdmin);
}

async function sairContaAdmin() {
    await auth.signOut();
    fecharAdmin();
}

function iniciarMonitorInatividadeAdmin() {
    const resetarTimer = () => {
        clearTimeout(timerInatividadeAdmin);
        const painelAdm = document.getElementById('painelAdmin');
        if (painelAdm && painelAdm.style.display !== 'none' && auth.currentUser) {
            timerInatividadeAdmin = setTimeout(() => {
                sairContaAdmin();
                alert('Sessão administrativa encerrada automaticamente por inatividade.');
            }, TEMPO_INATIVIDADE_ADMIN_MS);
        }
    };

    ['click', 'keydown', 'mousemove', 'touchstart'].forEach(evt => {
        document.addEventListener(evt, resetarTimer, { passive: true });
    });
    resetarTimer();
}

function toggleSecaoAdmin(idSecao) {
    const sec = document.getElementById(idSecao);
    if (!sec) return;
    sec.classList.toggle('fechada');
}

function alternarTodasSecoesAdmin(fechar) {
    document.querySelectorAll('#adminSecoesGrid .admin-secao').forEach(sec => {
        sec.classList.toggle('fechada', Boolean(fechar));
    });
}

/* ==========================================
   ADMIN: RENDIMENTO INDIVIDUAL (BLOCOS) E PAINEL FOCO
   ========================================== */
function calcularMetasPorVinculo(vinculo) {
    const isBolsista = vinculo === 'bolsista';
    return {
        horasSemanais: isBolsista ? 12 : 6,
        minutosSemanais: isBolsista ? 720 : 360,
        diasValidosSemanais: isBolsista ? 4 : 2,
        rotulo: isBolsista ? 'Bolsista (12h ou 4 dias/sem)' : 'Voluntário (6h ou 2 dias/sem)'
    };
}

function obterSemanasDoMes(mesAno) {
    const [anoStr, mesStr] = (mesAno || obterDataHoraFortaleza().mesAno).split('-');
    const ano = Number(anoStr);
    const mes = Number(mesStr);
    const ultimoDia = new Date(ano, mes, 0).getDate();

    const semanas = [];
    let semanaAtual = { numero: 1, inicio: 1, fim: 1, diasISO: [] };

    for (let dia = 1; dia <= ultimoDia; dia++) {
        const dataObj = new Date(ano, mes - 1, dia);
        const diaSemana = dataObj.getDay();
        const iso = `${anoStr}-${mesStr}-${String(dia).padStart(2, '0')}`;

        if (dia > 1 && diaSemana === 1) {
            semanas.push(semanaAtual);
            semanaAtual = { numero: semanas.length + 1, inicio: dia, fim: dia, diasISO: [] };
        }
        semanaAtual.fim = dia;
        semanaAtual.diasISO.push(iso);
    }
    semanas.push(semanaAtual);
    return semanas;
}

function avaliarDesempenhoMensal(pessoa, mesAno) {
    const metas = calcularMetasPorVinculo(pessoa.vinculo);
    const semanas = obterSemanasDoMes(mesAno);
    const chavePessoa = normalizarTexto(pessoa.nome);

    const regsMes = listaRegistros.filter(r =>
        normalizarTexto(r.nome) === chavePessoa &&
        (r.iso || '').startsWith(mesAno) &&
        Boolean(r.saida)
    );

    const mapaDia = {};
    let minutosManha = 0;
    let minutosTarde = 0;

    regsMes.forEach(r => {
        if (!mapaDia[r.iso]) {
            mapaDia[r.iso] = { minutos: 0, turnos: [] };
        }
        const min = r.minutos > 0 ? r.minutos : calcularMinutos(r.entrada, r.saida);
        mapaDia[r.iso].minutos += min;
        mapaDia[r.iso].turnos.push(r);

        const horaEntrada = Number((r.entrada || '00').split(':')[0]);
        if (horaEntrada < 12) {
            minutosManha += min;
        } else {
            minutosTarde += min;
        }
    });

    const totalMinutosMes = Object.values(mapaDia).reduce((acc, d) => acc + d.minutos, 0);
    const diasValidosMes = Object.values(mapaDia).filter(d => d.minutos >= 180).length;
    const diasParciaisMes = Object.values(mapaDia).filter(d => d.minutos > 0 && d.minutos < 180).length;

    const detalhesSemanas = semanas.map(sem => {
        let minSem = 0;
        let diasValidosSem = 0;
        sem.diasISO.forEach(iso => {
            const mDia = mapaDia[iso]?.minutos || 0;
            minSem += mDia;
            if (mDia >= 180) diasValidosSem++;
        });
        const atingiu = minSem >= metas.minutosSemanais || diasValidosSem >= metas.diasValidosSemanais;
        return {
            ...sem,
            minutos: minSem,
            diasValidos: diasValidosSem,
            atingiu
        };
    });

    const semanasAtingidas = detalhesSemanas.filter(s => s.atingiu).length;
    const metaMensalEstimadaMin = metas.minutosSemanais * semanas.length;

    let statusClasse = 'neutro';
    let statusTexto = 'Sem registros';
    if (totalMinutosMes >= metaMensalEstimadaMin || semanasAtingidas >= semanas.length) {
        statusClasse = 'ok';
        statusTexto = 'Meta atingida';
    } else if (totalMinutosMes > 0) {
        statusClasse = 'andamento';
        statusTexto = 'Em andamento';
    }

    return {
        metas,
        semanas: detalhesSemanas,
        mapaDia,
        regsMes,
        totalMinutosMes,
        diasValidosMes,
        diasParciaisMes,
        minutosManha,
        minutosTarde,
        semanasAtingidas,
        metaMensalEstimadaMin,
        statusClasse,
        statusTexto
    };
}

function atualizarRendimentoIndividual() {
    const container = document.getElementById('containerRendimentoIndividual');
    const resumoEl = document.getElementById('resumoGeralRendimento');
    const badgeMes = document.getElementById('badgeRendimentoAdmin');
    const badgeAtivos = document.getElementById('badgeRendimentoAtivosAdmin');
    const inputMes = document.getElementById('mesRendimentoAdmin');

    if (inputMes && !inputMes.dataset.listenerRegistrado) {
        inputMes.addEventListener('change', () => {
            mesRendimentoDefinidoManualmente = true;
        });
        inputMes.dataset.listenerRegistrado = '1';
    }

    let mesSelecionado = inputMes?.value || obterDataHoraFortaleza().mesAno;

    if (!mesRendimentoDefinidoManualmente && listaRegistros.length > 0) {
        const temNoMesAtual = listaRegistros.some(r => (r.iso || '').startsWith(mesSelecionado) && r.saida);
        if (!temNoMesAtual) {
            const mesesComRegistro = [...new Set(
                listaRegistros
                    .filter(r => r.iso && r.iso.length >= 7 && r.saida)
                    .map(r => r.iso.slice(0, 7))
            )].sort((a, b) => b.localeCompare(a));

            if (mesesComRegistro.length > 0) {
                mesSelecionado = mesesComRegistro[0];
                if (inputMes) inputMes.value = mesSelecionado;
            }
        }
    }

    const ativos = listaFuncionarios.filter(f => !f.arquivado);

    if (badgeMes && mesSelecionado.includes('-')) {
        const [ano, mes] = mesSelecionado.split('-');
        badgeMes.textContent = `${mes}/${ano}`;
    }
    if (badgeAtivos) {
        badgeAtivos.textContent = ativos.length === 1 ? '1 ativo' : `${ativos.length} ativos`;
    }

    if (integranteFocoAtual) {
        renderizarPainelFocoIntegrante(integranteFocoAtual, mesFocoAtual || mesSelecionado);
        return;
    }

    if (!container) return;

    const filtroEquipe = document.getElementById('filtroEquipeRendimento')?.value || 'todas';
    const filtroVinculo = document.getElementById('filtroVinculoRendimento')?.value || 'todos';
    const busca = normalizarTexto(document.getElementById('buscaRendimentoAdmin')?.value || '');

    const filtrados = ativos.filter(p => {
        if (filtroEquipe !== 'todas' && p.equipe !== filtroEquipe) return false;
        if (filtroVinculo !== 'todos' && p.vinculo !== filtroVinculo) return false;
        if (busca && !normalizarTexto(p.nome).includes(busca)) return false;
        return true;
    });

    const avaliacoes = filtrados.map(p => ({
        pessoa: p,
        dados: avaliarDesempenhoMensal(p, mesSelecionado)
    }));

    if (resumoEl) {
        resumoEl.style.display = 'grid';
        const totalMinGeral = avaliacoes.reduce((acc, a) => acc + a.dados.totalMinutosMes, 0);
        const totalDiasValidos = avaliacoes.reduce((acc, a) => acc + a.dados.diasValidosMes, 0);
        const qtdNaMeta = avaliacoes.filter(a => a.dados.statusClasse === 'ok').length;

        resumoEl.innerHTML = `
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Integrantes Filtrados</div>
                <div class="kpi-valor">${avaliacoes.length}</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Horas no Mês</div>
                <div class="kpi-valor" style="color: var(--cor-pesquisa);">${formatarMinutosHoras(totalMinGeral)}</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Turnos Completos (≥ 3h)</div>
                <div class="kpi-valor" style="color: var(--cor-extensao);">${totalDiasValidos}</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Na Meta Mensal</div>
                <div class="kpi-valor">${qtdNaMeta}/${avaliacoes.length}</div>
            </div>
        `;
    }

    if (!avaliacoes.length) {
        container.innerHTML = '<div class="vazio">Nenhum integrante encontrado com os filtros selecionados.</div>';
        return;
    }

    const gruposPorEquipe = {};
    avaliacoes.forEach(item => {
        const eq = item.pessoa.equipe || 'Outros';
        if (!gruposPorEquipe[eq]) gruposPorEquipe[eq] = [];
        gruposPorEquipe[eq].push(item);
    });

    const equipesOrdenadas = [
        ...listaCategorias.filter(cat => gruposPorEquipe[cat]),
        ...Object.keys(gruposPorEquipe).filter(eq => !listaCategorias.includes(eq))
    ];

    container.innerHTML = `
        <div class="grupos-rendimento-container">
            ${equipesOrdenadas.map(nomeEquipe => {
                const itens = gruposPorEquipe[nomeEquipe];
                const classeEq = obterClasseEquipe(nomeEquipe);

                const cardsHtml = itens.map(({ pessoa, dados }) => {
                    const isBolsista = pessoa.vinculo === 'bolsista';
                    const pctProgresso = dados.metaMensalEstimadaMin > 0
                        ? Math.min(100, Math.round((dados.totalMinutosMes / dados.metaMensalEstimadaMin) * 100))
                        : 0;
                    const textoTurnos = dados.diasValidosMes === 0
                        ? 'Nenhum turno completo'
                        : dados.diasValidosMes === 1
                            ? '1 turno completo'
                            : `${dados.diasValidosMes} turnos completos`;

                    return `
                        <div class="item-integrante-rendimento ${classeEq}" data-nome="${escaparHTML(pessoa.nome)}">
                            <div class="bloco-integrante-topo">
                                <span class="item-integrante-nome">${escaparHTML(pessoa.nome)}</span>
                                <span class="tag-vinculo-limpa ${isBolsista ? 'bolsista' : 'voluntario'}">
                                    ${isBolsista ? `${SVG_ESTRELA} <span>Bolsista</span>` : '<span>Voluntário</span>'}
                                </span>
                            </div>

                            <div class="bloco-integrante-metrica">
                                <div class="bloco-horas-linha">
                                    <span class="bloco-horas-valor">${formatarMinutosHoras(dados.totalMinutosMes)}</span>
                                    <span class="bloco-horas-meta">de ${formatarMinutosHoras(dados.metaMensalEstimadaMin)}</span>
                                </div>
                                <div class="bloco-barra-trilho">
                                    <div class="bloco-barra-fill ${dados.statusClasse}" style="width: ${pctProgresso}%;"></div>
                                </div>
                            </div>

                            <div class="bloco-integrante-rodape">
                                <span class="bloco-turnos-texto">${textoTurnos}</span>
                                <div style="display: inline-flex; align-items: center; gap: 6px;">
                                    <span class="status-limpo ${dados.statusClasse}">
                                        <span class="ponto-status"></span>
                                        ${dados.statusTexto}
                                    </span>
                                    <span class="seta-abrir-foco" aria-hidden="true">${SVG_SETA_DIREITA}</span>
                                </div>
                            </div>
                        </div>
                    `;
                }).join('');

                return `
                    <div class="grupo-equipe-rendimento">
                        <div class="grupo-equipe-header ${classeEq}">
                            <span>${escaparHTML(nomeEquipe)}</span>
                            <span class="grupo-equipe-qtd">${itens.length}</span>
                        </div>
                        <div class="grid-blocos-rendimento">
                            ${cardsHtml}
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

document.addEventListener('click', e => {
    const cardIntegrante = e.target.closest('.item-integrante-rendimento');
    if (cardIntegrante && cardIntegrante.dataset.nome) {
        abrirFocoIntegrante(cardIntegrante.dataset.nome);
    }
});

function abrirFocoIntegrante(nome) {
    integranteFocoAtual = nome;
    mesFocoAtual = document.getElementById('mesRendimentoAdmin')?.value || obterDataHoraFortaleza().mesAno;

    const barraFiltros = document.getElementById('barraFiltrosRendimento');
    const resumoGeral = document.getElementById('resumoGeralRendimento');
    if (barraFiltros) barraFiltros.style.display = 'none';
    if (resumoGeral) resumoGeral.style.display = 'none';

    renderizarPainelFocoIntegrante(nome, mesFocoAtual);
}

function fecharFocoIntegrante() {
    integranteFocoAtual = null;
    const barraFiltros = document.getElementById('barraFiltrosRendimento');
    if (barraFiltros) barraFiltros.style.display = 'grid';
    atualizarRendimentoIndividual();
}

function navegarMesFoco(delta) {
    const [anoStr, mesStr] = (mesFocoAtual || obterDataHoraFortaleza().mesAno).split('-');
    const data = new Date(Number(anoStr), Number(mesStr) - 1 + delta, 1);
    const novoAno = data.getFullYear();
    const novoMes = String(data.getMonth() + 1).padStart(2, '0');
    mesFocoAtual = `${novoAno}-${novoMes}`;
    renderizarPainelFocoIntegrante(integranteFocoAtual, mesFocoAtual);
}

function toggleDetalheFoco(idBox, btn) {
    const box = document.getElementById(idBox);
    if (!box) return;
    const aberto = box.classList.toggle('aberto');
    if (btn) btn.classList.toggle('ativo', aberto);
}

function renderizarPainelFocoIntegrante(nome, mesAno) {
    const container = document.getElementById('containerRendimentoIndividual');
    const pessoa = listaFuncionarios.find(f => normalizarTexto(f.nome) === normalizarTexto(nome));
    if (!container || !pessoa) return;

    const dados = avaliarDesempenhoMensal(pessoa, mesAno);
    const [anoStr, mesStr] = mesAno.split('-');
    const hojeISO = obterDataHoraFortaleza().iso;

    const maxMinutosBarra = Math.max(
        dados.metas.minutosSemanais * 1.2,
        ...dados.semanas.map(s => s.minutos),
        180
    );
    const topLinhaMeta = Math.min(100, Math.round((dados.metas.minutosSemanais / maxMinutosBarra) * 100));

    const barrasHtml = dados.semanas.map(s => {
        const alturaPct = Math.min(100, Math.round((s.minutos / maxMinutosBarra) * 100));
        const cor = s.atingiu ? 'var(--cor-pesquisa)' : 'var(--cor-extensao)';
        return `
            <div class="coluna-barra-item">
                <span class="barra-valor-topo">${formatarMinutosHoras(s.minutos)}</span>
                <div class="barra-trilho" style="height: 86px;">
                    <div class="barra-preenchimento" style="height: ${Math.max(4, alturaPct)}%; background: ${cor};"></div>
                </div>
            </div>
        `;
    }).join('');

    const eixoXHtml = dados.semanas.map(s => `
        <span class="grafico-eixo-label ${s.atingiu ? 'destaque' : ''}">Sem ${s.numero}</span>
    `).join('');

    const primeiroDiaSemana = new Date(Number(anoStr), Number(mesStr) - 1, 1).getDay();
    const totalDiasMes = new Date(Number(anoStr), Number(mesStr), 0).getDate();
    const celulasCal = [];

    for (let i = 0; i < primeiroDiaSemana; i++) {
        celulasCal.push('<div class="celula-dia-cal vazio"></div>');
    }
    for (let d = 1; d <= totalDiasMes; d++) {
        const iso = `${anoStr}-${mesStr}-${String(d).padStart(2, '0')}`;
        const minDia = dados.mapaDia[iso]?.minutos || 0;
        let cls = '';
        if (minDia >= 180) cls = 'valido';
        else if (minDia > 0) cls = 'curto';
        if (iso === hojeISO) cls += ' hoje';
        const title = minDia > 0 ? `${formatarDataBR(iso)}: ${formatarMinutosHoras(minDia)}` : formatarDataBR(iso);
        celulasCal.push(`<div class="celula-dia-cal ${cls}" title="${title}">${d}</div>`);
    }

    const totalTurnosMin = dados.minutosManha + dados.minutosTarde;
    const pctManha = totalTurnosMin > 0 ? Math.round((dados.minutosManha / totalTurnosMin) * 100) : 50;
    const pctTarde = 100 - pctManha;

    container.innerHTML = `
        <div class="foco-header-bar">
            <button type="button" class="btn-voltar-lista-rendimento" onclick="fecharFocoIntegrante()">
                ${SVG_SETA_ESQUERDA}
                <span>Voltar à lista geral</span>
            </button>
            <div class="foco-pessoa-info">
                <span class="foco-pessoa-nome">${escaparHTML(pessoa.nome)}</span>
                <span class="foco-pill-meta">${escaparHTML(pessoa.equipe)}</span>
                <span class="foco-pill-meta">${escaparHTML(dados.metas.rotulo)}</span>
                <div class="foco-seletor-mes">
                    <button type="button" class="btn-nav-mes" onclick="navegarMesFoco(-1)" title="Mês anterior">${SVG_SETA_ESQUERDA}</button>
                    <span class="foco-pill-meta">${mesStr}/${anoStr}</span>
                    <button type="button" class="btn-nav-mes" onclick="navegarMesFoco(1)" title="Próximo mês">${SVG_SETA_DIREITA}</button>
                </div>
            </div>
        </div>

        <div class="foco-kpis-grid">
            <div class="card-foco-kpi">
                <div class="foco-kpi-label">Carga Horária no Mês</div>
                <div class="foco-kpi-principal" style="color: var(--cor-pesquisa);">${formatarMinutosHoras(dados.totalMinutosMes)}</div>
                <div class="foco-kpi-sub">Referência mensal: ${formatarMinutosHoras(dados.metaMensalEstimadaMin)}</div>
            </div>
            <div class="card-foco-kpi">
                <div class="foco-kpi-label">Dias Válidos (≥ 3h)</div>
                <div class="foco-kpi-principal" style="color: var(--cor-extensao);">${dados.diasValidosMes} dia(s)</div>
                <div class="foco-kpi-sub">${dados.diasParciaisMes} dia(s) parcial(is) &lt; 3h</div>
            </div>
            <div class="card-foco-kpi">
                <div class="foco-kpi-label">Semanas na Meta</div>
                <div class="foco-kpi-principal">${dados.semanasAtingidas}/${dados.semanas.length}</div>
                <div class="foco-kpi-sub">Meta: ${dados.metas.horasSemanais}h ou ${dados.metas.diasValidosSemanais} dias ≥ 3h</div>
            </div>
        </div>

        <div class="foco-graficos-grid">
            <div class="card-grafico-foco">
                <div class="grafico-titulo-row">
                    <span class="grafico-titulo">Desempenho por Semana</span>
                    <span class="grafico-legenda-mini">Meta: ${dados.metas.horasSemanais}h/sem</span>
                </div>
                <div class="grafico-barras-area">
                    <div class="linha-meta-grafico" style="bottom: ${topLinhaMeta}%;">
                        <span>Meta (${dados.metas.horasSemanais}h)</span>
                    </div>
                    ${barrasHtml}
                </div>
                <div class="grafico-eixo-x">${eixoXHtml}</div>
            </div>

            <div class="card-calendario-foco">
                <div class="grafico-titulo-row">
                    <span class="grafico-titulo">Frequência Diária (${mesStr}/${anoStr})</span>
                </div>
                <div class="calendario-dias-semana">
                    <span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>
                </div>
                <div class="calendario-grid-mes">${celulasCal.join('')}</div>
                <div class="legenda-calendario-foco">
                    <span><i class="quadrado-legenda" style="background: rgba(20,184,166,0.5);"></i>Dia válido (≥ 3h)</span>
                    <span><i class="quadrado-legenda" style="background: rgba(245,158,11,0.5);"></i>Turno curto (&lt; 3h)</span>
                </div>
            </div>
        </div>

        <div class="foco-insights-grid">
            <div class="card-resumo-foco">
                <div class="grafico-titulo" style="margin-bottom: 10px;">Distribuição por Turno</div>
                <div class="lista-detalhes-resumo">
                    <div>
                        <div style="display:flex; justify-content:space-between; font-size:12px;">
                            <span>Manhã (09h–12h): <strong>${formatarMinutosHoras(dados.minutosManha)}</strong></span>
                            <span>Tarde (13h–16h): <strong>${formatarMinutosHoras(dados.minutosTarde)}</strong></span>
                        </div>
                        <div class="barra-turno-split">
                            <div class="turno-manha-fill" style="width:${pctManha}%;"></div>
                            <div class="turno-tarde-fill" style="width:${pctTarde}%;"></div>
                        </div>
                    </div>
                    <div class="linha-detalhe-foco">
                        <span>Total de batidas concluídas no mês:</span>
                        <strong>${dados.regsMes.length}</strong>
                    </div>
                </div>
            </div>

            <div class="card-resumo-foco">
                <div class="grafico-titulo" style="margin-bottom: 10px;">Detalhamento Semanal</div>
                <div class="grid-semanas-detalhe">
                    ${dados.semanas.map(s => `
                        <div class="card-semana-mini">
                            <strong>Semana ${s.numero}</strong> (dias ${s.inicio}–${s.fim})<br>
                            Acumulado: <strong>${formatarMinutosHoras(s.minutos)}</strong> • ${s.diasValidos} dia(s) ≥ 3h
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>

        <div class="foco-acoes-extras">
            <button type="button" class="btn-foco-secundario" onclick="toggleDetalheFoco('boxRegistrosFoco', this)">
                ${SVG_LISTA}
                <span>Ver Registros do Mês (${dados.regsMes.length})</span>
            </button>
        </div>

        <div id="boxRegistrosFoco" class="box-expansivel-foco">
            <div class="tabela-wrapper">
                <table>
                    <thead>
                        <tr>
                            <th>Data</th>
                            <th>Entrada</th>
                            <th>Saída</th>
                            <th>Duração</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${dados.regsMes.length
                            ? dados.regsMes.map(r => `
                                <tr>
                                    <td>${formatarDataBR(r.iso)}</td>
                                    <td class="hora">${escaparHTML(r.entrada)}</td>
                                    <td class="hora">${escaparHTML(r.saida)}</td>
                                    <td class="hora"><strong>${formatarMinutosHoras(r.minutos)}</strong></td>
                                </tr>
                            `).join('')
                            : '<tr><td colspan="4" class="vazio">Nenhum registro concluído neste mês.</td></tr>'
                        }
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

/* ==========================================
   ADMIN: PERÍODOS, CATEGORIAS E INTEGRANTES
   ========================================== */
async function iniciarNovoPeriodo() {
    const nome = (document.getElementById('nomeNovoPeriodoAdmin')?.value || '').trim();
    const inicio = document.getElementById('dataNovoPeriodoAdmin')?.value || obterDataHoraFortaleza().iso;

    if (!nome) {
        alert('Informe o nome do período acadêmico (ex: Semestre 2027.1).');
        return;
    }

    for (const p of listaPeriodos) {
        if (p.ativo) {
            await dbPeriodos.child(p.id).update({ ativo: false });
        }
    }

    await dbPeriodos.push({ nome, inicio, ativo: true });
    document.getElementById('nomeNovoPeriodoAdmin').value = '';
}

async function ativarPeriodo(id) {
    for (const p of listaPeriodos) {
        await dbPeriodos.child(p.id).update({ ativo: p.id === id });
    }
}

async function excluirPeriodo(id) {
    if (!confirm('Deseja excluir este marco de período? Os registros de ponto não serão apagados.')) return;
    await dbPeriodos.child(id).remove();
}

function renderizarPeriodosAdmin() {
    const container = document.getElementById('listaPeriodosAdmin');
    if (!container) return;

    if (!listaPeriodos.length) {
        container.innerHTML = '<div class="vazio">Nenhum período acadêmico cadastrado.</div>';
        return;
    }

    container.innerHTML = listaPeriodos.map(p => `
        <div class="item-periodo-admin ${p.ativo ? 'ativo' : ''}">
            <div>
                <strong>${escaparHTML(p.nome)}</strong> • Início: ${formatarDataBR(p.inicio)}
                ${p.ativo ? '<span class="badge-periodo-atual">Ativo</span>' : ''}
            </div>
            <div>
                ${!p.ativo ? `<button type="button" class="btn-reativar" onclick="ativarPeriodo('${p.id}')">Ativar</button>` : ''}
                <button type="button" class="btn-del" onclick="excluirPeriodo('${p.id}')">Excluir</button>
            </div>
        </div>
    `).join('');
}

function atualizarSelectsCategorias() {
    const selNovaPessoa = document.getElementById('novaEquipaPessoa');
    const selFiltroRend = document.getElementById('filtroEquipeRendimento');

    const categoriasUnicas = [
        ...new Set([
            ...listaCategorias,
            ...listaFuncionarios.filter(f => !f.arquivado && f.equipe).map(f => f.equipe)
        ])
    ];

    const opcoes = categoriasUnicas
        .map(cat => `<option value="${escaparHTML(cat)}">${escaparHTML(cat)}</option>`)
        .join('');

    if (selNovaPessoa) selNovaPessoa.innerHTML = opcoes;
    if (selFiltroRend) {
        const atual = selFiltroRend.value;
        selFiltroRend.innerHTML = `<option value="todas">Todas as Equipes</option>${opcoes}`;
        if ([...selFiltroRend.options].some(o => o.value === atual)) {
            selFiltroRend.value = atual;
        }
    }
}

async function adicionarNovaCategoria() {
    const input = document.getElementById('novaCategoriaNome');
    const nome = (input?.value || '').trim();
    if (!nome) return;

    if (listaCategorias.some(c => normalizarTexto(c) === normalizarTexto(nome))) {
        alert('Esta categoria já existe.');
        return;
    }

    const novaLista = [...listaCategorias, nome];
    await dbCategorias.set(novaLista);
    if (input) input.value = '';
}

async function excluirCategoria(nomeCat) {
    if (['Extensão', 'Pesquisa'].includes(nomeCat)) {
        alert('As equipes principais Extensão e Pesquisa não podem ser removidas.');
        return;
    }
    const novaLista = listaCategorias.filter(c => c !== nomeCat);
    await dbCategorias.set(novaLista);
}

function renderizarCategoriasAdmin() {
    const container = document.getElementById('listaCategoriasAdmin');
    const badge = document.getElementById('badgeQtdCategorias');
    if (badge) {
        badge.textContent = listaCategorias.length === 1
            ? '1 categoria'
            : `${listaCategorias.length} categorias`;
    }
    if (!container) return;

    container.innerHTML = listaCategorias.map(cat => {
        const qtd = listaFuncionarios.filter(f => !f.arquivado && f.equipe === cat).length;
        const protegido = ['Extensão', 'Pesquisa'].includes(cat);
        return `
            <span class="tag-cat">
                <strong>${escaparHTML(cat)}</strong>
                <span class="badge-qtd">${qtd}</span>
                ${!protegido ? `<button type="button" aria-label="Remover categoria ${escaparHTML(cat)}" onclick="excluirCategoria('${escaparHTML(cat).replace(/'/g, "\\'")}')">${SVG_FECHAR}</button>` : ''}
            </span>
        `;
    }).join('');
}

function atualizarSelectsFuncionariosAdmin() {
    const selManual = document.getElementById('adminNomeFuncionario');
    if (!selManual) return;

    const ativos = listaFuncionarios.filter(f => !f.arquivado);
    selManual.innerHTML = ativos
        .map(f => `<option value="${escaparHTML(f.nome)}">${escaparHTML(f.nome)} (${escaparHTML(f.equipe)})</option>`)
        .join('');
}

async function adicionarNovaPessoa() {
    const inputNome = document.getElementById('novoNomePessoa');
    const equipe = document.getElementById('novaEquipaPessoa')?.value || 'Extensão';
    const vinculo = document.getElementById('novoVinculoPessoa')?.value || 'voluntario';
    const nome = (inputNome?.value || '').trim();

    if (!nome) {
        alert('Informe o nome completo do integrante.');
        return;
    }

    await dbFuncionarios.push({
        nome,
        equipe,
        vinculo,
        bolsista: vinculo === 'bolsista',
        arquivado: false
    });

    if (inputNome) inputNome.value = '';
}

async function salvarEdicaoPessoa(id) {
    const nome = (document.getElementById(`editNome_${id}`)?.value || '').trim();
    const equipe = document.getElementById(`editEquipe_${id}`)?.value || 'Extensão';
    const vinculo = document.getElementById(`editVinculo_${id}`)?.value || 'voluntario';

    if (!nome) return;
    await dbFuncionarios.child(id).update({
        nome,
        equipe,
        vinculo,
        bolsista: vinculo === 'bolsista'
    });
}

async function arquivarPessoa(id, arquivar) {
    await dbFuncionarios.child(id).update({ arquivado: Boolean(arquivar) });
}

async function excluirPessoa(id) {
    if (!confirm('Excluir permanentemente este cadastro?')) return;
    await dbFuncionarios.child(id).remove();
}

function renderizarTabelasPessoasAdmin() {
    const tbodyAtivos = document.getElementById('tabelaGerirPessoas');
    const tbodyArq = document.getElementById('tabelaArquivadosAdmin');
    const badgeAtivos = document.getElementById('badgeQtdPessoas');
    const badgeArq = document.getElementById('badgeQtdArquivados');

    const ativos = listaFuncionarios.filter(f => !f.arquivado);
    const arquivados = listaFuncionarios.filter(f => f.arquivado);

    if (badgeAtivos) badgeAtivos.textContent = ativos.length === 1 ? '1 ativo' : `${ativos.length} ativos`;
    if (badgeArq) badgeArq.textContent = arquivados.length === 1 ? '1 arquivado' : `${arquivados.length} arquivados`;

    if (tbodyAtivos) {
        if (!ativos.length) {
            tbodyAtivos.innerHTML = '<tr><td colspan="4" class="vazio">Nenhum integrante ativo.</td></tr>';
        } else {
            tbodyAtivos.innerHTML = ativos.map(p => {
                const catsPessoa = [...new Set([...listaCategorias, p.equipe].filter(Boolean))];
                const optsCat = catsPessoa.map(c =>
                    `<option value="${escaparHTML(c)}" ${c === p.equipe ? 'selected' : ''}>${escaparHTML(c)}</option>`
                ).join('');
                return `
                    <tr>
                        <td style="text-align: left;">
                            <input type="text" id="editNome_${p.id}" class="input-nome-inline" value="${escaparHTML(p.nome)}">
                        </td>
                        <td>
                            <select id="editEquipe_${p.id}" onchange="salvarEdicaoPessoa('${p.id}')">${optsCat}</select>
                        </td>
                        <td>
                            <select id="editVinculo_${p.id}" onchange="salvarEdicaoPessoa('${p.id}')">
                                <option value="bolsista" ${p.vinculo === 'bolsista' ? 'selected' : ''}>Bolsista</option>
                                <option value="voluntario" ${p.vinculo !== 'bolsista' ? 'selected' : ''}>Voluntário</option>
                            </select>
                        </td>
                        <td>
                            <button type="button" class="btn-edit" onclick="salvarEdicaoPessoa('${p.id}')" title="Salvar alterações" aria-label="Salvar alterações">${SVG_SALVAR}</button>
                            <button type="button" class="btn-archive" onclick="arquivarPessoa('${p.id}', true)" title="Arquivar integrante" aria-label="Arquivar integrante">${SVG_ARQUIVAR}</button>
                            <button type="button" class="btn-del" onclick="excluirPessoa('${p.id}')" title="Excluir integrante" aria-label="Excluir integrante">${SVG_LIXEIRA}</button>
                        </td>
                    </tr>
                `;
            }).join('');
        }
    }

    if (tbodyArq) {
        if (!arquivados.length) {
            tbodyArq.innerHTML = '<tr><td colspan="4" class="vazio">Nenhum integrante arquivado.</td></tr>';
        } else {
            tbodyArq.innerHTML = arquivados.map(p => `
                <tr>
                    <td style="text-align: left; padding-left: 12px;">
                        ${escaparHTML(p.nome)} <span class="badge-arquivado">Arquivado</span>
                    </td>
                    <td>${escaparHTML(p.equipe)}</td>
                    <td>${p.vinculo === 'bolsista' ? 'Bolsista' : 'Voluntário'}</td>
                    <td>
                        <button type="button" class="btn-reativar" onclick="arquivarPessoa('${p.id}', false)">Reativar</button>
                        <button type="button" class="btn-del" onclick="excluirPessoa('${p.id}')">Excluir</button>
                    </td>
                </tr>
            `).join('');
        }
    }
}

/* ==========================================
   ADMIN: HISTÓRICO, LANÇAMENTO MANUAL E EXCEL
   ========================================== */
async function adicionarRegistroManual() {
    const nome = document.getElementById('adminNomeFuncionario')?.value || '';
    const iso = document.getElementById('adminData')?.value || '';
    const entradaRaw = document.getElementById('adminEntrada')?.value || '';
    const saidaRaw = document.getElementById('adminSaida')?.value || '';

    if (!nome || !iso || !entradaRaw) {
        alert('Preencha integrante, data e horário de entrada.');
        return;
    }

    const entrada = entradaRaw.length === 5 ? `${entradaRaw}:00` : entradaRaw;
    const saida = saidaRaw ? (saidaRaw.length === 5 ? `${saidaRaw}:00` : saidaRaw) : '';
    const minutos = saida ? calcularMinutos(entrada, saida) : 0;

    await dbRegistros.push({
        nome,
        iso,
        data: formatarDataBR(iso),
        entrada,
        saida,
        minutos
    });

    alert('Registro manual lançado com sucesso!');
}

async function excluirRegistro(id) {
    if (!confirm('Deseja excluir este registro de ponto?')) return;
    await dbRegistros.child(id).remove();
}

function atualizarTabelaAdmin() {
    const tbody = document.getElementById('tabelaAdmin');
    const badge = document.getElementById('badgeQtdRegistros');
    if (badge) {
        badge.textContent = listaRegistros.length === 1
            ? '1 registro'
            : `${listaRegistros.length} registros`;
    }
    if (!tbody) return;

    const filtro = normalizarTexto(document.getElementById('buscaNomeAdmin')?.value || '');
    const filtrados = filtro
        ? listaRegistros.filter(r => normalizarTexto(r.nome).includes(filtro))
        : listaRegistros;

    if (!filtrados.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="vazio">Nenhum registro encontrado.</td></tr>';
        return;
    }

    tbody.innerHTML = filtrados.slice(0, 250).map(r => `
        <tr>
            <td style="text-align: left; padding-left: 16px;"><strong>${escaparHTML(r.nome)}</strong></td>
            <td>${formatarDataBR(r.iso)}</td>
            <td class="hora">${escaparHTML(r.entrada || '--:--')}</td>
            <td class="hora">${r.saida ? escaparHTML(r.saida) : '<span style="color:#f59e0b;">Em aberto</span>'}</td>
            <td>
                <button type="button" class="btn-del" aria-label="Excluir registro" title="Excluir registro" onclick="excluirRegistro('${r.id}')">${SVG_FECHAR}</button>
            </td>
        </tr>
    `).join('');
}

async function exportarExcelFormatado() {
    const periodoId = document.getElementById('selectPeriodoExcel')?.value || 'todos';
    const registros = obterRegistrosFiltradosPorPeriodo(periodoId);

    if (!registros.length) {
        alert('Não há registros no período selecionado para exportar.');
        return;
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'HOLOC UFMA';

    const wsResumo = workbook.addWorksheet('Resumo de Horas');
    wsResumo.columns = [
        { header: 'Integrante', key: 'nome', width: 34 },
        { header: 'Equipe', key: 'equipe', width: 18 },
        { header: 'Vínculo', key: 'vinculo', width: 14 },
        { header: 'Turnos Concluídos', key: 'turnos', width: 18 },
        { header: 'Total de Horas', key: 'horas', width: 16 }
    ];

    wsResumo.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    wsResumo.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D9488' } };

    listaFuncionarios.filter(f => !f.arquivado).forEach(f => {
        const chavePessoa = normalizarTexto(f.nome);
        const regsPessoa = registros.filter(r => normalizarTexto(r.nome) === chavePessoa && r.saida);
        const totalMin = regsPessoa.reduce((acc, r) => acc + (r.minutos || 0), 0);
        wsResumo.addRow({
            nome: f.nome,
            equipe: f.equipe,
            vinculo: f.vinculo === 'bolsista' ? 'Bolsista' : 'Voluntário',
            turnos: regsPessoa.length,
            horas: formatarMinutosHoras(totalMin)
        });
    });

    const wsDetalhe = workbook.addWorksheet('Registros Detalhados');
    wsDetalhe.columns = [
        { header: 'Data', key: 'data', width: 14 },
        { header: 'Integrante', key: 'nome', width: 34 },
        { header: 'Entrada', key: 'entrada', width: 14 },
        { header: 'Saída', key: 'saida', width: 14 },
        { header: 'Duração', key: 'duracao', width: 14 }
    ];

    wsDetalhe.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    wsDetalhe.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

    registros.forEach(r => {
        wsDetalhe.addRow({
            data: formatarDataBR(r.iso),
            nome: r.nome,
            entrada: r.entrada || '-',
            saida: r.saida || 'Em aberto',
            duracao: r.saida ? formatarMinutosHoras(r.minutos) : '-'
        });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const { iso } = obterDataHoraFortaleza();
    saveAs(new Blob([buffer]), `Relatorio_Ponto_HOLOC_${iso}.xlsx`);
}

async function limparHistorico() {
    if (!confirm('ATENÇÃO: Isso baixará um backup completo em JSON e apagará TODOS os registros de ponto do banco. Deseja continuar?')) {
        return;
    }

    const { iso } = obterDataHoraFortaleza();
    const blob = new Blob([JSON.stringify(listaRegistros, null, 2)], { type: 'application/json;charset=utf-8' });
    saveAs(blob, `Backup_Registros_HOLOC_${iso}.json`);

    await dbRegistros.remove();
    alert('Backup baixado e histórico limpo com sucesso!');
}

/* ==========================================
   ADMIN: CONFIGURAÇÕES E TESTE DE GPS
   ========================================== */
function atualizarCamposConfigAdmin() {
    const inSenha = document.getElementById('novaSenhaPontoAdmin');
    const inDica = document.getElementById('novaDicaSenhaAdmin');
    const selMin = document.getElementById('selectMinutosEsquecimento');
    const inRaio = document.getElementById('inputRaioMetrosAdmin');

    const badgeRaio = document.getElementById('badgeRaioAdmin');
    const badgeEsq = document.getElementById('badgeTempoEsquecimentoAdmin');

    if (inSenha) inSenha.value = configuracoes.senhaPonto || '';
    if (inDica) inDica.value = configuracoes.dicaSenha || '';
    if (selMin) selMin.value = String(configuracoes.minutosEsquecimento || 30);
    if (inRaio) inRaio.value = String(configuracoes.raioMetros || 800);

    if (badgeRaio) badgeRaio.textContent = `Raio: ${configuracoes.raioMetros || 800}m`;
    if (badgeEsq) badgeEsq.textContent = `Esquecimento: ${configuracoes.minutosEsquecimento || 30} min`;
}

async function salvarRaioLocalizacao() {
    const raio = Number(document.getElementById('inputRaioMetrosAdmin')?.value || 800);
    if (raio < 10) {
        alert('O raio mínimo permitido é de 10 metros.');
        return;
    }
    await dbConfig.update({ raioMetros: raio });
    alert(`Raio de GPS atualizado para ${raio} metros.`);
}

async function salvarNovasSenhas() {
    const senhaPonto = (document.getElementById('novaSenhaPontoAdmin')?.value || '').trim();
    const dicaSenha = (document.getElementById('novaDicaSenhaAdmin')?.value || '').trim();
    const minutosEsquecimento = Number(document.getElementById('selectMinutosEsquecimento')?.value || 30);
    const raioMetros = Number(document.getElementById('inputRaioMetrosAdmin')?.value || 800);

    if (!senhaPonto) {
        alert('A senha do ponto não pode ficar vazia.');
        return;
    }

    await dbConfig.update({
        senhaPonto,
        dicaSenha,
        minutosEsquecimento,
        raioMetros
    });

    alert('Todas as regras e senhas foram salvas!');
}

async function testarLocalizacaoAdmin() {
    const box = document.getElementById('resultadoTesteGPS');
    if (!box) return;

    box.style.display = 'block';
    box.className = 'resultado-teste-gps carregando';
    box.textContent = 'Obtendo coordenadas GPS deste aparelho...';

    try {
        const coords = await obterPosicaoGPS();
        const distancia = calcularDistanciaMetros(
            coords.latitude,
            coords.longitude,
            configuracoes.latBase,
            configuracoes.lngBase
        );
        const dentro = distancia <= configuracoes.raioMetros;

        box.className = `resultado-teste-gps ${dentro ? 'dentro' : 'fora'}`;
        box.innerHTML = `
            <strong>${dentro ? 'Dentro da área permitida' : 'Fora do raio configurado'}</strong><br>
            Coordenadas atuais: <code>${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}</code> (precisão: ±${Math.round(coords.accuracy)}m)<br>
            Distância até a base HOLOC: <strong>${Math.round(distancia)}m</strong> (limite: ${configuracoes.raioMetros}m)
        `;
    } catch (err) {
        box.className = 'resultado-teste-gps fora';
        box.textContent = 'Não foi possível acessar o GPS deste dispositivo.';
    }
}

/* ==========================================
   INICIALIZAÇÃO
   ========================================== */
document.addEventListener('DOMContentLoaded', () => {
    iniciarListenersFirebase();
});
