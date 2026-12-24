# vt/task

Plataforma gamificada pessoal: atividades por área (academia, inglês…), XP, níveis, metas e alertas de WhatsApp (CallMeBot). Interface e textos em pt-BR.

## Stack

- Node >= 22.13 (usa `node:sqlite`; sem banco externo). Servidor HTTP puro (`node:http`), **sem dependências npm no runtime**.
- Front: React 19 + Vite + TypeScript em `web/`. Só `web/` e `shared/` são tipados (`npm run typecheck`).
- Banco: SQLite em `data/vt-task.db` (WAL). `data/` está no `.gitignore`.

## Estrutura

- `server/index.js` rotas + HTTP + estáticos de `web/dist`. `model.js` regras/consultas. `db.js` schema e `tx()`. `auth.js` sessões por cookie `sid` (scrypt). `scheduler.js` alertas (tick de 30 s). `whatsapp.js` CallMeBot.
- `shared/xp.js` regras de XP/nível usadas pelo servidor e pela UI.
- `web/src/store.tsx` estado global; toda mudança chama `mutate()`, que troca o estado inteiro pela resposta do servidor (toda rota de escrita devolve `state(user)`). `web/src/api.ts` cliente fetch.
- `scripts/dev.js` (API + Vite), `backup.js`, `install-startup.ps1` (inicialização no Windows).
- `deploy/`, `Dockerfile`, `compose.yaml`: VM na nuvem com Caddy (HTTPS). Ver `deploy/README.md`.

## Comandos

- `npm run dev` API :3333 (reinicia ao editar `server/` e `shared/`) + Vite :5173. Só para desenvolver.
- `npm start` build + servidor em :3333 (uso diário).
- `npm run typecheck`, `npm run backup`.
- Mudou `web/`? Rode `npm run build` para o servidor de produção refletir.

## Execução automática (Windows)

Tarefa agendada `vt-task`, criada por `scripts/install-startup.ps1` (`-Remove` desfaz). Roda no logon, oculta, reinicia sozinha em falha, serve `web/dist` em :3333 e grava log em `data/server.log`. Depois de editar `server/` ou `web/`, rode `npm run build` e `Restart-ScheduledTask`-equivalente: `Stop-ScheduledTask vt-task; Start-ScheduledTask vt-task`. Não rode `npm run dev` ao mesmo tempo (mesma porta 3333).

## Convenções

- Datas são strings `YYYY-MM-DD`/`HH:MM` no fuso `TZ` (America/Sao_Paulo); use `server/time.js`, nunca `toISOString()` para dia local.
- Erros de domínio: `throw new HttpError(status, 'mensagem em pt-BR')`.
- Escritas multi-linha dentro de `tx()`.
- Mantenha o servidor sem dependências npm.
- A UI faz atualização otimista (`patchTask`) e ressincroniza com `/api/state` se a chamada falhar.

- `tasks.due_date` pode ser NULL (atividade "sem data"): fora da Agenda, nunca atrasa, sem alerta nem repetição. Sempre trate `due_date` nulo (server e web).
- Áreas têm `position` (ordem do menu lateral); `POST /api/areas/order` recebe `{ids}`.
- Listas longas usam `.list-scroll` (rolagem própria, desligada no celular).
- Nunca rode o servidor com cópia do banco real: o agendador envia WhatsApp de verdade.

## Armadilhas conhecidas

- Node fecha conexões keep-alive ociosas após 5 s por padrão; proxies (Vite/Caddy) reaproveitam o socket e a próxima requisição falhava. `server.keepAliveTimeout` está em 65 s em `server/index.js`; não reduza.
- `node --watch` (dev) reinicia a API a cada mudança em `server/`/`shared/`; durante o reinício, ações na UI falham (ECONNREFUSED/502). Para uso diário, use o modo produção.
- Escritas não são repetidas automaticamente no cliente (duplicariam atividades); só GET tem retry.
- Alertas de WhatsApp só saem com o servidor ligado; atrasados >5 min são descartados.
