/**
 * Configuração do Firebase para o Kriol Think Debate App.
 *
 * Siga o guia rápido em firebase/SETUP.md (3 minutos) e substitua os valores abaixo
 * pela configuração do seu projeto Firebase.
 *
 * Nota: A apiKey do Firebase Web é pública por design — a segurança real é garantida
 * pelo Firebase Auth (Conta Google) + Regras em firebase/database.rules.json.
 */

window.KRIOLTHINK_FIREBASE = {
  // Mude para true assim que colar a configuração abaixo
  enabled: true,

  // Lista de emails Google autorizados a entrar no Painel do Moderador
  // (Adicione o(s) mesmo(s) email(s) também em firebase/database.rules.json)
  authorizedEmails: [
    'edsonfcp@gmail.com',
    'kriolthink@gmail.com'
  ],

  // Cole aqui o objeto firebaseConfig gerado na Consola do Firebase
  config: {
    apiKey: "AIzaSyBFVP3BilpFsU_gYkCdN0i0f4_FAcDSly0",
    authDomain: "kriolthink-debate.firebaseapp.com",
    databaseURL: "https://kriolthink-debate-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "kriolthink-debate",
    storageBucket: "kriolthink-debate.firebasestorage.app",
    messagingSenderId: "258509807974",
    appId: "1:258509807974:web:2a1575324b05dc44fbe8a7"
  }
};
