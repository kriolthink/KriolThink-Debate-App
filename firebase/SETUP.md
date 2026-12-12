# Guia Rápido: Ativar Tempo Real (< 100ms) com Firebase + Conta Google

Tempo estimado: **3 minutos** · Custo: **Gratuito (Plano Spark)**

---

## Passo 1 — Criar o Projeto no Firebase
1. Aceda a [console.firebase.google.com](https://console.firebase.google.com/) e clique em **Adicionar projeto**.
2. Nome do projeto: `kriolthink-debate` (pode desativar o Google Analytics).
3. Clique em **Criar projeto**.

---

## Passo 2 — Ativar a Base de Dados em Tempo Real (Realtime Database)
1. No menu lateral: **Criação (Build) → Realtime Database → Criar base de dados**.
2. Escolha a região mais próxima (ex: `europe-west1` — Bélgica).
3. Inicie em **Modo bloqueado** (*Locked mode*) e clique em **Ativar**.
4. Vá ao separador **Regras (Rules)** da Realtime Database, copie o conteúdo de `firebase/database.rules.json`, **substitua `'SEU_EMAIL@gmail.com'`** pelo seu email Google de moderador (pode adicionar mais moderadores com `|| auth.token.email === 'outro@gmail.com'`) e clique em **Publicar**.

---

## Passo 3 — Ativar Login com Conta Google (Authentication)
1. No menu lateral: **Criação (Build) → Authentication → Começar**.
2. Em **Sign-in method**, clique em **Google**, ative o botão **Ativar**, escolha o seu email de suporte do projeto e clique em **Guardar**.
3. Vá ao separador **Definições (Settings) → Domínios autorizados (Authorized domains)** → clique em **Adicionar domínio** e adicione:
   `kriolthink.github.io`

---

## Passo 4 — Ligar a App ao Firebase
1. Clique na engrenagem **Definições do projeto** → secção **As suas apps** → ícone Web **`</>`**.
2. Dê o nome `Kriol Think Web` e clique em **Registar app**.
3. Copie os campos de `firebaseConfig` (`apiKey`, `authDomain`, `databaseURL`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
4. Abra **`firebase-config.js`**, cole os valores em `config`, coloque o seu email Google em `authorizedEmails` e altere `enabled: false` para **`enabled: true`**.
5. Faça `git commit` e `git push` — a partir desse momento o painel do moderador mostra **Entrar com Google** e todas as páginas atualizam em **< 100ms**!
