import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Eye, EyeOff, Fingerprint, Chrome, MailCheck, Wallet } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  isErroEmailNaoConfirmado,
  obterUrlRedirecionamentoAuth,
  traduzirErroAuth,
  validarEmail,
} from '../../lib/authValidation'
import { Button, Input } from '../../ui/primitives'

interface LoginLocationState {
  msg?: string
  email?: string
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const state = (location.state as LoginLocationState | null) ?? null

  const [email, setEmail] = useState(state?.email ?? '')
  const [senha, setSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [erro, setErro] = useState('')
  const [avisoSucesso, setAvisoSucesso] = useState('')
  const [precisaConfirmarEmail, setPrecisaConfirmarEmail] = useState(false)
  const [reenviando, setReenviando] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (state?.msg) {
      setAvisoSucesso(state.msg)
    } else if (searchParams.get('senha_redefinida') === '1') {
      setAvisoSucesso('Senha redefinida com sucesso! Faça login com sua nova senha.')
    } else if (searchParams.get('confirmado') === '1') {
      setAvisoSucesso('E-mail confirmado com sucesso! Agora você já pode acessar sua conta.')
    }
  }, [state?.msg, searchParams])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    setPrecisaConfirmarEmail(false)

    const validacao = validarEmail(email)
    if (!validacao.valido) {
      setErro(validacao.erro ?? 'Informe um e-mail válido.')
      return
    }
    if (!senha) {
      setErro('Informe sua senha.')
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: validacao.emailNormalizado,
        password: senha,
      })
      if (error) throw error
      navigate('/', { replace: true })
    } catch (err: unknown) {
      if (isErroEmailNaoConfirmado(err)) {
        setPrecisaConfirmarEmail(true)
      }
      setErro(traduzirErroAuth(err, 'Não foi possível entrar. Confira seu e-mail e senha.'))
    } finally {
      setLoading(false)
    }
  }

  async function handleReenviarConfirmacao() {
    const validacao = validarEmail(email)
    if (!validacao.valido) return
    setReenviando(true)
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: validacao.emailNormalizado,
        options: {
          emailRedirectTo: `${obterUrlRedirecionamentoAuth('/auth')}?confirmado=1`,
        },
      })
      if (error) throw error
      setErro('')
      setPrecisaConfirmarEmail(false)
      setAvisoSucesso('Enviamos um novo link de confirmação para o seu e-mail. Verifique a caixa de entrada e spam.')
    } catch (err: unknown) {
      setErro(traduzirErroAuth(err, 'Não foi possível reenviar o e-mail de confirmação agora.'))
    } finally {
      setReenviando(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] flex flex-col px-6 py-10 max-w-lg mx-auto">
      <div className="mb-8">
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 text-white shadow-lg"
          style={{ background: 'linear-gradient(135deg, var(--primary) 0%, #7928CA 100%)' }}
        >
          <Wallet size={26} />
        </div>
        <h1 className="text-2xl font-bold text-[var(--text)]">Bem-vindo ao FMIT</h1>
        <p className="text-[var(--text-muted)] text-sm mt-1">
          Entre com seu e-mail e senha para gerenciar suas finanças
        </p>
      </div>

      {avisoSucesso && (
        <div
          className="mb-5 p-3.5 rounded-xl bg-[var(--success)]/12 border border-[var(--success)]/30 text-xs text-[var(--success)] flex items-start gap-2.5 animate-fade-in"
          role="status"
        >
          <CheckCircle2 size={16} className="flex-shrink-0 mt-0.5" />
          <span className="leading-relaxed font-medium">{avisoSucesso}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 flex-1" noValidate>
        <Input
          label="E-mail"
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

        <div className="relative">
          <Input
            label="Senha"
            type={mostrarSenha ? 'text' : 'password'}
            placeholder="••••••••"
            value={senha}
            onChange={e => {
              setSenha(e.target.value)
              if (erro) setErro('')
            }}
            required
            autoComplete="current-password"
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

        <div className="flex justify-end">
          <Link
            to="/auth/recuperar"
            className="text-xs text-[var(--primary)] font-semibold hover:underline"
          >
            Esqueceu sua senha?
          </Link>
        </div>

        {erro && (
          <div
            className="text-xs text-[var(--danger)] bg-[var(--danger)]/10 border border-[var(--danger)]/20 px-3 py-2.5 rounded-xl space-y-2"
            role="alert"
          >
            <p>{erro}</p>
            {precisaConfirmarEmail && (
              <button
                type="button"
                disabled={reenviando}
                onClick={handleReenviarConfirmacao}
                className="inline-flex items-center gap-1.5 text-[var(--primary)] font-semibold hover:underline disabled:opacity-50"
              >
                <MailCheck size={14} />
                {reenviando ? 'Reenviando...' : 'Reenviar link de confirmação'}
              </button>
            )}
          </div>
        )}

        <Button type="submit" className="w-full" size="lg" loading={loading}>
          Entrar
        </Button>
      </form>

      <div className="space-y-3 mt-6">
        <Button variant="outline" className="w-full" type="button" onClick={() => setErro('Login com Google em breve')}>
          <Chrome size={18} /> Continuar com Google
        </Button>
        <Button variant="secondary" className="w-full" type="button" onClick={() => setErro('Biometria em breve')}>
          <Fingerprint size={18} /> Face ID / Biometria
        </Button>
      </div>

      <p className="text-center text-sm text-[var(--text-muted)] mt-8">
        Não tem conta?{' '}
        <Link to="/auth/cadastro" className="text-[var(--primary)] font-semibold hover:underline">
          Cadastre-se
        </Link>
      </p>
    </div>
  )
}
