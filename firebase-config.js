/**
 * Configuração do Firebase para o Kriol Think Debate App.
 *
 * Siga o guia rápido em firebase/SETUP.md (3 minutos) e substitua os valores abaixo
 * pela configuração do seu projeto Firebase.
 *
 * Nota: A apiKey do Firebase Web é pública por design — a segurança real é garantida
 * pelo Firebase Auth + Regras em firebase/database.rules.json.
 */

window.KRIOLTHINK_FIREBASE = {
  // Mude para true assim que colar a configuração abaixo
  enabled: false,

  // Email fixo usado internamente para o login do moderador (1 único campo de senha no ecrã)
  moderatorEmail: 'moderador@kriolthink.app',

  // Cole aqui o objeto firebaseConfig gerado na Consola do Firebase
  config: {
    apiKey: 'COLAR_AQUI',
    authDomain: 'COLAR_AQUI',
    databaseURL: 'COLAR_AQUI',
    projectId: 'COLAR_AQUI',
    storageBucket: 'COLAR_AQUI',
    messagingSenderId: 'COLAR_AQUI',
    appId: 'COLAR_AQUI'
  }
};
