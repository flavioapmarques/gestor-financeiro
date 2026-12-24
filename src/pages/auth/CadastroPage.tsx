import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, CheckCircle2, Eye, EyeOff, MailCheck, ShieldCheck } from 'lucide-react'
import { Button, Card, Input } from '../../ui/primitives'
import { supabase } from '../../lib/supabase'
import {
  isCadastroEmailDuplicado,
  obterUrlRedirecionamentoAuth,
  traduzirErroAuth,
  validarEmail,
  validarSenha,
} from '../../lib/authValidation'

export function CadastroPage() {
  const navigate = useNavigate()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [cpf, setCpf] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [termos, setTermos] = useState(false)
  const [erro, setErro] = useState('')
  const [emailDuplicado, setEmailDuplicado] = useState(false)
  const [loading, setLoading] = useState(false)
  const [aguardandoConfirmacaoEmail, setAguardandoConfirmacaoEmail] = useState<string | null>(null)
  const [reenviando, setReenviando] = useState(false)
  const [mensagemReenvio, setMensagemReenvio] = useState('')

  const validacaoSenha = validarSenha(senha, confirmar)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    setEmailDuplicado(false)

    if (!nome.trim()) {
      setErro('Informe seu nome completo.')
      return
    }

    const checkEmail = validarEmail(email)
    if (!checkEmail.valido) {
      setErro(checkEmail.erro ?? 'Informe um endereço de e-mail válido.')
      return
    }

    const checkSenha = validarSenha(senha, confirmar)
    if (!checkSenha.valida) {
      setErro(checkSenha.erro ?? 'Verifique os requisitos da senha.')
      return
    }

    if (!termos) {
      setErro('Aceite os termos para continuar.')
      return
    }

    setLoading(true)
    try {
      const { data, error } = await supabase.auth.signUp({
        email: checkEmail.emailNormalizado,
        password: senha,
        options: {
          data: {
            full_name: nome.trim(),
            cpf: cpf.trim() || undefined,
          },
          emailRedirectTo: `${obterUrlRedirecionamentoAuth('/auth')}?confirmado=1`,
        },
      })

      if (isCadastroEmailDuplicado(data, error)) {
        setEmailDuplicado(true)
        setErro('Este e-mail já está cadastrado. Faça login ou recupere sua senha.')
        return
      }

      if (error) throw error

      // Se o Supabase já criou sessão ativa (confirmação por e-mail desligada), entra direto
      if (data.session) {
        navigate('/', { replace: true })
        return
      }

      // Fluxo padrão com confirmação de e-mail obrigatória
      setAguardandoConfirmacaoEmail(checkEmail.emailNormalizado)
    } catch (err: unknown) {
      setErro(traduzirErroAuth(err, 'Erro ao criar conta. Tente novamente.'))
    } finally {
      setLoading(false)
    }
  }

  async function handleReenviar() {
    if (!aguardandoConfirmacaoEmail) return
    setReenviando(true)
    setMensagemReenvio('')
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: aguardandoConfirmacaoEmail,
        options: {
          emailRedirectTo: `${obterUrlRedirecionamentoAuth('/auth')}?confirmado=1`,
        },
      })
      if (error) throw error
      setMensagemReenvio('Novo e-mail de confirmação enviado! Verifique sua caixa de entrada e spam.')
    } catch (err: unknown) {
      setMensagemReenvio(traduzirErroAuth(err, 'Aguarde alguns instantes antes de reenviar.'))
    } finally {
      setReenviando(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] px-6 py-8 max-w-lg mx-auto overflow-y-auto">
      <Link
        to="/auth"
        className="inline-flex items-center gap-1.5 text-sm text-[var(--primary)] font-medium mb-6 hover:opacity-80 transition-opacity"
      >
        <ArrowLeft size={16} />
        Voltar para o login
      </Link>

      {aguardandoConfirmacaoEmail ? (
        <Card className="space-y-4 border-[var(--success)]/30">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[var(--success)]/15 text-[var(--success)] flex items-center justify-center flex-shrink-0">
              <MailCheck size={22} />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-[var(--text)]">Confirme seu e-mail</h1>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Enviamos um link de confirmação para{' '}
                <strong className="text-[var(--text)]">{aguardandoConfirmacaoEmail}</strong>.
                Clique no link recebido para ativar sua conta no FMIT – Gestor Financeiro.
              </p>
            </div>
          </div>

          {mensagemReenvio && (
            <p className="text-xs text-[var(--primary)] bg-[var(--primary-soft)] px-3 py-2 rounded-xl font-medium">
              {mensagemReenvio}
            </p>
          )}

          <div className="rounded-xl bg-[var(--bg-muted)] p-3 text-xs text-[var(--text-muted)] space-y-1">
            <p className="font-semibold text-[var(--text)] flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-[var(--success)]" />
              Conta criada com dados isolados e seguros
            </p>
            <p>Não encontrou o e-mail? Verifique a pasta de Spam ou clique abaixo para reenviar.</p>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <Button
              type="button"
              className="w-full"
              size="lg"
              onClick={() =>
                navigate('/auth', {
                  replace: true,
                  state: {
                    msg: 'Verifique seu e-mail para confirmar o cadastro e fazer login.',
                    email: aguardandoConfirmacaoEmail,
                  },
                })
              }
            >
              Ir para o login
            </Button>
            <Button type="button" variant="outline" size="sm" loading={reenviando} onClick={handleReenviar}>
              Reenviar link de confirmação
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <h1 className="text-2xl font-bold mb-1 text-[var(--text)]">Criar conta</h1>
          <p className="text-[var(--text-muted)] text-sm mb-6">
            Comece seu controle financeiro com e-mail exclusivo e protegido
          </p>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Nome completo"
              placeholder="Seu nome"
              value={nome}
              onChange={e => setNome(e.target.value)}
              required
              autoComplete="name"
            />
            <Input
              label="E-mail (obrigatório)"
              type="email"
              placeholder="seu@email.com"
              value={email}
              onChange={e => {
                setEmail(e.target.value)
                if (erro) {
                  setErro('')
                  setEmailDuplicado(false)
                }
              }}
              required
              autoComplete="email"
            />
            <Input
              label="CPF (opcional)"
              placeholder="000.000.000-00"
              value={cpf}
              onChange={e => setCpf(e.target.value)}
            />

            <div className="relative">
              <Input
                label="Senha"
                type={mostrarSenha ? 'text' : 'password'}
                placeholder="Mínimo 8 caracteres com letras e números"
                value={senha}
                onChange={e => setSenha(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
                className="pr-11"
              />
              <button
                type="button"
                onClick={() => setMostrarSenha(v => !v)}
                aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute right-3 top-[34px] text-[var(--text-muted)] hover:text-[var(--text)] p-1"
              >
                {mostrarSenha ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>

            <Input
              label="Confirmar senha"
              type={mostrarSenha ? 'text' : 'password'}
              placeholder="Repita a senha"
              value={confirmar}
              onChange={e => setConfirmar(e.target.value)}
              required
              autoComplete="new-password"
            />

            <div className="rounded-xl bg-[var(--bg-muted)]/70 border border-[var(--border)] p-3 space-y-1.5 text-xs">
              <p className="font-semibold text-[var(--text)] text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-[var(--primary)]" />
                Segurança da senha
              </p>
              <RequisitoSenha ok={validacaoSenha.criterios.minimoCaracteres} texto="Pelo menos 8 caracteres" />
              <RequisitoSenha ok={validacaoSenha.criterios.temLetra} texto="Pelo menos uma letra" />
              <RequisitoSenha ok={validacaoSenha.criterios.temNumero} texto="Pelo menos um número" />
              <RequisitoSenha ok={confirmar.length > 0 && senha === confirmar} texto="As senhas coincidem" />
            </div>

            <label className="flex items-start gap-3 text-sm text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={termos}
                onChange={e => setTermos(e.target.checked)}
                className="mt-1 accent-[var(--primary)]"
              />
              <span>
                Li e aceito os <span className="text-[var(--primary)]">Termos de Uso</span> e{' '}
                <span className="text-[var(--primary)]">Política de Privacidade</span>
              </span>
            </label>

            {erro && (
              <div
                className="text-xs text-[var(--danger)] bg-[var(--danger)]/10 border border-[var(--danger)]/20 px-3 py-2.5 rounded-xl space-y-2"
                role="alert"
              >
                <p>{erro}</p>
                {emailDuplicado && (
                  <div className="flex items-center gap-3 pt-0.5">
                    <Link to="/auth" className="text-[var(--primary)] font-semibold hover:underline">
                      Ir para o login
                    </Link>
                    <Link to="/auth/recuperar" className="text-[var(--primary)] font-semibold hover:underline">
                      Esqueceu sua senha?
                    </Link>
                  </div>
                )}
              </div>
            )}

            <Button type="submit" className="w-full" size="lg" loading={loading}>
              Criar conta
            </Button>
          </form>
        </>
      )}
    </div>
  )
}

function RequisitoSenha({ ok, texto }: { ok: boolean; texto: string }) {
  return (
    <div className={`flex items-center gap-2 ${ok ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'}`}>
      <span
        className={`w-4 h-4 rounded-full flex items-center justify-center border ${
          ok
            ? 'bg-[var(--success)]/15 border-[var(--success)] text-[var(--success)]'
            : 'border-[var(--border)]'
        }`}
      >
        {ok && <Check size={10} strokeWidth={3} />}
      </span>
      <span>{texto}</span>
    </div>
  )
}
