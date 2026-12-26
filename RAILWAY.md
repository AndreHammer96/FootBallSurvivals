# Publicar Football Survivors no Railway

## Configuração do serviço

- **Root Directory:** `/` (raiz do repositório)
- **Build Command:** `npm run railway:check`
- **Start Command:** `npm start`
- **Networking:** gerar um domínio público em Settings/Networking.

O servidor escuta em `0.0.0.0` e utiliza automaticamente a variável `PORT` fornecida pelo Railway. A rota `/health` responde `ok` e pode ser usada como verificação de saúde.

## Publicação pelo GitHub

1. Extraia este ZIP.
2. Crie um repositório no GitHub, por exemplo `football-survivors`.
3. Envie todos os arquivos e pastas desta pasta para a raiz do repositório. Não envie a pasta externa que contém o ZIP; envie o conteúdo dela.
4. No Railway, crie um projeto e escolha **Deploy from GitHub Repo**.
5. Selecione o repositório.
6. Confirme os comandos de build e start acima (o Railway normalmente detecta o Node.js).
7. Em **Settings → Networking**, gere um domínio público.
8. Abra o domínio no celular, preferencialmente pelo Chrome.

## Observações

- O Railway publica o código-fonte e os assets estáticos do jogo; não é necessário usar a pasta `dist` como raiz.
- `npm run railway:check` executa os testes automatizados e gera os artefatos de build antes da inicialização.
- O jogo usa `localStorage` do navegador para persistência local. O progresso fica associado ao navegador/dispositivo e não é sincronizado automaticamente entre aparelhos.
