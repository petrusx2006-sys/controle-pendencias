# Acesso do organizador
- [x] Trocar verificação da senha para SHA-256 com sal no padrão do projeto irmão e tela direta de login.
- [x] Gravar o hash da senha escolhida pelo organizador em organizer_access sem alterar pedidos ou clientes.
- [x] Proteger somente app_state com senha, sem e-mail, mantendo os links dos clientes públicos.
- [x] Testar criação da senha, entrada, saída e sincronização dos pedidos.
- [x] Marcar como corrigido somente o alerta lov_db_rls_tautology_permissive_v1_0181dcf795ff2e29.

# Nova compra China de Verdade
- [x] Importar clientes, telefones e pedidos do documento apenas na segunda compra China de Verdade.
- [x] Remover tabela herdada dessa compra e iniciar novas compras vazias, sem mix automático.
- [x] Conferir importação e preservação das demais compras.
- [ ] Cadastrar preços unitários quando o usuário enviar a tabela (não consta no documento).

# Identidade visual de marca no link do cliente
- [x] Extrair a logo da arte oficial e aplicar o tema vermelho, escuro e dourado na página individual.
- [x] Preservar o formulário, os pedidos, os extras e a cobrança pelo WhatsApp.
- [x] Conferir a página no celular e no computador.

# Visual do link por compra
- [x] Manter 1ª e 2ª Compra Coletiva no visual simples anterior.
- [x] Usar a identidade visual de marca somente nas compras seguintes, sem mudar o painel ou a cobrança.
- [x] Testar os dois visuais em links reais.

# API de sincronização
- [x] Compatibilizar o envio anterior com produtos, preços unitários e referências dos itens, preservando dados e reenvios.
- [ ] Publicar atualização após validação e conferir a rota publicada.
- [x] Criar GET/POST autenticados para rodadas, clientes e contatos, sem alterar outras compras.
- [x] Garantir gravação conjunta e validar autenticação, entradas e reenvios nos testes.
- [x] Solicitar publicação da rota e explicar a chave de integração compartilhada.
- [x] Configurar SYNC_SECRET neste aplicativo (falta salvar a mesma chave no aplicativo da Compra Coletiva).
- [ ] Verificar sincronização real autenticada após configurar a mesma chave na Compra Coletiva.

# Transportadoras na cobrança
- [x] Cadastrar transportadoras e valores por cliente, preservando o frete único existente.
- [x] Numerar as opções e calcular cada total com extras e PIX na mensagem de WhatsApp.
- [x] Remover imposto e indicações de Lote/Mix somente da mensagem de cobrança.
- [x] Validar cálculos, edição na ficha e funcionamento no painel.

# Cliente do PDF
- [x] Conferir nome completo, CPF, endereço e uma caneta Synedica Retatrutida 40mg; classificação Mix (M) confirmada pelo usuário.
- [x] Confirmar compra de destino: “3ª Compra China de Verdade”, preservando a ficha existente de Daniela Lobo.
- [x] Atualizar o nome da ficha para Daniela de Sousa Lobo Silva, preservando telefone, pedido Mix e link; conferir produto e todos os campos do PDF no navegador, inclusive após recarregar.