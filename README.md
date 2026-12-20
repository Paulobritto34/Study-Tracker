# Study Tracker

Aplicativo pessoal de rastreamento de estudos. SPA contida em um único arquivo `index.html` — sem build, sem dependências locais, basta abrir no navegador.

---

## Funcionalidades

### Dashboard
- Horas estudadas na semana atual com barra de progresso da meta semanal (padrão 10h, ajustável em Plano → ⚙ configurar)
- Dias estudados e sequência (streak) de dias consecutivos
- Mapa da semana com indicadores visuais por dia
- Gráfico de barras dos últimos 7 dias
- Horas distribuídas por trilha

### Pomodoro
- Timer com modos Foco, Pausa e Pausa Longa
- Tempos totalmente configuráveis
- Indicador de ciclos e rounds por sessão
- Auto-save: ao concluir cada ciclo de foco, as horas são salvas automaticamente
- Pular (⏭) não conta como ciclo concluído: no foco, grava só os minutos realmente estudados
- Datas sempre no horário de Brasília (`America/Sao_Paulo`), mesmo estudando à noite ou com o aparelho em outro fuso
- **Nota rápida pós-ciclo:** modal que abre ao concluir uma sessão para registrar aprendizados, dificuldades e próximos passos
- **Meta da sessão:** escolha quantos ciclos a sessão terá (ou sem limite). Ao cumprir, o timer para no foco, mostra o resumo da sessão e não emenda outra pausa
- **Som e aviso ao terminar cada fase** (foco e pausa): som curto gerado no navegador e notificação quando a aba está em segundo plano. Dá para desligar
- **Modo foco:** tela cheia só com o tempo, o tema e a meta da sessão (botão ⛶ ou tecla F)
- **Timer flutuante (picture-in-picture):** janelinha com o tempo, o tema e os botões de iniciar, pausar e pular, que fica por cima das outras janelas (botão ⧉ ou tecla P). Funciona no Chrome e no Edge do computador; nos outros navegadores o botão não aparece
- **Atalhos:** Espaço inicia ou pausa, F abre o modo foco, P abre o timer flutuante, Esc sai
- Tempos, trilha, tema, meta da sessão e som ficam guardados neste aparelho (localStorage)
- "Foco hoje" e "Semana" vêm dos registros salvos, então não zeram ao recarregar a página
- Aviso antes de fechar a aba no meio de um ciclo de foco
- Tempo restante exibido no título da aba do navegador

### Player Lo-fi
- 5 estações de rádio online integradas (Chillhop, Rain + Lofi, Jazz Café, Chill Beats, Lo-fi Hip Hop)
- Upload de MP3 local armazenado no IndexedDB (sem limite fixo de tamanho)
- Controle de volume
- Indicador animado de reprodução em andamento

### Registrar
- Formulário de registro manual de sessões de estudo
- Campos: data, horas, trilha, tema e anotações

### Histórico
- Lista completa de todos os registros
- Indicador visual de sessões Pomodoro
- Exclusão individual de registros

### Plano de Estudos
- Roadmap de fases totalmente editável via modal
- Barra de progresso por fase baseada em tópicos concluídos
- Progresso geral, fase atual e situação de cada fase
- Adição rápida de tópicos e reordenação das fases
- Rotina semanal configurável por dia
- Marcos de tempo personalizáveis
- Seção de estudos livres fora da trilha principal

### Sincronização com Firebase
- Login/cadastro via e-mail e senha (Firebase Auth)
- Sincronização em tempo real entre dispositivos via Firestore
- Indicador de status de sync no nav (cinza / amarelo piscando / verde)
- Funciona 100% offline sem conta — dados ficam no Firestore quando logado

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Interface | HTML5 + CSS3 + Vanilla JavaScript |
| Armazenamento local | Firestore (logs e plano) + IndexedDB (MP3s) |
| Autenticação | Firebase Auth (Email/Password) |
| Sync em tempo real | Firebase Firestore `onSnapshot` |
| Fontes | Google Fonts — Syne + DM Mono |

Não há framework, bundler, transpiler nem dependências `npm`. O arquivo `index.html` é autocontido e funciona diretamente no navegador.

---

## Como usar

### Sem conta (offline)
Abra `index.html` no navegador. O Pomodoro e o player lo-fi funcionam normalmente. Os dados **não são salvos** sem login.

### Com conta (sync entre dispositivos)
1. Clique em **Entrar** no canto superior direito
2. Crie uma conta com e-mail e senha
3. Todos os registros passam a ser salvos e sincronizados via Firestore em tempo real

---

## Configurar Firebase (instância própria)

Se quiser rodar com seu próprio banco de dados:

**1. Criar projeto**
- Acesse [console.firebase.google.com](https://console.firebase.google.com) e crie um projeto

**2. Ativar Authentication**
- Build → Authentication → Get started → habilite **Email/Password**

**3. Ativar Firestore**
- Build → Firestore Database → Create database → escolha uma região

**4. Configurar regras do Firestore**
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/logs/{logId} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    match /users/{uid}/meta/{docId} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

**5. Colar a config no index.html**

Localize o objeto `FIREBASE_CONFIG` no final do `index.html` e substitua pelos valores do seu projeto:

```javascript
const FIREBASE_CONFIG = {
  apiKey: "sua-api-key",
  authDomain: "seu-projeto.firebaseapp.com",
  projectId: "seu-projeto",
  storageBucket: "seu-projeto.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxx"
};
```

---

## Testes

Ficam na pasta `testes/` e usam só dados de teste: o Firebase de verdade nunca é carregado.

```bash
cd testes
npm install
npm test              # gravação, plano, Pomodoro, datas e foco (Firebase falso em memória)
npm run test:regras   # regra do Firestore deste README no emulador local (precisa de Java)
```

---

## Modelo de dados

```json
{
  "id": 1712345678901,
  "date": "2024-04-05",
  "hours": 1.5,
  "trilha": "Full Stack",
  "tema": "JavaScript — Arrays e objetos",
  "notes": "Dificuldade com closures, rever amanhã",
  "pomo": false
}
```

**Trilhas:** `Full Stack` · `Power Platform` · `Projeto Prático` · `Revisão` · `Outros`

---

## Estrutura do projeto

```
study-tracker-pessoal/
├── index.html      — app completo (HTML + CSS + JS em arquivo único)
└── icon/
    └── acompanhar.png
```

---

## Adicionar estações lo-fi

**Upload de MP3:** na aba Pomodoro → *+ Adicionar estação MP3* → selecione o arquivo → salve. O arquivo é armazenado no IndexedDB do navegador e não é sincronizado via Firebase.

**Rádio online:** edite o array `PRESETS` no `index.html`:
```javascript
const PRESETS = [
  { n: '☁ Chillhop', u: 'https://streams.ilovemusic.de/iloveradio17.mp3' },
  { n: '🔥 Minha Rádio', u: 'https://url-do-stream.mp3' }, // adicione aqui
];
```

---

## Licença

Projeto pessoal — uso livre.
