# Canal de atualização SQ1

O atualizador consulta somente `GilbertoShimokawaFalcao/SQ1`, branch `main`.
Não é necessário GitHub Releases, token, servidor ou instalador. O canal usa
um manifesto versionado na raiz do repositório. A consulta inicial é silenciosa;
o usuário autoriza toda instalação. A branch develop não é consultada.

## Preparar a primeira publicação (1.0.1)

Na pasta do projeto que já contém o repositório Git, preserve sua pasta
`.git`, seu README personalizado e quaisquer configurações locais. Copie a
distribuição atualizada, ou aplique apenas os arquivos adicionados/modificados.
Antes de qualquer commit, confira `git status` e certifique-se de que não há
bancos pessoais ou segredos nos arquivos adicionados.

Se a develop não existe:

```bash
git switch -c develop
```

Se já existe: `git switch develop`.

Com Node.js instalado **para desenvolvimento apenas**:

```bash
node Tools/build-update.cjs 1.0.1 "Verificador de atualizações"
node --test Tests/*.test.cjs
git status
```

Faça commit das alterações, push para develop e merge via pull request na main.
A versão na main só muda quando o manifesto e o código correspondente chegam
juntos. Não use git push --force para realizar esse teste.

## Teste real 1.0.1 → 1.0.2

1. Após publicar 1.0.1 na main, extraia uma cópia *separada* do SQ1 1.0.1
   em uma pasta de teste fora do repositório. Abra seu index.html e clique em
   Atualizações: a mensagem deve indicar versão atual.
2. Na develop do repositório, gere uma versão superior:
   `node Tools/build-update.cjs 1.0.2 "Teste do atualizador"`.
3. Execute `node --test Tests/*.test.cjs`, faça commit, push e merge na main.
4. Na cópia separada 1.0.1, reabra o HTML ou clique em Atualizações.
   A oferta deve indicar instalada 1.0.1 e disponível 1.0.2. Se o cache de
   distribuição do GitHub ainda não propagou, tente novamente após alguns minutos.
5. Experimente Mais tarde e Baixar ZIP. Para instalar diretamente, salve e
   encerre a sessão, feche outras abas do SQ1, escolha a pasta de teste (não a
   pasta do repositório Git) e clique em Atualizar agora. O navegador pode não
   disponibilizar o seletor; nesse caso extraia o ZIP em uma nova pasta.
6. Confirme a versão 1.0.2 no rodapé e que arquivos de banco continuam intactos.

Não é necessário criar uma branch orphan. Reescrever histórico pode comprometer
clones e tags existentes; caso queira uma publicação limpa, faça isso apenas
antes de distribuir e com backup do repositório. Uma versão já distribuída não
deve ser substituída por outra com o mesmo número.

## O que o gerador faz

`Tools/build-update.cjs` atualiza Modules/Updater/Version.js, o texto de versão
no index.html e update-manifest.json. O manifesto contém versão estável x.y.z,
notas, paths e tamanho/SHA-256 de index.html e arquivos de runtime em Modules
e Shared. Sempre execute o gerador **depois** de alterar os arquivos runtime,
antes de testar e enviar à main. Não inclua bancos no manifesto. Preserve o arquivo .gitattributes: ele desativa a conversão automática de finais de linha para os arquivos de runtime e evita divergências de SHA-256 no Windows. O .gitignore exclui bancos de usuários, mas não remove arquivos já rastreados: confira o que foi preparado no Git.

O atualizador fixa o SHA do commit antes de baixar seus arquivos, valida o
manifesto e compara os arquivos locais contra o manifesto instalado. Só baixa
arquivos diferentes. Arquivos desconhecidos, modificados localmente, removidos
do novo manifesto ou inconsistentes bloqueiam a instalação direta. O ZIP é a
alternativa. Arquivos de usuário, docs, testes, ferramentas, .git e bancos de
exemplo não são sobrescritos pela instalação direta. O ZIP completo contém os
arquivos do commit; revise o repositório antes de publicar.

Se uma escrita falhar, o instalador tenta restaurar os arquivos anteriores em
memória, sem sobrescrever alterações inesperadas. Não é uma transação de
múltiplos arquivos contra crash, queda de energia ou escrita concorrente.
Faça backup da pasta antes de instalar. Não feche/recarregue durante o processo.
A consulta usa HTTPS e hashes, não assinatura de código; proteja a conta do
GitHub e a main. As permissões da pasta continuam sob controle do navegador.

## Testes

Tests/Updater.test.cjs usa respostas GitHub e handles simulados para validar
comparação de versão, ausência de atualização, offline, atualização disponível,
modal, hashes, paths, preservação de bancos, rollback e arquivos locais alterados.
Tests/Session.test.cjs valida a barreira de sessão vazia.
O teste de ponta a ponta na main real requer publicação do manifesto e validação
no navegador do usuário.
