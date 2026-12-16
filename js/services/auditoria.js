// ==========================================
// SERVIÇO DE AUDITORIA ADMINISTRATIVA - HOLOC UFMA
// ==========================================
import {
    db,
    ref,
    get,
    set,
    push,
    remove,
    DB_PATHS
} from "../config/firebase.js";

const LIMITE_HISTORICO_AUDITORIA = 150;

export async function registrarAuditoria({ acao, detalhes, autor = "Administrador" }) {
    try {
        const colecaoRef = ref(db, DB_PATHS.auditoria);
        const novoLogRef = push(colecaoRef);

        const registro = {
            acao: String(acao || "ACAO_SISTEMA").trim(),
            detalhes: String(detalhes || "").trim(),
            autor: String(autor || "Administrador").trim(),
            dataHora: new Date().toISOString(),
            timestamp: Date.now()
        };

        await set(novoLogRef, registro);
        await limparLogsExcedentes();
    } catch (erro) {
        console.warn("Falha silenciosa ao gravar trilha de auditoria:", erro);
    }
}

export async function carregarLogsAuditoria(limiteMaximo = 35) {
    try {
        const snap = await get(ref(db, DB_PATHS.auditoria));
        if (!snap.exists()) return [];

        const dados = snap.val() || {};
        const listaOrdenada = Object.entries(dados)
            .map(([id, item]) => ({
                id,
                ...item
            }))
            .sort((a, b) => {
                const tsA = Number(a.timestamp || Date.parse(a.dataHora || 0) || 0);
                const tsB = Number(b.timestamp || Date.parse(b.dataHora || 0) || 0);
                return tsB - tsA;
            });

        return listaOrdenada.slice(0, limiteMaximo);
    } catch (erro) {
        console.error("Erro ao consultar registros de auditoria:", erro);
        return [];
    }
}

async function limparLogsExcedentes() {
    try {
        const snap = await get(ref(db, DB_PATHS.auditoria));
        if (!snap.exists()) return;

        const entradas = Object.entries(snap.val() || {});
        if (entradas.length <= LIMITE_HISTORICO_AUDITORIA) return;

        entradas.sort((a, b) => {
            const tsA = Number(a[1]?.timestamp || Date.parse(a[1]?.dataHora || 0) || 0);
            const tsB = Number(b[1]?.timestamp || Date.parse(b[1]?.dataHora || 0) || 0);
            return tsB - tsA;
        });

        const paraRemover = entradas.slice(LIMITE_HISTORICO_AUDITORIA);
        for (const [chaveAntiga] of paraRemover) {
            await remove(ref(db, `${DB_PATHS.auditoria}/${chaveAntiga}`));
        }
    } catch {
        // Ignora falha na limpeza periódica para não interromper o fluxo principal
    }
}