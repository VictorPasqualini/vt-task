# Deploy na Oracle Cloud (OCI)

Depois disso o vt/task fica em `https://<seu-endereço>`. Funciona em qualquer navegador (celular, notebook, trabalho) e os alertas de WhatsApp saem 24 h, com seu computador ligado ou não.

O que sobe: a aplicação e o [Caddy](https://caddyserver.com), que gera e renova o certificado HTTPS sozinho. O banco fica num volume Docker na própria VM.

## 1. Criar a VM

No console da OCI: **Compute → Instances → Create instance**.

- **Image:** Ubuntu 24.04.
- **Shape:** `VM.Standard.A1.Flex` (Ampere, ARM) com 1 OCPU e 6 GB. Está no Always Free. Se não houver capacidade na sua região, `VM.Standard.E2.1.Micro` também serve; nesse caso faça o passo de swap abaixo.
- **SSH keys:** envie sua chave pública ou baixe a que a OCI gerar.
- Anote o **IP público** depois que ela subir.

**Atenção:** a Oracle pode recuperar instâncias Always Free que ficam ociosas por 7 dias, e esta aplicação consome pouquíssimo. Para não perder a VM, converta a conta para **Pay As You Go** (Billing → Upgrade). Os recursos Always Free continuam sem custo, e contas pagas não sofrem essa recuperação.

## 2. Liberar as portas 80 e 443

São dois lugares, e os dois são necessários.

**Na OCI:** Networking → Virtual Cloud Networks → sua VCN → Subnet → Security List → **Add Ingress Rules**. Adicione duas regras com Source CIDR `0.0.0.0/0`, protocolo TCP, portas de destino `80` e `443`.

**Na VM** (as imagens Ubuntu da OCI vêm com iptables bloqueando tudo além do SSH):

```bash
ssh ubuntu@<IP>
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

## 3. Instalar o Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
exit   # saia e entre de novo no SSH para o grupo valer
```

Só na `E2.1.Micro` (1 GB de RAM), crie swap para o build não faltar memória:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 4. Enviar o código

Pelo GitHub (facilita as atualizações). Se o repositório for privado, o `git clone` vai pedir um token de acesso pessoal.

```bash
git clone https://github.com/VictorPasqualini/vt-task.git
cd vt-task
```

Sem GitHub: no seu computador, na pasta do projeto,

```powershell
tar --exclude=node_modules --exclude=data --exclude=web/dist --exclude=.git -czf vt-task.tgz .
scp vt-task.tgz ubuntu@<IP>:~
```

e na VM: `mkdir vt-task && tar -xzf vt-task.tgz -C vt-task && cd vt-task`.

## 5. Configurar o endereço

Sem domínio próprio, use o [sslip.io](https://sslip.io): ele transforma o IP num nome válido para HTTPS. Para o IP `152.67.10.20`, o endereço é `152-67-10-20.sslip.io`.

```bash
cat > .env <<'EOF'
DOMAIN=152-67-10-20.sslip.io
EOF
```

Com domínio próprio, aponte um registro `A` para o IP da VM e use esse nome em `DOMAIN`.

O cadastro de novas contas fica **fechado** por padrão, para ninguém criar conta no seu servidor. Se você não for trazer o banco do computador (passo 6), adicione `SIGNUP=open` ao `.env`, crie sua conta e depois remova a linha e rode `docker compose up -d` de novo.

## 6. Trazer seus dados do computador (opcional)

No seu computador, na pasta do projeto (pode ser com o servidor rodando):

```powershell
npm run backup -- migrar.db
scp migrar.db ubuntu@<IP>:~/vt-task/
```

Na VM, **antes de subir a aplicação pela primeira vez**:

```bash
docker compose build
docker compose run --rm -T app sh -c 'cat > data/vt-task.db' < migrar.db
rm migrar.db
```

Sua conta, áreas, metas, atividades e configuração do WhatsApp vêm juntas.

## 7. Subir

```bash
docker compose up -d --build
docker compose logs -f
```

Espere o Caddy registrar o certificado (alguns segundos) e abra `https://<DOMAIN>`. Saia dos logs com Ctrl+C; os containers continuam rodando e voltam sozinhos se a VM reiniciar.

Abra em **Ajustes → Alertas no WhatsApp** e clique em **Enviar teste** para confirmar que a VM consegue falar com o CallMeBot.

## Dia a dia

| Para | Comando (na pasta `vt-task` da VM) |
|---|---|
| Atualizar depois de mudar o código | `git pull && docker compose up -d --build` |
| Ver logs | `docker compose logs -f app` |
| Reiniciar | `docker compose restart` |
| Fazer backup | `docker compose exec app node scripts/backup.js` |
| Baixar os backups para a VM | `docker compose cp app:/app/data/backups ./backups` |

Backup automático todo dia às 03:00 (cada arquivo tem poucas centenas de KB):

```bash
(crontab -l 2>/dev/null; echo "0 3 * * * cd $HOME/vt-task && docker compose exec -T app node scripts/backup.js") | crontab -
```

Os backups ficam dentro da VM. Para ter uma cópia fora dela, baixe de vez em quando com `scp`.

## Segurança

- A chave do CallMeBot e o número ficam só no banco, dentro do volume `data`. Não vão para o Git nem para a imagem Docker.
- O login bloqueia um endereço por 15 minutos depois de 10 senhas erradas.
- Não exponha a porta 3333; só o Caddy (80/443) recebe conexões de fora.
