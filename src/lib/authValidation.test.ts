import { describe, expect, it } from 'vitest'
import {
  MENSAGEM_RECUPERACAO_NEUTRA,
  extrairErroUrlRecuperacao,
  isCadastroEmailDuplicado,
  isErroEmailNaoConfirmado,
  normalizarEmail,
  traduzirErroAuth,
  validarEmail,
  validarSenha,
  verificarRateLimitRecuperacao,
} from './authValidation'

describe('Validação de e-mail e cadastro', () => {
  it('bloqueia cadastro ou login sem e-mail', () => {
    expect(validarEmail('').valido).toBe(false)
    expect(validarEmail('   ').valido).toBe(false)
    expect(validarEmail('').erro).toContain('e-mail')
  })

  it('valida formato de e-mail e normaliza maiúsculas e espaços', () => {
    const ok = validarEmail('  FlavioAPMarques@Gmail.COM  ')
    expect(ok.valido).toBe(true)
    expect(ok.emailNormalizado).toBe('flavioapmarques@gmail.com')
    expect(normalizarEmail('  TESTE@FMIT.COM.BR ')).toBe('teste@fmit.com.br')

    expect(validarEmail('sem-arroba.com').valido).toBe(false)
    expect(validarEmail('usuario@').valido).toBe(false)
    expect(validarEmail('usuario@dominio').valido).toBe(false)
    expect(validarEmail('usuario..teste@fmit.com.br').valido).toBe(false)
  })

  it('bloqueia e-mail duplicado tanto por erro explícito quanto por identities vazio do Supabase', () => {
    expect(
      isCadastroEmailDuplicado(null, { message: 'User already registered', code: 'user_already_exists' }),
    ).toBe(true)

    // Comportamento padrão do Supabase quando Confirm Email está ativo
    expect(
      isCadastroEmailDuplicado({ user: { identities: [] } }, null),
    ).toBe(true)

    // Cadastro novo válido possui identities preenchido
    expect(
      isCadastroEmailDuplicado({ user: { identities: [{ id: 'id-1' }] } }, null),
    ).toBe(false)
  })
})

describe('Validação de senha e redefinição', () => {
  it('exige mínimo de 8 caracteres, letra, número e confirmação idêntica', () => {
    expect(validarSenha('abc123').valida).toBe(false)
    expect(validarSenha('abcdefgh').valida).toBe(false)
    expect(validarSenha('12345678').valida).toBe(false)
    expect(validarSenha('Fmit2026', 'Outra2026').valida).toBe(false)
    expect(validarSenha('Fmit2026', 'Outra2026').erro).toContain('não coincidem')

    const ok = validarSenha('Fmit2026', 'Fmit2026')
    expect(ok.valida).toBe(true)
    expect(ok.criterios).toEqual({
      minimoCaracteres: true,
      temLetra: true,
      temNumero: true,
    })
  })
})

describe('Segurança da recuperação de senha', () => {
  it('mantém mensagem neutra sem revelar se um e-mail possui conta cadastrada', () => {
    expect(MENSAGEM_RECUPERACAO_NEUTRA.toLowerCase()).toContain('se existir uma conta')
  })

  it('aplica rate limiting por cooldown e por limite de tentativas na janela', () => {
    const agora = 1_700_000_000_000

    // Primeira tentativa liberada
    expect(verificarRateLimitRecuperacao([], agora).permitido).toBe(true)

    // Segunda tentativa 10s depois bloqueada pelo cooldown de 60s
    const bloqueioCooldown = verificarRateLimitRecuperacao([agora - 10_000], agora)
    expect(bloqueioCooldown.permitido).toBe(false)
    expect(bloqueioCooldown.aguardarSegundos).toBe(50)

    // Tentativa após 61s permitida
    expect(verificarRateLimitRecuperacao([agora - 61_000], agora).permitido).toBe(true)

    // 3 tentativas dentro de 15 minutos atingem limite da janela
    const historicoCheio = [agora - 600_000, agora - 300_000, agora - 120_000]
    const bloqueioJanela = verificarRateLimitRecuperacao(historicoCheio, agora)
    expect(bloqueioJanela.permitido).toBe(false)
    expect(bloqueioJanela.motivo).toContain('Limite de solicitações atingido')

    // Tentativas antigas (> 15 min) expiram e liberam novamente
    const historicoExpirado = [agora - 1_200_000, agora - 1_100_000, agora - 1_000_000]
    expect(verificarRateLimitRecuperacao(historicoExpirado, agora).permitido).toBe(true)
  })

  it('detecta token expirado ou já utilizado na URL de recuperação', () => {
    const msgExpirado = extrairErroUrlRecuperacao(
      '',
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    )
    expect(msgExpirado).toContain('expirou')

    const msgQuery = extrairErroUrlRecuperacao('?error=access_denied&error_code=otp_expired', '')
    expect(msgQuery).toContain('expirou')

    expect(extrairErroUrlRecuperacao('', '')).toBeNull()
  })

  it('traduz erros do Supabase Auth para mensagens amigáveis em português', () => {
    expect(traduzirErroAuth(new Error('Invalid login credentials'))).toBe('E-mail ou senha incorretos.')
    expect(traduzirErroAuth(new Error('Email not confirmed'))).toContain('não foi confirmado')
    expect(isErroEmailNaoConfirmado(new Error('Email not confirmed'))).toBe(true)
    expect(traduzirErroAuth(new Error('New password should be different from the old password'))).toContain(
      'diferente da senha atual',
    )
    expect(traduzirErroAuth(new Error('For security purposes, you can only request this after 45 seconds'))).toContain(
      'Muitas solicitações',
    )
  })
})
