# Testes de persistência — v1.0

Execução: `node --test Tests/*.test.cjs`

Resultado: 48 testes aprovados, 0 falhas (Node.js, SQL.js real, Web Crypto, DOM e handles simulados).
As regressões anteriores de SQL, catálogo, importação, paginação, criptografia, exclusão,
e sessão foram mantidas.

Novos cenários:
- Dez operações sucessivas no mesmo banco acumulam dez pendências; SELECT e lote inválido não incrementam.
- Sobrescrita do arquivo escolhido, seguida de leitura e comparação, zera contador e remove aviso.
- Falhas sucessivas acumulam alterações, sem incrementar o contador nos retries.
- Recuperação do disco permite salvar o snapshot atualizado sem interação e reabrir os registros.
- Permissão negada mantém a pendência; a tentativa automática não abre diálogos nem pede autorização.
- Download sem gravação direta mantém a pendência até confirmação do backup.
- A recuperação automática de um arquivo protegido continua criptografando o snapshot.
- Mudanças externas no arquivo impedem sobrescrita e preservam a pendência.

Limitação de validação: os testes de sessões exercitam os eventos e o estado do DOM por
simulação. O teste opcional `Tests/BrowserPersistence.check.cjs` foi incluído, mas não
pôde ser executado neste ambiente porque o executável Chromium disponível não estava
instalado corretamente. O seletor nativo, permissões e fechamento no Brave/Windows
precisam de validação final no computador do usuário.


- Validação de abertura e gravação de arquivos protegidos `.sq1`.
