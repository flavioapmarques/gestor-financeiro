import { supabase } from './supabase'

export interface UsuarioAuthInfo {
  id: string
  email: string | null
  emailConfirmado: boolean
  novoEmailPendente: string | null
}

/** Retorna o ID do usuário autenticado ou lança erro. */
export async function requireUserId(): Promise<string> {
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!user) throw new Error('Não autenticado')
  return user.id
}

/** Retorna informações básicas e seguras da conta autenticada atual. */
export async function obterUsuarioAuthAtual(): Promise<UsuarioAuthInfo | null> {
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return null
  return {
    id: user.id,
    email: user.email ?? null,
    emailConfirmado: Boolean(user.email_confirmed_at),
    novoEmailPendente: user.new_email ?? null,
  }
}

export async function signOut(scope: 'local' | 'global' | 'others' = 'local'): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope })
  if (error) throw error
}
