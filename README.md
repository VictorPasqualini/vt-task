# vt/task

Plataforma gamificada para acompanhar sua evolução por áreas (academia, inglês, leitura…). Você cadastra atividades com data, conclui quando fizer e ganha XP. Cada área tem o próprio nível, as metas dão bônus, e um aviso chega no WhatsApp antes de cada atividade.

## Requisitos

- Node.js 22.13 ou mais novo (usa o `node:sqlite` embutido; não há banco externo para instalar).

## Rodando

```bash
npm install
npm run dev
```

Abra http://localhost:5173. O `dev` sobe a API (porta 3333, reinicia sozinha ao editar `server/`) e o Vite juntos; um Ctrl+C encerra os dois.

Para uso no dia a dia:

```bash
npm start
```

Compila a interface e serve tudo em http://localhost:3333.

> **Os alertas de WhatsApp saem do servidor.** Ele precisa estar rodando no horário do aviso. Se estava desligado, o aviso sai quando ele voltar, desde que a atividade não tenha começado há mais de 5 minutos; depois disso é descartado para não chegar fora de hora.

### Configuração (opcional)

Copie `.env.example` para `.env` se quiser mudar algo:

| Variável | Padrão | Para quê |
|---|---|---|
| `PORT` | `3333` | Porta da API e da interface compilada |
| `TZ` | `America/Sao_Paulo` | Fuso usado para datas, horários e disparo dos alertas |
| `DB_FILE` | `data/vt-task.db` | Onde fica o banco SQLite |
| `SECURE_COOKIE` | `0` | Use `1` quando servir por HTTPS |
| `SIGNUP` | `open` | `closed` impede novas contas |
| `TRUST_PROXY` | `0` | Use `1` atrás de um proxy reverso, para o limite de tentativas de login ver o IP real |

## Acessar de qualquer lugar

Para usar no celular fora de casa e ter os alertas mesmo com o computador desligado, suba numa VM na nuvem. O passo a passo para a Oracle Cloud (Always Free) está em [deploy/README.md](deploy/README.md): Docker Compose com HTTPS automático e migração dos seus dados.

## Alertas no WhatsApp (CallMeBot)

1. Siga as instruções da [página do CallMeBot para WhatsApp](https://www.callmebot.com/blog/free-api-whatsapp-messages/): salve o número do bot e mande `I allow callmebot to send me messages`.
2. Ele responde com sua `apikey`.
3. No app, informe número e chave no passo de boas-vindas ou em **Ajustes → Alertas no WhatsApp**, e clique em **Enviar teste**.

Em Ajustes você escolhe a antecedência (5, 10, 15, 30 min ou 1 h; padrão 15 min) e o horário do resumo diário das atividades sem horário (padrão 08:00; deixe vazio para não receber). Dá para pausar os alertas sem apagar a configuração.

A chave e o número ficam só no banco local, dentro de `data/`, que está no `.gitignore`. Nunca coloque a chave no código ou no `.env` versionado.

## Como usar

**Adicionar rápido.** O campo no topo entende o que você digita:

- `18/10/2026 - Inglês - Speed`
- `amanhã 7h Academia treino A`
- `sexta 19:30 #ingles conversação`

A data aceita `dd/mm`, `dd/mm/aaaa`, `hoje`, `amanhã`, `depois de amanhã` e dias da semana. A hora aceita `19:30`, `7h`, `às 19h30`. Escreva `sem data` (ex.: `sem data Inglês assistir aula`) para criar sem data: ela fica fora da Agenda, não gera alerta e aparece em **Hoje** (seção Sem data) e na página da área. A área é reconhecida pelo nome no começo do texto ou por `#nome`. Enter adiciona; Shift+Enter abre o formulário completo. Atalho para focar o campo: `N` ou `/`.

**XP.**

| Esforço | XP |
|---|---|
| Leve | 10 |
| Médio | 25 |
| Intenso | 50 |

- Concluída depois do dia marcado vale metade e aparece como **atrasada**.
- Não deu para fazer? Abra a atividade atrasada e clique em **Não fiz**. No computador, o botão também aparece ao passar o mouse sobre ela. A atividade sai das atrasadas, não vale XP, para de gerar alertas e continua na agenda como não feita. Para desfazer, use **Reabrir**.
- Ao bater uma meta, você ganha um bônus de 10 XP por atividade da meta, com mínimo de 50.
- Subir do nível _n_ para o _n+1_ custa 100 + 50·(_n_−1) XP.
- O nível geral e o de cada área sobem separadamente.

**Repetição.** Uma atividade pode repetir todo dia, em dias úteis ou em dias da semana escolhidos, até uma data final.

**Ordem das áreas.** Arraste as áreas em *Suas áreas*, no menu lateral, para mudar a ordem.

## Dados

Tudo fica em `data/vt-task.db`: contas, áreas, metas, atividades e configuração do WhatsApp. As senhas são guardadas com scrypt.

Para fazer backup, rode `npm run backup`; pode ser com o servidor ligado. A cópia vai para `data/backups/`. Para escolher o arquivo: `npm run backup -- caminho.db`.

## Estrutura

```
server/   API HTTP (node:http), banco, agendador dos alertas, cliente CallMeBot
shared/   regras de XP e nível, usadas pela API e pela interface
web/      interface React + Vite
scripts/  dev.js (API + Vite juntos), backup.js
deploy/   Caddyfile e guia de deploy; Dockerfile e compose.yaml ficam na raiz
```
