# Guia Rápido: Ativar Tempo Real Instantâneo (< 100ms) com Firebase

Tempo estimado: **3 minutos** · Custo: **Gratuito (Plano Spark)**

---

## Passo 1 — Criar o Projeto no Firebase
1. Aceda a [console.firebase.google.com](https://console.firebase.google.com/) e clique em **Adicionar projeto**.
2. Nome do projeto: `kriolthink-debate` (pode desativar o Google Analytics para ser mais rápido).
3. Clique em **Criar projeto**.

---

## Passo 2 — Ativar a Base de Dados em Tempo Real (Realtime Database)
1. No menu lateral esquerdo: **Criação (Build) → Realtime Database → Criar base de dados**.
2. Escolha a região mais próxima (ex: `europe-west1` — Bélgica).
3. Inicie em **Modo bloqueado** (*Locked mode*) e clique em **Ativar**.
4. Vá ao separador **Regras (Rules)** da Realtime Database, substitua todo o conteúdo pelo ficheiro `firebase/database.rules.json` deste repositório e clique em **Publicar**.

---

## Passo 3 — Criar o Utilizador Moderador (Authentication)
1. No menu lateral esquerdo: **Criação (Build) → Authentication → Começar**.
2. Em **Sign-in method**, clique em **Email/Palavra-passe**, ative o primeiro botão (*Email/Palavra-passe*) e clique em **Guardar**.
3. Vá ao separador **Utilizadores (Users)** → **Adicionar utilizador**:
   - **Email:** `moderador@kriolthink.app`
   - **Palavra-passe:** escolha a senha que pretende usar para moderar os debates (mínimo 6 caracteres).
   - Clique em **Adicionar utilizador**.

---

## Passo 4 — Ligar a App ao Firebase
1. Clique na engrenagem **Definições do projeto** (no topo do menu lateral) → secção **As suas apps** → clique no ícone Web **`</>`**.
2. Dê o nome `Kriol Think Web` e clique em **Registar app**.
3. Copie os campos de `firebaseConfig` (`apiKey`, `authDomain`, `databaseURL`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
4. Abra o ficheiro **`firebase-config.js`** neste repositório, cole os valores em `config` e altere `enabled: false` para **`enabled: true`**.
5. Faça `git commit` e `git push` — a partir desse momento todas as páginas (`index.html`, `moderador.html` e `projecao.html`) sincronizam por WebSockets em **< 100ms**!
