import { supabase } from './supabase'

const CATEGORIAS_PADRAO = [
  { nome: 'Salário', tipo: 'receita' as const, cor: '#22d4a0', icone: 'briefcase' },
  { nome: 'Freelance', tipo: 'receita' as const, cor: '#6C8EF5', icone: 'code' },
  { nome: 'Investimentos', tipo: 'receita' as const, cor: '#f5c842', icone: 'trending-up' },
  { nome: 'Outros (receita)', tipo: 'receita' as const, cor: '#b06ef5', icone: 'plus-circle' },
  { nome: 'Moradia', tipo: 'despesa' as const, cor: '#6C8EF5', icone: 'home' },
  { nome: 'Alimentação', tipo: 'despesa' as const, cor: '#22d4a0', icone: 'shopping-cart' },
  { nome: 'Transporte', tipo: 'despesa' as const, cor: '#f5c842', icone: 'car' },
  { nome: 'Saúde', tipo: 'despesa' as const, cor: '#ff6b7a', icone: 'heart' },
  { nome: 'Educação', tipo: 'despesa' as const, cor: '#b06ef5', icone: 'book' },
  { nome: 'Lazer', tipo: 'despesa' as const, cor: '#ff6b7a', icone: 'device-tv' },
  { nome: 'Vestuário', tipo: 'despesa' as const, cor: '#f5c842', icone: 'shirt' },
  { nome: 'Assinaturas', tipo: 'despesa' as const, cor: '#b06ef5', icone: 'refresh' },
  { nome: 'Outros (despesa)', tipo: 'despesa' as const, cor: '#5c6278', icone: 'dots-circle' },
]

/** Cria categorias padrão se o usuário ainda não tiver nenhuma (fallback ao trigger do banco). */
export async function ensureCategoriasPadrao(userId: string): Promise<void> {
  const { count, error: countError } = await supabase
    .from('categorias')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)

  if (countError) {
    console.warn('Não foi possível verificar categorias:', countError.message)
    return
  }

  if (count && count > 0) return

  const rows = CATEGORIAS_PADRAO.map(c => ({ ...c, user_id: userId }))
  const { error } = await supabase.from('categorias').insert(rows)
  if (error) console.warn('Falha ao criar categorias padrão:', error.message)
}

/** Cria o perfil do usuário se não existir e mantém o e-mail sincronizado (sem bloquear login). */
export async function ensurePerfilExistente(userId: string, email?: string): Promise<void> {
  const emailNormalizado = email?.trim().toLowerCase()
  const { data, error } = await supabase
    .from('perfis')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    console.warn('Não foi possível verificar perfil:', error.message)
    return
  }

  if (!data) {
    const nome = emailNormalizado ? emailNormalizado.split('@')[0] : 'Usuário'
    const payload: Record<string, string> = emailNormalizado
      ? { user_id: userId, nome, email: emailNormalizado }
      : { user_id: userId, nome }
    const { error: insertError } = await supabase.from('perfis').insert(payload)
    if (insertError) {
      // Fallback caso a coluna email ainda não tenha sido adicionada via migração SQL
      if (insertError.message?.includes('email') || insertError.code === 'PGRST204') {
        const { error: fallbackErr } = await supabase.from('perfis').insert({ user_id: userId, nome })
        if (fallbackErr) console.warn('Falha ao criar perfil automático:', fallbackErr.message)
      } else {
        console.warn('Falha ao criar perfil automático:', insertError.message)
      }
    }
  } else if (emailNormalizado) {
    // Mantém perfis.email sincronizado caso a coluna já exista (silencioso se ainda não migrado)
    const { error: updateErr } = await supabase
      .from('perfis')
      .update({ email: emailNormalizado, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
    if (updateErr && !updateErr.message?.includes('email') && updateErr.code !== 'PGRST204') {
      console.warn('Falha ao sincronizar e-mail no perfil:', updateErr.message)
    }
  }
}

