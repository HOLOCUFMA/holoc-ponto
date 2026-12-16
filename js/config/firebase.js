// ==========================================
// CONFIGURAÇÃO CENTRAL DO FIREBASE - HOLOC UFMA
// ==========================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getDatabase,
    ref,
    get,
    set,
    push,
    update,
    remove,
    onValue,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import {
    getAuth,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyBVXgtWCflU3lcnOF0hPa_xVgzHxLRJq3I",
    authDomain: "holocponto.firebaseapp.com",
    databaseURL: "https://holocponto-default-rtdb.firebaseio.com",
    projectId: "holocponto",
    storageBucket: "holocponto.firebasestorage.app",
    messagingSenderId: "956673310647",
    appId: "1:956673310647:web:10153381174019f0a27232",
    measurementId: "G-CED10ERX1H"
};

// UID exclusivo do administrador autorizado a gerenciar o Sistema de Ponto
export const ADMIN_UID_AUTORIZADO = "HpXAqgOMXUeXoGl5005DO2Tmzbv2";

// Caminhos oficiais dos nós no Realtime Database
export const DB_PATHS = {
    funcionarios: "funcionarios",
    categorias: "categorias",
    periodos: "periodos",
    registros: "registros",
    configuracoes: "configuracoes",
    matriculas: "matriculas",
    terminaisAutorizados: "terminaisAutorizados",
    emissoesDeclaracoes: "emissoesDeclaracoes",
    auditoria: "auditoria",
    eventos: "eventos",
    iaHoloc: "ia_holoc"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

export {
    app,
    db,
    auth,
    ref,
    get,
    set,
    push,
    update,
    remove,
    onValue,
    serverTimestamp,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
};