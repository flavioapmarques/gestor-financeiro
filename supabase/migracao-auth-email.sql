-- ============================================================
-- FMIT – GESTOR FINANCEIRO
-- Migração segura: E-mail obrigatório, unicidade e auditoria
-- Execute no Supabase → SQL Editor
-- ============================================================

-- ============================================================
-- PASSO 1 (SOMENTE LEITURA): Auditar contas existentes
-- Verifique qual e-mail está associado à sua conta atual e
-- confirme que seus dados financeiros estão vinculados ao UUID.
-- ============================================================
SELECT
  u.id AS user_id,
  u.email,
  u.email_confirmed_at,
  u.created_at,
  u.last_sign_in_at,
  (SELECT COUNT(*) FROM public.bancos b WHERE b.user_id = u.id) AS total_bancos,
  (SELECT COUNT(*) FROM public.cartoes c WHERE c.user_id = u.id) AS total_cartoes,
  (SELECT COUNT(*) FROM public.lancamentos l WHERE l.user_id = u.id) AS total_lancamentos
FROM auth.users u
ORDER BY u.created_at ASC;

-- ============================================================
-- PASSO 2 (SEGURO E IDEMPOTENTE): Estrutura de e-mail em perfis
-- Preserva integralmente todos os dados e perfis existentes.
-- ============================================================

-- 2.1 Adiciona coluna email em public.perfis (se ainda não existir)
ALTER TABLE public.perfis
  ADD COLUMN IF NOT EXISTS email TEXT;

-- 2.2 Garante perfil existente para todos os usuários já cadastrados
-- e sincroniza o e-mail normalizado a partir de auth.users
INSERT INTO public.perfis (user_id, nome, email)
SELECT
  u.id,
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''), SPLIT_PART(u.email, '@', 1), 'Usuário'),
  LOWER(TRIM(u.email))
FROM auth.users u
ON CONFLICT (user_id) DO UPDATE
SET
  email = LOWER(TRIM(EXCLUDED.email)),
  updated_at = NOW()
WHERE public.perfis.email IS DISTINCT FROM LOWER(TRIM(EXCLUDED.email));

-- 2.3 Índice único case-insensitive para garantir e-mail exclusivo também em public.perfis
-- (auth.users já impõe unicidade de e-mail nativamente no Supabase Auth)
CREATE UNIQUE INDEX IF NOT EXISTS perfis_email_unique_idx
  ON public.perfis (LOWER(email))
  WHERE email IS NOT NULL;

-- 2.4 Trigger para manter public.perfis.email sincronizado automaticamente
-- em novos cadastros e atualizações de e-mail no Supabase Auth
CREATE OR REPLACE FUNCTION public.sincronizar_perfil_email_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.perfis (user_id, nome, email)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), SPLIT_PART(NEW.email, '@', 1), 'Usuário'),
    LOWER(TRIM(NEW.email))
  )
  ON CONFLICT (user_id) DO UPDATE
  SET
    email = LOWER(TRIM(NEW.email)),
    updated_at = NOW();

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Nunca bloqueia cadastro ou login em caso de exceção inesperada
  RAISE WARNING 'sincronizar_perfil_email_auth: %', SQLERRM;
  RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION public.sincronizar_perfil_email_auth() TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.sincronizar_perfil_email_auth() TO service_role;

DROP TRIGGER IF EXISTS on_auth_user_email_sync ON auth.users;
CREATE TRIGGER on_auth_user_email_sync
  AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sincronizar_perfil_email_auth();

-- ============================================================
-- PASSO 3 (OPCIONAL — APENAS SE SUA CONTA ATUAL ESTIVER COM
-- OUTRO E-MAIL APÓS CONFERIR O PASSO 1):
--
-- IMPORTANTE:
-- 1. Se o Passo 1 mostrar que sua conta já utiliza
--    'flavioapmarques@gmail.com', NÃO execute nada abaixo.
-- 2. Se sua conta estiver com outro e-mail, você pode alterar
--    pelo próprio app em: Configurações → Conta e Segurança →
--    Alterar e-mail (recomendado, pois envia confirmação).
-- 3. Ou, se não tiver mais acesso ao e-mail antigo, substitua
--    <UUID_DA_SUA_CONTA_ATUAL> pelo user_id retornado no Passo 1
--    e descomente o bloco DO $$ abaixo. Ele preserva 100% dos
--    seus lançamentos, contas, cartões, metas e configurações,
--    pois mantém exatamente o mesmo user_id (UUID).
-- ============================================================

/*
DO $$
DECLARE
  v_user_id UUID := '<UUID_DA_SUA_CONTA_ATUAL>';
  v_novo_email TEXT := 'flavioapmarques@gmail.com';
  v_existe_outro BOOLEAN;
BEGIN
  -- Impede duplicidade caso já exista outra conta com o mesmo e-mail
  SELECT EXISTS (
    SELECT 1 FROM auth.users
    WHERE LOWER(email) = LOWER(v_novo_email)
      AND id <> v_user_id
  ) INTO v_existe_outro;

  IF v_existe_outro THEN
    RAISE EXCEPTION 'Já existe outra conta cadastrada com o e-mail %. Verifique antes de prosseguir.', v_novo_email;
  END IF;

  UPDATE auth.users
  SET
    email = LOWER(TRIM(v_novo_email)),
    email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
    updated_at = NOW()
  WHERE id = v_user_id;

  -- O trigger on_auth_user_email_sync sincroniza public.perfis.email automaticamente.
  RAISE NOTICE 'E-mail da conta % atualizado com sucesso para % preservando todos os dados.', v_user_id, v_novo_email;
END $$;
*/
