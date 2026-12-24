export const MENSAGEM_RECUPERACAO_NEUTRA =
  'Se existir uma conta associada a este e-mail, enviaremos um link seguro para redefinição de senha. Verifique sua caixa de entrada e a pasta de spam.'

export const CONFIG_RATE_LIMIT_RECUPERACAO = {
  cooldownSegundos: 60,
  maxTentativasJanela: 3,
  janelaMs: 15 * 60 * 1000, // 15 minutos
  storageKey: 'fmit_recuperacao_tentativas',
} as const

export interface ValidacaoEmailResultado {
  valido: boolean
  emailNormalizado: string
  erro?: string
}

export interface ValidacaoSenhaResultado {
  valida: boolean
  erro?: string
  criterios: {
    minimoCaracteres: boolean
    temLetra: boolean
    temNumero: boolean
  }
}

export interface RateLimitResultado {
  permitido: boolean
  aguardarSegundos: number
  motivo?: string
}

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Remove espaços extras e padroniza e-mail em minúsculas. */
export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** Valida obrigatoriedade e formato de e-mail. */
export function validarEmail(email: string): ValidacaoEmailResultado {
  const emailNormalizado = normalizarEmail(email)
  if (!emailNormalizado) {
    return {
      valido: false,
      emailNormalizado,
      erro: 'Informe um endereço de e-mail.',
    }
  }
  if (emailNormalizado.length > 254 || emailNormalizado.includes('..') || !REGEX_EMAIL.test(emailNormalizado)) {
    return {
      valido: false,
      emailNormalizado,
      erro: 'Informe um endereço de e-mail válido (ex.: nome@dominio.com).',
    }
  }
  return { valido: true, emailNormalizado }
}

/** Valida requisitos mínimos de segurança para criação ou redefinição de senha. */
export function validarSenha(senha: string, confirmar?: string): ValidacaoSenhaResultado {
  const criterios = {
    minimoCaracteres: senha.length >= 8,
    temLetra: /[A-Za-zÀ-ÿ]/.test(senha),
    temNumero: /\d/.test(senha),
  }

  if (!criterios.minimoCaracteres) {
    return {
      valida: false,
      erro: 'A senha deve ter pelo menos 8 caracteres.',
      criterios,
    }
  }
  if (!criterios.temLetra || !criterios.temNumero) {
    return {
      valida: false,
      erro: 'A senha deve conter pelo menos uma letra e um número.',
      criterios,
    }
  }
  if (confirmar !== undefined && senha !== confirmar) {
    return {
      valida: false,
      erro: 'As senhas não coincidem.',
      criterios,
    }
  }

  return { valida: true, criterios }
}

/**
 * Detecta tentativa de cadastro com e-mail já existente no Supabase Auth.
 * Nota: quando a confirmação de e-mail está ativa no Supabase, `signUp` pode retornar
 * `user.identities = []` em vez de erro para evitar enumeração silenciosa.
 */
export function isCadastroEmailDuplicado(
  data: { user?: { identities?: unknown[] | null } | null } | null,
  error: { message?: string; code?: string } | null,
): boolean {
  if (error) {
    const msg = (error.message ?? '').toLowerCase()
    const code = (error.code ?? '').toLowerCase()
    if (
      code === 'user_already_exists' ||
      code === 'email_exists' ||
      msg.includes('already registered') ||
      msg.includes('already exists') ||
      msg.includes('already been registered') ||
      msg.includes('duplicate key')
    ) {
      return true
    }
  }

  if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return true
  }

  return false
}

/** Verifica se o erro indica que o e-mail da conta ainda não foi confirmado. */
export function isErroEmailNaoConfirmado(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase()
  return msg.includes('email not confirmed') || msg.includes('email_not_confirmed')
}

/** Traduz mensagens técnicas do Supabase Auth para português claro e seguro. */
export function traduzirErroAuth(error: unknown, fallback = 'Não foi possível concluir a operação.'): string {
  const msgRaw =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : String(error ?? '')

  const msg = msgRaw.toLowerCase()

  if (!msg) return fallback
  if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
    return 'E-mail ou senha incorretos.'
  }
  if (msg.includes('email not confirmed') || msg.includes('email_not_confirmed')) {
    return 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada ou solicite o reenvio.'
  }
  if (
    msg.includes('already registered') ||
    msg.includes('already exists') ||
    msg.includes('email_exists') ||
    msg.includes('user_already_exists')
  ) {
    return 'Este e-mail já está cadastrado. Faça login ou utilize "Esqueceu sua senha?" para recuperar o acesso.'
  }
  if (
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('over_email_send_rate_limit') ||
    msg.includes('for security purposes, you can only request this after')
  ) {
    return 'Muitas solicitações em pouco tempo. Aguarde alguns instantes e tente novamente.'
  }
  if (msg.includes('new password should be different') || msg.includes('same_password')) {
    return 'A nova senha deve ser diferente da senha atual.'
  }
  if (msg.includes('password should be at least') || msg.includes('weak_password')) {
    return 'A senha informada não atende aos requisitos mínimos de segurança.'
  }
  if (
    msg.includes('otp_expired') ||
    msg.includes('token has expired') ||
    msg.includes('expired') ||
    msg.includes('invalid token') ||
    msg.includes('flow state not found')
  ) {
    return 'Este link de recuperação expirou ou já foi utilizado. Solicite um novo link.'
  }
  if (msg.includes('database error')) {
    return 'Erro no banco ao concluir o cadastro. Verifique o script supabase/migracao-auth-email.sql no Supabase.'
  }
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return 'Endereço de e-mail inválido.'
  }

  return msgRaw
}

/**
 * Extrai e traduz erros retornados na URL de callback do Supabase Auth
 * (tanto em query string `?error=...` quanto em hash `#error=...&error_code=otp_expired`).
 */
export function extrairErroUrlRecuperacao(search: string, hash: string): string | null {
  const paramsSearch = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const paramsHash = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)

  const errorCode = (paramsHash.get('error_code') || paramsSearch.get('error_code') || '').toLowerCase()
  const error = (paramsHash.get('error') || paramsSearch.get('error') || '').toLowerCase()
  const desc = (paramsHash.get('error_description') || paramsSearch.get('error_description') || '').toLowerCase()

  if (!error && !errorCode) return null

  if (
    errorCode === 'otp_expired' ||
    desc.includes('expired') ||
    desc.includes('invalid') ||
    error === 'access_denied'
  ) {
    return 'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link para continuar.'
  }

  return traduzirErroAuth(desc || error, 'Link de recuperação inválido. Solicite um novo link.')
}

/** Avalia se uma nova solicitação de recuperação de senha está permitida conforme o rate limit. */
export function verificarRateLimitRecuperacao(
  historicoTimestamps: number[],
  agoraMs = Date.now(),
  config = CONFIG_RATE_LIMIT_RECUPERACAO,
): RateLimitResultado {
  const recentes = historicoTimestamps
    .filter(ts => Number.isFinite(ts) && agoraMs - ts < config.janelaMs && ts <= agoraMs)
    .sort((a, b) => a - b)

  if (recentes.length === 0) {
    return { permitido: true, aguardarSegundos: 0 }
  }

  const ultima = recentes[recentes.length - 1]
  const decorridoDesdeUltima = agoraMs - ultima
  const cooldownMs = config.cooldownSegundos * 1000

  if (decorridoDesdeUltima < cooldownMs) {
    const aguardarSegundos = Math.ceil((cooldownMs - decorridoDesdeUltima) / 1000)
    return {
      permitido: false,
      aguardarSegundos,
      motivo: `Aguarde ${aguardarSegundos}s antes de solicitar um novo e-mail de recuperação.`,
    }
  }

  if (recentes.length >= config.maxTentativasJanela) {
    const maisAntiga = recentes[0]
    const aguardarSegundos = Math.ceil((config.janelaMs - (agoraMs - maisAntiga)) / 1000)
    const minutos = Math.max(1, Math.ceil(aguardarSegundos / 60))
    return {
      permitido: false,
      aguardarSegundos,
      motivo: `Limite de solicitações atingido. Por segurança, aguarde cerca de ${minutos} minuto${minutos > 1 ? 's' : ''} para tentar novamente.`,
    }
  }

  return { permitido: true, aguardarSegundos: 0 }
}

export function obterHistoricoTentativasRecuperacao(
  storageKey: string = CONFIG_RATE_LIMIT_RECUPERACAO.storageKey,
): number[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}

export function registrarTentativaRecuperacao(
  agoraMs = Date.now(),
  storageKey: string = CONFIG_RATE_LIMIT_RECUPERACAO.storageKey,
): void {
  if (typeof window === 'undefined') return
  try {
    const recentes = obterHistoricoTentativasRecuperacao(storageKey).filter(
      ts => agoraMs - ts < CONFIG_RATE_LIMIT_RECUPERACAO.janelaMs,
    )
    recentes.push(agoraMs)
    window.localStorage.setItem(storageKey, JSON.stringify(recentes))
  } catch {
    // storage indisponível (ex.: navegação privada restrita)
  }
}

/** Retorna a URL base segura da aplicação para links de confirmação e recuperação de senha. */
export function obterUrlRedirecionamentoAuth(caminho: '/auth' | '/auth/redefinir-senha' | '/configuracoes'): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://gestor.fmit.com.br'
  return `${origin}${caminho}`
}
