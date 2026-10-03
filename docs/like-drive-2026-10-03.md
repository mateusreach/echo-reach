# Like com mídias no Google Drive

O envio do Like vincula arquivos existentes no Drive, sem upload para o armazenamento do Echo. O campo de pasta fica nas configurações do Like de cada marca. A pasta é o ponto inicial do seletor, não uma fronteira de autorização do Google: a equipe deve conferir o cliente ao escolher os arquivos.

## Operação

1. Subir imagens, vídeos ou PDFs na pasta do cliente no Drive da equipe.
2. Compartilhar os arquivos com os e-mails dos avaliadores. O Echo não muda permissões do Google. Acesso por link continua sendo uma escolha explícita feita pela equipe no Drive.
3. No Like, vincular o link do arquivo ou usar o seletor Google quando configurado. Ordenar as mídias para carrossel e preencher legenda e prazo.
4. Confirmar a conferência de compartilhamento e enviar para aprovação. Esta confirmação é uma declaração da equipe, não uma verificação automática da sessão Google do cliente.
5. Para revisões, usar novos arquivos e preservar os anteriores. O banco impede reutilizar o mesmo ID canônico de Drive já enviado em outra versão do material.

O visualizador é do Google. Se o navegador não conseguir mostrá-lo, o cliente pode abrir o arquivo no Drive e entrar na conta autorizada. Downloads seguem as permissões do Drive. Vídeos recém-enviados podem aguardar processamento. Comentários gerais, decisões e comparação lado a lado continuam no Like; marcação em pontos da imagem e captura do tempo do vídeo não estão disponíveis dentro do iframe do Google.

O histórico guarda referências e decisões, não cópias imutáveis dos bytes. Editar, remover ou revogar acesso a um arquivo no Drive afeta sua exibição no histórico. Não sobrescrever arquivos que já foram enviados.

## Configuração do seletor Google

O vínculo por link funciona sem credenciais Google no Echo. Para habilitar o botão de seleção:

- Habilitar Google Drive API e Google Picker API no projeto Google Cloud da equipe.
- Configurar o consentimento OAuth (preferencialmente interno ao Workspace) e um cliente Web com as origens HTTPS exatas da produção e prévia autorizadas.
- Criar chave de navegador restrita às origens do Echo e às APIs necessárias. Não usar chave administrativa nem client secret no frontend.
- Definir no ambiente de build: `VITE_GOOGLE_CLIENT_ID` (cliente OAuth), `VITE_GOOGLE_API_KEY` (chave de navegador) e `VITE_GOOGLE_APP_ID` (número do mesmo projeto Cloud).
- Recompilar/publicar. A equipe autoriza o escopo `drive.file`, limitado aos arquivos escolhidos. Tokens ficam apenas na memória durante a seleção; não são gravados no banco, localStorage ou URLs.

O seletor inclui drives compartilhados. Após a escolha, os metadados são consultados com `supportsAllDrives=true`; arquivos removidos ou tipos não suportados são rejeitados. Não há proxy de vídeo nem transferência do binário pelo servidor Echo.

## Banco e publicação

Na conferência de 03/10, `platform_modules` não existia no Cloud. A migração anterior `20261001090000_echo_like_suspenso.sql` e a nova `20261003090000_echo_like_drive.sql` foram aplicadas pelo editor SQL do projeto `1b63dcb9-2cb9-4b77-aefd-f8f3bb2e8027`, banco `ijinxyufumsykqeegnal`, e registradas em `supabase_migrations.schema_migrations`. Resultado verificado: `drive_column=1`, `module=like`, `status=suspended`.

Ativar apenas depois de publicar o frontend atualizado:

```sql
UPDATE public.platform_modules SET status='active',reason=NULL,updated_at=now() WHERE module='like';
SELECT module,status FROM public.platform_modules WHERE module='like';
```

As regras de acesso existentes e a capacidade de suspender novamente permanecem. Ativar o módulo não configura SMTP/Resend nem o agendador de lembretes; não anunciar esses canais sem verificar sua configuração separadamente.

## Verificação

- `npm run check` e `npm run build`.
- `node tests/unit/drive-media.test.mjs`: normalização de links, resource keys, pastas, hosts maliciosos e reutilização de IDs.
- `supabase/tests/like_drive.test.sql`: executado no Cloud com tabela temporária e rollback; resultado `Drive reference and sharing acknowledgement checks passed`.
- Navegador em modo demonstração: link inválido rejeitado; envio bloqueado até confirmação de compartilhamento; prévia com iframe e resource key preservada; material enviado com sucesso. O arquivo usado era uma referência sintética: a reprodução de mídia real e o login Google do cliente ainda precisam de arquivo e contas autorizadas.
