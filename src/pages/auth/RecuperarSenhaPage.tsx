import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Mail, ShieldCheck, Clock } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  MENSAGEM_RECUPERACAO_NEUTRA,
  obterHistoricoTentativasRecuperacao,
  obterUrlRedirecionamentoAuth,
  registrarTentativaRecuperacao,
  traduzirErroAuth,
  validarEmail,
  verificarRateLimitRecuperacao,
} from '../../lib/authValidation'
import { Button, Card, Input } from '../../ui/primitives'

export function RecuperarSenhaPage() {
  const [email, setEmail] = useState('')
  const [erro, setErro] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [loading, setLoading] = useState(false)
  const [cooldownSegundos, setCooldownSegundos] = useState(0)

  // Atualiza contagem regressiva de segurança quando houver cooldown ativo
  useEffect(() => {
    const check = verificarRateLimitRecuperacao(obterHistoricoTentativasRecuperacao())
    if (!check.permitido && check.aguardarSegundos > 0) {
      setCooldownSegundos(check.aguardarSegundos)
    }
  }, [])

  useEffect(() => {
    if (cooldownSegundos <= 0) return
    const timer = setInterval(() => {
      setCooldownSegundos(prev => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldownSegundos])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro('')

    const validacao = validarEmail(email)
    if (!validacao.valido) {
      setErro(validacao.erro ?? 'Informe um e-mail válido.')
      return
    }

    const rate = verificarRateLimitRecuperacao(obterHistoricoTentativasRecuperacao())
    if (!rate.permitido) {
      setCooldownSegundos(rate.aguardarSegundos)
      setErro(rate.motivo ?? 'Aguarde antes de tentar novamente.')
      return
    }

    setLoading(true)
    try {
      const redirectTo = obterUrlRedirecionamentoAuth('/auth/redefinir-senha')
      const { error } = await supabase.auth.resetPasswordForEmail(validacao.emailNormalizado, {
        redirectTo,
      })

      if (error) {
        const msgLower = error.message.toLowerCase()
        // Erros de rate-limit ou configuração técnica são informados com clareza;
        // nunca revelamos se um e-mail existe ou não.
        if (
          msgLower.includes('rate limit') ||
          msgLower.includes('too many') ||
          msgLower.includes('only request this after') ||
          msgLower.includes('smtp') ||
          msgLower.includes('error sending recovery email')
        ) {
          throw error
        }
      }

      registrarTentativaRecuperacao()
      const novoRate = verificarRateLimitRecuperacao(obterHistoricoTentativasRecuperacao())
      if (!novoRate.permitido) {
        setCooldownSegundos(novoRate.aguardarSegundos)
      }
      setEnviado(true)
    } catch (err: unknown) {
      setErro(traduzirErroAuth(err, 'Não foi possível enviar o e-mail de recuperação agora. Tente novamente em instantes.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] flex flex-col px-6 py-10 max-w-lg mx-auto">
      <Link
        to="/auth"
        className="inline-flex items-center gap-1.5 text-sm text-[var(--primary)] font-medium mb-8 hover:opacity-80 transition-opacity w-fit"
      >
        <ArrowLeft size={16} />
        Voltar para o login
      </Link>

      <div className="mb-8">
        <div className="w-14 h-14 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center mb-4">
          <Mail size={26} />
        </div>
        <h1 className="text-2xl font-bold text-[var(--text)]">Recuperar senha</h1>
        <p className="text-[var(--text-muted)] text-sm mt-1">
          Informe o e-mail cadastrado na sua conta do FMIT – Gestor Financeiro.
        </p>
      </div>

      {enviado ? (
        <Card className="space-y-4 border-[var(--success)]/30">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--success)]/15 text-[var(--success)] flex items-center justify-center flex-shrink-0">
              <CheckCircle2 size={20} />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[var(--text)]">Solicitação registrada</h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                {MENSAGEM_RECUPERACAO_NEUTRA}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-muted)] p-3 space-y-1.5 text-xs text-[var(--text-muted)]">
            <p className="font-semibold text-[var(--text)] flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-[var(--primary)]" />
              Informações de segurança
            </p>
            <ul className="list-disc pl-4 space-y-1">
              <li>O link de redefinição possui prazo de validade limitado e pode ser usado apenas uma vez.</li>
              <li>Nunca enviamos sua senha atual por e-mail.</li>
              <li>Caso não encontre o e-mail em alguns minutos, confira a pasta de Spam ou Promoções.</li>
            </ul>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <Link to="/auth" className="w-full">
              <Button type="button" className="w-full" size="lg">
                Voltar para o login
              </Button>
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={cooldownSegundos > 0}
              onClick={() => {
                setEnviado(false)
                setErro('')
              }}
            >
              {cooldownSegundos > 0
                ? `Solicitar novamente em ${cooldownSegundos}s`
                : 'Tentar outro endereço de e-mail'}
            </Button>
          </div>
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="E-mail cadastrado"
            type="email"
            placeholder="seu@email.com"
            value={email}
            onChange={e => {
              setEmail(e.target.value)
              if (erro) setErro('')
            }}
            required
            autoComplete="email"
          />

          {erro && (
            <p
              className="text-xs text-[var(--danger)] bg-[var(--danger)]/10 border border-[var(--danger)]/20 px-3 py-2.5 rounded-xl"
              role="alert"
            >
              {erro}
            </p>
          )}

          {cooldownSegundos > 0 && !erro && (
            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 px-1">
              <Clock size={13} className="text-[var(--primary)]" />
              Nova solicitação disponível em {cooldownSegundos}s.
            </p>
          )}

          <Button
            type="submit"
            className="w-full"
            size="lg"
            loading={loading}
            disabled={cooldownSegundos > 0}
          >
            {cooldownSegundos > 0
              ? `Aguarde ${cooldownSegundos}s`
              : 'Enviar link de recuperação'}
          </Button>

          <div className="rounded-xl bg-[var(--bg-muted)]/70 border border-[var(--border)] p-3.5 text-xs text-[var(--text-muted)] flex items-start gap-2.5 mt-4">
            <ShieldCheck size={16} className="text-[var(--primary)] flex-shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Por segurança, o sistema gera um token único e temporário enviado diretamente para o seu e-mail. Ao definir uma nova senha, sessões antigas serão encerradas automaticamente.
            </p>
          </div>
        </form>
      )}
    </div>
  )
}
