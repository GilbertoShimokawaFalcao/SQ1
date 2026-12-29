-- Dados fictícios apenas para demonstrar o editor e a paginação.
CREATE TABLE Exemplo (
    Id INTEGER PRIMARY KEY,
    Nome TEXT NOT NULL,
    Descricao TEXT
);
INSERT INTO Exemplo (Nome, Descricao) VALUES
('Item 01','Primeiro registro de demonstração'),
('Item 02','Texto de exemplo'),
('Item 03','Dados fictícios'),
('Item 04','Pode editar este registro'),
('Item 05','Pode excluir este registro'),
('Item 06','Experimente adicionar uma coluna'),
('Item 07','Experimente exportar em CSV'),
('Item 08','Experimente exportar em Excel'),
('Item 09','Experimente exportar em JSON'),
('Item 10','Fim do primeiro lote'),
('Item 11','Início do segundo lote'),
('Item 12','Registro de demonstração'),
('Item 13','Registro de demonstração'),
('Item 14','Registro de demonstração'),
('Item 15','Último registro de demonstração');
