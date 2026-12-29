# SQ1 1.0.5 — Exportação em lote

Comando: `node --test Tests/*.test.cjs`.

Resultado: 75 testes aprovados, zero falhas. Seis novos testes cobrem:
- Seleção atual, todas as tabelas, prefixo literal insensível a maiúsculas/minúsculas, nenhuma correspondência e exclusão de views em lote.
- Sanitização de nomes, caracteres especiais, nomes reservados do Windows e colisões.
- ZIP offline com nomes UTF-8 e verificação independente dos registros e do CRC.
- SQLite real, todas as linhas, tabelas vazias e quatro formatos (Excel, CSV, TXT, JSON), sem alterar bytes do banco.
- Gravação em subpastas exclusivas, sem sobrescrever arquivos, usando handles simulados.
- Fluxo do modal simulado, prévia, confirmação de saída sem criptografia, cancelamento e escolha de pasta.

O navegador Chromium local não possui executável funcional. Para validar no Chrome/Windows:
1. Abra uma cópia de teste, crie três tabelas (duas com o mesmo prefixo).
2. Escolha Exportar dados, selecione todas / prefixo / atual e confira a prévia.
3. Escolha Excel, CSV, JSON ou TXT, faça download e verifique os arquivos (ZIP para múltiplas tabelas).
4. Se disponível, escolha uma pasta, confirme a permissão e verifique a subpasta criada. Repita para confirmar que os arquivos anteriores são preservados.
5. Abra um banco protegido de teste, confirme que a saída tabular é sinalizada como não criptografada.
6. Confira que a exportação não altera a tabela, nem incrementa pendências de gravação.
