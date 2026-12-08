/* ==========================================
   CONFIGURAÇÃO FIREBASE - HOLOC UFMA
   ========================================== */
const URL_PROJETO_EVENTOS = ''; // Cole aqui a URL do projeto separado de Eventos quando estiver pronto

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

/* ==========================================
   CONSTANTES E ESTADO GLOBAL
   ========================================== */
const FUSO_HORARIO = 'America/Fortaleza';
const COORDENADAS_PADRAO_HOLOC = {
    lat: -2.5332,
    lng: -44.2965
};
const TEMPO_INATIVIDADE_ADMIN_MS = 15 * 60 * 1000;
const COTA_FIREBASE_SPARK_BYTES = 1024 * 1024 * 1024; // 1 GB
const NOS_SISTEMA_PONTO = ['funcionarios', 'categorias', 'periodos', 'configuracoes', 'registros'];

// Regras oficiais de carga horária do HOLOC (turnos de 3h: 09h-12h e 13h-16h)
const MINUTOS_DIA_VALIDO = 180; // 3h mínimas para contar como dia válido na semana
const METAS_SEMANAIS = {
    bolsista: { minutos: 720, dias: 4, label: '12h ou 4 dias/sem' },
    voluntario: { minutos: 360, dias: 2, label: '6h ou 2 dias/sem' }
};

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
let pessoaEmEdicaoId = null;

// Estado do Painel de Foco (Rendimento Individual)
let integranteFocoAtual = null;
let mesFocoAtual = '';

/* ==========================================
   NAVEGAÇÃO PARA O PROJETO FUTURO DE EVENTOS
   ========================================== */
function abrirProjetoEventos(event) {
    if (URL_PROJETO_EVENTOS && URL_PROJETO_EVENTOS.trim() !== '') {
        window.location.href = URL_PROJETO_EVENTOS.trim();
        return;
    }
    if (event) event.preventDefault();
    alert('O sistema de Eventos funcionará em um projeto separado e será vinculado a este botão em breve.');
}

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
    return `${String(h).padStart(2, '0')}H${String(m).padStart(2, '0')}M`;
}

function formatarHorasMinutosMinusculo(minutosTotal) {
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
            registros: listaRegistros
        });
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
        if (inputSenhaPonto && configuracoes.dicaSenha) {
            inputSenhaPonto.placeholder = configuracoes.dicaSenha;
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
                    // Ignora nós inacessíveis
                }
            }
        }

        snapshotBrutoRegistros = val || {};
        reconstruirRegistrosEAtualizar();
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
        dot.classList.toggle('ativo', nomesUnicos.length > 0);
    }
}

function atualizarQuadrosHorasLaterais() {
    const { iso: hojeISO, dataBR: hojeBR } = obterDataHoraFortaleza();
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
        ? `De ${formatarDataBR(periodoObj.inicio)} até ${hojeBR}`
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
                    <aside class="quadro-lateral outros">
                        <div class="quadro-topo-fixo">
                            <span class="pill-equipe outros">${escaparHTML(nomeEquipe.toUpperCase())}</span>
                        </div>
                        <div class="quadro-colapsavel">
                            <div class="data-range">${escaparHTML(textoRange)}</div>
                            <div class="legenda-bolsista-pill">
                                <span class="estrela-dourada">★</span>
                                <span>Bolsista</span>
                            </div>
                            <ul class="lista-horas outros">${itensHtml}</ul>
                        </div>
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
        ul.innerHTML = '<li class="vazio">Nenhum integrante ativo</li>';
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
                <span class="nome" title="${escaparHTML(membro.nome)}">${escaparHTML(membro.nome)}</span>
                ${isBolsista ? '<span class="selo-bolsista-circle" title="Bolsista">★</span>' : ''}
            </div>
            <span class="badge-horas-lateral">${formatarMinutosHoras(totalMin)}</span>
        </li>
    `;
}

/* ==========================================
   BANDEJA DE NOMES + ANIMAÇÃO DAS COLUNAS LATERAIS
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
                ? '<span class="selo-bolsista-circle" title="Bolsista">★</span>'
                : '';
            return `
                <button type="button" class="opcao-nome-btn ${classe} ${sel}" data-nome="${escaparHTML(p.nome)}">
                    <span>${escaparHTML(p.nome)}</span>
                    ${seloBolsista}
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
    const gridPrincipal = document.getElementById('layoutPontoGrid');
    if (!painel || !trigger) return;

    const abrir = typeof forcarEstado === 'boolean'
        ? forcarEstado
        : !painel.classList.contains('aberto');

    painel.classList.toggle('aberto', abrir);
    trigger.classList.toggle('aberto', abrir);
    trigger.setAttribute('aria-expanded', String(abrir));

    if (gridPrincipal) {
        gridPrincipal.classList.toggle('bandeja-aberta', abrir);
    }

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
        aviso.style.display = 'block';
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

    barra.style.width = '100%';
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
    const modalSaida = document.getElementById('modalConfirmacaoSaida');
    if (modalSaida) {
        modalSaida.classList.add('aberto');
    }
}

function fecharModalConfirmacaoSaida() {
    saidaSemEntradaPendente = null;
    const modalSaida = document.getElementById('modalConfirmacaoSaida');
    if (modalSaida) {
        modalSaida.classList.remove('aberto');
    }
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

function toggleGrupoDiaPublico(iso) {
    diasFechadosPublico[iso] = !diasFechadosPublico[iso];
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
                        <td class="hora">${r.saida ? escaparHTML(r.saida) : '<span style="color:#2dd4bf;font-weight:600;">Em aberto</span>'}</td>
                    </tr>
                `;
            });
        }
    });

    tbody.innerHTML = html;
}

/* ==========================================
   AUTENTICAÇÃO E PAINEL ADMINISTRATIVO
   ========================================== */
function abrirModalAdmin() {
    if (auth.currentUser) {
        mostrarPainelAdmin();
        return;
    }
    const modal = document.getElementById('modalSenha');
    const erro = document.getElementById('erroLoginAdmin');
    if (erro) erro.style.display = 'none';
    if (modal) modal.classList.add('aberto');
    setTimeout(() => document.getElementById('inputEmailModal')?.focus(), 60);
}

function fecharModalAdmin() {
    const modal = document.getElementById('modalSenha');
    if (modal) modal.classList.remove('aberto');
}

async function verificarSenhaAdmin() {
    const email = (document.getElementById('inputEmailModal')?.value || '').trim();
    const senha = (document.getElementById('inputSenhaModal')?.value || '').trim();
    const erroEl = document.getElementById('erroLoginAdmin');
    const btn = document.getElementById('btnEntrarAdmin');

    if (!email || !senha) {
        if (erroEl) {
            erroEl.textContent = 'Preencha o e-mail e a senha.';
            erroEl.style.display = 'block';
        }
        return;
    }

    if (btn) btn.disabled = true;
    try {
        await auth.signInWithEmailAndPassword(email, senha);
        document.getElementById('inputSenhaModal').value = '';
        fecharModalAdmin();
        mostrarPainelAdmin();
    } catch (e) {
        if (erroEl) {
            erroEl.textContent = 'Credenciais inválidas ou acesso não autorizado.';
            erroEl.style.display = 'block';
        }
    } finally {
        if (btn) btn.disabled = false;
    }
}

function mostrarPainelAdmin() {
    const pub = document.getElementById('areaPublica');
    const adm = document.getElementById('painelAdmin');
    const emailEl = document.getElementById('emailAdminLogado');

    if (pub) pub.style.display = 'none';
    if (adm) adm.style.display = 'block';
    if (emailEl && auth.currentUser) {
        emailEl.textContent = auth.currentUser.email || 'Administrador';
    }

    const mesInput = document.getElementById('mesRendimentoAdmin');
    if (mesInput && !mesInput.value) {
        mesInput.value = obterDataHoraFortaleza().mesAno;
    }

    atualizarMonitorArmazenamentoFirebase();
    atualizarRendimentoIndividual();
    reiniciarTimerInatividadeAdmin();
}

function fecharAdmin() {
    const pub = document.getElementById('areaPublica');
    const adm = document.getElementById('painelAdmin');
    if (adm) adm.style.display = 'none';
    if (pub) pub.style.display = 'block';
    clearTimeout(timerInatividadeAdmin);

    if (integranteFocoAtual) {
        integranteFocoAtual = null;
        atualizarRendimentoIndividual();
    }
}

async function sairContaAdmin() {
    await auth.signOut();
    fecharAdmin();
}

function reiniciarTimerInatividadeAdmin() {
    clearTimeout(timerInatividadeAdmin);
    const adm = document.getElementById('painelAdmin');
    if (!adm || adm.style.display === 'none') return;
    timerInatividadeAdmin = setTimeout(() => {
        sairContaAdmin();
    }, TEMPO_INATIVIDADE_ADMIN_MS);
}

['mousemove', 'keydown', 'click', 'scroll'].forEach(evt => {
    document.addEventListener(evt, reiniciarTimerInatividadeAdmin, { passive: true });
});

function toggleSecaoAdmin(idSecao) {
    const sec = document.getElementById(idSecao);
    if (!sec) return;

    const ficouFechada = sec.classList.toggle('fechada');

    // Quando minimizar a aba de rendimento individual, volta para a lista de todos
    if (idSecao === 'secaoRendimentoAdmin' && ficouFechada && integranteFocoAtual) {
        integranteFocoAtual = null;
        atualizarRendimentoIndividual();
    }
}

function alternarTodasSecoesAdmin(recolher) {
    const deveFechar = Boolean(recolher);
    document.querySelectorAll('#adminSecoesGrid .admin-secao').forEach(sec => {
        sec.classList.toggle('fechada', deveFechar);
    });

    if (deveFechar && integranteFocoAtual) {
        integranteFocoAtual = null;
        atualizarRendimentoIndividual();
    }
}

/* ==========================================
   RENDIMENTO INDIVIDUAL E METAS (TURNOS DE 3H)
   ========================================== */
function obterSemanasDoMes(mesAno) {
    const [anoStr, mesStr] = mesAno.split('-');
    const ano = Number(anoStr);
    const mes = Number(mesStr);
    const ultimoDia = new Date(ano, mes, 0).getDate();

    const semanas = [];
    let semanaAtual = { numero: 1, dias: [], diaInicio: 1, diaFim: 1 };

    for (let d = 1; d <= ultimoDia; d++) {
        const dataObj = new Date(ano, mes - 1, d);
        const iso = `${anoStr}-${mesStr}-${String(d).padStart(2, '0')}`;
        const diaSemana = dataObj.getDay(); // 0 = Dom, 6 = Sáb

        if (diaSemana === 0 && semanaAtual.dias.length > 0) {
            semanas.push(semanaAtual);
            semanaAtual = { numero: semanas.length + 1, dias: [], diaInicio: d, diaFim: d };
        }
        semanaAtual.dias.push(iso);
        semanaAtual.diaFim = d;
    }

    if (semanaAtual.dias.length > 0) {
        semanas.push(semanaAtual);
    }

    return semanas;
}

function calcularMetricasMensaisIntegrante(pessoa, mesAno) {
    const chaveNome = normalizarTexto(pessoa.nome);
    const meta = METAS_SEMANAIS[pessoa.vinculo] || METAS_SEMANAIS.voluntario;
    const regsMes = listaRegistros.filter(r =>
        normalizarTexto(r.nome) === chaveNome &&
        (r.iso || '').startsWith(mesAno) &&
        r.saida
    );

    const minutosPorDia = {};
    let minutosManha = 0;
    let minutosTarde = 0;

    regsMes.forEach(r => {
        const min = r.minutos || 0;
        minutosPorDia[r.iso] = (minutosPorDia[r.iso] || 0) + min;

        const horaIni = Number((r.entrada || '00:00').split(':')[0]);
        if (horaIni < 12) {
            minutosManha += min;
        } else {
            minutosTarde += min;
        }
    });

    const totalMinutos = regsMes.reduce((acc, r) => acc + (r.minutos || 0), 0);
    const diasComPresenca = Object.keys(minutosPorDia).length;
    const diasValidos = Object.values(minutosPorDia).filter(m => m >= MINUTOS_DIA_VALIDO).length;
    const diasParciais = Math.max(0, diasComPresenca - diasValidos);

    const semanas = obterSemanasDoMes(mesAno).map(sem => {
        let minSemana = 0;
        let diasValidosSemana = 0;
        sem.dias.forEach(iso => {
            const minDia = minutosPorDia[iso] || 0;
            minSemana += minDia;
            if (minDia >= MINUTOS_DIA_VALIDO) diasValidosSemana++;
        });
        const cumpriu = minSemana >= meta.minutos || diasValidosSemana >= meta.dias;
        return {
            ...sem,
            minutos: minSemana,
            diasValidos: diasValidosSemana,
            cumpriu
        };
    });

    const semanasCumpridas = semanas.filter(s => s.cumpriu).length;
    const metaMensalEstimadaMin = meta.minutos * semanas.length;
    const percentualMensal = metaMensalEstimadaMin > 0
        ? Math.min(100, Math.round((totalMinutos / metaMensalEstimadaMin) * 100))
        : 0;

    return {
        totalMinutos,
        totalBatidasConcluidas: regsMes.length,
        diasComPresenca,
        diasValidos,
        diasParciais,
        minutosPorDia,
        minutosManha,
        minutosTarde,
        semanas,
        semanasCumpridas,
        meta,
        metaMensalEstimadaMin,
        percentualMensal
    };
}

function atualizarRendimentoIndividual() {
    const container = document.getElementById('containerRendimentoIndividual');
    const resumoEl = document.getElementById('resumoGeralRendimento');
    const badgeMes = document.getElementById('badgeRendimentoAdmin');
    const badgeAtivos = document.getElementById('badgeRendimentoAtivosAdmin');
    const barraFiltros = document.getElementById('barraFiltrosRendimento');
    if (!container) return;

    const mesInput = document.getElementById('mesRendimentoAdmin');
    const mesSelecionado = mesInput?.value || obterDataHoraFortaleza().mesAno;
    if (mesInput && !mesInput.value) mesInput.value = mesSelecionado;

    const ativos = listaFuncionarios.filter(f => !f.arquivado);
    if (badgeAtivos) badgeAtivos.textContent = `${ativos.length} ativos`;

    // Modo Foco Individual
    if (integranteFocoAtual) {
        const pessoa = ativos.find(f => f.id === integranteFocoAtual) || listaFuncionarios.find(f => f.id === integranteFocoAtual);
        if (pessoa) {
            const mesAlvo = mesFocoAtual || mesSelecionado;
            if (badgeMes) {
                const [a, m] = mesAlvo.split('-');
                badgeMes.textContent = `${m}/${a}`;
            }
            if (barraFiltros) barraFiltros.style.display = 'none';
            if (resumoEl) resumoEl.style.display = 'none';
            renderizarFocoIntegrante(container, pessoa, mesAlvo);
            return;
        }
        integranteFocoAtual = null;
    }

    if (badgeMes) {
        const [a, m] = mesSelecionado.split('-');
        badgeMes.textContent = `${m}/${a}`;
    }

    if (barraFiltros) barraFiltros.style.display = 'grid';
    if (resumoEl) resumoEl.style.display = 'grid';

    const filtroEq = document.getElementById('filtroEquipeRendimento')?.value || 'todas';
    const filtroVinc = document.getElementById('filtroVinculoRendimento')?.value || 'todos';
    const busca = normalizarTexto(document.getElementById('buscaRendimentoAdmin')?.value || '');

    const filtrados = ativos.filter(p => {
        if (filtroEq !== 'todas' && p.equipe !== filtroEq) return false;
        if (filtroVinc !== 'todos' && p.vinculo !== filtroVinc) return false;
        if (busca && !normalizarTexto(p.nome).includes(busca)) return false;
        return true;
    });

    const analises = filtrados.map(p => ({
        pessoa: p,
        metricas: calcularMetricasMensaisIntegrante(p, mesSelecionado)
    }));

    const totalHorasGeral = analises.reduce((acc, a) => acc + a.metricas.totalMinutos, 0);
    const totalDiasValidos = analises.reduce((acc, a) => acc + a.metricas.diasValidos, 0);
    const acima75 = analises.filter(a => a.metricas.percentualMensal >= 75).length;

    if (resumoEl) {
        resumoEl.innerHTML = `
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Horas Totais no Mês</div>
                <div class="kpi-valor">${formatarMinutosHoras(totalHorasGeral)}</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Turnos Válidos (≥ 3h/dia)</div>
                <div class="kpi-valor">${totalDiasValidos} dias</div>
            </div>
            <div class="card-kpi-rendimento">
                <div class="kpi-titulo">Integrantes ≥ 75% da Meta</div>
                <div class="kpi-valor">${acima75} / ${analises.length}</div>
            </div>
        `;
    }

    if (!analises.length) {
        container.innerHTML = '<p style="color:var(--texto-suave);padding:12px 0;">Nenhum integrante encontrado para os filtros selecionados.</p>';
        return;
    }

    const grupos = {};
    analises.forEach(item => {
        const eq = item.pessoa.equipe || 'Outros';
        if (!grupos[eq]) grupos[eq] = [];
        grupos[eq].push(item);
    });

    container.innerHTML = `<div class="grupos-rendimento-container">` +
        Object.entries(grupos).map(([equipe, itens]) => {
            const classe = obterClasseEquipe(equipe);
            const cardsHtml = itens.map(({ pessoa, metricas }) => {
                const statusClasse = metricas.percentualMensal >= 80
                    ? 'ok'
                    : (metricas.totalMinutos > 0 ? 'andamento' : 'neutro');
                return `
                    <div class="item-integrante-rendimento" onclick="abrirFocoIntegrante('${escaparHTML(pessoa.id)}')">
                        <div class="bloco-integrante-topo">
                            <span class="item-integrante-nome cor-${classe}">${escaparHTML(pessoa.nome)}</span>
                            <span class="tag-vinculo-limpa ${pessoa.vinculo}">
                                ${pessoa.vinculo === 'bolsista' ? '★ Bolsista' : 'Voluntário'}
                            </span>
                        </div>
                        <div class="bloco-horas-linha">
                            <span class="bloco-horas-valor">${formatarMinutosHoras(metricas.totalMinutos)}</span>
                            <span class="bloco-horas-meta">Meta: ${metricas.meta.label}</span>
                        </div>
                        <div class="bloco-barra-trilho">
                            <div class="bloco-barra-fill ${statusClasse}" style="width: ${metricas.percentualMensal}%;"></div>
                        </div>
                        <div class="bloco-integrante-rodape">
                            <span class="status-limpo ${statusClasse === 'neutro' ? '' : statusClasse}">
                                <span class="ponto-status"></span>
                                ${metricas.semanasCumpridas}/${metricas.semanas.length} sem. cumpridas
                            </span>
                            <span>${metricas.diasValidos} dias ≥3h</span>
                        </div>
                    </div>
                `;
            }).join('');

            return `
                <div>
                    <div class="grupo-equipe-header">
                        <span class="cor-${classe}">${escaparHTML(equipe)}</span>
                        <span class="grupo-equipe-qtd">${itens.length}</span>
                    </div>
                    <div class="grid-blocos-rendimento">${cardsHtml}</div>
                </div>
            `;
        }).join('') +
    `</div>`;
}

function abrirFocoIntegrante(pessoaId) {
    integranteFocoAtual = pessoaId;
    mesFocoAtual = document.getElementById('mesRendimentoAdmin')?.value || obterDataHoraFortaleza().mesAno;
    atualizarRendimentoIndividual();
}

function voltarListaRendimento() {
    integranteFocoAtual = null;
    atualizarRendimentoIndividual();
}

function navegarMesFoco(delta) {
    const base = mesFocoAtual || obterDataHoraFortaleza().mesAno;
    const [ano, mes] = base.split('-').map(Number);
    const d = new Date(ano, mes - 1 + delta, 1);
    mesFocoAtual = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    atualizarRendimentoIndividual();
}

function renderizarFocoIntegrante(container, pessoa, mesAno) {
    const m = calcularMetricasMensaisIntegrante(pessoa, mesAno);
    const [anoStr, mesStr] = mesAno.split('-');
    const hojeISO = obterDataHoraFortaleza().iso;
    const metaHorasSem = Math.floor(m.meta.minutos / 60);

    const totalTurno = m.minutosManha + m.minutosTarde;
    const pctManha = totalTurno > 0 ? Math.round((m.minutosManha / totalTurno) * 100) : 0;
    const pctTarde = totalTurno > 0 ? (100 - pctManha) : 0;

    // Calendário do mês
    const primeiroDiaSemana = new Date(Number(anoStr), Number(mesStr) - 1, 1).getDay();
    const totalDiasMes = new Date(Number(anoStr), Number(mesStr), 0).getDate();
    let celulasCal = Array(primeiroDiaSemana).fill('<div></div>').join('');
    for (let d = 1; d <= totalDiasMes; d++) {
        const iso = `${anoStr}-${mesStr}-${String(d).padStart(2, '0')}`;
        const minDia = m.minutosPorDia[iso] || 0;
        const cls = minDia >= MINUTOS_DIA_VALIDO ? 'valido' : (minDia > 0 ? 'curto' : '');
        const clsHoje = iso === hojeISO ? 'hoje' : '';
        celulasCal += `<div class="celula-dia-cal ${cls} ${clsHoje}" title="${formatarDataBR(iso)}: ${formatarHorasMinutosMinusculo(minDia)}">${d}</div>`;
    }

    // Barras semanais com linha da meta
    const maxMinSem = Math.max(m.meta.minutos * 1.25, ...m.semanas.map(s => s.minutos), 60);
    const pctLinhaMeta = Math.min(90, Math.max(18, Math.round((m.meta.minutos / maxMinSem) * 100)));

    const barrasHtml = m.semanas.map(s => {
        const hPct = s.minutos > 0 ? Math.min(100, Math.max(6, Math.round((s.minutos / maxMinSem) * 100))) : 3;
        const cor = s.cumpriu ? '#2dd4bf' : '#f59e0b';
        return `
            <div class="coluna-barra-item">
                <span class="barra-valor-topo">${formatarHorasMinutosMinusculo(s.minutos)}</span>
                <div class="barra-trilho">
                    <div class="barra-preenchimento" data-altura="${hPct}%" style="height: 0%; background: ${cor};"></div>
                </div>
            </div>
        `;
    }).join('');

    const eixoXHtml = m.semanas.map(s =>
        `<span class="${s.cumpriu ? 'sem-destaque' : ''}">Sem ${s.numero}</span>`
    ).join('');

    const nomeEquipePill = normalizarTexto(pessoa.equipe).startsWith('equipe')
        ? pessoa.equipe
        : `Equipe de ${pessoa.equipe}`;

    const labelVinculoPill = pessoa.vinculo === 'bolsista'
        ? '★ Bolsista (12h ou 4 dias/sem)'
        : 'Voluntário (6h ou 2 dias/sem)';

    container.innerHTML = `
        <div class="foco-voltar-row animar-entrada-foco animar-delay-1">
            <button type="button" class="btn-voltar-lista-rendimento" onclick="voltarListaRendimento()">
                <svg class="ico-svg seta-voltar-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polyline points="15 18 9 12 15 6"></polyline>
                </svg>
                <span>Voltar à lista geral</span>
            </button>
        </div>

        <div class="foco-header-bar animar-entrada-foco animar-delay-1">
            <div class="foco-pessoa-info">
                <span class="foco-pessoa-nome">${escaparHTML(pessoa.nome)}</span>
                <span class="foco-pill-meta">${escaparHTML(nomeEquipePill)}</span>
                <span class="foco-pill-meta">${labelVinculoPill}</span>
            </div>
            <div class="foco-seletor-mes">
                <button type="button" class="btn-nav-mes" onclick="navegarMesFoco(-1)" title="Mês anterior">‹</button>
                <span class="foco-mes-badge">${mesStr}/${anoStr}</span>
                <button type="button" class="btn-nav-mes" onclick="navegarMesFoco(1)" title="Próximo mês">›</button>
            </div>
        </div>

        <div class="foco-kpis-grid animar-entrada-foco animar-delay-2">
            <div class="card-foco-kpi">
                <div class="foco-kpi-label">Carga Horária no Mês</div>
                <div class="foco-kpi-principal teal">${formatarHorasMinutosMinusculo(m.totalMinutos)}</div>
                <div class="foco-kpi-sub">Referência mensal: ${formatarHorasMinutosMinusculo(m.metaMensalEstimadaMin)}</div>
            </div>
            <div class="card-foco-kpi">
                <div class="foco-kpi-label">Dias Válidos (≥ 3h)</div>
                <div class="foco-kpi-principal amber">${m.diasValidos} dia(s)</div>
                <div class="foco-kpi-sub">${m.diasParciais} dia(s) parcial(is) &lt; 3h</div>
            </div>
            <div class="card-foco-kpi">
                <div class="foco-kpi-label">Semanas na Meta</div>
                <div class="foco-kpi-principal white">${m.semanasCumpridas}/${m.semanas.length}</div>
                <div class="foco-kpi-sub">Meta: ${metaHorasSem}h ou ${m.meta.dias} dias ≥ 3h</div>
            </div>
        </div>

        <div class="foco-graficos-grid animar-entrada-foco animar-delay-3">
            <div class="card-grafico-foco">
                <div class="grafico-titulo-row">
                    <span>Desempenho por Semana</span>
                    <span class="grafico-titulo-meta">Meta: ${metaHorasSem}h/sem</span>
                </div>
                <div class="grafico-barras-area">
                    <div class="linha-meta-grafico" style="bottom: ${pctLinhaMeta}%;">
                        <span>Meta (${metaHorasSem}h)</span>
                    </div>
                    ${barrasHtml}
                </div>
                <div class="grafico-eixo-x">${eixoXHtml}</div>
            </div>

            <div class="card-calendario-foco">
                <div class="grafico-titulo-row">
                    <span>Frequência Diária (${mesStr}/${anoStr})</span>
                </div>
                <div class="calendario-dias-semana">
                    <span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>
                </div>
                <div class="calendario-grid-mes" style="margin-top:8px;">${celulasCal}</div>
                <div class="legenda-calendario-foco">
                    <span><i class="quadrado-legenda" style="background:rgba(20,184,166,0.35);border:1px solid #2dd4bf;"></i>Dia válido (≥ 3h)</span>
                    <span><i class="quadrado-legenda" style="background:rgba(245,158,11,0.35);border:1px solid #fbbf24;"></i>Turno curto (&lt; 3h)</span>
                </div>
            </div>
        </div>

        <div class="foco-insights-grid animar-entrada-foco animar-delay-4">
            <div class="card-resumo-foco">
                <div class="grafico-titulo-row"><span>Distribuição por Turno</span></div>
                <div class="linha-detalhe-foco">
                    <span>Manhã (09h–12h): <strong>${formatarHorasMinutosMinusculo(m.minutosManha)}</strong></span>
                    <span>Tarde (13h–16h): <strong>${formatarHorasMinutosMinusculo(m.minutosTarde)}</strong></span>
                </div>
                <div class="barra-turno-split">
                    <div class="turno-manha-fill" data-largura="${pctManha}%" style="width: 0%;"></div>
                    <div class="turno-tarde-fill" data-largura="${pctTarde}%" style="width: 0%;"></div>
                </div>
                <div class="linha-batidas-rodape">
                    <span>Total de batidas concluídas no mês:</span>
                    <strong>${m.totalBatidasConcluidas}</strong>
                </div>
            </div>

            <div class="card-resumo-foco">
                <div class="grafico-titulo-row"><span>Detalhamento Semanal</span></div>
                <div class="grid-semanas-detalhe">
                    ${m.semanas.map(s => `
                        <div class="card-semana-mini ${s.cumpriu ? 'cumprida' : ''}">
                            <div class="semana-mini-titulo">Semana ${s.numero} (dias ${s.diaInicio}–${s.diaFim})</div>
                            <div class="semana-mini-sub">Acumulado: <strong>${formatarHorasMinutosMinusculo(s.minutos)}</strong> • ${s.diasValidos} dia(s) ≥ 3h</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
    `;

    // Dispara as animações suaves das barras e do progresso de turno logo após inserir no DOM
    requestAnimationFrame(() => {
        container.querySelectorAll('.barra-preenchimento[data-altura]').forEach(el => {
            el.style.height = el.dataset.altura;
        });
        container.querySelectorAll('[data-largura]').forEach(el => {
            el.style.width = el.dataset.largura;
        });
    });
}

/* ==========================================
   CRUD ADMIN: PERÍODOS, EQUIPES, INTEGRANTES E REGISTROS
   ========================================== */
async function iniciarNovoPeriodo() {
    const nome = (document.getElementById('nomeNovoPeriodoAdmin')?.value || '').trim();
    const inicio = document.getElementById('dataNovoPeriodoAdmin')?.value || obterDataHoraFortaleza().iso;

    if (!nome) {
        alert('Informe o nome do período acadêmico.');
        return;
    }

    const updates = {};
    listaPeriodos.forEach(p => {
        updates[`${p.id}/ativo`] = false;
    });
    const novaChave = dbPeriodos.push().key;
    updates[novaChave] = { nome, inicio, ativo: true };

    await dbPeriodos.update(updates);
    document.getElementById('nomeNovoPeriodoAdmin').value = '';
}

async function ativarPeriodo(id) {
    const updates = {};
    listaPeriodos.forEach(p => {
        updates[`${p.id}/ativo`] = (p.id === id);
    });
    await dbPeriodos.update(updates);
}

async function excluirPeriodo(id) {
    if (!confirm('Deseja remover este marco de período? Os registros de ponto não serão apagados.')) return;
    await dbPeriodos.child(id).remove();
}

function renderizarPeriodosAdmin() {
    const el = document.getElementById('listaPeriodosAdmin');
    if (!el) return;

    if (!listaPeriodos.length) {
        el.innerHTML = '<p style="color:var(--texto-suave);font-size:0.84rem;">Nenhum período cadastrado.</p>';
        return;
    }

    el.innerHTML = listaPeriodos.map(p => `
        <div class="item-periodo-admin">
            <div>
                <strong>${escaparHTML(p.nome)}</strong> • Início: ${formatarDataBR(p.inicio)}
                ${p.ativo ? '<span class="badge-periodo-atual">Ativo</span>' : ''}
            </div>
            <div style="display:flex;gap:6px;">
                ${!p.ativo ? `<button type="button" class="btn-edit" onclick="ativarPeriodo('${escaparHTML(p.id)}')">Ativar</button>` : ''}
                <button type="button" class="btn-del" onclick="excluirPeriodo('${escaparHTML(p.id)}')">Excluir</button>
            </div>
        </div>
    `).join('');
}

function atualizarSelectsCategorias() {
    const selNovaPessoa = document.getElementById('novaEquipaPessoa');
    const selFiltroRend = document.getElementById('filtroEquipeRendimento');

    if (selNovaPessoa) {
        selNovaPessoa.innerHTML = listaCategorias
            .map(c => `<option value="${escaparHTML(c)}">${escaparHTML(c)}</option>`)
            .join('');
    }
    if (selFiltroRend) {
        const atual = selFiltroRend.value;
        selFiltroRend.innerHTML = '<option value="todas">Todas as Equipes</option>' +
            listaCategorias.map(c => `<option value="${escaparHTML(c)}">${escaparHTML(c)}</option>`).join('');
        if ([...selFiltroRend.options].some(o => o.value === atual)) selFiltroRend.value = atual;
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
    input.value = '';
}

async function excluirCategoria(nome) {
    if (!confirm(`Remover a equipe "${nome}"?`)) return;
    const novaLista = listaCategorias.filter(c => c !== nome);
    await dbCategorias.set(novaLista.length ? novaLista : ['Extensão', 'Pesquisa']);
}

function renderizarCategoriasAdmin() {
    const el = document.getElementById('listaCategoriasAdmin');
    const badge = document.getElementById('badgeQtdCategorias');
    if (badge) badge.textContent = `${listaCategorias.length} categorias`;
    if (!el) return;

    el.innerHTML = listaCategorias.map(c => `
        <span class="tag-cat">
            <span>${escaparHTML(c)}</span>
            <button type="button" onclick="excluirCategoria('${escaparHTML(c)}')" title="Remover">✕</button>
        </span>
    `).join('');
}

async function adicionarNovaPessoa() {
    const nome = (document.getElementById('novoNomePessoa')?.value || '').trim();
    const equipe = document.getElementById('novaEquipaPessoa')?.value || 'Extensão';
    const vinculo = document.getElementById('novoVinculoPessoa')?.value || 'voluntario';

    if (!nome) {
        alert('Digite o nome completo do integrante.');
        return;
    }

    await dbFuncionarios.push({
        nome,
        equipe,
        vinculo,
        arquivado: false
    });

    document.getElementById('novoNomePessoa').value = '';
}

function iniciarEdicaoPessoa(id) {
    pessoaEmEdicaoId = id;
    renderizarTabelasPessoasAdmin();
}

function cancelarEdicaoPessoa() {
    pessoaEmEdicaoId = null;
    renderizarTabelasPessoasAdmin();
}

async function salvarEdicaoPessoa(id) {
    const nome = (document.getElementById(`editNome_${id}`)?.value || '').trim();
    const equipe = document.getElementById(`editEquipe_${id}`)?.value || 'Extensão';
    const vinculo = document.getElementById(`editVinculo_${id}`)?.value || 'voluntario';

    if (!nome) return;
    await dbFuncionarios.child(id).update({ nome, equipe, vinculo });
    pessoaEmEdicaoId = null;
}

async function alternarArquivamentoPessoa(id, arquivar) {
    await dbFuncionarios.child(id).update({ arquivado: Boolean(arquivar) });
}

async function excluirPessoa(id, nome) {
    if (!confirm(`Excluir permanentemente "${nome}" do cadastro?`)) return;
    await dbFuncionarios.child(id).remove();
}

function renderizarTabelasPessoasAdmin() {
    const tbodyAtivos = document.getElementById('tabelaGerirPessoas');
    const tbodyArq = document.getElementById('tabelaArquivadosAdmin');
    const badgeAtivos = document.getElementById('badgeQtdPessoas');
    const badgeArq = document.getElementById('badgeQtdArquivados');

    const ativos = listaFuncionarios.filter(f => !f.arquivado);
    const arquivados = listaFuncionarios.filter(f => f.arquivado);

    if (badgeAtivos) badgeAtivos.textContent = `${ativos.length} ativos`;
    if (badgeArq) badgeArq.textContent = `${arquivados.length} arquivados`;

    if (tbodyAtivos) {
        if (!ativos.length) {
            tbodyAtivos.innerHTML = '<tr><td colspan="4" class="vazio">Nenhum integrante ativo.</td></tr>';
        } else {
            tbodyAtivos.innerHTML = ativos.map(p => {
                if (pessoaEmEdicaoId === p.id) {
                    const optsEq = listaCategorias.map(c =>
                        `<option value="${escaparHTML(c)}" ${c === p.equipe ? 'selected' : ''}>${escaparHTML(c)}</option>`
                    ).join('');
                    return `
                        <tr>
                            <td style="text-align:left;"><input type="text" id="editNome_${p.id}" class="input-nome-inline" value="${escaparHTML(p.nome)}"></td>
                            <td><select id="editEquipe_${p.id}">${optsEq}</select></td>
                            <td>
                                <select id="editVinculo_${p.id}">
                                    <option value="voluntario" ${p.vinculo === 'voluntario' ? 'selected' : ''}>Voluntário</option>
                                    <option value="bolsista" ${p.vinculo === 'bolsista' ? 'selected' : ''}>Bolsista</option>
                                </select>
                            </td>
                            <td style="display:flex;gap:6px;justify-content:center;">
                                <button type="button" class="btn-edit" onclick="salvarEdicaoPessoa('${p.id}')">Salvar</button>
                                <button type="button" class="btn-del" onclick="cancelarEdicaoPessoa()">Cancelar</button>
                            </td>
                        </tr>
                    `;
                }

                return `
                    <tr>
                        <td style="text-align:left;"><strong>${escaparHTML(p.nome)}</strong></td>
                        <td>${escaparHTML(p.equipe)}</td>
                        <td>${p.vinculo === 'bolsista' ? '★ Bolsista' : 'Voluntário'}</td>
                        <td style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
                            <button type="button" class="btn-edit" onclick="iniciarEdicaoPessoa('${p.id}')">Editar</button>
                            <button type="button" class="btn-archive" onclick="alternarArquivamentoPessoa('${p.id}', true)">Arquivar</button>
                            <button type="button" class="btn-del" onclick="excluirPessoa('${p.id}', '${escaparHTML(p.nome)}')">Excluir</button>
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
                    <td style="text-align:left;">${escaparHTML(p.nome)} <span class="badge-arquivado">Arquivado</span></td>
                    <td>${escaparHTML(p.equipe)}</td>
                    <td>${p.vinculo === 'bolsista' ? '★ Bolsista' : 'Voluntário'}</td>
                    <td style="display:flex;gap:6px;justify-content:center;">
                        <button type="button" class="btn-reativar" onclick="alternarArquivamentoPessoa('${p.id}', false)">Reativar</button>
                        <button type="button" class="btn-del" onclick="excluirPessoa('${p.id}', '${escaparHTML(p.nome)}')">Excluir</button>
                    </td>
                </tr>
            `).join('');
        }
    }
}

function atualizarSelectsFuncionariosAdmin() {
    const sel = document.getElementById('adminNomeFuncionario');
    if (!sel) return;
    const ativos = listaFuncionarios.filter(f => !f.arquivado);
    sel.innerHTML = ativos
        .map(p => `<option value="${escaparHTML(p.nome)}">${escaparHTML(p.nome)} (${escaparHTML(p.equipe)})</option>`)
        .join('');
}

async function adicionarRegistroManual() {
    const nome = document.getElementById('adminNomeFuncionario')?.value || '';
    const iso = document.getElementById('adminData')?.value || '';
    const ent = document.getElementById('adminEntrada')?.value || '';
    const sai = document.getElementById('adminSaida')?.value || '';

    if (!nome || !iso || !ent) {
        alert('Selecione o integrante, a data e o horário de entrada.');
        return;
    }

    const entradaFmt = ent.length === 5 ? `${ent}:00` : ent;
    const saidaFmt = sai ? (sai.length === 5 ? `${sai}:00` : sai) : '';
    const minutos = saidaFmt ? calcularMinutos(entradaFmt, saidaFmt) : 0;

    await dbRegistros.push({
        nome,
        iso,
        data: formatarDataBR(iso),
        entrada: entradaFmt,
        saida: saidaFmt,
        minutos
    });

    document.getElementById('adminEntrada').value = '';
    document.getElementById('adminSaida').value = '';
}

async function excluirRegistro(id) {
    if (!confirm('Deseja excluir este registro de ponto?')) return;
    await dbRegistros.child(id).remove();
}

function atualizarTabelaAdmin() {
    const tbody = document.getElementById('tabelaAdmin');
    const badge = document.getElementById('badgeQtdRegistros');
    if (badge) badge.textContent = `${listaRegistros.length} registros`;
    if (!tbody) return;

    const busca = normalizarTexto(document.getElementById('buscaNomeAdmin')?.value || '');
    const filtrados = busca
        ? listaRegistros.filter(r => normalizarTexto(r.nome).includes(busca))
        : listaRegistros;

    if (!filtrados.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="vazio">Nenhum registro encontrado.</td></tr>';
        return;
    }

    tbody.innerHTML = filtrados.slice(0, 200).map(r => `
        <tr>
            <td style="text-align:left;padding-left:16px;"><strong>${escaparHTML(r.nome)}</strong></td>
            <td>${formatarDataBR(r.iso)}</td>
            <td class="hora">${escaparHTML(r.entrada || '--:--')}</td>
            <td class="hora">${r.saida ? escaparHTML(r.saida) : 'Em aberto'}</td>
            <td><button type="button" class="btn-del" onclick="excluirRegistro('${escaparHTML(r.id)}')">Excluir</button></td>
        </tr>
    `).join('');
}

async function limparHistorico() {
    if (!confirm('Isso fará o download de um backup JSON e apagará TODOS os registros de ponto. Continuar?')) return;

    const blob = new Blob([JSON.stringify(snapshotBrutoRegistros || {}, null, 2)], { type: 'application/json' });
    if (typeof saveAs === 'function') {
        saveAs(blob, `backup-holoc-ponto-${obterDataHoraFortaleza().iso}.json`);
    }

    await dbRegistros.remove();
}

/* ==========================================
   EXPORTAÇÃO EXCEL (.XLSX)
   ========================================== */
async function exportarExcelFormatado() {
    if (typeof ExcelJS === 'undefined') {
        alert('Biblioteca ExcelJS ainda carregando. Tente novamente em alguns segundos.');
        return;
    }

    const periodoId = document.getElementById('selectPeriodoExcel')?.value || 'todos';
    const regs = obterRegistrosFiltradosPorPeriodo(periodoId);
    const periodoObj = listaPeriodos.find(p => p.id === periodoId);
    const nomePeriodo = periodoObj ? periodoObj.nome : 'Geral';

    const wb = new ExcelJS.Workbook();
    const wsResumo = wb.addWorksheet('Resumo de Horas');
    const wsDetalhe = wb.addWorksheet('Registros Detalhados');

    wsResumo.columns = [
        { header: 'Integrante', key: 'nome', width: 34 },
        { header: 'Equipe', key: 'equipe', width: 18 },
        { header: 'Vínculo', key: 'vinculo', width: 15 },
        { header: 'Total Acumulado', key: 'horas', width: 18 },
        { header: 'Minutos Totais', key: 'minutos', width: 16 }
    ];

    const mapaMin = {};
    regs.forEach(r => {
        if (!r.saida) return;
        const k = normalizarTexto(r.nome);
        mapaMin[k] = (mapaMin[k] || 0) + (r.minutos || 0);
    });

    listaFuncionarios.filter(f => !f.arquivado).forEach(f => {
        const min = mapaMin[normalizarTexto(f.nome)] || 0;
        wsResumo.addRow({
            nome: f.nome,
            equipe: f.equipe,
            vinculo: f.vinculo === 'bolsista' ? 'Bolsista' : 'Voluntário',
            horas: formatarMinutosHoras(min),
            minutos: min
        });
    });

    wsDetalhe.columns = [
        { header: 'Data', key: 'data', width: 14 },
        { header: 'Integrante', key: 'nome', width: 34 },
        { header: 'Entrada', key: 'entrada', width: 14 },
        { header: 'Saída', key: 'saida', width: 14 },
        { header: 'Duração', key: 'duracao', width: 14 }
    ];

    regs.forEach(r => {
        wsDetalhe.addRow({
            data: formatarDataBR(r.iso),
            nome: r.nome,
            entrada: r.entrada || '',
            saida: r.saida || 'Em aberto',
            duracao: r.saida ? formatarMinutosHoras(r.minutos) : '-'
        });
    });

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, `HOLOC-Ponto-${nomePeriodo.replace(/\s+/g, '_')}.xlsx`);
}

/* ==========================================
   CONFIGURAÇÕES DE SEGURANÇA E GPS
   ========================================== */
function atualizarCamposConfigAdmin() {
    const senhaEl = document.getElementById('novaSenhaPontoAdmin');
    const dicaEl = document.getElementById('novaDicaSenhaAdmin');
    const minEl = document.getElementById('selectMinutosEsquecimento');
    const raioEl = document.getElementById('inputRaioMetrosAdmin');
    const badgeRaio = document.getElementById('badgeRaioAdmin');
    const badgeTempo = document.getElementById('badgeTempoEsquecimentoAdmin');

    if (senhaEl) senhaEl.value = configuracoes.senhaPonto || '';
    if (dicaEl) dicaEl.value = configuracoes.dicaSenha || '';
    if (minEl) minEl.value = String(configuracoes.minutosEsquecimento || 30);
    if (raioEl) raioEl.value = String(configuracoes.raioMetros || 800);
    if (badgeRaio) badgeRaio.textContent = `Raio: ${configuracoes.raioMetros || 800}m`;
    if (badgeTempo) badgeTempo.textContent = `Esquecimento: ${configuracoes.minutosEsquecimento || 30} min`;
}

async function salvarNovasSenhas() {
    const senhaPonto = (document.getElementById('novaSenhaPontoAdmin')?.value || '').trim();
    const dicaSenha = (document.getElementById('novaDicaSenhaAdmin')?.value || '').trim();
    const minutosEsquecimento = Number(document.getElementById('selectMinutosEsquecimento')?.value) || 30;
    const raioMetros = Number(document.getElementById('inputRaioMetrosAdmin')?.value) || 800;

    if (!senhaPonto) {
        alert('A senha do ponto não pode ficar vazia.');
        return;
    }

    await dbConfig.update({
        senhaPonto,
        dicaSenha: dicaSenha || 'A MESMA SENHA DOS COMPUTADORES',
        minutosEsquecimento,
        raioMetros
    });

    alert('Configurações salvas com sucesso!');
}

async function testarLocalizacaoAdmin() {
    const resEl = document.getElementById('resultadoTesteGPS');
    if (!resEl) return;

    resEl.style.display = 'block';
    resEl.className = 'resultado-teste-gps';
    resEl.textContent = 'Obtendo coordenadas GPS...';

    try {
        const coords = await obterPosicaoGPS();
        const dist = calcularDistanciaMetros(
            coords.latitude,
            coords.longitude,
            configuracoes.latBase,
            configuracoes.lngBase
        );
        const dentro = dist <= configuracoes.raioMetros;
        resEl.classList.add(dentro ? 'dentro' : 'fora');
        resEl.textContent = `Distância até o HOLOC: ${Math.round(dist)}m (Limite: ${configuracoes.raioMetros}m) — ${dentro ? 'Dentro da área permitida' : 'Fora do raio permitido'}.`;
    } catch (e) {
        resEl.classList.add('fora');
        resEl.textContent = 'Não foi possível capturar o GPS neste dispositivo.';
    }
}

/* ==========================================
   INICIALIZAÇÃO
   ========================================== */
window.addEventListener('DOMContentLoaded', () => {
    iniciarListenersFirebase();

    auth.onAuthStateChanged(user => {
        if (user) {
            const emailEl = document.getElementById('emailAdminLogado');
            if (emailEl) emailEl.textContent = user.email || 'Administrador';
        }
    });
});
