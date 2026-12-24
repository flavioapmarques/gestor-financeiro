# Configuração de Autenticação e Envio de E-mails (SMTP) — FMIT Gestor Financeiro

O FMIT utiliza **Supabase Auth** para armazenar usuários (`auth.users`), senhas criptografadas (hash seguro, nunca em texto puro), tokens únicos e temporários de recuperação e sessões com isolamento por `user_id` (RLS).

> **Segurança:** Nenhuma credencial SMTP deve ser colocada no código-fonte ou em variáveis `VITE_*` do navegador. Toda a configuração de envio de e-mail fica protegida no servidor do **Supabase Authentication**.

---

## 1. Configurar URLs de Redirecionamento no Supabase

Acesse: **Supabase Dashboard → Authentication → URL Configuration**

- **Site URL:**
  ```
  https://gestor.fmit.com.br
  ```
- **Redirect URLs** (adicione todas abaixo):
  ```
  https://gestor.fmit.com.br/auth
  https://gestor.fmit.com.br/auth/redefinir-senha
  https://gestor.fmit.com.br/configuracoes
  http://localhost:5173/auth
  http://localhost:5173/auth/redefinir-senha
  http://localhost:5173/configuracoes
  ```

---

## 2. Configurar SMTP Personalizado (Envio Confiável em Produção)

O SMTP padrão gratuito do Supabase possui limite muito restrito (poucos e-mails por hora). Para produção com múltiplos usuários, configure um servidor SMTP próprio (ex.: **Resend**, **Brevo**, **Amazon SES**, **Zoho Mail** ou **Gmail com Senha de App**).

Acesse: **Supabase Dashboard → Project Settings → Authentication → SMTP Settings** e ative **Enable Custom SMTP**:

| Campo | Descrição / Exemplo |
|---|---|
| **Sender email (Remetente)** | `no-reply@fmit.com.br` (ou o e-mail verificado no seu provedor SMTP) |
| **Sender name (Nome do remetente)** | `FMIT – Gestor Financeiro` |
| **Host (Servidor SMTP)** | Ex.: `smtp.resend.com` / `smtp-relay.brevo.com` / `smtp.gmail.com` |
| **Port number (Porta)** | `465` (SSL/TLS) ou `587` (STARTTLS) |
| **Username (Usuário)** | Ex.: `resend` (Resend) ou seu e-mail SMTP |
| **Password (Senha / API Key)** | Chave secreta / Senha de Aplicativo (armazenada criptografada no Supabase) |
| **Minimum interval per user** | `60` segundos (proteção contra abuso de solicitações) |

---

## 3. Aplicar os Modelos de E-mail Profissionais do FMIT

Acesse: **Supabase Dashboard → Authentication → Email Templates**

1. **Reset Password (Recuperação de senha)**
   - **Subject:** `Recuperação de senha – FMIT Gestor Financeiro`
   - **Body:** copie o conteúdo de `supabase/email-templates/recuperacao-senha.html`
2. **Confirm signup (Confirmação de cadastro)**
   - **Subject:** `Confirme seu e-mail – FMIT Gestor Financeiro`
   - **Body:** copie o conteúdo de `supabase/email-templates/confirmacao-cadastro.html`
3. **Change Email Address (Alteração segura de e-mail)**
   - **Subject:** `Confirme a alteração de e-mail – FMIT Gestor Financeiro`
   - **Body:** copie o conteúdo de `supabase/email-templates/alteracao-email.html`

---

## 4. Configurações Recomendadas de Segurança (Authentication → Providers → Email)

- **Enable Email provider:** Ativado
- **Confirm email:** Ativado (exige confirmação de e-mail em novos cadastros)
- **Secure email change:** Ativado (exige confirmação ao trocar o e-mail de uma conta)
- **Email OTP Expiration:** `3600` segundos (1 hora) — garante prazo de validade curto e uso único do token de recuperação

---

## 5. Verificar e Ajustar sua Conta Atual (`flavioapmarques@gmail.com`)

1. Execute o **Passo 1** e o **Passo 2** de `supabase/migracao-auth-email.sql` no **Supabase → SQL Editor**.
2. O **Passo 1** apenas consulta `auth.users` e mostra qual e-mail está vinculado à sua conta e quantos bancos, cartões e lançamentos ela possui.
3. Se já estiver em `flavioapmarques@gmail.com`, sua conta já está pronta!
4. Se estiver em outro e-mail:
   - **Opção recomendada (pelo próprio site):** entre no FMIT, vá em **Configurações → Conta e Segurança → E-mail de acesso → Alterar** e informe `flavioapmarques@gmail.com`.
   - **Opção alternativa (se não tiver acesso ao e-mail antigo):** use o **Passo 3** comentado em `supabase/migracao-auth-email.sql`, mantendo o mesmo `user_id` (UUID) e preservando 100% dos seus dados financeiros.
